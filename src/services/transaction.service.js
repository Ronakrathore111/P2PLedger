const mongoose = require('mongoose');
const Decimal = require('decimal.js');
const Transaction = require('../models/Transaction.model');
const User = require('../models/User.model');
const { publishEvent } = require('../kafka/producer');
const topics = require('../kafka/topics');
const logger = require('../utils/logger');

const createTransaction = async ({ senderId, receiverId, amount, currency, remarks, idempotencyKey }) => {
  // ... unchanged from before ...
  const existing = await Transaction.findOne({ idempotencyKey });
  if (existing) {
    logger.info(`Idempotent request for key ${idempotencyKey} — returning existing transaction`);
    return existing;
  }

  let transaction;
  try {
    transaction = await Transaction.create({
      senderId, receiverId, amount, currency, remarks, idempotencyKey, status: 'PENDING',
    });
  } catch (err) {
    if (err.code === 11000) {
      logger.warn(`Race on idempotencyKey ${idempotencyKey} — fetching winning record`);
      return Transaction.findOne({ idempotencyKey });
    }
    throw err;
  }

  try {
    await publishEvent(
      topics.TRANSACTION_PROCESSING,
      { transactionId: transaction._id.toString(), amount: transaction.amount.toString(), status: transaction.status },
      transaction._id.toString()
    );
  } catch (err) {
    logger.error(`Kafka publish failed for transaction ${transaction._id}: ${err.message}`);
    transaction.status = 'FAILED';
    await transaction.save();
    throw err;
  }

  return transaction;
};

/**
 * Consumer-side handler: debits sender, credits receiver, atomically.
 * Runs inside a Mongo session/transaction so a crash mid-way can never leave
 * money debited from one side without crediting the other.
 *
 * NOTE: Multi-document transactions require a replica set. MongoDB Atlas
 * clusters (including the free M0 tier) are replica sets by default, so
 * this works with zero extra config. A local standalone mongod would NOT
 * support this without being initialized as a replica set.
 */
const processPayment = async (transactionId) => {
  const session = await mongoose.startSession();

  try {
    session.startTransaction();

    const transaction = await Transaction.findById(transactionId).session(session);
    if (!transaction) throw new Error(`Transaction ${transactionId} not found`);

    // Kafka guarantees at-least-once delivery — the same message can be
    // redelivered after a consumer restart. Skip if already resolved so
    // we never double-debit on a redelivered message.
    if (transaction.status !== 'PENDING') {
      logger.warn(`Transaction ${transactionId} already ${transaction.status} — skipping reprocessing`);
      await session.abortTransaction();
      return transaction;
    }

    transaction.status = 'PROCESSING';
    await transaction.save({ session });

    const [sender, receiver] = await Promise.all([
      User.findById(transaction.senderId).session(session),
      User.findById(transaction.receiverId).session(session),
    ]);

    if (!sender || !receiver) throw new Error('Sender or receiver not found');

    const amount = new Decimal(transaction.amount.toString());
    const senderBalance = new Decimal(sender.balance.toString());

    if (senderBalance.lessThan(amount)) {
      // Business rejection, not a system error — still commit the FAILED status.
      transaction.status = 'FAILED';
      await transaction.save({ session });
      await session.commitTransaction();
      logger.warn(`Transaction ${transactionId} FAILED — insufficient balance`);
      return transaction;
    }

    const receiverBalance = new Decimal(receiver.balance.toString());
    sender.balance = mongoose.Types.Decimal128.fromString(senderBalance.minus(amount).toString());
    receiver.balance = mongoose.Types.Decimal128.fromString(receiverBalance.plus(amount).toString());

    await sender.save({ session });
    await receiver.save({ session });

    transaction.status = 'COMPLETED';
    await transaction.save({ session });

    await session.commitTransaction();
    logger.info(`Transaction ${transactionId} COMPLETED`);
    return transaction;
  } catch (err) {
    await session.abortTransaction();
    // Best-effort: record the failure even though the DB transaction rolled back.
    await Transaction.findByIdAndUpdate(transactionId, { status: 'FAILED' }).catch(() => {});
    logger.error(`processPayment failed for ${transactionId}: ${err.message}`);
    throw err;
  } finally {
    session.endSession();
  }
};

// ... existing createTransaction, processPayment stay unchanged ...

/**
 * Returns paginated transaction history for a user, where they appear as
 * EITHER sender or receiver. Optional filters for status/currency.
 */
const getTransactionHistory = async (userId, { page = 1, limit = 20, status, currency }) => {
  const pageNum = Math.max(parseInt(page, 10) || 1, 1);
  const limitNum = Math.min(Math.max(parseInt(limit, 10) || 20, 1), 100); // cap at 100 to avoid abuse
  const skip = (pageNum - 1) * limitNum;

  const filter = { $or: [{ senderId: userId }, { receiverId: userId }] };
  if (status) filter.status = status;
  if (currency) filter.currency = currency;

  // Run count + fetch in parallel — no reason to wait on one before the other.
  // NOT using .lean() here: lean() returns plain objects and skips the schema's
  // toJSON transform, which is what converts Decimal128 -> a clean string amount.
  const [transactions, totalCount] = await Promise.all([
    Transaction.find(filter)
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limitNum)
      .populate('senderId', 'name email')
      .populate('receiverId', 'name email'),
    Transaction.countDocuments(filter),
  ]);

  return {
    transactions,
    pagination: {
      currentPage: pageNum,
      totalPages: Math.ceil(totalCount / limitNum),
      totalCount,
      hasNextPage: skip + transactions.length < totalCount,
    },
  };
};

module.exports = { createTransaction, processPayment, getTransactionHistory };
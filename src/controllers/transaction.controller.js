const transactionService = require('../services/transaction.service');

/**
 * @route   POST /api/v1/transactions
 * @desc    Initiate a new P2P transaction
 * @access  Private (req.user is mocked via mockAuth until real auth exists)
 */
const initiateTransaction = async (req, res) => {
  const senderId = req.user.id;
  const { receiverId, amount, currency, remarks, idempotencyKey } = req.body;

  // Fail fast on missing required fields before touching the DB/Kafka
  if (!receiverId || amount === undefined || !idempotencyKey) {
    const error = new Error('receiverId, amount, and idempotencyKey are required');
    error.statusCode = 400;
    throw error; // caught by express-async-errors -> centralized errorHandler
  }

  if (senderId === receiverId) {
    const error = new Error('senderId and receiverId cannot be the same');
    error.statusCode = 400;
    throw error;
  }

  const transaction = await transactionService.createTransaction({
    senderId,
    receiverId,
    amount,
    currency,
    remarks,
    idempotencyKey,
  });

  res.status(201).json({
    success: true,
    message: 'Transaction initiated successfully',
    data: transaction,
  });
};

/**
 * @route   GET /api/v1/transactions?page=1&limit=20&status=COMPLETED&currency=INR
 * @desc    Paginated transaction history for the logged-in user (sent or received)
 */
const getTransactionHistory = async (req, res) => {
  const userId = req.user.id;
  const { page, limit, status, currency } = req.query;

  const validStatuses = ['PENDING', 'PROCESSING', 'COMPLETED', 'FAILED', 'REFUNDED'];
  if (status && !validStatuses.includes(status)) {
    const error = new Error(`status must be one of: ${validStatuses.join(', ')}`);
    error.statusCode = 400;
    throw error;
  }

  const result = await transactionService.getTransactionHistory(userId, { page, limit, status, currency });

  res.status(200).json({
    success: true,
    data: result.transactions,
    pagination: result.pagination,
  });
};

module.exports = { 
  initiateTransaction, 
  getTransactionHistory 
};
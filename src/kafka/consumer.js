const kafka = require('../config/kafka');
const logger = require('../utils/logger');
const topics = require('./topics');
const transactionService = require('../services/transaction.service');

const consumer = kafka.consumer({ groupId: 'payment-processing-group' });

const runConsumer = async () => {
  try {
    await consumer.connect();
    // FIX: was subscribed to PAYMENT_INITIATED — producer publishes to
    // TRANSACTION_PROCESSING, so messages were never being consumed.
    await consumer.subscribe({ topic: topics.TRANSACTION_PROCESSING, fromBeginning: false });

    await consumer.run({
      eachMessage: async ({ topic, partition, message }) => {
        try {
          const payload = JSON.parse(message.value.toString());
          logger.info(`Processing event from ${topic}[${partition}]: ${message.key}`);

          await transactionService.processPayment(payload.transactionId);
        } catch (err) {
          logger.error(`Error processing message ${message.key}: ${err.message}`);
          // TODO: publish to a dead-letter topic instead of swallowing
        }
      },
    });

    logger.info('Kafka consumer running');
  } catch (err) {
    logger.error(`Kafka consumer failed to start: ${err.message}`);
    throw err;
  }
};

module.exports = { runConsumer };
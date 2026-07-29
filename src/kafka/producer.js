const kafka = require('../config/kafka');
const logger = require('../utils/logger');

const producer = kafka.producer();
let isConnected = false;

const connectProducer = async () => {
  if (isConnected) return;
  try {
    await producer.connect();
    isConnected = true;
    logger.info('Kafka producer connected');
  } catch (err) {
    logger.error(`Kafka producer connection failed: ${err.message}`);
    throw err;
  }
};

const disconnectProducer = async () => {
  if (!isConnected) return;
  await producer.disconnect();
  isConnected = false;
  logger.info('Kafka producer disconnected');
};

/**
 * Publish a payment event.
 * @param {string} topic
 * @param {object} payload  - transaction data
 * @param {string} key      - partition key (e.g. transactionId) for ordering
 */
const publishEvent = async (topic, payload, key) => {
  try {
    await producer.send({
      topic,
      messages: [
        {
          key,
          value: JSON.stringify(payload),
          headers: { 'x-source': 'p2p-payment-engine' },
        },
      ],
    });
    logger.info(`Event published to ${topic}: ${key}`);
  } catch (err) {
    logger.error(`Failed to publish event to ${topic}: ${err.message}`);
    throw err; // let caller decide on retry/compensation logic
  }
};

module.exports = { connectProducer, disconnectProducer, publishEvent };
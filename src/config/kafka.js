const { Kafka, logLevel } = require('kafkajs');

const kafka = new Kafka({
  clientId: process.env.KAFKA_CLIENT_ID || 'p2p-payment-engine',
  brokers: (process.env.KAFKA_BROKERS || 'localhost:9092').split(','),
  logLevel: logLevel.ERROR, // let winston handle app-level logging instead
  retry: {
    initialRetryTime: 300,
    retries: 8,
  },
});

module.exports = kafka;
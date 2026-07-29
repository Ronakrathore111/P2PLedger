require('dotenv').config();
require('express-async-errors'); // must be required before routes

const express = require('express');
const cors = require('cors');
const helmet = require('helmet');

const connectDB = require('./src/config/db');
const errorHandler = require('./src/middlewares/errorHandler');
const transactionRoutes = require('./src/routes/transaction.routes');
const userRoutes = require('./src/routes/user.routes');
const { connectProducer, disconnectProducer } = require('./src/kafka/producer');
const { runConsumer } = require('./src/kafka/consumer');
const logger = require('./src/utils/logger');

const app = express();

app.use(helmet());
app.use(cors());
app.use(express.json());

app.get('/health', (req, res) => res.status(200).json({ status: 'ok' }));
app.use('/api/v1/transactions', transactionRoutes);
app.use('/api/v1/users', userRoutes);

// Centralized error handler — must be registered last
app.use(errorHandler);

const PORT = process.env.PORT || 5000;
let server;

const startServer = async () => {
  try {
    await connectDB();
    await connectProducer();
    await runConsumer(); // start listening for payment events

    server = app.listen(PORT, () => logger.info(`Server running on port ${PORT}`));
  } catch (err) {
    logger.error(`Failed to start server: ${err.message}`);
    process.exit(1);
  }
};

startServer();

// Graceful shutdown — important for Kafka connections and in-flight transactions
const shutdown = async (signal) => {
  logger.info(`${signal} received. Shutting down gracefully...`);
  await disconnectProducer();
  if (server) server.close(() => process.exit(0));
  else process.exit(0);
};

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('unhandledRejection', (reason) => {
  logger.error(`Unhandled Rejection: ${reason}`);
  process.exit(1);
});
const logger = require('../utils/logger');

// Centralized error handler — used with express-async-errors so async
// controller/service errors are caught automatically without try/catch spam.
const errorHandler = (err, req, res, next) => {
  logger.error(err.stack);
  const status = err.statusCode || 500;
  res.status(status).json({
    success: false,
    message: err.message || 'Internal Server Error',
  });
};

module.exports = errorHandler;
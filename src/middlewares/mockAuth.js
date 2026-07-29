const mongoose = require('mongoose');

/**
 * TEMPORARY middleware simulating an authenticated user via req.user.
 * Delete this file once real JWT/session auth middleware is added.
 *
 * Testing: pass header `x-mock-user-id: <a valid ObjectId>` to control
 * the sender explicitly; otherwise a random ObjectId is generated.
 */
const mockAuth = (req, res, next) => {
  const headerId = req.headers['x-mock-user-id'];
  const isValid = headerId && mongoose.isValidObjectId(headerId);

  req.user = {
    id: isValid ? headerId : new mongoose.Types.ObjectId().toString(),
  };

  next();
};

module.exports = mockAuth;
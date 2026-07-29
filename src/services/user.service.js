const mongoose = require('mongoose');
const User = require('../models/User.model');

const getBalance = async (userId) => {
  if (!mongoose.isValidObjectId(userId)) {
    const error = new Error('Invalid user ID');
    error.statusCode = 400;
    throw error;
  }

  const user = await User.findById(userId).select('name email balance');
  if (!user) {
    const error = new Error('User not found');
    error.statusCode = 404;
    throw error;
  }

  return user;
};
const listUsers = async () => {
  return User.find().select('name email balance').sort({ name: 1 });
};

const createUser = async ({ name, email, balance }) => {
  const initialBalance = balance !== undefined ? balance : 0;
  return User.create({ name, email, balance: initialBalance });
};

module.exports = { getBalance, listUsers, createUser };
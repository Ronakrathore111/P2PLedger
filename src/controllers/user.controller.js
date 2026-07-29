const userService = require('../services/user.service');

/**
 * @route   GET /api/v1/users/me/balance
 * @desc    Balance lookup for the currently authenticated user
 */
const getMyBalance = async (req, res) => {
  const user = await userService.getBalance(req.user.id);

  res.status(200).json({
    success: true,
    data: { userId: user._id, name: user.name, balance: user.balance.toString() }, // explicit .toString()
  });
};
const getAllUsers = async (req, res) => {
  const users = await userService.listUsers();
  res.status(200).json({ success: true, data: users });
};

const createUser = async (req, res) => {
  const { name, email, balance } = req.body;
  if (!name || !email) {
    const error = new Error('name and email are required');
    error.statusCode = 400;
    throw error;
  }
  const user = await userService.createUser({ name, email, balance });
  res.status(201).json({ success: true, data: user });
};

module.exports = { getMyBalance, getAllUsers, createUser };


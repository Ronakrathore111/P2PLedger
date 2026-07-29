const express = require('express');
const router = express.Router();
const { getMyBalance, getAllUsers, createUser } = require('../controllers/user.controller');
const mockAuth = require('../middlewares/mockAuth');
const userController = require('../controllers/user.controller');

// GET all users to populate the passbook selector
router.get('/users', userController.getAllUsers);

// POST to create a new user account
router.post('/users', userController.createUser);

// GET specific user balance
router.get('/users/me/balance', userController.getMyBalance);

// Public (pre-auth) — demo-only, used by the frontend's account picker
router.get('/', getAllUsers);
router.post('/', createUser);

router.get('/me/balance', mockAuth, getMyBalance);

module.exports = router;
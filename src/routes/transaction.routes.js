const express = require('express');
const router = express.Router();

const { initiateTransaction, getTransactionHistory } = require('../controllers/transaction.controller');
const mockAuth = require('../middlewares/mockAuth');

router.post('/', mockAuth, initiateTransaction);
router.get('/', mockAuth, getTransactionHistory);

module.exports = router;
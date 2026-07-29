const mongoose = require('mongoose');
const { Schema } = mongoose;

const transactionSchema = new Schema(
  {
    senderId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'Sender ID is required'],
    },
    receiverId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'Receiver ID is required'],
    },
    amount: {
      type: Schema.Types.Decimal128,
      required: [true, 'Amount is required'],
      validate: {
        // Decimal128 is an object, not a number — must convert before comparing
        validator: (value) => parseFloat(value.toString()) > 0,
        message: 'Amount must be strictly greater than 0',
      },
    },
    currency: {
      type: String,
      enum: {
        values: ['INR', 'USD', 'EUR'],
        message: '{VALUE} is not a supported currency',
      },
      default: 'INR',
    },
    status: {
      type: String,
      enum: {
        values: ['PENDING', 'PROCESSING', 'COMPLETED', 'FAILED', 'REFUNDED'],
        message: '{VALUE} is not a valid status',
      },
      default: 'PENDING',
    },
    idempotencyKey: {
      type: String,
      required: [true, 'Idempotency key is required'],
      unique: true, // Mongoose auto-creates a unique index on this field
      trim: true,
    },
    remarks: {
      type: String,
      maxlength: [50, 'Remarks cannot exceed 50 characters'],
      trim: true,
    },
  },
  {
    timestamps: true, // adds createdAt / updatedAt
  }
);

// Speeds up "transaction history" queries filtered by user, sorted by recency
transactionSchema.index({ senderId: 1, createdAt: -1 });
transactionSchema.index({ receiverId: 1, createdAt: -1 });
transactionSchema.set('toJSON', {
  transform: (doc, ret) => {
    if (ret.amount) ret.amount = ret.amount.toString(); // Decimal128 -> "500" instead of {$numberDecimal: "500"}
    return ret;
  },
});

module.exports = mongoose.model('Transaction', transactionSchema);
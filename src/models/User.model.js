const mongoose = require('mongoose');
const { Schema } = mongoose;

const userSchema = new Schema(
  {
    name: { type: String, required: true, trim: true },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    balance: {
      type: Schema.Types.Decimal128,
      required: true,
      default: mongoose.Types.Decimal128.fromString('0'),
      validate: {
        validator: (v) => parseFloat(v.toString()) >= 0,
        message: 'Balance cannot be negative',
      },
    },
  },
  { timestamps: true }
);

userSchema.set('toJSON', {
  transform: (doc, ret) => {
    if (ret.balance) ret.balance = ret.balance.toString();
    delete ret.__v;
    return ret;
  },
});

module.exports = mongoose.model('User', userSchema);
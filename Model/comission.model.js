import mongoose from "mongoose";

const comissionSchema = new mongoose.Schema(
  {
    fullname: { type: String },
    isEdit: {
      type: Boolean,
      default: true,
    },
    user: { type: String },
    branch: { type: String },
    accountNo: { type: String, required: true },
    isActive: { type: Boolean, default: false },
    currency: { type: String, required: true },
    credit: { type: Number, required: true },
    debit: { type: Number, required: true },
    transactionId: { type: String, required: true, unique: true, trim: true },
    transactionNo: { type: String },
    transactionType: {
      type: String,
    },
    transferNo: { type: String, default: null },
    details: { type: String, default: null },
  },

  { timestamps: true },
);

export default mongoose.model("Comission", comissionSchema);

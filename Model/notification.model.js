import mongoose from "mongoose";

const notificationSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },

    userName: {
      type: String,
      required: true,
    },

    transactionId: {
      type: String,
      required: true,
    },

    transactionType: {
      type: String,
      default: "",
    },
 accountNo: {
      type: String,
      default: "",
    },

    amount: {
      type: Number,
      default: 0,
    },

    currency: {
      type: String,
      default: "",
    },

    details: {
      type: String,
      default: "",
    },
    action: {
      type: String,
      enum: ["passed", "rejected", "deleted"],
      required: true,
    },

    managerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
    },

    managerName: {
      type: String,
      default: "",
    },

    message: {
      type: String,
      required: true,
    },

    isRead: {
      type: Boolean,
      default: false,
    },
  },
  { timestamps: true }
);

export default mongoose.model("Notification", notificationSchema);

import mongoose from "mongoose";

const editRequestSchema = new mongoose.Schema(
  {
    transactionId: {
      type: String,
      required: true,
      index: true,
    },
    branch: {
      type: String,
      required: true,
    },
    user: {
      type: String,
      required: true,
    },

    // Proposed changes only
    proposedTransactions: {
      type: [mongoose.Schema.Types.Mixed],
      required: true,
    },
    originalTransactions: {
  type: [mongoose.Schema.Types.Mixed],
  required: true,
  default: [],
},
    proposedCommission: {
      type: mongoose.Schema.Types.Mixed,
      default: null,
    },
    proposedVault: {
      type: mongoose.Schema.Types.Mixed,
      default: null,
    },

    status: {
      type: String,
      enum: ["pending", "approved", "rejected"],
      default: "pending",
    },

    managerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },
    managerName: {
      type: String,
      default: "",
    },
    reason: {
      type: String,
      default: "",
    },
  },
  { timestamps: true },
);

editRequestSchema.index({
  transactionId: 1,
  branch: 1,
  status: 1,
});

export default mongoose.model("EditRequest", editRequestSchema);

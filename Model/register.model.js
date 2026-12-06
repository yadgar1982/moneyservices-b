import { Schema, model } from "mongoose";

const registerSchema = new Schema(
  {
    fullname: {
      type: String,
      required: true,
      trim: true,
    },

    accountNo: {
      type: String,
      trim: true,
    },
    customerId: {
      type: String,
      trim: true,
      index: true,
    },
   employeeId: {
  type: String,
  trim: true,
  unique: true,
  sparse: true,
},

isEmployee: {
  type: Boolean,
  default: false,
},

isActive: {
  type: Boolean,
  default: true,
},

faceEnrolled: {
  type: Boolean,
  default: false,
},
    email: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      lowercase: true,
    },

    password: {
      type: String,
    },

    mobile: {
      type: String,
      required: false,
      trim: true,
    },

    country: {
      type: String,
      required: false,
      trim: true,
    },

 address: {
  type: String,
  default: null,
},

    branch: {
      type: String,
      required: false,
    },

    role: {
      type: String,
      required: true,
      lowercase: true,
    },

    reference: {
  type: String,
  trim: true,
  lowercase: true,
},

    profile: {
      type: String,
    },

    // ===== Password Reset =====

    otp: {
      type: String,
      default: null,
    },

    otpExpires: {
      type: Date,
      default: null,
    },

    isOtpVerified: {
      type: Boolean,
      default: false,
    },
  },
  { timestamps: true },
);

registerSchema.index(
  { branch: 1, accountNo: 1 },
  {
    unique: true,
    partialFilterExpression: {
      accountNo: { $type: "string" },
    },
  }
);
export default model("User", registerSchema);

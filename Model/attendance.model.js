import { Schema, model } from "mongoose";

const breakSchema = new Schema(
  {
    type: {
      type: String,
      enum: ["lunch", "emergency"],
      required: true,
    },

    // UTC instant used for accurate duration calculations.
    startTime: {
      type: Date,
      default: null,
    },
    endTime: {
      type: Date,
      default: null,
    },

    // Employee's local wall-clock time, saved separately from UTC Date.
    startLocalDate: { type: String, default: null },
    startLocalTime: { type: String, default: null },
    startTimezone: { type: String, default: null },
    startUtcOffsetMinutes: { type: Number, default: null },

    endLocalDate: { type: String, default: null },
    endLocalTime: { type: String, default: null },
    endTimezone: { type: String, default: null },
    endUtcOffsetMinutes: { type: Number, default: null },

    durationMinutes: {
      type: Number,
      default: 0,
    },
  },
  {
    _id: true,
  },
);

const attendanceSchema = new Schema(
  {
    employeeId: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    branch: {
  type: String,
  required: true,
  trim: true,
},

    employeeCode: {
      type: String,
      required: true,
      trim: true,
    },

    employeeName: {
      type: String,
      required: true,
      trim: true,
    },

    // Employee-local attendance day: YYYY-MM-DD.
    date: {
      type: String,
      required: true,
    },

    // UTC instants. MongoDB Date values are stored/displayed as UTC.
    checkIn: {
      type: Date,
      default: null,
    },
    checkOut: {
      type: Date,
      default: null,
    },

    // Employee-local clock-in wall time and timezone.
    checkInLocalDate: { type: String, default: null },
    checkInLocalTime: { type: String, default: null },
    checkInTimezone: { type: String, default: null },
    checkInUtcOffsetMinutes: { type: Number, default: null },

    // Employee-local clock-out wall time and timezone.
    checkOutLocalDate: { type: String, default: null },
    checkOutLocalTime: { type: String, default: null },
    checkOutTimezone: { type: String, default: null },
    checkOutUtcOffsetMinutes: { type: Number, default: null },

    breaks: {
      type: [breakSchema],
      default: [],
    },

    totalBreakMinutes: {
      type: Number,
      default: 0,
    },

    totalWorkMinutes: {
      type: Number,
      default: 0,
    },

    status: {
      type: String,
      enum: ["present", "late", "checked-out", "incomplete"],
      default: "present",
    },
  },
  {
    timestamps: true,
  },
);

attendanceSchema.index(
  {
    employeeId: 1,
    date: 1,
  },
  {
    unique: true,
  },
);

export default model("Attendance", attendanceSchema);

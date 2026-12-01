
import express from "express";

import {
  clockIn,
  clockOut,
  startBreak,
  endBreak,
  getTodayAttendance,
  verifyEmployeePassword,
  getAttendanceReport,
} from "../../Controller/attendance.controller.js";

import {
  verifyToken,
  verifyAttendanceToken,
  isAdminOrPower,
} from "../../Middleware/auth.middleware.js";


const router = express.Router();
router.post("/clock-in", verifyAttendanceToken, clockIn);
router.post("/clock-out", verifyAttendanceToken, clockOut);
router.post("/break/start", verifyAttendanceToken, startBreak);
router.post("/break/end", verifyAttendanceToken, endBreak);
router.get("/today", verifyAttendanceToken, getTodayAttendance);

router.post(
  "/verify-employee",
  verifyToken,
  verifyEmployeePassword
);


router.get(
  "/report",
  verifyToken,
  isAdminOrPower,
  getAttendanceReport
);


export default router;

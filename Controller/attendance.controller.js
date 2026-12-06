import attendanceSchema from "../Model/attendance.model.js";
import userSchema from "../Model/register.model.js";
import jwt from "jsonwebtoken";
import bcrypt from "bcrypt";

// Set your office timezone in .env
const OFFICE_TIMEZONE = process.env.OFFICE_TIMEZONE || "America/New_York";

// Get office-local date in YYYY-MM-DD format
const getOfficeDate = () => {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: OFFICE_TIMEZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date());

  const values = {};

  parts.forEach((part) => {
    values[part.type] = part.value;
  });

  return `${values.year}-${values.month}-${values.day}`;
};

// Get browser time sent by frontend
const getBrowserTime = (req) => {
  const browserTime = req.body?.clientTime;

  if (browserTime) {
    const parsedTime = new Date(browserTime);

    if (!Number.isNaN(parsedTime.getTime())) {
      return parsedTime;
    }
  }

  return new Date();
};
// Get authenticated employee
const getEmployee = async (req, res) => {
  // This assumes your auth middleware sets req.user._id
  const userId = req.attendanceEmployeeId;

  if (!userId) {
    res.status(401).json({
      msg: "Please login first",
    });

    return null;
  }

  const employee = await userSchema.findById(userId);

  if (!employee) {
    res.status(404).json({
      msg: "User not found",
    });

    return null;
  }

  if (!employee.isEmployee) {
    res.status(403).json({
      msg: "You are not registered as an employee",
    });

    return null;
  }

  if (!employee.isActive) {
    res.status(403).json({
      msg: "Your employee account is inactive",
    });

    return null;
  }

  if (!employee.branch) {
  res.status(403).json({
    msg: "Your employee account has no assigned branch",
  });

  return null;
}

  return employee;
};

// CLOCK IN
export const clockIn = async (req, res) => {
  try {
    const employee = await getEmployee(req, res);

    if (!employee) return;

    // IMPORTANT:
    // Face verification must be enforced by middleware
    // before this controller is used in production.

    const date = getOfficeDate();

    const existingAttendance = await attendanceSchema.findOne({
      employeeId: employee._id,
      date,
      branch: employee.branch,
    });

    if (existingAttendance) {
      return res.status(409).json({
        msg: "You have already clocked in today",
      });
    }

    const attendance = await attendanceSchema.create({
      employeeId: employee._id,
      branch: employee.branch,
      employeeCode: employee.employeeId,
      employeeName: employee.fullname,
      date,

      // Keep existing Clock In timestamp unchanged
      checkIn: new Date(),

      checkInLocalDate: req.body.clientLocalDate || null,
      checkInLocalTime: req.body.clientLocalTime || null,
      checkInTimezone: req.body.clientTimezone || null,
      checkInUtcOffsetMinutes: req.body.clientUtcOffsetMinutes ?? null,

      status: "present",
    });

    return res.status(201).json({
      msg: "Clock-in successful",
      attendance,
    });
  } catch (error) {
    if (error.code === 11000) {
      return res.status(409).json({
        msg: "Attendance already exists for today",
      });
    }

    console.error("CLOCK IN ERROR:", error);

    return res.status(500).json({
      msg: "Failed to clock in",
    });
  }
};

// CLOCK OUT
export const clockOut = async (req, res) => {
  try {
    const employee = await getEmployee(req, res);

    if (!employee) return;

    const date = getOfficeDate();

    const attendance = await attendanceSchema.findOne({
      employeeId: employee._id,
      date,
       branch: employee.branch,
    });

    if (!attendance || !attendance.checkIn) {
      return res.status(400).json({
        msg: "You have not clocked in today",
      });
    }

    if (attendance.checkOut) {
      return res.status(409).json({
        msg: "You have already clocked out",
      });
    }

    // Prevent clock-out during an open break
    const openBreak = attendance.breaks.find(
      (item) => item.startTime && !item.endTime,
    );

    if (openBreak) {
      return res.status(400).json({
        msg: "Please end your break before clocking out",
      });
    }

    const now = new Date();

    const totalMinutes = Math.floor(
      (now.getTime() - attendance.checkIn.getTime()) / 60000,
    );

    const netWorkMinutes = Math.max(
      0,
      totalMinutes - attendance.totalBreakMinutes,
    );

    attendance.checkOut = now;

    // Save browser's local date and time
    attendance.checkOutLocalDate = req.body.clientLocalDate || null;

    attendance.checkOutLocalTime = req.body.clientLocalTime || null;

    attendance.checkOutTimezone = req.body.clientTimezone || null;

    attendance.checkOutUtcOffsetMinutes =
      req.body.clientUtcOffsetMinutes ?? null;

    attendance.totalWorkMinutes = netWorkMinutes;
    attendance.status = "checked-out";

    await attendance.save();

    return res.status(200).json({
      msg: "Clock-out successful",
      attendance,
    });
  } catch (error) {
    console.error("CLOCK OUT ERROR:", error);

    return res.status(500).json({
      msg: "Failed to clock out",
    });
  }
};

// START BREAK
export const startBreak = async (req, res) => {
  try {
    const employee = await getEmployee(req, res);

    if (!employee) return;

    const { type } = req.body;

    if (!["lunch", "emergency"].includes(type)) {
      return res.status(400).json({
        msg: "Break type must be lunch or emergency",
      });
    }

    const date = getOfficeDate();

    const attendance = await attendanceSchema.findOne({
      employeeId: employee._id,
      date,
      branch: employee.branch,
    });

    if (!attendance || !attendance.checkIn) {
      return res.status(400).json({
        msg: "You must clock in before taking a break",
      });
    }

    if (attendance.checkOut) {
      return res.status(400).json({
        msg: "You have already clocked out",
      });
    }

    const openBreak = attendance.breaks.find(
      (item) => item.startTime && !item.endTime,
    );

    if (openBreak) {
      return res.status(409).json({
        msg: "You already have an active break",
      });
    }

    const browserTime = getBrowserTime(req);

    attendance.breaks.push({
      type,
      startTime: browserTime,
      endTime: null,

      startLocalDate: req.body.clientLocalDate || null,
      startLocalTime: req.body.clientLocalTime || null,
      startTimezone: req.body.clientTimezone || null,
      startUtcOffsetMinutes: req.body.clientUtcOffsetMinutes ?? null,

      durationMinutes: 0,
    });

    await attendance.save();

    return res.status(200).json({
      msg: "Break started",
      attendance,
    });
  } catch (error) {
    console.error("START BREAK ERROR:", error);

    return res.status(500).json({
      msg: "Failed to start break",
    });
  }
};

// END BREAK
export const endBreak = async (req, res) => {
  try {
    const employee = await getEmployee(req, res);

    if (!employee) return;

    const date = getOfficeDate();

    const attendance = await attendanceSchema.findOne({
      employeeId: employee._id,
      date,
      branch: employee.branch,
    });

    if (!attendance) {
      return res.status(404).json({
        msg: "Attendance record not found",
      });
    }

    if (attendance.checkOut) {
      return res.status(400).json({
        msg: "You have already clocked out",
      });
    }

    const openBreak = attendance.breaks.find(
      (item) => item.startTime && !item.endTime,
    );

    if (!openBreak) {
      return res.status(400).json({
        msg: "You do not have an active break",
      });
    }

    // Use browser timestamp
    const now = getBrowserTime(req);

    const breakMinutes = Math.max(
      0,
      Math.floor((now.getTime() - openBreak.startTime.getTime()) / 60000),
    );

    openBreak.endTime = now;

    // Save browser local end-time details
    openBreak.endLocalDate = req.body.clientLocalDate || null;

    openBreak.endLocalTime = req.body.clientLocalTime || null;

    openBreak.endTimezone = req.body.clientTimezone || null;

    openBreak.endUtcOffsetMinutes = req.body.clientUtcOffsetMinutes ?? null;

    openBreak.durationMinutes = breakMinutes;

    attendance.totalBreakMinutes += breakMinutes;

    await attendance.save();

    return res.status(200).json({
      msg: "Break ended",
      attendance,
    });
  } catch (error) {
    console.error("END BREAK ERROR:", error);

    return res.status(500).json({
      msg: "Failed to end break",
    });
  }
};
// Get today's attendance

export const getTodayAttendance = async (req, res) => {
  try {
    const employee = await getEmployee(req, res);

    if (!employee) return;

    const date = getOfficeDate();

    const attendance = await attendanceSchema.findOne({
      employeeId: employee._id,
      date,
    });

    if (!attendance) {
      return res.status(200).json({
        success: true,
        status: "not-clocked-in",
        attendance: null,
      });
    }

    const openBreak = attendance.breaks.find(
      (item) => item.startTime && !item.endTime,
    );

    let status = "working";

    if (attendance.checkOut) {
      status = "clocked-out";
    } else if (openBreak) {
      status = "on-break";
    }

    return res.status(200).json({
      success: true,
      status,
      attendance,
    });
  } catch (error) {
    console.error("GET TODAY ATTENDANCE ERROR:", error);

    return res.status(500).json({
      msg: "Failed to get today's attendance",
    });
  }
};


export const getAttendanceReport = async (req, res) => {
  try {
    const { type = "daily", date, month } = req.query;

    let filter = {
  branch: req.branch,
};

    if (type === "daily") {
      if (!date || !/^\d{4}-\d{2}-\d{2}$/.test(date)) {
        return res.status(400).json({
          success: false,
          msg: "A valid date is required (YYYY-MM-DD)",
        });
      }

      filter.date = date;
    } else if (type === "monthly") {
      if (!month || !/^\d{4}-\d{2}$/.test(month)) {
        return res.status(400).json({
          success: false,
          msg: "A valid month is required (YYYY-MM)",
        });
      }

      filter.date = {
        $gte: `${month}-01`,
        $lte: `${month}-31`,
      };
    } else {
      return res.status(400).json({
        success: false,
        msg: "Report type must be daily or monthly",
      });
    }

    const records = await attendanceSchema
      .find(filter)
      .sort({ date: 1, employeeCode: 1 })
      .lean();

    return res.status(200).json({
      success: true,
      count: records.length,
      records,
    });
  } catch (error) {
    console.error("GET ATTENDANCE REPORT ERROR:", error);

    return res.status(500).json({
      success: false,
      msg: "Failed to get attendance report",
    });
  }
};


export const verifyEmployeePassword = async (req, res) => {
  try {
    const { employeeId, password } = req.body;

    if (!employeeId || !password) {
      return res.status(400).json({
        msg: "Employee ID and password are required",
      });
    }

    const employee = await userSchema.findOne({
      employeeId: employeeId.trim(),
      isEmployee: true,
      isActive: true,
      branch: req.branch,
    });

    if (!employee || !employee.password) {
      return res.status(401).json({
        msg: "Invalid Employee ID or password",
      });
    }

    const passwordMatch = await bcrypt.compare(password, employee.password);

    const attendanceToken = jwt.sign(
      {
        employeeId: employee._id.toString(),
        purpose: "attendance",
      },
      process.env.JWT_SECRET,
      {
        expiresIn: "8h",
      },
    );

    if (!passwordMatch) {
      return res.status(401).json({
        msg: "Invalid Employee ID or password",
      });
    }

    const date = getOfficeDate();

    const attendance = await attendanceSchema.findOne({
      employeeId: employee._id,
      date,
      branch: employee.branch,
    });

    let status = "not-clocked-in";

    if (attendance?.checkOut) {
      status = "clocked-out";
    } else if (
      attendance?.breaks?.some((item) => item.startTime && !item.endTime)
    ) {
      status = "on-break";
    } else if (attendance?.checkIn) {
      status = "working";
    }

    return res.status(200).json({
      success: true,
      verified: true,
      attendanceToken,
      employee: {
        employeeId: employee.employeeId,
        fullname: employee.fullname,
      },
      status,
      attendance,
    });
  } catch (error) {
    console.error("VERIFY EMPLOYEE PASSWORD ERROR:", error);

    return res.status(500).json({
      msg: "Employee verification failed",
    });
  }
};

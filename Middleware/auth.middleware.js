import jwt from "jsonwebtoken";
// import rateLimit from "express-rate-limit"

export const verifyToken = (req, res, next) => {
  try {

    const token = req.cookies.authToken;
   console.log("Attendance cookie received:", Boolean(token));

    if (!token) {
      return res.status(401).json({
        msg: "Unauthorized. Token missing.",
      });
    }


    const decoded = jwt.verify(token, process.env.JWT_SECRET);

    req.user = decoded;
    next();
  } catch (err) {
    console.log("JWT Error:", err.message);

    return res.status(401).json({
      msg: "Invalid or expired token.",
    });
  }
};
// allow isAdmin
export const isAdmin=(req,res,next)=>{
  if(req.user?.role !== "admin"){
    console.log("role",req.user.role)
    return res.status(403).json({msg:"Access Denied: Not authorized"})
  }
  next();
};


// Allow only Power users
export const isPower = (req, res, next) => {
  if (req.user?.role !== "power") {
    return res.status(403).json({
      msg: "Access denied: Power only",
    });
  }

  next();
};
// Allow Only user
export const isUser = (req, res, next) => {
  if (req.user?.role !== "user") {
    return res.status(403).json({ message: "Access denied: Not authorized" });
  }
  return next();
};

// Allow Admin or Power users
export const isAdminOrPower = (req, res, next) => {
  const role = req.user?.role;

  if (role !== "admin" && role !== "power") {
    return res.status(403).json({
      msg: "Access denied: Admin or Power only",
    });
  }

  next();
};

export const verifyAttendanceToken = (req, res, next) => {
  try {
    const authHeader = req.headers.authorization;
    const token = authHeader?.startsWith("Bearer ")
      ? authHeader.split(" ")[1]
      : null;
console.log("COOKIE HEADER:", req.headers.cookie);
console.log("ALL COOKIES:", req.cookies);
    if (!token) {
      return res.status(401).json({
        msg: "Employee verification required",
      });
    }

    const decoded = jwt.verify(token, process.env.JWT_SECRET);

    if (decoded.purpose !== "attendance" || !decoded.employeeId) {
      return res.status(401).json({
        msg: "Invalid attendance verification",
      });
    }

    req.attendanceEmployeeId = decoded.employeeId;
    next();
  } catch (error) {
    return res.status(401).json({
      msg: "Attendance verification expired. Verify again.",
    });
  }
};

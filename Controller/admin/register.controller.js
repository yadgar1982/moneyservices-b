import bcrypt from "bcryptjs";
import userSchema from "../../Model/register.model.js";
import counterModel from "../../Model/counter.model.js";
import {
  uploadToS3,
  deleteFromS3,
  getS3FileUrl,
} from "../../services/s3Service.js";

// Create User

export const createUser = async (req, res) => {
  try {
    const data = { ...req.body };

    const email = String(data.email || "")
      .trim()
      .toLowerCase();

    const accountNo = String(data.accountNo || "").trim();

    const role = String(data.role || "")
      .trim()
      .toLowerCase();

    // Convert FormData value into a real Boolean.
    const isEmployee = String(data.isEmployee || "").toLowerCase() === "true";

    // Never trust employee fields sent by the client.
    delete data.employeeId;
    delete data.faceEnrolled;
    delete data.isActive;
    delete data.branch;

    // Customers are never employees.
    const employeeFlag = role !== "customer" && isEmployee;

    // Check duplicate email.
    const existingEmail = await userSchema.findOne({ email });

    if (existingEmail) {
      return res.status(409).json({
        msg: "Email already exists",
      });
    }

    // Customers must have an account number.
    if (role === "customer" && !accountNo) {
      return res.status(400).json({
        msg: "Account number is required",
      });
    }

    // Check duplicate account number for all user types.
    if (accountNo) {
      const existingAccount = await userSchema.findOne({
        accountNo,
        branch: req.branch,
      });

      if (existingAccount) {
        return res.status(409).json({
          msg: "Account number already exists",
        });
      }
    }

    let profile = null;

    // Password rules - preserve existing behavior.
    let passwordToHash;

    if (role === "customer") {
      passwordToHash = `${String(data.fullname || "").trim()}@123456`;
   } else if (
  role === "user" ||
  role === "employee" ||
  role === "admin" ||
  role === "power"
) {
      if (!data.password || !String(data.password).trim()) {
        return res.status(400).json({
          msg: "Password is required for user, admin, and power accounts",
        });
      }

      passwordToHash = data.password;
    } else {
      return res.status(400).json({
        msg: "Invalid user role",
      });
    }

    const salt = await bcrypt.genSalt(10);

    const hashedPassword = await bcrypt.hash(passwordToHash, salt);

    // Generate employee ID only for employees.
    // Generate employee ID only for employees.
    let employeeId;

    if (employeeFlag) {
      const counter = await counterModel.findOneAndUpdate(
        { _id: "employeeId" },
        { $inc: { seq: 1 } },
        {
          new: true,
          upsert: true,
          setDefaultsOnInsert: true,
        },
      );

      employeeId = String(10000 + counter.seq);
    }

    // Upload profile image to S3
    if (req.file) {
      const uploadedProfile = await uploadToS3(req.file, "user-profiles");

      profile = uploadedProfile.key;
    }

    const userData = {
      ...data,
      branch: req.branch,
      email,
      role,

      password: hashedPassword,
      profile,

      // Employee settings.
      isEmployee: employeeFlag,
      isActive: true,
      faceEnrolled: false,
    };

    // Save account number whenever provided.
    if (accountNo) {
      userData.accountNo = accountNo;
    } else {
      delete userData.accountNo;
    }

    // Only employees receive an employee ID.
    if (employeeFlag) {
      userData.employeeId = employeeId;
    } else {
      delete userData.employeeId;
    }

    const user = await userSchema.create(userData);

    // Do not return the hashed password.
    const safeUser = user.toObject();
    delete safeUser.password;

    return res.status(201).json({
      msg: "User created successfully",
      user: safeUser,
    });
  } catch (err) {
    // Handle MongoDB duplicate-key errors.
    if (err.code === 11000) {
      const isAccountDuplicate = !!err.keyPattern?.accountNo;
      const field = Object.keys(err.keyPattern || {})[0];

      return res.status(409).json({
      msg: isAccountDuplicate
  ? "Account number already exists"
  : field === "employeeId"
    ? "Employee ID already exists"
    : "Email already exists",
      });
    }

    console.error("CREATE USER ERROR:", err);

    return res.status(500).json({
      msg: "Failed to create user",
    });
  }
};

//get all users

export const getAllUsers = async (req, res) => {
  try {
    const users = await userSchema
      .find({ branch: req.branch })
      .sort({ _id: -1 });

    const usersWithProfileUrls = await Promise.all(
      users.map(async (user) => {
        const userObject = user.toObject();

        if (
          userObject.profile &&
          userObject.profile.startsWith("user-profiles/")
        ) {
          userObject.profileUrl = await getS3FileUrl(userObject.profile);
        }

        return userObject;
      }),
    );

    res.status(200).json({ data: usersWithProfileUrls });
  } catch (err) {
    return res.status(500).json({ msg: "Internal server error" + err.message });
  }
};

//get user by email:

export const getUserByEmail = async (req, res) => {
  try {
    const email = req.params.email;
    if (!email) return res.status(400).json({ msg: "Email is required" });

    const user = await userSchema.findOne({ email, branch: req.branch });

    if (!user) return res.status(404).json({ msg: "User not found" });

    const userObject = user.toObject();

    // Add signed URL for S3 profile image
    if (userObject.profile && userObject.profile.startsWith("user-profiles/")) {
      userObject.profileUrl = await getS3FileUrl(userObject.profile);
    }

    return res.status(200).json(userObject);
  } catch (err) {
    console.error("GET USER BY EMAIL ERROR:", err);
    return res.status(500).json({ msg: "Failed to get user" });
  }
};

// update user

export const updateUser = async (req, res) => {
  try {
    const data = { ...req.body };
    const id = req.params.id;

    delete data._id;
    delete data.branch;
    // Protect employee fields

delete data.employeeId;
delete data.faceEnrolled;

// Convert FormData strings to actual Booleans
if (req.body.isActive !== undefined) {
  data.isActive = req.body.isActive === "true";
}

if (req.body.isEmployee !== undefined) {
  data.isEmployee = req.body.isEmployee === "true";
}

    // Find existing user
    const existingUser = await userSchema.findOne({
      _id: id,
      branch: req.branch,
    });

    if (!existingUser) {
      return res.status(404).json({
        msg: "User not found",
      });
    }

    let newProfileKey = null;

    // Upload new profile image to S3
    if (req.file) {
      const uploadedProfile = await uploadToS3(req.file, "user-profiles");

      newProfileKey = uploadedProfile.key;
      data.profile = newProfileKey;
    }

    // Update user in MongoDB
    const user = await userSchema.findOneAndUpdate(
      { _id: id, branch: req.branch },
      data,
      { new: true, runValidators: true },
    );

    // If update failed, remove newly uploaded image
    if (!user) {
      if (newProfileKey) {
        await deleteFromS3(newProfileKey).catch(() => {});
      }

      return res.status(404).json({
        msg: "User not found",
      });
    }

    // Delete old S3 image after successful update
    if (
      newProfileKey &&
      existingUser.profile &&
      existingUser.profile.startsWith("user-profiles/")
    ) {
      await deleteFromS3(existingUser.profile);
    }

    // Do not return password
    const safeUser = user.toObject();
    delete safeUser.password;

    return res.status(200).json({
      msg: "User updated successfully",
      data: safeUser,
    });
  } catch (err) {
    console.error("UPDATE USER ERROR:", err);

    return res.status(500).json({
      msg: "Failed to update user",
    });
  }
};

// Update by email

export const updateByEmial = async (req, res) => {
  try {
    const email = req.params.email;
    const data = { ...req.body };
    delete data.branch;
    delete data._id;
    delete data.employeeId;
    delete data.employeeId;
    delete data.faceEnrolled;
    if (!email) {
      return res.status(400).json({
        msg: "Email is required",
      });
    }

    // Find user first
    const existingUser = await userSchema.findOne({
      email,
      branch: req.branch,
    });

    if (!existingUser) {
      return res.status(404).json({
        msg: "User not found",
      });
    }

    // Upload new profile image to S3
    if (req.file) {
      const uploadedProfile = await uploadToS3(req.file, "user-profiles");

      data.profile = uploadedProfile.key;
    }

    // Update password only if provided
    if (data.password && data.password.trim() !== "") {
      const salt = await bcrypt.genSalt(10);
      const hashedPassword = await bcrypt.hash(data.password, salt);
      data.password = hashedPassword;
    } else {
      delete data.password;
    }

    // Update user
    const user = await userSchema.findOneAndUpdate(
      { email, branch: req.branch },
      data,
      { new: true },
    );

    // Delete old S3 profile image after successful update
    if (
      req.file &&
      existingUser.profile &&
      existingUser.profile.startsWith("user-profiles/")
    ) {
      await deleteFromS3(existingUser.profile);
    }

    const safeUser = user.toObject();
    delete safeUser.password;

    return res.status(200).json({
      msg: "User updated successfully",
      data: safeUser,
    });
  } catch (err) {
    console.error("UPDATE USER BY EMAIL ERROR:", err);

    return res.status(500).json({
      msg: "Failed to update user",
    });
  }
};

// delete user

export const deleteUser = async (req, res) => {
  try {
    const { id } = req.params;
    const user = await userSchema.findOne({
      _id: id,
      branch: req.branch,
    });
    if (!user) {
      return res.status(404).json({ msg: "User not found" });
    }
    if (user.profile && user.profile.startsWith("user-profiles/")) {
      await deleteFromS3(user.profile);
    }

    await userSchema.findOneAndDelete({
      _id: id,
      branch: req.branch,
    });
    return res.status(200).json({ msg: "User deleted successfully" });
  } catch (err) {
    console.error(err);
    res.status(500).json({ msg: "Failed to delet user" });
  }
};
// delete user by email

export const deleteUserByEmail = async (req, res) => {
  try {
    const email = req.params.email;

    const user = await userSchema.findOne({
      email,
      branch: req.branch,
    });

    if (!user) {
      return res.status(400).json({
        msg: "User not found",
      });
    }

    // Delete profile image
    if (user.profile && user.profile.startsWith("user-profiles/")) {
      await deleteFromS3(user.profile);
    }

    // Delete user from MongoDB
    await userSchema.findOneAndDelete({ email, branch: req.branch });

    return res.status(200).json({
      msg: "User Deleted Successfully",
    });
  } catch (err) {
    console.error("DELETE USER BY EMAIL ERROR:", err);

    return res.status(500).json({
      msg: "Failed to delete user",
    });
  }
};

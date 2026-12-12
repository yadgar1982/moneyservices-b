import mongoose from "mongoose";
import fs from "fs";
import os from "os";
import path from "path";
import multer from "multer";
import unzipper from "unzipper";
import Backup from "../Model/backup.model.js";
import User from "../Model/register.model.js";
import Transaction from "../Model/transaction.model.js";
import Currency from "../Model/currency.model.js";
import Attendance from "../Model/attendance.model.js";
import Vualt from "../Model/vault.model.js";
import Comission from "../Model/comission.model.js";
import Notifications from "../Model/notification.model.js";
import Branding from "../Model/branding.model.js";
import AutoBackup from "../Model/autoBackup.model.js";
import { zip } from "zip-a-folder";

// create backup

export const createBackup = async (req, res) => {
  let tempDir;
  let zipPath;
  let backupRecord;

  try {
    const branch = req.branch;

    if (!branch) {
      return res.status(400).json({
        success: false,
        message: "Branch is required.",
      });
    }

    const result = await createTemporaryBranchZip(branch);

    tempDir = result.tempDir;
    zipPath = result.zipPath;

    const safeBranch = String(branch).replace(/[^a-zA-Z0-9_-]/g, "_");

    const now = new Date();
    const date = now.toISOString().slice(0, 10);
    const time = now.toISOString().slice(11, 19).replace(/:/g, "-");

    const backupCount = await Backup.countDocuments({ branch });

    const backupName = `Backup-${safeBranch}-${date}-${time}-No${backupCount + 1}.zip`;

    // Save manual backup history
    backupRecord = await Backup.create({
      backupName,
      folder: "Local Download",
      branch: String(branch),
      createdBy: req.user?.name || "System",
      totalCollections: result.totalCollections,
      totalRecords: result.totalRecords,
      status: "Generated",
    });

    res.download(zipPath, backupName, async (err) => {
      try {
        if (err) {
          console.error("Backup download error:", err);

          await Backup.findByIdAndUpdate(backupRecord._id, {
            status: "Failed",
          });
        } else {
          await Backup.findByIdAndUpdate(backupRecord._id, {
            status: "Downloaded",
          });
        }
      } finally {
        if (tempDir) {
          await fs.promises.rm(tempDir, {
            recursive: true,
            force: true,
          });
        }

        if (zipPath) {
          await fs.promises.rm(zipPath, {
            force: true,
          });
        }
      }
    });
  } catch (err) {
    console.error("Manual backup error:", err);

    if (!res.headersSent) {
      return res.status(500).json({
        success: false,
        message: err.message,
      });
    }
  }
};

export const createScheduledBackup = async (createdBy = "System", branch) => {
  let tempDir;
  let tempZipPath;

  try {
    if (!branch) {
      throw new Error("Branch is required to create a backup.");
    }

    // Render Persistent Disk: configure BACKUP_STORAGE_DIR=/var/data/backups
    const backupStorageDir =
      process.env.BACKUP_STORAGE_DIR || path.join(process.cwd(), "backups");

    await fs.promises.mkdir(backupStorageDir, { recursive: true });

    // Create the same 8-collection ZIP used by manual backup
    const result = await createTemporaryBranchZip(branch);

    tempDir = result.tempDir;
    tempZipPath = result.zipPath;

    const safeBranch = String(branch).replace(/[^a-zA-Z0-9_-]/g, "_");

    const now = new Date();
    const date = now.toISOString().slice(0, 10);
    const time = now.toISOString().slice(11, 19).replace(/:/g, "-");

    const backupCount = await Backup.countDocuments({ branch });

    const backupName = `Backup-${safeBranch}-${date}-${time}-No${backupCount + 1}.zip`;

    // Save ZIP on persistent disk until an Admin/Power downloads it
    const storedZipPath = path.join(backupStorageDir, backupName);

    await fs.promises.copyFile(tempZipPath, storedZipPath);

    const backup = await Backup.create({
      backupName,
      folder: backupName,
      branch: String(branch),
      createdBy,
      totalCollections: result.totalCollections,
      totalRecords: result.totalRecords,
      status: "Waiting",
    });

    // Retention: remove older backup ZIPs and their history records
    const settings = await AutoBackup.findOne();

    if (settings && settings.retention > 0) {
      const backups = await Backup.find({ branch }).sort({
        createdAt: -1,
      });

      if (backups.length > settings.retention) {
        const oldBackups = backups.slice(settings.retention);

        for (const oldBackup of oldBackups) {
          const oldZipPath = path.join(backupStorageDir, oldBackup.folder);

          await fs.promises.rm(oldZipPath, { force: true });
          await Backup.findByIdAndDelete(oldBackup._id);
        }
      }
    }

    return backup;
  } catch (err) {
    console.error("Scheduled backup creation error:", err);
    throw err;
  } finally {
    // Remove temporary working files, not the persistent ZIP
    if (tempDir) {
      await fs.promises.rm(tempDir, {
        recursive: true,
        force: true,
      });
    }

    if (tempZipPath) {
      await fs.promises.rm(tempZipPath, { force: true });
    }
  }
};

// get backups
export const getAllBackups = async (req, res) => {
  try {
    const backups = await Backup.find({ branch: req.branch }).sort({
      createdAt: -1,
    });

    res.status(200).json({
      success: true,
      backups,
    });
  } catch (err) {
    res.status(500).json({
      success: false,
      message: err.message,
    });
  }
};

// Restore backup

export const restoreBackup = async (req, res) => {
  try {
    const { id } = req.params;
    const branch = req.branch;

    if (!branch) {
      return res.status(400).json({
        success: false,
        message: "Branch is required for restoration.",
      });
    }

    // Find backup belonging to this branch only
    const backup = await Backup.findOne({
      _id: id,
      branch,
    });

    if (!backup) {
      return res.status(404).json({
        success: false,
        message: "Backup not found.",
      });
    }

    const backupDir = path.join(process.cwd(), "backups", backup.folder);

    if (!fs.existsSync(backupDir)) {
      return res.status(404).json({
        success: false,
        message: "Backup folder not found.",
      });
    }

    // Read and validate backup JSON files
    const readBackupFile = (fileName) => {
      const filePath = path.join(backupDir, fileName);

      if (!fs.existsSync(filePath)) {
        throw new Error(`${fileName} is missing from the backup.`);
      }

      const data = JSON.parse(fs.readFileSync(filePath, "utf8"));

      if (!Array.isArray(data)) {
        throw new Error(`${fileName} must contain an array.`);
      }

      return data;
    };

    // Read branch-specific collections
    const users = readBackupFile("users.json");
    const notifications = readBackupFile("notifications.json");
    const transactions = readBackupFile("transactions.json");
    const commissions = readBackupFile("commissions.json");
    const attendances = readBackupFile("attendances.json");
    const vaults = readBackupFile("vaults.json");
    const currencies = readBackupFile("currencies.json");
    const brandings = readBackupFile("brandings.json");

    // Verify every branch-specific record belongs to this branch
    const branchCollections = [
      users,
      transactions,
      commissions,
      attendances,
      vaults,
      currencies,
      brandings,
    ];

    for (const collection of branchCollections) {
      const invalidRecord = collection.some(
        (record) => String(record.branch) !== String(branch),
      );

      if (invalidRecord) {
        throw new Error("Backup contains records belonging to another branch.");
      }
    }

    // Verify notifications belong to users in this backup
    const backupUserIds = new Set(users.map((user) => String(user._id)));

    const invalidNotification = notifications.some(
      (notification) => !backupUserIds.has(String(notification.userId)),
    );

    if (invalidNotification) {
      throw new Error(
        "Backup contains notifications belonging to users outside this branch.",
      );
    }

    // Find existing branch users BEFORE deleting them
    const branchUsers = await User.find({
      branch,
    }).select("_id");

    const branchUserIds = branchUsers.map((user) => user._id);

    // Delete existing notifications belonging to this branch
    await Notifications.deleteMany({
      userId: { $in: branchUserIds },
    });

    // Delete existing branch-specific records
    await User.deleteMany({ branch });
    await Transaction.deleteMany({ branch });
    await Comission.deleteMany({ branch });
    await Attendance.deleteMany({ branch });
    await Vualt.deleteMany({ branch });
    await Currency.deleteMany({ branch });
    await Branding.deleteMany({ branch });

    // Restore users first
    if (users.length) {
      await User.insertMany(users);
    }

    // Restore branch notifications
    if (notifications.length) {
      await Notifications.insertMany(notifications);
    }

    // Restore transactions
    if (transactions.length) {
      await Transaction.insertMany(transactions);
    }

    // Restore commissions
    if (commissions.length) {
      await Comission.insertMany(commissions);
    }

    // Restore attendance
    if (attendances.length) {
      await Attendance.insertMany(attendances);
    }

    // Restore vault
    if (vaults.length) {
      await Vualt.insertMany(vaults);
    }

    return res.status(200).json({
      success: true,
      message: "Branch database restored successfully.",
      restored: {
        users: users.length,
        notifications: notifications.length,
        transactions: transactions.length,
        commissions: commissions.length,
        attendances: attendances.length,
        vaults: vaults.length,
      },
    });
  } catch (err) {
    console.error("Restore backup error:", err);

    return res.status(500).json({
      success: false,
      message: err.message,
    });
  }
};

// delete
export const deleteBackup = async (req, res) => {
  try {
    const { id } = req.params;

    const backup = await Backup.findOne({
      _id: id,
      branch: req.branch,
    });

    if (!backup) {
      return res.status(404).json({
        success: false,
        message: "Backup not found",
      });
    }

    const backupDir = path.join(process.cwd(), "backups", backup.folder);

    // Delete backup folder
    if (fs.existsSync(backupDir)) {
      fs.rmSync(backupDir, {
        recursive: true,
        force: true,
      });
    }

    // Delete backup record
    await Backup.findByIdAndDelete(id);

    res.status(200).json({
      success: true,
      message: "Backup deleted successfully.",
    });
  } catch (err) {
    res.status(500).json({
      success: false,
      message: err.message,
    });
  }
};

// download
export const downloadBackup = async (req, res) => {
  try {
    const { id } = req.params;

    const backup = await Backup.findOne({
      _id: id,
      branch: req.branch,
    });

    if (!backup) {
      return res.status(404).json({
        success: false,
        message: "Backup not found.",
      });
    }

    const backupDir = path.join(process.cwd(), "backups", backup.folder);

    if (!fs.existsSync(backupDir)) {
      return res.status(404).json({
        success: false,
        message: "Backup folder not found.",
      });
    }

    const zipPath = path.join(process.cwd(), "backups", `${backup.folder}.zip`);

    await zip(backupDir, zipPath);

    res.download(zipPath, `${backup.folder}.zip`, (err) => {
      if (!err && fs.existsSync(zipPath)) {
        fs.unlinkSync(zipPath); // Delete the temporary ZIP after download
      }
    });
  } catch (err) {
    console.error(err);

    res.status(500).json({
      success: false,
      message: err.message,
    });
  }
};

export const uploadBackupZip = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 100 * 1024 * 1024, // Maximum 100 MB
  },
  fileFilter: (req, file, cb) => {
    if (!file.originalname.toLowerCase().endsWith(".zip")) {
      return cb(new Error("Only ZIP backup files are allowed."));
    }

    cb(null, true);
  },
}).single("backup");

const readUploadedBackupZip = async (buffer) => {
  const directory = await unzipper.Open.buffer(buffer);

  const requiredFiles = [
    "users.json",
    "notifications.json",
    "transactions.json",
    "commissions.json",
    "vaults.json",
    "attendances.json",
    "currencies.json",
    "brandings.json",
  ];

  const backupData = {};

  for (const fileName of requiredFiles) {
    const entry = directory.files.find((file) => file.path === fileName);

    if (!entry) {
      throw new Error(`${fileName} is missing from the ZIP backup.`);
    }

    const content = await entry.buffer();
    const data = JSON.parse(content.toString("utf8"));

    if (!Array.isArray(data)) {
      throw new Error(`${fileName} must contain an array.`);
    }

    backupData[fileName] = data;
  }

  return backupData;
};

export const restoreBackupUpload = async (req, res) => {
  let session;

  try {
    const branch = req.branch;

    if (!branch) {
      return res.status(400).json({
        success: false,
        message: "Branch is required for restoration.",
      });
    }

    if (!req.file) {
      return res.status(400).json({
        success: false,
        message: "Please select a ZIP backup file.",
      });
    }

    // Read and validate ZIP
    const backupData = await readUploadedBackupZip(req.file.buffer);

    const {
      "users.json": users,
      "notifications.json": notifications,
      "transactions.json": transactions,
      "commissions.json": commissions,
      "vaults.json": vaults,
      "attendances.json": attendances,
      "currencies.json": currencies,
      "brandings.json": brandings,
    } = backupData;

    // Verify all branch records
    const branchCollections = [
      users,
      transactions,
      commissions,
      vaults,
      attendances,
      currencies,
      brandings,
    ];
    for (const collection of branchCollections) {
      const invalidRecord = collection.some(
        (record) => String(record.branch) !== String(branch),
      );

      if (invalidRecord) {
        throw new Error("Backup contains records belonging to another branch.");
      }
    }

    // Verify notification ownership
    const backupUserIds = new Set(users.map((user) => String(user._id)));

    const invalidNotification = notifications.some(
      (notification) => !backupUserIds.has(String(notification.userId)),
    );

    if (invalidNotification) {
      throw new Error(
        "Backup contains notifications belonging to users outside this branch.",
      );
    }

    // Start MongoDB transaction
    session = await mongoose.startSession();

    await session.withTransaction(async () => {
      // Find existing branch users
      const existingUsers = await User.find({ branch })
        .select("_id")
        .session(session)
        .lean();

      const existingUserIds = existingUsers.map((user) => user._id);

      // Remove existing branch notifications
      await Notifications.deleteMany(
        { userId: { $in: existingUserIds } },
        { session },
      );

      // Remove existing branch records
      await Promise.all([
        User.deleteMany({ branch }, { session }),
        Transaction.deleteMany({ branch }, { session }),
        Comission.deleteMany({ branch }, { session }),
        Vualt.deleteMany({ branch }, { session }),
        Attendance.deleteMany({ branch }, { session }),
        Currency.deleteMany({ branch }, { session }),
        Branding.deleteMany({ branch }, { session }),
      ]);

      // Restore users first
      if (users.length) {
        await User.insertMany(users, {
          session,
          ordered: true,
        });
      }

      // Restore transactions
      if (transactions.length) {
        await Transaction.insertMany(transactions, {
          session,
          ordered: true,
        });
      }

      // Restore commissions
      if (commissions.length) {
        await Comission.insertMany(commissions, {
          session,
          ordered: true,
        });
      }

      // Restore vaults
      if (vaults.length) {
        await Vualt.insertMany(vaults, {
          session,
          ordered: true,
        });
      }

      // Restore currencies
      if (currencies.length) {
        await Currency.insertMany(currencies, {
          session,
          ordered: true,
        });
      }

      // Restore brandings
      if (brandings.length) {
        await Branding.insertMany(brandings, {
          session,
          ordered: true,
        });
      }
      // Restore attendance
      if (attendances.length) {
        await Attendance.insertMany(attendances, {
          session,
          ordered: true,
        });
      }

      // Restore notifications
      if (notifications.length) {
        await Notifications.insertMany(notifications, {
          session,
          ordered: true,
        });
      }
    });
    // Save restore history in MongoDB
    const totalRecords =
      users.length +
      notifications.length +
      transactions.length +
      commissions.length +
      vaults.length +
      attendances.length +
      currencies.length +
      brandings.length;

    await Backup.create({
      backupName: req.file.originalname,
      folder: "Restored from Computer",
      branch: String(branch),
      totalCollections: 8,
      totalRecords,
      status: "Restored",
    });

    return res.status(200).json({
      success: true,
      message: "Branch backup restored successfully.",
      restored: {
        users: users.length,
        notifications: notifications.length,
        transactions: transactions.length,
        commissions: commissions.length,
        vaults: vaults.length,
        attendances: attendances.length,
        currencies: currencies.length,
        brandings: brandings.length,
      },
    });
  } catch (err) {
    console.error("Backup restoration error:", err);

    return res.status(400).json({
      success: false,
      message: err.message || "Backup restoration failed.",
    });
  } finally {
    if (session) {
      await session.endSession();
    }
  }
};

const createTemporaryBranchZip = async (branch) => {
  if (!branch) {
    throw new Error("Branch is required.");
  }

  const users = await User.find({ branch }).lean();

  const notifications = await Notifications.find({
    userId: { $in: users.map((user) => user._id) },
  }).lean();

  const transactions = await Transaction.find({ branch }).lean();
  const commissions = await Comission.find({ branch }).lean();
  const vaults = await Vualt.find({ branch }).lean();
  const attendances = await Attendance.find({ branch }).lean();

  const currencies = await Currency.find({ branch }).lean();
  const brandings = await Branding.find({ branch }).lean();

  const tempDir = await fs.promises.mkdtemp(
    path.join(os.tmpdir(), "money-services-backup-"),
  );

  try {
    const backupData = {
      "users.json": users,
      "notifications.json": notifications,
      "transactions.json": transactions,
      "commissions.json": commissions,
      "vaults.json": vaults,
      "attendances.json": attendances,
      "currencies.json": currencies,
      "brandings.json": brandings,
    };

    for (const [fileName, data] of Object.entries(backupData)) {
      await fs.promises.writeFile(
        path.join(tempDir, fileName),
        JSON.stringify(data, null, 2),
      );
    }

    const safeBranch = String(branch).replace(/[^a-zA-Z0-9_-]/g, "_");

    const zipPath = path.join(
      os.tmpdir(),
      `Backup-${safeBranch}-${Date.now()}.zip`,
    );
    await zip(tempDir, zipPath);

    const totalCollections = Object.keys(backupData).length;

    const totalRecords = Object.values(backupData).reduce(
      (total, records) => total + records.length,
      0,
    );

    return {
      tempDir,
      zipPath,
      totalCollections,
      totalRecords,
    };
  } catch (error) {
    await fs.promises.rm(tempDir, {
      recursive: true,
      force: true,
    });

    throw error;
  }
};

// Get scheduled backups waiting for download
export const getPendingAutomaticBackups = async (req, res) => {
  try {
    const backups = await Backup.find({
      status: "Waiting",
    })
      .sort({ createdAt: 1 })
      .select("_id backupName branch totalCollections totalRecords createdAt")
      .lean();

    return res.status(200).json({
      success: true,
      backups,
    });
  } catch (err) {
    console.error("Pending backups error:", err);

    return res.status(500).json({
      success: false,
      message: "Failed to get pending backups.",
    });
  }
};

// Download a scheduled backup
export const downloadAutomaticBackup = async (req, res) => {
  try {
    const backup = await Backup.findOne({
      _id: req.params.id,
      status: "Waiting",
    });

    if (!backup) {
      return res.status(404).json({
        success: false,
        message: "Pending backup not found.",
      });
    }

    const backupStorageDir =
      process.env.BACKUP_STORAGE_DIR || path.join(process.cwd(), "backups");

    // Prevent path traversal
    const safeFileName = path.basename(backup.folder);
    const zipPath = path.join(backupStorageDir, safeFileName);

    if (!fs.existsSync(zipPath)) {
      return res.status(404).json({
        success: false,
        message: "Backup file not found.",
      });
    }

    res.download(zipPath, backup.backupName, async (err) => {
      if (err) {
        console.error("Automatic backup download error:", err);
        return;
      }

      try {
        await fs.promises.rm(zipPath, { force: true });

        await Backup.findByIdAndUpdate(backup._id, {
          status: "Downloaded",
        });

        console.log("Automatic backup downloaded:", backup.backupName);
      } catch (cleanupError) {
        console.error("Backup cleanup error:", cleanupError);
      }
    });
  } catch (err) {
    console.error("Automatic backup download error:", err);

    if (!res.headersSent) {
      return res.status(500).json({
        success: false,
        message: "Failed to download backup.",
      });
    }
  }
};

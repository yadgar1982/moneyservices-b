
import express from "express";
import { branchMiddleware } from "../../Middleware/branch.middleware.js";
import {
  verifyToken,
  isAdminOrPower,
} from "../../Middleware/auth.middleware.js";

import {
  createBackup,
  getAllBackups,
  restoreBackup,
  restoreBackupUpload,
  uploadBackupZip,
  deleteBackup,
  downloadBackup,
  getPendingAutomaticBackups,
  downloadAutomaticBackup,
} from "../../Controller/backup.controller.js";

const backupRouter = express.Router();

backupRouter.use(
  verifyToken,
  branchMiddleware,
  isAdminOrPower
);

// Manual backup
backupRouter.post("/create", createBackup);

// Get backup history
backupRouter.get("/", getAllBackups);

// Restore backup
backupRouter.post("/restore/:id", restoreBackup);

// Delete backup
backupRouter.delete("/:id", deleteBackup);

// Manual download
backupRouter.get("/download/:id", downloadBackup);

// Automatic backup routes
backupRouter.get(
  "/automatic/pending",
  getPendingAutomaticBackups
);

backupRouter.get(
  "/automatic/download/:id",
  downloadAutomaticBackup
);

// Restore uploaded ZIP
backupRouter.post(
  "/restore-upload",
  uploadBackupZip,
  restoreBackupUpload
);

export default backupRouter;

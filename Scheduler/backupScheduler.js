
import cron from "node-cron";
import AutoBackup from "../Model/autoBackup.model.js";
import Branch from "../Model/branch.model.js";
import { createScheduledBackup } from "../Controller/backup.controller.js";

console.log("✅ Backup Scheduler Started");

cron.schedule("* * * * *", async () => {
  console.log("⏰ Checking scheduler...");

  try {
    const settings = await AutoBackup.findOne();

    if (!settings || !settings.enabled) {
      console.log("Automatic backup disabled or settings not found");
      return;
    }

    const now = new Date();

    const currentTime = `${String(now.getHours()).padStart(2, "0")}:${String(
      now.getMinutes()
    ).padStart(2, "0")}`;

    console.log("Current:", currentTime);
    console.log("Saved:", settings.time);

    if (currentTime !== settings.time) {
      return;
    }

    // Get all branches
    const branches = await Branch.find().lean();

    if (!branches.length) {
      console.log("No branches found");
      return;
    }

    console.log(`📦 Creating backups for ${branches.length} branches...`);

    // Create a separate backup for each branch
    for (const branchRecord of branches) {
      console.log(`Backing up branch: ${branchRecord.branch}`);

      await createScheduledBackup("System", branchRecord.branch);

      console.log(`✅ Backup completed: ${branchRecord.branch}`);
    }

    console.log("✅ All branch backups completed");

  } catch (err) {
    console.error("Scheduled backup error:", err);
  }
});

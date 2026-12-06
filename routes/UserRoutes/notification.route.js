import express from "express";
import {
  getMyNotifications,
    getUnreadNotificationCount,
  markNotificationRead,
} from "../../Controller/notification.controller.js"
import { verifyToken } from "../../Middleware/auth.middleware.js";

const router = express.Router();

router.get("/my", verifyToken, getMyNotifications);

router.put("/read/:id", verifyToken, markNotificationRead);

router.get("/unread-count", verifyToken, getUnreadNotificationCount);
export default router;
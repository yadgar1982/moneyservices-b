
import Notification from "../Model/notification.model.js";

// Get notifications for the logged-in user
export const getMyNotifications = async (req, res) => {
  try {
    const userId =
      req.user?.id ||
      req.user?._id ||
      req.user?.userId;

    if (!userId) {
      return res.status(401).json({
        success: false,
        message: "Unauthorized",
      });
    }

    const notifications = await Notification.find({
      userId,
    }).sort({ createdAt: -1 });

    return res.status(200).json({
      success: true,
      data: notifications,
    });
  } catch (err) {
    console.error("Get notifications error:", err);

    return res.status(500).json({
      success: false,
      message: "Failed to get notifications",
      error: err.message,
    });
  }
};

// Get unread passed notification count
export const getUnreadNotificationCount = async (req, res) => {
  try {
    const userId =
      req.user?.id ||
      req.user?._id ||
      req.user?.userId;

    if (!userId) {
      return res.status(401).json({
        success: false,
        message: "Unauthorized",
      });
    }

    const count = await Notification.countDocuments({
  userId,
    });

    return res.status(200).json({
      success: true,
      count,
    });
  } catch (err) {
    console.error("Unread notification count error:", err);

    return res.status(500).json({
      success: false,
      message: "Failed to get unread notification count",
      error: err.message,
    });
  }
};
// Mark one notification as read
export const markNotificationRead = async (req, res) => {
  try {
    const userId =
      req.user?.id ||
      req.user?._id ||
      req.user?.userId;

    if (!userId) {
      return res.status(401).json({
        success: false,
        message: "Unauthorized",
      });
    }

    const notification = await Notification.findOneAndUpdate(
      {
        _id: req.params.id,
        userId,
      },
      {
        $set: { isRead: true },
      },
      { new: true }
    );

    if (!notification) {
      return res.status(404).json({
        success: false,
        message: "Notification not found",
      });
    }

    return res.status(200).json({
      success: true,
      message: "Notification marked as read",
      data: notification,
    });
  } catch (err) {
    console.error("Mark notification read error:", err);

    return res.status(500).json({
      success: false,
      message: "Failed to mark notification as read",
      error: err.message,
    });
  }
};
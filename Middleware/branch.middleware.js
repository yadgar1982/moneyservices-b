
import User from "../Model/register.model.js";

export const branchMiddleware = async (req, res, next) => {
  try {
    const userId = req.user?.id || req.user?._id;

    if (!userId) {
      return res.status(401).json({
        msg: "Authentication required.",
      });
    }

    const user = await User.findById(userId)
      .select("_id fullname email role branch isActive")
      .lean();

    if (!user) {
      return res.status(401).json({
        msg: "User not found.",
      });
    }

    if (user.isActive === false) {
      return res.status(403).json({
        msg: "Your account is inactive.",
      });
    }

    if (!user.branch?.trim()) {
      return res.status(403).json({
        msg: "Your account has no assigned branch.",
      });
    }

    req.branch = user.branch.trim();
    req.user.branch = req.branch;

    next();
  } catch (error) {
    console.error("BRANCH MIDDLEWARE ERROR:", error);

    return res.status(500).json({
      msg: "Unable to verify branch.",
    });
  }
};

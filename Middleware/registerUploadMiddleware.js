
import multer from "multer";

const storage = multer.memoryStorage();

const fileFilter = (req, file, cb) => {
  const allowedTypes = [
    "image/jpeg",
    "image/png",
    "image/webp",
    "image/tiff",
  ];

  if (!allowedTypes.includes(file.mimetype)) {
    return cb(
      new Error("Only JPEG, PNG, WEBP, and TIFF images are allowed"),
      false,
    );
  }

  cb(null, true);
};

export const registerUpload = multer({
  storage,
  fileFilter,
  limits: {
    fileSize: 200 * 1024, // 200 KB
  },
});


import multer from "multer";

// Store uploaded files temporarily in memory.
// Files will be uploaded directly to AWS S3 by the controller.
const storage = multer.memoryStorage();

// Allow images and PDF documents
const fileFilter = (req, file, cb) => {
  const allowed = [
    "image/jpeg",
    "image/jpg",
    "image/png",
    "image/webp",
    "image/tiff",
    "application/pdf",
  ];

  if (!allowed.includes(file.mimetype)) {
    return cb(
      new Error(
        "Only JPEG, JPG, PNG, WEBP, TIFF images and PDF documents are allowed"
      ),
      false
    );
  }

  cb(null, true);
};

// Transaction upload middleware
export const upload = multer({
  storage,
  fileFilter,
  limits: {
    fileSize: 5 * 1024 * 1024, // 5 MB
  },
});

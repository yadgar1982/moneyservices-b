import {
  PutObjectCommand,
  DeleteObjectCommand,
  GetObjectCommand,
} from "@aws-sdk/client-s3";

import { getSignedUrl } from "@aws-sdk/s3-request-presigner";

import { randomUUID } from "crypto";
import s3 from "../config/s3.js";

const bucketName = process.env.AWS_S3_BUCKET_NAME;

// Upload a file to S3
export const uploadToS3 = async (file, folder) => {
  if (!file || !file.buffer) {
    throw new Error("File buffer is missing");
  }

  if (!bucketName) {
    throw new Error("AWS S3 bucket name is missing");
  }

  const safeFolder = folder.replace(/^\/+|\/+$/g, "");

  const extension = file.originalname
    ? file.originalname.split(".").pop().toLowerCase()
    : "";

  const fileName = `${randomUUID()}${extension ? `.${extension}` : ""}`;

  const key = `${safeFolder}/${fileName}`;

  await s3.send(
    new PutObjectCommand({
      Bucket: bucketName,
      Key: key,
      Body: file.buffer,
      ContentType: file.mimetype || "application/octet-stream",
    }),
  );

  return {
    key,
    bucket: bucketName,
    fileName,
  };
};

// Delete a file from S3
export const deleteFromS3 = async (key) => {
  if (!key) return;

  await s3.send(
    new DeleteObjectCommand({
      Bucket: bucketName,
      Key: key,
    }),
  );
};


// 5. Add this new function at the bottom
export const getS3FileUrl = async (key) => {
  if (!key || !bucketName) {
    return null;
  }

  const command = new GetObjectCommand({
    Bucket: bucketName,
    Key: key,
  });

  return getSignedUrl(s3, command, {
    expiresIn: 3600,
  });
};
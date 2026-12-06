import fs from "fs/promises";
import path from "path";
import { fileURLToPath } from "url";
import transactionSchema from "../Model/transaction.model.js";
import transactionCounterSchema from "../Model/transactionCounter.model.js";
import Notification from "../Model/notification.model.js";
import User from "../Model/register.model.js";
import {
  uploadToS3,
  deleteFromS3,
  getS3FileUrl,
} from "../services/s3Service.js";

// Generate signed URLs for S3 transaction attachments.
// Keep legacy local paths unchanged.
const addTransactionFileUrls = async (transaction) => {
  const record = transaction.toObject
    ? transaction.toObject()
    : { ...transaction };

  const getFileUrl = async (key) => {
    if (!key || /^uploads[\\/]/i.test(key)) {
      return null;
    }

    return await getS3FileUrl(key);
  };

  return {
    ...record,
    imageUrl: await getFileUrl(record.image),
    signatureUrl: await getFileUrl(record.signature),
    documentsUrl: await getFileUrl(record.documents),
  };
};

export const generateTransactionId = async (req, res) => {
  try {
    const { fullname } = req.body;

    if (!fullname || !fullname.trim()) {
      return res.status(400).json({
        msg: "User name is required",
      });
    }

    const prefix = fullname
      .replace(/[^a-zA-Z]/g, "")
      .substring(0, 3)
      .toUpperCase();

    if (prefix.length !== 3) {
      return res.status(400).json({
        msg: "User name must contain at least three letters",
      });
    }

    let counter;

    try {
      counter = await transactionCounterSchema.findOneAndUpdate(
        { _id: prefix },
        { $inc: { sequence: 1 } },
        {
          new: true,
          upsert: true,
          setDefaultsOnInsert: true,
        },
      );
    } catch (error) {
      // Another request may have created this prefix first.
      if (error.code !== 11000) throw error;

      counter = await transactionCounterSchema.findOneAndUpdate(
        { _id: prefix },
        { $inc: { sequence: 1 } },
        { new: true },
      );
    }

    if (!counter || counter.sequence > 99999999) {
      return res.status(409).json({
        msg: `The ${prefix} transaction ID limit has been reached`,
      });
    }

    const transactionId = `${prefix}-${String(counter.sequence).padStart(
      8,
      "0",
    )}`;

    return res.status(200).json({
      transactionId,
    });
  } catch (error) {
    console.error("GENERATE TRANSACTION ID ERROR:", error);

    return res.status(500).json({
      msg: error.message || "Failed to generate transaction ID",
    });
  }
};

// Create Transaction
export const create = async (req, res) => {
  try {
    const { _id, ...data } = req.body;

    // Upload attachments directly to S3
    const documents = req.files?.documents?.[0]
      ? (await uploadToS3(req.files.documents[0], "transactions")).key
      : null;

    const image = req.files?.image?.[0]
      ? (await uploadToS3(req.files.image[0], "transactions")).key
      : null;

    const signature = req.files?.signature?.[0]
      ? (await uploadToS3(req.files.signature[0], "transactions")).key
      : null;

    // Save S3 keys in MongoDB
    const transaction = await transactionSchema.create({
      ...data,
      branch: req.branch,
      image,
      signature,
      documents,
    });

    return res.status(201).json({
      msg: "Transaction created successfully",
      data: transaction,
    });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ msg: err.message });
  }
};

//get all transactions

export const getAllTransactions = async (req, res) => {
  try {
    const transactions = await transactionSchema
      .find({ branch: req.branch })
      .sort({ _id: -1 });

    const data = await Promise.all(transactions.map(addTransactionFileUrls));

    return res.status(200).json({ data });
  } catch (err) {
    return res.status(500).json({
      msg: "Internal server error",
      error: err.message,
    });
  }
};

// Get transaction by Id

export const getTransactionById = async (req, res) => {
  try {
    const { id } = req.params;

    if (!id) {
      return res.status(400).json({ msg: "ID is required" });
    }

    const transactions = await transactionSchema.find({
      transactionId: id,
      branch: req.branch,
    });

    if (!transactions || transactions.length === 0) {
      return res.status(404).json({ msg: "Transaction not found" });
    }

    const data = await Promise.all(transactions.map(addTransactionFileUrls));

    return res.status(200).json({ data });
  } catch (err) {
    return res.status(500).json({
      msg: "Internal server error",
      error: err.message,
    });
  }
};

// get transaction by Account No

export const getTransactionByAccountNo = async (req, res) => {
  try {
    const { accountNo } = req.params;

    if (!accountNo) {
      return res.status(400).json({
        msg: "Account number is required",
      });
    }

    const transaction = await transactionSchema.findOne({
      accountNo,
      branch: req.branch,
    });

    if (!transaction) {
      return res.status(404).json({
        msg: "Transaction not found",
      });
    }

    const data = await addTransactionFileUrls(transaction);

    return res.status(200).json({ data });
  } catch (err) {
    return res.status(500).json({
      msg: "Internal server error",
      error: err.message,
    });
  }
};

export const updateTransaction = async (req, res) => {
  try {
    const { id } = req.params;
    const data = req.body;

    if (!id) {
      return res.status(400).json({
        msg: "transactionId is required",
      });
    }

    // ==========================================
    // PROTECT SYSTEM FIELDS
    // ==========================================
    delete data._id;
    delete data.transactionId;

    // ==========================================
    // UPLOAD NEW ATTACHMENTS DIRECTLY TO S3
    // ==========================================

    const image = req.files?.image?.[0]
      ? (await uploadToS3(req.files.image[0], "transactions")).key
      : undefined;

    const signature = req.files?.signature?.[0]
      ? (await uploadToS3(req.files.signature[0], "transactions")).key
      : undefined;

    const uploadedDocument =
      req.files?.documents?.[0] || req.files?.document?.[0];

    const documentFile = uploadedDocument
      ? (await uploadToS3(uploadedDocument, "transactions")).key
      : undefined;
    // ==========================================
    // GET EXISTING TRANSACTIONS
    // ==========================================
    const transactions = await transactionSchema.find({
      transactionId: id,
      branch: req.branch,
    });

    if (!transactions.length) {
      return res.status(404).json({
        msg: "Transaction not found",
      });
    }

    // =====================================================
    // TRANSFER / EXCHANGE UPDATE
    // UPDATE ONLY THE RECORD BEING EDITED
    // =====================================================
    if (transactions.length === 2) {
      const transactionType = data.transactionType;

      // ==========================================
      // VALIDATE TRANSACTION TYPE
      // ==========================================
      if (transactionType !== "debit" && transactionType !== "credit") {
        return res.status(400).json({
          msg: "Transaction type must be debit or credit",
        });
      }

      const originalAmount = Number(data.amount || 0);
      const finalAmount = Number(data.finalAmount || 0);

      // =================================================
      // CREDIT / RECEIVER
      // =================================================
      if (transactionType === "credit") {
        const creditUpdateFields = {
          ...data,

          accountNo: data.to,
          fullname: data.receiverFullname,

          amount: finalAmount,
          finalAmount: finalAmount,
          currency: data.toCurrency || data.currency || "",
        };

        // Protect system fields
        delete creditUpdateFields._id;
        delete creditUpdateFields.transactionId;
        delete creditUpdateFields.transactionType;

        if (image) {
          creditUpdateFields.image = image;
        }

        if (signature) {
          creditUpdateFields.signature = signature;
        }

        if (documentFile) {
          creditUpdateFields.documents = documentFile;
        }

        const updated = await transactionSchema.findOneAndUpdate(
          {
            transactionId: id,
            transactionType: "credit",
          },
          {
            $set: creditUpdateFields,
          },
          {
            new: true,
          },
        );

        if (!updated) {
          return res.status(404).json({
            msg: "Credit transaction not found",
          });
        }

        return res.status(200).json({
          msg: "Credit transaction updated correctly",
          data: updated,
        });
      }

      // =================================================
      // DEBIT / SENDER
      // =================================================
      if (transactionType === "debit") {
        const debitUpdateFields = {
          ...data,

          exchangeRate: data.exchangeRate,

          accountNo: data.accountNo,
          fullname: data.fullname,

          to: data.to,

          // DEBIT ALWAYS USES ORIGINAL AMOUNT
          amount: originalAmount,
          finalAmount: originalAmount,

          currency: data.fromCurrency,
        };

        // Protect system fields
        delete debitUpdateFields._id;
        delete debitUpdateFields.transactionId;
        delete debitUpdateFields.transactionType;

        if (image) {
          debitUpdateFields.image = image;
        }

        if (signature) {
          debitUpdateFields.signature = signature;
        }

        if (documentFile) {
          debitUpdateFields.documents = documentFile;
        }

        const updated = await transactionSchema.findOneAndUpdate(
          {
            transactionId: id,
            transactionType: "debit",
          },
          {
            $set: debitUpdateFields,
          },
          {
            new: true,
          },
        );

        if (!updated) {
          return res.status(404).json({
            msg: "Debit transaction not found",
          });
        }

        return res.status(200).json({
          msg: "Debit transaction updated correctly",
          data: updated,
        });
      }
    }

    // =====================================================
    // SINGLE / NORMAL TRANSACTION UPDATE
    // DO NOT CHANGE THIS LOGIC
    // =====================================================

    const currentTransaction = transactions[0];

    const updateFields = {
      ...data,
      ...(image && { image }),
      ...(signature && { signature }),
      ...(documentFile && {
        documents: documentFile,
      }),
    };

    // Protect system fields
    delete updateFields._id;
    delete updateFields.transactionId;

    const updated = await transactionSchema.findOneAndUpdate(
      {
        transactionId: id,
      },
      {
        $set: updateFields,
      },
      {
        new: true,
      },
    );

    return res.status(200).json({
      msg: "Transaction updated successfully",
      data: updated,
    });
  } catch (err) {
    console.error(err);

    return res.status(500).json({
      msg: "Internal Server Error",
      error: err.message,
    });
  }
};
// update by account No
export const updateTransactionByAccountNo = async (req, res) => {
  try {
    const { accountNo } = req.params;
    const data = { ...req.body };
    delete data._id;
    delete data.transactionId;
    delete data.branch;

    if (!accountNo)
      return res.status(400).json({ msg: "Account number is required" });
    if (!data || Object.keys(data).length === 0)
      return res.status(400).json({ msg: "No data provided for update" });

    const transaction = await transactionSchema.findOneAndUpdate(
      { accountNo, branch: req.branch },
      data,
      { new: true },
    );
    if (!transaction)
      return res.status(404).json({ msg: "Transaction not found" });

    return res.status(200).json({
      msg: "Transaction updated successfully",
      data: transaction,
    });
  } catch (err) {
    return res
      .status(500)
      .json({ msg: "Failed to update transaction", error: err.message });
  }
};

// isEdit update
export const passEditedTransaction = async (req, res) => {
  try {
    const { id } = req.params;

    if (!id) {
      return res.status(400).json({
        msg: "transactionId is required",
      });
    }

    // Get the transaction
    const transaction = await transactionSchema.findOne({
      transactionId: id,
      branch: req.branch,
    });

    if (!transaction) {
      return res.status(404).json({
        msg: "Transaction not found",
      });
    }

    // Prevent passing the same transaction again
    if (transaction.isEdit !== true) {
      return res.status(400).json({
        msg: "This transaction has already been passed or is not pending.",
      });
    }

    // Find the transaction owner
    const user = await User.findOne({
      fullname: transaction.user,
       branch: req.branch,
    });

    // Pass all rows with this transaction ID
    const result = await transactionSchema.updateMany(
      {
        transactionId: id,
         branch: req.branch,
        isEdit: true,
      },
      {
        $set: {
          isEdit: false,
        },
      },
    );

    if (result.matchedCount === 0) {
      return res.status(404).json({
        msg: "Transaction not found or already passed",
      });
    }

    // Create notification only once
    if (user) {
      try {
        await Notification.findOneAndUpdate(
          {
            userId: user._id,
            transactionId: id,
            action: "passed",
          },
          {
            $setOnInsert: {
              userName: transaction.user,
              transactionType: transaction.transactionType || "",
              accountNo: transaction.accountNo || "",
              amount: Number(transaction.amount) || 0,
              currency: transaction.currency || "",
              details: transaction.details || "",
              action: "passed",
              message: `Your transaction ${id} has been passed.`,
              isRead: false,
            },
          },
          {
            upsert: true,
            new: true,
          },
        );
      } catch (notificationError) {
        console.error("Notification creation error:", notificationError);
      }
    } else {
      console.error("User not found for transaction owner:", transaction.user);
    }

    return res.status(200).json({
      msg: "Transaction passed successfully",
      matchedCount: result.matchedCount,
      modifiedCount: result.modifiedCount,
    });
  } catch (err) {
    console.error("Pass edited transaction error:", err);

    return res.status(500).json({
      msg: "Failed to pass transaction",
      error: err.message,
    });
  }
};

// update Transactcion pass
export const updateTransactionPass = async (req, res) => {
  try {
    const { id } = req.params;
    const { isPass } = req.body;

    const updated = await transactionSchema.updateMany(
     { transactionId: id, branch: req.branch },
      { $set: { isPass } },
      { new: true },
    );
    if (!updated) {
      return res.status(404).json({
        success: false,
        message: "Transaction not found",
      });
    }
    return res.status(200).json({
      success: true,
      message: "Transaction updated successfully",
      data: updated,
    });
  } catch (err) {
    return res.status(500).json({
      success: false,
      message: "Internal Server Error",
      error: err.message,
    });
  }
};

// Delete by ID
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export const deleteTransaction = async (req, res) => {
  try {
    const { id } = req.params;

    if (!id) {
      return res.status(400).json({ msg: "ID is required" });
    }

    const transactions = await transactionSchema.find({
      transactionId: id,
      branch: req.branch,
    });

    if (!transactions.length) {
      return res.status(404).json({ msg: "Transaction not found" });
    }

    const ownerName = transactions[0]?.user;
    const fileFields = ["documents", "image", "signature"];
    const deletedS3Keys = new Set();

    // Delete attachments from S3 or legacy local storage
    for (const transaction of transactions) {
      for (const field of fileFields) {
        const value = transaction[field];
        const files = Array.isArray(value) ? value : [value];

        for (const file of files) {
          if (!file) continue;

          if (/^uploads[\\/]/i.test(file)) {
            // Old local attachment
            const fileName = file.replace(/^uploads[\\/]/i, "");
            const filePath = path.join(__dirname, "../uploads", fileName);

            await fs.unlink(filePath).catch(() => {});
          } else {
            // New S3 attachment
            if (!deletedS3Keys.has(file)) {
              await deleteFromS3(file);
              deletedS3Keys.add(file);
            }
          }
        }
      }
    }

    // Delete transaction records
    await transactionSchema.deleteMany({
      transactionId: id,
      branch: req.branch,
    });

    // Send notification to transaction owner
    try {
      const user = await User.findOne({
        fullname: ownerName,
      });

      if (user) {
        await Notification.create({
          userId: user._id,
          userName: ownerName,
          transactionId: id,
          transactionType: transactions[0]?.transactionType || "",
          accountNo: String(transactions[0]?.accountNo || ""),
          amount: Number(transactions[0]?.amount) || 0,
          currency: transactions[0]?.currency || "",
          details: transactions[0]?.details || "",
          action: "deleted",
          message: `Your transaction ${id} has been deleted.`,
        });
      }
    } catch (notificationError) {
      console.error(
        "Delete transaction notification error:",
        notificationError,
      );
    }

    return res.status(200).json({
      msg: "All transactions with this ID deleted successfully",
    });
  } catch (err) {
    console.error(err);

    return res.status(500).json({
      msg: "Failed to delete transactions",
      error: err.message,
    });
  }
};

export const deleteTransactionByAccountNo = async (req, res) => {
  try {
    const { accountNo } = req.params;
    if (!accountNo)
      return res.status(400).json({ msg: "Account number is required" });

    const transaction = await transactionSchema.findOneAndDelete({ accountNo });
    if (!transaction)
      return res.status(404).json({ msg: "Transaction not found" });

    return res.status(200).json({ msg: "Transaction deleted successfully" });
  } catch (err) {
    return res
      .status(500)
      .json({ msg: "Failed to delete transaction", error: err.message });
  }
};

export const getPendingEditCount = async (req, res) => {
  try {
    const pendingTransactionIds = await transactionSchema.distinct(
      "transactionId",
      {
        branch: req.branch,
        isEdit: { $in: [true, "true"] },
      },
    );

    return res.status(200).json({
      success: true,
      count: pendingTransactionIds.length,
    });
  } catch (error) {
    console.error("Pending edit count error:", error);

    return res.status(500).json({
      success: false,
      count: 0,
      message: "Failed to get pending edit count",
    });
  }
};

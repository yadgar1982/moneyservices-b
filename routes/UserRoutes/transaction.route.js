import express from "express";
import { branchMiddleware } from "../../Middleware/branch.middleware.js";
import { verifyToken } from "../../Middleware/auth.middleware.js";
import { upload } from "../../Middleware/uploadMiddleware.js";
import {
  create,
  generateTransactionId,
  getAllTransactions,
  updateTransaction,
  getTransactionByAccountNo,
  getTransactionById,
  deleteTransaction,
  updateTransactionByAccountNo, 
  updateTransactionPass,
  passEditedTransaction, 
    getPendingEditCount,
} from "../../Controller/transaction.controller.js";


const transactionRouter = express.Router();
transactionRouter.use(verifyToken, branchMiddleware);



// generation trId route

transactionRouter.post("/generate-id", generateTransactionId);

// Create a transaction
transactionRouter.post(
  "/create",
 upload.fields([
    { name: "image", maxCount: 1 },
    { name: "signature", maxCount: 1 },
    { name: "documents", maxCount: 1 },
  ]),
  create
);

// isEdit update
transactionRouter.put("/pass/:id", passEditedTransaction);

// Get all transactions
transactionRouter.get('/read', getAllTransactions);

// Get all transactions
transactionRouter.get('/readbyid/:id', getTransactionById);

// Update a transaction by ID
transactionRouter.put(
  '/update/:id',
  upload.fields([
    { name: "image", maxCount: 1 },
    { name: "signature", maxCount: 1 },
    { name: "documents", maxCount: 1 }, 
  ]),
  updateTransaction
);


// Get pending edit transaction count for Power Dashboard
transactionRouter.get(
  "/pending-edit-count",
  getPendingEditCount
);

// Delete a transaction by ID
transactionRouter.delete('/delete/:id', deleteTransaction);

// Update transaction by Account Number
transactionRouter.put('/updatebyaccountno/:accountNo', updateTransactionByAccountNo);

// Get transaction by Account Number
transactionRouter.get('/getbyaccountno/:accountNo', getTransactionByAccountNo);
// updated ispass
transactionRouter.put("/updatemany/:id", updateTransactionPass);


export default transactionRouter;

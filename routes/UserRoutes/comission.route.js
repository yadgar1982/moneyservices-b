import express from "express";
import { verifyToken } from "../../Middleware/auth.middleware.js";
import { branchMiddleware } from "../../Middleware/branch.middleware.js";

import {
createComission,
getAllComissions,

getComissionById,
updateComission,
deleteComission,

 
} from "../../Controller/comission.controller.js";

const comissionRouter = express.Router();
comissionRouter.use(verifyToken, branchMiddleware);


// Create a comissions
comissionRouter.post(  "/create", createComission);

// Get all comissions
comissionRouter.get('/read', getAllComissions);

// Get all comissions
comissionRouter.get('/readbyid/:id', getComissionById);


// Delete a comissions by ID
comissionRouter.put("/update/:id", updateComission);
// Delete a comissions by ID
comissionRouter.delete('/delete/:id', deleteComission);


export default comissionRouter;

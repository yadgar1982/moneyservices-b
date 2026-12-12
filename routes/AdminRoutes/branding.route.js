import express from "express"
const brandingRouter = express.Router();
import { verifyToken,isAdmin } from "../../Middleware/auth.middleware.js";
import { branchMiddleware } from "../../Middleware/branch.middleware.js";
import {
  create,
  update,
  remove,
  read
} from "../../Controller/admin/branding.controller.js"
import { brandingUpload } from "../../Middleware/brandingUploadMiddleware.js";


// @ Route POST /api/branding/create
brandingRouter.post('/create', verifyToken, branchMiddleware, brandingUpload.single("logo"), create);

// @ Route GET /api/branding/read
brandingRouter.get('/read', verifyToken, branchMiddleware, read);

// @ Route PUT /api/branding/update/:id
brandingRouter.put('/update/:id', verifyToken, branchMiddleware, brandingUpload.single("logo"), update);

// @ Route DELETE /api/branding/delete/:id
brandingRouter.delete('/delete/:id', verifyToken, branchMiddleware, remove);

export default brandingRouter;


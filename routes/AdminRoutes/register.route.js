import express from "express";
import { verifyToken } from "../../Middleware/auth.middleware.js";
import { branchMiddleware } from "../../Middleware/branch.middleware.js";
import { registerUpload } from "../../Middleware/registerUploadMiddleware.js";
import{
  createUser,
  getAllUsers,
  updateUser,
  updateByEmial,
  getUserByEmail,
  deleteUser
}from "../../Controller/admin/register.controller.js"


const userRouter=express.Router();
userRouter.use(verifyToken, branchMiddleware);


// User Registeration route
// Privete
// POST /api/user/create
userRouter.post("/create", registerUpload.single("profile"), createUser);

// User Registeration route
// Privete
// GET /api/user/read
userRouter.get('/read',getAllUsers);

// User Registeration route
// Privete
// PUT /api/user/update
userRouter.put(
  "/update/:id",
  registerUpload.single("profile"),
  updateUser
);

// User Registeration route
// Privete
// PUT /api/user/delete
userRouter.delete('/delete/:id',deleteUser);

// User Registeration route
// Privete
// PUT /api/user/delete
userRouter.put('/updatebyemail/:email',updateByEmial);

// User Registeration route
// Privete
// PUT /api/user/delete
userRouter.get('/getbyemail/:email',getUserByEmail);

export default userRouter;
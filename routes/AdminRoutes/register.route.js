import express from "express";
import { registerUpload } from "../../Middleware/registerUploadMiddleware.js";
const userRouter=express.Router();

import{
  createUser,
  getAllUsers,
  updateUser,
  updateByEmial,
  getUserByEmail,
  deleteUser
}from "../../Controller/admin/register.controller.js"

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
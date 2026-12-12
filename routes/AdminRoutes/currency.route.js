import { verifyToken } from "../../Middleware/auth.middleware.js";
import { branchMiddleware } from "../../Middleware/branch.middleware.js";
import express from 'express';
const currencyRouter = express.Router();

import{
  create,read,update,deleteCurrency
}from "../../Controller/admin/currency.controller.js";


//Currency creattion route
//Private
//POST /api/currency/create

currencyRouter.post('/create',verifyToken, branchMiddleware, create);

//Currency read route
//Private
//POST /api/currency/read

currencyRouter.get('/read', verifyToken, branchMiddleware, read);

//Currency update route
//Private
//POST /api/currency/update
currencyRouter.put('/update/:id',verifyToken, branchMiddleware, update);

//Currency delete route
//Private
//POST /api/currency/delete

currencyRouter.delete('/delete/:id',verifyToken, branchMiddleware, deleteCurrency);


export default currencyRouter;
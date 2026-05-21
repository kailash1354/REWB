import express from 'express';
import { addproperty, listproperty, removeproperty, updateproperty,singleproperty } from '../controller/productController.js';
import upload from '../middleware/multer.js';

const propertyrouter = express.Router();

propertyrouter.post('/add', upload.any(), addproperty);
propertyrouter.get('/list', listproperty);
propertyrouter.post('/remove', removeproperty);
propertyrouter.post('/update', upload.any(), updateproperty);
propertyrouter.get('/single/:id', singleproperty);

export default propertyrouter;

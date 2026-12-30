import express from 'express';
import { authenticate } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import {
  register,
  registerValidators,
  login,
  loginValidators,
  logout,
  getMe,
} from '../controllers/authController.js';

const router = express.Router();

router.post('/register', registerValidators, validate, register);
router.post('/login', loginValidators, validate, login);
router.post('/logout', logout);
router.get('/me', authenticate, getMe);

export default router;

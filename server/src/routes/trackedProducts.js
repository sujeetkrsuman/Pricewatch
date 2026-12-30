import express from 'express';
import { authenticateOrGuest } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import {
  getTrackedProducts,
  addTrackedProduct,
  addTrackedProductValidators,
  updateTrackedProduct,
  removeTrackedProduct,
} from '../controllers/trackedProductController.js';

const router = express.Router();

router.use(authenticateOrGuest); // Works for both logged-in users and guest sessions

router.get('/', getTrackedProducts);
router.post('/', addTrackedProductValidators, validate, addTrackedProduct);
router.patch('/:id', updateTrackedProduct);
router.delete('/:id', removeTrackedProduct);

export default router;

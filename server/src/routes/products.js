import express from 'express';
import { authenticateOrGuest } from '../middleware/auth.js';
import {
  getProducts,
  getProductSuggestions,
  searchProducts,
  getProductById,
  getProductHistory,
  compareProductPrices,
  lookupOrTrackProductByUrl,
  addManualObservation,
} from '../controllers/productController.js';

const router = express.Router();

router.get('/', getProducts);
router.get('/suggestions', getProductSuggestions);
router.get('/search', searchProducts);
router.post('/lookup-url', authenticateOrGuest, lookupOrTrackProductByUrl);
router.get('/:id', getProductById);
router.get('/:id/history', getProductHistory);
router.get('/:id/compare', compareProductPrices);
router.post('/:id/observations', authenticateOrGuest, addManualObservation);

export default router;

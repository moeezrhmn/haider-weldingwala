import express from 'express';
import { protect } from '../middleware/auth.js';
import {
  createquotationcustomer,
  getAllquotationcustomers,
  getquotationcustomerById,
  updatequotationcustomer,
  deletequotationcustomer,
  searchquotationcustomers,
  getquotationcustomerByPhone  // ✅ YEH FUNCTION ADD KARNA HOGA
} from '../controllers/quotationCustomer.js';

const router = express.Router();

// All routes require authentication
router.use(protect);

// Special routes (must come before /:id)
router.get('/search', searchquotationcustomers);
router.get('/phone/:phone', getquotationcustomerByPhone);  // ✅ YEH ROUTE ADD KARO

// Main routes
router.route('/')
  .post(createquotationcustomer)
  .get(getAllquotationcustomers);

// Single customer routes
router.route('/:id')
  .get(getquotationcustomerById)
  .put(updatequotationcustomer)
  .delete(deletequotationcustomer);

export default router;
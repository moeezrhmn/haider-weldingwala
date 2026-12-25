// routes/creditRoutes.js
import { protect } from '../middleware/auth.js';
import express from "express";
import {
  getAllCredits,
  getCreditById,
  createCredit,
  updateCredit,
  deleteCredit,
  addPayment,
  deletePayment,
  addEntry,
  deleteEntry,
} from "../controllers/creditController.js";

const router = express.Router();

// All routes require authentication
router.use(protect);

router.get("/", getAllCredits);
router.get("/:id", getCreditById);
router.post("/", createCredit);
router.put("/:id", updateCredit);
router.delete("/:id", deleteCredit);

// Borrowed amounts
router.post("/:id/entries", addEntry);
router.delete("/:id/entries/:entryId", deleteEntry);

// Payments
router.post("/:id/payments", addPayment);
router.delete("/:id/payments/:paymentId", deletePayment);

export default router;
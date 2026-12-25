// backend/routes/orderRoutes.js
import express from "express";
import {
  createOrder,
  getAllOrders,
  getOrderById,
  getOrdersByCustomer,
  updateOrder,
  deleteOrder,
  createOrderFromQuotation,
  markMaterialReceived,
  addPayment,
  getOrderStats,
  getOrdersByPaymentStatus,
  assignLabor,
  getOrdersByLabor
} from "../controllers/orderController.js";
import { protect } from "../middleware/auth.js";

const router = express.Router();

router.post("/", protect, createOrder);
router.post("/from-quotation", protect, createOrderFromQuotation);
router.get("/", protect, getAllOrders);
router.get("/stats", protect, getOrderStats);
router.get("/payment-status/:status", protect, getOrdersByPaymentStatus);
router.get("/customer/:customerId", protect, getOrdersByCustomer);
router.get("/assigned/:laborId", protect, getOrdersByLabor);
router.get("/:id", protect, getOrderById);
router.patch("/:id/assign", protect, assignLabor);
router.put("/:id", protect, updateOrder);
router.patch("/:id/material-received", protect, markMaterialReceived);
router.post("/:id/payments", protect, addPayment);
router.delete("/:id", protect, deleteOrder);

export default router;
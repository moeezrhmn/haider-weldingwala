import express from 'express';
import {
  createRole,
  getAllRoles,
  getRoleById,
  updateRole,
  deleteRole,
  sendOtp,
  verifyOtpAndLogin,
  resendOtp,
  roleLogin  // ← یہ شامل کریں
} from '../controllers/roleController.js';
import { protect, adminOnly, adminOrSelf } from '../middleware/auth.js';

const router = express.Router();

// OTP Authentication Routes
router.post('/send-otp', sendOtp);
router.post('/verify-otp', verifyOtpAndLogin);
router.post('/resend-otp', resendOtp);

// Traditional login (backward compatibility)
router.post('/login', roleLogin);  // ← اب یہ کام کرے گا

// Protected routes (admin only)
router.post('/', protect, adminOnly, createRole);
router.get('/', protect, adminOnly, getAllRoles);
router.get('/:id', protect, adminOrSelf('id'), getRoleById);
router.put('/:id', protect, adminOnly, updateRole);
router.delete('/:id', protect, adminOnly, deleteRole);

export default router;
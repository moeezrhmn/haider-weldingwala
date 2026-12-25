import express from "express";
import {
  getProfile,
  createProfile,
  updateProfile,
  deleteProfile
} from "../controllers/profileController.js";
import { upload } from "../middleware/upload.js";
import { protect, adminOnly } from "../middleware/auth.js";

const router = express.Router();

router.get("/", protect, getProfile);
router.post("/", protect, adminOnly, upload.single("logo"), createProfile);   // Only once
router.put("/", protect, adminOnly, upload.single("logo"), updateProfile);
router.delete("/", protect, adminOnly, deleteProfile);

export default router;
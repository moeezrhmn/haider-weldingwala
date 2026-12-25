import mongoose from "mongoose";

// One raw punch from the ZKTeco machine
const biometricLogSchema = new mongoose.Schema(
  {
    deviceUserId: { type: String, required: true, index: true },
    timestamp: { type: Date, required: true },
    laborId: { type: mongoose.Schema.Types.ObjectId, ref: "Labor", default: null },
  },
  { timestamps: true }
);

// Same punch is never stored twice, so re-syncing is safe
biometricLogSchema.index({ deviceUserId: 1, timestamp: 1 }, { unique: true });

export default mongoose.model("BiometricLog", biometricLogSchema);

import mongoose from "mongoose";

// Single document holding the attendance rules used when turning punches into attendance
const biometricSettingsSchema = new mongoose.Schema(
  {
    // First punch later than this (HH:MM, 24h) => Half Day. Empty = late rule off.
    halfDayAfter: { type: String, default: "" },
    // Worked less than this many minutes (first to last punch) => Half Day
    minWorkMinutes: { type: Number, default: 30, min: 0 },
    // Worked this many minutes or more => Overtime
    overtimeMinutes: { type: Number, default: 600, min: 1 },
    // Weekly off days (0 = Sunday ... 6 = Saturday): nobody is auto-marked Absent on these
    weeklyOff: { type: [Number], default: [0] },
    // Mark linked workers with no punch as Absent for finished days
    autoAbsent: { type: Boolean, default: true },
    // Punches closer than this many seconds to the previous one count as one scan
    dedupeSeconds: { type: Number, default: 120, min: 0 },
    // Machine connection (set from the dashboard)
    deviceIp: { type: String, default: "" },
    devicePort: { type: Number, default: 4370 },
    deviceCommKey: { type: String, default: "" },
  },
  { timestamps: true }
);

export default mongoose.model("BiometricSettings", biometricSettingsSchema);

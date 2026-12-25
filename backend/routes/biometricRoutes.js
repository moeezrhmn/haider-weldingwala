import express from "express";
import crypto from "crypto";
import { parseMachineCsv } from "../utils/biometricCsv.js";
import { protect, adminOnly } from "../middleware/auth.js";
import Labor from "../models/Labor.js";
import BiometricLog from "../models/BiometricLog.js";
import {
  isConfigured,
  syncState,
  syncAttendance,
  ingestRaw,
  getDeviceUsers,
  getRules,
  recalcAll,
  testConnection,
  daySummary,
  effectiveRules,
} from "../utils/biometricService.js";

const router = express.Router();
router.use(protect);

// Status of the integration
router.get("/status", async (req, res) => {
  res.json({ success: true, configured: await isConfigured(), ...syncState });
});

// Only local network addresses are allowed (the server must never be used to probe the internet)
const isPrivateIPv4 = (ip) => {
  const m = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(ip);
  if (!m) return false;
  const [a, b, c, d] = m.slice(1).map(Number);
  if ([a, b, c, d].some((n) => n > 255)) return false;
  return a === 10 || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168);
};

// Machine connection details (the Comm Key is never sent back to the browser)
router.get("/device", async (req, res) => {
  try {
    const s = await getRules();
    res.json({
      success: true,
      device: {
        ip: s.deviceIp || process.env.ZK_IP || "",
        port: s.devicePort || Number(process.env.ZK_PORT || 4370),
        hasCommKey: !!(s.deviceCommKey || process.env.ZK_COMMKEY),
      },
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

const validateDevice = (body) => {
  const ip = String(body.ip ?? "").trim();
  const port = Number(body.port || 4370);
  if (!isPrivateIPv4(ip)) {
    return { error: "Enter your machine's local IP address, like 192.168.1.42" };
  }
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    return { error: "Port must be a number between 1 and 65535 (default 4370)" };
  }
  return { ip, port };
};

router.put("/device", adminOnly, async (req, res) => {
  try {
    const v = validateDevice(req.body);
    if (v.error) return res.status(400).json({ success: false, message: v.error });

    const s = await getRules();
    s.deviceIp = v.ip;
    s.devicePort = v.port;
    // commKey: undefined = keep current, "" = remove, anything else = replace
    if (req.body.commKey !== undefined && req.body.commKey !== null) {
      s.deviceCommKey = String(req.body.commKey).trim();
    }
    await s.save();
    res.json({ success: true, message: "Machine address saved" });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// Try a connection with the values on screen (saved or not)
router.post("/device/test", adminOnly, async (req, res) => {
  try {
    const v = validateDevice(req.body);
    if (v.error) return res.status(400).json({ success: false, message: v.error });

    const override = { ip: v.ip, port: v.port };
    if (req.body.commKey) override.commKey = String(req.body.commKey).trim();

    const info = await testConnection(override);
    res.json({ success: true, info });
  } catch (err) {
    const msg = err?.message || "Could not connect";
    res.status(502).json({
      success: false,
      message: /reject|unauth/i.test(msg)
        ? "Machine refused the connection. Check the Comm Key."
        : `Cannot reach the machine: ${msg}`,
    });
  }
});

// Attendance rules (minutes / cutoff time)
router.get("/settings", async (req, res) => {
  try {
    const s = await getRules();
    res.json({
      success: true,
      settings: {
        halfDayAfter: s.halfDayAfter,
        minWorkMinutes: s.minWorkMinutes,
        overtimeMinutes: s.overtimeMinutes,
        weeklyOff: s.weeklyOff,
        autoAbsent: s.autoAbsent,
        dedupeSeconds: s.dedupeSeconds,
      },
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

router.put("/settings", adminOnly, async (req, res) => {
  try {
    const halfDayAfter = String(req.body.halfDayAfter ?? "").trim();
    const minWorkMinutes = Number(req.body.minWorkMinutes);
    const overtimeMinutes = Number(req.body.overtimeMinutes);
    const s0 = await getRules();
    const weeklyOff = Array.isArray(req.body.weeklyOff) ? [...new Set(req.body.weeklyOff.map(Number))] : s0.weeklyOff;
    const autoAbsent = req.body.autoAbsent === undefined ? s0.autoAbsent : !!req.body.autoAbsent;
    const dedupeSeconds = req.body.dedupeSeconds === undefined ? s0.dedupeSeconds : Number(req.body.dedupeSeconds);
    if (weeklyOff.some((d) => !Number.isInteger(d) || d < 0 || d > 6)) {
      return res.status(400).json({ success: false, message: "Weekly off days must be 0 (Sunday) to 6 (Saturday)" });
    }
    if (!Number.isFinite(dedupeSeconds) || dedupeSeconds < 0 || dedupeSeconds > 3600) {
      return res.status(400).json({ success: false, message: "Double-scan gap must be between 0 and 3600 seconds" });
    }

    if (halfDayAfter && !/^([01]?\d|2[0-3]):[0-5]\d$/.test(halfDayAfter)) {
      return res.status(400).json({ success: false, message: "Late cutoff must be a time like 09:30 (or empty to turn it off)" });
    }
    if (!Number.isFinite(minWorkMinutes) || minWorkMinutes < 0 || minWorkMinutes > 1440) {
      return res.status(400).json({ success: false, message: "Minimum work time must be between 0 and 1440 minutes" });
    }
    if (!Number.isFinite(overtimeMinutes) || overtimeMinutes < 1 || overtimeMinutes > 1440) {
      return res.status(400).json({ success: false, message: "Overtime must be between 1 and 1440 minutes" });
    }
    if (overtimeMinutes <= minWorkMinutes) {
      return res.status(400).json({ success: false, message: "Overtime minutes must be greater than the minimum work time" });
    }

    const s = await getRules();
    s.halfDayAfter = halfDayAfter;
    s.minWorkMinutes = minWorkMinutes;
    s.overtimeMinutes = overtimeMinutes;
    s.weeklyOff = weeklyOff;
    s.autoAbsent = autoAbsent;
    s.dedupeSeconds = dedupeSeconds;
    await s.save();

    // Apply the new rules to all machine-marked attendance right away
    const recalculated = await recalcAll();

    res.json({
      success: true,
      message: "Settings saved",
      settings: { halfDayAfter, minWorkMinutes, overtimeMinutes, weeklyOff, autoAbsent, dedupeSeconds },
      recalculated,
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// ---------- Per-worker duty rules ----------
// Each worker can have their own late cutoff / minimum work time / overtime threshold.
// Empty (null) = use the company defaults above.

router.get("/duty", async (req, res) => {
  try {
    const defaults = await getRules();
    const workers = await Labor.find({ employmentStatus: "Active" })
      .select("name designation biometricId duty")
      .sort({ name: 1 })
      .lean();

    res.json({
      success: true,
      defaults: {
        halfDayAfter: defaults.halfDayAfter,
        minWorkMinutes: defaults.minWorkMinutes,
        overtimeMinutes: defaults.overtimeMinutes,
      },
      workers: workers.map((w) => ({
        _id: w._id,
        name: w.name,
        designation: w.designation,
        biometricId: w.biometricId || "",
        duty: {
          halfDayAfter: w.duty?.halfDayAfter ?? null,
          minWorkMinutes: w.duty?.minWorkMinutes ?? null,
          overtimeMinutes: w.duty?.overtimeMinutes ?? null,
        },
      })),
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// Body: { dutyHours, halfDayAfter } — each null/"" = use the standard
// (halfDayAfter: "off" = no late rule for this worker)
router.put("/duty/:laborId", adminOnly, async (req, res) => {
  try {
    const blank = (v) => v === undefined || v === null || v === "";

    let halfDayAfter = null;
    if (req.body.halfDayAfter === "off") halfDayAfter = "";
    else if (!blank(req.body.halfDayAfter)) {
      halfDayAfter = String(req.body.halfDayAfter).trim();
      if (!/^([01]?\d|2[0-3]):[0-5]\d$/.test(halfDayAfter)) {
        return res.status(400).json({ success: false, message: "Late cutoff must be a time like 09:30" });
      }
    }

    // One number per worker: full duty hours. Half Day = less than half of it;
    // Overtime = more than it. (Blank = standard hours.)
    let overtimeMinutes = null;
    if (!blank(req.body.dutyHours)) {
      const hours = Number(req.body.dutyHours);
      if (!Number.isFinite(hours) || hours < 1 || hours > 24) {
        return res.status(400).json({ success: false, message: "Duty hours must be between 1 and 24" });
      }
      overtimeMinutes = Math.round(hours * 60);
    }

    const labor = await Labor.findByIdAndUpdate(
      req.params.laborId,
      { duty: { halfDayAfter, minWorkMinutes: null, overtimeMinutes } },
      { new: true }
    );
    if (!labor) return res.status(404).json({ success: false, message: "Worker not found" });

    // Re-apply to this worker's past machine attendance right away
    const recalculated = await recalcAll();

    res.json({ success: true, message: `${labor.name}'s duty hours saved`, duty: labor.duty, recalculated });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// Month-end file exported from the machine (USB). body: { csv: "<file text>", dateOrder?, preview? }
// preview = true only reports what the file contains; otherwise punches are saved and attendance is built.
router.post("/import-csv", adminOnly, async (req, res) => {
  try {
    const parsed = parseMachineCsv(req.body?.csv, ["dmy", "mdy"].includes(req.body?.dateOrder) ? req.body.dateOrder : "auto");
    const labors = await Labor.find({ biometricId: { $ne: null } }).select("biometricId name");
    const linked = new Set(labors.map((l) => String(l.biometricId)));
    const summary = {
      punches: parsed.punches.length,
      skippedRows: parsed.skipped,
      dateOrder: parsed.dateOrder,
      from: parsed.from,
      to: parsed.to,
      users: parsed.users.length,
      linkedUsers: parsed.users.filter((u) => linked.has(u)).length,
      unlinkedUsers: parsed.users.filter((u) => !linked.has(u)),
      sample: parsed.punches.slice(0, 5),
    };
    if (req.body?.preview) return res.json({ success: true, preview: true, summary });

    // every day the file covers gets its attendance (re)built
    const days = new Set();
    for (const p of parsed.punches) {
      const d = new Date(p.record_time);
      d.setHours(0, 0, 0, 0);
      days.add(d.getTime());
    }
    const result = await ingestRaw(parsed.punches, { full: true, recalcDays: [...days].map((t) => new Date(t)) });
    res.json({ success: true, summary, result });
  } catch (err) {
    res.status(400).json({ success: false, message: err.message });
  }
});

// Re-apply the saved rules to all previous machine attendance
router.post("/recalculate", adminOnly, async (req, res) => {
  try {
    res.json({ success: true, result: await recalcAll() });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// Pull punches now
router.post("/sync", adminOnly, async (req, res) => {
  try {
    const result = await syncAttendance({ full: !!req.body?.full });
    if (result.busy) return res.status(409).json({ success: false, message: "Sync already running" });
    res.json({ success: true, result });
  } catch (err) {
    res.status(502).json({ success: false, message: `Cannot reach device: ${err.message}` });
  }
});

// Users enrolled on the machine, with the labor they are linked to
router.get("/device-users", adminOnly, async (req, res) => {
  try {
    const users = await getDeviceUsers();
    const labors = await Labor.find({ biometricId: { $ne: null } }).select("name biometricId");
    const map = new Map(labors.map((l) => [String(l.biometricId), l]));
    res.json({
      success: true,
      users: users.map((u) => ({ ...u, labor: map.get(u.deviceUserId) || null })),
    });
  } catch (err) {
    res.status(502).json({ success: false, message: `Cannot reach device: ${err.message}` });
  }
});

// Link a labor to a machine user ID (send biometricId: "" to unlink)
router.put("/map/:laborId", adminOnly, async (req, res) => {
  try {
    const biometricId = String(req.body.biometricId ?? "").trim();
    if (biometricId) {
      const clash = await Labor.findOne({ biometricId, _id: { $ne: req.params.laborId } });
      if (clash) {
        return res
          .status(400)
          .json({ success: false, message: `ID ${biometricId} is already linked to ${clash.name}` });
      }
    }
    const update = biometricId ? { biometricId } : { $unset: { biometricId: 1 } };
    const labor = await Labor.findByIdAndUpdate(req.params.laborId, update, { new: true });
    if (!labor) return res.status(404).json({ success: false, message: "Labor not found" });
    res.json({ success: true, labor });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// Per-worker summary for a date (default today)
router.get("/summary", async (req, res) => {
  try {
    const date = req.query.date ? new Date(req.query.date) : new Date();
    res.json({ success: true, summary: await daySummary(date) });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// Raw punches for a date (default today)
router.get("/logs", async (req, res) => {
  try {
    const d = req.query.date ? new Date(req.query.date) : new Date();
    d.setHours(0, 0, 0, 0);
    const logs = await BiometricLog.find({
      timestamp: { $gte: d, $lt: new Date(d.getTime() + 24 * 3600 * 1000) },
    })
      .populate("laborId", "name")
      .sort({ timestamp: 1 });
    res.json({ success: true, count: logs.length, logs });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

export default router;

// ---------- Remote agent (shop PC -> online server) ----------
// The machine sits on the shop LAN, so a cloud server cannot reach it. A small agent on a shop PC
// reads the machine and POSTs the punches here, protected by BIOMETRIC_AGENT_KEY (no login needed).
export const agentRouter = express.Router();

agentRouter.post("/ingest", async (req, res) => {
  const key = process.env.BIOMETRIC_AGENT_KEY;
  if (!key) return res.status(503).json({ success: false, message: "Agent ingest is disabled (BIOMETRIC_AGENT_KEY not set)" });
  const given = Buffer.from(String(req.get("x-agent-key") || ""));
  const want = Buffer.from(key);
  if (given.length !== want.length || !crypto.timingSafeEqual(given, want)) {
    return res.status(401).json({ success: false, message: "Invalid agent key" });
  }
  const punches = req.body?.punches;
  if (!Array.isArray(punches) || punches.length > 5000) {
    return res.status(400).json({ success: false, message: "punches must be an array of up to 5000 items" });
  }
  try {
    res.json({ success: true, result: await ingestRaw(punches, { full: !!req.body.full }) });
  } catch (err) {
    syncState.lastError = err.message;
    res.status(500).json({ success: false, message: err.message });
  }
});

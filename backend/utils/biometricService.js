import zkModule from "zkteco-js";
import cron from "node-cron";
import { enableCommKey } from "./zkAuth.js";
import Labor from "../models/Labor.js";
import Attendance from "../models/Attendance.js";
import BiometricLog from "../models/BiometricLog.js";
import BiometricSettings from "../models/BiometricSettings.js";

// ---------- Settings (override in .env) ----------
// Attendance rules and machine connection live in the database and are edited
// from the dashboard. .env values (ZK_IP, ZK_PORT, ZK_COMMKEY) are only a fallback.
export const getRules = async () => {
  let s = await BiometricSettings.findOne();
  if (!s) s = await BiometricSettings.create({});
  return s;
};

const cfg = async () => {
  const s = await getRules();
  return {
    ip: s.deviceIp || process.env.ZK_IP,
    port: s.devicePort || Number(process.env.ZK_PORT || 4370),
    timeout: Number(process.env.ZK_TIMEOUT || 10000),
    inPort: Number(process.env.ZK_INPORT || 4000),
    commKey: s.deviceCommKey || process.env.ZK_COMMKEY, // Menu > Comm > PC Connection
  };
};

export const isConfigured = async () => !!(await cfg()).ip;

// Connect, read basic info (user and punch counts), disconnect
export const testConnection = (override) =>
  withDevice(async (zk) => {
    const info = await zk.getInfo();
    let deviceTime = null;
    try {
      deviceTime = await zk.getTime();
    } catch {
      /* some firmware does not answer */
    }
    return { userCounts: info?.userCounts ?? 0, logCounts: info?.logCounts ?? 0, deviceTime };
  }, override);

let syncing = false;
export const syncState = { lastSync: null, lastResult: null, lastError: null };

const ZKLib = zkModule.default || zkModule.Zkteco || zkModule;

const withDevice = async (fn, override) => {
  const { ip, port, timeout, inPort, commKey } = { ...(await cfg()), ...(override || {}) };
  if (!ip) throw new Error("No machine IP set. Enter it on the Biometric Machine page.");
  const zk = enableCommKey(new ZKLib(ip, port, timeout, inPort), commKey);
  await zk.createSocket();
  try {
    return await fn(zk);
  } finally {
    try {
      await zk.disconnect();
    } catch {
      /* ignore */
    }
  }
};

// Users enrolled on the machine (to map machine ID -> labor)
export const getDeviceUsers = () =>
  withDevice(async (zk) => {
    // The library crashes on an empty machine, so check the counts first
    const info = await zk.getInfo();
    if (!info?.userCounts) return [];
    const res = await zk.getUsers();
    return (res?.data || []).map((u) => ({
      deviceUserId: String(u.userId ?? u.uid),
      name: u.name,
    }));
  });

const startOfDay = (d) => {
  const x = new Date(d);
  x.setHours(0, 0, 0, 0);
  return x;
};

// Double scans: drop punches within `gap` seconds of the previous kept punch
const dedupePunches = (times, gap) => {
  if (!gap) return times;
  const out = [];
  for (const t of times) {
    if (!out.length || (t - out[out.length - 1]) / 1000 >= gap) out.push(t);
  }
  return out;
};

// A worker's own duty rules win over the company defaults; null/undefined = use default
// Duty hours (overtimeMinutes) are the full day; Half Day = worked less than half of it.
export const effectiveRules = (defaults, duty) => {
  const pick = (own, fallback) => (own === null || own === undefined ? fallback : own);
  const overtimeMinutes = pick(duty?.overtimeMinutes, defaults.overtimeMinutes);
  return {
    halfDayAfter: pick(duty?.halfDayAfter, defaults.halfDayAfter),
    minWorkMinutes: Math.round(overtimeMinutes / 2),
    overtimeMinutes,
  };
};

const decideStatus = (first, last, c) => {
  if (c.halfDayAfter && /^\d{1,2}:\d{2}$/.test(c.halfDayAfter)) {
    const [h, m] = c.halfDayAfter.split(":").map(Number);
    const cutoff = new Date(first);
    cutoff.setHours(h, m, 0, 0);
    if (first > cutoff) return "Half Day";
  }
  if (last.getTime() === first.getTime()) return "Present"; // one punch so far; refined at next sync
  const minutes = (last - first) / 60000;
  if (minutes > c.overtimeMinutes) return "Overtime"; // worked more than the full duty hours
  if (minutes < c.minWorkMinutes) return "Half Day";
  return "Present";
};

// Easy-to-read summary for one day: first punch (in), last punch (out), time worked, status
export const daySummary = async (date) => {
  const from = startOfDay(date);
  const to = new Date(from.getTime() + 24 * 3600 * 1000);
  const rules = await getRules();

  const logs = await BiometricLog.find({ timestamp: { $gte: from, $lt: to } })
    .populate("laborId", "name duty")
    .sort({ timestamp: 1 });

  const groups = new Map();
  for (const l of logs) {
    const key = l.deviceUserId;
    if (!groups.has(key))
      groups.set(key, { deviceUserId: key, name: l.laborId?.name || null, duty: l.laborId?.duty, times: [] });
    groups.get(key).times.push(l.timestamp);
  }

  return [...groups.values()].map((g) => {
    g.times = dedupePunches(g.times, rules.dedupeSeconds);
    const first = g.times[0];
    const last = g.times[g.times.length - 1];
    const seconds = Math.round((last - first) / 1000);
    return {
      deviceUserId: g.deviceUserId,
      name: g.name,
      punches: g.times.length,
      firstPunch: first,
      lastPunch: last,
      workedSeconds: seconds,
      // linked workers get the same status the attendance page uses
      status: g.name ? decideStatus(first, last, effectiveRules(rules, g.duty)) : "Not linked",
      waitingForOut: g.times.length === 1,
    };
  });
};

// Turn punches of the given days into Attendance records
export const processDays = async (days) => {
  const c = await getRules();
  let created = 0,
    updated = 0,
    skipped = 0;

  for (const day of days) {
    const from = startOfDay(day);
    const to = new Date(from.getTime() + 24 * 3600 * 1000);

    const logs = await BiometricLog.find({
      timestamp: { $gte: from, $lt: to },
      laborId: { $ne: null },
    }).sort({ timestamp: 1 });

    const byLabor = new Map();
    for (const l of logs) {
      const k = String(l.laborId);
      if (!byLabor.has(k)) byLabor.set(k, []);
      byLabor.get(k).push(l.timestamp);
    }

    // Each worker is judged by their own duty rules, falling back to the defaults
    const duties = new Map(
      (await Labor.find({ _id: { $in: [...byLabor.keys()] } }).select("duty").lean()).map((l) => [String(l._id), l.duty])
    );

    for (const [laborId, times] of byLabor) {
      const t = dedupePunches(times, c.dedupeSeconds);
      const status = decideStatus(t[0], t[t.length - 1], effectiveRules(c, duties.get(laborId)));
      const existing = await Attendance.findOne({ laborId, date: { $gte: from, $lt: to } });

      if (!existing) {
        await Attendance.create({
          laborId,
          date: from,
          status,
          month: from.getMonth() + 1,
          year: from.getFullYear(),
          source: "biometric",
        });
        created++;
      } else if (existing.source === "biometric") {
        if (existing.status !== status) {
          existing.status = status;
          await existing.save();
          updated++;
        } else skipped++;
      } else {
        skipped++; // never overwrite manually entered attendance
      }
    }

    // Auto-Absent: finished days only, not weekly off, and only if the machine recorded
    // anybody that day (a day with no punches at all is a holiday or machine outage).
    const isToday = from.getTime() === startOfDay(new Date()).getTime();
    if (c.autoAbsent && !isToday && from < new Date() && !(c.weeklyOff || []).includes(from.getDay())) {
      const anyPunch = await BiometricLog.exists({ timestamp: { $gte: from, $lt: to } });
      if (anyPunch) {
        const linked = await Labor.find({
          biometricId: { $ne: null },
          employmentStatus: "Active",
          joiningDate: { $lt: to },
        }).select("_id");
        const have = new Set(
          (await Attendance.find({ date: { $gte: from, $lt: to } }).select("laborId").lean()).map((a) => String(a.laborId))
        );
        for (const l of linked) {
          if (have.has(String(l._id))) continue;
          await Attendance.create({
            laborId: l._id,
            date: from,
            status: "Absent",
            month: from.getMonth() + 1,
            year: from.getFullYear(),
            source: "biometric",
          });
          created++;
        }
      }
    }
  }
  return { created, updated, skipped };
};

// Re-apply the current rules to EVERY day that has punches (used when rules change)
export const recalcAll = async () => {
  // Link punches whose worker was mapped after the punch happened
  const labors = await Labor.find({ biometricId: { $ne: null } }).select("biometricId");
  for (const l of labors) {
    await BiometricLog.updateMany({ deviceUserId: String(l.biometricId), laborId: null }, { laborId: l._id });
  }

  const all = await BiometricLog.find({ laborId: { $ne: null } }).select("timestamp").lean();
  const days = new Map();
  for (const l of all) {
    const d = startOfDay(l.timestamp);
    days.set(d.getTime(), d);
  }
  const result = await processDays([...days.values()]);
  return { days: days.size, ...result };
};

// Store raw punches (from the machine or from a remote agent) and update attendance.
// Incremental: punches older than the newest stored punch minus 1 day are skipped (full = true to disable).
export const ingestRaw = async (raw, { full = false, recalcDays = null } = {}) => {
  const labors = await Labor.find({ biometricId: { $ne: null } }).select("biometricId");
  const map = new Map(labors.map((l) => [String(l.biometricId), l._id]));

  let since = null;
  if (!full) {
    const last = await BiometricLog.findOne().sort({ timestamp: -1 }).select("timestamp").lean();
    if (last) since = new Date(last.timestamp.getTime() - 24 * 3600 * 1000);
  }

  // zkteco-js returns { user_id, record_time }; older libraries used { deviceUserId, recordTime }
  const docs = raw
    .map((r) => {
      const id = String(r.user_id ?? r.deviceUserId ?? r.userId ?? "").trim();
      return {
        deviceUserId: id,
        timestamp: new Date(r.record_time ?? r.recordTime ?? r.time),
        laborId: map.get(id) || null,
      };
    })
    .filter((d) => d.deviceUserId && !Number.isNaN(d.timestamp.getTime()) && (!since || d.timestamp >= since));

  let inserted = 0;
  if (docs.length) {
    try {
      const res = await BiometricLog.insertMany(docs, { ordered: false });
      inserted = res.length;
    } catch (err) {
      // duplicate punches are expected on re-sync; anything else is a real error
      const dupOnly =
        err.code === 11000 ||
        (Array.isArray(err.writeErrors) && err.writeErrors.every((w) => (w.err?.code ?? w.code) === 11000));
      if (!dupOnly) throw err;
      inserted = err.insertedDocs?.length ?? 0;
    }
  }

  // Link older punches whose worker was mapped later
  for (const [deviceUserId, laborId] of map) {
    await BiometricLog.updateMany({ deviceUserId, laborId: null }, { laborId });
  }

  // Recalculate the last 3 days (covers checkout punches and late mapping)
  // (an imported file passes the exact days it covers instead)
  const days = recalcDays || [];
  if (!recalcDays) for (let i = 0; i < 3; i++) days.push(new Date(Date.now() - i * 24 * 3600 * 1000));
  const att = await processDays(days);

  const result = { fetched: raw.length, considered: docs.length, newPunches: inserted, ...att };
  syncState.lastSync = new Date();
  syncState.lastResult = result;
  syncState.lastError = null;
  return result;
};

// Pull punches from the machine over the local network and update attendance
export const syncAttendance = async ({ full = false } = {}) => {
  if (syncing) return { busy: true };
  syncing = true;
  try {
    const raw = await withDevice(async (zk) => {
      const info = await zk.getInfo();
      if (!info?.logCounts) return []; // nothing punched yet (library crashes on empty)
      return (await zk.getAttendances())?.data || [];
    });
    return await ingestRaw(raw, { full });
  } catch (err) {
    syncState.lastError = err.message;
    throw err;
  } finally {
    syncing = false;
  }
};

// Auto-sync every N minutes (default 5) when ZK_IP is configured
export const startBiometricCron = () => {
  const mins = Number(process.env.ZK_SYNC_MINUTES || 5);
  cron.schedule(`*/${mins} * * * *`, async () => {
    try {
      // The IP can be set from the dashboard at any time, so check on every run
      if (!(await isConfigured())) return;
      const r = await syncAttendance();
      if (!r.busy) console.log("🖐️ Biometric sync:", r);
    } catch (e) {
      console.error("❌ Biometric sync failed:", e.message);
    }
  });
  console.log(`🖐️ Biometric auto-sync scheduled every ${mins} min (runs once an IP is set)`);
};

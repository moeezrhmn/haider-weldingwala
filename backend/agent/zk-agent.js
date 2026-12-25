// Shop-PC agent: reads the ZKTeco machine on the local network and pushes punches to the online server.
//
// Run on any PC in the shop (same network as the machine):
//   node agent/zk-agent.js            (loops forever, every AGENT_INTERVAL_MIN minutes)
//   node agent/zk-agent.js --once     (one sync, then exit)
//
// Environment (agent/.env or normal env vars):
//   SERVER_URL   e.g. https://yourserver.com      (no trailing slash)
//   AGENT_KEY    same value as BIOMETRIC_AGENT_KEY on the server
//   ZK_IP, ZK_PORT (4370), ZK_COMMKEY (optional), AGENT_INTERVAL_MIN (default 5)
//
// Keep the server's own auto-sync off for this machine (leave the IP empty on the Biometric page).
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import dotenv from "dotenv";
import zkModule from "zkteco-js";
import { enableCommKey } from "../utils/zkAuth.js";

const dir = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.join(dir, ".env") });

const { SERVER_URL, AGENT_KEY, ZK_IP } = process.env;
const ZK_PORT = Number(process.env.ZK_PORT || 4370);
const ZK_COMMKEY = process.env.ZK_COMMKEY;
const EVERY_MIN = Number(process.env.AGENT_INTERVAL_MIN || 5);
const CHUNK = 500;
const STATE = path.join(dir, "state.json");

if (!SERVER_URL || !AGENT_KEY || !ZK_IP) {
  console.error("Set SERVER_URL, AGENT_KEY and ZK_IP (agent/.env).");
  process.exit(1);
}

const ZKLib = zkModule.default || zkModule.Zkteco || zkModule;
const readState = () => {
  try {
    return JSON.parse(fs.readFileSync(STATE, "utf8"));
  } catch {
    return {};
  }
};

const readMachine = async () => {
  const zk = enableCommKey(new ZKLib(ZK_IP, ZK_PORT, 10000, 4000), ZK_COMMKEY);
  await zk.createSocket();
  try {
    const info = await zk.getInfo();
    if (!info?.logCounts) return [];
    return (await zk.getAttendances())?.data || [];
  } finally {
    try {
      await zk.disconnect();
    } catch {
      /* ignore */
    }
  }
};

const post = async (punches) => {
  const res = await fetch(`${SERVER_URL}/api/biometric/ingest`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-agent-key": AGENT_KEY },
    body: JSON.stringify({ punches }),
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(`Server ${res.status}: ${body.message || "error"}`);
  return body.result;
};

const runOnce = async () => {
  const raw = await readMachine();
  // Only send what is new (1 day overlap is safe: the server ignores duplicates)
  const state = readState();
  const since = state.lastPunch ? new Date(state.lastPunch).getTime() - 24 * 3600 * 1000 : 0;
  const fresh = raw
    .map((r) => ({ user_id: String(r.user_id ?? r.deviceUserId ?? r.userId ?? ""), record_time: new Date(r.record_time ?? r.recordTime) }))
    .filter((r) => r.user_id && !Number.isNaN(r.record_time.getTime()) && r.record_time.getTime() >= since)
    .sort((a, b) => a.record_time - b.record_time);

  let newest = state.lastPunch ? new Date(state.lastPunch).getTime() : 0;
  for (let i = 0; i < fresh.length; i += CHUNK) {
    const part = fresh.slice(i, i + CHUNK);
    await post(part.map((p) => ({ user_id: p.user_id, record_time: p.record_time.toISOString() })));
    newest = Math.max(newest, part[part.length - 1].record_time.getTime());
  }
  if (fresh.length === 0) await post([]); // still triggers recalculation (auto-absent etc.)
  fs.writeFileSync(STATE, JSON.stringify({ lastPunch: newest ? new Date(newest).toISOString() : null }));
  console.log(`[${new Date().toLocaleString()}] machine ${raw.length} punches, sent ${fresh.length}`);
};

const tick = async () => {
  try {
    await runOnce();
  } catch (e) {
    console.error(`[${new Date().toLocaleString()}] sync failed: ${e.message}`);
  }
};

await tick();
if (!process.argv.includes("--once")) setInterval(tick, EVERY_MIN * 60 * 1000);

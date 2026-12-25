// Reads the attendance file exported from the machine (USB download / month-end CSV) into punches.
// Tolerant on purpose: comma, tab or semicolon separated, with or without a header row,
// "DateTime" in one column or "Date" + "Time" in two, 24h or AM/PM, d/m/y, m/d/y or y-m-d.

const norm = (s) => String(s ?? "").toLowerCase().replace(/[^a-z0-9]/g, "");

// Splits one line, honouring "quoted, values"
const splitLine = (line, delim) => {
  const out = [];
  let cur = "";
  let q = false;
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (c === '"') {
      if (q && line[i + 1] === '"') {
        cur += '"';
        i++;
      } else q = !q;
    } else if (c === delim && !q) {
      out.push(cur.trim());
      cur = "";
    } else cur += c;
  }
  out.push(cur.trim());
  return out;
};

const detectDelimiter = (lines) => {
  const sample = lines.slice(0, 5).join("\n");
  const counts = { ",": 0, "\t": 0, ";": 0 };
  for (const ch of sample) if (ch in counts) counts[ch]++;
  return Object.entries(counts).sort((a, b) => b[1] - a[1])[0][0];
};

const DT_RE = /(\d{1,4})[-/.](\d{1,2})[-/.](\d{1,4})(?:[ T,]+(\d{1,2}):(\d{2})(?::(\d{2}))?\s*([AaPp][Mm])?)?/;
const T_RE = /^(\d{1,2}):(\d{2})(?::(\d{2}))?\s*([AaPp][Mm])?$/;

// Parts of a date string, or null
const dateParts = (s) => {
  const m = DT_RE.exec(String(s));
  return m ? { a: +m[1], b: +m[2], c: +m[3], time: m[4] !== undefined ? m.slice(4) : null, first4: m[1].length === 4 } : null;
};

const build = (p, order, timeParts) => {
  let y, mo, d;
  if (p.first4) [y, mo, d] = [p.a, p.b, p.c];
  else if (order === "mdy") [mo, d, y] = [p.a, p.b, p.c];
  else [d, mo, y] = [p.a, p.b, p.c];
  if (y < 100) y += 2000;
  const t = timeParts || p.time;
  if (!t) return null;
  let h = +t[0];
  const mi = +t[1];
  const sec = t[2] ? +t[2] : 0;
  const ap = (t[3] || "").toLowerCase();
  if (ap === "pm" && h < 12) h += 12;
  if (ap === "am" && h === 12) h = 0;
  if (mo < 1 || mo > 12 || d < 1 || d > 31 || h > 23 || mi > 59) return null;
  const dt = new Date(y, mo - 1, d, h, mi, sec);
  return Number.isNaN(dt.getTime()) ? null : dt;
};

const ID_NAMES = ["enno", "userid", "personid", "acno", "employeeid", "empid", "staffid", "badgenumber", "cardno", "id"];
const DT_NAMES = ["datetime", "datetimestamp", "checktime", "punchtime", "timestamp", "attendancetime", "time"];

export const parseMachineCsv = (text, dateOrder = "auto") => {
  const lines = String(text || "")
    .replace(/^﻿/, "")
    .split(/\r?\n/)
    .filter((l) => l.trim());
  if (!lines.length) throw new Error("The file is empty");
  const delim = detectDelimiter(lines);
  const rows = lines.map((l) => splitLine(l, delim));

  // Header row = first row without any date in it
  const hasHeader = !rows[0].some((c) => dateParts(c));
  const header = hasHeader ? rows[0].map(norm) : null;
  const data = hasHeader ? rows.slice(1) : rows;

  let idIdx = -1;
  let dtIdx = -1;
  let dateIdx = -1;
  let timeIdx = -1;
  if (header) {
    for (const n of ID_NAMES) if (idIdx < 0) idIdx = header.indexOf(n);
    for (const n of DT_NAMES) if (dtIdx < 0) dtIdx = header.indexOf(n);
    dateIdx = Math.max(header.indexOf("date"), header.indexOf("attendancedate"));
    timeIdx = Math.max(header.indexOf("time"), header.indexOf("checktime"), header.indexOf("punchtime"));
    if (dtIdx >= 0 && dtIdx === timeIdx && dateIdx >= 0) dtIdx = -1; // separate Date + Time columns
    if (idIdx < 0) throw new Error("Could not find the user ID column (expected EnNo / User ID / Person ID / AC-No / ID)");
    if (dtIdx < 0 && !(dateIdx >= 0 && timeIdx >= 0)) throw new Error("Could not find the date/time column (expected DateTime, or Date and Time)");
  } else {
    idIdx = 0;
    dtIdx = rows[0].findIndex((c) => dateParts(c)?.time);
    if (dtIdx < 0) throw new Error("No header row and no date/time found in the first row");
  }

  // Work out d/m vs m/d from the data itself
  let order = dateOrder;
  if (order === "auto") {
    order = "dmy";
    let aBig = false;
    let bBig = false;
    for (const r of data) {
      const p = dateParts(r[dtIdx >= 0 ? dtIdx : dateIdx]);
      if (!p || p.first4) continue;
      if (p.a > 12) aBig = true;
      if (p.b > 12) bBig = true;
    }
    if (bBig && !aBig) order = "mdy";
  }

  const punches = [];
  let skipped = 0;
  for (const r of data) {
    const rawId = (r[idIdx] || "").trim();
    let when = null;
    if (rawId) {
      if (dtIdx >= 0) {
        const p = dateParts(r[dtIdx]);
        when = p ? build(p, order) : null;
      } else {
        const p = dateParts(r[dateIdx]);
        const t = T_RE.exec((r[timeIdx] || "").trim());
        when = p && t ? build(p, order, t.slice(1)) : null;
      }
    }
    if (!rawId || !when) {
      skipped++;
      continue;
    }
    const id = /^\d+$/.test(rawId) ? String(Number(rawId)) : rawId; // 00000012 -> 12
    punches.push({ user_id: id, record_time: when.toISOString() });
  }
  if (!punches.length) throw new Error("No valid punches found in the file");

  const times = punches.map((p) => new Date(p.record_time).getTime());
  return {
    punches,
    skipped,
    dateOrder: order,
    from: new Date(Math.min(...times)),
    to: new Date(Math.max(...times)),
    users: [...new Set(punches.map((p) => p.user_id))],
  };
};

import React, { useState, useEffect, useCallback } from 'react';
import Sidebar from '../../../components/Sidebar/Sidebar';
import laborService from '../../../api/laborService';
import biometricService from '../../../api/biometricService';
import './BiometricPage.css';
import { FiCpu, FiClock, FiUsers, FiActivity, FiUploadCloud, FiRefreshCw } from 'react-icons/fi';

const todayStr = () => {
  const d = new Date();
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
};

// 41 min, 2 h 15 min, 35 sec ...
const fmtDuration = (seconds) => {
  if (seconds < 60) return `${seconds} sec`;
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  if (h === 0) return `${m} min`;
  return m ? `${h} h ${m} min` : `${h} h`;
};

const fmtShort = (iso) => new Date(iso).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

const fmtTime = (iso) =>
  new Date(iso).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });

const BiometricPage = () => {
  const [status, setStatus] = useState(null);
  const [labor, setLabor] = useState([]);
  const [ids, setIds] = useState({}); // laborId -> typed biometric ID
  const [deviceUsers, setDeviceUsers] = useState([]);
  const [logs, setLogs] = useState([]);
  const [date, setDate] = useState(todayStr());
  const [syncing, setSyncing] = useState(false);
  const [savingId, setSavingId] = useState(null);
  const [msg, setMsg] = useState({ type: '', text: '' });

  // Machine connection (IP / port / Comm Key)
  const [device, setDevice] = useState({ ip: '', port: 4370, commKey: '', hasCommKey: false });
  const [deviceBusy, setDeviceBusy] = useState(false);

  // Month-end file exported from the machine
  const [csvText, setCsvText] = useState("");
  const [csvName, setCsvName] = useState("");
  const [csvOrder, setCsvOrder] = useState("auto");
  const [csvPreview, setCsvPreview] = useState(null);
  const [csvBusy, setCsvBusy] = useState(false);
  const runCsv = async (text, order, preview) => {
    setCsvBusy(true);
    try {
      const res = await biometricService.importCsv(text, { preview, dateOrder: order });
      if (preview) setCsvPreview(res.summary);
      else {
        setCsvPreview(null);
        setCsvText("");
        setCsvName("");
        flash("success", `Imported ${res.result.newPunches} new punches (${res.result.created} attendance created, ${res.result.updated} updated)`);
        loadStatus();
        loadLogs(date);
      }
    } catch (e) {
      setCsvPreview(null);
      flash("error", e.message || "Could not read the file");
    } finally {
      setCsvBusy(false);
    }
  };
  const pickCsv = (file) => {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      setCsvName(file.name);
      setCsvText(String(reader.result));
      runCsv(String(reader.result), csvOrder, true);
    };
    reader.readAsText(file);
  };

  // Attendance rules: weekly off, auto-absent, double-scan gap
  const [rules, setRules] = useState(null);
  const [rulesBusy, setRulesBusy] = useState(false);
  useEffect(() => {
    biometricService.getSettings().then((r) => setRules(r.settings)).catch(() => {});
  }, []);
  const saveRules = async () => {
    setRulesBusy(true);
    try {
      const res = await biometricService.saveSettings({ ...rules, dedupeSeconds: Number(rules.dedupeSeconds) || 0 });
      setRules(res.settings);
      flash("success", "Attendance rules saved");
    } catch (e) {
      flash("error", e.message || "Could not save rules");
    } finally {
      setRulesBusy(false);
    }
  };

  const loadDevice = useCallback(async () => {
    try {
      const res = await biometricService.getDevice();
      setDevice({ ip: res.device.ip, port: res.device.port, commKey: '', hasCommKey: res.device.hasCommKey });
    } catch (e) {
      flash('error', e.message || 'Could not load machine address');
    }
  }, []);

  const devicePayload = () => {
    const p = { ip: device.ip.trim(), port: Number(device.port) || 4370 };
    if (device.commKey !== '') p.commKey = device.commKey; // empty box = keep saved key
    return p;
  };

  const handleTestDevice = async () => {
    setDeviceBusy(true);
    try {
      const res = await biometricService.testDevice(devicePayload());
      const i = res.info;
      flash('success', `Connected. ${i.userCounts} users and ${i.logCounts} punches on the machine`);
    } catch (e) {
      flash('error', e.message || 'Could not connect');
    } finally {
      setDeviceBusy(false);
    }
  };

  const handleSaveDevice = async () => {
    setDeviceBusy(true);
    try {
      await biometricService.saveDevice(devicePayload());
      flash('success', 'Machine address saved');
      await Promise.all([loadDevice(), loadStatus()]);
    } catch (e) {
      flash('error', e.message || 'Could not save');
    } finally {
      setDeviceBusy(false);
    }
  };

  const handleRemoveKey = async () => {
    setDeviceBusy(true);
    try {
      await biometricService.saveDevice({ ip: device.ip.trim(), port: Number(device.port) || 4370, commKey: '' });
      flash('success', 'Comm Key removed');
      await loadDevice();
    } catch (e) {
      flash('error', e.message || 'Could not remove key');
    } finally {
      setDeviceBusy(false);
    }
  };

  // Per-worker duty hours (blank = standard hours)
  const [duty, setDuty] = useState({ defaults: null, workers: [] });
  const [dutyEdit, setDutyEdit] = useState({}); // laborId -> { late, minH, otH }
  const [dutySaving, setDutySaving] = useState(null);

  const minToHours = (m) => (m === null || m === undefined ? '' : String(Math.round((m / 60) * 100) / 100));
  const hoursToMin = (h) => (h === '' || h === null ? null : Math.round(Number(h) * 60));

  const [dutyOpen, setDutyOpen] = useState(null); // worker whose editor is open
  const [dutySearch, setDutySearch] = useState('');
  const [dutyFilter, setDutyFilter] = useState('all'); // all | custom

  const EMPTY_DUTY = { late: '', otH: '' };
  const dutyForm = (id) => dutyEdit[id] || EMPTY_DUTY;
  // otH = the worker's full duty hours (blank = standard)
  const hasCustom = (e) => e.late !== '' || e.otH !== '';
  const fmtHours = (m) => `${Math.round((m / 60) * 100) / 100} h`;

  // The hours that will really apply: the worker's own value, else the company default
  const effective = (e) => {
    const d = duty.defaults || { halfDayAfter: '', minWorkMinutes: 0, overtimeMinutes: 600 };
    const otM = e.otH !== '' ? hoursToMin(e.otH) : d.overtimeMinutes;
    return {
      late: e.late === 'off' ? '' : e.late || d.halfDayAfter || '',
      otM,
      minM: Math.round(otM / 2), // Half Day = worked less than half the duty hours
    };
  };

  const describeDuty = (e) => {
    const x = effective(e);
    return `Duty ${fmtHours(x.otM)} · Half Day under ${fmtHours(x.minM)} · Overtime over ${fmtHours(x.otM)} · ${
      x.late ? `Late after ${x.late}` : 'No late rule'
    }`;
  };

  const dutyProblem = (e) => {
    const x = effective(e);
    if (!(x.otM >= 60) || x.otM > 1440) return 'Duty hours must be between 1 and 24';
    return '';
  };

  const visibleDutyWorkers = duty.workers.filter(
    (w) =>
      w.name.toLowerCase().includes(dutySearch.trim().toLowerCase()) &&
      (dutyFilter === 'all' || hasCustom(dutyForm(w._id)))
  );

  const loadDuty = useCallback(async () => {
    try {
      const res = await biometricService.getDuty();
      setDuty({ defaults: res.defaults, workers: res.workers });
      setDutyEdit(
        Object.fromEntries(
          res.workers.map((w) => [
            w._id,
            {
              late: w.duty.halfDayAfter === '' ? 'off' : w.duty.halfDayAfter || '',
              otH: minToHours(w.duty.overtimeMinutes),
            },
          ])
        )
      );
    } catch (e) {
      flash('error', e.message || 'Could not load duty hours');
    }
  }, []);

  const setDutyField = (id, patch) => setDutyEdit((d) => ({ ...d, [id]: { ...d[id], ...patch } }));

  const handleSaveDuty = async (w, reset = false) => {
    const e = reset ? { late: '', otH: '' } : dutyEdit[w._id];
    setDutySaving(w._id);
    try {
      const res = await biometricService.saveDuty(w._id, {
        halfDayAfter: e.late,
        dutyHours: e.otH === '' ? null : Number(e.otH),
      });
      const r = res.recalculated;
      flash('success', `${res.message}. Re-applied: ${r?.updated ?? 0} changed`);
      await loadDuty();
    } catch (err) {
      flash('error', err.message || 'Could not save duty hours');
    } finally {
      setDutySaving(null);
    }
  };

  const flash = (type, text) => {
    setMsg({ type, text });
    setTimeout(() => setMsg({ type: '', text: '' }), 5000);
  };

  const loadStatus = useCallback(async () => {
    try {
      setStatus(await biometricService.getStatus());
    } catch (e) {
      flash('error', e.message || 'Could not load status');
    }
  }, []);

  const loadLabor = useCallback(async () => {
    try {
      const res = await laborService.getAllLabor();
      const list = (res.labor || []).filter((l) => l.employmentStatus === 'Active');
      setLabor(list);
      setIds(Object.fromEntries(list.map((l) => [l._id, l.biometricId || ''])));
    } catch (e) {
      flash('error', e.message || 'Could not load workers');
    }
  }, []);

  const [summary, setSummary] = useState([]);
  const [openId, setOpenId] = useState(null); // worker whose punches are expanded

  const loadLogs = useCallback(async (d) => {
    try {
      const [res, sum] = await Promise.all([biometricService.getLogs(d), biometricService.getSummary(d)]);
      setLogs(res.logs || []);
      setSummary(sum.summary || []);
    } catch (e) {
      flash('error', e.message || 'Could not load punches');
    }
  }, []);

  useEffect(() => {
    loadStatus();
    loadLabor();
    loadDevice();
    loadDuty();
  }, [loadStatus, loadLabor, loadDevice, loadDuty]);

  useEffect(() => {
    loadLogs(date);
  }, [date, loadLogs]);

  const handleSync = async () => {
    setSyncing(true);
    try {
      const res = await biometricService.syncNow();
      const r = res.result;
      flash(
        'success',
        `Synced: ${r.newPunches} new punches, ${r.created} attendance created, ${r.updated} updated`
      );
      await Promise.all([loadStatus(), loadLogs(date)]);
    } catch (e) {
      flash('error', e.message || 'Sync failed');
      loadStatus();
    } finally {
      setSyncing(false);
    }
  };

  const handleLoadDeviceUsers = async () => {
    try {
      const res = await biometricService.getDeviceUsers();
      setDeviceUsers(res.users || []);
      flash('success', `${res.users?.length || 0} users found on the machine`);
    } catch (e) {
      flash('error', e.message || 'Cannot reach the machine');
    }
  };

  // Link a machine user straight to a chosen worker
  const handleLinkDeviceUser = async (deviceUserId, laborId) => {
    setSavingId(`dev-${deviceUserId}`);
    try {
      await biometricService.mapLabor(laborId, deviceUserId);
      flash('success', `Machine ID ${deviceUserId} linked`);
      await loadLabor();
    } catch (e) {
      flash('error', e.message || 'Could not link');
    } finally {
      setSavingId(null);
    }
  };

  const handleSave = async (l) => {
    setSavingId(l._id);
    try {
      await biometricService.mapLabor(l._id, (ids[l._id] || '').trim());
      flash('success', `${l.name} saved`);
      await loadLabor();
    } catch (e) {
      flash('error', e.message || 'Could not save');
    } finally {
      setSavingId(null);
    }
  };

  const linkedCount = labor.filter((l) => l.biometricId).length;

  return (
    <div className="biometric-page sideber-container-Mobile">
      <Sidebar />
      <div className="biometric-content">
        <div className="bio-header">
          <div>
            <h1>Biometric Attendance</h1>
            <p>ZKTeco machine: link workers and sync punches into attendance</p>
          </div>
          <button className="bio-btn primary" onClick={handleSync} disabled={syncing}>
            <FiRefreshCw className={syncing ? 'bio-spin' : ''} />
            {syncing ? 'Syncing…' : 'Sync now'}
          </button>
        </div>

        {msg.text && <div className={`bio-msg ${msg.type}`}>{msg.text}</div>}

        {/* Status */}
        <div className="bio-cards">
          <div className="bio-card blue">
            <span className="bio-icon"><FiCpu /></span>
            <span className="bio-label">Machine</span>
            <strong className={status?.configured ? 'ok' : 'warn'}>
              {status ? (status.configured ? 'Configured' : 'Not configured (set ZK_IP in .env)') : '…'}
            </strong>
          </div>
          <div className="bio-card violet">
            <span className="bio-icon"><FiClock /></span>
            <span className="bio-label">Last sync</span>
            <strong>{status?.lastSync ? new Date(status.lastSync).toLocaleString() : 'Never'}</strong>
          </div>
          <div className="bio-card green">
            <span className="bio-icon"><FiUsers /></span>
            <span className="bio-label">Linked workers</span>
            <strong>
              {linkedCount} / {labor.length}
            </strong>
          </div>
          <div className="bio-card amber">
            <span className="bio-icon"><FiActivity /></span>
            <span className="bio-label">Last result</span>
            <strong className={status?.lastError ? 'warn' : ''}>
              {status?.lastError
                ? status.lastError
                : status?.lastResult
                ? `${status.lastResult.fetched} punches read`
                : '—'}
            </strong>
          </div>
        </div>

        {/* Machine connection */}
        <section className="bio-section">
          <div className="bio-section-head">
            <h2>Import machine file (CSV)</h2>
          </div>
          <p className="bio-hint">
            Month-end file from the machine (USB export). Punches are added (duplicates ignored) and attendance is built for every day in the file.
          </p>
          <div className="bio-upload">
            <label className="bio-drop">
              <FiUploadCloud />
              <span>
                <strong>{csvName || "Choose machine file"}</strong>
                <small>CSV, TXT, DAT or XLS</small>
              </span>
              <input type="file" accept=".csv,.txt,.dat,.xls" onChange={(e) => { pickCsv(e.target.files[0]); e.target.value = ""; }} />
            </label>
            <select
              className="bio-input bio-select"
            value={csvOrder}
            onChange={(e) => {
              setCsvOrder(e.target.value);
              if (csvText) runCsv(csvText, e.target.value, true);
            }}
          >
            <option value="auto">Date format: auto</option>
            <option value="dmy">Day/Month/Year</option>
            <option value="mdy">Month/Day/Year</option>
          </select>
            {csvBusy && <span>Reading…</span>}
          </div>
          {csvPreview && (
            <div className="bio-preview">
              <div>
                <strong>{csvName}</strong>: {csvPreview.punches} punches, {csvPreview.users} users ({csvPreview.linkedUsers} linked),{" "}
                {new Date(csvPreview.from).toLocaleDateString()} to {new Date(csvPreview.to).toLocaleDateString()}
                {csvPreview.skippedRows > 0 && `, ${csvPreview.skippedRows} rows skipped`}
              </div>
              <div>
                First punch: {csvPreview.sample[0] && new Date(csvPreview.sample[0].record_time).toLocaleString()} (check the date looks right)
              </div>
              {csvPreview.unlinkedUsers.length > 0 && (
                <small>Machine IDs not linked to a worker yet: {csvPreview.unlinkedUsers.join(", ")}. They are saved and applied once linked.</small>
              )}
              <div style={{ marginTop: 8 }}>
                <button className="bio-btn primary" disabled={csvBusy} onClick={() => runCsv(csvText, csvOrder, false)}>
                  Import {csvPreview.punches} punches
                </button>
              </div>
            </div>
          )}
        </section>

        <section className="bio-section">
          <div className="bio-section-head">
            <h2>Machine connection</h2>
            <div>
              <button className="bio-btn" onClick={handleTestDevice} disabled={deviceBusy || !device.ip} style={{ marginRight: 8 }}>
                {deviceBusy ? 'Please wait…' : 'Test connection'}
              </button>
              <button className="bio-btn primary" onClick={handleSaveDevice} disabled={deviceBusy || !device.ip}>
                Save
              </button>
            </div>
          </div>
          <p className="bio-hint">
            Enter your machine's local IP address (on the machine: Menu, Comm., Ethernet). The server running this app must be on the same network.
          </p>
          <div className="bio-rules">
            <label>
              <span>Machine IP address</span>
              <input
                className="bio-input"
                placeholder="192.168.1.42"
                value={device.ip}
                onChange={(e) => setDevice({ ...device, ip: e.target.value })}
              />
            </label>
            <label>
              <span>Port</span>
              <input
                type="number"
                className="bio-input"
                value={device.port}
                onChange={(e) => setDevice({ ...device, port: e.target.value })}
              />
              <small>Almost always 4370.</small>
            </label>
            <label>
              <span>Comm Key (password)</span>
              <input
                type="password"
                autoComplete="new-password"
                className="bio-input"
                placeholder={device.hasCommKey ? 'Saved (leave empty to keep)' : 'Leave empty if none'}
                value={device.commKey}
                onChange={(e) => setDevice({ ...device, commKey: e.target.value })}
              />
              <small>
                Menu, Comm., PC Connection.{' '}
                {device.hasCommKey && (
                  <button type="button" className="bio-link" onClick={handleRemoveKey}>
                    Remove saved key
                  </button>
                )}
              </small>
            </label>
          </div>
        </section>

        {/* Duty hours per worker */}
        <section className="bio-section">
          <div className="bio-section-head">
            <div>
              <h2>Duty hours per worker</h2>
              <p className="bio-hint" style={{ margin: '4px 0 0' }}>
                Set each worker's own hours. Work time is counted from their first punch to their last punch of the day.
                Saving re-applies the hours to that worker's past attendance.
              </p>
            </div>
            <div className="duty-tools">
              <input
                className="bio-input duty-search"
                placeholder="Search worker…"
                value={dutySearch}
                onChange={(e) => setDutySearch(e.target.value)}
              />
              <div className="duty-seg">
                <button className={dutyFilter === 'all' ? 'on' : ''} onClick={() => setDutyFilter('all')}>
                  All ({duty.workers.length})
                </button>
                <button className={dutyFilter === 'custom' ? 'on' : ''} onClick={() => setDutyFilter('custom')}>
                  Custom ({duty.workers.filter((w) => hasCustom(dutyForm(w._id))).length})
                </button>
              </div>
            </div>
          </div>

          {duty.defaults && (
            <div className="duty-default">
              <strong>Standard hours</strong>
              <span>{describeDuty({ late: '', otH: '' })}</span>
              <small>Used for any worker you haven't set hours for.</small>
            </div>
          )}

          {rules && (
            <div className="bio-rulebox">
              <div className="bio-rulebox-head">
                <strong>Attendance rules</strong>
                <button type="button" className="bio-btn primary small" onClick={saveRules} disabled={rulesBusy}>
                  {rulesBusy ? "Saving…" : "Save rules"}
                </button>
              </div>
              <div className="bio-rulebox-row">
                <span>Weekly off</span>
                <div className="bio-days">
                  {["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((d, i) => (
                    <label key={d} className={rules.weeklyOff.includes(i) ? "on" : ""}>
                      <input
                        type="checkbox"
                        checked={rules.weeklyOff.includes(i)}
                        onChange={(e) =>
                          setRules({ ...rules, weeklyOff: e.target.checked ? [...rules.weeklyOff, i] : rules.weeklyOff.filter((x) => x !== i) })
                        }
                      />
                      {d}
                    </label>
                  ))}
                </div>
              </div>
              <div className="bio-rulebox-row">
                <label className="duty-check">
                  <input type="checkbox" checked={rules.autoAbsent} onChange={(e) => setRules({ ...rules, autoAbsent: e.target.checked })} />
                  Auto-mark Absent when no punch
                </label>
                <label className="duty-check">
                  Double scan gap (seconds)
                  <input className="bio-input bio-num" type="number" min="0" value={rules.dedupeSeconds} onChange={(e) => setRules({ ...rules, dedupeSeconds: e.target.value })} />
                </label>
              </div>
              <small>Auto-Absent only runs for finished days, and only if the machine recorded someone that day.</small>
            </div>
          )}

          <div className="duty-list">
            {visibleDutyWorkers.length === 0 && <div className="duty-empty">No workers found</div>}

            {visibleDutyWorkers.map((w) => {
              const e = dutyForm(w._id);
              const custom = hasCustom(e);
              const open = dutyOpen === w._id;
              const problem = dutyProblem(e);

              return (
                <div key={w._id} className={`duty-row ${open ? 'open' : ''}`}>
                  <div className="duty-row-main">
                    <div className="duty-avatar">{w.name.trim().charAt(0).toUpperCase()}</div>
                    <div className="duty-who">
                      <strong>{w.name}</strong>
                      <small>{w.designation || 'Worker'}</small>
                    </div>
                    <div className={`duty-summary ${custom ? 'custom' : ''}`}>
                      <span className="duty-pill">{custom ? 'Custom hours' : 'Standard hours'}</span>
                      <span>{describeDuty(e)}</span>
                    </div>
                    <button className="bio-btn small" onClick={() => setDutyOpen(open ? null : w._id)}>
                      {open ? 'Close' : 'Edit'}
                    </button>
                  </div>

                  {open && (
                    <div className="duty-edit">
                      <div className="duty-field">
                        <label>Duty hours per day</label>
                        <div className="duty-inputline">
                          <input
                            type="number"
                            min="0.25"
                            step="0.25"
                            className="bio-input"
                            placeholder={minToHours(duty.defaults?.overtimeMinutes)}
                            value={e.otH}
                            onChange={(ev) => setDutyField(w._id, { otH: ev.target.value })}
                          />
                          <span>hours</span>
                        </div>
                        <div className="duty-chips">
                          {[8, 9, 10, 12].map((h) => (
                            <button
                              key={h}
                              type="button"
                              className={Number(e.otH) === h ? 'on' : ''}
                              onClick={() => setDutyField(w._id, { otH: String(h) })}
                            >
                              {h} h
                            </button>
                          ))}
                        </div>
                        <small>
                          Works less than half ({fmtHours(effective(e).minM)}) = Half Day. Works more than{' '}
                          {fmtHours(effective(e).otM)} = Overtime.
                        </small>
                      </div>

                      <div className="duty-field">
                        <label>Duty starts at (late after)</label>
                        <div className="duty-inputline">
                          <input
                            type="time"
                            className="bio-input"
                            disabled={e.late === 'off'}
                            value={e.late === 'off' ? '' : e.late}
                            onChange={(ev) => setDutyField(w._id, { late: ev.target.value })}
                          />
                          <label className="duty-check">
                            <input
                              type="checkbox"
                              checked={e.late === 'off'}
                              onChange={(ev) => setDutyField(w._id, { late: ev.target.checked ? 'off' : '' })}
                            />
                            No late rule
                          </label>
                        </div>
                        <small>First punch after this time = Half Day.</small>
                      </div>

                      <div className="duty-foot">
                        <div className={`duty-preview ${problem ? 'bad' : ''}`}>
                          {problem || `Result: ${describeDuty(e)}`}
                        </div>
                        <div className="duty-actions">
                          <button className="bio-btn primary" disabled={!!problem || dutySaving === w._id} onClick={() => handleSaveDuty(w)}>
                            {dutySaving === w._id ? 'Saving…' : 'Save'}
                          </button>
                          {custom && (
                            <button className="bio-btn" disabled={dutySaving === w._id} onClick={() => handleSaveDuty(w, true)}>
                              Use default
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </section>

        {/* Link workers */}
        <section className="bio-section">
          <div className="bio-section-head">
            <h2>Link workers to machine IDs</h2>
            <button className="bio-btn" onClick={handleLoadDeviceUsers}>
              Load users from machine
            </button>
          </div>
          <p className="bio-hint">
            Click "Load users from machine", then choose the worker for each machine user. Or type a machine ID next to a worker below.
          </p>

          {deviceUsers.length > 0 && (
            <div className="bio-device-box">
              <strong>Users on the machine ({deviceUsers.length})</strong>
              <table className="bio-table">
                <thead>
                  <tr>
                    <th>Machine ID</th>
                    <th>Name on machine</th>
                    <th>Linked worker</th>
                  </tr>
                </thead>
                <tbody>
                  {deviceUsers.map((u) => {
                    const linked = labor.find((l) => l.biometricId === u.deviceUserId);
                    return (
                      <tr key={u.deviceUserId}>
                        <td>{u.deviceUserId}</td>
                        <td>{u.name || '—'}</td>
                        <td>
                          {linked ? (
                            <span className="ok">{linked.name}</span>
                          ) : (
                            <select
                              className="bio-input"
                              value=""
                              disabled={savingId === `dev-${u.deviceUserId}`}
                              onChange={(e) => e.target.value && handleLinkDeviceUser(u.deviceUserId, e.target.value)}
                            >
                              <option value="">Choose worker…</option>
                              {labor
                                .filter((l) => !l.biometricId)
                                .map((l) => (
                                  <option key={l._id} value={l._id}>
                                    {l.name}
                                  </option>
                                ))}
                            </select>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}

          <div className="bio-table-wrap">
            <table className="bio-table">
              <thead>
                <tr>
                  <th>Worker</th>
                  <th>Father name</th>
                  <th>Machine user ID</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                {labor.length === 0 && (
                  <tr>
                    <td colSpan="4" className="bio-empty">
                      No active workers
                    </td>
                  </tr>
                )}
                {labor.map((l) => {
                  const dirty = (ids[l._id] || '') !== (l.biometricId || '');
                  return (
                    <tr key={l._id}>
                      <td>{l.name}</td>
                      <td>{l.fatherName}</td>
                      <td>
                        <input
                          className="bio-input"
                          value={ids[l._id] ?? ''}
                          placeholder="e.g. 5"
                          onChange={(e) => setIds({ ...ids, [l._id]: e.target.value })}
                        />
                      </td>
                      <td>
                        <button
                          className="bio-btn small"
                          disabled={!dirty || savingId === l._id}
                          onClick={() => handleSave(l)}
                        >
                          {savingId === l._id ? 'Saving…' : 'Save'}
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>

        {/* Punch log */}
        <section className="bio-section">
          <div className="bio-section-head">
            <h2>Punches</h2>
            <input
              type="date"
              className="bio-input date"
              value={date}
              max={todayStr()}
              onChange={(e) => setDate(e.target.value)}
            />
          </div>
          <h3 className="bio-sub">Daily summary</h3>
          <p className="bio-hint">
            In = first punch of the day, Out = last punch. Time worked = Out minus In.
          </p>
          <div className="bio-table-wrap">
            <table className="bio-table">
              <thead>
                <tr>
                  <th>Worker</th>
                  <th>In</th>
                  <th>Out</th>
                  <th>Time worked</th>
                  <th>Punches</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {summary.length === 0 && (
                  <tr>
                    <td colSpan="6" className="bio-empty">
                      No punches for this date
                    </td>
                  </tr>
                )}
                {[...summary]
                  .sort((a, b) => b.punches - a.punches)
                  .map((s) => {
                    const open = openId === s.deviceUserId;
                    const workerPunches = logs.filter((p) => p.deviceUserId === s.deviceUserId);
                    return (
                      <React.Fragment key={s.deviceUserId}>
                        <tr
                          className={`bio-click-row ${open ? 'open' : ''}`}
                          onClick={() => setOpenId(open ? null : s.deviceUserId)}
                          title="Click to see every punch"
                        >
                          <td>
                            <span className="bio-arrow">{open ? '▼' : '▶'}</span>{' '}
                            {s.name || <span className="warn">Not linked (ID {s.deviceUserId})</span>}
                          </td>
                          <td>{fmtShort(s.firstPunch)}</td>
                          <td>
                            {s.waitingForOut ? <span className="warn">No out punch yet</span> : fmtShort(s.lastPunch)}
                          </td>
                          <td>
                            <strong>{s.waitingForOut ? '—' : fmtDuration(s.workedSeconds)}</strong>
                          </td>
                          <td>
                            <span className="bio-count">{s.punches}</span>
                          </td>
                          <td>
                            <span className={`bio-status ${s.status.replace(/\s/g, '').toLowerCase()}`}>{s.status}</span>
                          </td>
                        </tr>
                        {open && (
                          <tr className="bio-detail-row">
                            <td colSpan="6">
                              <div className="bio-detail">
                                <strong>
                                  {s.name || `ID ${s.deviceUserId}`} punched {s.punches} {s.punches === 1 ? 'time' : 'times'}:
                                </strong>
                                <ol>
                                  {workerPunches.map((p, i) => (
                                    <li key={p._id}>
                                      {fmtTime(p.timestamp)}
                                      {i === 0 && <span className="bio-tag">In</span>}
                                      {i === workerPunches.length - 1 && workerPunches.length > 1 && (
                                        <span className="bio-tag out">Out</span>
                                      )}
                                    </li>
                                  ))}
                                </ol>
                              </div>
                            </td>
                          </tr>
                        )}
                      </React.Fragment>
                    );
                  })}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    </div>
  );
};

export default BiometricPage;

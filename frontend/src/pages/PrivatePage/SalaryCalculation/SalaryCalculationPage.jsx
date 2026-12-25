import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { FiChevronLeft, FiChevronRight, FiPrinter, FiSearch } from 'react-icons/fi';
import Sidebar from '../../../components/Sidebar/Sidebar';
import paymentService from '../../../api/paymentService';
import { esc, money } from '../../../utils/printReceipt';
import './SalaryCalculationPage.css';

const MONTHS = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December'
];

const prevOf = (month, year) => (month === 1 ? { month: 12, year: year - 1 } : { month: month - 1, year });
const nextOf = (month, year) => (month === 12 ? { month: 1, year: year + 1 } : { month: month + 1, year });

const SalaryCalculationPage = () => {
  const navigate = useNavigate();
  const today = new Date();
  const [period, setPeriod] = useState({ month: today.getMonth() + 1, year: today.getFullYear() });
  const [sheet, setSheet] = useState(null);
  const [previous, setPrevious] = useState(null); // totals of the month before, for comparison
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');

  const isCurrent = period.month === today.getMonth() + 1 && period.year === today.getFullYear();
  const prevPeriod = prevOf(period.month, period.year);
  const isLastMonth =
    period.month === prevOf(today.getMonth() + 1, today.getFullYear()).month &&
    period.year === prevOf(today.getMonth() + 1, today.getFullYear()).year;

  const load = useCallback(async () => {
    try {
      setLoading(true);
      setError('');
      const p = prevOf(period.month, period.year);
      const [cur, prev] = await Promise.all([
        paymentService.getSalarySheet(period.month, period.year),
        paymentService.getSalarySheet(p.month, p.year).catch(() => null)
      ]);
      setSheet(cur);
      setPrevious(prev);
    } catch (err) {
      setError(err.message || 'Could not load the salary sheet');
    } finally {
      setLoading(false);
    }
  }, [period]);

  useEffect(() => {
    load();
  }, [load]);

  const rows = useMemo(() => {
    const q = search.trim().toLowerCase();
    return (sheet?.rows || []).filter((r) => !q || r.name.toLowerCase().includes(q));
  }, [sheet, search]);

  const change =
    previous && previous.totals.earned > 0
      ? ((sheet.totals.earned - previous.totals.earned) / previous.totals.earned) * 100
      : null;

  const years = Array.from({ length: 5 }, (_, i) => today.getFullYear() - i);

  const handlePrint = () => {
    const win = window.open('', '_blank', 'width=1100,height=800');
    if (!win) return alert('Please allow pop-ups to print.');
    const head = ['Worker', 'Pay', 'Present', 'Overtime', 'Half', 'Absent', 'Friday extra', 'Earned', 'Paid', 'Remaining'];
    const body = rows
      .map(
        (r) => `<tr>
          <td>${esc(r.name)}<br><small>${esc(r.designation || '')}</small></td>
          <td>${esc(r.paymentType === 'Monthly' ? money(r.monthlySalary) + '/mo' : money(r.dailyRate) + '/day')}</td>
          <td class="c">${r.presentDays}</td><td class="c">${r.overtimeDays}</td><td class="c">${r.halfDays}</td>
          <td class="c">${r.absentDays}</td><td class="r">${esc(r.fridayPay ? money(r.fridayPay) : '—')}</td>
          <td class="r"><b>${esc(money(r.earned))}</b></td><td class="r">${esc(money(r.paid))}</td>
          <td class="r"><b>${esc(money(r.remaining))}</b></td></tr>`
      )
      .join('');
    win.document.write(`<!doctype html><html><head><meta charset="utf-8"><title>Salary Sheet</title><style>
      @page { size: A4 landscape; margin: 12mm; }
      body { font-family: Arial, sans-serif; color: #111; }
      h1 { margin: 0; font-size: 20px; } .sub { color: #555; margin: 4px 0 14px; font-size: 13px; }
      table { width: 100%; border-collapse: collapse; font-size: 12px; }
      th, td { border: 1px solid #bbb; padding: 6px 7px; text-align: left; } th { background: #f0f0f0; }
      .c { text-align: center; } .r { text-align: right; } small { color: #666; }
      tfoot td { font-weight: 700; background: #f7f7f7; }
    </style></head><body>
      <h1>Salary Sheet — ${esc(MONTHS[period.month - 1])} ${period.year}</h1>
      <div class="sub">Calculated from attendance. Friday is the weekly off; Fridays worked are paid extra.</div>
      <table><thead><tr>${head.map((h) => `<th>${esc(h)}</th>`).join('')}</tr></thead>
      <tbody>${body}</tbody>
      <tfoot><tr><td colspan="6">Total (${rows.length} workers)</td>
        <td class="r">${esc(money(rows.reduce((s, r) => s + r.fridayPay, 0)))}</td>
        <td class="r">${esc(money(rows.reduce((s, r) => s + r.earned, 0)))}</td>
        <td class="r">${esc(money(rows.reduce((s, r) => s + r.paid, 0)))}</td>
        <td class="r">${esc(money(rows.reduce((s, r) => s + r.remaining, 0)))}</td></tr></tfoot></table>
      <script>window.onload=function(){window.focus();window.print();};</script></body></html>`);
    win.document.close();
  };

  return (
    <div className="salary-page sideber-container-Mobile">
      <Sidebar />
      <div className="salary-content">
        <div className="salary-header">
          <div>
            <h1>Salary Calculation</h1>
            <p>Each worker's salary for the month, worked out from attendance</p>
          </div>
          <button className="salary-btn primary" onClick={handlePrint} disabled={!rows.length}>
            <FiPrinter /> Print sheet
          </button>
        </div>

        {/* Month picker */}
        <div className="salary-picker">
          <div className="salary-quick">
            <button className={isCurrent ? 'on' : ''} onClick={() => setPeriod({ month: today.getMonth() + 1, year: today.getFullYear() })}>
              This month
            </button>
            <button
              className={isLastMonth ? 'on' : ''}
              onClick={() => setPeriod(prevOf(today.getMonth() + 1, today.getFullYear()))}
            >
              Last month
            </button>
          </div>
          <div className="salary-nav">
            <button className="salary-btn" onClick={() => setPeriod(prevOf(period.month, period.year))} title="Previous month">
              <FiChevronLeft />
            </button>
            <select value={period.month} onChange={(e) => setPeriod({ ...period, month: Number(e.target.value) })}>
              {MONTHS.map((m, i) => (
                <option key={m} value={i + 1}>{m}</option>
              ))}
            </select>
            <select value={period.year} onChange={(e) => setPeriod({ ...period, year: Number(e.target.value) })}>
              {years.map((y) => (
                <option key={y} value={y}>{y}</option>
              ))}
            </select>
            <button className="salary-btn" onClick={() => setPeriod(nextOf(period.month, period.year))} title="Next month">
              <FiChevronRight />
            </button>
          </div>
          <div className="salary-search">
            <FiSearch />
            <input placeholder="Search worker…" value={search} onChange={(e) => setSearch(e.target.value)} />
          </div>
        </div>

        {error && <div className="salary-msg">{error}</div>}

        {sheet && (
          <>
            <div className="salary-cards">
              <div className="salary-card">
                <span>Total salary — {MONTHS[period.month - 1]}</span>
                <strong>{money(sheet.totals.earned)}</strong>
                {change !== null && (
                  <small className={change >= 0 ? 'up' : 'down'}>
                    {change >= 0 ? '▲' : '▼'} {Math.abs(change).toFixed(1)}% vs {MONTHS[prevPeriod.month - 1]}
                  </small>
                )}
              </div>
              <div className="salary-card">
                <span>Paid</span>
                <strong className="ok">{money(sheet.totals.paid)}</strong>
              </div>
              <div className="salary-card">
                <span>Still to pay</span>
                <strong className={sheet.totals.remaining > 0 ? 'warn' : 'ok'}>{money(sheet.totals.remaining)}</strong>
              </div>
              <div className="salary-card">
                <span>{MONTHS[prevPeriod.month - 1]} (previous month)</span>
                <strong>{previous ? money(previous.totals.earned) : '—'}</strong>
                {previous && <small>Paid {money(previous.totals.paid)} · Left {money(previous.totals.remaining)}</small>}
              </div>
            </div>

            {isCurrent && (
              <p className="salary-note">
                This month isn't finished, so these amounts are what each worker has earned so far.
              </p>
            )}
          </>
        )}

        <div className="salary-table-wrap">
          <table className="salary-table">
            <thead>
              <tr>
                <th>Worker</th>
                <th>Pay</th>
                <th className="c">Present</th>
                <th className="c">Overtime</th>
                <th className="c">Half</th>
                <th className="c">Absent</th>
                <th className="r">Friday extra</th>
                <th className="r">Earned</th>
                <th className="r">Paid</th>
                <th className="r">Remaining</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {loading && (
                <tr><td colSpan={11} className="salary-empty">Calculating…</td></tr>
              )}
              {!loading && rows.length === 0 && (
                <tr><td colSpan={11} className="salary-empty">No workers found</td></tr>
              )}
              {!loading &&
                rows.map((r) => (
                  <tr key={r.laborId}>
                    <td>
                      <strong>{r.name}</strong>
                      <small>{r.designation}</small>
                    </td>
                    <td>
                      {r.paymentType === 'Monthly' ? (
                        <>
                          {money(r.monthlySalary)}<small>per month · {money(r.dailyRate)}/day</small>
                        </>
                      ) : (
                        <>
                          {money(r.dailyRate)}<small>per day</small>
                        </>
                      )}
                    </td>
                    <td className="c">{r.presentDays}</td>
                    <td className="c">{r.overtimeDays}</td>
                    <td className="c">{r.halfDays}</td>
                    <td className="c">{r.absentDays}</td>
                    <td className="r">{r.fridayPay ? <span className="salary-extra">+{money(r.fridayPay)}</span> : '—'}</td>
                    <td className="r"><strong>{money(r.earned)}</strong></td>
                    <td className="r">{money(r.paid)}</td>
                    <td className="r">
                      <strong className={r.remaining > 0 ? 'warn' : 'ok'}>{money(r.remaining)}</strong>
                    </td>
                    <td className="r">
                      <button className="salary-btn small" onClick={() => navigate(`/Worker-Details-Page/${r.laborId}`)}>
                        Details / Pay
                      </button>
                    </td>
                  </tr>
                ))}
            </tbody>
            {!loading && rows.length > 0 && (
              <tfoot>
                <tr>
                  <td colSpan={6}>Total ({rows.length} workers)</td>
                  <td className="r">{money(rows.reduce((s, r) => s + r.fridayPay, 0))}</td>
                  <td className="r">{money(rows.reduce((s, r) => s + r.earned, 0))}</td>
                  <td className="r">{money(rows.reduce((s, r) => s + r.paid, 0))}</td>
                  <td className="r">{money(rows.reduce((s, r) => s + r.remaining, 0))}</td>
                  <td />
                </tr>
              </tfoot>
            )}
          </table>
        </div>
      </div>
    </div>
  );
};

export default SalaryCalculationPage;

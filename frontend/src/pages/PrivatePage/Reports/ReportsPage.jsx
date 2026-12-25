import React, { useState, useEffect } from "react";
import { ResponsiveContainer, BarChart, Bar, AreaChart, Area, PieChart, Pie, Cell, XAxis, YAxis, CartesianGrid, Tooltip, Legend, LabelList } from "recharts";
import Sidebar from "../../../components/Sidebar/Sidebar";
import { getReport } from "../../../api/reportApi";
import { ymd, addDays, periodRange, summarise } from "./reportMath";
import "./ReportsPage.css";

const money = (n) => `Rs. ${Math.round(n || 0).toLocaleString("en-PK")}`;
const short = (n) => (Math.abs(n) >= 1e6 ? `${+(n / 1e6).toFixed(1)}M` : Math.abs(n) >= 1000 ? `${Math.round(n / 1000)}K` : `${Math.round(n)}`);
const day = (d) => new Date(d).toLocaleDateString("en-GB");
const nice = (d) => new Date(d).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
const pct = (n) => (n === null ? "—" : `${n.toFixed(1)}%`);
const SALES = "#2563eb";
const PROFIT = "#16a34a";
const STATUS = { pending: "New Order", "in-progress": "In Progress", completed: "Completed" };
const PERIODS = [["daily", "Daily"], ["weekly", "Weekly"], ["monthly", "Monthly"], ["yearly", "Yearly"], ["custom", "From – To"]];

// Monthly targets are a preference of this browser
const loadTargets = () => {
  try {
    return { sales: "", profit: "", ...JSON.parse(localStorage.getItem("reportTargets")) };
  } catch {
    return { sales: "", profit: "" };
  }
};

const Table = ({ title, columns, rows }) => (
  <section className="rpt-section">
    <h3>
      {title} ({rows.length})
    </h3>
    <div className="rpt-scroll">
      <table>
        <thead>
          <tr>
            {columns.map((c) => (
              <th key={c[0]}>{c[0]}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.length === 0 && (
            <tr>
              <td colSpan={columns.length}>No records</td>
            </tr>
          )}
          {rows.map((r, i) => (
            <tr key={i}>
              {columns.map((c) => (
                <td key={c[0]}>{c[1](r)}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  </section>
);

const Summary = ({ title, note, s }) => (
  <section className="rpt-section">
    <h3>
      {title} <small>({note})</small>
    </h3>
    <div className="rpt-tiles">
      <div>
        <span>Sales</span>
        <strong className="blue">{money(s.sales)}</strong>
      </div>
      <div>
        <span>Expenses</span>
        <strong className="red">{money(s.costs)}</strong>
      </div>
      <div>
        <span>Profit</span>
        <strong className={s.profit < 0 ? "red" : "green"}>{money(s.profit)}</strong>
      </div>
      <div className="soft">
        <span>Profit %</span>
        <strong className={s.profit < 0 ? "red" : "green"}>{pct(s.percent)}</strong>
      </div>
    </div>
  </section>
);

const Target = ({ label, achieved, value, onChange }) => {
  const percent = Number(value) > 0 ? (achieved / value) * 100 : null;
  return (
    <div className="rpt-target">
      <label>
        {label} Target
        <input type="number" min="0" placeholder="Set target" value={value} onChange={(e) => onChange(e.target.value)} />
      </label>
      <div>
        <span>Achieved</span>
        <b>{money(achieved)}</b>
      </div>
      <div>
        <span>Achievement</span>
        <b className="green">{pct(percent)}</b>
      </div>
      <div className="rpt-bar">
        <i style={{ width: `${Math.max(0, Math.min(100, percent || 0))}%` }} />
      </div>
    </div>
  );
};

export default function ReportsPage() {
  const [date, setDate] = useState(() => ymd(new Date()));
  const [period, setPeriod] = useState("monthly");
  const [custom, setCustom] = useState(() => periodRange("monthly", ymd(new Date())));
  const [loaded, setLoaded] = useState(null); // { period, month, week } reports
  const [error, setError] = useState("");
  const [targets, setTargets] = useState(loadTargets);

  const range = period === "custom" ? custom : periodRange(period, date);
  const month = periodRange("monthly", date);
  const weekFrom = addDays(date, -6);
  const valid = Boolean(date && range.from && range.to && range.from <= range.to);

  useEffect(() => {
    if (!valid) return;
    let alive = true;
    Promise.all([getReport(range.from, range.to), getReport(month.from, month.to), getReport(weekFrom, date)])
      .then(([p, m, w]) => alive && (setLoaded({ period: p, month: m, week: w }), setError("")))
      .catch((e) => alive && (setLoaded(null), setError(e.message || "Could not load report")));
    return () => {
      alive = false;
    };
  }, [date, range.from, range.to]); // month and week follow from date

  const saveTarget = (key, value) => {
    const next = { ...targets, [key]: value };
    setTargets(next);
    localStorage.setItem("reportTargets", JSON.stringify(next));
  };

  const render = () => {
    const { period: data, month: m, week: w } = loaded;
    const t = data.totals;
    const today = summarise(w, date, date);
    const monthly = summarise(m, month.from, month.to);

    const daily = Array.from({ length: 7 }, (_, i) => {
      const d = addDays(weekFrom, i);
      const s = summarise(w, d, d);
      return { name: new Date(d).toLocaleDateString("en-GB", { day: "numeric", month: "short" }), Sales: s.sales, Profit: s.profit };
    });

    // running total of the month, week by week
    const lastDay = Number(month.to.slice(-2));
    const trend = [[1, 7], [8, 14], [15, 21], [22, lastDay]].map(([a, b], i) => {
      const s = summarise(m, month.from, month.from.slice(0, 8) + String(b).padStart(2, "0"));
      return { name: `Week ${i + 1} (${a}–${b})`, Sales: s.sales, Profit: s.profit };
    });

    const pie = [
      { name: "Profit", value: Math.max(0, monthly.profit), color: PROFIT },
      { name: "Expenses", value: monthly.costs, color: SALES },
    ];
    const todayOrders = w.orders.filter((o) => ymd(o.date) === date);
    const axis = { fontSize: 12, fill: "var(--text-muted)" };

    return (
      <>
        <div className="rpt-grid two">
          <Summary title="Day Summary" note={nice(date)} s={today} />
          <Summary title={`${PERIODS.find((p) => p[0] === period)[1]} Summary`} note={`${nice(range.from)} – ${nice(range.to)}`} s={summarise(data, range.from, range.to)} />
        </div>
        <p className="rpt-cash">
          Received <b>{money(t.received)}</b> · Unpaid on these orders <b>{money(t.outstanding)}</b> · Balance (received − paid out) <b>{money(t.balance)}</b>
        </p>

        <div className="rpt-grid two">
          <section className="rpt-section">
            <h3>
              Sales &amp; Profit – Daily <small>(Last 7 Days)</small>
            </h3>
            <ResponsiveContainer width="100%" height={260}>
              <BarChart data={daily} margin={{ top: 18 }}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} />
                <XAxis dataKey="name" tick={axis} />
                <YAxis tickFormatter={short} tick={axis} width={46} />
                <Tooltip formatter={money} />
                <Legend />
                <Bar dataKey="Sales" fill={SALES} radius={[4, 4, 0, 0]}>
                  <LabelList dataKey="Sales" position="top" formatter={(v) => (v ? short(v) : "")} fontSize={11} fill="var(--text-primary)" />
                </Bar>
                <Bar dataKey="Profit" fill={PROFIT} radius={[4, 4, 0, 0]}>
                  <LabelList dataKey="Profit" position="top" formatter={(v) => (v ? short(v) : "")} fontSize={11} fill="var(--text-primary)" />
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </section>
          <section className="rpt-section">
            <h3>
              Monthly Trend <small>({new Date(month.from).toLocaleDateString("en-GB", { month: "short", year: "numeric" })})</small>
            </h3>
            <ResponsiveContainer width="100%" height={260}>
              <AreaChart data={trend} margin={{ top: 10, right: 16 }}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} />
                <XAxis dataKey="name" tick={axis} />
                <YAxis tickFormatter={short} tick={axis} width={46} />
                <Tooltip formatter={money} />
                <Legend />
                <Area dataKey="Sales" stroke={SALES} fill={SALES} fillOpacity={0.15} strokeWidth={2} dot={{ r: 4 }} />
                <Area dataKey="Profit" stroke={PROFIT} fill={PROFIT} fillOpacity={0.15} strokeWidth={2} dot={{ r: 4 }} />
              </AreaChart>
            </ResponsiveContainer>
          </section>
        </div>

        <div className="rpt-grid three">
          <section className="rpt-section">
            <h3>
              Orders <small>({nice(date)})</small>
            </h3>
            <div className="rpt-scroll">
              <table>
                <thead>
                  <tr>
                    <th>Customer</th>
                    <th>Detail</th>
                    <th>Amount</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {todayOrders.length === 0 && (
                    <tr>
                      <td colSpan={4}>No orders on this day</td>
                    </tr>
                  )}
                  {todayOrders.map((o, i) => (
                    <tr key={i}>
                      <td>
                        <b>{o.customer}</b>
                      </td>
                      <td>{o.detail || "—"}</td>
                      <td>{money(o.amount)}</td>
                      <td>
                        <span className={`rpt-status ${o.status}`}>{STATUS[o.status] || o.status}</span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          <section className="rpt-section">
            <h3>Monthly Overview</h3>
            <div className="rpt-donut">
              <ResponsiveContainer width="100%" height={200}>
                <PieChart>
                  <Pie data={pie} dataKey="value" innerRadius={62} outerRadius={90} stroke="none">
                    {pie.map((p) => (
                      <Cell key={p.name} fill={p.color} />
                    ))}
                  </Pie>
                  <Tooltip formatter={money} />
                </PieChart>
              </ResponsiveContainer>
              <div className="rpt-donut-mid">
                <span>Total Sales</span>
                <b>{money(monthly.sales)}</b>
              </div>
            </div>
            <ul className="rpt-legend">
              <li>
                <i style={{ background: PROFIT }} /> Profit <b>{money(monthly.profit)}</b> <small>{pct(monthly.percent)}</small>
              </li>
              <li>
                <i style={{ background: SALES }} /> Expenses <b>{money(monthly.costs)}</b>
              </li>
            </ul>
          </section>

          <section className="rpt-section">
            <h3>Targets &amp; Performance</h3>
            <Target label="Monthly Sales" achieved={monthly.sales} value={targets.sales} onChange={(v) => saveTarget("sales", v)} />
            <Target label="Monthly Profit" achieved={monthly.profit} value={targets.profit} onChange={(v) => saveTarget("profit", v)} />
          </section>
        </div>

        <h2 className="rpt-detail-title">Details ({nice(range.from)} – {nice(range.to)})</h2>
        <Table title="Orders" rows={data.orders} columns={[["Date", (r) => day(r.date)], ["Bill", (r) => r.billNumber], ["Customer", (r) => r.customer], ["Amount", (r) => money(r.amount)], ["Unpaid", (r) => money(r.remaining)]]} />
        <Table title="Received from customers" rows={data.received} columns={[["Date", (r) => day(r.date)], ["Bill", (r) => r.billNumber], ["Customer", (r) => r.customer], ["Amount", (r) => money(r.amount)]]} />
        <Table title="Expenses by type" rows={Object.entries(data.byCategory)} columns={[["Type", (r) => r[0]], ["Amount", (r) => money(r[1])]]} />
        <Table title="Expenses" rows={data.expenses} columns={[["Date", (r) => day(r.date)], ["Type", (r) => r.category], ["Description", (r) => r.description], ["Amount", (r) => money(r.amount)]]} />
        <Table title="Order material and other costs" rows={data.orderCosts || []} columns={[["Date", (r) => day(r.date)], ["Bill", (r) => r.billNumber], ["Description", (r) => r.description], ["Amount", (r) => money(r.amount)]]} />
        <Table title="Worker payments" rows={data.workerPayments} columns={[["Date", (r) => day(r.date)], ["Worker", (r) => r.worker], ["Method", (r) => r.method], ["Amount", (r) => money(r.amount)]]} />
      </>
    );
  };

  return (
    <div className="rpt-layout">
      <Sidebar />
      <main className="rpt-main">
        <header className="rpt-head">
          <div>
            <h1>Business Report</h1>
            <p>Welding &amp; Fabrication</p>
          </div>
          <div className="rpt-filters">
            <input type="date" aria-label="Report date" value={date} onChange={(e) => setDate(e.target.value)} />
            <select aria-label="Period" value={period} onChange={(e) => setPeriod(e.target.value)}>
              {PERIODS.map(([key, label]) => (
                <option key={key} value={key}>
                  {label}
                </option>
              ))}
            </select>
            {period === "custom" && (
              <>
                <input type="date" aria-label="From" value={custom.from} max={custom.to} onChange={(e) => setCustom({ ...custom, from: e.target.value })} />
                <input type="date" aria-label="To" value={custom.to} min={custom.from} onChange={(e) => setCustom({ ...custom, to: e.target.value })} />
              </>
            )}
            <button className="rpt-btn" onClick={() => window.print()}>
              Print / PDF
            </button>
          </div>
        </header>

        {error && <div className="rpt-error">{error}</div>}
        {!loaded && !error && <p>Loading…</p>}
        {loaded && valid && render()}
      </main>
    </div>
  );
}

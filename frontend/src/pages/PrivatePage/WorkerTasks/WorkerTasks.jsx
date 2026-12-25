// Which order is with which worker, and how many projects each worker has done
import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import Sidebar from '../../../components/Sidebar/Sidebar';
import { getAllOrders } from '../../../api/orderApi';
import laborService from '../../../api/laborService';
import workerPaymentService from '../../../api/workerPaymentService';
import './WorkerTasks.css';

const STATUS = { pending: 'New Order', 'in-progress': 'In Progress', completed: 'Completed' };
const money = (n) => `Rs. ${Math.round(n || 0).toLocaleString('en-PK')}`;
const sum = (list) => list.reduce((t, o) => t + (o.finalTotal || 0), 0);
const day = (d) => (d ? new Date(d).toLocaleDateString('en-PK') : '—');

const WorkerTasks = () => {
  const navigate = useNavigate();
  const [orders, setOrders] = useState([]);
  const [workers, setWorkers] = useState([]);
  const [selected, setSelected] = useState(''); // worker id, '' = all
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [pay, setPay] = useState(null); // attendance and payments of the clicked worker

  useEffect(() => {
    setPay(null);
    if (!selected) return;
    let alive = true;
    workerPaymentService
      .getWorkerSummary(selected)
      .then((r) => alive && setPay(r.overall))
      .catch(() => alive && setPay({ error: true }));
    return () => {
      alive = false;
    };
  }, [selected]);

  useEffect(() => {
    Promise.all([getAllOrders(), laborService.getAllLabor()])
      .then(([o, l]) => {
        setOrders(o.data?.data || []);
        setWorkers(l.labor || []);
      })
      .catch((e) => setError(e.response?.data?.message || e.message || 'Could not load tasks'))
      .finally(() => setLoading(false));
  }, []);

  const assigned = orders.filter((o) => o.assignedLabor);
  const nameOf = (id) => workers.find((w) => w._id === id)?.name || 'Removed worker';
  const count = (list, status) => list.filter((o) => o.status === status).length;

  // one card per worker who has at least one order, busiest first
  const cards = [...new Set(assigned.map((o) => o.assignedLabor))]
    .map((id) => ({ id, name: nameOf(id), list: assigned.filter((o) => o.assignedLabor === id) }))
    .sort((a, b) => b.list.length - a.list.length);

  const mine = assigned.filter((o) => o.assignedLabor === selected);
  const done = mine.filter((o) => o.status === 'completed');
  const paid = (n) => (!pay ? '…' : pay.error ? '—' : money(n));
  const stats = [
    ['Total tasks', mine.length],
    ['Completed', done.length],
    ['In progress', count(mine, 'in-progress')],
    ['New orders', count(mine, 'pending')],
    ['Sale (completed tasks)', money(sum(done))],
    ['Work still open', money(sum(mine) - sum(done))],
    ['Days worked', !pay ? '…' : pay.error ? '—' : pay.totalEffectiveDays],
    ['Worker earned', paid(pay?.totalEarnings)],
    ['Worker paid', paid(pay?.totalPaid)],
    ['Worker balance', paid(pay?.totalRemaining)],
    ['Profit (sale − worker earned)', paid(sum(done) - (pay?.totalEarnings || 0))],
  ];

  const term = search.trim().toLowerCase();
  const rows = assigned
    .filter((o) => !selected || o.assignedLabor === selected)
    .filter((o) =>
      `${o.billNumber} ${o.customer?.name || ''} ${nameOf(o.assignedLabor)}`.toLowerCase().includes(term)
    )
    .sort((a, b) => new Date(b.assignedAt || 0) - new Date(a.assignedAt || 0));

  return (
    <div className="wt-page sideber-container-Mobile">
      <Sidebar />
      <div className="wt-content">
        <div className="wt-header">
          <div>
            <h1>Worker Tasks</h1>
            <p>{assigned.length} orders given, {orders.length - assigned.length} not given yet</p>
          </div>
          <input placeholder="Search order, customer, worker…" value={search} onChange={(e) => setSearch(e.target.value)} />
        </div>

        {error && <div className="wt-empty">{error}</div>}
        {loading && <div className="wt-empty">Loading…</div>}

        <div className="wt-cards">
          {cards.map((c) => (
            <button
              type="button"
              key={c.id}
              className={`wt-card ${selected === c.id ? 'on' : ''}`}
              onClick={() => setSelected(selected === c.id ? '' : c.id)}
            >
              <span className="wt-avatar">{c.name.charAt(0).toUpperCase()}</span>
              <strong>{c.name}</strong>
              <span className="wt-total">{c.list.length} projects</span>
              <span className="wt-mini">
                <em className="pending">{count(c.list, 'pending')} new</em>
                <em className="in-progress">{count(c.list, 'in-progress')} running</em>
                <em className="completed">{count(c.list, 'completed')} done</em>
              </span>
            </button>
          ))}
        </div>

        {selected && (
          <div className="wt-detail">
            <h2>{nameOf(selected)}</h2>
            <div className="wt-stats">
              {stats.map(([label, value]) => (
                <div key={label}>
                  <span>{label}</span>
                  <strong>{value}</strong>
                </div>
              ))}
            </div>
            <small>Profit mein material ka kharcha shamil nahi hai.</small>
          </div>
        )}

        {!loading && !error && (
          <div className="wt-table-wrap">
            <table className="wt-table">
              <thead>
                <tr>
                  <th>Order No</th>
                  <th>Customer</th>
                  <th>Work</th>
                  <th>Worker</th>
                  <th>Given on</th>
                  <th>Delivery</th>
                  <th>Amount</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {rows.length === 0 && (
                  <tr>
                    <td colSpan="8" className="wt-empty">
                      No tasks yet. Assign a worker on the Work Order of an order.
                    </td>
                  </tr>
                )}
                {rows.map((o) => (
                  <tr key={o._id} onClick={() => navigate(`/print-production-form/${o._id}`)} title="Open work order">
                    <td><b>{o.billNumber}</b></td>
                    <td>{o.customer?.name || 'N/A'}</td>
                    <td>{o.items?.map((i) => i.itemName).join(', ') || '—'}</td>
                    <td>{nameOf(o.assignedLabor)}</td>
                    <td>{day(o.assignedAt)}</td>
                    <td>{day(o.dueDate)}</td>
                    <td>{money(o.finalTotal)}</td>
                    <td><span className={`wt-status ${o.status}`}>{STATUS[o.status] || o.status}</span></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};

export default WorkerTasks;

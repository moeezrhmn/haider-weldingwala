import React, { useState, useEffect, useCallback } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { FiArrowLeft, FiPrinter, FiTrash2, FiPlus } from 'react-icons/fi';
import Sidebar from '../../../components/Sidebar/Sidebar';
import { getCreditById, addPayment, deletePayment, addEntry, deleteEntry } from '../../../api/creditApi';
import { printReceipt, esc, money, fmtDate } from '../../../utils/printReceipt';
import './CreditDetailPage.css';

const CreditDetailPage = () => {
  const { id } = useParams();
  const navigate = useNavigate();

  const [credit, setCredit] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [msg, setMsg] = useState({ type: '', text: '' });
  const [form, setForm] = useState({ amount: '', date: new Date().toISOString().slice(0, 10), notes: '' });
  const [saving, setSaving] = useState(false);
  const [tab, setTab] = useState('pay'); // which entry form is open
  const [loan, setLoan] = useState({ amount: '', date: new Date().toISOString().slice(0, 10), description: '', qty: '', rate: '' });

  const flash = (type, text) => {
    setMsg({ type, text });
    setTimeout(() => setMsg({ type: '', text: '' }), 4000);
  };

  const load = useCallback(async () => {
    try {
      setLoading(true);
      const res = await getCreditById(id);
      setCredit(res.data?.data || null);
      setError('');
    } catch (err) {
      setError(err.response?.status === 404 ? 'This credit record was not found.' : 'Could not load this credit.');
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    load();
  }, [load]);

  if (loading && !credit) return <Shell><p className="cd-empty">Loading…</p></Shell>;
  if (error || !credit)
    return (
      <Shell>
        <p className="cd-empty">{error || 'Credit not found'}</p>
        <button className="cd-btn" onClick={() => navigate('/credit')}>
          <FiArrowLeft /> Back to credits
        </button>
      </Shell>
    );

  const paid = credit.paidAmount ?? (credit.payments || []).reduce((s, p) => s + p.amount, 0);
  const remaining = credit.remainingAmount ?? credit.totalAmount - paid;

  // One history: amounts borrowed and payments, oldest first, with the balance after each
  const borrowed = credit.entries?.length
    ? credit.entries
    : [{ _id: 'first', amount: credit.totalAmount, date: credit.receivedDate, description: credit.purpose }];
  let running = 0;
  const ledger = [
    ...borrowed.map((e) => ({ ...e, loan: true, note: e.description })),
    ...(credit.payments || []).map((p) => ({ ...p, note: p.notes })),
  ]
    .sort((a, b) => String(a.date).slice(0, 10).localeCompare(String(b.date).slice(0, 10)) || (b.loan ? 1 : 0) - (a.loan ? 1 : 0))
    .map((row) => {
      running += row.loan ? row.amount : -row.amount;
      return { ...row, balance: running };
    });
  const balanceAfter = new Map(ledger.map((r) => [r._id, r.balance]));
  const payments = ledger.filter((r) => !r.loan);

  const printPayment = (p, index) => {
    printReceipt({
      title: 'PAYMENT RECEIPT',
      subtitle: 'Credit repayment',
      receiptNo: `CR-${String(credit._id).slice(-5).toUpperCase()}-${index + 1}`,
      date: p.date,
      rows: [
        ['Paid to', credit.lenderName],
        ...(credit.lenderPhone ? [['Phone', credit.lenderPhone]] : []),
        ['Purpose', credit.purpose || '—'],
        ['Total credit', money(credit.totalAmount)],
        ['Balance after this payment', money(balanceAfter.get(p._id))],
        ...(p.notes ? [['Note', p.notes]] : []),
      ],
      totalLabel: 'Amount paid',
      totalValue: money(p.amount),
    });
  };

  // Table cells, shared by the screen and the print
  const num = (n) => Number(n || 0).toLocaleString('en-US');
  const shortDate = (d) => new Date(d).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: '2-digit' }).replace(/ /g, '-');
  const sheet = ledger.map((r, i) => ({
    ...r,
    cells: [
      i && shortDate(ledger[i - 1].date) === shortDate(r.date) ? '' : shortDate(r.date),
      r.note || (r.loan ? 'Udhaar' : 'Payment'),
      r.qty ? num(r.qty) : '',
      r.rate ? num(r.rate) : '',
      r.loan ? num(r.amount) : '',
      r.loan ? '' : num(r.amount),
      num(r.balance),
    ],
  }));

  const printStatement = () => {
    const win = window.open('', '_blank', 'width=900,height=900');
    if (!win) return alert('Please allow pop-ups to print.');
    const rows = sheet.map((r) => '<tr>' + r.cells.map((c) => '<td>' + esc(c) + '</td>').join('') + '</tr>').join('');
    win.document.write(
      '<!doctype html><html><head><meta charset="utf-8"><title>' + esc(credit.lenderName) + '</title><style>' +
      '@page{margin:10mm}*{-webkit-print-color-adjust:exact;print-color-adjust:exact}body{font-family:Calibri,Arial,sans-serif;margin:0;color:#000}' +
      '.head{background:#ead1dc;padding:10px}h1{margin:0 0 10px;font-size:24px}p{margin:6px 0;font-weight:700}' +
      'table{width:100%;border-collapse:collapse;font-size:14px}th,td{border:1px solid #000;padding:4px 6px;text-align:right}' +
      'th{background:#ead1dc;text-align:center;padding:10px 6px}td:nth-child(1),td:nth-child(2){text-align:left}td:nth-child(7){font-weight:700}' +
      '</style></head><body><div class="head"><h1>Party Name: ' + esc(credit.lenderName) + '</h1><p>Address: ' + esc(credit.lenderAddress || '—') +
      '</p><p>Contact: ' + esc(credit.lenderPhone || '—') + '</p></div><table><thead><tr>' +
      ['Date', 'Details', 'Qty / kg', 'Rate', 'Debit', 'Credit', 'Balance'].map((h) => '<th>' + h + '</th>').join('') +
      '</tr></thead><tbody>' + rows + '</tbody></table><script>window.onload=function(){window.focus();window.print();};</script></body></html>'
    );
    win.document.close();
  };

  const handleAdd = async (e) => {
    e.preventDefault();
    const amount = Number(form.amount);
    if (!amount || amount <= 0) return flash('error', 'Enter a valid amount');
    if (amount > remaining) return flash('error', `Amount cannot be more than the remaining ${money(remaining)}`);
    setSaving(true);
    try {
      await addPayment(id, { amount, date: form.date, notes: form.notes });
      setForm({ ...form, amount: '', notes: '' });
      flash('success', 'Payment added');
      await load();
    } catch (err) {
      flash('error', err.response?.data?.message || 'Could not add payment');
    } finally {
      setSaving(false);
    }
  };

  const handleAddLoan = async (e) => {
    e.preventDefault();
    const amount = Number(loan.amount);
    if (!amount || amount <= 0) return flash('error', 'Enter a valid amount');
    setSaving(true);
    try {
      await addEntry(id, { ...loan, amount });
      setLoan({ ...loan, amount: '', description: '', qty: '', rate: '' }); // date stays, for the next item
      flash('success', 'Udhaar added');
      await load();
    } catch (err) {
      flash('error', err.response?.data?.message || 'Could not add');
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteLoan = async (entryId) => {
    if (!window.confirm('Delete this udhaar entry?')) return;
    try {
      await deleteEntry(id, entryId);
      await load();
    } catch (err) {
      flash('error', err.response?.data?.message || 'Could not delete');
    }
  };

  const handleDelete = async (paymentId) => {
    if (!window.confirm('Delete this payment?')) return;
    try {
      await deletePayment(id, paymentId);
      await load();
    } catch (err) {
      flash('error', err.response?.data?.message || 'Could not delete payment');
    }
  };

  const mode = remaining > 0 ? tab : 'loan'; // nothing left to pay: only new udhaar
  const isLoan = mode === 'loan';
  const entry = isLoan ? loan : form;
  const setEntry = isLoan ? setLoan : setForm;
  const noteKey = isLoan ? 'description' : 'notes';

  return (
    <Shell>
      <div className="cd-top">
        <button className="cd-btn" onClick={() => navigate('/credit')}>
          <FiArrowLeft /> Back
        </button>
        <button className="cd-btn" onClick={printStatement}>
          <FiPrinter /> Print statement
        </button>
      </div>

      {msg.text && <div className={'cd-msg ' + msg.type}>{msg.text}</div>}

      <div className="cd-section">
        <div className="cd-tabs">
          {remaining > 0 && (
            <button type="button" className={isLoan ? '' : 'on pay'} onClick={() => setTab('pay')}>Payment di</button>
          )}
          <button type="button" className={isLoan ? 'on loan' : ''} onClick={() => setTab('loan')}>Udhaar liya</button>
        </div>
        <form className="cd-add" onSubmit={isLoan ? handleAddLoan : handleAdd}>
          <input type="date" value={entry.date} onChange={(e) => setEntry({ ...entry, date: e.target.value })} />
          <input placeholder={isLoan ? 'Details (Colour, Cutting, Rent…)' : 'Details (Online, Cash…)'} value={entry[noteKey]} onChange={(e) => setEntry({ ...entry, [noteKey]: e.target.value })} />
          {isLoan && ['qty', 'rate'].map((key) => (
            <input key={key} type="number" min="0" step="any" placeholder={key === 'qty' ? 'Qty / kg' : 'Rate'} value={loan[key]}
              onChange={(e) => {
                const next = { ...loan, [key]: e.target.value };
                if (next.qty && next.rate) next.amount = String(Math.round(next.qty * next.rate));
                setLoan(next);
              }} />
          ))}
          <input type="number" min="1" step="any" placeholder="Raqam (Rs)" value={entry.amount} onChange={(e) => setEntry({ ...entry, amount: e.target.value })} />
          <button className="cd-btn primary" disabled={saving}>
            <FiPlus /> {saving ? 'Saving…' : 'Save'}
          </button>
        </form>
      </div>

      <div className="cd-sheet">
        <div className="cd-party">
          <h1>Party Name: {credit.lenderName}</h1>
          <p>Address: {credit.lenderAddress || '—'}</p>
          <p>Contact: {credit.lenderPhone || '—'}</p>
          <p className="cd-due">Baqi: Rs {num(remaining)} · Due {fmtDate(credit.dueDate)}</p>
        </div>
        <div className="cd-scroll">
          <table>
            <thead>
              <tr><th>Date</th><th>Details</th><th>Qty / kg</th><th>Rate</th><th>Debit</th><th>Credit</th><th>Balance</th><th /></tr>
            </thead>
            <tbody>
              {sheet.map((r) => (
                <tr key={r._id}>
                  {r.cells.map((c, i) => <td key={i}>{c}</td>)}
                  <td className="cd-acts">
                    {!r.loan && (
                      <button className="cd-icon" onClick={() => printPayment(r, payments.indexOf(r))} title="Print receipt">
                        <FiPrinter />
                      </button>
                    )}
                    {r._id !== 'first' && (
                      <button className="cd-icon danger" onClick={() => (r.loan ? handleDeleteLoan(r._id) : handleDelete(r._id))} title="Delete">
                        <FiTrash2 />
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </Shell>
  );
};

const Shell = ({ children }) => (
  <div className="cd-page sideber-container-Mobile">
    <Sidebar />
    <div className="cd-content">{children}</div>
  </div>
);

export default CreditDetailPage;

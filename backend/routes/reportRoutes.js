import express from "express";
import { protect, adminOnly } from "../middleware/auth.js";
import Order from "../models/Order.js";
import Expense from "../models/expenseModel.js";
import AdminExpense from "../models/AdminExpense.js";
import AdminPayment from "../models/AdminPayment.js";
import WorkerPayment from "../models/workerPayment.js";
import "../models/Customer.js";
import "../models/Labor.js";

const router = express.Router();
router.use(protect, adminOnly);

const sum = (rows) => rows.reduce((t, r) => t + (r.amount || 0), 0);

// GET /api/reports?from=YYYY-MM-DD&to=YYYY-MM-DD (both days included)
router.get("/", async (req, res) => {
  try {
    const { from: f, to: t } = req.query;
    const iso = /^\d{4}-\d{2}-\d{2}$/;
    if (!iso.test(f || "") || !iso.test(t || "")) {
      return res.status(400).json({ success: false, message: "Choose From and To dates" });
    }
    const from = new Date(`${f}T00:00:00`);
    const to = new Date(`${t}T23:59:59.999`);
    if (Number.isNaN(from.getTime()) || Number.isNaN(to.getTime()) || from > to) {
      return res.status(400).json({ success: false, message: "From date must be before To date" });
    }
    const range = { $gte: from, $lte: to };
    const inRange = (d) => d && d >= from && d <= to;

    const [orderDocs, paidOrders, expenses, adminPayments, workerPayments, orderCosts] = await Promise.all([
      Order.find({ date: range }).populate("customer", "name").sort({ date: 1 }).lean(),
      Order.find({ $or: [{ date: range }, { "payments.date": range }, { "advanceLog.date": range }] }).populate("customer", "name").lean(),
      AdminExpense.find({ date: range, status: { $ne: "cancelled" } }).sort({ date: 1 }).lean(),
      AdminPayment.find({ date: range, status: { $ne: "cancelled" } }).sort({ date: 1 }).lean(),
      WorkerPayment.find({ date: range }).populate("laborId", "name").sort({ date: 1 }).lean(),
      // material and other costs entered on orders
      Expense.find({ date: range }).populate("order", "billNumber").sort({ date: 1 }).lean(),
    ]);

    // Money received = payments[] + advancePayment (two separate amounts in this app). Advance top-ups with a
    // date in advanceLog are counted on that date; the rest of the advance on the order date.
    const received = [];
    for (const o of paidOrders) {
      const row = (date, amount) => ({ date, amount, billNumber: o.billNumber, customer: o.customer?.name || "-" });
      for (const p of o.payments || []) if (inRange(p.date)) received.push(row(p.date, p.amount));
      for (const p of o.advanceLog || []) if (inRange(p.date)) received.push(row(p.date, p.amount));
      const unlisted = (o.advancePayment || 0) - sum(o.advanceLog || []);
      if (unlisted > 0 && inRange(o.date)) received.push(row(o.date, unlisted));
    }
    received.sort((a, b) => a.date - b.date);

    const byCategory = {};
    for (const e of expenses) byCategory[e.category] = (byCategory[e.category] || 0) + e.amount;

    const totals = {
      orderCount: orderDocs.length,
      sales: orderDocs.reduce((s, o) => s + (o.finalTotal || 0), 0),
      outstanding: orderDocs.reduce((s, o) => s + Math.max(0, o.remainingBalance || 0), 0),
      received: sum(received),
      expenses: sum(expenses),
      workerPayments: sum(workerPayments),
      adminPayments: sum(adminPayments),
      orderCosts: sum(orderCosts),
    };
    totals.balance = totals.received - totals.expenses - totals.workerPayments - totals.adminPayments - totals.orderCosts;

    res.json({
      success: true,
      totals,
      byCategory,
      orders: orderDocs.map((o) => ({
        date: o.date,
        billNumber: o.billNumber,
        customer: o.customer?.name || "-",
        amount: o.finalTotal,
        detail: (o.items || []).map((i) => i.itemName).join(", "),
        status: o.status,
        remaining: o.remainingBalance,
      })),
      received,
      orderCosts: orderCosts.map((e) => ({ date: e.date, billNumber: e.order?.billNumber || "-", description: e.description, amount: e.amount })),
      expenses: expenses.map((e) => ({ date: e.date, category: e.category, description: e.description, amount: e.amount })),
      workerPayments: workerPayments.map((w) => ({ date: w.date, worker: w.laborId?.name || "-", method: w.method, amount: w.amount })),
      adminPayments: adminPayments.map((p) => ({ date: p.date, type: p.paymentType, description: p.description, amount: p.amount })),
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

export default router;

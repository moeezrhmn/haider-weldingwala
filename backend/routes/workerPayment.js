import express from 'express';
import { protect } from '../middleware/auth.js';
import Labor from '../models/Labor.js';
import Attendance from '../models/Attendance.js';
import WorkerPayment from '../models/workerPayment.js';

const router = express.Router();

// All routes require authentication
router.use(protect);

// ==================== Utility Functions ====================

// Pay per working day. "Per Day" workers use their rate; "Monthly" workers get
// monthly salary / 26 (the same value stored as dailyWage when the worker is added).
const dailyRateOf = (labor) => {
  if (Number(labor.perDayRate) > 0) return Number(labor.perDayRate);
  if (Number(labor.dailyWage) > 0) return Number(labor.dailyWage);
  if (Number(labor.monthlySalary) > 0) return Number(labor.monthlySalary) / 26;
  return 0;
};

// How much of a day each attendance status is worth
const dayValue = (status) => {
  if (status === 'Present' || status === 'Overtime') return 1;
  if (status === 'Half Day') return 0.5;
  return 0; // Absent, Leave
};

// Earnings for one month of attendance records.
//  - Friday is the weekly day off. Monthly salary already covers it.
//  - A Friday that is worked is paid as an EXTRA day on top of the salary.
//  - Other days are capped at the monthly salary (so a 27-working-day month can't pay more than the salary).
//  - "Per Day" workers are simply paid for every day they worked.
// Keep this in sync with the same calculation in WorkerDetailsPage.jsx.
const computeEarnings = (labor, records) => {
  const rate = dailyRateOf(labor);
  let presentDays = 0, overtimeDays = 0, halfDays = 0;
  let regularDays = 0, fridayDays = 0;

  for (const r of records) {
    const v = dayValue(r.status);
    if (!v) continue;
    if (r.status === 'Present') presentDays += 1;
    else if (r.status === 'Overtime') overtimeDays += 1;
    else if (r.status === 'Half Day') halfDays += 1;

    if (new Date(r.date).getDay() === 5) fridayDays += v; // 5 = Friday
    else regularDays += v;
  }

  let regularPay = regularDays * rate;
  if (labor.paymentType === 'Monthly' && Number(labor.monthlySalary) > 0) {
    regularPay = Math.min(regularPay, Number(labor.monthlySalary));
  }
  const fridayPay = fridayDays * rate;

  return {
    presentDays,
    overtimeDays,
    halfDays,
    fridayDays,
    totalEffectiveDays: regularDays + fridayDays,
    fridayPay: Math.round(fridayPay),
    totalEarnings: Math.round(regularPay + fridayPay),
    rate
  };
};

// Calculate remaining balance for a worker in a specific month
const calculateRemainingBalance = async (laborId, month, year) => {
  const labor = await Labor.findById(laborId);
  if (!labor) {
    throw new Error('Worker not found');
  }

  const records = await Attendance.find({
    laborId,
    month: parseInt(month),
    year: parseInt(year)
  });
  const e = computeEarnings(labor, records);

  const payments = await WorkerPayment.find({
    laborId,
    month: parseInt(month),
    year: parseInt(year)
  });
  const totalPaid = payments.reduce((sum, p) => sum + p.amount, 0);

  return {
    presentDays: e.presentDays + e.overtimeDays,
    overtimeDays: e.overtimeDays,
    halfDays: e.halfDays,
    fridayDays: e.fridayDays,
    fridayPay: e.fridayPay,
    totalEffectiveDays: e.totalEffectiveDays,
    totalEarnings: e.totalEarnings,
    totalPaid,
    remainingAmount: e.totalEarnings - totalPaid,
    laborName: labor.name,
    perDayRate: dailyRateOf(labor)
  };
};

// Complete summary for a worker (all months)
const getWorkerSummary = async (laborId) => {
  const labor = await Labor.findById(laborId);
  if (!labor) {
    throw new Error('Worker not found');
  }

  const payments = await WorkerPayment.find({ laborId }).sort({ date: -1 });
  const records = await Attendance.find({ laborId });

  // Group attendance by month; each month is calculated on its own
  const byMonth = new Map();
  for (const r of records) {
    const key = `${r.month}-${r.year}`;
    if (!byMonth.has(key)) byMonth.set(key, { month: r.month, year: r.year, records: [] });
    byMonth.get(key).records.push(r);
  }

  const monthlyStats = {};
  for (const [key, g] of byMonth) {
    const e = computeEarnings(labor, g.records);
    monthlyStats[key] = {
      month: g.month,
      year: g.year,
      monthName: new Date(g.year, g.month - 1).toLocaleString('default', { month: 'long' }),
      presentDays: e.presentDays + e.overtimeDays,
      halfDays: e.halfDays,
      fridayDays: e.fridayDays,
      effectiveDays: e.totalEffectiveDays,
      earnings: e.totalEarnings,
      paid: 0
    };
  }

  payments.forEach((payment) => {
    const key = `${payment.month}-${payment.year}`;
    if (monthlyStats[key]) monthlyStats[key].paid += payment.amount;
  });

  Object.values(monthlyStats).forEach((m) => {
    m.remaining = m.earnings - m.paid;
    m.paymentPercentage = m.earnings > 0 ? (m.paid / m.earnings * 100).toFixed(2) : 0;
  });

  const months = Object.values(monthlyStats);
  const totalEarnings = months.reduce((s, m) => s + m.earnings, 0);
  const totalEffectiveDays = months.reduce((s, m) => s + m.effectiveDays, 0);
  const totalPaid = payments.reduce((sum, p) => sum + p.amount, 0);

  return {
    labor: {
      id: labor._id,
      name: labor.name,
      perDayRate: dailyRateOf(labor)
    },
    overall: {
      totalPresentDays: months.reduce((s, m) => s + m.presentDays, 0),
      totalHalfDays: months.reduce((s, m) => s + m.halfDays, 0),
      totalEffectiveDays: totalEffectiveDays.toFixed(1),
      totalEarnings,
      totalPaid,
      totalRemaining: totalEarnings - totalPaid,
      paymentPercentage: totalEarnings > 0 ? ((totalPaid / totalEarnings) * 100).toFixed(2) : 0
    },
    monthlyStats: months.sort((a, b) => (a.year !== b.year ? b.year - a.year : b.month - a.month))
  };
};

// ==================== Payment Routes ====================

// Salary sheet: every active worker's salary for one month, calculated from attendance.
// GET /api/worker-payment/salary-sheet?month=11&year=2026
// (must stay above the '/:paymentId' route or "salary-sheet" would be read as an id)
router.get('/salary-sheet', async (req, res) => {
  try {
    const now = new Date();
    const month = parseInt(req.query.month) || now.getMonth() + 1;
    const year = parseInt(req.query.year) || now.getFullYear();

    if (month < 1 || month > 12 || year < 2000 || year > 2100) {
      return res.status(400).json({ success: false, message: 'Invalid month or year' });
    }

    const [workers, attendance, payments] = await Promise.all([
      Labor.find({ employmentStatus: 'Active' }).sort({ name: 1 }),
      Attendance.find({ month, year }),
      WorkerPayment.find({ month, year })
    ]);

    const attByLabor = new Map();
    for (const a of attendance) {
      const k = String(a.laborId);
      if (!attByLabor.has(k)) attByLabor.set(k, []);
      attByLabor.get(k).push(a);
    }
    const paidByLabor = new Map();
    for (const p of payments) {
      const k = String(p.laborId);
      paidByLabor.set(k, (paidByLabor.get(k) || 0) + p.amount);
    }

    const rows = workers.map((w) => {
      const records = attByLabor.get(String(w._id)) || [];
      const e = computeEarnings(w, records);
      const paid = paidByLabor.get(String(w._id)) || 0;
      return {
        laborId: w._id,
        name: w.name,
        fatherName: w.fatherName,
        designation: w.designation,
        paymentType: w.paymentType,
        monthlySalary: w.monthlySalary || 0,
        dailyRate: Math.round(e.rate),
        presentDays: e.presentDays,
        overtimeDays: e.overtimeDays,
        halfDays: e.halfDays,
        absentDays: records.filter((r) => r.status === 'Absent').length,
        leaveDays: records.filter((r) => r.status === 'Leave').length,
        fridayDays: e.fridayDays,
        fridayPay: e.fridayPay,
        effectiveDays: e.totalEffectiveDays,
        earned: e.totalEarnings,
        paid,
        remaining: e.totalEarnings - paid
      };
    });

    const totals = rows.reduce(
      (t, r) => ({
        earned: t.earned + r.earned,
        paid: t.paid + r.paid,
        remaining: t.remaining + r.remaining,
        fridayPay: t.fridayPay + r.fridayPay
      }),
      { earned: 0, paid: 0, remaining: 0, fridayPay: 0 }
    );

    res.json({
      success: true,
      month,
      year,
      monthName: new Date(year, month - 1).toLocaleString('default', { month: 'long' }),
      count: rows.length,
      rows,
      totals
    });
  } catch (error) {
    console.error('Error building salary sheet:', error);
    res.status(500).json({ success: false, message: 'Failed to build salary sheet', error: error.message });
  }
});

// Route 1: Add Payment
router.post('/add', async (req, res) => {
  try {
    const { laborId, amount, method, note, month, year } = req.body;
    
    console.log('📥 Payment request received:', req.body);
    
    // Basic validation
    if (!laborId || !amount || !method || !month || !year) {
      return res.status(400).json({
        success: false,
        message: 'All fields are required'
      });
    }
    
    // Check if worker exists
    const labor = await Labor.findById(laborId);
    if (!labor) {
      return res.status(404).json({
        success: false,
        message: 'Worker not found'
      });
    }
    
    // Calculate remaining balance before adding payment (includes Half Day)
    const balanceInfo = await calculateRemainingBalance(laborId, month, year);
    
    console.log('💰 Balance info:', {
      totalEarnings: balanceInfo.totalEarnings,
      totalPaid: balanceInfo.totalPaid,
      remainingAmount: balanceInfo.remainingAmount,
      presentDays: balanceInfo.presentDays,
      halfDays: balanceInfo.halfDays,
      totalEffectiveDays: balanceInfo.totalEffectiveDays
    });
    
    // Check if payment amount exceeds remaining balance
    if (parseFloat(amount) > balanceInfo.remainingAmount) {
      return res.status(400).json({
        success: false,
        message: 'Payment amount exceeds remaining balance',
        data: {
          totalEarnings: balanceInfo.totalEarnings,
          totalPaid: balanceInfo.totalPaid,
          remainingAmount: balanceInfo.remainingAmount,
          requestedAmount: amount,
          presentDays: balanceInfo.presentDays,
          halfDays: balanceInfo.halfDays,
          totalEffectiveDays: balanceInfo.totalEffectiveDays
        }
      });
    }
    
    // Create payment
    const newPayment = new WorkerPayment({
      laborId,
      amount: parseFloat(amount),
      method,
      note: note || '',
      month: parseInt(month),
      year: parseInt(year),
      date: new Date()
    });
    
    // Save to database
    const savedPayment = await newPayment.save();
    
    // Get updated balance after payment
    const updatedBalance = await calculateRemainingBalance(laborId, month, year);
    
    console.log('✅ Payment saved successfully:', savedPayment._id);
    
    res.status(201).json({
      success: true,
      message: 'Payment added successfully',
      payment: savedPayment,
      balance: updatedBalance
    });
    
  } catch (error) {
    console.error('❌ Error adding payment:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to add payment',
      error: error.message
    });
  }
});

// Route 2: Get payments by labor ID with monthly summary
router.get('/labor/:laborId', async (req, res) => {
  try {
    const { laborId } = req.params;
    const { month, year } = req.query;
    
    if (!laborId) {
      return res.status(400).json({
        success: false,
        message: 'Labor ID is required'
      });
    }
    
    // Build query
    const query = { laborId };
    
    if (month && year) {
      query.month = parseInt(month);
      query.year = parseInt(year);
    }
    
    // Get payments
    const payments = await WorkerPayment.find(query)
      .sort({ date: -1 })
      .populate('laborId', 'name perDayRate');
    
    // Calculate summary if month and year provided (includes Half Day)
    let summary = {};
    if (month && year) {
      summary = await calculateRemainingBalance(laborId, month, year);
    }
    
    res.json({
      success: true,
      payments,
      summary
    });
    
  } catch (error) {
    console.error('Error fetching payments:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to fetch payments',
      error: error.message
    });
  }
});

// Route 3: Get complete worker summary (all months)
router.get('/summary/:laborId', async (req, res) => {
  try {
    const { laborId } = req.params;
    
    if (!laborId) {
      return res.status(400).json({
        success: false,
        message: 'Labor ID is required'
      });
    }
    
    const summary = await getWorkerSummary(laborId);
    
    res.json({
      success: true,
      ...summary
    });
    
  } catch (error) {
    console.error('Error fetching summary:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to fetch summary',
      error: error.message
    });
  }
});

// Route 4: Get monthly details
router.get('/monthly/:laborId', async (req, res) => {
  try {
    const { laborId } = req.params;
    const { month, year } = req.query;
    
    if (!laborId || !month || !year) {
      return res.status(400).json({
        success: false,
        message: 'Labor ID, month and year are required'
      });
    }
    
    const monthNum = parseInt(month);
    const yearNum = parseInt(year);
    
    // Get balance info (includes Half Day)
    const balanceInfo = await calculateRemainingBalance(laborId, monthNum, yearNum);
    
    // Get payments for the month
    const payments = await WorkerPayment.find({
      laborId,
      month: monthNum,
      year: yearNum
    }).sort({ date: 1 });
    
    res.json({
      success: true,
      month: monthNum,
      year: yearNum,
      monthName: new Date(yearNum, monthNum - 1).toLocaleString('default', { month: 'long' }),
      attendance: {
        presentDays: balanceInfo.presentDays,
        halfDays: balanceInfo.halfDays,
        totalEffectiveDays: balanceInfo.totalEffectiveDays,
        totalEarnings: balanceInfo.totalEarnings
      },
      payments,
      summary: {
        totalPaid: balanceInfo.totalPaid,
        remainingAmount: balanceInfo.remainingAmount,
        paymentPercentage: balanceInfo.totalEarnings > 0 
          ? ((balanceInfo.totalPaid / balanceInfo.totalEarnings) * 100).toFixed(2)
          : 0
      }
    });
    
  } catch (error) {
    console.error('Error fetching monthly details:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to fetch monthly details',
      error: error.message
    });
  }
});

// Route 5: Get payment by ID
router.get('/:paymentId', async (req, res) => {
  try {
    const { paymentId } = req.params;
    
    const payment = await WorkerPayment.findById(paymentId)
      .populate('laborId', 'name perDayRate');
    
    if (!payment) {
      return res.status(404).json({
        success: false,
        message: 'Payment not found'
      });
    }
    
    res.json({
      success: true,
      payment
    });
    
  } catch (error) {
    console.error('Error fetching payment:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to fetch payment',
      error: error.message
    });
  }
});

// Route 6: Delete payment
router.delete('/:paymentId', async (req, res) => {
  try {
    const { paymentId } = req.params;
    
    const payment = await WorkerPayment.findByIdAndDelete(paymentId);
    
    if (!payment) {
      return res.status(404).json({
        success: false,
        message: 'Payment not found'
      });
    }
    
    res.json({
      success: true,
      message: 'Payment deleted successfully'
    });
    
  } catch (error) {
    console.error('Error deleting payment:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to delete payment',
      error: error.message
    });
  }
});

export default router;
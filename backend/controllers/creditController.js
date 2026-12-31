// controllers/creditController.js
import Credit from "../models/Credit.js";

// GET all credits
export const getAllCredits = async (req, res) => {
  try {
    const credits = await Credit.find()
      .sort({ receivedDate: -1 })
      .populate("orderId", "billNumber customer");
    res.json({ success: true, data: credits });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

// GET single
export const getCreditById = async (req, res) => {
  try {
    const credit = await Credit.findById(req.params.id).populate(
      "orderId",
      "billNumber customer"
    );
    if (!credit)
      return res
        .status(404)
        .json({ success: false, message: "Credit not found" });
    res.json({ success: true, data: credit });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

// Add one borrowed amount to a lender's account
const pushEntry = (credit, { amount, date, description, qty, rate }) => {
  if (!credit.entries.length) {
    credit.entries.push({ amount: credit.totalAmount, date: credit.receivedDate, description: credit.purpose });
  }
  credit.entries.push({ amount: Number(amount), date: date || new Date(), description: description || "", qty: Number(qty) || undefined, rate: Number(rate) || undefined });
  credit.totalAmount = credit.entries.reduce((sum, e) => sum + e.amount, 0);
};

// CREATE: a lender has one account, so a known name gets the amount added to it
export const createCredit = async (req, res) => {
  try {
    const { lenderName = "", lenderPhone = "", totalAmount, receivedDate, dueDate, purpose } = req.body;
    const name = lenderName.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&"); // safe inside a RegExp
    const sameName = name ? await Credit.find({ lenderName: new RegExp("^" + name + "$", "i") }) : [];
    let credit = sameName.find((c) => !lenderPhone || !c.lenderPhone || c.lenderPhone === lenderPhone);

    if (credit) {
      pushEntry(credit, { amount: totalAmount, date: receivedDate, description: purpose });
      if (dueDate) credit.dueDate = dueDate;
      if (lenderPhone) credit.lenderPhone = lenderPhone;
    } else {
      credit = new Credit(req.body);
    }
    await credit.save();
    res.status(201).json({ success: true, data: credit });
  } catch (err) {
    res.status(400).json({ success: false, message: err.message });
  }
};

// ADD amount borrowed to an account
export const addEntry = async (req, res) => {
  try {
    const credit = await Credit.findById(req.params.id);
    if (!credit) return res.status(404).json({ success: false, message: "Credit not found" });
    if (!(Number(req.body.amount) > 0)) return res.status(400).json({ success: false, message: "Enter a valid amount" });
    pushEntry(credit, req.body);
    await credit.save();
    res.json({ success: true, data: credit });
  } catch (err) {
    res.status(400).json({ success: false, message: err.message });
  }
};

// DELETE a borrowed amount (entered by mistake)
export const deleteEntry = async (req, res) => {
  try {
    const credit = await Credit.findById(req.params.id);
    const entry = credit?.entries.id(req.params.entryId);
    if (!entry) return res.status(404).json({ success: false, message: "Entry not found" });
    const total = credit.totalAmount - entry.amount;
    const paid = credit.payments.reduce((sum, p) => sum + p.amount, 0);
    if (credit.entries.length === 1 || total < paid) {
      return res.status(400).json({ success: false, message: "Cannot delete: payments would be more than the amount borrowed. Delete the payment first, or the whole account." });
    }
    entry.deleteOne();
    credit.totalAmount = total;
    await credit.save();
    res.json({ success: true, data: credit });
  } catch (err) {
    res.status(400).json({ success: false, message: err.message });
  }
};

// UPDATE
export const updateCredit = async (req, res) => {
  try {
    const credit = await Credit.findById(req.params.id);
    if (!credit)
      return res
        .status(404)
        .json({ success: false, message: "Credit not found" });

    // Update fields
    const updatable = [
      "lenderName",
      "lenderPhone",
      "lenderAddress",
      "totalAmount",
      "receivedDate",
      "dueDate",
      "purpose",
      "notes",
      "orderId",
    ];
    updatable.forEach((field) => {
      if (req.body[field] !== undefined) credit[field] = req.body[field];
    });

    await credit.save();
    res.json({ success: true, data: credit });
  } catch (err) {
    res.status(400).json({ success: false, message: err.message });
  }
};

// DELETE
export const deleteCredit = async (req, res) => {
  try {
    const credit = await Credit.findByIdAndDelete(req.params.id);
    if (!credit)
      return res
        .status(404)
        .json({ success: false, message: "Credit not found" });
    res.json({ success: true, message: "Credit deleted" });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

// ADD payment
export const addPayment = async (req, res) => {
  try {
    const credit = await Credit.findById(req.params.id);
    if (!credit)
      return res
        .status(404)
        .json({ success: false, message: "Credit not found" });

    if (!(Number(req.body.amount) > 0) || Number(req.body.amount) > credit.remainingAmount) {
      return res.status(400).json({ success: false, message: `Payment cannot be more than the remaining ${credit.remainingAmount}` });
    }

    credit.payments.push({
      amount: req.body.amount,
      date: req.body.date || new Date(),
      notes: req.body.notes || "",
    });

    await credit.save();
    res.json({ success: true, data: credit });
  } catch (err) {
    res.status(400).json({ success: false, message: err.message });
  }
};

// DELETE payment
export const deletePayment = async (req, res) => {
  try {
    const credit = await Credit.findById(req.params.id);
    if (!credit)
      return res
        .status(404)
        .json({ success: false, message: "Credit not found" });

    credit.payments = credit.payments.filter(
      (p) => p._id.toString() !== req.params.paymentId
    );

    await credit.save();
    res.json({ success: true, data: credit });
  } catch (err) {
    res.status(400).json({ success: false, message: err.message });
  }
};
// The one place that decides an order's status. Stored values: 'pending' is shown as "New Order".
//   New Order   - money still owed, no material yet
//   In Progress - material bought or received, money still owed
//   Completed   - nothing left to pay
import Order from "../models/Order.js";
import Expense from "../models/expenseModel.js";

export const statusFor = ({ paid, hasMaterial }) => {
  if (paid) return "completed";
  return hasMaterial ? "in-progress" : "pending";
};

// Recalculate after any payment or material change
export const syncOrderStatus = async (orderId) => {
  const order = await Order.findById(orderId);
  if (!order) return null;
  const { paymentStatus, remainingBalance } = order.updatePaymentStatus();
  const hasMaterial = Boolean(order.materialReceivedAt) || Boolean(await Expense.exists({ order: order._id, category: "material" }));
  const status = statusFor({ paid: paymentStatus === "paid", hasMaterial });
  await Order.updateOne({ _id: order._id }, { status, paymentStatus, remainingBalance });
  return status;
};

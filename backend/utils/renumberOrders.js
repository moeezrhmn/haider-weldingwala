import mongoose from "mongoose";

// One time: old "ORD-..." order numbers become 1, 2, 3 ... oldest first.
// The old number is kept in oldBillNumber. Does nothing once no "ORD-" number is left.
export const renumberOrders = async () => {
  const orders = mongoose.connection.db.collection("orders");
  const pending = { billNumber: /^(ORD-|tmp-)/ };
  if (!(await orders.findOne(pending))) return;

  const all = await orders.find({}, { projection: { billNumber: 1, oldBillNumber: 1 } }).sort({ createdAt: 1, _id: 1 }).toArray();

  // two steps, because order numbers must stay unique while they move
  for (const o of all) {
    await orders.updateOne(
      { _id: o._id },
      { $set: { billNumber: `tmp-${o._id}`, oldBillNumber: o.oldBillNumber || o.billNumber } }
    );
  }
  for (const [i, o] of all.entries()) {
    await orders.updateOne({ _id: o._id }, { $set: { billNumber: String(i + 1) } });
  }
  console.log(`🔢 Renumbered ${all.length} orders`);
};

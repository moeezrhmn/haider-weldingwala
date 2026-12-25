// Sums for the Reports page. Profit = sales (by order date) - everything spent in the same days.
export const ymd = (d) => {
  const x = new Date(d);
  return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, "0")}-${String(x.getDate()).padStart(2, "0")}`;
};

export const addDays = (day, n) => {
  const d = new Date(`${day}T00:00:00`);
  d.setDate(d.getDate() + n);
  return ymd(d);
};

// The whole day / week (Monday first) / month / year that contains `day`
export const periodRange = (key, day) => {
  const d = new Date(`${day}T00:00:00`);
  const y = d.getFullYear();
  if (key === "weekly") {
    const from = addDays(day, -((d.getDay() + 6) % 7));
    return { from, to: addDays(from, 6) };
  }
  if (key === "monthly") return { from: ymd(new Date(y, d.getMonth(), 1)), to: ymd(new Date(y, d.getMonth() + 1, 0)) };
  if (key === "yearly") return { from: `${y}-01-01`, to: `${y}-12-31` };
  return { from: day, to: day };
};

// Sales, costs and profit of the rows dated between from and to (both included)
export const summarise = (data, from, to) => {
  const total = (rows = []) =>
    rows.reduce((t, r) => {
      const d = ymd(r.date);
      return d >= from && d <= to ? t + (r.amount || 0) : t;
    }, 0);
  const sales = total(data?.orders);
  const costs = total(data?.expenses) + total(data?.workerPayments) + total(data?.orderCosts) + total(data?.adminPayments);
  const profit = sales - costs;
  return { sales, costs, profit, percent: sales > 0 ? (profit / sales) * 100 : null };
};

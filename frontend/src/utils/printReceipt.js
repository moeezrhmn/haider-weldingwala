// Opens a print-ready receipt in a new window.
// All values go through esc() so names/notes can never inject HTML.

export const esc = (v) =>
  String(v ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

export const money = (n) => `Rs. ${Number(n || 0).toLocaleString('en-PK', { maximumFractionDigits: 2 })}`;

export const fmtDate = (d) =>
  d ? new Date(d).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }) : '—';

const STYLES = `
  * { box-sizing: border-box; }
  body { font-family: Arial, Helvetica, sans-serif; color: #111; margin: 0; padding: 24px; }
  .receipt { max-width: 560px; margin: 0 auto; border: 1px solid #222; padding: 22px 24px; }
  h1 { font-size: 20px; margin: 0; text-align: center; letter-spacing: .5px; }
  .sub { text-align: center; color: #555; font-size: 12px; margin: 4px 0 16px; }
  .meta { display: flex; justify-content: space-between; font-size: 12px; color: #444; margin-bottom: 14px;
          border-bottom: 1px dashed #999; padding-bottom: 10px; }
  table { width: 100%; border-collapse: collapse; font-size: 13px; }
  td, th { padding: 7px 4px; text-align: left; border-bottom: 1px solid #e3e3e3; }
  td.r, th.r { text-align: right; }
  .total td { font-weight: 700; font-size: 15px; border-top: 2px solid #111; border-bottom: 0; }
  .sign { display: flex; justify-content: space-between; margin-top: 46px; font-size: 12px; }
  .sign div { width: 44%; border-top: 1px solid #111; padding-top: 4px; text-align: center; }
  .foot { text-align: center; font-size: 11px; color: #666; margin-top: 18px; }
  @media print { body { padding: 0; } .receipt { border: 0; } }
`;

// rows: [[label, value], ...]; extra: optional extra HTML (already escaped by caller via esc)
export function printReceipt({ title, subtitle = '', receiptNo = '', date = new Date(), rows = [], totalLabel, totalValue, table, sign = true }) {
  const win = window.open('', '_blank', 'width=720,height=900');
  if (!win) {
    alert('Please allow pop-ups to print the receipt.');
    return;
  }

  const rowsHtml = rows
    .map(([k, v]) => `<tr><td>${esc(k)}</td><td class="r">${esc(v)}</td></tr>`)
    .join('');

  const tableHtml = table
    ? `<table style="margin-top:14px"><thead><tr>${table.head
        .map((h, i) => `<th class="${i === table.head.length - 1 ? 'r' : ''}">${esc(h)}</th>`)
        .join('')}</tr></thead><tbody>${table.rows
        .map(
          (r) =>
            `<tr>${r.map((c, i) => `<td class="${i === r.length - 1 ? 'r' : ''}">${esc(c)}</td>`).join('')}</tr>`
        )
        .join('')}</tbody></table>`
    : '';

  win.document.write(`<!doctype html><html><head><meta charset="utf-8"><title>${esc(title)}</title>
    <style>${STYLES}</style></head><body>
    <div class="receipt">
      <h1>${esc(title)}</h1>
      <div class="sub">${esc(subtitle)}</div>
      <div class="meta"><span>${receiptNo ? `Receipt No: <b>${esc(receiptNo)}</b>` : ''}</span><span>Date: <b>${esc(fmtDate(date))}</b></span></div>
      <table><tbody>${rowsHtml}${
        totalLabel ? `<tr class="total"><td>${esc(totalLabel)}</td><td class="r">${esc(totalValue)}</td></tr>` : ''
      }</tbody></table>
      ${tableHtml}
      ${sign ? '<div class="sign"><div>Received by</div><div>Authorized signature</div></div><div class="foot">This is a computer generated receipt.</div>' : ''}
    </div>
    <script>window.onload = function () { window.focus(); window.print(); };</script>
    </body></html>`);
  win.document.close();
}

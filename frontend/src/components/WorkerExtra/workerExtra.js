// Worker form details from the joining slip: personal, work, emergency contact, 2 guarantors, photo.

const person = () => ({ name: '', cnic: '', mobile: '', relation: '' });

export const emptyExtra = () => ({
  photo: '',
  dob: '',
  maritalStatus: '',
  skill: '',
  experience: '',
  previousWorkshop: '',
  workType: '',
  workingHours: '',
  emergency: { name: '', mobile: '', relation: '' },
  guarantor1: person(),
  guarantor2: person()
});

// keeps only the slip fields of a worker (or of the form state)
export const extraFrom = (source = {}) => {
  const out = emptyExtra();
  Object.keys(out).forEach((key) => {
    if (typeof out[key] === 'object') out[key] = { ...out[key], ...(source[key] || {}) };
    else out[key] = source[key] || '';
  });
  return out;
};

export const PERSON_GROUPS = [
  ['emergency', 'Emergency Contact / ہنگامی رابطہ', ['name', 'mobile', 'relation']],
  ['guarantor1', 'Guarantor 1 (والد، بھائی، قریبی رشتہ دار)', ['name', 'cnic', 'mobile', 'relation']],
  ['guarantor2', 'Guarantor 2 (محلے دار یا دوست)', ['name', 'cnic', 'mobile', 'relation']]
];

export const PERSON_LABELS = {
  name: 'Name / نام',
  cnic: 'CNIC / شناختی کارڈ نمبر',
  mobile: 'Mobile / موبائل نمبر',
  relation: 'Relation / رشتہ'
};

const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const day = (v) => (v ? String(v).slice(0, 10).split('-').reverse().join('-') : '');

// A4 joining form with photo and signature lines, for paper signatures
export const printWorkerForm = (worker) => {
  const w = { ...worker, ...extraFrom(worker) };
  const rows = (list) => `<table>${list.map(([k, v]) => `<tr><th>${k}</th><td>${esc(v)}</td></tr>`).join('')}</table>`;
  const personRows = (p, keys) => rows(keys.map((k) => [PERSON_LABELS[k].split(' / ')[1], p[k]]));
  const sign = (label) => `<div class="sign">${label}</div>`;
  const photo = w.photo.startsWith('data:image/') ? `<img src="${esc(w.photo)}" alt="">` : 'تصویر';

  const html = `<!DOCTYPE html><html lang="ur" dir="rtl"><head><meta charset="utf-8"><title>${esc(w.name)}</title><style>
@page{size:A4;margin:10mm}
body{font-family:'Jameel Noori Nastaleeq','Noto Nastaliq Urdu','Urdu Typesetting',Tahoma,sans-serif;font-size:11pt;margin:0}
.head{display:flex;justify-content:space-between;align-items:center}
.photo{width:30mm;height:36mm;border:1px solid #000;display:flex;align-items:center;justify-content:center}
.photo img{width:100%;height:100%;object-fit:cover}
h1{font-size:18pt;margin:0}h2{font-size:12pt;margin:2.5mm 0 1mm;border-bottom:1.5px solid #000}
table{width:100%;border-collapse:collapse}th,td{border:1px solid #777;padding:0 2mm;text-align:right;line-height:1.9}th{width:38mm}
.sign{margin-top:9mm;width:65mm;border-top:1px solid #000;text-align:center}
.box{break-inside:avoid}
</style></head><body>
<div class="head"><h1>کاریگر کا فارم</h1><div class="photo">${photo}</div></div>
<h2>ذاتی معلومات</h2>
${rows([['نام', w.name], ['والد کا نام', w.fatherName], ['شناختی کارڈ نمبر', w.cnic], ['موبائل نمبر', w.mobile], ['تاریخ پیدائش', day(w.dob)], ['ازدواجی حیثیت', w.maritalStatus], ['مکمل پتہ', [w.presentAddress, w.city].filter(Boolean).join('، ')]])}
<h2>کام کی معلومات</h2>
${rows([['ہنر / کاریگری', w.skill], ['کام کا تجربہ', w.experience], ['سابقہ ورکشاپ', w.previousWorkshop], ['کام شروع کرنے کی تاریخ', day(w.joiningDate)], w.paymentType === 'Per Day' ? ['روزانہ مزدوری', w.perDayRate] : ['ماہانہ تنخواہ', w.monthlySalary], ['کام کی نوعیت', w.workType], ['کام کے اوقات', w.workingHours]])}
<h2>ہنگامی رابطہ</h2>${personRows(w.emergency, ['name', 'mobile', 'relation'])}
<div class="box"><h2>گواہ نمبر 1</h2>${personRows(w.guarantor1, ['name', 'cnic', 'mobile', 'relation'])}${sign('دستخط گواہ نمبر 1')}</div>
<div class="box"><h2>گواہ نمبر 2</h2>${personRows(w.guarantor2, ['name', 'cnic', 'mobile', 'relation'])}${sign('دستخط گواہ نمبر 2')}</div>
<div class="box">${sign('دستخط کاریگر')}</div>
</body></html>`;

  const win = window.open('', '_blank');
  if (!win) return alert('Allow pop-ups to print the form');
  win.document.write(html);
  win.document.close();
  win.onload = () => win.print();
  setTimeout(() => win.focus(), 0);
};

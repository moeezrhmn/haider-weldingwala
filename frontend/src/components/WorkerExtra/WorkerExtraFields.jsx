import React from 'react';
import { PERSON_GROUPS, PERSON_LABELS } from './workerExtra';

const TEXT_FIELDS = [
  ['skill', 'Skill / ہنر، کاریگری'],
  ['experience', 'Experience / کام کا تجربہ'],
  ['previousWorkshop', 'Previous Workshop / سابقہ ورکشاپ'],
  ['workType', 'Type of Work / کام کی نوعیت'],
  ['workingHours', 'Working Hours / کام کے اوقات']
];

const WorkerExtraFields = ({ formData, setFormData }) => {
  const set = (name, value) => setFormData((f) => ({ ...f, [name]: value }));
  const setPerson = (group, key, value) => setFormData((f) => ({ ...f, [group]: { ...f[group], [key]: value } }));

  // shrink the picture so the record stays small
  const pickPhoto = (file) => {
    if (!file) return;
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      const scale = Math.min(1, 400 / Math.max(img.width, img.height));
      const canvas = document.createElement('canvas');
      canvas.width = Math.round(img.width * scale);
      canvas.height = Math.round(img.height * scale);
      canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
      set('photo', canvas.toDataURL('image/jpeg', 0.75));
      URL.revokeObjectURL(url);
    };
    img.onerror = () => { URL.revokeObjectURL(url); alert('This picture could not be read'); };
    img.src = url;
  };

  const input = (label, value, onChange, type = 'text') => (
    <div className="admin-material-form-group" key={label}>
      <label>{label}</label>
      <input type={type} value={value} onChange={(e) => onChange(e.target.value)} />
    </div>
  );

  return (
    <>
      <div className="admin-material-form-row">
        {input('Date of Birth / تاریخ پیدائش', formData.dob, (v) => set('dob', v), 'date')}
        <div className="admin-material-form-group">
          <label>Marital Status / ازدواجی حیثیت</label>
          <select value={formData.maritalStatus} onChange={(e) => set('maritalStatus', e.target.value)}>
            <option value="">Select</option>
            <option value="غیر شادی شدہ">Single / غیر شادی شدہ</option>
            <option value="شادی شدہ">Married / شادی شدہ</option>
          </select>
        </div>
      </div>

      <div className="admin-material-form-row">
        {TEXT_FIELDS.map(([name, label]) => input(label, formData[name], (v) => set(name, v)))}
        <div className="admin-material-form-group">
          <label>Photo / تصویر</label>
          <input type="file" accept="image/*" onChange={(e) => { pickPhoto(e.target.files[0]); e.target.value = ''; }} />
          {formData.photo && (
            <>
              <img src={formData.photo} alt="Worker" style={{ width: 90, height: 110, objectFit: 'cover', borderRadius: 8 }} />
              <button type="button" className="admin-material-reset-btn" onClick={() => set('photo', '')}>Remove photo</button>
            </>
          )}
        </div>
      </div>

      {PERSON_GROUPS.map(([group, title, keys]) => (
        <div key={group}>
          <h3 style={{ margin: '0 0 0.75rem' }}>{title}</h3>
          <div className="admin-material-form-row">
            {keys.map((key) => input(PERSON_LABELS[key], formData[group][key], (v) => setPerson(group, key, v)))}
          </div>
        </div>
      ))}
    </>
  );
};

export default WorkerExtraFields;

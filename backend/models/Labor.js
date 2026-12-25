import mongoose from 'mongoose';

const laborSchema = new mongoose.Schema({
  name: {
    type: String,
    required: true,
    trim: true
  },
  fatherName: {
    type: String,
    required: true,
    trim: true
  },
  cnic: {
    type: String,
    required: true,
    unique: true,
    trim: true
  },
  mobile: {
    type: String,
    required: true,
    trim: true
  },
  paymentType: {
    type: String,
    enum: ['Per Day', 'Monthly'],
    required: true,
    default: 'Monthly'
  },
  perDayRate: {
    type: Number,
    default: 0
  },
  monthlySalary: {
    type: Number,
    default: 0
  },
  dailyWage: {
    type: Number,
    default: 0
  },
  designation: {
    type: String,
    default: 'Labor'
  },
  joiningDate: {
    type: Date,
    default: Date.now
  },
  presentAddress: {
    type: String,
    default: ''
  },
  city: {
    type: String,
    default: 'Lahore'
  },
  // Joining slip details
  photo: { type: String, default: '' }, // small JPEG data URL
  dob: { type: String, default: '' },
  maritalStatus: { type: String, default: '' },
  skill: { type: String, default: '' },
  experience: { type: String, default: '' },
  previousWorkshop: { type: String, default: '' },
  workType: { type: String, default: '' },
  workingHours: { type: String, default: '' },
  emergency: { name: String, mobile: String, relation: String },
  guarantor1: { name: String, cnic: String, mobile: String, relation: String },
  guarantor2: { name: String, cnic: String, mobile: String, relation: String },
  // User ID enrolled on the ZKTeco machine
  biometricId: {
    type: String,
    unique: true,
    sparse: true,
    trim: true
  },
  employmentStatus: {
    type: String,
    default: 'Active'
  },
  // Personal duty rules. null = use the company default (BiometricSettings).
  duty: {
    // "HH:MM" late cutoff; "" = no late rule for this worker
    halfDayAfter: { type: String, default: null },
    minWorkMinutes: { type: Number, default: null, min: 0 },
    overtimeMinutes: { type: Number, default: null, min: 1 }
  }
}, {
  timestamps: true
});

// ❌ کوئی middleware نہیں
// سارا کام routes میں کریں گے

const Labor = mongoose.model('Labor', laborSchema);
export default Labor;
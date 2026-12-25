import React, { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import laborService from '../../../api/laborService';
import '../AddLabor/AddLabor.css';
import Sidebar from '../../../components/Sidebar/Sidebar';
import WorkerExtraFields from '../../../components/WorkerExtra/WorkerExtraFields';
import { emptyExtra, extraFrom } from '../../../components/WorkerExtra/workerExtra';

const EditLabor = () => {
  const { id } = useParams();  // ✅ Get labor ID from URL
  const navigate = useNavigate();
  
  const [formData, setFormData] = useState({
    name: '',
    fatherName: '',
    cnic: '',
    mobile: '',
    paymentType: 'Monthly',
    monthlySalary: '',
    perDayRate: '',
    designation: 'Labor',
    joiningDate: new Date().toISOString().split('T')[0],
    presentAddress: '',
    city: 'Lahore',
    employmentStatus: 'Active',
    ...emptyExtra()
  });

  const [loading, setLoading] = useState(false);
  const [fetchLoading, setFetchLoading] = useState(true);
  const [toast, setToast] = useState({ show: false, type: '', message: '' });
  const [fieldErrors, setFieldErrors] = useState({});

  // ✅ Fetch labor data on component mount
  useEffect(() => {
    if (id) {
      fetchLaborData();
    }
  }, [id]);

  // ✅ Fetch labor data from API
  const fetchLaborData = async () => {
    try {
      setFetchLoading(true);
      const response = await laborService.getLaborById(id);
      const labor = response.labor;
      
      // Format date for input
      const joiningDate = labor.joiningDate 
        ? new Date(labor.joiningDate).toISOString().split('T')[0]
        : new Date().toISOString().split('T')[0];
      
      setFormData({
        name: labor.name || '',
        fatherName: labor.fatherName || '',
        cnic: labor.cnic || '',
        mobile: labor.mobile || '',
        paymentType: labor.paymentType || 'Monthly',
        monthlySalary: labor.monthlySalary || '',
        perDayRate: labor.perDayRate || '',
        designation: labor.designation || 'Labor',
        joiningDate: joiningDate,
        presentAddress: labor.presentAddress || '',
        city: labor.city || 'Lahore',
        employmentStatus: labor.employmentStatus || 'Active',
        ...extraFrom(labor)
      });
    } catch (error) {
      console.error('Error fetching labor:', error);
      showToast('error', 'Failed to fetch labor data');
    } finally {
      setFetchLoading(false);
    }
  };

  // Show toast message
  const showToast = (type, message) => {
    setToast({ show: true, type, message });
    setTimeout(() => {
      setToast({ show: false, type: '', message: '' });
    }, 3000);
  };

  // Hide toast
  const hideToast = () => {
    setToast({ show: false, type: '', message: '' });
  };

  // Handle Input Change
  const handleChange = (e) => {
    const { name, value } = e.target;
    setFormData({
      ...formData,
      [name]: value
    });
    if (fieldErrors[name]) {
      setFieldErrors({
        ...fieldErrors,
        [name]: ''
      });
    }
  };

  // CNIC Format
  const formatCNIC = (value) => {
    const numbers = value.replace(/[^\d]/g, '');
    if (numbers.length <= 5) return numbers;
    if (numbers.length <= 12) return `${numbers.slice(0, 5)}-${numbers.slice(5)}`;
    return `${numbers.slice(0, 5)}-${numbers.slice(5, 12)}-${numbers.slice(12)}`;
  };

  const handleCNICChange = (e) => {
    const formatted = formatCNIC(e.target.value);
    setFormData({ ...formData, cnic: formatted });
    if (fieldErrors.cnic) setFieldErrors({ ...fieldErrors, cnic: '' });
  };

  // Mobile Format
  const formatMobile = (value) => {
    const numbers = value.replace(/[^\d]/g, '');
    if (numbers.length <= 4) return numbers;
    if (numbers.length <= 7) return `${numbers.slice(0, 4)}-${numbers.slice(4)}`;
    if (numbers.length <= 10) return `${numbers.slice(0, 4)}-${numbers.slice(4, 7)}-${numbers.slice(7)}`;
    return `${numbers.slice(0, 4)}-${numbers.slice(4, 7)}-${numbers.slice(7, 10)}-${numbers.slice(10)}`;
  };

  const handleMobileChange = (e) => {
    const formatted = formatMobile(e.target.value);
    setFormData({ ...formData, mobile: formatted });
    if (fieldErrors.mobile) setFieldErrors({ ...fieldErrors, mobile: '' });
  };

  // Validate Form
  const validateForm = () => {
    const errors = {};
    
    if (!formData.name.trim()) errors.name = 'Name is required';
    if (!formData.fatherName.trim()) errors.fatherName = 'Father\'s name is required';
    if (!formData.cnic.trim()) errors.cnic = 'CNIC is required';
    if (!formData.mobile.trim()) errors.mobile = 'Mobile number is required';
    
    // Pay is required: monthly salary or per day rate, depending on the pay type
    if (formData.paymentType === 'Monthly') {
      if (!formData.monthlySalary || parseFloat(formData.monthlySalary) <= 0) {
        errors.monthlySalary = 'Valid monthly salary is required';
      }
    } else if (!formData.perDayRate || parseFloat(formData.perDayRate) <= 0) {
      errors.perDayRate = 'Valid per day rate is required';
    }
    
    return errors;
  };

  // ✅ Handle Form Submit (Update)
  const handleSubmit = async (e) => {
    e.preventDefault();
    
    const errors = validateForm();
    if (Object.keys(errors).length > 0) {
      setFieldErrors(errors);
      showToast('error', 'Please fix the errors in the form');
      return;
    }

    setLoading(true);

    // Prepare data
    const submitData = {
      name: formData.name,
      fatherName: formData.fatherName,
      cnic: formData.cnic,
      mobile: formData.mobile,
      paymentType: formData.paymentType,
      monthlySalary: formData.paymentType === 'Monthly' ? parseFloat(formData.monthlySalary) : 0,
      perDayRate: formData.paymentType === 'Per Day' ? parseFloat(formData.perDayRate) : 0,
      designation: formData.designation,
      joiningDate: formData.joiningDate,
      presentAddress: formData.presentAddress,
      city: formData.city,
      employmentStatus: formData.employmentStatus,
      ...extraFrom(formData)
    };

    console.log('Updating labor:', submitData);

    try {
      // ✅ Call update API
      const response = await laborService.updateLabor(id, submitData);
      
      showToast('success', response.message || 'Labor updated successfully!');
      
      // Redirect back to All Labor page after 1.5 seconds
      setTimeout(() => {
        navigate('/All-Labor');
      }, 1500);

    } catch (error) {
      console.error('Error updating labor:', error);
      
      if (typeof error === 'object') {
        showToast('error', error.message || 'Something went wrong');
        if (error.errors) setFieldErrors(error.errors);
      } else {
        showToast('error', 'Cannot connect to server');
      }
    } finally {
      setLoading(false);
    }
  };

  if (fetchLoading) {
    return (
      <div className="admin-material-container">
        <Sidebar />
        <div className="admin-material-content admin-material-loading-state">
          <div className="admin-material-spinner"></div>
          <h2>Loading labor data...</h2>
        </div>
      </div>
    );
  }

  return (
    <div className="admin-material-container sideber-container-Mobile">
      <Sidebar />
      
      <div className="admin-material-content">
        {/* Toast Message */}
        {toast.show && (
          <div className={`admin-material-toast ${toast.type}`}>
            <div className="admin-material-toast-content">
              <span>{toast.message}</span>
            </div>
            <button className="admin-material-toast-close" onClick={hideToast}>
              ×
            </button>
          </div>
        )}

        <div className="admin-material-form-container">
          <div className="admin-material-form-header">
            <h2>Edit Labor</h2>
            <p>Update labor details below</p>
          </div>

          <form onSubmit={handleSubmit} className="admin-material-form">
            <div className="admin-material-form-row">
              <div className="admin-material-form-group">
                <label>Full Name *</label>
                <input
                  type="text"
                  name="name"
                  value={formData.name}
                  onChange={handleChange}
                  className={fieldErrors.name ? 'error' : ''}
                  placeholder="Enter full name"
                />
                {fieldErrors.name && <small className="admin-material-error-text">{fieldErrors.name}</small>}
              </div>

              <div className="admin-material-form-group">
                <label>Father's Name *</label>
                <input
                  type="text"
                  name="fatherName"
                  value={formData.fatherName}
                  onChange={handleChange}
                  className={fieldErrors.fatherName ? 'error' : ''}
                  placeholder="Enter father's name"
                />
                {fieldErrors.fatherName && <small className="admin-material-error-text">{fieldErrors.fatherName}</small>}
              </div>
            </div>

            <div className="admin-material-form-row">
              <div className="admin-material-form-group">
                <label>CNIC Number *</label>
                <input
                  type="text"
                  name="cnic"
                  value={formData.cnic}
                  onChange={handleCNICChange}
                  className={fieldErrors.cnic ? 'error' : ''}
                  placeholder="Enter CNIC number"
                />
                <small>No length restriction</small>
                {fieldErrors.cnic && <small className="admin-material-error-text">{fieldErrors.cnic}</small>}
              </div>

              <div className="admin-material-form-group">
                <label>Mobile Number *</label>
                <input
                  type="tel"
                  name="mobile"
                  value={formData.mobile}
                  onChange={handleMobileChange}
                  className={fieldErrors.mobile ? 'error' : ''}
                  placeholder="Enter mobile number"
                />
                <small>No length restriction</small>
                {fieldErrors.mobile && <small className="admin-material-error-text">{fieldErrors.mobile}</small>}
              </div>
            </div>

            {/* Pay type + salary */}
            <div className="admin-material-form-row">
              <div className="admin-material-form-group">
                <label>Pay Type *</label>
                <select name="paymentType" value={formData.paymentType} onChange={handleChange}>
                  <option value="Monthly">Monthly salary</option>
                  <option value="Per Day">Per day</option>
                </select>
              </div>

              {formData.paymentType === 'Monthly' ? (
                <div className="admin-material-form-group">
                  <label>Monthly Salary (PKR) *</label>
                  <input
                    type="number"
                    name="monthlySalary"
                    value={formData.monthlySalary}
                    onChange={handleChange}
                    className={fieldErrors.monthlySalary ? 'error' : ''}
                    min="0"
                    step="500"
                    placeholder="Enter monthly salary"
                  />
                  <small>
                    {parseFloat(formData.monthlySalary) > 0
                      ? `Earned by attendance: about Rs. ${Math.round(parseFloat(formData.monthlySalary) / 26).toLocaleString()} per working day (salary ÷ 26)`
                      : 'Income is calculated from attendance: salary ÷ 26 for each day worked'}
                  </small>
                  {fieldErrors.monthlySalary && <small className="admin-material-error-text">{fieldErrors.monthlySalary}</small>}
                </div>
              ) : (
                <div className="admin-material-form-group">
                  <label>Per Day Rate (PKR) *</label>
                  <input
                    type="number"
                    name="perDayRate"
                    value={formData.perDayRate}
                    onChange={handleChange}
                    className={fieldErrors.perDayRate ? 'error' : ''}
                    min="0"
                    step="100"
                    placeholder="Enter per day rate"
                  />
                  <small>Paid for each day worked</small>
                  {fieldErrors.perDayRate && <small className="admin-material-error-text">{fieldErrors.perDayRate}</small>}
                </div>
              )}
            </div>

            <div className="admin-material-form-row">
              <div className="admin-material-form-group">
                <label>Designation</label>
                <select name="designation" value={formData.designation} onChange={handleChange}>
                  <option value="Labor">Labor</option>
                  <option value="Loader">Loader</option>
                  <option value="Driver">Driver</option>
                  <option value="Supervisor">Supervisor</option>
                  <option value="Other">Other</option>
                </select>
              </div>

              <div className="admin-material-form-group">
                <label>Joining Date</label>
                <input type="date" name="joiningDate" value={formData.joiningDate} onChange={handleChange} />
              </div>
            </div>

            <div className="admin-material-form-row">
              <div className="admin-material-form-group">
                <label>City</label>
                <input type="text" name="city" value={formData.city} onChange={handleChange} placeholder="Enter city" />
              </div>

              <div className="admin-material-form-group">
                <label>Status</label>
                <select name="employmentStatus" value={formData.employmentStatus} onChange={handleChange}>
                  <option value="Active">Active</option>
                  <option value="Inactive">Inactive</option>
                  <option value="On Leave">On Leave</option>
                </select>
              </div>
            </div>

            <div className="admin-material-form-group admin-material-full-width">
              <label>Present Address</label>
              <textarea name="presentAddress" value={formData.presentAddress} onChange={handleChange} rows="3" placeholder="Enter complete address" />
            </div>


            <WorkerExtraFields formData={formData} setFormData={setFormData} />
            <div className="admin-material-form-actions">
              <button type="submit" className="admin-material-submit-btn" disabled={loading}>
                {loading ? <>Please wait...</> : <>Update Labor</>}
              </button>
              
              <button type="button" className="admin-material-reset-btn" onClick={() => navigate('/All-Labor')}>
                Cancel
              </button>
            </div>
          </form>

          <div className="admin-material-info-box">
            <h4>Payment Information:</h4>
            <p>✓ Per day worker: You can add any amount per day. No restrictions!</p>
          </div>
        </div>
      </div>
    </div>
  );
};

export default EditLabor;
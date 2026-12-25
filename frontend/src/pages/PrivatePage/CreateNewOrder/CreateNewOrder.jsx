// src/pages/PrivatePage/CreateNewOrder/CreateNewOrder.jsx
// One form for a new order: customer info, item, picture, total and advance.
// A new customer is saved along with the order, there is no separate step.
import React, { useState, useEffect } from "react";
import { useNavigate, useLocation, useParams } from "react-router-dom";
import { FiShoppingBag, FiPackage, FiUploadCloud, FiRefreshCw, FiPrinter, FiTrash2 } from "react-icons/fi";
import { readPicture, printPicture } from '../../../components/OrderPicture/orderPicture';
import Sidebar from "../../../components/Sidebar/Sidebar";
import { createOrder } from "../../../api/orderApi";
import { getCustomerById, getAllCustomers, createCustomer } from "../../../api/customerApi";
import "./CreateNewOrder.css";

const digits = (v) => String(v || "").replace(/\D/g, "");

const CreateNewOrder = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const { customerId } = useParams(); // set when opened from a customer
  const fromState = location.state?.customerData;

  const [customer, setCustomer] = useState(null); // chosen existing customer
  const [customers, setCustomers] = useState([]);
  const [info, setInfo] = useState({ name: "", phone: "", address: "" });
  const [itemName, setItemName] = useState("");
  const [picture, setPicture] = useState("");
  const [total, setTotal] = useState("");
  const [advance, setAdvance] = useState("");
  const [dueDate, setDueDate] = useState("");
  const [loading, setLoading] = useState(false);
  const [toast, setToast] = useState({ show: false, message: "", type: "" });

  const showToast = (message, type = "success") => {
    setToast({ show: true, message, type });
    setTimeout(() => setToast({ show: false, message: "", type: "" }), 3000);
  };

  useEffect(() => {
    if (!customerId) {
      setCustomer(null);
      getAllCustomers({ limit: 1000 })
        .then((r) => setCustomers([r, r?.customers, r?.data, r?.data?.customers].find(Array.isArray) || []))
        .catch(() => {});
      return;
    }
    if (fromState?._id === customerId) return setCustomer(fromState);
    getCustomerById(customerId)
      .then((r) => setCustomer(r?.customer || r?.data?.customer || r?.data || r))
      .catch(() => showToast("Failed to load customer information", "error"));
  }, [customerId, fromState]);

  // same phone number = same customer, so no duplicate is made
  const match =
    !customerId && digits(info.phone).length >= 10
      ? customers.find((c) => digits(c.phone) === digits(info.phone))
      : null;
  const existing = customer || match;

  const [dragging, setDragging] = useState(false);
  const loadPicture = (file) => {
    if (file) readPicture(file).then(setPicture).catch((err) => showToast(err.message, "error"));
  };
  const pickPicture = (e) => {
    loadPicture(e.target.files[0]);
    e.target.value = "";
  };

  const totalNum = parseInt(total) || 0;
  const advanceNum = parseInt(advance) || 0;

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (customerId && !customer) return showToast("Customer is still loading", "error");
    if (!existing && (!info.name.trim() || !info.phone.trim())) return showToast("Enter customer name and phone", "error");
    if (!itemName.trim()) return showToast("Enter the order item name", "error");
    if (totalNum <= 0) return showToast("Enter the total payment", "error");
    if (advanceNum <= 0) return showToast("Order cannot be created without advance", "error");
    if (advanceNum > totalNum) return showToast("Advance cannot be more than the total", "error");

    try {
      setLoading(true);
      let owner = existing;
      if (!owner) {
        owner = await createCustomer({ name: info.name.trim(), phone: info.phone.trim(), address: info.address.trim() });
        setCustomers((list) => [...list, owner]); // a retry reuses this customer
      }
      const response = await createOrder({
        customer: owner._id,
        items: [{ itemName: itemName.trim(), quantity: 1, unitPrice: totalNum, totalPrice: totalNum }],
        finalTotal: totalNum,
        advancePayment: advanceNum,
        dueDate: dueDate || null,
        image: picture,
      });
      const orderId = response?.data?.data?._id || response?.data?._id;
      showToast("Order created successfully!", "success");
      // the work order is where the order is given to a worker
      setTimeout(() => navigate(orderId ? `/print-production-form/${orderId}` : "/All-Orders"), 800);
    } catch (error) {
      setLoading(false);
      showToast(error.response?.data?.message || error.message || "Error creating order", "error");
    }
  };

  const field = (label, props) => (
    <div className="form-group-create-order">
      <label>{label}</label>
      <input className="final-total-input-create-order" {...props} />
    </div>
  );

  return (
    <div className="main-container-create-order sideber-container-Mobile">
      <Sidebar />

      <div className="content-wrapper-create-order">
        {toast.show && (
          <div className={`toast-message-create-order ${toast.type}`}>
            <div className="toast-content-create-order">
              <span className="toast-text-create-order">{toast.message}</span>
            </div>
            <button className="toast-close-create-order" onClick={() => setToast({ show: false })}>×</button>
          </div>
        )}

        <form className="add-order-card-create-order" onSubmit={handleSubmit}>
          <div className="add-order-header-create-order">
            <div className="add-order-title-create-order">
              <FiShoppingBag className="header-icon-create-order" />
              <h1>Create New Order</h1>
            </div>
            <button type="button" className="back-btn-create-order" onClick={() => navigate("/All-Orders")}>
              Back to Orders
            </button>
          </div>

          <div className="section-card-create-order">
            <h2 className="section-title-create-order">Customer Information</h2>
            {customerId ? (
              <div className="customer-info-display-create-order">
                <div className="customer-details-create-order">
                  <h3>{customer?.name || "Loading…"}</h3>
                  <p>{customer?.phone}</p>
                </div>
              </div>
            ) : (
              <>
                <div className="order-details-grid-create-order">
                  {field("Phone *", { value: info.phone, inputMode: "tel", autoFocus: true, onChange: (e) => setInfo({ ...info, phone: e.target.value }) })}
                  {field("Customer Name *", { value: match ? match.name : info.name, readOnly: Boolean(match), onChange: (e) => setInfo({ ...info, name: e.target.value }) })}
                  {!match && field("Address (optional)", { value: info.address, onChange: (e) => setInfo({ ...info, address: e.target.value }) })}
                </div>
                {match && <small className="field-hint">Old customer found, the order will be added to {match.name}.</small>}
              </>
            )}
          </div>

          <div className="section-card-create-order">
            <h2 className="section-title-create-order">Order</h2>
            {field("Order Item Name *", { value: itemName, placeholder: "e.g. Main gate", onChange: (e) => setItemName(e.target.value) })}

            <div className="order-pic">
              <span className="order-pic-title">Picture</span>
              {picture ? (
                <div className="order-pic-preview">
                  <img src={picture} alt="Work order" />
                  <div className="order-pic-actions">
                    <label className="order-pic-btn">
                      <FiRefreshCw /> Change
                      <input type="file" accept="image/*" onChange={pickPicture} />
                    </label>
                    <button type="button" className="order-pic-btn" onClick={() => printPicture(() => picture)}>
                      <FiPrinter /> Print / PDF
                    </button>
                    <button type="button" className="order-pic-btn danger" onClick={() => setPicture('')}>
                      <FiTrash2 /> Remove
                    </button>
                  </div>
                </div>
              ) : (
                <label
                  className={`order-pic-drop ${dragging ? 'drag' : ''}`}
                  onDragOver={(e) => { e.preventDefault(); setDragging(true); }}
                  onDragLeave={() => setDragging(false)}
                  onDrop={(e) => { e.preventDefault(); setDragging(false); loadPicture(e.dataTransfer.files[0]); }}
                >
                  <span className="order-pic-icon"><FiUploadCloud /></span>
                  <strong>Choose a picture</strong>
                  <small>Click here or drag a photo (JPG, PNG)</small>
                  <input type="file" accept="image/*" onChange={pickPicture} />
                </label>
              )}
            </div>
          </div>

          <div className="section-card-create-order">
            <h2 className="section-title-create-order">Payment</h2>
            <div className="order-details-grid-create-order">
              {field("Total Payment (Rs) *", { type: "number", min: 0, step: 1, value: total, onChange: (e) => setTotal(e.target.value) })}
              {field("Advance (Rs) *", { type: "number", min: 1, required: true, step: 1, value: advance, onChange: (e) => setAdvance(e.target.value) })}
              {field("Remaining (Rs)", { value: `Rs ${(totalNum - advanceNum).toLocaleString('en-PK')}`, readOnly: true })}
              {field("Delivery Date (optional)", { type: "date", value: dueDate, onChange: (e) => setDueDate(e.target.value) })}
            </div>
          </div>

          <button type="submit" className="save-order-btn-create-order" disabled={loading}>
            {loading ? <><FiPackage className="spinning" /> Creating Order...</> : <><FiShoppingBag /> Create Order</>}
          </button>
        </form>
      </div>
    </div>
  );
};

export default CreateNewOrder;

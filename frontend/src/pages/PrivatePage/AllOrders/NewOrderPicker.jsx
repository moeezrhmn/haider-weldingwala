import React from 'react';
import { useNavigate } from 'react-router-dom';

// "New Order" button: the order form takes the customer info itself
const NewOrderPicker = () => {
  const navigate = useNavigate();
  return (
    <button className="allorder-refresh-btn" onClick={() => navigate('/Create-New-Order')}>
      + New Order
    </button>
  );
};

export default NewOrderPicker;

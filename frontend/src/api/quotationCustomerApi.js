import axios from 'axios';

const API_URL = import.meta.env.VITE_API_URL ;

const getToken = () => {
  const adminToken = localStorage.getItem('adminToken');
  const roleToken = localStorage.getItem('roleToken');
  return adminToken || roleToken;
};

const api = axios.create({
  baseURL: API_URL,
  headers: {
    'Content-Type': 'application/json'
  }
});

api.interceptors.request.use(
  (config) => {
    const token = getToken();
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
  },
  (error) => Promise.reject(error)
);

// Create new quotation customer
export const createquotationcustomer = async (customerData) => {
  try {
    const response = await api.post('/quotation-customers', customerData);
    return response;
  } catch (error) {
    console.error('Error in createquotationcustomer:', error);
    throw error;
  }
};

// Get all quotation customers
export const getAllquotationcustomers = async () => {
  try {
    const response = await api.get('/quotation-customers');
    return response;
  } catch (error) {
    console.error('Error in getAllquotationcustomers:', error);
    throw error;
  }
};

// Get single quotation customer
export const getquotationcustomerById = async (id) => {
  try {
    const response = await api.get(`/quotation-customers/${id}`);
    return response;
  } catch (error) {
    console.error('Error in getquotationcustomerById:', error);
    throw error;
  }
};

// Get customer by phone number
export const getCustomerByPhone = async (phone) => {
  try {
    const response = await api.get(`/quotation-customers/phone/${phone}`);
    return response;
  } catch (error) {
    console.error('Error in getCustomerByPhone:', error);
    throw error;
  }
};

// Update quotation customer
export const updatequotationcustomer = async (id, customerData) => {
  try {
    const response = await api.put(`/quotation-customers/${id}`, customerData);
    return response;
  } catch (error) {
    console.error('Error in updatequotationcustomer:', error);
    throw error;
  }
};

// Delete quotation customer
export const deletequotationcustomer = async (id) => {
  try {
    const response = await api.delete(`/quotation-customers/${id}`);
    return response;
  } catch (error) {
    console.error('Error in deletequotationcustomer:', error);
    throw error;
  }
};

// Search quotation customers
export const searchquotationcustomers = async (query) => {
  try {
    const response = await api.get(`/quotation-customers/search?query=${encodeURIComponent(query)}`);
    return response;
  } catch (error) {
    console.error('Error in searchquotationcustomers:', error);
    throw error;
  }
};

// Alias for getAllquotationcustomers (if you prefer the name getAllCustomers)
export const getAllCustomers = getAllquotationcustomers;
// The sidebar options. The Roles page lists the same ones, so what is ticked is what opens.
import React from 'react';
import { FiHome, FiBarChart2, FiShoppingCart, FiFileText, FiFilePlus, FiBriefcase, FiDollarSign, FiUsers, FiUserPlus, FiClock, FiServer, FiAward, FiSettings, FiUser, FiBell } from 'react-icons/fi';
import { FaUserCircle } from 'react-icons/fa';

export const MENU = [
  {
    id: 'dashboard',
    title: 'Dashboard',
    icon: <FiHome />,
    pageId: 'dashboard',
    subMenu: [
      { 
        id: 'main-dashboard', 
        title: 'Main Dashboard', 
        icon: <FiBarChart2 />, 
        path: '/Admin-Dashboard-overall',
        pageId: 'admin-dashboard'
      },
    ]
  },
  {
    id: 'all-orders',
    title: 'Orders',
    icon: <FiShoppingCart />,
    pageId: 'all-orders',
    subMenu: [
      { id: 'orders-list', title: 'All Orders', icon: <FiFileText />, path: '/All-Orders', pageId: 'all-orders' },
      { id: 'new-order', title: 'New Order', icon: <FiFilePlus />, path: '/Create-New-Order', pageId: 'create-new-order' },
      { id: 'worker-tasks', title: 'Worker Tasks', icon: <FiBriefcase />, path: '/Worker-Tasks', pageId: 'worker-tasks' },
    ]
  },
  { 
    id: 'expenses', 
    title: 'Expenses', 
    icon: <FiDollarSign />, 
    path: '/admin-expenses',
    pageId: 'admin-expenses'
  },
  {
    id: 'labor',
    title: 'Labour',
    icon: <FiBriefcase />,
    pageId: 'labor',
    subMenu: [
      { 
        id: 'all-labor', 
        title: 'All Labor', 
        icon: <FiUsers />, 
        path: '/All-Labor',
        pageId: 'all-labor'
      },
      { 
        id: 'admin-material', 
        title: 'Add Labor', 
        icon: <FiUserPlus />, 
        path: '/add-labor',
        pageId: 'add-labor'
      },
      { 
        id: 'labor-attendance', 
        title: 'Labor Attendance', 
        icon: <FiClock />, 
        path: '/attendance-page',
        pageId: 'attendance'
      },
      {
        id: 'salary-calculation',
        title: 'Salary Calculation',
        icon: <FiDollarSign />,
        path: '/Salary-Calculation',
        pageId: 'salary-calculation'
      },
      {
        id: 'biometric-attendance',
        title: 'Biometric Machine',
        icon: <FiServer />,
        path: '/Biometric-Attendance',
        pageId: 'biometric-attendance'
      },
    ]
  },
  {
    id: 'roles',
    title: 'Roles',
    icon: <FiAward />,
    pageId: 'roles',
    subMenu: [
      { 
        id: 'add-role', 
        title: 'Add Role', 
        icon: <FiUserPlus />, 
        path: '/add-roles',
        pageId: 'roles-management', adminOnly: true
      },
    ]
  },
  { 
    id: 'credits', 
    title: 'Credits', 
    icon: <FiDollarSign />, 
    path: '/credit',
    pageId: 'credits'
  },
  {
    id: 'reports',
    title: 'Reports',
    icon: <FiDollarSign />,
    path: '/Reports',
    pageId: 'reports', adminOnly: true
  },
  {
    id: 'settings',
    title: 'Settings',
    icon: <FiSettings />,
    pageId: 'settings',
    subMenu: [
      { 
        id: 'account-settings', 
        title: 'Account Settings', 
        icon: <FaUserCircle />, 
        path: '/Admin-Account-Settings',
        pageId: 'account-settings', adminOnly: true
      },
      { 
        id: 'profile', 
        title: 'Profile', 
        icon: <FiUser />, 
        path: '/Admin-Profile-custoize',
        pageId: 'profile', adminOnly: true
      },
      { 
        id: 'theme-settings', 
        title: 'Theme Settings', 
        icon: <FiBell />, 
        path: '/Theme-Settings',
        pageId: 'theme-settings'
      },
    ]
  }
];

// names used by older roles for the same pages
const OLD_IDS = {
  'all-orders': ['role-orders'],
  'create-new-order': ['role-add-customer', 'add-customer'],
  'all-labor': ['role-labor'],
  'add-labor': ['role-admin-material', 'role-admin-materialerial', 'admin-materialerial'],
  attendance: ['role-attendance'],
};

// pages reached from inside an option
const PART_OF = {
  'customer-orders': ['all-orders', 'worker-tasks', 'create-new-order'],
  'print-order': ['all-orders', 'worker-tasks', 'create-new-order', 'customer-orders'],
  'edit-labor': ['all-labor'],
  'worker-details': ['all-labor'],
};

export const can = (permissions = [], id) =>
  [id, ...(OLD_IDS[id] || []), ...(PART_OF[id] || [])].some((x) => permissions.includes(x));

import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import { useState, useEffect, lazy, Suspense } from "react";

// ===== CONTEXT PROVIDERS =====
import { AuthProvider } from "./context/AuthContext";
import { PermissionProvider } from "./context/PermissionContext";
import { ThemeProvider } from "./ThemeContext/ThemeContext";

// ===== ROUTE GUARDS =====
import AdminPrivateRoute from "./Route/AdminPrivateRoute";
import { can } from "./components/Sidebar/menu";
import RolePrivateRoute from "./Route/RolePrivateRoute";

// ===== PUBLIC PAGES =====
import AdminLogin from "./pages/adminPublic/Login/AdminLogin";
// ===== ADMIN PAGES =====
// ===== ROLE PAGES =====

// ===== API =====
import API from "./api/axios";

// ===== STYLES =====
import "./App.css";

// Pages are split into separate files so the first load stays small
const AdminSignup = lazy(() => import("./pages/adminPublic/signup/AdminSignup"));
const RoleLogin = lazy(() => import("./pages/Role/RoleLogin/RoleLogin"));
const NotFound = lazy(() => import("./pages/adminPublic/NotFound/NotFound"));
const Unauthorized = lazy(() => import("./pages/Unauthorized/Unauthorized"));
const NoPermission = lazy(() => import("./pages/Role/NoPermission/NoPermission"));
const Dashboard = lazy(() => import("./pages/PrivatePage/Dashboard/Dashboard"));
const Profile = lazy(() => import("./pages/PrivatePage/Profile/Profile"));
const AllCustomer = lazy(() => import("./pages/PrivatePage/AllCustomer/AllCustomer"));
const CustomerDetail = lazy(() => import("./pages/PrivatePage/CustomerDetail/CustomerDetail"));
const ThemeSettings = lazy(() => import("./ThemeContext/ThemeSettings"));
const AllOrders = lazy(() => import("./pages/PrivatePage/AllOrders/AllOrders"));
const AdminExpenses = lazy(() => import("./pages/PrivatePage/AdminExpenses/AdminExpenses"));
const CustomerOrders = lazy(() => import("./pages/PrivatePage/CustomerOrders/CustomerOrders"));
const AddLabor = lazy(() => import("./pages/PrivatePage/AddLabor/AddLabor"));
const AllLabor = lazy(() => import("./pages/PrivatePage/AllLabor/AllLabor"));
const AttendancePage = lazy(() => import("./pages/PrivatePage/Attendance/AttendancePage"));
const BiometricPage = lazy(() => import("./pages/PrivatePage/Biometric/BiometricPage"));
const WorkerDetailsPage = lazy(() => import("./pages/PrivatePage/WorkerDetailsPage/WorkerDetailsPage"));
const AccountSettings = lazy(() => import("./pages/PrivatePage/AccountSettings/AccountSettings"));
const EditLabor = lazy(() => import("./pages/PrivatePage/EditLabor/EditLabor"));
const Roles = lazy(() => import("./pages/PrivatePage/Roles/Roles"));
const AdminMaterial = lazy(() => import("./pages/PrivatePage/AdminMaterial/AdminMaterial"));
const WorkerTasks = lazy(() => import("./pages/PrivatePage/WorkerTasks/WorkerTasks"));
const CreateNewOrder = lazy(() => import("./pages/PrivatePage/CreateNewOrder/CreateNewOrder"));
const Roledashboard = lazy(() => import("./pages/Role/Roledashboard/Roledashboard"));
const Welcome = lazy(() => import("./pages/Role/Welcome/Welcome"));
const PrintInvoice = lazy(() => import("./pages/PrivatePage/CustomerOrders/PrintInvoice"));
const PrintProductionForm = lazy(() => import("./pages/PrivatePage/CustomerOrders/PrintProductionForm"));
const ReportsPage = lazy(() => import("./pages/PrivatePage/Reports/ReportsPage"));
const CreditPage = lazy(() => import("./pages/PrivatePage/Credit/CreditPage"));
const CreditDetailPage = lazy(() => import("./pages/PrivatePage/Credit/CreditDetailPage"));
const SalaryCalculationPage = lazy(() => import("./pages/PrivatePage/SalaryCalculation/SalaryCalculationPage"));

// ==================== DYNAMIC ROUTE GUARD COMPONENT ====================
const DynamicRouteGuard = ({ children, requiredPermission, allowedRoles = [] }) => {
  const adminToken = localStorage.getItem('adminToken');
  const roleToken = localStorage.getItem('roleToken');
  const roleUser = JSON.parse(localStorage.getItem('roleUser') || '{}');
  const userPermissions = roleUser.permissionsArray || [];
  
  console.log('🔐 DynamicRouteGuard:', {
    adminToken: !!adminToken,
    roleToken: !!roleToken,
    requiredPermission,
    userPermissions
  });
  
  // ✅ Admin can access everything
  if (adminToken) {
    console.log('✅ Admin access granted for dynamic route');
    return <>{children}</>;
  }
  
  // ✅ Role user check
  if (roleToken) {
    // Check permission
    if (requiredPermission && !can(userPermissions, requiredPermission)) {
      console.log(`❌ No permission for ${requiredPermission}`);
      return <Navigate to="/unauthorized" replace />;
    }
    
    // Check role
    const userRole = roleUser?.role || 'manager';
    if (allowedRoles.length > 0 && !allowedRoles.includes(userRole)) {
      console.log(`❌ Role ${userRole} not allowed. Required:`, allowedRoles);
      return <Navigate to="/unauthorized" replace />;
    }
    
    console.log('✅ Role access granted for dynamic route');
    return <>{children}</>;
  }
  
  // ❌ No token
  console.log('❌ No token found for dynamic route');
  return <Navigate to="/roles-login" replace />;
};

// ==================== LOADING COMPONENT ====================
const LoadingSpinner = () => (
  <div className="app-loading">
    <div className="loading-spinner"></div>
    <p>Loading...</p>
  </div>
);

// ==================== APP COMPONENT ====================
function App() {
  const [adminExists, setAdminExists] = useState(() => (localStorage.getItem("adminExists") ? true : null));
  const [loading, setLoading] = useState(() => !localStorage.getItem("adminExists"));

  useEffect(() => {
    checkAdminExists();
  }, []);

  const checkAdminExists = async () => {
    try {
      const response = await API.get("/admin/check-exists");
      setAdminExists(response.data.exists);
      if (response.data.exists) localStorage.setItem("adminExists", "1");
      else localStorage.removeItem("adminExists");
    } catch (err) {
      console.error("Error checking admin:", err);
      try {
        await API.get("/admin/profile");
        setAdminExists(true);
      } catch (profileErr) {
        if (profileErr.response?.status === 404) {
          setAdminExists(false);
        } else {
          setAdminExists(true);
        }
      }
    } finally {
      setLoading(false);
    }
  };

  if (loading) {
    return <LoadingSpinner />;
  }

  return (
    <BrowserRouter>
      <AuthProvider>
        <PermissionProvider>
          <ThemeProvider>
            <Suspense fallback={<div style={{ padding: 40, textAlign: "center" }}>Loading…</div>}>
            <Routes>
              {/* ==================== PUBLIC ROUTES ==================== */}
              <Route 
                path="/admin-signup-page" 
                element={
                  adminExists ? <Navigate to="/" replace /> : <AdminSignup />
                } 
              />
              <Route path="/" element={<AdminLogin />} />
              <Route path="/roles-login" element={<RoleLogin />} />
              <Route path="/unauthorized" element={<Unauthorized />} />
              <Route path="/no-permission" element={<NoPermission />} />
              <Route path="/404" element={<NotFound />} />

              {/* ==================== ADMIN ONLY ROUTES ==================== */}
              
              {/* Dashboard */}
              <Route
                path="/Admin-Dashboard-overall"
                element={
                  <AdminPrivateRoute permission="admin-dashboard">
                    <Dashboard />
                  </AdminPrivateRoute>
                }
              />
                <Route
                path="/print-invoice/:id"
                element={
                  <AdminPrivateRoute permission="print-order">
                    <PrintInvoice />
                  </AdminPrivateRoute>
                }
              />
              <Route
                path="/Reports"
                element={
                  <AdminPrivateRoute>
                    <ReportsPage />
                  </AdminPrivateRoute>
                }
              />
              <Route
                path="/credit"
                element={
                  <AdminPrivateRoute permission="credits">
                    <CreditPage />
                  </AdminPrivateRoute>
                }
              />
              <Route
                path="/credit/:id"
                element={
                  <AdminPrivateRoute permission="credits">
                    <CreditDetailPage />
                  </AdminPrivateRoute>
                }
              />


               <Route
                path="print-production-form/:id"
                element={
                  <AdminPrivateRoute permission="print-order">
                    <PrintProductionForm />
                  </AdminPrivateRoute>
                }
              />

              {/* Quotation Routes */}
              <Route
                path="/quotationcustomer"
                element={
                  <AdminPrivateRoute>
                    <Navigate to="/Admin-Dashboard-overall" replace />
                  </AdminPrivateRoute>
                }
              />
              
              <Route
                path="/all-Quotation"
                element={
                  <AdminPrivateRoute>
                    <Navigate to="/Admin-Dashboard-overall" replace />
                  </AdminPrivateRoute>
                }
              />

              {/* ✅ ADMIN PRINT QUOTATION ROUTES */}
              <Route
                path="/quotations/print/:id"
                element={
                  <AdminPrivateRoute>
                    <Navigate to="/Admin-Dashboard-overall" replace />
                  </AdminPrivateRoute>
                }
              />

              {/* Optional: View and Edit Quotation Routes */}
              <Route
                path="/quotations/:id"
                element={
                  <AdminPrivateRoute>
                    <Navigate to="/Admin-Dashboard-overall" replace />
                  </AdminPrivateRoute>
                }
              />

              <Route
                path="/quotations/edit/:id"
                element={
                  <AdminPrivateRoute>
                    <Navigate to="/Admin-Dashboard-overall" replace />
                  </AdminPrivateRoute>
                }
              />

              {/* Material Routes */}
              <Route
                path="/add-labor"
                element={
                  <AdminPrivateRoute permission="add-labor">
                    <AddLabor />
                  </AdminPrivateRoute>
                }
              />
              <Route
                path="/admin-material"
                element={
                  <AdminPrivateRoute permission="admin-material">
                    <AdminMaterial />
                  </AdminPrivateRoute>
                }
              />

              {/* Role Management */}
              <Route
                path="/add-roles"
                element={
                  <AdminPrivateRoute>
                    <Roles />
                  </AdminPrivateRoute>
                }
              />

              {/* Customer Routes - Admin */}
              <Route
                path="/Admin-Add-customer"
                element={
                  <AdminPrivateRoute>
                    <CreateNewOrder />
                  </AdminPrivateRoute>
                }
              />
              
              <Route
                path="/add-customer"
                element={
                  <AdminPrivateRoute>
                    <CreateNewOrder />
                  </AdminPrivateRoute>
                }
              />

              <Route
                path="/admin-all-customer"
                element={
                  <AdminPrivateRoute>
                    <AllCustomer />
                  </AdminPrivateRoute>
                }
              />

              {/* Order Routes - Admin */}
              <Route
                path="/Worker-Tasks"
                element={
                  <AdminPrivateRoute permission="worker-tasks">
                    <WorkerTasks />
                  </AdminPrivateRoute>
                }
              />

              <Route
                path="/All-Orders"
                element={
                  <AdminPrivateRoute permission="all-orders">
                    <AllOrders />
                  </AdminPrivateRoute>
                }
              />

              {/* Labor Routes - Admin */}
              <Route
                path="/admin-material"
                element={
                  <AdminPrivateRoute permission="admin-material">
                    <AddLabor />
                  </AdminPrivateRoute>
                }
              />

              <Route
                path="/All-Labor"
                element={
                  <AdminPrivateRoute permission="all-labor">
                    <AllLabor />
                  </AdminPrivateRoute>
                }
              />

              {/* Salary Calculation - Admin */}
              <Route
                path="/Salary-Calculation"
                element={
                  <AdminPrivateRoute permission="salary-calculation">
                    <SalaryCalculationPage />
                  </AdminPrivateRoute>
                }
              />

              {/* Attendance Routes - Admin */}
              <Route
                path="/attendance-page"
                element={
                  <AdminPrivateRoute permission="attendance">
                    <AttendancePage />
                  </AdminPrivateRoute>
                }
              />

              {/* Biometric Attendance - Admin */}
              <Route
                path="/Biometric-Attendance"
                element={
                  <AdminPrivateRoute permission="biometric-attendance">
                    <BiometricPage />
                  </AdminPrivateRoute>
                }
              />

              {/* Profile & Settings Routes - Admin */}
              <Route
                path="/Admin-Profile-custoize"
                element={
                  <AdminPrivateRoute>
                    <Profile />
                  </AdminPrivateRoute>
                }
              />
              
              <Route
                path="/Admin-Account-Settings"
                element={
                  <AdminPrivateRoute>
                    <AccountSettings />
                  </AdminPrivateRoute>
                }
              />
              
              <Route
                path="/profile-settings"
                element={
                  <AdminPrivateRoute>
                    <Profile />
                  </AdminPrivateRoute>
                }
              />
              
              <Route
                path="/settings"
                element={
                  <AdminPrivateRoute>
                    <AccountSettings />
                  </AdminPrivateRoute>
                }
              />

              {/* Payment & Expense Routes - Admin */}
              <Route
                path="/Admin-Payment"
                element={
                  <AdminPrivateRoute>
                    <Navigate to="/Admin-Dashboard-overall" replace />
                  </AdminPrivateRoute>
                }
              />
              
              <Route
                path="/payments"
                element={
                  <AdminPrivateRoute>
                    <Navigate to="/Admin-Dashboard-overall" replace />
                  </AdminPrivateRoute>
                }
              />
              
              <Route
                path="/admin-expenses"
                element={
                  <AdminPrivateRoute permission="admin-expenses">
                    <AdminExpenses />
                  </AdminPrivateRoute>
                }
              />
              
              <Route
                path="/expenses"
                element={
                  <AdminPrivateRoute permission="admin-expenses">
                    <AdminExpenses />
                  </AdminPrivateRoute>
                }
              />

              {/* Theme Routes - Admin */}
              <Route
                path="/Theme-Settings"
                element={
                  <AdminPrivateRoute permission="theme-settings">
                    <ThemeSettings />
                  </AdminPrivateRoute>
                }
              />
              
              <Route
                path="/theme"
                element={
                  <AdminPrivateRoute permission="theme-settings">
                    <ThemeSettings />
                  </AdminPrivateRoute>
                }
              />

              {/* ==================== DYNAMIC ROUTES (Both Admin & Role) ==================== */}
              
              {/* Customer Dynamic Routes */}
              <Route
                path="/Customer-Detail/:id"
                element={
                  <DynamicRouteGuard requiredPermission="customer-detail" allowedRoles={['admin', 'manager', 'supervisor']}>
                    <CustomerDetail />
                  </DynamicRouteGuard>
                }
              />
              
              <Route
                path="/welcome"
                element={
                  <RolePrivateRoute allowedRoles={['admin', 'manager', 'supervisor', 'user', 'data_entry']}>
                    <Welcome />
                  </RolePrivateRoute>
                }
              />

              <Route
                path="/customer-orders/:id"
                element={
                  <DynamicRouteGuard requiredPermission="customer-orders">
                    <CustomerOrders />
                  </DynamicRouteGuard>
                }
              />

              <Route
                path="/edit-customer/:id"
                element={
                  <DynamicRouteGuard requiredPermission="edit-customer" allowedRoles={['admin', 'manager']}>
                    <CreateNewOrder />
                  </DynamicRouteGuard>
                }
              />

              {/* Order Dynamic Routes */}
              <Route
                path="/quotation-to-order"
                element={
                  <DynamicRouteGuard requiredPermission="quotation-customer" allowedRoles={['admin', 'manager', 'supervisor']}>
                    <Navigate to="/Admin-Dashboard-overall" replace />
                  </DynamicRouteGuard>
                }
              />

              <Route
                path="/Create-New-Order"
                element={
                  <DynamicRouteGuard requiredPermission="create-new-order">
                    <CreateNewOrder />
                  </DynamicRouteGuard>
                }
              />

              <Route
                path="/Create-New-Order/:customerId"
                element={
                  <DynamicRouteGuard requiredPermission="create-new-order">
                    <CreateNewOrder />
                  </DynamicRouteGuard>
                }
              />

              {/* Labor Dynamic Routes */}
              <Route
                path="/edit-labor/:id"
                element={
                  <DynamicRouteGuard requiredPermission="edit-labor">
                    <EditLabor />
                  </DynamicRouteGuard>
                }
              />

              <Route
                path="/Worker-Details-Page/:id"
                element={
                  <DynamicRouteGuard requiredPermission="worker-details">
                    <WorkerDetailsPage />
                  </DynamicRouteGuard>
                }
              />

              {/* ==================== ROLE ONLY ROUTES ==================== */}

              {/* Role Dashboard */}
              <Route
                path="/Role-dashboard"
                element={
                  <RolePrivateRoute allowedRoles={['admin', 'manager', 'supervisor', 'user', 'data_entry']}>
                    <Roledashboard />
                  </RolePrivateRoute>
                }
              />

              {/* Role Customer Routes */}
              <Route
                path="/Role-Add-Customer"
                element={
                  <RolePrivateRoute allowedRoles={['admin', 'manager', 'data_entry']}>
                    <CreateNewOrder />
                  </RolePrivateRoute>
                }
              />

              <Route
                path="/Role-Add-Customer/:id"
                element={
                  <RolePrivateRoute allowedRoles={['admin', 'manager', 'data_entry']}>
                    <CreateNewOrder />
                  </RolePrivateRoute>
                }
              />

              <Route
                path="/role-customers"
                element={
                  <RolePrivateRoute allowedRoles={['admin', 'manager', 'supervisor', 'user', 'data_entry']}>
                    <AllCustomer />
                  </RolePrivateRoute>
                }
              />

              {/* Role Order Routes */}
              <Route
                path="/role-orders"
                element={
                  <RolePrivateRoute allowedRoles={['admin', 'manager', 'supervisor', 'user']}>
                    <AllOrders />
                  </RolePrivateRoute>
                }
              />

              {/* Role Labor Routes */}
              <Route
                path="/role-labor"
                element={
                  <RolePrivateRoute allowedRoles={['admin', 'manager', 'supervisor', 'user']}>
                    <AllLabor />
                  </RolePrivateRoute>
                }
              />

              <Route
                path="/role-admin-material"
                element={
                  <RolePrivateRoute allowedRoles={['admin', 'manager']}>
                    <AddLabor />
                  </RolePrivateRoute>
                }
              />

              {/* Role Attendance Routes */}
              <Route
                path="/role-attendance"
                element={
                  <RolePrivateRoute allowedRoles={['admin', 'manager', 'supervisor', 'user']}>
                    <AttendancePage />
                  </RolePrivateRoute>
                }
              />

              {/* Role Quotation Routes */}
              <Route
                path="/role-quotations"
                element={
                  <RolePrivateRoute allowedRoles={['admin', 'manager', 'supervisor']}>
                    <Navigate to="/Role-dashboard" replace />
                  </RolePrivateRoute>
                }
              />

              {/* ✅ ROLE PRINT QUOTATION ROUTE */}
              <Route
                path="/role-quotations/print/:id"
                element={
                  <RolePrivateRoute allowedRoles={['admin', 'manager', 'supervisor']}>
                    <Navigate to="/Role-dashboard" replace />
                  </RolePrivateRoute>
                }
              />

              {/* ==================== CATCH ALL ROUTE ==================== */}
              <Route path="*" element={<Navigate to="/404" replace />} />
            </Routes>
            </Suspense>
          </ThemeProvider>
        </PermissionProvider>
      </AuthProvider>
    </BrowserRouter>
  );
}

export default App;
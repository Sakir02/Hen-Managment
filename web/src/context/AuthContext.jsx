import React, { createContext, useContext, useState } from 'react';
import { initialStaffUsers } from '../data/mockData';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  // portal: 'user' | 'admin'
  const [portal, setPortal] = useState('user');
  
  // Current user session
  const [currentUser, setCurrentUser] = useState({
    id: 'usr-1',
    name: 'Rahul Kumar',
    role: 'Field Operator',
    email: 'rahul.kumar@henoperations.com',
    phone: '+91 98765 43210',
    avatar: 'RK'
  });

  const [toast, setToast] = useState(null);

  const showToast = (message, type = 'success') => {
    setToast({ message, type });
    setTimeout(() => setToast(null), 3000);
  };

  const loginUser = (phone, otp) => {
    const cleanPhone = (phone || '').replace(/\D/g, '');
    if (!cleanPhone || !otp || String(otp).trim().length < 4) {
      showToast('Please enter a valid phone number and OTP.', 'error');
      return false;
    }
    const user = initialStaffUsers.find(u => (u.phone || '').replace(/\D/g, '').endsWith(cleanPhone));
    if (!user) {
      showToast('No operator account found with this phone number.', 'error');
      return false;
    }
    if (user.status === 'INACTIVE') {
      showToast('This account is inactive. Contact an Admin.', 'error');
      return false;
    }
    setCurrentUser(user);
    setPortal('user');
    showToast(`Welcome back, ${user.name}!`);
    return true;
  };

  const loginAdmin = (email, password) => {
    const cleanEmail = (email || '').trim().toLowerCase();
    if (!cleanEmail || !password || !String(password).trim()) {
      showToast('Please enter your admin email and password.', 'error');
      return false;
    }
    const admin = initialStaffUsers.find(
      u => u.email?.toLowerCase() === cleanEmail && u.role.includes('Admin')
    );
    if (!admin) {
      showToast('Invalid admin credentials.', 'error');
      return false;
    }
    if (admin.status === 'INACTIVE') {
      showToast('This admin account is inactive.', 'error');
      return false;
    }
    setCurrentUser(admin);
    setPortal('admin');
    showToast(`Logged into Admin Dashboard as ${admin.name}!`);
    return true;
  };

  const logout = () => {
    setCurrentUser(null);
    showToast('Signed out securely.', 'info');
  };

  const switchPortal = (targetPortal) => {
    setPortal(targetPortal);
    if (!currentUser) return;
    if (targetPortal === 'admin' && !currentUser.role.includes('Admin')) {
      // Elevate or assign admin profile for demo ease
      setCurrentUser(initialStaffUsers[1]);
    } else if (targetPortal === 'user' && currentUser.role.includes('Admin')) {
      setCurrentUser(initialStaffUsers[0]);
    }
    showToast(`Switched to ${targetPortal === 'admin' ? 'Admin Dashboard' : 'User Portal'}`);
  };

  return (
    <AuthContext.Provider
      value={{
        portal,
        setPortal,
        currentUser,
        setCurrentUser,
        loginUser,
        loginAdmin,
        logout,
        switchPortal,
        toast,
        showToast
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth must be used within an AuthProvider');
  return context;
}

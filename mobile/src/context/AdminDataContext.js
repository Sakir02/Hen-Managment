import React, { createContext, useContext, useState, useMemo, useEffect } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  initialCustomers,
  initialRates,
  initialStaffUsers,
  initialRoles,
  initialAuditLogs,
  initialAdminProfile,
  initialWorkAssignments
} from '../data/initialData';
import { calculateCustomerFinancials } from '../utils/calculations';

const STORAGE_KEYS = {
  WORK_ASSIGNMENTS: 'jv_work_assignments_v1',
  CHAT_THREADS: 'jv_chat_threads_v1',
  SETTINGS: 'jv_admin_settings_v1',
};

const DEFAULT_CHAT_MESSAGES = [
  { id: 'm1', text: 'Hello! How can I help you today?', sender: 'other', time: '10:24 AM', type: 'text' },
  { id: 'm2', text: 'Please confirm today’s Marga and Margee standard rates.', sender: 'me', time: '10:26 AM', type: 'text' },
  { id: 'm3', text: 'Rates are updated. You can continue entering hens on the customer ledger.', sender: 'other', time: '10:27 AM', type: 'text' },
];

const AdminDataContext = createContext(null);

export function AdminDataProvider({ children }) {
  // Session authentication state - null means unauthenticated (shows login screen)
  const [currentUser, setCurrentUser] = useState(null);
  const [portalMode, setPortalMode] = useState('user'); // 'user' | 'admin'

  // Core reactive data stores
  const [customers, setCustomers] = useState(initialCustomers);
  const [rates, setRates] = useState(initialRates);
  const [staffUsers, setStaffUsers] = useState(initialStaffUsers);
  const [roles, setRoles] = useState(initialRoles);
  const [auditLogs, setAuditLogs] = useState(initialAuditLogs);
  const [adminProfile, setAdminProfile] = useState(initialAdminProfile);
  const [workAssignments, setWorkAssignments] = useState(initialWorkAssignments);
  const [chatThreads, setChatThreads] = useState({});

  useEffect(() => {
    let mounted = true;
    (async () => {
      try {
        const [savedTasks, savedChats, savedSettings] = await Promise.all([
          AsyncStorage.getItem(STORAGE_KEYS.WORK_ASSIGNMENTS),
          AsyncStorage.getItem(STORAGE_KEYS.CHAT_THREADS),
          AsyncStorage.getItem(STORAGE_KEYS.SETTINGS),
        ]);
        if (!mounted) return;
        if (savedTasks) setWorkAssignments(JSON.parse(savedTasks));
        if (savedChats) setChatThreads(JSON.parse(savedChats));
        if (savedSettings) setAdminProfile(prev => ({ ...prev, ...JSON.parse(savedSettings) }));
      } catch (e) {
        // Fallback silently to initial in-memory data
      }
    })();
    return () => {
      mounted = false;
    };
  }, []);

  // Global Toast notification state (Spec Section 20 & 21)
  const [toast, setToast] = useState({
    visible: false,
    message: '',
    type: 'success' // 'success' | 'warning' | 'error' | 'info'
  });

  const showToast = (message, type = 'success') => {
    setToast({ visible: true, message, type });
    setTimeout(() => {
      setToast(prev => ({ ...prev, visible: false }));
    }, 3200);
  };

  const hideToast = () => {
    setToast(prev => ({ ...prev, visible: false }));
  };

  // Helper to append audit logs
  const logAudit = (action, entity, summary, diff = null) => {
    const newEntry = {
      id: `aud-${Date.now().toString().slice(-5)}`,
      actor: currentUser ? currentUser.name : 'System Admin',
      actorRole: currentUser ? currentUser.role : 'Super Admin',
      action,
      entity,
      timestamp: 'Just now',
      summary,
      status: 'COMMITTED',
      diff
    };
    setAuditLogs(prev => [newEntry, ...prev]);
  };

  // ---------------- AUTH ACTIONS ----------------
  const login = (emailOrPhone, passwordOrOtp, authMode = 'password') => {
    const query = (emailOrPhone || '').trim().toLowerCase();
    const secret = String(passwordOrOtp || '').trim();
    if (!query || !secret) {
      showToast(
        authMode === 'otp' ? 'Please enter your phone and OTP code.' : 'Please enter valid credentials.',
        'error'
      );
      return false;
    }
    if (authMode === 'otp' && secret.length < 4) {
      showToast('Please enter a valid 4 to 6 digit OTP code.', 'error');
      return false;
    }
    const normalizedDigits = query.replace(/\D/g, '');
    const matched = staffUsers.find((u) => {
      const emailMatch = u.email && u.email.toLowerCase() === query;
      const phoneDigits = (u.phone || '').replace(/\D/g, '');
      const phoneMatch = normalizedDigits.length >= 6 && phoneDigits.endsWith(normalizedDigits);
      return emailMatch || phoneMatch;
    });

    if (!matched) {
      showToast('Invalid email or phone number.', 'error');
      return false;
    }
    if (matched.status === 'INACTIVE') {
      showToast('This account is inactive. Contact an Admin.', 'error');
      return false;
    }

    setCurrentUser(matched);
    showToast(`Welcome back, ${matched.name}!`, 'success');
    logAudit('LOGIN', 'Session', `Session started for ${matched.name} (${matched.role})`);
    return true;
  };

  const logout = () => {
    if (currentUser) {
      logAudit('LOGOUT', 'Admin Session', `Session closed for ${currentUser.name}`);
    }
    setCurrentUser(null);
    showToast('You have been logged out securely.', 'info');
  };

  // ---------------- CUSTOMER ACTIONS ----------------
  const addCustomer = (customerData) => {
    const cleanPhone = (customerData.phone || '').trim();
    const phoneDigits = cleanPhone.replace(/\D/g, '');
    const duplicate = customers.find(
      c => phoneDigits && (c.phone || '').replace(/\D/g, '') === phoneDigits
    );
    if (duplicate) {
      showToast(`Customer with phone ${cleanPhone} already exists (${duplicate.name}).`, 'warning');
      return null;
    }

    const newId = `cust-${Date.now().toString().slice(-4)}`;
    const newRecord = {
      id: newId,
      name: customerData.name.trim(),
      phone: cleanPhone,
      notes: customerData.notes?.trim() || '',
      createdAt: new Date().toISOString(),
      hens: [],
      payments: []
    };

    setCustomers(prev => [newRecord, ...prev]);
    logAudit('CREATE', 'Customer Ledger', `Created customer account for "${newRecord.name}"`);
    showToast(`Customer "${newRecord.name}" added successfully!`, 'success');
    return newRecord;
  };

  const updateCustomer = (customerId, updatedFields) => {
    setCustomers(prev =>
      prev.map(c => {
        if (c.id === customerId) {
          const updated = { ...c, ...updatedFields };
          logAudit('UPDATE', 'Customer Profile', `Updated contact details for "${updated.name}"`);
          return updated;
        }
        return c;
      })
    );
    showToast('Customer profile updated.', 'success');
  };

  const deleteCustomer = (customerId) => {
    const target = customers.find(c => c.id === customerId);
    if (!target) return;

    setCustomers(prev => prev.filter(c => c.id !== customerId));
    logAudit('DELETE', 'Customer Account', `Removed ledger for "${target.name}"`);
    showToast(`Customer "${target.name}" deleted.`, 'warning');
  };

  // ---------------- HEN ACTIONS ----------------
  const addHenToCustomer = (customerId, henData) => {
    const standardRate = henData.type === 'MARGA' ? rates.MARGA : rates.MARGEE;
    const newHen = {
      id: `h-${Date.now().toString().slice(-4)}`,
      henNumber: henData.henNumber || `H-${Math.floor(Math.random() * 900 + 100)}`,
      type: henData.type, // 'MARGA' | 'MARGEE'
      weight: parseFloat(henData.weight) || 0,
      rateApplied: standardRate,
      notes: henData.notes?.trim() || '',
      photoUri: henData.photoUri || null,
      createdAt: new Date().toISOString()
    };

    setCustomers(prev =>
      prev.map(c => {
        if (c.id === customerId) {
          return {
            ...c,
            hens: [newHen, ...c.hens]
          };
        }
        return c;
      })
    );

    const targetCustomer = customers.find(c => c.id === customerId);
    const amount = (newHen.weight * newHen.rateApplied).toFixed(2);
    logAudit(
      'CREATE',
      'Hen Entry',
      `Added ${newHen.type} (#${newHen.henNumber}, ${newHen.weight}kg @ ₹${newHen.rateApplied}) for ${targetCustomer?.name || 'Customer'}`
    );
    showToast(`Hen #${newHen.henNumber} (₹${amount}) added to ledger!`, 'success');
  };

  const addHensBatchToCustomer = (customerId, hensArray) => {
    if (!hensArray || hensArray.length === 0) return [];

    const totalExistingHens = customers.reduce((sum, c) => sum + (c.hens?.length || 0), 0);

    const createdHens = hensArray.map((h, idx) => {
      const seq = totalExistingHens + idx + 1;
      const henNumber = `HN-${String(seq).padStart(6, '0')}`;
      const type = h.type; // 'MARGA' or 'MARGEE'
      const weight = parseFloat(h.weight) || 0;
      const rateApplied = type === 'MARGA' ? rates.MARGA : rates.MARGEE;

      return {
        id: `h-${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 6)}`,
        henNumber,
        type,
        weight,
        rateApplied,
        photoUri: h.photoUri || null,
        notes: h.notes?.trim() || '',
        createdAt: new Date().toISOString()
      };
    });

    setCustomers(prev =>
      prev.map(c => {
        if (c.id === customerId) {
          return {
            ...c,
            hens: [...createdHens, ...(c.hens || [])]
          };
        }
        return c;
      })
    );

    const targetCustomer = customers.find(c => c.id === customerId);
    const margaCount = createdHens.filter(h => h.type === 'MARGA').length;
    const margeeCount = createdHens.filter(h => h.type === 'MARGEE').length;
    const batchTotalAmount = createdHens.reduce((sum, h) => sum + (h.weight * h.rateApplied), 0);

    logAudit(
      'CREATE',
      'Batch Hen Intake',
      `Recorded batch intake of ${createdHens.length} birds (${margaCount} Marga, ${margeeCount} Margee = ₹${batchTotalAmount.toFixed(2)}) for ${targetCustomer?.name || 'Customer'}`
    );
    showToast(`Saved ${createdHens.length} hens (₹${batchTotalAmount.toFixed(2)}) to ledger!`, 'success');
    return createdHens;
  };

  const deleteHenFromCustomer = (customerId, henId) => {
    let deletedHen = null;
    let customerName = '';

    setCustomers(prev =>
      prev.map(c => {
        if (c.id === customerId) {
          customerName = c.name;
          const found = c.hens.find(h => h.id === henId);
          if (found) deletedHen = found;
          return {
            ...c,
            hens: c.hens.filter(h => h.id !== henId)
          };
        }
        return c;
      })
    );

    if (deletedHen) {
      logAudit(
        'DELETE',
        'Hen Record',
        `Removed hen #${deletedHen.henNumber} (${deletedHen.weight}kg) from ${customerName}`,
        { before: deletedHen, after: null }
      );
      showToast(`Hen #${deletedHen.henNumber} removed. Totals recalculated.`, 'warning');
    }
  };

  // ---------------- PAYMENT ACTIONS ----------------
  const addPaymentToCustomer = (customerId, paymentData) => {
    const amount = parseFloat(paymentData.amount) || 0;
    if (amount <= 0) {
      showToast('Please enter a valid payment amount.', 'error');
      return false;
    }

    const newPayment = {
      id: `pay-${Date.now().toString().slice(-4)}`,
      amount,
      date: paymentData.date || new Date().toISOString().split('T')[0],
      method: paymentData.method || 'Cash',
      notes: paymentData.notes?.trim() || '',
      recordedAt: new Date().toISOString()
    };

    let custName = '';
    setCustomers(prev =>
      prev.map(c => {
        if (c.id === customerId) {
          custName = c.name;
          return {
            ...c,
            payments: [newPayment, ...c.payments]
          };
        }
        return c;
      })
    );

    logAudit(
      'CREATE',
      `Payment (${newPayment.method})`,
      `Collected ₹${amount.toLocaleString('en-IN')} from ${custName}`
    );
    showToast(`Payment of ₹${amount.toLocaleString('en-IN')} confirmed!`, 'success');
    return true;
  };

  // ---------------- RATES ACTIONS ----------------
  const updateStandardRates = (newRates) => {
    const role = currentUser?.role?.toLowerCase() || '';
    if (!currentUser || !role.includes('admin')) {
      showToast('Unauthorized: Only Admin can update standard Mandi rates.', 'error');
      return false;
    }

    const oldMarga = rates.MARGA;
    const oldMargee = rates.MARGEE;
    const updated = {
      MARGA: parseFloat(newRates.MARGA) || rates.MARGA,
      MARGEE: parseFloat(newRates.MARGEE) || rates.MARGEE,
      lastUpdated: 'Just now',
      updatedBy: `${currentUser?.name || 'Admin'} (${currentUser?.role || 'Admin'})`
    };

    setRates(updated);
    logAudit(
      'UPDATE',
      'Mandi Rates',
      `Updated standard rates: Marga ₹${updated.MARGA}/kg, Margee ₹${updated.MARGEE}/kg`,
      {
        before: { Marga: `₹${oldMarga}/kg`, Margee: `₹${oldMargee}/kg` },
        after: { Marga: `₹${updated.MARGA}/kg`, Margee: `₹${updated.MARGEE}/kg` }
      }
    );
    showToast('Daily Mandi Rates updated successfully!', 'success');
    return true;
  };

  // ---------------- STAFF USER ACTIONS ----------------
  const addStaffUser = (userData) => {
    const newUser = {
      id: `usr-${Date.now().toString().slice(-3)}`,
      name: userData.name.trim(),
      email: userData.email.trim(),
      phone: userData.phone.trim(),
      role: userData.role || 'Field Operator',
      status: userData.status || 'ACTIVE',
      avatar: userData.name.split(' ').map(n => n[0]).join('').toUpperCase().slice(0, 2),
      joinedDate: 'Today',
      permissionsCount: userData.role === 'Super Admin' ? 24 : userData.role === 'Farm Manager' ? 18 : 11
    };

    setStaffUsers(prev => [newUser, ...prev]);
    logAudit('CREATE', 'Staff Account', `Created staff profile for "${newUser.name}" (${newUser.role})`);
    showToast(`Staff member "${newUser.name}" registered!`, 'success');
    return newUser;
  };

  const updateStaffUser = (userId, updatedFields) => {
    setStaffUsers(prev =>
      prev.map(u => {
        if (u.id === userId) {
          const updated = { ...u, ...updatedFields };
          logAudit('UPDATE', 'Staff Profile', `Updated profile for "${updated.name}"`);
          return updated;
        }
        return u;
      })
    );
    showToast('Staff user profile updated.', 'success');
  };

  const toggleStaffStatus = (userId) => {
    setStaffUsers(prev =>
      prev.map(u => {
        if (u.id === userId) {
          const nextStatus = u.status === 'ACTIVE' ? 'INACTIVE' : 'ACTIVE';
          logAudit('UPDATE', 'User Status', `Changed ${u.name} status to ${nextStatus}`);
          showToast(`${u.name} is now ${nextStatus}`, nextStatus === 'ACTIVE' ? 'success' : 'warning');
          return { ...u, status: nextStatus };
        }
        return u;
      })
    );
  };

  const deleteStaffUser = (userId) => {
    const target = staffUsers.find(u => u.id === userId);
    if (!target) return;
    if (currentUser && target.id === currentUser.id) {
      showToast('You cannot delete the currently signed-in account.', 'warning');
      return;
    }
    if (target.role === 'Super Admin') {
      showToast('Super Admin accounts cannot be deleted.', 'warning');
      return;
    }
    setStaffUsers(prev => prev.filter(u => u.id !== userId));
    logAudit('DELETE', 'Staff Account', `Removed staff account "${target.name}"`);
    showToast(`Staff member "${target.name}" removed.`, 'warning');
  };

  // ---------------- ROLES & PERMISSIONS ----------------
  const updateRolePermissions = (roleId, groupOrPermissions, permId, nextEnabled) => {
    setRoles(prev =>
      prev.map(r => {
        if (r.id === roleId) {
          let updatedPermissions;
          if (typeof groupOrPermissions === 'string' && permId !== undefined) {
            const groupList = r.permissions?.[groupOrPermissions] || [];
            updatedPermissions = {
              ...r.permissions,
              [groupOrPermissions]: groupList.map(p =>
                p.id === permId ? { ...p, enabled: Boolean(nextEnabled) } : p
              ),
            };
          } else {
            updatedPermissions = groupOrPermissions;
          }
          const updated = { ...r, permissions: updatedPermissions };
          logAudit('SECURITY', 'Role Permissions', `Modified access policy for "${r.name}"`);
          return updated;
        }
        return r;
      })
    );
    showToast('Role permissions updated & active.', 'success');
  };

  // ---------------- SETTINGS ----------------
  const updateSettings = (partialSettings) => {
    setAdminProfile(prev => {
      const next = { ...prev, ...partialSettings };
      AsyncStorage.setItem(STORAGE_KEYS.SETTINGS, JSON.stringify(partialSettings)).catch(() => {});
      return next;
    });
    logAudit('UPDATE', 'System Settings', `Updated preferences: ${Object.keys(partialSettings).join(', ')}`);
    showToast('Preferences saved.', 'success');
  };

  // ---------------- WORK ASSIGNMENTS / TASKS ----------------
  const addWorkAssignment = (taskData) => {
    const assignee = staffUsers.find(u => u.id === taskData.assignedToId);
    const newTask = {
      id: `task-${Date.now().toString().slice(-5)}`,
      title: (taskData.title || '').trim(),
      description: (taskData.description || '').trim(),
      category: taskData.category || 'Farm Operations',
      priority: taskData.priority || 'MEDIUM',
      status: 'PENDING',
      assignedToId: taskData.assignedToId || assignee?.id || null,
      assignedToName: assignee?.name || taskData.assignedToName || 'Unassigned',
      assignedBy: currentUser?.name || 'Admin',
      dueDate: taskData.dueDate?.trim() || 'Today',
      createdAt: new Date().toISOString(),
    };
    setWorkAssignments(prev => {
      const next = [newTask, ...prev];
      AsyncStorage.setItem(STORAGE_KEYS.WORK_ASSIGNMENTS, JSON.stringify(next)).catch(() => {});
      return next;
    });
    logAudit('CREATE', 'Work Assignment', `Assigned "${newTask.title}" to ${newTask.assignedToName}`);
    showToast(`Task assigned to ${newTask.assignedToName}`, 'success');
    return newTask;
  };

  const updateWorkAssignmentStatus = (taskId, nextStatus) => {
    let taskTitle = '';
    setWorkAssignments(prev => {
      const next = prev.map(t => {
        if (t.id === taskId) {
          taskTitle = t.title;
          return { ...t, status: nextStatus, updatedAt: new Date().toISOString() };
        }
        return t;
      });
      AsyncStorage.setItem(STORAGE_KEYS.WORK_ASSIGNMENTS, JSON.stringify(next)).catch(() => {});
      return next;
    });
    if (taskTitle) {
      logAudit('UPDATE', 'Work Assignment', `Marked "${taskTitle}" as ${nextStatus}`);
      showToast(`Task marked ${nextStatus.replace('_', ' ')}`, 'success');
    }
  };

  const deleteWorkAssignment = (taskId) => {
    setWorkAssignments(prev => {
      const next = prev.filter(t => t.id !== taskId);
      AsyncStorage.setItem(STORAGE_KEYS.WORK_ASSIGNMENTS, JSON.stringify(next)).catch(() => {});
      return next;
    });
    showToast('Task removed.', 'warning');
  };

  // ---------------- PERSISTENT CHAT ----------------
  const getChatMessages = (threadKey = 'default') => {
    return chatThreads[threadKey] || DEFAULT_CHAT_MESSAGES;
  };

  const sendChatMessage = (threadKey = 'default', messageObj) => {
    setChatThreads(prev => {
      const existing = prev[threadKey] || DEFAULT_CHAT_MESSAGES;
      const next = {
        ...prev,
        [threadKey]: [...existing, messageObj],
      };
      AsyncStorage.setItem(STORAGE_KEYS.CHAT_THREADS, JSON.stringify(next)).catch(() => {});
      return next;
    });
  };

  // ---------------- METRICS (DYNAMIC AGGREGATION) ----------------
  const systemMetrics = useMemo(() => {
    let totalHens = 0;
    let totalWeight = 0;
    let totalBilled = 0;
    let totalPaid = 0;
    let totalOutstanding = 0;
    let dueCustomersCount = 0;
    const allHens = [];
    const allPayments = [];

    customers.forEach(customer => {
      const {
        totalHens: hCount,
        totalWeight: wKg,
        customerTotal: billed,
        totalPaid: paid,
        payableAmount: due
      } = calculateCustomerFinancials(customer);

      totalHens += hCount;
      totalWeight += wKg;
      totalBilled += billed;
      totalPaid += paid;
      totalOutstanding += due;
      if (due > 0) dueCustomersCount++;

      if (customer.hens && Array.isArray(customer.hens)) {
        customer.hens.forEach(h => {
          allHens.push({
            ...h,
            totalPrice: Math.round((parseFloat(h.weight || 0) * parseFloat(h.rateApplied || 0)) * 100) / 100,
            customerId: customer.id,
            customerName: customer.name
          });
        });
      }

      if (customer.payments && Array.isArray(customer.payments)) {
        customer.payments.forEach(p => {
          allPayments.push({
            ...p,
            customerId: customer.id,
            customerName: customer.name
          });
        });
      }
    });

    return {
      totalCustomers: customers.length,
      dueCustomersCount,
      totalHens,
      totalWeight: totalWeight.toFixed(2),
      totalWeightKg: totalWeight,
      grossBill: totalBilled,
      totalBilled,
      totalPaid,
      totalPayable: totalOutstanding,
      totalOutstanding,
      allHens,
      allPayments,
      recentPayments: allPayments.slice(0, 5),
      totalStaff: staffUsers.length,
      activeStaff: staffUsers.filter(u => u.status === 'ACTIVE').length,
      activeStaffCount: staffUsers.filter(u => u.status === 'ACTIVE').length,
      auditLogCount: auditLogs.length,
      pendingTasksCount: workAssignments.filter(t => t.status !== 'COMPLETED').length,
    };
  }, [customers, staffUsers, auditLogs, workAssignments]);

  const isAdminUser = useMemo(() => {
    const role = (currentUser?.role || '').toLowerCase();
    return role.includes('admin') || role.includes('manager');
  }, [currentUser]);

  return (
    <AdminDataContext.Provider
      value={{
        currentUser,
        isAdminUser,
        portalMode,
        setPortalMode,
        login,
        logout,
        customers,
        addCustomer,
        updateCustomer,
        deleteCustomer,
        addHenToCustomer,
        addHensBatchToCustomer,
        deleteHenFromCustomer,
        addPaymentToCustomer,
        rates,
        updateStandardRates,
        staffUsers,
        addStaffUser,
        updateStaffUser,
        toggleStaffStatus,
        deleteStaffUser,
        roles,
        updateRolePermissions,
        auditLogs,
        adminProfile,
        updateSettings,
        workAssignments,
        addWorkAssignment,
        updateWorkAssignmentStatus,
        deleteWorkAssignment,
        chatThreads,
        getChatMessages,
        sendChatMessage,
        systemMetrics,
        toast,
        showToast,
        hideToast,
      }}
    >
      {children}
    </AdminDataContext.Provider>
  );
}

export function useAdminData() {
  const context = useContext(AdminDataContext);
  if (!context) {
    throw new Error('useAdminData must be used within an AdminDataProvider');
  }
  return context;
}

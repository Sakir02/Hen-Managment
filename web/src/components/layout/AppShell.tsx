import React from 'react';
import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import {
  LayoutDashboard,
  Package,
  Users,
  ShoppingBag,
  MessageSquare,
  UserCircle,
  Shield,
  Send,
  Tag,
  LogOut,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';

export const AppShell: React.FC = () => {
  const { user, isAdmin, logout } = useAuth();
  const navigate = useNavigate();

  const handleLogout = async () => {
    await logout();
    navigate('/login');
  };

  const navItems = [
    { to: '/dashboard', label: 'Dashboard', icon: LayoutDashboard, show: true },
    { to: '/batches', label: 'Batches', icon: Package, show: true },
    { to: '/customers', label: 'Customers', icon: Users, show: isAdmin },
    { to: '/purchases', label: 'Purchases', icon: ShoppingBag, show: isAdmin },
    { to: '/rates', label: 'Hen Rates', icon: Tag, show: isAdmin },
    { to: '/whatsapp-logs', label: 'WhatsApp Logs', icon: Send, show: isAdmin },
    { to: '/users', label: 'Staff & Access', icon: Shield, show: isAdmin },
    { to: '/chats', label: 'Chats', icon: MessageSquare, show: true },
    { to: '/profile', label: 'Profile', icon: UserCircle, show: true },
  ].filter((item) => item.show);

  return (
    <div style={{ display: 'flex', minHeight: '100vh', backgroundColor: 'var(--color-bg)' }}>
      <aside
        style={{
          width: 240,
          backgroundColor: 'var(--color-surface)',
          borderRight: '1px solid var(--color-border)',
          display: 'flex',
          flexDirection: 'column',
          padding: '20px 14px',
        }}
      >
        <div style={{ padding: '4px 10px 20px', borderBottom: '1px solid var(--color-border)', marginBottom: 16 }}>
          <div style={{ fontWeight: 800, fontSize: 17, color: 'var(--color-primary)' }}>Hen Business</div>
          <div style={{ fontSize: 12, color: 'var(--color-text-muted)', marginTop: 2 }}>
            {isAdmin ? 'Admin Portal' : 'Cutting Staff Portal'}
          </div>
        </div>

        <nav style={{ display: 'flex', flexDirection: 'column', gap: 4, flex: 1 }}>
          {navItems.map(({ to, label, icon: Icon }) => (
            <NavLink
              key={to}
              to={to}
              style={({ isActive }) => ({
                display: 'flex',
                alignItems: 'center',
                gap: 10,
                padding: '10px 12px',
                borderRadius: 'var(--radius-sm)',
                fontSize: 14,
                fontWeight: 600,
                textDecoration: 'none',
                backgroundColor: isActive ? 'var(--color-primary)' : 'transparent',
                color: isActive ? '#FFFFFF' : 'var(--color-text)',
              })}
            >
              <Icon size={18} />
              <span>{label}</span>
            </NavLink>
          ))}
        </nav>

        <div style={{ borderTop: '1px solid var(--color-border)', paddingTop: 14 }}>
          <div style={{ fontSize: 13, fontWeight: 600, marginBottom: 2 }}>{user?.full_name}</div>
          <div style={{ fontSize: 12, color: 'var(--color-text-muted)', marginBottom: 10 }}>
            Role: {user?.role}
          </div>
          <button type="button" className="btn btn-outline" style={{ width: '100%' }} onClick={handleLogout}>
            <LogOut size={16} />
            Logout
          </button>
        </div>
      </aside>

      <main style={{ flex: 1, padding: '28px 32px', maxWidth: 1280 }}>
        <Outlet />
      </main>
    </div>
  );
};

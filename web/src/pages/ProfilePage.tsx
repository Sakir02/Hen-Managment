import React, { useState } from 'react';
import { authApi } from '../api/endpoints';
import { useAuth } from '../context/AuthContext';
import { ErrorBanner } from '../components/ui/StateViews';

export const ProfilePage: React.FC = () => {
  const { user, logout } = useAuth();
  const [oldPassword, setOldPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const handlePasswordChange = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccess(null);
    setSaving(true);
    try {
      await authApi.changePassword(oldPassword, newPassword);
      setOldPassword('');
      setNewPassword('');
      setSuccess('Password updated successfully.');
    } catch {
      setError('Failed to update password. Check your current password.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div style={{ maxWidth: 560 }}>
      <h1 style={{ margin: '0 0 20px', fontSize: 24 }}>Profile</h1>

      <div className="card" style={{ marginBottom: 20 }}>
        <div style={{ display: 'grid', gap: 10 }}>
          <div><strong>Full Name:</strong> {user?.full_name}</div>
          <div><strong>Username:</strong> {user?.username}</div>
          <div><strong>Phone:</strong> {user?.phone}</div>
          <div><strong>Role:</strong> <span className="badge badge-primary">{user?.role}</span></div>
        </div>
      </div>

      <div className="card">
        <h2 style={{ margin: '0 0 14px', fontSize: 17 }}>Change Password</h2>
        <ErrorBanner message={error} />
        {success && <div className="alert-success" style={{ marginBottom: 14 }}>{success}</div>}

        <form onSubmit={handlePasswordChange} style={{ display: 'grid', gap: 12 }}>
          <div>
            <label className="label">Current Password</label>
            <input type="password" className="input" value={oldPassword} onChange={(e) => setOldPassword(e.target.value)} required />
          </div>
          <div>
            <label className="label">New Password</label>
            <input type="password" className="input" value={newPassword} onChange={(e) => setNewPassword(e.target.value)} required minLength={6} />
          </div>
          <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: 6 }}>
            <button type="button" className="btn btn-outline" onClick={() => void logout()}>Logout</button>
            <button type="submit" className="btn btn-primary" disabled={saving}>
              {saving ? 'Updating...' : 'Update Password'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

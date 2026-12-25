import React, { useCallback, useEffect, useState } from 'react';
import { Eye, KeyRound, Plus, UserCheck, UserX, Edit2 } from 'lucide-react';
import { usersApi } from '../api/endpoints';
import { EmptyState, ErrorBanner, LoadingState } from '../components/ui/StateViews';
import type { User } from '../types';

export const UsersPage: React.FC = () => {
  const [users, setUsers] = useState<User[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'ACTIVE' | 'INACTIVE' | ''>('');

  // Create Modal
  const [showCreate, setShowCreate] = useState(false);
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [genTempPw, setGenTempPw] = useState(false);
  const [photoFile, setPhotoFile] = useState<File | null>(null);
  const [submitting, setSubmitting] = useState(false);

  // Detail / Edit / Reset Password Modals
  const [detailUser, setDetailUser] = useState<User | null>(null);
  const [editUser, setEditUser] = useState<User | null>(null);
  const [editName, setEditName] = useState('');
  const [editPhone, setEditPhone] = useState('');
  const [editUsername, setEditUsername] = useState('');
  const [editPhoto, setEditPhoto] = useState<File | null>(null);

  const [resetUser, setResetUser] = useState<User | null>(null);
  const [resetPw, setResetPw] = useState('');
  const [resetGenTemp, setResetGenTemp] = useState(false);

  const loadUsers = useCallback(async () => {
    setLoading(true);
    try {
      const res = await usersApi.list({
        search: search.trim() || undefined,
        status: statusFilter || undefined,
      });
      setUsers(res.data.results);
    } catch {
      setError('Failed to load users.');
    } finally {
      setLoading(false);
    }
  }, [search, statusFilter]);

  useEffect(() => {
    void loadUsers();
  }, [loadUsers]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccessMsg(null);
    setSubmitting(true);
    try {
      const fd = new FormData();
      fd.append('full_name', fullName.trim());
      fd.append('phone', phone.trim());
      fd.append('username', username.trim());
      if (genTempPw) {
        fd.append('generate_temp_password', 'true');
      } else {
        fd.append('password', password);
      }
      if (photoFile) {
        fd.append('profile_photo', photoFile);
      }
      const { data } = await usersApi.create(fd);
      setShowCreate(false);
      setFullName('');
      setPhone('');
      setUsername('');
      setPassword('');
      setGenTempPw(false);
      setPhotoFile(null);
      setSuccessMsg(
        data.temporary_password
          ? `User "${data.full_name}" created! Temporary password: ${data.temporary_password}`
          : `User "${data.full_name}" created successfully and is ready to log in.`
      );
      await loadUsers();
    } catch (err: unknown) {
      const errData = (err as { response?: { data?: Record<string, unknown> } })?.response?.data;
      setError(errData ? JSON.stringify(errData) : 'Could not create user.');
    } finally {
      setSubmitting(false);
    }
  };

  const openDetail = async (id: number) => {
    setError(null);
    try {
      const { data } = await usersApi.get(id);
      setDetailUser(data);
    } catch {
      setError('Could not load user details.');
    }
  };

  const openEdit = (u: User) => {
    setEditUser(u);
    setEditName(u.full_name);
    setEditPhone(u.phone);
    setEditUsername(u.username);
    setEditPhoto(null);
  };

  const handleEditSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editUser) return;
    setError(null);
    setSuccessMsg(null);
    setSubmitting(true);
    try {
      const fd = new FormData();
      fd.append('full_name', editName.trim());
      fd.append('phone', editPhone.trim());
      fd.append('username', editUsername.trim());
      if (editPhoto) fd.append('profile_photo', editPhoto);
      await usersApi.update(editUser.id, fd);
      setEditUser(null);
      setSuccessMsg('User details updated.');
      await loadUsers();
    } catch {
      setError('Could not update user. Ensure username and phone are valid and unique.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleToggleActive = async (u: User) => {
    const action = u.is_active ? 'deactivate' : 'activate';
    if (!window.confirm(`Are you sure you want to ${action} ${u.full_name}?`)) return;
    setError(null);
    setSuccessMsg(null);
    try {
      await usersApi.update(u.id, { is_active: !u.is_active });
      setSuccessMsg(`User "${u.full_name}" ${u.is_active ? 'deactivated' : 'activated'}.`);
      await loadUsers();
    } catch {
      setError('Could not update account status.');
    }
  };

  const handleResetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!resetUser) return;
    setError(null);
    setSuccessMsg(null);
    setSubmitting(true);
    try {
      const { data } = await usersApi.resetPassword(resetUser.id, {
        new_password: resetGenTemp ? undefined : resetPw,
        generate_temp_password: resetGenTemp,
      });
      setResetUser(null);
      setResetPw('');
      setResetGenTemp(false);
      setSuccessMsg(
        data.temporary_password
          ? `Password reset for ${resetUser.full_name}. Temporary password: ${data.temporary_password}`
          : `Password reset successfully for ${resetUser.full_name}.`
      );
    } catch {
      setError('Could not reset password. Ensure password is at least 6 characters.');
    } finally {
      setSubmitting(false);
    }
  };

  const togglePerm = async (u: User, field: 'can_view_customer_phone' | 'can_view_rates') => {
    await usersApi.update(u.id, { [field]: !u[field] });
    await loadUsers();
  };

  return (
    <div>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20 }}>
        <div>
          <h1 style={{ margin: 0, fontSize: 24 }}>User Management</h1>
          <p style={{ margin: '4px 0 0', fontSize: 14, color: 'var(--color-text-muted)' }}>
            Create and manage cutting-staff accounts, access, and passwords.
          </p>
        </div>
        <button type="button" className="btn btn-primary" onClick={() => setShowCreate(true)}>
          <Plus size={16} /> Create User
        </button>
      </div>

      <ErrorBanner message={error} />
      {successMsg && <div className="alert-success" style={{ marginBottom: 16 }}>{successMsg}</div>}

      <div style={{ display: 'flex', gap: 12, marginBottom: 16, flexWrap: 'wrap' }}>
        <input
          className="input"
          style={{ maxWidth: 320 }}
          placeholder="Search by name, mobile, or username..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
        <select
          className="select"
          style={{ maxWidth: 180 }}
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value as typeof statusFilter)}
        >
          <option value="">All Statuses</option>
          <option value="ACTIVE">Active Only</option>
          <option value="INACTIVE">Inactive Only</option>
        </select>
      </div>

      {loading ? (
        <LoadingState label="Loading users..." />
      ) : users.length === 0 ? (
        <EmptyState title="No users found" description="Create a cutting-person account or adjust your filters." />
      ) : (
        <div className="card table-wrap">
          <table>
            <thead>
              <tr>
                <th>User</th>
                <th>Mobile</th>
                <th>Username</th>
                <th>Role</th>
                <th>Status</th>
                <th>Batches</th>
                <th>Phone / Rates Access</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {users.map((u) => (
                <tr key={u.id}>
                  <td>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                      {u.profile_photo ? (
                        <img
                          src={u.profile_photo}
                          alt={u.full_name}
                          style={{ width: 34, height: 34, borderRadius: '50%', objectFit: 'cover' }}
                        />
                      ) : (
                        <div
                          style={{
                            width: 34,
                            height: 34,
                            borderRadius: '50%',
                            backgroundColor: 'var(--color-primary)',
                            color: '#FFFFFF',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            fontWeight: 700,
                            fontSize: 13,
                          }}
                        >
                          {u.full_name.slice(0, 1).toUpperCase()}
                        </div>
                      )}
                      <span style={{ fontWeight: 600 }}>{u.full_name}</span>
                    </div>
                  </td>
                  <td>{u.phone}</td>
                  <td>{u.username}</td>
                  <td>
                    <span className={u.role === 'ADMIN' ? 'badge badge-primary' : 'badge badge-secondary'}>
                      {u.role === 'USER' ? 'Cutting Person' : 'Admin'}
                    </span>
                  </td>
                  <td>
                    <span className={u.is_active ? 'badge badge-secondary' : 'badge badge-danger'}>
                      {u.is_active ? 'Active' : 'Inactive'}
                    </span>
                  </td>
                  <td>{u.assigned_batch_count ?? 0}</td>
                  <td>
                    {u.role === 'USER' ? (
                      <div style={{ display: 'flex', gap: 10, fontSize: 12 }}>
                        <label style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                          <input
                            type="checkbox"
                            checked={u.can_view_customer_phone}
                            onChange={() => void togglePerm(u, 'can_view_customer_phone')}
                          />
                          Phone
                        </label>
                        <label style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                          <input
                            type="checkbox"
                            checked={u.can_view_rates}
                            onChange={() => void togglePerm(u, 'can_view_rates')}
                          />
                          Rates
                        </label>
                      </div>
                    ) : (
                      'Full'
                    )}
                  </td>
                  <td>
                    <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                      <button type="button" className="btn btn-outline" style={{ padding: '4px 8px', fontSize: 12 }} onClick={() => void openDetail(u.id)} title="View details">
                        <Eye size={13} />
                      </button>
                      <button type="button" className="btn btn-outline" style={{ padding: '4px 8px', fontSize: 12 }} onClick={() => openEdit(u)} title="Edit user">
                        <Edit2 size={13} />
                      </button>
                      <button type="button" className="btn btn-outline" style={{ padding: '4px 8px', fontSize: 12 }} onClick={() => setResetUser(u)} title="Reset password">
                        <KeyRound size={13} />
                      </button>
                      {u.role !== 'ADMIN' && (
                        <button
                          type="button"
                          className="btn btn-outline"
                          style={{
                            padding: '4px 8px',
                            fontSize: 12,
                            color: u.is_active ? 'var(--color-danger)' : 'var(--color-secondary)',
                          }}
                          onClick={() => void handleToggleActive(u)}
                          title={u.is_active ? 'Deactivate' : 'Activate'}
                        >
                          {u.is_active ? <UserX size={13} /> : <UserCheck size={13} />}
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Create User Modal */}
      {showCreate && (
        <div style={{ position: 'fixed', inset: 0, backgroundColor: 'rgba(15,23,42,0.45)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 16, zIndex: 50 }}>
          <div className="card" style={{ width: '100%', maxWidth: 480 }}>
            <h2 style={{ margin: '0 0 14px', fontSize: 18 }}>Create Cutting Person</h2>
            <form onSubmit={handleCreate} style={{ display: 'grid', gap: 12 }}>
              <div>
                <label className="label">Full Name *</label>
                <input className="input" value={fullName} onChange={(e) => setFullName(e.target.value)} required />
              </div>
              <div>
                <label className="label">Mobile Number *</label>
                <input className="input" placeholder="+919876543210" value={phone} onChange={(e) => setPhone(e.target.value)} required />
              </div>
              <div>
                <label className="label">Username *</label>
                <input className="input" value={username} onChange={(e) => setUsername(e.target.value)} required />
              </div>
              <div>
                <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13, fontWeight: 600, marginBottom: 6 }}>
                  <input type="checkbox" checked={genTempPw} onChange={(e) => setGenTempPw(e.target.checked)} />
                  Auto-generate secure temporary password
                </label>
                {!genTempPw && (
                  <>
                    <label className="label">Password *</label>
                    <input type="password" className="input" minLength={6} value={password} onChange={(e) => setPassword(e.target.value)} required />
                  </>
                )}
              </div>
              <div>
                <label className="label">Profile Photo (Optional)</label>
                <input type="file" accept="image/*" className="input" onChange={(e) => setPhotoFile(e.target.files?.[0] || null)} />
              </div>
              <div style={{ fontSize: 12, color: 'var(--color-text-muted)' }}>
                Role: <strong>User (Cutting Person)</strong> • Account Status: <strong>Active</strong>
              </div>
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
                <button type="button" className="btn btn-outline" onClick={() => setShowCreate(false)}>Cancel</button>
                <button type="submit" className="btn btn-primary" disabled={submitting}>
                  {submitting ? 'Creating...' : 'Create User'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Edit User Modal */}
      {editUser && (
        <div style={{ position: 'fixed', inset: 0, backgroundColor: 'rgba(15,23,42,0.45)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 16, zIndex: 50 }}>
          <div className="card" style={{ width: '100%', maxWidth: 460 }}>
            <h2 style={{ margin: '0 0 14px', fontSize: 18 }}>Edit User — {editUser.full_name}</h2>
            <form onSubmit={handleEditSave} style={{ display: 'grid', gap: 12 }}>
              <div>
                <label className="label">Full Name *</label>
                <input className="input" value={editName} onChange={(e) => setEditName(e.target.value)} required />
              </div>
              <div>
                <label className="label">Mobile Number *</label>
                <input className="input" value={editPhone} onChange={(e) => setEditPhone(e.target.value)} required />
              </div>
              <div>
                <label className="label">Username *</label>
                <input className="input" value={editUsername} onChange={(e) => setEditUsername(e.target.value)} required />
              </div>
              <div>
                <label className="label">Update Profile Photo (Optional)</label>
                <input type="file" accept="image/*" className="input" onChange={(e) => setEditPhoto(e.target.files?.[0] || null)} />
              </div>
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
                <button type="button" className="btn btn-outline" onClick={() => setEditUser(null)}>Cancel</button>
                <button type="submit" className="btn btn-primary" disabled={submitting}>Save Changes</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Reset Password Modal */}
      {resetUser && (
        <div style={{ position: 'fixed', inset: 0, backgroundColor: 'rgba(15,23,42,0.45)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 16, zIndex: 50 }}>
          <div className="card" style={{ width: '100%', maxWidth: 420 }}>
            <h2 style={{ margin: '0 0 14px', fontSize: 18 }}>Reset Password — {resetUser.full_name}</h2>
            <form onSubmit={handleResetPassword} style={{ display: 'grid', gap: 12 }}>
              <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13, fontWeight: 600 }}>
                <input type="checkbox" checked={resetGenTemp} onChange={(e) => setResetGenTemp(e.target.checked)} />
                Generate temporary password
              </label>
              {!resetGenTemp && (
                <div>
                  <label className="label">New Password *</label>
                  <input type="password" className="input" minLength={6} value={resetPw} onChange={(e) => setResetPw(e.target.value)} required />
                </div>
              )}
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
                <button type="button" className="btn btn-outline" onClick={() => setResetUser(null)}>Cancel</button>
                <button type="submit" className="btn btn-primary" disabled={submitting}>Reset Password</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* User Details & Activity Modal */}
      {detailUser && (
        <div style={{ position: 'fixed', inset: 0, backgroundColor: 'rgba(15,23,42,0.45)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 16, zIndex: 50 }}>
          <div className="card" style={{ width: '100%', maxWidth: 580, maxHeight: '88vh', overflowY: 'auto' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
              <h2 style={{ margin: 0, fontSize: 18 }}>User Details & Activity</h2>
              <button type="button" className="btn btn-outline" onClick={() => setDetailUser(null)}>Close</button>
            </div>
            <div style={{ display: 'grid', gap: 6, marginBottom: 16, fontSize: 14 }}>
              <div><strong>Name:</strong> {detailUser.full_name}</div>
              <div><strong>Username:</strong> {detailUser.username}</div>
              <div><strong>Mobile:</strong> {detailUser.phone}</div>
              <div><strong>Status:</strong> {detailUser.is_active ? 'Active' : 'Inactive'}</div>
              <div><strong>Total Assigned Batches:</strong> {detailUser.assigned_batch_count ?? 0}</div>
            </div>
            <h3 style={{ margin: '0 0 8px', fontSize: 15 }}>Assigned Batches</h3>
            {!detailUser.assigned_batches?.length ? (
              <p style={{ fontSize: 13, color: 'var(--color-text-muted)' }}>No batches assigned yet.</p>
            ) : (
              <table>
                <thead>
                  <tr>
                    <th>Batch</th>
                    <th>Date</th>
                    <th>Customer</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {detailUser.assigned_batches.map((b) => (
                    <tr key={b.id}>
                      <td>{b.batch_code}</td>
                      <td>{b.batch_date}</td>
                      <td>{b.customer_name}</td>
                      <td><span className="badge badge-primary">{b.status}</span></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </div>
      )}
    </div>
  );
};

import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Edit2, Plus, UserPlus } from 'lucide-react';
import { assignmentsApi, customersApi, usersApi } from '../api/endpoints';
import { EmptyState, ErrorBanner, LoadingState } from '../components/ui/StateViews';
import type { Customer, PreferenceType, User } from '../types';

export const CustomersPage: React.FC = () => {
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [staff, setStaff] = useState<User[]>([]);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);

  const [name, setName] = useState('');
  const [whatsapp, setWhatsapp] = useState('');
  const [address, setAddress] = useState('');
  const [preference, setPreference] = useState<PreferenceType>('BOTH');
  const [newAssignUserId, setNewAssignUserId] = useState('');

  const [assignCustomer, setAssignCustomer] = useState<Customer | null>(null);
  const [assignUserId, setAssignUserId] = useState('');

  const loadCustomers = async (q?: string) => {
    setLoading(true);
    try {
      const res = await customersApi.list(q);
      setCustomers(res.data.results);
    } catch {
      setError('Failed to load customers.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadCustomers();
    void usersApi.list({ status: 'ACTIVE', role: 'USER' }).then((r) => setStaff(r.data.results));
  }, []);

  const resetForm = () => {
    setEditingId(null);
    setName('');
    setWhatsapp('');
    setAddress('');
    setPreference('BOTH');
    setNewAssignUserId(staff[0] ? String(staff[0].id) : '');
    setShowForm(false);
  };

  const startEdit = (c: Customer) => {
    setEditingId(c.id);
    setName(c.name);
    setWhatsapp(c.whatsapp_number || '');
    setAddress(c.address || '');
    setPreference(c.preference);
    setShowForm(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccess(null);
    try {
      if (editingId) {
        await customersApi.update(editingId, { name, whatsapp_number: whatsapp, address, preference });
        setSuccess('Customer updated.');
      } else {
        const res = await customersApi.create({ name, whatsapp_number: whatsapp, address, preference });
        if (newAssignUserId && res.data?.id) {
          await assignmentsApi.assign(res.data.id, Number(newAssignUserId));
          setSuccess('Customer added and assigned to cutting staff.');
        } else {
          setSuccess('Customer added.');
        }
      }
      resetForm();
      await loadCustomers(search);
    } catch {
      setError('Failed to save customer. Check WhatsApp number format (e.g. +919876543210).');
    }
  };

  const handleAssign = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!assignCustomer || !assignUserId) return;
    setError(null);
    setSuccess(null);
    try {
      await assignmentsApi.assign(assignCustomer.id, Number(assignUserId));
      setSuccess(`Assigned ${assignCustomer.name} to cutting staff.`);
      setAssignCustomer(null);
      setAssignUserId('');
    } catch {
      setError('Could not assign customer.');
    }
  };

  return (
    <div>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20 }}>
        <h1 style={{ margin: 0, fontSize: 24 }}>Customers</h1>
        <button
          type="button"
          className="btn btn-primary"
          onClick={() => {
            resetForm();
            setShowForm(true);
          }}
        >
          <Plus size={16} /> Add Customer
        </button>
      </div>

      <ErrorBanner message={error} />
      {success && <div className="alert-success" style={{ marginBottom: 16 }}>{success}</div>}

      {showForm && (
        <form onSubmit={handleSubmit} className="card" style={{ marginBottom: 20, display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: 12 }}>
          <div>
            <label className="label">Customer Name *</label>
            <input className="input" value={name} onChange={(e) => setName(e.target.value)} required />
          </div>
          <div>
            <label className="label">WhatsApp Number *</label>
            <input className="input" placeholder="+919876543210" value={whatsapp} onChange={(e) => setWhatsapp(e.target.value)} required />
          </div>
          <div>
            <label className="label">Preference</label>
            <select className="select" value={preference} onChange={(e) => setPreference(e.target.value as PreferenceType)}>
              <option value="BOTH">Both</option>
              <option value="MARGA">Marga</option>
              <option value="MARGEE">Margee</option>
            </select>
          </div>
          <div>
            <label className="label">Address (Optional)</label>
            <input className="input" value={address} onChange={(e) => setAddress(e.target.value)} />
          </div>
          {!editingId && staff.length > 0 && (
            <div>
              <label className="label">Assign Cutting Staff</label>
              <select
                className="select"
                value={newAssignUserId}
                onChange={(e) => setNewAssignUserId(e.target.value)}
              >
                <option value="">Unassigned</option>
                {staff.map((s) => (
                  <option key={s.id} value={s.id}>{s.full_name}</option>
                ))}
              </select>
            </div>
          )}
          <div style={{ gridColumn: '1 / -1', display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
            <button type="button" className="btn btn-outline" onClick={resetForm}>Cancel</button>
            <button type="submit" className="btn btn-primary">{editingId ? 'Update Customer' : 'Save Customer'}</button>
          </div>
        </form>
      )}

      <div style={{ marginBottom: 14, maxWidth: 320 }}>
        <input
          className="input"
          placeholder="Search name or WhatsApp..."
          value={search}
          onChange={(e) => {
            setSearch(e.target.value);
            void loadCustomers(e.target.value);
          }}
        />
      </div>

      {loading ? (
        <LoadingState />
      ) : customers.length === 0 ? (
        <EmptyState title="No customers found" description="Add your first customer to start allocating batches." />
      ) : (
        <div className="card table-wrap">
          <table>
            <thead>
              <tr>
                <th>Name</th>
                <th>WhatsApp Number</th>
                <th>Preference</th>
                <th>Address</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {customers.map((c) => (
                <tr key={c.id}>
                  <td style={{ fontWeight: 600 }}>{c.name}</td>
                  <td>{c.whatsapp_number}</td>
                  <td><span className="badge badge-secondary">{c.preference}</span></td>
                  <td style={{ color: 'var(--color-text-muted)' }}>{c.address || '—'}</td>
                  <td style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                    <button type="button" className="btn btn-outline" style={{ padding: '4px 10px', fontSize: 12 }} onClick={() => startEdit(c)}>
                      <Edit2 size={12} /> Edit
                    </button>
                    <button type="button" className="btn btn-outline" style={{ padding: '4px 10px', fontSize: 12 }} onClick={() => setAssignCustomer(c)}>
                      <UserPlus size={12} /> Assign Staff
                    </button>
                    <Link to={`/customers/${c.id}/ledger`} className="btn btn-outline" style={{ padding: '4px 10px', fontSize: 12 }}>
                      Ledger
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {assignCustomer && (
        <div style={{ position: 'fixed', inset: 0, backgroundColor: 'rgba(15,23,42,0.45)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 16, zIndex: 50 }}>
          <div className="card" style={{ width: '100%', maxWidth: 420 }}>
            <h2 style={{ margin: '0 0 12px', fontSize: 18 }}>Assign {assignCustomer.name}</h2>
            <form onSubmit={handleAssign} style={{ display: 'grid', gap: 12 }}>
              <div>
                <label className="label">Active Cutting Staff *</label>
                <select className="select" value={assignUserId} onChange={(e) => setAssignUserId(e.target.value)} required>
                  <option value="">Select active staff...</option>
                  {staff.map((s) => (
                    <option key={s.id} value={s.id}>{s.full_name} ({s.username})</option>
                  ))}
                </select>
              </div>
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
                <button type="button" className="btn btn-outline" onClick={() => setAssignCustomer(null)}>Cancel</button>
                <button type="submit" className="btn btn-primary">Assign Customer</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

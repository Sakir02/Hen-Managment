import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Plus } from 'lucide-react';
import { batchesApi, customersApi, purchasesApi, ratesApi, usersApi } from '../api/endpoints';
import { useAuth } from '../context/AuthContext';
import { EmptyState, ErrorBanner, LoadingState, StatusBadge } from '../components/ui/StateViews';
import type { Batch, Customer, Purchase, User } from '../types';

export const BatchesPage: React.FC = () => {
  const { isAdmin } = useAuth();
  const [batches, setBatches] = useState<Batch[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [showModal, setShowModal] = useState(false);

  // Admin allocation form state
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [staff, setStaff] = useState<User[]>([]);
  const [purchases, setPurchases] = useState<Purchase[]>([]);
  const [customerId, setCustomerId] = useState<string>('');
  const [assignedUserId, setAssignedUserId] = useState<string>('');
  const [batchDate, setBatchDate] = useState<string>(new Date().toISOString().slice(0, 10));
  const [includeMarga, setIncludeMarga] = useState(true);
  const [margaCount, setMargaCount] = useState('1');
  const [margaRate, setMargaRate] = useState('');
  const [includeMargee, setIncludeMargee] = useState(false);
  const [margeeCount, setMargeeCount] = useState('1');
  const [margeeRate, setMargeeRate] = useState('');
  const [purchaseId, setPurchaseId] = useState<string>('');
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);

  const loadBatches = async () => {
    setLoading(true);
    try {
      const res = await batchesApi.list();
      setBatches(res.data.results);
    } catch {
      setError('Failed to load batches.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadBatches();
    if (isAdmin) {
      void Promise.all([
        customersApi.list(),
        usersApi.list({ status: 'ACTIVE', role: 'USER' }),
        purchasesApi.list(),
        ratesApi.list(),
      ]).then(([c, u, p, r]) => {
        setCustomers(c.data.results);
        setStaff(u.data.results);
        setPurchases(p.data.results);
        if (r.data?.current_rates?.MARGA?.selling_rate_per_kg) {
          setMargaRate(r.data.current_rates.MARGA.selling_rate_per_kg);
        }
        if (r.data?.current_rates?.MARGEE?.selling_rate_per_kg) {
          setMargeeRate(r.data.current_rates.MARGEE.selling_rate_per_kg);
        }
      });
    }
  }, [isAdmin]);

  const handleAllocate = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const items: Array<{
      hen_type: 'MARGA' | 'MARGEE';
      hen_count: number;
      selling_rate_per_kg: string;
      purchase_id?: number | null;
    }> = [];

    if (includeMarga) {
      items.push({
        hen_type: 'MARGA',
        hen_count: Number(margaCount),
        selling_rate_per_kg: margaRate,
        purchase_id: purchaseId ? Number(purchaseId) : null,
      });
    }
    if (includeMargee) {
      items.push({
        hen_type: 'MARGEE',
        hen_count: Number(margeeCount),
        selling_rate_per_kg: margeeRate,
        purchase_id: purchaseId ? Number(purchaseId) : null,
      });
    }
    if (items.length === 0) {
      setError('Select at least Marga or Margee.');
      return;
    }

    setSaving(true);
    try {
      await batchesApi.allocate({
        batch_date: batchDate,
        customer_id: Number(customerId),
        assigned_user_id: assignedUserId ? Number(assignedUserId) : null,
        notes,
        items,
      });
      setShowModal(false);
      await loadBatches();
    } catch {
      setError('Could not allocate batch. Check all required fields.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20 }}>
        <h1 style={{ margin: 0, fontSize: 24 }}>Batches</h1>
        {isAdmin && (
          <button type="button" className="btn btn-primary" onClick={() => setShowModal(true)}>
            <Plus size={16} />
            Allocate Batch
          </button>
        )}
      </div>

      <ErrorBanner message={error} />

      {loading ? (
        <LoadingState label="Loading batches..." />
      ) : batches.length === 0 ? (
        <EmptyState
          title="No batches yet"
          description={isAdmin ? 'Allocate today’s customer orders to your cutting staff.' : 'No batches are assigned to you yet.'}
        />
      ) : (
        <div className="card table-wrap">
          <table>
            <thead>
              <tr>
                <th>Batch Code</th>
                <th>Date</th>
                <th>Customer</th>
                <th>Types</th>
                {isAdmin && <th>Assigned To</th>}
                <th>Status</th>
                {isAdmin && <th>Est. Total</th>}
                <th>Action</th>
              </tr>
            </thead>
            <tbody>
              {batches.map((b) => (
                <tr key={b.id}>
                  <td style={{ fontWeight: 700 }}>{b.batch_code}</td>
                  <td>{b.batch_date}</td>
                  <td>{b.customer.name}</td>
                  <td>
                    {b.items.map((it) => (
                      <span key={it.id} className="badge badge-secondary" style={{ marginRight: 4 }}>
                        {it.hen_type} ({it.hen_count})
                      </span>
                    ))}
                  </td>
                  {isAdmin && <td>{b.assigned_user_name || 'Unassigned'}</td>}
                  <td><StatusBadge status={b.status} /></td>
                  {isAdmin && <td style={{ fontWeight: 600 }}>₹{b.estimated_total ?? '0.00'}</td>}
                  <td>
                    <Link to={`/batches/${b.id}`} className="btn btn-outline" style={{ padding: '5px 10px', fontSize: 13 }}>
                      Open
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {showModal && isAdmin && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            backgroundColor: 'rgba(15, 23, 42, 0.45)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: 16,
            zIndex: 50,
          }}
        >
          <div className="card" style={{ width: '100%', maxWidth: 540, maxHeight: '90vh', overflowY: 'auto' }}>
            <h2 style={{ margin: '0 0 16px', fontSize: 18 }}>Allocate New Batch</h2>
            <form onSubmit={handleAllocate} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
                <div>
                  <label className="label">Batch Date</label>
                  <input type="date" className="input" value={batchDate} onChange={(e) => setBatchDate(e.target.value)} required />
                </div>
                <div>
                  <label className="label">Customer</label>
                  <select className="select" value={customerId} onChange={(e) => setCustomerId(e.target.value)} required>
                    <option value="">Select customer...</option>
                    {customers.map((c) => (
                      <option key={c.id} value={c.id}>{c.name} ({c.preference})</option>
                    ))}
                  </select>
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
                <div>
                  <label className="label">Assign Cutting Staff</label>
                  <select className="select" value={assignedUserId} onChange={(e) => setAssignedUserId(e.target.value)}>
                    <option value="">Unassigned</option>
                    {staff.map((s) => (
                      <option key={s.id} value={s.id}>{s.full_name}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="label">Purchase Lot (Optional)</label>
                  <select className="select" value={purchaseId} onChange={(e) => setPurchaseId(e.target.value)}>
                    <option value="">None</option>
                    {purchases.map((p) => (
                      <option key={p.id} value={p.id}>{p.purchase_date} {p.supplier_name ? `- ${p.supplier_name}` : ''}</option>
                    ))}
                  </select>
                </div>
              </div>

              <div style={{ border: '1px solid var(--color-border)', borderRadius: 8, padding: 12 }}>
                <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontWeight: 600 }}>
                  <input type="checkbox" checked={includeMarga} onChange={(e) => setIncludeMarga(e.target.checked)} />
                  Marga (Male Hen)
                </label>
                {includeMarga && (
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10, marginTop: 10 }}>
                    <div>
                      <label className="label">Hen Count</label>
                      <input type="number" min="1" className="input" value={margaCount} onChange={(e) => setMargaCount(e.target.value)} required />
                    </div>
                    <div>
                      <label className="label">Selling Rate (₹/kg)</label>
                      <input type="number" step="0.01" min="1" className="input" value={margaRate} onChange={(e) => setMargaRate(e.target.value)} required />
                    </div>
                  </div>
                )}
              </div>

              <div style={{ border: '1px solid var(--color-border)', borderRadius: 8, padding: 12 }}>
                <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontWeight: 600 }}>
                  <input type="checkbox" checked={includeMargee} onChange={(e) => setIncludeMargee(e.target.checked)} />
                  Margee (Female Hen)
                </label>
                {includeMargee && (
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10, marginTop: 10 }}>
                    <div>
                      <label className="label">Hen Count</label>
                      <input type="number" min="1" className="input" value={margeeCount} onChange={(e) => setMargeeCount(e.target.value)} required />
                    </div>
                    <div>
                      <label className="label">Selling Rate (₹/kg)</label>
                      <input type="number" step="0.01" min="1" className="input" value={margeeRate} onChange={(e) => setMargeeRate(e.target.value)} required />
                    </div>
                  </div>
                )}
              </div>

              <div>
                <label className="label">Notes</label>
                <textarea className="textarea" rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} />
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10, marginTop: 6 }}>
                <button type="button" className="btn btn-outline" onClick={() => setShowModal(false)}>Cancel</button>
                <button type="submit" className="btn btn-primary" disabled={saving}>
                  {saving ? 'Allocating...' : 'Allocate Batch'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

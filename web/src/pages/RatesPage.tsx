import React, { useCallback, useEffect, useState } from 'react';
import { Edit2, Plus } from 'lucide-react';
import { ratesApi } from '../api/endpoints';
import { ErrorBanner, LoadingState } from '../components/ui/StateViews';

interface HenRate {
  id: number;
  hen_type: 'MARGA' | 'MARGEE';
  selling_rate_per_kg: string;
  effective_date: string;
  notes?: string | null;
  created_by_name: string;
  created_at: string;
  updated_at: string;
}

interface HenRateHistory {
  id: number;
  hen_type: 'MARGA' | 'MARGEE';
  previous_rate_per_kg: string | null;
  new_rate_per_kg: string;
  effective_date: string;
  changed_by_name: string;
  changed_at: string;
}

export const RatesPage: React.FC = () => {
  const [margaRate, setMargaRate] = useState<HenRate | null>(null);
  const [margeeRate, setMargeeRate] = useState<HenRate | null>(null);
  const [history, setHistory] = useState<HenRateHistory[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const [showAdd, setShowAdd] = useState(false);
  const [henType, setHenType] = useState<'MARGA' | 'MARGEE'>('MARGA');
  const [rateValue, setRateValue] = useState('');
  const [effectiveDate, setEffectiveDate] = useState(new Date().toISOString().slice(0, 10));
  const [notes, setNotes] = useState('');

  const [editingRate, setEditingRate] = useState<HenRate | null>(null);
  const [editValue, setEditValue] = useState('');
  const [editDate, setEditDate] = useState('');

  const loadRates = useCallback(async () => {
    setLoading(true);
    try {
      const { data } = await ratesApi.list();
      setMargaRate(data.current_rates?.MARGA || null);
      setMargeeRate(data.current_rates?.MARGEE || null);
      setHistory(data.history || []);
    } catch {
      setError('Failed to load hen rates.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadRates();
  }, [loadRates]);

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccess(null);
    try {
      await ratesApi.create({
        hen_type: henType,
        selling_rate_per_kg: rateValue,
        effective_date: effectiveDate,
        notes: notes || undefined,
      });
      setShowAdd(false);
      setRateValue('');
      setNotes('');
      setSuccess(`New ${henType} rate saved.`);
      await loadRates();
    } catch {
      setError('Invalid rate. Ensure rate is greater than 0.');
    }
  };

  const handleEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingRate) return;
    setError(null);
    setSuccess(null);
    try {
      await ratesApi.update(editingRate.id, {
        selling_rate_per_kg: editValue,
        effective_date: editDate,
      });
      setEditingRate(null);
      setSuccess(`${editingRate.hen_type} rate updated.`);
      await loadRates();
    } catch {
      setError('Failed to update rate.');
    }
  };

  if (loading) return <LoadingState label="Loading hen rates..." />;

  return (
    <div>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20 }}>
        <div>
          <h1 style={{ margin: 0, fontSize: 24 }}>Hen Rate Management</h1>
          <p style={{ margin: '4px 0 0', fontSize: 14, color: 'var(--color-text-muted)' }}>
            Admin-only selling rates per kg. Historical bills keep their snapshotted rates.
          </p>
        </div>
        <button type="button" className="btn btn-primary" onClick={() => setShowAdd(true)}>
          <Plus size={16} /> Add Rate
        </button>
      </div>

      <ErrorBanner message={error} />
      {success && <div className="alert-success" style={{ marginBottom: 16 }}>{success}</div>}

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: 16, marginBottom: 24 }}>
        {[
          { label: 'Marga (Male Hen)', type: 'MARGA' as const, rate: margaRate },
          { label: 'Margee (Female Hen)', type: 'MARGEE' as const, rate: margeeRate },
        ].map(({ label, type, rate }) => (
          <div key={type} className="card">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
              <span className="badge badge-secondary">{label}</span>
              {rate && (
                <button
                  type="button"
                  className="btn btn-outline"
                  style={{ padding: '4px 10px', fontSize: 12 }}
                  onClick={() => {
                    setEditingRate(rate);
                    setEditValue(rate.selling_rate_per_kg);
                    setEditDate(rate.effective_date);
                  }}
                >
                  <Edit2 size={12} /> Edit Rate
                </button>
              )}
            </div>
            {rate ? (
              <>
                <div style={{ fontSize: 30, fontWeight: 800, color: 'var(--color-primary)' }}>
                  ₹{rate.selling_rate_per_kg} <span style={{ fontSize: 14, fontWeight: 500 }}>/ kg</span>
                </div>
                <div style={{ fontSize: 13, color: 'var(--color-text-muted)', marginTop: 6 }}>
                  Effective: {rate.effective_date} • Updated: {new Date(rate.updated_at).toLocaleString()}
                </div>
              </>
            ) : (
              <div style={{ color: 'var(--color-text-muted)', fontSize: 14, marginTop: 8 }}>
                No rate configured yet. Click &ldquo;Add Rate&rdquo;.
              </div>
            )}
          </div>
        ))}
      </div>

      <div className="card table-wrap">
        <h2 style={{ margin: '0 0 12px', fontSize: 17 }}>Rate History</h2>
        {history.length === 0 ? (
          <p style={{ color: 'var(--color-text-muted)', fontSize: 14 }}>No rate changes recorded yet.</p>
        ) : (
          <table>
            <thead>
              <tr>
                <th>Hen Type</th>
                <th>Previous Rate</th>
                <th>New Rate</th>
                <th>Effective Date</th>
                <th>Changed By</th>
                <th>Date & Time</th>
              </tr>
            </thead>
            <tbody>
              {history.map((h) => (
                <tr key={h.id}>
                  <td><span className="badge badge-secondary">{h.hen_type}</span></td>
                  <td>{h.previous_rate_per_kg ? `₹${h.previous_rate_per_kg}/kg` : 'Initial'}</td>
                  <td style={{ fontWeight: 700, color: 'var(--color-primary)' }}>₹{h.new_rate_per_kg}/kg</td>
                  <td>{h.effective_date}</td>
                  <td>{h.changed_by_name}</td>
                  <td>{new Date(h.changed_at).toLocaleString()}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {showAdd && (
        <div style={{ position: 'fixed', inset: 0, backgroundColor: 'rgba(15,23,42,0.45)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 16, zIndex: 50 }}>
          <div className="card" style={{ width: '100%', maxWidth: 420 }}>
            <h2 style={{ margin: '0 0 14px', fontSize: 18 }}>Add Hen Rate</h2>
            <form onSubmit={handleAdd} style={{ display: 'grid', gap: 12 }}>
              <div>
                <label className="label">Hen Type *</label>
                <select className="select" value={henType} onChange={(e) => setHenType(e.target.value as 'MARGA' | 'MARGEE')}>
                  <option value="MARGA">Marga (Male Hen)</option>
                  <option value="MARGEE">Margee (Female Hen)</option>
                </select>
              </div>
              <div>
                <label className="label">Selling Rate per KG (₹) *</label>
                <input type="number" step="0.01" min="0.01" className="input" value={rateValue} onChange={(e) => setRateValue(e.target.value)} required />
              </div>
              <div>
                <label className="label">Effective Date *</label>
                <input type="date" className="input" value={effectiveDate} onChange={(e) => setEffectiveDate(e.target.value)} required />
              </div>
              <div>
                <label className="label">Notes (Optional)</label>
                <input className="input" value={notes} onChange={(e) => setNotes(e.target.value)} />
              </div>
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
                <button type="button" className="btn btn-outline" onClick={() => setShowAdd(false)}>Cancel</button>
                <button type="submit" className="btn btn-primary">Save Rate</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {editingRate && (
        <div style={{ position: 'fixed', inset: 0, backgroundColor: 'rgba(15,23,42,0.45)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 16, zIndex: 50 }}>
          <div className="card" style={{ width: '100%', maxWidth: 420 }}>
            <h2 style={{ margin: '0 0 14px', fontSize: 18 }}>Edit {editingRate.hen_type} Rate</h2>
            <form onSubmit={handleEdit} style={{ display: 'grid', gap: 12 }}>
              <div>
                <label className="label">Selling Rate per KG (₹) *</label>
                <input type="number" step="0.01" min="0.01" className="input" value={editValue} onChange={(e) => setEditValue(e.target.value)} required />
              </div>
              <div>
                <label className="label">Effective Date *</label>
                <input type="date" className="input" value={editDate} onChange={(e) => setEditDate(e.target.value)} required />
              </div>
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
                <button type="button" className="btn btn-outline" onClick={() => setEditingRate(null)}>Cancel</button>
                <button type="submit" className="btn btn-primary">Update Rate</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

import React, { useEffect, useState } from 'react';
import { Plus } from 'lucide-react';
import { purchasesApi } from '../api/endpoints';
import { EmptyState, ErrorBanner, LoadingState } from '../components/ui/StateViews';
import type { Purchase } from '../types';

export const PurchasesPage: React.FC = () => {
  const [purchases, setPurchases] = useState<Purchase[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [showAdd, setShowAdd] = useState(false);

  const [purchaseDate, setPurchaseDate] = useState(new Date().toISOString().slice(0, 10));
  const [supplier, setSupplier] = useState('');
  const [margaCount, setMargaCount] = useState('0');
  const [margaWeight, setMargaWeight] = useState('0');
  const [margaCost, setMargaCost] = useState('0');
  const [margeeCount, setMargeeCount] = useState('0');
  const [margeeWeight, setMargeeWeight] = useState('0');
  const [margeeCost, setMargeeCost] = useState('0');

  const loadPurchases = async () => {
    setLoading(true);
    try {
      const res = await purchasesApi.list();
      setPurchases(res.data.results);
    } catch {
      setError('Failed to load purchase records.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadPurchases();
  }, []);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      await purchasesApi.create({
        purchase_date: purchaseDate,
        supplier_name: supplier,
        marga_count: Number(margaCount),
        marga_total_weight_kg: margaWeight,
        marga_cost_per_kg: margaCost,
        margee_count: Number(margeeCount),
        margee_total_weight_kg: margeeWeight,
        margee_cost_per_kg: margeeCost,
      });
      setShowAdd(false);
      await loadPurchases();
    } catch {
      setError('Could not save purchase record.');
    }
  };

  return (
    <div>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20 }}>
        <h1 style={{ margin: 0, fontSize: 24 }}>Purchases (Admin Only)</h1>
        <button type="button" className="btn btn-primary" onClick={() => setShowAdd(!showAdd)}>
          <Plus size={16} /> Record Purchase
        </button>
      </div>

      <ErrorBanner message={error} />

      {showAdd && (
        <form onSubmit={handleCreate} className="card" style={{ marginBottom: 20, display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))', gap: 12 }}>
          <div>
            <label className="label">Date</label>
            <input type="date" className="input" value={purchaseDate} onChange={(e) => setPurchaseDate(e.target.value)} required />
          </div>
          <div>
            <label className="label">Supplier</label>
            <input className="input" value={supplier} onChange={(e) => setSupplier(e.target.value)} />
          </div>
          <div>
            <label className="label">Marga Count</label>
            <input type="number" min="0" className="input" value={margaCount} onChange={(e) => setMargaCount(e.target.value)} />
          </div>
          <div>
            <label className="label">Marga Weight (kg)</label>
            <input type="number" step="0.001" min="0" className="input" value={margaWeight} onChange={(e) => setMargaWeight(e.target.value)} />
          </div>
          <div>
            <label className="label">Marga Cost (₹/kg)</label>
            <input type="number" step="0.01" min="0" className="input" value={margaCost} onChange={(e) => setMargaCost(e.target.value)} />
          </div>
          <div>
            <label className="label">Margee Count</label>
            <input type="number" min="0" className="input" value={margeeCount} onChange={(e) => setMargeeCount(e.target.value)} />
          </div>
          <div>
            <label className="label">Margee Weight (kg)</label>
            <input type="number" step="0.001" min="0" className="input" value={margeeWeight} onChange={(e) => setMargeeWeight(e.target.value)} />
          </div>
          <div>
            <label className="label">Margee Cost (₹/kg)</label>
            <input type="number" step="0.01" min="0" className="input" value={margeeCost} onChange={(e) => setMargeeCost(e.target.value)} />
          </div>
          <div style={{ gridColumn: '1 / -1', display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
            <button type="button" className="btn btn-outline" onClick={() => setShowAdd(false)}>Cancel</button>
            <button type="submit" className="btn btn-primary">Save Purchase</button>
          </div>
        </form>
      )}

      {loading ? (
        <LoadingState />
      ) : purchases.length === 0 ? (
        <EmptyState title="No purchase records" description="Record your hen purchases to track changing costs per lot." />
      ) : (
        <div className="card table-wrap">
          <table>
            <thead>
              <tr>
                <th>Date</th>
                <th>Supplier</th>
                <th>Marga (Qty / Wt / Cost)</th>
                <th>Margee (Qty / Wt / Cost)</th>
              </tr>
            </thead>
            <tbody>
              {purchases.map((p) => (
                <tr key={p.id}>
                  <td>{p.purchase_date}</td>
                  <td>{p.supplier_name || '—'}</td>
                  <td>{p.marga_count} / {p.marga_total_weight_kg} kg / ₹{p.marga_cost_per_kg}</td>
                  <td>{p.margee_count} / {p.margee_total_weight_kg} kg / ₹{p.margee_cost_per_kg}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
};

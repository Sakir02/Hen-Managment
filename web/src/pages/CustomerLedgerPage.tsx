import React, { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import { billingApi } from '../api/endpoints';
import { ErrorBanner, LoadingState } from '../components/ui/StateViews';

interface LedgerData {
  customer: { id: number; name: string; whatsapp_number: string };
  summary: { total_billed: string; total_paid: string; outstanding_balance: string };
  bills: Array<{
    id: number;
    bill_number: string;
    batch_code: string;
    total_amount: string;
    adjustment_total: string;
    net_payable: string;
    status: string;
    issued_at: string;
  }>;
  payments: Array<{
    id: number;
    payment_date: string;
    amount: string;
    method: string;
    reference_no?: string | null;
    is_reversed: boolean;
    reversal_reason?: string | null;
    recorded_by_name: string;
  }>;
}

export const CustomerLedgerPage: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const [ledger, setLedger] = useState<LedgerData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [amount, setAmount] = useState('');
  const [method, setMethod] = useState<'CASH' | 'UPI' | 'BANK_TRANSFER' | 'OTHER'>('CASH');
  const [referenceNo, setReferenceNo] = useState('');
  const [saving, setSaving] = useState(false);

  const [adjustBillId, setAdjustBillId] = useState<number | null>(null);
  const [adjustAmount, setAdjustAmount] = useState('');
  const [adjustReason, setAdjustReason] = useState('');

  const loadLedger = useCallback(async () => {
    if (!id) return;
    setLoading(true);
    try {
      const res = await billingApi.getCustomerLedger(Number(id));
      setLedger(res.data);
    } catch {
      setError('Failed to load customer ledger.');
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    void loadLedger();
  }, [loadLedger]);

  const handleRecordPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!ledger) return;
    setError(null);
    setSaving(true);
    try {
      await billingApi.recordPayment({
        customer: ledger.customer.id,
        payment_date: new Date().toISOString(),
        amount,
        method,
        reference_no: referenceNo || undefined,
      });
      setAmount('');
      setReferenceNo('');
      await loadLedger();
    } catch {
      setError('Could not record payment. Ensure amount is greater than 0.');
    } finally {
      setSaving(false);
    }
  };

  if (loading) return <LoadingState label="Loading customer ledger..." />;
  if (!ledger) return <ErrorBanner message={error || 'Ledger not found.'} />;

  return (
    <div>
      <Link to="/customers" style={{ display: 'inline-flex', alignItems: 'center', gap: 6, marginBottom: 14, fontSize: 14 }}>
        <ArrowLeft size={16} /> Back to Customers
      </Link>

      <h1 style={{ margin: '0 0 16px', fontSize: 22 }}>
        {ledger.customer.name} — Account Ledger
      </h1>

      <ErrorBanner message={error} />

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 16, marginBottom: 20 }}>
        <div className="card">
          <div style={{ fontSize: 13, color: 'var(--color-text-muted)' }}>Total Billed</div>
          <div style={{ fontSize: 24, fontWeight: 700, marginTop: 6 }}>₹{ledger.summary.total_billed}</div>
        </div>
        <div className="card">
          <div style={{ fontSize: 13, color: 'var(--color-text-muted)' }}>Payments Received</div>
          <div style={{ fontSize: 24, fontWeight: 700, color: 'var(--color-secondary)', marginTop: 6 }}>
            ₹{ledger.summary.total_paid}
          </div>
        </div>
        <div className="card">
          <div style={{ fontSize: 13, color: 'var(--color-text-muted)' }}>Outstanding Balance</div>
          <div style={{ fontSize: 24, fontWeight: 700, color: 'var(--color-danger)', marginTop: 6 }}>
            ₹{ledger.summary.outstanding_balance}
          </div>
        </div>
      </div>

      <form onSubmit={handleRecordPayment} className="card" style={{ marginBottom: 20, display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))', gap: 12, alignItems: 'end' }}>
        <div>
          <label className="label">Payment Amount (₹)</label>
          <input type="number" step="0.01" min="0.01" className="input" value={amount} onChange={(e) => setAmount(e.target.value)} required />
        </div>
        <div>
          <label className="label">Method</label>
          <select className="select" value={method} onChange={(e) => setMethod(e.target.value as typeof method)}>
            <option value="CASH">Cash</option>
            <option value="UPI">UPI</option>
            <option value="BANK_TRANSFER">Bank Transfer</option>
            <option value="OTHER">Other</option>
          </select>
        </div>
        <div>
          <label className="label">Reference No. (Optional)</label>
          <input className="input" value={referenceNo} onChange={(e) => setReferenceNo(e.target.value)} />
        </div>
        <button type="submit" className="btn btn-primary" disabled={saving}>
          {saving ? 'Recording...' : 'Record Payment'}
        </button>
      </form>

      <div className="card table-wrap" style={{ marginBottom: 20 }}>
        <h2 style={{ margin: '0 0 12px', fontSize: 17 }}>Bills</h2>
        <table>
          <thead>
            <tr>
              <th>Bill #</th>
              <th>Batch</th>
              <th>Total</th>
              <th>Adjustments</th>
              <th>Net Payable</th>
              <th>Status</th>
              <th>Action</th>
            </tr>
          </thead>
          <tbody>
            {ledger.bills.map((b) => (
              <tr key={b.id}>
                <td style={{ fontWeight: 600 }}>{b.bill_number}</td>
                <td>{b.batch_code}</td>
                <td>₹{b.total_amount}</td>
                <td>₹{b.adjustment_total}</td>
                <td style={{ fontWeight: 700 }}>₹{b.net_payable}</td>
                <td><span className="badge badge-primary">{b.status}</span></td>
                <td>
                  {b.status !== 'VOID' && (
                    <button
                      type="button"
                      className="btn btn-outline"
                      style={{ padding: '4px 10px', fontSize: 12 }}
                      onClick={() => {
                        setAdjustBillId(b.id);
                        setAdjustAmount('');
                        setAdjustReason('');
                      }}
                    >
                      Adjust
                    </button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>

        {adjustBillId && (
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              setError(null);
              try {
                await billingApi.addBillAdjustment(adjustBillId, {
                  adjustment_amount: adjustAmount,
                  reason: adjustReason,
                });
                setAdjustBillId(null);
                await loadLedger();
              } catch {
                setError('Failed to apply bill adjustment.');
              }
            }}
            style={{ marginTop: 14, paddingTop: 14, borderTop: '1px solid var(--color-border)', display: 'grid', gridTemplateColumns: '1fr 2fr auto auto', gap: 10, alignItems: 'end' }}
          >
            <div>
              <label className="label">Adjustment (± ₹)</label>
              <input type="number" step="0.01" className="input" value={adjustAmount} onChange={(e) => setAdjustAmount(e.target.value)} required />
            </div>
            <div>
              <label className="label">Reason (Mandatory)</label>
              <input className="input" value={adjustReason} onChange={(e) => setAdjustReason(e.target.value)} required />
            </div>
            <button type="submit" className="btn btn-secondary">Apply</button>
            <button type="button" className="btn btn-outline" onClick={() => setAdjustBillId(null)}>Cancel</button>
          </form>
        )}
      </div>

      <div className="card table-wrap">
        <h2 style={{ margin: '0 0 12px', fontSize: 17 }}>Payment History</h2>
        <table>
          <thead>
            <tr>
              <th>Date</th>
              <th>Amount</th>
              <th>Method</th>
              <th>Reference</th>
              <th>Recorded By</th>
              <th>Status</th>
              <th>Action</th>
            </tr>
          </thead>
          <tbody>
            {ledger.payments.map((p) => (
              <tr key={p.id}>
                <td>{p.payment_date.slice(0, 10)}</td>
                <td style={{ fontWeight: 600 }}>₹{p.amount}</td>
                <td>{p.method}</td>
                <td>{p.reference_no || '—'}</td>
                <td>{p.recorded_by_name}</td>
                <td>
                  {p.is_reversed ? (
                    <span className="badge badge-danger">Reversed</span>
                  ) : (
                    <span className="badge badge-secondary">Active</span>
                  )}
                </td>
                <td>
                  {!p.is_reversed && (
                    <button
                      type="button"
                      className="btn btn-outline"
                      style={{ padding: '4px 10px', fontSize: 12, color: 'var(--color-danger)' }}
                      onClick={async () => {
                        const reason = window.prompt('Enter reason for reversing this payment:');
                        if (!reason || !reason.trim()) return;
                        try {
                          await billingApi.reversePayment(p.id, reason.trim());
                          await loadLedger();
                        } catch {
                          setError('Failed to reverse payment.');
                        }
                      }}
                    >
                      Reverse
                    </button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};

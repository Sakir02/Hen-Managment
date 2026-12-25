import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { dashboardApi } from '../api/endpoints';
import { useAuth } from '../context/AuthContext';
import { ErrorBanner, LoadingState } from '../components/ui/StateViews';
import type { DashboardSummary } from '../types';

export const DashboardPage: React.FC = () => {
  const { isAdmin } = useAuth();
  const [summary, setSummary] = useState<DashboardSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    dashboardApi
      .getSummary()
      .then((res) => setSummary(res.data))
      .catch(() => setError('Failed to load dashboard summary.'))
      .finally(() => setLoading(false));
  }, []);

  if (loading) return <LoadingState label="Loading today's summary..." />;

  const counts = isAdmin ? summary?.batches : summary?.my_batches;

  return (
    <div>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20 }}>
        <div>
          <h1 style={{ margin: 0, fontSize: 24 }}>Dashboard</h1>
          <p style={{ margin: '4px 0 0', color: 'var(--color-text-muted)', fontSize: 14 }}>
            Date: {summary?.date}
          </p>
        </div>
        <Link to="/batches" className="btn btn-primary" style={{ textDecoration: 'none' }}>
          {isAdmin ? 'Manage Batches' : 'View My Batches'}
        </Link>
      </div>

      <ErrorBanner message={error} />

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))', gap: 16, marginBottom: 24 }}>
        <div className="card">
          <div style={{ fontSize: 13, color: 'var(--color-text-muted)' }}>Allocated</div>
          <div style={{ fontSize: 28, fontWeight: 800, color: 'var(--color-warning)', marginTop: 6 }}>
            {counts?.allocated ?? 0}
          </div>
        </div>
        <div className="card">
          <div style={{ fontSize: 13, color: 'var(--color-text-muted)' }}>In Progress</div>
          <div style={{ fontSize: 28, fontWeight: 800, color: 'var(--color-primary)', marginTop: 6 }}>
            {counts?.in_progress ?? 0}
          </div>
        </div>
        <div className="card">
          <div style={{ fontSize: 13, color: 'var(--color-text-muted)' }}>Submitted</div>
          <div style={{ fontSize: 28, fontWeight: 800, color: 'var(--color-secondary)', marginTop: 6 }}>
            {counts?.submitted ?? 0}
          </div>
        </div>
        <div className="card">
          <div style={{ fontSize: 13, color: 'var(--color-text-muted)' }}>Completed</div>
          <div style={{ fontSize: 28, fontWeight: 800, color: 'var(--color-secondary)', marginTop: 6 }}>
            {counts?.completed ?? 0}
          </div>
        </div>
      </div>

      {isAdmin && (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 16 }}>
          <div className="card">
            <div style={{ fontSize: 13, color: 'var(--color-text-muted)' }}>Today&apos;s Billed</div>
            <div style={{ fontSize: 24, fontWeight: 700, marginTop: 6 }}>₹{summary?.total_billed ?? '0.00'}</div>
          </div>
          <div className="card">
            <div style={{ fontSize: 13, color: 'var(--color-text-muted)' }}>Payments Received</div>
            <div style={{ fontSize: 24, fontWeight: 700, color: 'var(--color-secondary)', marginTop: 6 }}>
              ₹{summary?.payments_received ?? '0.00'}
            </div>
          </div>
          <div className="card">
            <div style={{ fontSize: 13, color: 'var(--color-text-muted)' }}>Total Outstanding</div>
            <div style={{ fontSize: 24, fontWeight: 700, color: 'var(--color-danger)', marginTop: 6 }}>
              ₹{summary?.total_outstanding ?? '0.00'}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

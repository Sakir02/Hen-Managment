import React from 'react';
import type { BatchStatus } from '../../types';

export const StatusBadge: React.FC<{ status: BatchStatus }> = ({ status }) => {
  const cls =
    status === 'COMPLETED'
      ? 'badge badge-secondary'
      : status === 'SUBMITTED'
      ? 'badge badge-primary'
      : status === 'CANCELLED'
      ? 'badge badge-danger'
      : 'badge badge-warning';
  return <span className={cls}>{status.replace('_', ' ')}</span>;
};

export const LoadingState: React.FC<{ label?: string }> = ({ label = 'Loading...' }) => (
  <div className="card" style={{ textAlign: 'center', padding: '40px 20px', color: 'var(--color-text-muted)' }}>
    {label}
  </div>
);

export const EmptyState: React.FC<{ title: string; description?: string; action?: React.ReactNode }> = ({
  title,
  description,
  action,
}) => (
  <div className="card" style={{ textAlign: 'center', padding: '44px 20px' }}>
    <h3 style={{ margin: '0 0 6px', fontSize: 16 }}>{title}</h3>
    {description && (
      <p style={{ margin: '0 0 16px', color: 'var(--color-text-muted)', fontSize: 14 }}>{description}</p>
    )}
    {action}
  </div>
);

export const ErrorBanner: React.FC<{ message: string | null }> = ({ message }) => {
  if (!message) return null;
  return <div className="alert-error" style={{ marginBottom: 16 }}>{message}</div>;
};

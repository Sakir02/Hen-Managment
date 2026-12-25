import React, { useEffect, useState } from 'react';
import { RefreshCw } from 'lucide-react';
import { whatsappApi } from '../api/endpoints';
import { EmptyState, ErrorBanner, LoadingState } from '../components/ui/StateViews';

interface WaLog {
  id: number;
  batch_code: string;
  customer_name: string;
  recipient_phone: string;
  status: string;
  error_code?: string | null;
  error_message?: string | null;
  retry_count: number;
  sent_at?: string | null;
}

export const WhatsAppLogsPage: React.FC = () => {
  const [logs, setLogs] = useState<WaLog[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadLogs = async () => {
    setLoading(true);
    try {
      const res = await whatsappApi.listLogs();
      setLogs(res.data.results);
    } catch {
      setError('Failed to load WhatsApp logs.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadLogs();
  }, []);

  const handleRetry = async (id: number) => {
    setError(null);
    try {
      await whatsappApi.retryLog(id);
      await loadLogs();
    } catch {
      setError('Retry failed.');
    }
  };

  return (
    <div>
      <h1 style={{ margin: '0 0 20px', fontSize: 24 }}>WhatsApp Delivery Logs</h1>
      <ErrorBanner message={error} />
      {loading ? (
        <LoadingState />
      ) : logs.length === 0 ? (
        <EmptyState title="No WhatsApp notifications yet" description="Messages are dispatched automatically when a batch is submitted." />
      ) : (
        <div className="card table-wrap">
          <table>
            <thead>
              <tr>
                <th>Batch</th>
                <th>Customer</th>
                <th>Phone</th>
                <th>Status</th>
                <th>Retries</th>
                <th>Error</th>
                <th>Action</th>
              </tr>
            </thead>
            <tbody>
              {logs.map((l) => (
                <tr key={l.id}>
                  <td style={{ fontWeight: 600 }}>{l.batch_code}</td>
                  <td>{l.customer_name}</td>
                  <td>{l.recipient_phone}</td>
                  <td>
                    <span className={l.status === 'FAILED' ? 'badge badge-danger' : 'badge badge-secondary'}>
                      {l.status}
                    </span>
                  </td>
                  <td>{l.retry_count}</td>
                  <td style={{ color: 'var(--color-danger)', fontSize: 12 }}>
                    {l.error_code ? `${l.error_code}: ${l.error_message || ''}` : '—'}
                  </td>
                  <td>
                    {l.status === 'FAILED' && (
                      <button type="button" className="btn btn-outline" style={{ padding: '4px 10px', fontSize: 12 }} onClick={() => void handleRetry(l.id)}>
                        <RefreshCw size={13} /> Retry
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
};

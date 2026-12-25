import React, { useCallback, useEffect, useState } from 'react';
import { useParams, Link } from 'react-router-dom';
import { ArrowLeft, Plus, Trash2, Upload } from 'lucide-react';
import { batchesApi, usersApi } from '../api/endpoints';
import { useAuth } from '../context/AuthContext';
import { ErrorBanner, LoadingState, StatusBadge } from '../components/ui/StateViews';
import type { Batch, PhotoStage, User } from '../types';

const MAX_BATCH_PHOTOS = 10;

interface ItemEditState {
  useEntries: boolean;
  weights: string[];
  hen_count: string;
  before: string;
  after: string;
  rate: string;
}

const summarizeWeightStrings = (weights: string[]) => {
  const valid: number[] = [];
  let hasInvalid = false;
  weights.forEach((raw) => {
    const n = Number(String(raw || '').trim());
    if (!String(raw || '').trim() || !Number.isFinite(n) || n <= 0) {
      hasInvalid = true;
    } else {
      valid.push(Math.round(n * 1000) / 1000);
    }
  });
  const total = Math.round(valid.reduce((s, v) => s + v, 0) * 1000) / 1000;
  return { count: valid.length, total, valid, hasInvalid };
};

export const BatchDetailPage: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const { isAdmin, user } = useAuth();
  const [batch, setBatch] = useState<Batch | null>(null);
  const [activeStaff, setActiveStaff] = useState<User[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const [itemEdits, setItemEdits] = useState<Record<string, ItemEditState>>({});

  const loadBatch = useCallback(async () => {
    if (!id) return;
    setLoading(true);
    try {
      const { data } = await batchesApi.get(Number(id));
      setBatch(data);
      const map: Record<string, ItemEditState> = {};
      data.items.forEach((it) => {
        const entries = it.weight_entries || [];
        const hasEntries = entries.length > 0;
        const hasLegacyMulti = !hasEntries && Number(it.before_cutting_weight_kg || 0) > 0 && it.hen_count > 1;
        let weights: string[] = [];
        if (hasEntries) {
          weights = entries.map((w) => String(w.before_cutting_weight_kg ?? w.weight_kg ?? ''));
        } else if (!hasLegacyMulti) {
          const single = Number(it.before_cutting_weight_kg || 0) > 0 ? String(it.before_cutting_weight_kg) : '';
          weights = [single];
        }
        map[it.hen_type] = {
          useEntries: !hasLegacyMulti,
          weights,
          hen_count: String(it.hen_count),
          before: it.before_cutting_weight_kg || '0.000',
          after: it.after_cutting_weight_kg || '',
          rate: it.selling_rate_per_kg || '',
        };
      });
      setItemEdits(map);
    } catch {
      setError('Could not load batch details.');
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    void loadBatch();
    if (isAdmin) {
      void usersApi.list({ status: 'ACTIVE', role: 'USER' }).then((r) => setActiveStaff(r.data.results));
    }
  }, [loadBatch, isAdmin]);

  const handleSaveWeights = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!batch) return;
    setError(null);
    setSuccess(null);

    const items: Array<{
      hen_type: 'MARGA' | 'MARGEE';
      hen_count?: number;
      before_cutting_weight_kg?: string;
      after_cutting_weight_kg?: string;
      weight_entries?: string[];
      selling_rate_per_kg?: string;
    }> = [];

    for (const it of batch.items) {
      const edit = itemEdits[it.hen_type];
      if (!edit) continue;
      if (edit.useEntries) {
        const sum = summarizeWeightStrings(edit.weights);
        if (sum.count === 0 || sum.hasInvalid) {
          setError(`Enter positive decimal weights for all ${it.hen_type} hen rows before saving.`);
          return;
        }
        const payload: (typeof items)[number] = {
          hen_type: it.hen_type,
          hen_count: sum.count,
          before_cutting_weight_kg: sum.total.toFixed(3),
          weight_entries: sum.valid.map((w) => w.toFixed(3)),
        };
        if (edit.after && Number(edit.after) > 0) payload.after_cutting_weight_kg = edit.after;
        if (isAdmin && edit.rate) payload.selling_rate_per_kg = edit.rate;
        items.push(payload);
      } else {
        const payload: (typeof items)[number] = {
          hen_type: it.hen_type,
          hen_count: Number(edit.hen_count),
        };
        if (Number(edit.before) > 0) payload.before_cutting_weight_kg = edit.before;
        if (edit.after && Number(edit.after) > 0) payload.after_cutting_weight_kg = edit.after;
        if (isAdmin && edit.rate) payload.selling_rate_per_kg = edit.rate;
        items.push(payload);
      }
    }

    setSaving(true);
    try {
      await batchesApi.updateWork(batch.id, { items });
      setSuccess('Batch weights and details saved.');
      await loadBatch();
    } catch {
      setError('Failed to save weights. Ensure after-cutting weight does not exceed before-cutting weight.');
    } finally {
      setSaving(false);
    }
  };

  const handlePhotoUpload = async (stage: PhotoStage, file: File | null) => {
    if (!batch || !file) return;
    if (batch.photos.length >= MAX_BATCH_PHOTOS) {
      setError(`Maximum ${MAX_BATCH_PHOTOS} photos allowed per batch.`);
      return;
    }
    setError(null);
    const formData = new FormData();
    formData.append('photo_stage', stage);
    formData.append('hen_type', 'COMBINED');
    formData.append('image', file);
    try {
      await batchesApi.uploadPhoto(batch.id, formData);
      await loadBatch();
    } catch {
      setError('Photo upload failed (max 10 photos per batch, 5 MB each, valid image required).');
    }
  };

  const handleDeletePhoto = async (photoId: number) => {
    if (!batch) return;
    await batchesApi.deletePhoto(batch.id, photoId);
    await loadBatch();
  };

  if (loading) return <LoadingState label="Loading batch..." />;
  if (!batch) return <ErrorBanner message={error || 'Batch not found.'} />;

  const isLocked = ['SUBMITTED', 'COMPLETED', 'CANCELLED'].includes(batch.status);
  const canSeeRates = isAdmin || Boolean(user?.can_view_rates);
  const beforePhotos = batch.photos.filter((p) => p.photo_stage === 'BEFORE_CUTTING');
  const afterPhotos = batch.photos.filter((p) => p.photo_stage === 'AFTER_CUTTING');
  const totalPhotos = batch.photos.length;

  const combinedStats = batch.items.reduce(
    (acc, it) => {
      const edit = itemEdits[it.hen_type];
      if (edit?.useEntries) {
        const s = summarizeWeightStrings(edit.weights);
        return { count: acc.count + s.count, weight: acc.weight + s.total };
      }
      return {
        count: acc.count + Number(edit?.hen_count ?? it.hen_count ?? 0),
        weight: acc.weight + Number(edit?.before ?? it.before_cutting_weight_kg ?? 0),
      };
    },
    { count: 0, weight: 0 }
  );

  return (
    <div>
      <Link to="/batches" style={{ display: 'inline-flex', alignItems: 'center', gap: 6, marginBottom: 14, fontSize: 14 }}>
        <ArrowLeft size={16} /> Back to Batches
      </Link>

      <div className="card" style={{ marginBottom: 20, display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12 }}>
        <div>
          <h1 style={{ margin: 0, fontSize: 22 }}>{batch.batch_code} — {batch.customer.name}</h1>
          <div style={{ fontSize: 13, color: 'var(--color-text-muted)', marginTop: 4 }}>
            Date: {batch.batch_date} | Preference: {batch.customer.preference}
            {batch.customer.whatsapp_number ? ` | WhatsApp: ${batch.customer.whatsapp_number}` : ''}
          </div>
          {isAdmin && (
            <div style={{ marginTop: 10, display: 'flex', alignItems: 'center', gap: 8 }}>
              <span style={{ fontSize: 13, fontWeight: 600 }}>Assigned Staff:</span>
              {isLocked ? (
                <span style={{ fontSize: 13 }}>{batch.assigned_user_name || 'Unassigned'}</span>
              ) : (
                <select
                  className="select"
                  style={{ width: 220, padding: '5px 8px', fontSize: 13 }}
                  value={batch.assigned_user ?? ''}
                  onChange={async (e) => {
                    const val = e.target.value ? Number(e.target.value) : null;
                    await batchesApi.updateWork(batch.id, { assigned_user_id: val });
                    setSuccess('Batch assignment updated.');
                    await loadBatch();
                  }}
                >
                  <option value="">Unassigned</option>
                  {activeStaff.map((s) => (
                    <option key={s.id} value={s.id}>{s.full_name}</option>
                  ))}
                </select>
              )}
            </div>
          )}
        </div>
        <div style={{ textAlign: 'right' }}>
          <StatusBadge status={batch.status} />
          {isAdmin && (
            <div style={{ marginTop: 6, fontWeight: 700, fontSize: 16 }}>Est. Bill: ₹{batch.estimated_total ?? '0.00'}</div>
          )}
        </div>
      </div>

      <ErrorBanner message={error} />
      {success && <div className="alert-success" style={{ marginBottom: 16 }}>{success}</div>}

      <form onSubmit={handleSaveWeights} className="card" style={{ marginBottom: 20 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14, flexWrap: 'wrap', gap: 10 }}>
          <h2 style={{ margin: 0, fontSize: 17 }}>Hen Counts &amp; Weights (Before vs After Cutting)</h2>
          <div style={{ fontSize: 13, fontWeight: 700, color: 'var(--color-primary)' }}>
            Combined: {combinedStats.count} hens • {combinedStats.weight.toFixed(3)} kg
          </div>
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: 16 }}>
          {batch.items.map((it) => {
            const edit = itemEdits[it.hen_type] || {
              useEntries: true,
              weights: [''],
              hen_count: '',
              before: '',
              after: '',
              rate: '',
            };
            const weightSummary = summarizeWeightStrings(edit.weights);
            return (
              <div key={it.id} style={{ border: '1px solid var(--color-border)', borderRadius: 8, padding: 14 }}>
                <div style={{ fontWeight: 700, color: 'var(--color-secondary)', marginBottom: 10 }}>
                  {it.hen_type} ({it.hen_type === 'MARGA' ? 'Male' : 'Female'})
                </div>
                <div style={{ display: 'grid', gap: 10 }}>
                  {edit.useEntries ? (
                    <div>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
                        <span className="label" style={{ marginBottom: 0 }}>Individual Weights (kg)</span>
                        <span style={{ fontSize: 12, fontWeight: 700, color: 'var(--color-primary)' }}>
                          {weightSummary.count} hens • {weightSummary.total.toFixed(3)} kg
                        </span>
                      </div>
                      <div style={{ display: 'grid', gap: 6 }}>
                        {edit.weights.map((wVal, wIdx) => (
                          <div key={wIdx} style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                            <span style={{ fontSize: 12, fontWeight: 600, minWidth: 50, color: 'var(--color-text-muted)' }}>
                              Hen {wIdx + 1}
                            </span>
                            <input
                              type="number"
                              step="0.001"
                              min="0.001"
                              placeholder="e.g. 2.500"
                              className="input"
                              disabled={isLocked}
                              value={wVal}
                              onChange={(e) => {
                                const next = [...edit.weights];
                                next[wIdx] = e.target.value;
                                setItemEdits({ ...itemEdits, [it.hen_type]: { ...edit, weights: next } });
                              }}
                            />
                            {!isLocked && (
                              <button
                                type="button"
                                className="btn btn-outline"
                                style={{ padding: '6px 8px', color: 'var(--color-danger)' }}
                                onClick={() => {
                                  const next = edit.weights.filter((_, idx) => idx !== wIdx);
                                  setItemEdits({ ...itemEdits, [it.hen_type]: { ...edit, weights: next } });
                                }}
                                title="Remove weight"
                              >
                                <Trash2 size={14} />
                              </button>
                            )}
                          </div>
                        ))}
                      </div>
                      {!isLocked && (
                        <button
                          type="button"
                          className="btn btn-outline"
                          style={{ marginTop: 8, width: '100%', fontSize: 13 }}
                          onClick={() =>
                            setItemEdits({ ...itemEdits, [it.hen_type]: { ...edit, weights: [...edit.weights, ''] } })
                          }
                        >
                          <Plus size={14} /> Add Another Weight
                        </button>
                      )}
                    </div>
                  ) : (
                    <>
                      <div>
                        <label className="label">Hen Count</label>
                        <input
                          type="number"
                          min="1"
                          className="input"
                          disabled={isLocked}
                          value={edit.hen_count}
                          onChange={(e) => setItemEdits({ ...itemEdits, [it.hen_type]: { ...edit, hen_count: e.target.value } })}
                        />
                      </div>
                      <div>
                        <label className="label">Weight (kg) — Used for Billing</label>
                        <input
                          type="number"
                          step="0.001"
                          min="0"
                          className="input"
                          disabled={isLocked}
                          value={edit.before}
                          onChange={(e) => setItemEdits({ ...itemEdits, [it.hen_type]: { ...edit, before: e.target.value } })}
                        />
                      </div>
                    </>
                  )}
                  <div>
                    <label className="label">After-Cutting Weight (kg)</label>
                    <input
                      type="number"
                      step="0.001"
                      min="0"
                      className="input"
                      disabled={isLocked}
                      value={edit.after}
                      onChange={(e) => setItemEdits({ ...itemEdits, [it.hen_type]: { ...edit, after: e.target.value } })}
                    />
                  </div>
                  {canSeeRates && (
                    <div>
                      <label className="label">Selling Rate (₹/kg)</label>
                      <input
                        type="number"
                        step="0.01"
                        className="input"
                        disabled={isLocked || !isAdmin}
                        value={edit.rate}
                        onChange={(e) => setItemEdits({ ...itemEdits, [it.hen_type]: { ...edit, rate: e.target.value } })}
                      />
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>

        {!isLocked && (
          <div style={{ marginTop: 16, display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
            <button type="submit" className="btn btn-outline" disabled={saving}>
              {saving ? 'Saving...' : 'Save Counts & Weights'}
            </button>
            <button
              type="button"
              className="btn btn-primary"
              disabled={saving}
              onClick={async () => {
                if (!window.confirm('Submit this batch? This locks edits, generates the bill, and sends the WhatsApp message.')) return;
                setError(null);
                setSuccess(null);
                setSaving(true);
                try {
                  await batchesApi.submit(batch.id);
                  setSuccess('Batch submitted, bill generated, and WhatsApp notification triggered.');
                  await loadBatch();
                } catch (err: unknown) {
                  const detail =
                    (err as { response?: { data?: { detail?: string } } })?.response?.data?.detail ||
                    'Cannot submit batch. Ensure counts, before/after weights, and before/after photos are uploaded.';
                  setError(detail);
                } finally {
                  setSaving(false);
                }
              }}
            >
              Submit Batch
            </button>
          </div>
        )}
      </form>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: 16 }}>
        {(['BEFORE_CUTTING', 'AFTER_CUTTING'] as PhotoStage[]).map((stage) => {
          const list = stage === 'BEFORE_CUTTING' ? beforePhotos : afterPhotos;
          return (
            <div key={stage} className="card">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
                <div>
                  <h3 style={{ margin: 0, fontSize: 16 }}>
                    {stage === 'BEFORE_CUTTING' ? 'Before-Cutting Photos' : 'After-Cutting Photos'} ({list.length})
                  </h3>
                  <div style={{ fontSize: 12, color: 'var(--color-text-muted)' }}>
                    Batch Photos Total: {totalPhotos}/{MAX_BATCH_PHOTOS}
                  </div>
                </div>
                {!isLocked && totalPhotos < MAX_BATCH_PHOTOS && (
                  <label className="btn btn-secondary" style={{ padding: '6px 12px', fontSize: 13 }}>
                    <Upload size={14} />
                    Upload
                    <input
                      type="file"
                      accept="image/*"
                      hidden
                      onChange={(e) => void handlePhotoUpload(stage, e.target.files?.[0] || null)}
                    />
                  </label>
                )}
              </div>
              {list.length === 0 ? (
                <p style={{ color: 'var(--color-text-muted)', fontSize: 13 }}>No photos uploaded yet.</p>
              ) : (
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(110px, 1fr))', gap: 10 }}>
                  {list.map((p) => (
                    <div key={p.id} style={{ position: 'relative', borderRadius: 6, overflow: 'hidden', border: '1px solid var(--color-border)' }}>
                      <img src={p.image} alt={stage} style={{ width: '100%', height: 90, objectFit: 'cover', display: 'block' }} />
                      {!isLocked && (
                        <button
                          type="button"
                          onClick={() => void handleDeletePhoto(p.id)}
                          className="btn btn-danger"
                          style={{ position: 'absolute', top: 4, right: 4, padding: 4 }}
                          title="Delete photo"
                        >
                          <Trash2 size={12} />
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
};

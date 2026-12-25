import React, { useCallback, useEffect, useState } from 'react';
import {
  Image,
  KeyboardAvoidingView,
  Modal,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { extractApiError } from '../api/client';
import { batchesApi } from '../api/endpoints';
import { useAuth } from '../context/AuthContext';
import {
  AppButton,
  AppCard,
  AppConfirmModal,
  AppInput,
  ErrorBanner,
  LoadingView,
  StatusBadge,
  SuccessBanner,
} from '../components/CommonUI';
import { PALETTE } from '../theme/palette';
import { BatchWeightSummaryCard, WeightEntriesEditor } from '../components/BatchFormSections';
import {
  MAX_BATCH_PHOTOS,
  summarizeWeights,
} from '../utils/batchHelpers';

export default function BatchWorkScreen({ route }) {
  const { batchId } = route.params;
  const { isAdmin, user } = useAuth();
  const [batch, setBatch] = useState(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);
  const [success, setSuccess] = useState(null);
  const [edits, setEdits] = useState({});
  const [previewUri, setPreviewUri] = useState(null);
  const [errorModalMsg, setErrorModalMsg] = useState(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const { data } = await batchesApi.get(batchId);
      setBatch(data);
      const map = {};
      (data.items || []).forEach((it) => {
        const savedEntries = Array.isArray(it.weight_entries) ? it.weight_entries : [];
        const hasEntries = savedEntries.length > 0;
        const hasLegacyAggregate = !hasEntries && Number(it.before_cutting_weight_kg) > 0 && Number(it.hen_count) > 1;
        let initialWeights = [];
        if (hasEntries) {
          initialWeights = savedEntries.map((w) => String(w.weight_kg));
        } else if (!hasLegacyAggregate) {
          const singleWt = Number(it.before_cutting_weight_kg) > 0 ? String(it.before_cutting_weight_kg) : '';
          initialWeights = [singleWt];
        }
        map[it.hen_type] = {
          useEntries: !hasLegacyAggregate,
          weights: initialWeights,
          hen_count: String(it.hen_count ?? ''),
          before: String(it.before_cutting_weight_kg ?? ''),
          after: String(it.after_cutting_weight_kg ?? ''),
        };
      });
      setEdits(map);
    } catch (err) {
      setError(extractApiError(err, 'Failed to load batch details.'));
    } finally {
      setLoading(false);
    }
  }, [batchId]);

  useEffect(() => {
    load();
  }, [load]);

  const handleSubmit = async () => {
    if (saving) return;
    setError(null);
    setSuccess(null);
    setSaving(true);
    try {
      await batchesApi.submit(batch.id);
      setSuccess('Batch submitted and bill generated.');
      await load();
    } catch (err) {
      const msg = extractApiError(
        err,
        'Cannot submit. Ensure weights and at least 1 before-cutting photo are saved.'
      );
      setError(msg);
      setErrorModalMsg(msg);
    } finally {
      setSaving(false);
    }
  };

  if (loading && !batch) return <LoadingView label="Loading batch..." />;
  if (!batch) {
    return (
      <View style={styles.container}>
        <View style={{ padding: 16 }}>
          <ErrorBanner message={error || 'Batch not found.'} />
        </View>
      </View>
    );
  }

  const isLocked = ['SUBMITTED', 'COMPLETED', 'CANCELLED'].includes(batch.status);
  const canSeeRates = isAdmin || Boolean(user?.can_view_rates);
  const beforePhotos = (batch.photos || []).filter((p) => p.photo_stage === 'BEFORE_CUTTING');
  const totalPhotos = (batch.photos || []).length;

  const getItemStats = (henType) => {
    const it = (batch.items || []).find((x) => x.hen_type === henType);
    if (!it) return { enabled: false, count: 0, weight: 0 };
    const e = edits[henType] || {};
    if (e.useEntries) {
      const sum = summarizeWeights(e.weights);
      return { enabled: true, count: sum.count, weight: sum.totalWeight };
    }
    return {
      enabled: true,
      count: Number(e.hen_count ?? it.hen_count) || 0,
      weight: Number(e.before ?? it.before_cutting_weight_kg) || 0,
    };
  };
  const margaStats = getItemStats('MARGA');
  const margeeStats = getItemStats('MARGEE');

  return (
    <KeyboardAvoidingView
      style={styles.container}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      keyboardVerticalOffset={90}
    >
      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 32 }} keyboardShouldPersistTaps="handled">
        <AppCard>
          <View style={styles.rowBetween}>
            <Text style={styles.batchCode}>{batch.batch_code}</Text>
            <StatusBadge status={batch.status} />
          </View>
          <Text style={styles.customerName}>{batch.customer?.name}</Text>
          <Text style={styles.meta}>
            Date: {batch.batch_date} • Preference: {batch.customer?.preference}
          </Text>
          {batch.customer?.address ? <Text style={styles.meta}>Address: {batch.customer.address}</Text> : null}
          {batch.customer?.whatsapp_number ? (
            <Text style={styles.meta}>WhatsApp: {batch.customer.whatsapp_number}</Text>
          ) : null}
          {isAdmin && batch.estimated_total ? (
            <Text style={styles.estBill}>Estimated Bill: ₹{batch.estimated_total}</Text>
          ) : null}
        </AppCard>

        <ErrorBanner message={error} />
        <SuccessBanner message={success} />

        <BatchWeightSummaryCard
          margaEnabled={margaStats.enabled}
          margaCount={margaStats.count}
          margaTotal={margaStats.weight}
          margeeEnabled={margeeStats.enabled}
          margeeCount={margeeStats.count}
          margeeTotal={margeeStats.weight}
          estimatedTotal={canSeeRates ? batch.estimated_total : null}
        />

        {(batch.items || []).map((it) => {
          const val = edits[it.hen_type] || { useEntries: true, weights: [''], hen_count: '', before: '', after: '' };
          return (
            <AppCard key={it.id}>
              <Text style={styles.typeHeader}>
                {it.hen_type} ({it.hen_type === 'MARGA' ? 'Male Hen' : 'Female Hen'})
              </Text>

              {val.useEntries ? (
                <WeightEntriesEditor
                  entries={val.weights}
                  onChangeEntries={() => {}}
                  editable={false}
                  accentColor={PALETTE.secondary}
                />
              ) : (
                <>
                  <AppInput
                    label="Hen Count"
                    keyboardType="numeric"
                    editable={false}
                    value={val.hen_count}
                  />

                  <AppInput
                    label="Weight (kg)"
                    keyboardType="decimal-pad"
                    editable={false}
                    value={val.before}
                  />
                </>
              )}

              {canSeeRates && it.selling_rate_per_kg ? (
                <Text style={[styles.rateText, { marginTop: 10 }]}>
                  Rate: ₹{it.selling_rate_per_kg}/kg{it.line_amount ? ` • Amount: ₹${it.line_amount}` : ''}
                </Text>
              ) : null}
            </AppCard>
          );
        })}

        {!isLocked && (
          <View style={{ marginBottom: 14 }}>
            <AppButton
              title="Submit Batch"
              icon="checkmark-done-circle-outline"
              onPress={handleSubmit}
              loading={saving}
            />
          </View>
        )}

        {[
          { stage: 'BEFORE_CUTTING', title: 'Before-Cutting Photos', list: beforePhotos },
        ].map(({ stage, title, list }) => (
          <AppCard key={stage}>
            <View style={styles.rowBetween}>
              <Text style={styles.photoTitle}>{title} ({list.length})</Text>
              <Text style={styles.photoLimitBadge}>
                Batch Total: {totalPhotos}/{MAX_BATCH_PHOTOS}
              </Text>
            </View>
            {list.length === 0 ? (
              <Text style={styles.meta}>No photos uploaded yet.</Text>
            ) : (
              <View style={styles.photoGrid}>
                {list.map((p) => (
                  <View key={p.id} style={styles.photoBox}>
                    <TouchableOpacity onPress={() => setPreviewUri(p.image)} style={{ flex: 1 }}>
                      <Image source={{ uri: p.image }} style={styles.photoImg} />
                    </TouchableOpacity>
                  </View>
                ))}
              </View>
            )}
          </AppCard>
        ))}

        <Modal visible={Boolean(previewUri)} transparent animationType="fade" onRequestClose={() => setPreviewUri(null)}>
          <TouchableOpacity style={styles.modalBg} activeOpacity={1} onPress={() => setPreviewUri(null)}>
            {previewUri ? <Image source={{ uri: previewUri }} style={styles.modalImg} resizeMode="contain" /> : null}
          </TouchableOpacity>
        </Modal>

        <AppConfirmModal
          visible={Boolean(errorModalMsg)}
          title="Cannot Submit Batch"
          message={errorModalMsg || ''}
          icon="alert-circle"
          tone="danger"
          confirmText="OK"
          showCancel={false}
          onConfirm={() => setErrorModalMsg(null)}
        />
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: PALETTE.background },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 },
  batchCode: { fontSize: 16, fontWeight: '800', color: PALETTE.primary },
  customerName: { fontSize: 18, fontWeight: '700', color: PALETTE.textPrimary, marginBottom: 4 },
  meta: { fontSize: 13, color: PALETTE.textSecondary, marginTop: 2 },
  estBill: { marginTop: 8, fontSize: 15, fontWeight: '800', color: PALETTE.primary },
  typeHeader: { fontSize: 16, fontWeight: '700', color: PALETTE.secondary, marginBottom: 12 },
  rateText: { fontSize: 14, fontWeight: '700', color: PALETTE.primary, marginTop: 2 },
  photoTitle: { fontSize: 15, fontWeight: '700', color: PALETTE.textPrimary, marginBottom: 6 },
  photoLimitBadge: { fontSize: 12, fontWeight: '700', color: PALETTE.primary },
  photoGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  photoBox: { position: 'relative', width: 96, height: 96, borderRadius: 10, overflow: 'hidden', borderWidth: 1, borderColor: PALETTE.border },
  photoImg: { width: '100%', height: '100%' },
  modalBg: { flex: 1, backgroundColor: 'rgba(15,23,42,0.9)', justifyContent: 'center', alignItems: 'center', padding: 16 },
  modalImg: { width: '100%', height: '80%' },
});

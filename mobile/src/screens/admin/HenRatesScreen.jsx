import React, { useCallback, useEffect, useState } from 'react';
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { extractApiError } from '../../api/client';
import { ratesApi } from '../../api/endpoints';
import { AppButton, AppCard, AppInput, AppModalHeader, ErrorBanner, LoadingView, SuccessBanner } from '../../components/CommonUI';
import { PALETTE } from '../../theme/palette';

export default function HenRatesScreen() {
  const [marga, setMarga] = useState(null);
  const [margee, setMargee] = useState(null);
  const [history, setHistory] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState(null);
  const [success, setSuccess] = useState(null);

  const [modalOpen, setModalOpen] = useState(false);
  const [editingRate, setEditingRate] = useState(null);
  const [henType, setHenType] = useState('MARGA');
  const [rateValue, setRateValue] = useState('');
  const [effectiveDate, setEffectiveDate] = useState(new Date().toISOString().slice(0, 10));
  const [reason, setReason] = useState('');
  const [saving, setSaving] = useState(false);

  const load = useCallback(async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true);
    else setLoading(true);
    setError(null);
    try {
      const { data } = await ratesApi.list();
      setMarga(data?.current_rates?.MARGA || null);
      setMargee(data?.current_rates?.MARGEE || null);
      setHistory(data?.history || []);
    } catch (err) {
      setError(extractApiError(err, 'Failed to load hen rates.'));
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    load(false);
  }, [load]);

  const openAdd = (type = 'MARGA') => {
    setEditingRate(null);
    setHenType(type);
    setRateValue('');
    setEffectiveDate(new Date().toISOString().slice(0, 10));
    setReason('');
    setModalOpen(true);
  };

  const openEdit = (rate) => {
    setEditingRate(rate);
    setHenType(rate.hen_type);
    setRateValue(String(rate.selling_rate_per_kg));
    setEffectiveDate(rate.effective_date);
    setReason('');
    setModalOpen(true);
  };

  const handleSave = async () => {
    setError(null);
    setSuccess(null);
    if (!rateValue || Number(rateValue) <= 0) {
      setError('Enter a valid selling rate (> 0).');
      return;
    }
    setSaving(true);
    try {
      if (editingRate) {
        await ratesApi.update(editingRate.id, {
          selling_rate_per_kg: rateValue,
          effective_date: effectiveDate,
          notes: reason.trim() || undefined,
        });
        setSuccess(`${editingRate.hen_type} rate updated.`);
      } else {
        await ratesApi.create({
          hen_type: henType,
          selling_rate_per_kg: rateValue,
          effective_date: effectiveDate,
          notes: reason.trim() || undefined,
        });
        setSuccess(`${henType} rate saved.`);
      }
      setModalOpen(false);
      await load(false);
    } catch (err) {
      setError(extractApiError(err, 'Could not save rate.'));
    } finally {
      setSaving(false);
    }
  };

  if (loading && !marga && !margee) return <LoadingView label="Loading hen rates..." />;

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={{ padding: 16, paddingBottom: 32 }}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => load(true)} colors={[PALETTE.primary]} />}
    >
      <ErrorBanner message={error} />
      <SuccessBanner message={success} />

      <AppButton title="Add New Rate" icon="add-circle-outline" onPress={() => openAdd('MARGA')} style={{ marginBottom: 14 }} />

      {[
        { label: 'Marga (Male Hen)', type: 'MARGA', rate: marga },
        { label: 'Margee (Female Hen)', type: 'MARGEE', rate: margee },
      ].map(({ label, type, rate }) => (
        <AppCard key={type}>
          <View style={styles.rowBetween}>
            <View style={styles.typeBadge}>
              <Text style={styles.typeBadgeText}>{label}</Text>
            </View>
            {rate ? (
              <TouchableOpacity onPress={() => openEdit(rate)} style={styles.editBtn}>
                <Ionicons name="create-outline" size={15} color={PALETTE.primary} />
                <Text style={styles.editBtnText}>Edit Rate</Text>
              </TouchableOpacity>
            ) : (
              <TouchableOpacity onPress={() => openAdd(type)} style={styles.editBtn}>
                <Ionicons name="add" size={15} color={PALETTE.primary} />
                <Text style={styles.editBtnText}>Add</Text>
              </TouchableOpacity>
            )}
          </View>
          {rate ? (
            <>
              <Text style={styles.rateBig}>₹{rate.selling_rate_per_kg} / kg</Text>
              <Text style={styles.meta}>Effective: {rate.effective_date}</Text>
            </>
          ) : (
            <Text style={styles.meta}>No active rate configured yet.</Text>
          )}
        </AppCard>
      ))}

      <AppCard>
        <Text style={styles.sectionTitle}>Rate Change History ({history.length})</Text>
        {history.length === 0 ? (
          <Text style={styles.meta}>No rate changes recorded yet.</Text>
        ) : (
          history.map((h) => (
            <View key={h.id} style={styles.histRow}>
              <View style={{ flex: 1 }}>
                <Text style={styles.histTitle}>
                  {h.hen_type}: {h.previous_rate_per_kg ? `₹${h.previous_rate_per_kg} → ` : 'Initial '}
                  <Text style={{ color: PALETTE.primary }}>₹{h.new_rate_per_kg}/kg</Text>
                </Text>
                <Text style={styles.meta}>
                  By {h.changed_by_name} • {new Date(h.changed_at).toLocaleString()}
                </Text>
              </View>
            </View>
          ))
        )}
      </AppCard>

      <Modal visible={modalOpen} animationType="slide" transparent onRequestClose={() => setModalOpen(false)}>
        <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.modalOverlay}>
          <View style={styles.modalCard}>
            <AppModalHeader
              title={editingRate ? `Edit ${editingRate.hen_type} Rate` : 'Add Hen Rate'}
              subtitle="Historical batch bills keep their original rate"
              onClose={() => setModalOpen(false)}
            />
            <ErrorBanner message={error} />

            {!editingRate && (
              <View style={styles.typeRow}>
                {['MARGA', 'MARGEE'].map((t) => (
                  <TouchableOpacity
                    key={t}
                    onPress={() => setHenType(t)}
                    style={[styles.typeChip, henType === t && styles.typeChipActive]}
                  >
                    <Text style={[styles.typeChipText, henType === t && { color: '#FFFFFF' }]}>{t}</Text>
                  </TouchableOpacity>
                ))}
              </View>
            )}

            <AppInput label="Selling Rate per KG (₹) *" keyboardType="decimal-pad" value={rateValue} onChangeText={setRateValue} />
            <AppInput label="Effective Date (YYYY-MM-DD) *" value={effectiveDate} onChangeText={setEffectiveDate} />
            <AppInput label="Notes / Reason (Optional)" value={reason} onChangeText={setReason} />

            <View style={{ flexDirection: 'row', gap: 10, marginTop: 6 }}>
              <AppButton title="Cancel" variant="outline" onPress={() => setModalOpen(false)} style={{ flex: 1 }} />
              <AppButton title="Save Rate" onPress={handleSave} loading={saving} style={{ flex: 1 }} />
            </View>
          </View>
        </KeyboardAvoidingView>
      </Modal>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: PALETTE.background },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 },
  typeBadge: { backgroundColor: 'rgba(13,148,136,0.12)', paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999 },
  typeBadgeText: { fontSize: 12, fontWeight: '700', color: PALETTE.secondary },
  editBtn: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 10, paddingVertical: 5, borderRadius: 8, borderWidth: 1, borderColor: PALETTE.border },
  editBtnText: { fontSize: 12, fontWeight: '700', color: PALETTE.primary },
  rateBig: { fontSize: 28, fontWeight: '800', color: PALETTE.primary },
  meta: { fontSize: 12, color: PALETTE.textSecondary, marginTop: 4 },
  sectionTitle: { fontSize: 15, fontWeight: '700', color: PALETTE.textPrimary, marginBottom: 8 },
  histRow: { paddingVertical: 10, borderTopWidth: 1, borderColor: PALETTE.border },
  histTitle: { fontSize: 14, fontWeight: '700', color: PALETTE.textPrimary },
  modalOverlay: { flex: 1, backgroundColor: 'rgba(15,23,42,0.5)', justifyContent: 'flex-end' },
  modalCard: { backgroundColor: PALETTE.surface, borderTopLeftRadius: 18, borderTopRightRadius: 18, padding: 20 },
  modalTitle: { fontSize: 18, fontWeight: '800', color: PALETTE.textPrimary, marginBottom: 14 },
  typeRow: { flexDirection: 'row', gap: 8, marginBottom: 12 },
  typeChip: { flex: 1, paddingVertical: 9, borderRadius: 8, borderWidth: 1, borderColor: PALETTE.border, alignItems: 'center' },
  typeChipActive: { backgroundColor: PALETTE.secondary, borderColor: PALETTE.secondary },
  typeChipText: { fontSize: 13, fontWeight: '700', color: PALETTE.textPrimary },
});

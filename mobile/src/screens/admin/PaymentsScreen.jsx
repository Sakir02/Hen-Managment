import React, { useCallback, useEffect, useState } from 'react';
import {
  FlatList,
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
import { billingApi, customersApi } from '../../api/endpoints';
import { AppButton, AppCard, AppInput, EmptyView, ErrorBanner, SuccessBanner } from '../../components/CommonUI';
import { PALETTE } from '../../theme/palette';

const METHODS = ['CASH', 'UPI', 'BANK_TRANSFER', 'OTHER'];

export default function PaymentsScreen({ navigation, route }) {
  const [tab, setTab] = useState('SUMMARY'); // SUMMARY | HISTORY
  const [customers, setCustomers] = useState([]);
  const [payments, setPayments] = useState([]);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState(null);
  const [success, setSuccess] = useState(null);

  // Record Payment Modal
  const [modalOpen, setModalOpen] = useState(false);
  const [payCustomerId, setPayCustomerId] = useState(null);
  const [amount, setAmount] = useState('');
  const [method, setMethod] = useState('CASH');
  const [payDate, setPayDate] = useState(new Date().toISOString().slice(0, 10));
  const [refNo, setRefNo] = useState('');
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);

  const loadAll = useCallback(async () => {
    setRefreshing(true);
    setError(null);
    try {
      const [cRes, pRes] = await Promise.all([customersApi.list(), billingApi.listPayments()]);
      const custs = cRes.data?.results || [];
      setCustomers(custs);
      setPayments(pRes.data?.results || []);
      if (!payCustomerId && custs.length > 0) setPayCustomerId(custs[0].id);
    } catch (err) {
      setError(extractApiError(err, 'Failed to load payment data.'));
    } finally {
      setRefreshing(false);
    }
  }, [payCustomerId]);

  useEffect(() => {
    const unsub = navigation.addListener('focus', loadAll);
    return unsub;
  }, [navigation, loadAll]);

  useEffect(() => {
    if (route?.params?.preselectedCustomerId) {
      setPayCustomerId(route.params.preselectedCustomerId);
      setModalOpen(true);
    }
  }, [route?.params?.preselectedCustomerId]);

  const totalBilled = customers.reduce((acc, c) => acc + Number(c.total_billed || 0), 0);
  const totalPaid = customers.reduce((acc, c) => acc + Number(c.total_paid || 0), 0);
  const totalOutstanding = totalBilled - totalPaid;

  const handleRecordPayment = async () => {
    setError(null);
    setSuccess(null);
    if (!payCustomerId || !amount || Number(amount) <= 0) {
      setError('Select a customer and enter a valid payment amount (> 0).');
      return;
    }
    setSaving(true);
    try {
      await billingApi.recordPayment({
        customer: payCustomerId,
        payment_date: `${payDate}T12:00:00Z`,
        amount,
        method,
        reference_no: refNo.trim() || undefined,
        notes: notes.trim() || undefined,
      });
      setModalOpen(false);
      setAmount('');
      setRefNo('');
      setNotes('');
      setSuccess('Payment recorded successfully.');
      await loadAll();
    } catch (err) {
      setError(extractApiError(err, 'Failed to record payment.'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <View style={styles.container}>
      <View style={styles.topTabs}>
        <View style={{ flexDirection: 'row', gap: 8 }}>
          {[
            { k: 'SUMMARY', label: 'Customer Balances' },
            { k: 'HISTORY', label: 'Payment History' },
          ].map((t) => (
            <TouchableOpacity
              key={t.k}
              onPress={() => setTab(t.k)}
              style={[styles.tabPill, tab === t.k && styles.tabPillActive]}
            >
              <Text style={[styles.tabText, tab === t.k && { color: '#FFFFFF' }]}>{t.label}</Text>
            </TouchableOpacity>
          ))}
        </View>
        <TouchableOpacity onPress={() => setModalOpen(true)} style={styles.payBtn}>
          <Ionicons name="add" size={16} color="#FFFFFF" />
          <Text style={styles.payBtnText}>Record</Text>
        </TouchableOpacity>
      </View>

      <FlatList
        data={tab === 'SUMMARY' ? customers : payments}
        keyExtractor={(item) => `${tab}_${item.id}`}
        contentContainerStyle={{ padding: 16 }}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={loadAll} colors={[PALETTE.primary]} />}
        ListHeaderComponent={
          <>
            <ErrorBanner message={error} />
            <SuccessBanner message={success} />
            <AppCard>
              <View style={styles.kpiRow}>
                <View style={styles.kpiBox}>
                  <Text style={styles.kpiLabel}>Total Bills</Text>
                  <Text style={styles.kpiVal}>₹{totalBilled.toFixed(2)}</Text>
                </View>
                <View style={styles.kpiBox}>
                  <Text style={styles.kpiLabel}>Received</Text>
                  <Text style={[styles.kpiVal, { color: PALETTE.secondary }]}>₹{totalPaid.toFixed(2)}</Text>
                </View>
                <View style={styles.kpiBox}>
                  <Text style={styles.kpiLabel}>Outstanding</Text>
                  <Text style={[styles.kpiVal, { color: PALETTE.danger }]}>₹{totalOutstanding.toFixed(2)}</Text>
                </View>
              </View>
            </AppCard>
          </>
        }
        ListEmptyComponent={
          !refreshing ? (
            <EmptyView
              icon="cash-outline"
              title={tab === 'SUMMARY' ? 'No customers yet' : 'No payments recorded yet'}
              description="Record full or partial customer payments here."
            />
          ) : null
        }
        renderItem={({ item }) =>
          tab === 'SUMMARY' ? (
            <AppCard>
              <View style={styles.rowBetween}>
                <Text style={styles.titleBold}>{item.name}</Text>
                <TouchableOpacity
                  onPress={() => {
                    setPayCustomerId(item.id);
                    setModalOpen(true);
                  }}
                  style={styles.quickPay}
                >
                  <Text style={styles.quickPayText}>+ Pay</Text>
                </TouchableOpacity>
              </View>
              <View style={styles.summaryRow}>
                <Text style={styles.sumText}>Billed: ₹{item.total_billed ?? '0.00'}</Text>
                <Text style={[styles.sumText, { color: PALETTE.secondary }]}>Paid: ₹{item.total_paid ?? '0.00'}</Text>
                <Text style={[styles.sumText, { color: Number(item.outstanding_balance || 0) > 0 ? PALETTE.danger : PALETTE.textPrimary }]}>
                  Due: ₹{item.outstanding_balance ?? '0.00'}
                </Text>
              </View>
            </AppCard>
          ) : (
            <AppCard>
              <View style={styles.rowBetween}>
                <Text style={styles.titleBold}>{item.customer_name}</Text>
                <Text style={[styles.amountVal, item.is_reversed && { color: PALETTE.danger, textDecorationLine: 'line-through' }]}>
                  ₹{item.amount}
                </Text>
              </View>
              <Text style={styles.meta}>
                {String(item.payment_date).slice(0, 10)} • {item.method}
                {item.reference_no ? ` • Ref: ${item.reference_no}` : ''}
              </Text>
              <Text style={styles.meta}>
                Recorded by: {item.recorded_by_name}
                {item.is_reversed ? ` • REVERSED (${item.reversal_reason})` : ''}
              </Text>
            </AppCard>
          )
        }
      />

      <Modal visible={modalOpen} animationType="slide" transparent onRequestClose={() => setModalOpen(false)}>
        <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.modalOverlay}>
          <View style={styles.modalCard}>
            <ScrollView keyboardShouldPersistTaps="handled">
              <Text style={styles.modalTitle}>Record Customer Payment</Text>
              <ErrorBanner message={error} />

              <Text style={styles.label}>Customer *</Text>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, marginBottom: 12 }}>
                {customers.map((c) => (
                  <TouchableOpacity
                    key={c.id}
                    onPress={() => setPayCustomerId(c.id)}
                    style={[styles.chip, payCustomerId === c.id && styles.chipActive]}
                  >
                    <Text style={[styles.chipText, payCustomerId === c.id && { color: '#FFFFFF' }]}>{c.name}</Text>
                  </TouchableOpacity>
                ))}
              </ScrollView>

              <AppInput
                label="Amount (₹) *"
                keyboardType="decimal-pad"
                placeholder="e.g. 1000.00"
                value={amount}
                onChangeText={setAmount}
              />

              <AppInput
                label="Payment Date (YYYY-MM-DD) *"
                value={payDate}
                onChangeText={setPayDate}
              />

              <Text style={styles.label}>Payment Method</Text>
              <View style={styles.methodRow}>
                {METHODS.map((m) => (
                  <TouchableOpacity
                    key={m}
                    onPress={() => setMethod(m)}
                    style={[styles.chip, method === m && styles.chipActive]}
                  >
                    <Text style={[styles.chipText, method === m && { color: '#FFFFFF' }]}>
                      {m.replace('_', ' ')}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>

              <AppInput label="Reference No. (Optional)" value={refNo} onChangeText={setRefNo} />
              <AppInput label="Notes (Optional)" value={notes} onChangeText={setNotes} />

              <View style={{ flexDirection: 'row', gap: 10, marginTop: 8 }}>
                <AppButton title="Cancel" variant="outline" onPress={() => setModalOpen(false)} style={{ flex: 1 }} />
                <AppButton title="Save Payment" onPress={handleRecordPayment} loading={saving} style={{ flex: 1 }} />
              </View>
            </ScrollView>
          </View>
        </KeyboardAvoidingView>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: PALETTE.background },
  topTabs: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 12,
    backgroundColor: PALETTE.surface,
    borderBottomWidth: 1,
    borderColor: PALETTE.border,
  },
  tabPill: { paddingHorizontal: 12, paddingVertical: 7, borderRadius: 999, backgroundColor: PALETTE.background, borderWidth: 1, borderColor: PALETTE.border },
  tabPillActive: { backgroundColor: PALETTE.primary, borderColor: PALETTE.primary },
  tabText: { fontSize: 12, fontWeight: '700', color: PALETTE.textSecondary },
  payBtn: { flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: PALETTE.secondary, paddingHorizontal: 12, paddingVertical: 8, borderRadius: 8 },
  payBtnText: { color: '#FFFFFF', fontSize: 12, fontWeight: '700' },
  kpiRow: { flexDirection: 'row', gap: 8 },
  kpiBox: { flex: 1, backgroundColor: PALETTE.background, padding: 10, borderRadius: 8, borderWidth: 1, borderColor: PALETTE.border },
  kpiLabel: { fontSize: 11, color: PALETTE.textSecondary },
  kpiVal: { fontSize: 14, fontWeight: '800', color: PALETTE.textPrimary, marginTop: 3 },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  titleBold: { fontSize: 15, fontWeight: '800', color: PALETTE.textPrimary },
  quickPay: { backgroundColor: 'rgba(37,99,235,0.1)', paddingHorizontal: 10, paddingVertical: 5, borderRadius: 6 },
  quickPayText: { fontSize: 12, fontWeight: '700', color: PALETTE.primary },
  summaryRow: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 10, paddingTop: 10, borderTopWidth: 1, borderColor: PALETTE.border },
  sumText: { fontSize: 12, fontWeight: '700', color: PALETTE.textPrimary },
  amountVal: { fontSize: 16, fontWeight: '800', color: PALETTE.secondary },
  meta: { fontSize: 12, color: PALETTE.textSecondary, marginTop: 4 },
  modalOverlay: { flex: 1, backgroundColor: 'rgba(15,23,42,0.5)', justifyContent: 'flex-end' },
  modalCard: { backgroundColor: PALETTE.surface, borderTopLeftRadius: 18, borderTopRightRadius: 18, padding: 20, maxHeight: '88%' },
  modalTitle: { fontSize: 18, fontWeight: '800', color: PALETTE.textPrimary, marginBottom: 14 },
  label: { fontSize: 13, fontWeight: '600', color: PALETTE.textPrimary, marginBottom: 6 },
  methodRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 12 },
  chip: { paddingHorizontal: 12, paddingVertical: 8, borderRadius: 8, borderWidth: 1, borderColor: PALETTE.border },
  chipActive: { backgroundColor: PALETTE.primary, borderColor: PALETTE.primary },
  chipText: { fontSize: 12, fontWeight: '700', color: PALETTE.textPrimary },
});

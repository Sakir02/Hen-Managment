import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Image,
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
import { assignmentsApi, billingApi, customersApi, usersApi } from '../../api/endpoints';
import {
  AppButton,
  AppCard,
  AppInput,
  AppModalHeader,
  ErrorBanner,
  LoadingView,
  StatusBadge,
  SuccessBanner,
} from '../../components/CommonUI';
import { PALETTE } from '../../theme/palette';
import { formatKg, generateClientRequestId, sanitizeWeightInput } from '../../utils/batchHelpers';

const PAYMENT_METHODS = ['CASH', 'UPI', 'BANK_TRANSFER', 'OTHER'];

export default function CustomerDetailScreen({ route, navigation }) {
  const { customerId, initialTab, openPaymentModal } = route.params;

  const [activeTab, setActiveTab] = useState(initialTab || 'ORDERS'); // ORDERS | PAYMENTS | INFO
  const [ledger, setLedger] = useState(null);
  const [staff, setStaff] = useState([]);
  const [assignments, setAssignments] = useState([]);
  const [selectedStaffId, setSelectedStaffId] = useState(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [assigning, setAssigning] = useState(false);
  const [error, setError] = useState(null);
  const [success, setSuccess] = useState(null);

  // Photo Preview Modal
  const [previewUri, setPreviewUri] = useState(null);

  // Edit Customer Modal
  const [editModalOpen, setEditModalOpen] = useState(false);
  const [editName, setEditName] = useState('');
  const [editWhatsapp, setEditWhatsapp] = useState('');
  const [editAddress, setEditAddress] = useState('');
  const [editPreference, setEditPreference] = useState('BOTH');
  const [savingCustomer, setSavingCustomer] = useState(false);

  // Record Payment Modal
  const [payModalOpen, setPayModalOpen] = useState(Boolean(openPaymentModal));
  const [payMode, setPayMode] = useState('PARTIAL'); // FULL | PARTIAL
  const [payAmount, setPayAmount] = useState('');
  const [payDate, setPayDate] = useState(new Date().toISOString().slice(0, 10));
  const [payMethod, setPayMethod] = useState('CASH');
  const [payRefNo, setPayRefNo] = useState('');
  const [payNotes, setPayNotes] = useState('');
  const [savingPayment, setSavingPayment] = useState(false);
  const paySubmitLockRef = useRef(false);
  const payClientReqIdRef = useRef(generateClientRequestId());

  // Payment Detail & Reversal Modal (cross-platform iOS + Android)
  const [detailPayment, setDetailPayment] = useState(null);
  const [reverseReason, setReverseReason] = useState('');
  const [reversing, setReversing] = useState(false);

  const load = useCallback(
    async (isRefresh = false) => {
      if (isRefresh) setRefreshing(true);
      else setLoading(true);
      setError(null);
      try {
        const [ledRes, staffRes, assignRes] = await Promise.all([
          customersApi.getLedger(customerId),
          usersApi.listActiveStaff(),
          assignmentsApi.list(),
        ]);
        setLedger(ledRes.data);
        const cust = ledRes.data?.customer;
        if (cust) {
          navigation.setOptions({ title: cust.name });
        }
        const list = staffRes.data?.results || [];
        setStaff(list);
        if (list.length > 0) {
          setSelectedStaffId((prev) => prev || list[0].id);
        }
        const allAssigns = assignRes.data?.results || [];
        setAssignments(allAssigns.filter((a) => a.customer === customerId && a.is_active));
      } catch (err) {
        setError(extractApiError(err, 'Could not load customer details.'));
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [customerId, navigation]
  );

  useEffect(() => {
    load(false);
  }, [load]);

  const openEditModal = () => {
    const cust = ledger?.customer;
    if (!cust) return;
    setEditName(cust.name || '');
    setEditWhatsapp(cust.whatsapp_number || '');
    setEditAddress(cust.address || '');
    setEditPreference(cust.preference || 'BOTH');
    setEditModalOpen(true);
  };

  const handleSaveCustomer = async () => {
    if (!editName.trim() || !editWhatsapp.trim()) {
      setError('Customer Name and WhatsApp Mobile Number are required.');
      return;
    }
    setError(null);
    setSuccess(null);
    setSavingCustomer(true);
    try {
      await customersApi.update(customerId, {
        name: editName.trim(),
        whatsapp_number: editWhatsapp.trim(),
        address: editAddress.trim() || null,
        preference: editPreference,
      });
      setEditModalOpen(false);
      setSuccess('Customer details updated.');
      await load(true);
    } catch (err) {
      setError(extractApiError(err, 'Could not update customer details.'));
    } finally {
      setSavingCustomer(false);
    }
  };

  const openRecordPayment = (mode = 'PARTIAL') => {
    const outstanding = Number(ledger?.summary?.outstanding_balance || 0);
    payClientReqIdRef.current = generateClientRequestId();
    setPayMode(mode);
    setPayAmount(mode === 'FULL' && outstanding > 0 ? outstanding.toFixed(2) : '');
    setPayDate(new Date().toISOString().slice(0, 10));
    setPayMethod('CASH');
    setPayRefNo('');
    setPayNotes('');
    setPayModalOpen(true);
  };

  const switchPayMode = (mode) => {
    setPayMode(mode);
    const outstanding = Number(ledger?.summary?.outstanding_balance || 0);
    if (mode === 'FULL') {
      setPayAmount(outstanding > 0 ? outstanding.toFixed(2) : '');
    } else if (payAmount === outstanding.toFixed(2)) {
      setPayAmount('');
    }
  };

  const handleRecordPayment = async () => {
    if (paySubmitLockRef.current || savingPayment) return;
    setError(null);
    setSuccess(null);

    const amtNum = Number(payAmount);
    if (!payAmount || !Number.isFinite(amtNum) || amtNum <= 0) {
      setError('Enter a valid payment amount greater than ₹0.');
      return;
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(payDate.trim())) {
      setError('Enter payment date in YYYY-MM-DD format.');
      return;
    }

    paySubmitLockRef.current = true;
    setSavingPayment(true);
    try {
      await billingApi.recordPayment({
        customer: customerId,
        payment_date: `${payDate.trim()}T12:00:00Z`,
        amount: amtNum.toFixed(2),
        method: payMethod,
        reference_no: payRefNo.trim() || undefined,
        notes: payNotes.trim() || undefined,
        client_request_id: payClientReqIdRef.current,
      });
      setPayModalOpen(false);
      setActiveTab('PAYMENTS');
      setSuccess(`Payment of ₹${amtNum.toFixed(2)} recorded and outstanding balance updated.`);
      await load(true);
    } catch (err) {
      setError(extractApiError(err, 'Failed to record payment.'));
    } finally {
      setSavingPayment(false);
      paySubmitLockRef.current = false;
    }
  };

  const handleReversePayment = async () => {
    if (!detailPayment) return;
    if (!reverseReason.trim()) {
      setError('Please enter a reason to reverse this payment.');
      return;
    }
    setError(null);
    setSuccess(null);
    setReversing(true);
    try {
      await billingApi.reversePayment(detailPayment.id, reverseReason.trim());
      setDetailPayment(null);
      setReverseReason('');
      setSuccess('Payment reversed and outstanding balance updated.');
      await load(true);
    } catch (err) {
      setError(extractApiError(err, 'Could not reverse payment.'));
    } finally {
      setReversing(false);
    }
  };

  const handleAssign = async () => {
    if (!selectedStaffId) return;
    setError(null);
    setSuccess(null);
    setAssigning(true);
    try {
      await assignmentsApi.assign(customerId, selectedStaffId);
      setSuccess('Customer assigned to cutting staff.');
      await load(true);
    } catch (err) {
      setError(extractApiError(err, 'Could not assign customer.'));
    } finally {
      setAssigning(false);
    }
  };

  if (loading && !ledger) return <LoadingView label="Loading customer details..." />;
  if (!ledger) {
    return (
      <View style={styles.container}>
        <View style={{ padding: 16 }}>
          <ErrorBanner message={error || 'Customer not found.'} />
        </View>
      </View>
    );
  }

  const { customer, summary, orders = [], bills = [], payments = [] } = ledger;
  const outstandingVal = Number(summary?.outstanding_balance || 0);

  return (
    <View style={styles.container}>
      <ScrollView
        contentContainerStyle={{ padding: 16, paddingBottom: 32 }}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => load(true)} colors={[PALETTE.primary]} />}
      >
        <ErrorBanner message={error} />
        <SuccessBanner message={success} />

        {/* A. Customer Information */}
        <AppCard>
          <View style={styles.rowBetween}>
            <View style={{ flex: 1, paddingRight: 8 }}>
              <Text style={styles.name}>{customer.name}</Text>
              <Text style={styles.meta}>WhatsApp: {customer.whatsapp_number}</Text>
              <Text style={styles.meta}>Preference: {customer.preference}</Text>
              {customer.address ? <Text style={styles.meta}>Address: {customer.address}</Text> : null}
            </View>
            <TouchableOpacity onPress={openEditModal} style={styles.editCustBtn}>
              <Ionicons name="create-outline" size={16} color={PALETTE.primary} />
              <Text style={styles.editCustBtnText}>Edit</Text>
            </TouchableOpacity>
          </View>
        </AppCard>

        {/* C. Payment Summary */}
        <AppCard style={styles.summaryCard}>
          <View style={styles.rowBetween}>
            <Text style={styles.sectionTitle}>Payment Summary</Text>
            <TouchableOpacity onPress={() => openRecordPayment('PARTIAL')} style={styles.quickPayPill}>
              <Ionicons name="add" size={16} color="#FFFFFF" />
              <Text style={styles.quickPayPillText}>Record Payment</Text>
            </TouchableOpacity>
          </View>
          <View style={styles.kpiRow}>
            <View style={styles.kpiBox}>
              <Text style={styles.kpiLabel}>Total Bills</Text>
              <Text style={styles.kpiVal}>₹{summary.total_billed}</Text>
            </View>
            <View style={styles.kpiBox}>
              <Text style={styles.kpiLabel}>Received</Text>
              <Text style={[styles.kpiVal, { color: PALETTE.secondary }]}>₹{summary.total_paid}</Text>
            </View>
            <View style={styles.kpiBox}>
              <Text style={styles.kpiLabel}>Outstanding</Text>
              <Text style={[styles.kpiVal, { color: outstandingVal > 0 ? PALETTE.danger : PALETTE.textPrimary }]}>
                ₹{summary.outstanding_balance}
              </Text>
            </View>
          </View>
        </AppCard>

        {/* Segmented Tabs */}
        <View style={styles.tabRow}>
          {[
            { k: 'ORDERS', label: `Orders (${orders.length})` },
            { k: 'PAYMENTS', label: `Payments (${payments.length})` },
            { k: 'INFO', label: `Staff (${assignments.length})` },
          ].map((t) => (
            <TouchableOpacity
              key={t.k}
              onPress={() => setActiveTab(t.k)}
              style={[styles.tabPill, activeTab === t.k && styles.tabPillActive]}
            >
              <Text style={[styles.tabPillText, activeTab === t.k && { color: '#FFFFFF' }]}>{t.label}</Text>
            </TouchableOpacity>
          ))}
        </View>

        {/* B. Order History */}
        {activeTab === 'ORDERS' && (
          <View>
            {orders.length === 0 ? (
              <AppCard>
                <Text style={styles.meta}>No batches or orders recorded for this customer yet.</Text>
              </AppCard>
            ) : (
              orders.map((o) => {
                const items = o.items || [];
                const photos = o.photos || [];
                return (
                  <AppCard key={o.id}>
                    <View style={styles.rowBetween}>
                      <View>
                        <Text style={styles.orderCode}>{o.batch_code}</Text>
                        <Text style={styles.meta}>
                          {o.batch_date} • Staff: {o.assigned_user_name || 'Unassigned'}
                        </Text>
                      </View>
                      <StatusBadge status={o.status} />
                    </View>

                    {items.map((it) => {
                      const entries = it.weight_entries || [];
                      return (
                        <View key={it.id} style={styles.orderItemBox}>
                          <View style={styles.rowBetween}>
                            <Text style={styles.orderItemTitle}>
                              {it.hen_type} ({it.hen_type === 'MARGA' ? 'Male' : 'Female'}) • {it.hen_count} hens
                            </Text>
                            <Text style={styles.orderItemTotal}>
                              {formatKg(it.before_cutting_weight_kg)} kg
                            </Text>
                          </View>

                          {entries.length > 0 && (
                            <Text style={styles.weightsText}>
                              Weights:{' '}
                              {entries
                                .map((w, idx) => `#${w.entry_index || idx + 1}: ${formatKg(w.before_cutting_weight_kg ?? w.weight_kg)}kg`)
                                .join(', ')}
                            </Text>
                          )}

                          <View style={styles.itemMetaRow}>
                            {it.selling_rate_per_kg ? (
                              <Text style={styles.meta}>Applied Rate: ₹{it.selling_rate_per_kg}/kg</Text>
                            ) : null}
                            {it.line_amount ? (
                              <Text style={styles.lineAmtText}>Line Total: ₹{it.line_amount}</Text>
                            ) : null}
                          </View>
                          {it.after_cutting_weight_kg ? (
                            <Text style={styles.meta}>
                              After-Cutting Weight: {formatKg(it.after_cutting_weight_kg)} kg
                            </Text>
                          ) : null}
                        </View>
                      );
                    })}

                    <View style={styles.orderFooter}>
                      <View>
                        <Text style={styles.meta}>
                          Total: {o.combined_hen_count ?? 0} hens • {o.combined_before_weight_kg ?? '0.000'} kg
                        </Text>
                        <Text style={styles.billAmtText}>
                          Bill Amount: ₹{o.bill_amount ?? o.estimated_total ?? '0.00'}
                          {o.bill_number ? ` (${o.bill_number})` : ''}
                        </Text>
                      </View>
                      <TouchableOpacity
                        onPress={() =>
                          navigation.getParent()?.navigate('Batches', {
                            screen: 'BatchWork',
                            params: { batchId: o.id, batchCode: o.batch_code },
                          })
                        }
                        style={styles.openBatchBtn}
                      >
                        <Text style={styles.openBatchBtnText}>Open Batch</Text>
                      </TouchableOpacity>
                    </View>

                    {photos.length > 0 && (
                      <View style={{ marginTop: 10 }}>
                        <Text style={[styles.meta, { fontWeight: '700', marginBottom: 6 }]}>
                          Batch Photos ({photos.length})
                        </Text>
                        <ScrollView horizontal showsHorizontalScrollIndicator={false}>
                          <View style={{ flexDirection: 'row', gap: 8 }}>
                            {photos.map((p) => (
                              <TouchableOpacity key={p.id} onPress={() => setPreviewUri(p.image)}>
                                <Image source={{ uri: p.image }} style={styles.orderThumb} />
                              </TouchableOpacity>
                            ))}
                          </View>
                        </ScrollView>
                      </View>
                    )}
                  </AppCard>
                );
              })
            )}
          </View>
        )}

        {/* D. Payment Management */}
        {activeTab === 'PAYMENTS' && (
          <View>
            <View style={{ flexDirection: 'row', gap: 10, marginBottom: 14 }}>
              <AppButton
                title="Full Payment"
                icon="checkmark-done-outline"
                onPress={() => openRecordPayment('FULL')}
                disabled={outstandingVal <= 0}
                style={{ flex: 1 }}
              />
              <AppButton
                title="Partial Payment"
                variant="secondary"
                icon="cash-outline"
                onPress={() => openRecordPayment('PARTIAL')}
                style={{ flex: 1 }}
              />
            </View>

            <AppCard>
              <Text style={styles.sectionTitle}>Payment History ({payments.length})</Text>
              {payments.length === 0 ? (
                <Text style={styles.meta}>No payments recorded yet.</Text>
              ) : (
                payments.map((p) => (
                  <TouchableOpacity
                    key={p.id}
                    onPress={() => {
                      setReverseReason('');
                      setDetailPayment(p);
                    }}
                    style={styles.listRow}
                  >
                    <View style={{ flex: 1, paddingRight: 8 }}>
                      <Text
                        style={[
                          styles.rowBold,
                          p.is_reversed && { color: PALETTE.danger, textDecorationLine: 'line-through' },
                        ]}
                      >
                        ₹{p.amount} ({p.method})
                      </Text>
                      <Text style={styles.meta}>
                        {String(p.payment_date).slice(0, 10)} • By {p.recorded_by_name}
                        {p.reference_no ? ` • Ref: ${p.reference_no}` : ''}
                      </Text>
                      {p.notes ? <Text style={styles.meta}>Notes: {p.notes}</Text> : null}
                      {p.is_reversed ? (
                        <Text style={[styles.meta, { color: PALETTE.danger, fontWeight: '700' }]}>
                          REVERSED: {p.reversal_reason}
                        </Text>
                      ) : null}
                    </View>
                    <Ionicons name="chevron-forward" size={18} color={PALETTE.textSecondary} />
                  </TouchableOpacity>
                ))
              )}
            </AppCard>

            <AppCard>
              <Text style={styles.sectionTitle}>Customer Bills ({bills.length})</Text>
              {bills.length === 0 ? (
                <Text style={styles.meta}>No bills generated yet.</Text>
              ) : (
                bills.map((b) => (
                  <View key={b.id} style={styles.listRow}>
                    <View>
                      <Text style={styles.rowBold}>{b.bill_number}</Text>
                      <Text style={styles.meta}>
                        Batch: {b.batch_code} • Status: {b.status} • Paid: ₹{b.paid_amount}
                      </Text>
                    </View>
                    <Text style={styles.amountText}>₹{b.net_payable}</Text>
                  </View>
                ))
              )}
            </AppCard>
          </View>
        )}

        {/* Staff Allocation Tab */}
        {activeTab === 'INFO' && (
          <AppCard>
            <Text style={styles.sectionTitle}>Allocate to Cutting Person</Text>
            {staff.length === 0 ? (
              <Text style={styles.meta}>No active cutting staff available.</Text>
            ) : (
              <>
                <View style={styles.chipWrap}>
                  {staff.map((s) => (
                    <TouchableOpacity
                      key={s.id}
                      onPress={() => setSelectedStaffId(s.id)}
                      style={[styles.chip, selectedStaffId === s.id && styles.chipActive]}
                    >
                      <Text style={[styles.chipText, selectedStaffId === s.id && { color: '#FFFFFF' }]}>
                        {s.full_name}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </View>
                <AppButton
                  title="Assign Customer to Staff"
                  variant="secondary"
                  icon="person-add-outline"
                  onPress={handleAssign}
                  loading={assigning}
                  style={{ marginTop: 12 }}
                />
              </>
            )}
            {assignments.length > 0 && (
              <View style={{ marginTop: 12, borderTopWidth: 1, borderColor: PALETTE.border, paddingTop: 10 }}>
                <Text style={[styles.meta, { fontWeight: '700', marginBottom: 6 }]}>Currently Assigned Staff:</Text>
                {assignments.map((a) => (
                  <View key={a.id} style={styles.listRow}>
                    <Text style={styles.rowBold}>{a.assigned_user_name}</Text>
                    <TouchableOpacity
                      onPress={async () => {
                        await assignmentsApi.remove(a.id);
                        setSuccess(`Removed ${a.assigned_user_name} assignment.`);
                        await load(true);
                      }}
                    >
                      <Text style={{ color: PALETTE.danger, fontSize: 12, fontWeight: '700' }}>Remove</Text>
                    </TouchableOpacity>
                  </View>
                ))}
              </View>
            )}
          </AppCard>
        )}
      </ScrollView>

      {/* Edit Customer Modal */}
      <Modal visible={editModalOpen} animationType="slide" transparent onRequestClose={() => setEditModalOpen(false)}>
        <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.modalOverlay}>
          <View style={styles.modalCard}>
            <ScrollView keyboardShouldPersistTaps="handled">
              <AppModalHeader
                title="Edit Customer Details"
                subtitle="Changes sync with Web Admin immediately"
                onClose={() => setEditModalOpen(false)}
              />
              <AppInput label="Customer Name *" value={editName} onChangeText={setEditName} />
              <AppInput
                label="WhatsApp Mobile Number *"
                keyboardType="phone-pad"
                value={editWhatsapp}
                onChangeText={setEditWhatsapp}
              />
              <AppInput label="Address (Optional)" value={editAddress} onChangeText={setEditAddress} multiline />
              <Text style={styles.label}>Hen Preference</Text>
              <View style={styles.chipWrap}>
                {['BOTH', 'MARGA', 'MARGEE'].map((p) => (
                  <TouchableOpacity
                    key={p}
                    onPress={() => setEditPreference(p)}
                    style={[styles.chip, editPreference === p && styles.chipActive]}
                  >
                    <Text style={[styles.chipText, editPreference === p && { color: '#FFFFFF' }]}>{p}</Text>
                  </TouchableOpacity>
                ))}
              </View>
              <View style={{ flexDirection: 'row', gap: 10, marginTop: 14 }}>
                <AppButton title="Cancel" variant="outline" onPress={() => setEditModalOpen(false)} style={{ flex: 1 }} />
                <AppButton title="Update Customer" onPress={handleSaveCustomer} loading={savingCustomer} style={{ flex: 1 }} />
              </View>
            </ScrollView>
          </View>
        </KeyboardAvoidingView>
      </Modal>

      {/* Record Payment Modal */}
      <Modal visible={payModalOpen} animationType="slide" transparent onRequestClose={() => setPayModalOpen(false)}>
        <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.modalOverlay}>
          <View style={styles.modalCard}>
            <ScrollView keyboardShouldPersistTaps="handled">
              <AppModalHeader
                title={`Record Payment — ${customer.name}`}
                subtitle={`Outstanding Balance: ₹${summary.outstanding_balance}`}
                onClose={() => setPayModalOpen(false)}
              />

              <Text style={styles.label}>Payment Type</Text>
              <View style={[styles.chipWrap, { marginBottom: 12 }]}>
                {[
                  { k: 'FULL', label: 'Full Payment' },
                  { k: 'PARTIAL', label: 'Partial Payment' },
                ].map((m) => (
                  <TouchableOpacity
                    key={m.k}
                    onPress={() => switchPayMode(m.k)}
                    style={[styles.chip, payMode === m.k && styles.chipActive]}
                  >
                    <Text style={[styles.chipText, payMode === m.k && { color: '#FFFFFF' }]}>{m.label}</Text>
                  </TouchableOpacity>
                ))}
              </View>

              <AppInput
                label="Amount Received (₹) *"
                keyboardType="decimal-pad"
                placeholder="e.g. 1500.00"
                value={payAmount}
                onChangeText={(t) => setPayAmount(sanitizeWeightInput(t))}
              />
              <AppInput
                label="Payment Date (YYYY-MM-DD) *"
                value={payDate}
                onChangeText={setPayDate}
                placeholder="YYYY-MM-DD"
              />

              <Text style={styles.label}>Payment Method</Text>
              <View style={[styles.chipWrap, { marginBottom: 12 }]}>
                {PAYMENT_METHODS.map((m) => (
                  <TouchableOpacity
                    key={m}
                    onPress={() => setPayMethod(m)}
                    style={[styles.chip, payMethod === m && styles.chipSecondaryActive]}
                  >
                    <Text style={[styles.chipText, payMethod === m && { color: '#FFFFFF' }]}>{m}</Text>
                  </TouchableOpacity>
                ))}
              </View>

              <AppInput label="Reference No. (Optional)" value={payRefNo} onChangeText={setPayRefNo} />
              <AppInput label="Notes (Optional)" value={payNotes} onChangeText={setPayNotes} multiline />

              <View style={{ flexDirection: 'row', gap: 10, marginTop: 12 }}>
                <AppButton title="Cancel" variant="outline" onPress={() => setPayModalOpen(false)} style={{ flex: 1 }} />
                <AppButton title="Save Payment" onPress={handleRecordPayment} loading={savingPayment} style={{ flex: 1 }} />
              </View>
            </ScrollView>
          </View>
        </KeyboardAvoidingView>
      </Modal>

      {/* Payment Details & Reversal Modal */}
      <Modal
        visible={Boolean(detailPayment)}
        animationType="slide"
        transparent
        onRequestClose={() => setDetailPayment(null)}
      >
        <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.modalOverlay}>
          <View style={styles.modalCard}>
            <ScrollView keyboardShouldPersistTaps="handled">
              <AppModalHeader
                title="Payment Details"
                subtitle={customer.name}
                onClose={() => setDetailPayment(null)}
              />
              {detailPayment && (
                <>
                  <View style={styles.detailPair}>
                    <Text style={styles.meta}>Amount</Text>
                    <Text style={styles.amountText}>₹{detailPayment.amount}</Text>
                  </View>
                  <View style={styles.detailPair}>
                    <Text style={styles.meta}>Date</Text>
                    <Text style={styles.rowBold}>{String(detailPayment.payment_date).slice(0, 10)}</Text>
                  </View>
                  <View style={styles.detailPair}>
                    <Text style={styles.meta}>Method</Text>
                    <Text style={styles.rowBold}>{detailPayment.method}</Text>
                  </View>
                  <View style={styles.detailPair}>
                    <Text style={styles.meta}>Reference No.</Text>
                    <Text style={styles.rowBold}>{detailPayment.reference_no || '—'}</Text>
                  </View>
                  <View style={styles.detailPair}>
                    <Text style={styles.meta}>Recorded By</Text>
                    <Text style={styles.rowBold}>{detailPayment.recorded_by_name}</Text>
                  </View>
                  <View style={styles.detailPair}>
                    <Text style={styles.meta}>Status</Text>
                    <Text style={[styles.rowBold, { color: detailPayment.is_reversed ? PALETTE.danger : PALETTE.secondary }]}>
                      {detailPayment.is_reversed ? 'REVERSED' : 'ACTIVE'}
                    </Text>
                  </View>
                  {detailPayment.notes ? (
                    <Text style={[styles.meta, { marginTop: 8 }]}>Notes: {detailPayment.notes}</Text>
                  ) : null}

                  {!detailPayment.is_reversed ? (
                    <View style={{ marginTop: 14, paddingTop: 12, borderTopWidth: 1, borderColor: PALETTE.border }}>
                      <AppInput
                        label="Reversal Reason (to undo this payment)"
                        placeholder="Enter reason for reversal..."
                        value={reverseReason}
                        onChangeText={setReverseReason}
                      />
                      <AppButton
                        title="Reverse Payment"
                        variant="danger"
                        icon="arrow-undo-outline"
                        onPress={handleReversePayment}
                        loading={reversing}
                      />
                    </View>
                  ) : (
                    <Text style={[styles.meta, { color: PALETTE.danger, marginTop: 8 }]}>
                      Reversal Reason: {detailPayment.reversal_reason}
                    </Text>
                  )}

                  <AppButton
                    title="Close"
                    variant="outline"
                    onPress={() => setDetailPayment(null)}
                    style={{ marginTop: 12 }}
                  />
                </>
              )}
            </ScrollView>
          </View>
        </KeyboardAvoidingView>
      </Modal>

      {/* Photo Preview Modal */}
      <Modal visible={Boolean(previewUri)} transparent animationType="fade" onRequestClose={() => setPreviewUri(null)}>
        <TouchableOpacity style={styles.photoModalBg} activeOpacity={1} onPress={() => setPreviewUri(null)}>
          {previewUri ? <Image source={{ uri: previewUri }} style={styles.photoModalImg} resizeMode="contain" /> : null}
        </TouchableOpacity>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: PALETTE.background },
  name: { fontSize: 20, fontWeight: '800', color: PALETTE.textPrimary, marginBottom: 4 },
  meta: { fontSize: 13, color: PALETTE.textSecondary, marginTop: 2 },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  editCustBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: PALETTE.border,
    backgroundColor: PALETTE.background,
  },
  editCustBtnText: { fontSize: 12, fontWeight: '700', color: PALETTE.primary },
  summaryCard: { borderColor: '#BFDBFE' },
  quickPayPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: PALETTE.primary,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 999,
  },
  quickPayPillText: { fontSize: 12, fontWeight: '700', color: '#FFFFFF' },
  kpiRow: { flexDirection: 'row', gap: 8, marginTop: 12 },
  kpiBox: {
    flex: 1,
    backgroundColor: PALETTE.background,
    borderRadius: 8,
    padding: 10,
    borderWidth: 1,
    borderColor: PALETTE.border,
  },
  kpiLabel: { fontSize: 11, color: PALETTE.textSecondary, fontWeight: '600' },
  kpiVal: { fontSize: 15, fontWeight: '800', color: PALETTE.textPrimary, marginTop: 3 },
  tabRow: { flexDirection: 'row', gap: 8, marginBottom: 14 },
  tabPill: {
    flex: 1,
    paddingVertical: 9,
    borderRadius: 10,
    backgroundColor: PALETTE.surface,
    borderWidth: 1,
    borderColor: PALETTE.border,
    alignItems: 'center',
  },
  tabPillActive: { backgroundColor: PALETTE.primary, borderColor: PALETTE.primary },
  tabPillText: { fontSize: 12, fontWeight: '700', color: PALETTE.textPrimary },
  sectionTitle: { fontSize: 15, fontWeight: '700', color: PALETTE.textPrimary, marginBottom: 6 },
  orderCode: { fontSize: 15, fontWeight: '800', color: PALETTE.primary },
  orderItemBox: {
    marginTop: 10,
    padding: 10,
    borderRadius: 8,
    backgroundColor: PALETTE.background,
    borderWidth: 1,
    borderColor: PALETTE.border,
  },
  orderItemTitle: { fontSize: 13, fontWeight: '700', color: PALETTE.secondary },
  orderItemTotal: { fontSize: 13, fontWeight: '800', color: PALETTE.textPrimary },
  weightsText: { fontSize: 12, color: PALETTE.textPrimary, marginTop: 4, lineHeight: 17 },
  itemMetaRow: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 4 },
  lineAmtText: { fontSize: 13, fontWeight: '700', color: PALETTE.primary, marginTop: 2 },
  orderFooter: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 10,
    paddingTop: 10,
    borderTopWidth: 1,
    borderColor: PALETTE.border,
  },
  billAmtText: { fontSize: 14, fontWeight: '800', color: PALETTE.primary, marginTop: 2 },
  openBatchBtn: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
    backgroundColor: '#EFF6FF',
    borderWidth: 1,
    borderColor: '#BFDBFE',
  },
  openBatchBtnText: { fontSize: 12, fontWeight: '700', color: PALETTE.primary },
  orderThumb: { width: 68, height: 68, borderRadius: 8, borderWidth: 1, borderColor: PALETTE.border },
  chipWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: PALETTE.border,
    backgroundColor: PALETTE.background,
  },
  chipActive: { backgroundColor: PALETTE.primary, borderColor: PALETTE.primary },
  chipSecondaryActive: { backgroundColor: PALETTE.secondary, borderColor: PALETTE.secondary },
  chipText: { fontSize: 13, fontWeight: '600', color: PALETTE.textPrimary },
  listRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 10,
    borderTopWidth: 1,
    borderColor: PALETTE.border,
  },
  rowBold: { fontSize: 14, fontWeight: '700', color: PALETTE.textPrimary },
  amountText: { fontSize: 15, fontWeight: '800', color: PALETTE.primary },
  label: { fontSize: 13, fontWeight: '600', color: PALETTE.textPrimary, marginBottom: 6 },
  modalOverlay: { flex: 1, backgroundColor: 'rgba(15,23,42,0.5)', justifyContent: 'flex-end' },
  modalCard: { backgroundColor: PALETTE.surface, borderTopLeftRadius: 18, borderTopRightRadius: 18, padding: 20, maxHeight: '88%' },
  modalTitle: { fontSize: 18, fontWeight: '800', color: PALETTE.textPrimary, marginBottom: 10 },
  detailPair: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderColor: PALETTE.border,
  },
  photoModalBg: { flex: 1, backgroundColor: 'rgba(15,23,42,0.9)', justifyContent: 'center', alignItems: 'center', padding: 16 },
  photoModalImg: { width: '100%', height: '80%' },
});

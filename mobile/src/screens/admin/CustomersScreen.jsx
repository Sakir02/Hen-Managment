import React, { useCallback, useState } from 'react';
import {
  FlatList,
  KeyboardAvoidingView,
  Modal,
  Platform,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { Ionicons } from '@expo/vector-icons';
import { extractApiError } from '../../api/client';
import { assignmentsApi, customersApi, usersApi } from '../../api/endpoints';
import { AppButton, AppCard, AppInput, AppModalHeader, EmptyView, ErrorBanner, SuccessBanner } from '../../components/CommonUI';
import { PALETTE } from '../../theme/palette';

export default function CustomersScreen({ navigation }) {
  const [customers, setCustomers] = useState([]);
  const [staff, setStaff] = useState([]);
  const [search, setSearch] = useState('');
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState(null);
  const [success, setSuccess] = useState(null);

  const [modalVisible, setModalVisible] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [name, setName] = useState('');
  const [whatsapp, setWhatsapp] = useState('');
  const [address, setAddress] = useState('');
  const [preference, setPreference] = useState('BOTH');
  const [selectedStaffIds, setSelectedStaffIds] = useState([]);
  const [saving, setSaving] = useState(false);

  const loadCustomers = useCallback(async () => {
    setRefreshing(true);
    setError(null);
    try {
      const [custRes, staffRes] = await Promise.all([
        customersApi.list(search.trim() || undefined),
        usersApi.listActiveStaff(),
      ]);
      setCustomers(custRes.data?.results || []);
      setStaff(staffRes.data?.results || []);
    } catch (err) {
      setError(extractApiError(err, 'Failed to load customers.'));
    } finally {
      setRefreshing(false);
    }
  }, [search]);

  useFocusEffect(
    useCallback(() => {
      loadCustomers();
    }, [loadCustomers])
  );

  const openAdd = () => {
    setEditingId(null);
    setName('');
    setWhatsapp('');
    setAddress('');
    setPreference('BOTH');
    setSelectedStaffIds(staff.map((s) => s.id));
    setModalVisible(true);
  };

  const openEdit = (c) => {
    setEditingId(c.id);
    setName(c.name);
    setWhatsapp(c.whatsapp_number || '');
    setAddress(c.address || '');
    setPreference(c.preference || 'BOTH');
    setSelectedStaffIds([]);
    setModalVisible(true);
  };

  const toggleStaffAssign = (staffId) => {
    setSelectedStaffIds((prev) =>
      prev.includes(staffId) ? prev.filter((id) => id !== staffId) : [...prev, staffId]
    );
  };

  const handleSave = async () => {
    setError(null);
    setSuccess(null);
    if (!name.trim() || !whatsapp.trim()) {
      setError('Customer name and WhatsApp mobile number are required.');
      return;
    }
    setSaving(true);
    try {
      const payload = {
        name: name.trim(),
        whatsapp_number: whatsapp.trim(),
        address: address.trim() || null,
        preference,
      };
      if (editingId) {
        await customersApi.update(editingId, payload);
        setSuccess('Customer updated.');
      } else {
        const { data: created } = await customersApi.create(payload);
        if (selectedStaffIds.length > 0 && created?.id) {
          await Promise.all(selectedStaffIds.map((uid) => assignmentsApi.assign(created.id, uid)));
        }
        setSuccess(
          selectedStaffIds.length > 0
            ? 'Customer created and assigned to cutting staff.'
            : 'Customer created.'
        );
      }
      setModalVisible(false);
      await loadCustomers();
    } catch (err) {
      setError(extractApiError(err, 'Could not save customer.'));
    } finally {
      setSaving(false);
    }
  };

  const totalPortfolioBilled = customers.reduce((acc, c) => acc + Number(c.total_billed || 0), 0);
  const totalPortfolioPaid = customers.reduce((acc, c) => acc + Number(c.total_paid || 0), 0);
  const totalPortfolioOutstanding = totalPortfolioBilled - totalPortfolioPaid;

  return (
    <View style={styles.container}>
      <View style={styles.searchBar}>
        <View style={styles.searchBox}>
          <Ionicons name="search-outline" size={18} color={PALETTE.textSecondary} />
          <TextInput
            style={styles.searchInput}
            placeholder="Search name or WhatsApp..."
            placeholderTextColor="#94A3B8"
            value={search}
            onChangeText={setSearch}
          />
        </View>
        <TouchableOpacity onPress={openAdd} style={styles.addBtn}>
          <Ionicons name="add-circle-outline" size={18} color="#FFFFFF" />
          <Text style={styles.addBtnText}>Add Customer</Text>
        </TouchableOpacity>
      </View>

      <FlatList
        data={customers}
        keyExtractor={(item) => String(item.id)}
        contentContainerStyle={{ padding: 16, paddingBottom: 28 }}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={loadCustomers} colors={[PALETTE.primary]} />}
        ListHeaderComponent={
          <>
            <ErrorBanner message={error} />
            <SuccessBanner message={success} />
            {customers.length > 0 && (
              <AppCard style={styles.portfolioCard}>
                <View style={styles.portfolioRow}>
                  <View style={styles.portfolioBox}>
                    <Text style={styles.portfolioLabel}>Total Bills</Text>
                    <Text style={styles.portfolioVal}>₹{totalPortfolioBilled.toFixed(2)}</Text>
                  </View>
                  <View style={styles.portfolioBox}>
                    <Text style={styles.portfolioLabel}>Received</Text>
                    <Text style={[styles.portfolioVal, { color: PALETTE.secondary }]}>₹{totalPortfolioPaid.toFixed(2)}</Text>
                  </View>
                  <View style={styles.portfolioBox}>
                    <Text style={styles.portfolioLabel}>Outstanding</Text>
                    <Text style={[styles.portfolioVal, { color: totalPortfolioOutstanding > 0 ? PALETTE.danger : PALETTE.textPrimary }]}>
                      ₹{totalPortfolioOutstanding.toFixed(2)}
                    </Text>
                  </View>
                </View>
              </AppCard>
            )}
          </>
        }
        ListEmptyComponent={
          !refreshing ? (
            <EmptyView
              icon="people-outline"
              title="No customers found"
              description="Add your first customer to allocate orders and manage payments."
              action={<AppButton title="Add Customer" icon="add-circle-outline" onPress={openAdd} />}
            />
          ) : null
        }
        renderItem={({ item }) => (
          <TouchableOpacity
            activeOpacity={0.85}
            onPress={() => navigation.navigate('CustomerDetail', { customerId: item.id, customerName: item.name })}
          >
            <AppCard>
              <View style={styles.rowBetween}>
                <Text style={styles.custName}>{item.name}</Text>
                <View style={styles.prefBadge}>
                  <Text style={styles.prefText}>{item.preference}</Text>
                </View>
              </View>
              <Text style={styles.meta}>WhatsApp: {item.whatsapp_number}</Text>
              {item.address ? <Text style={styles.meta}>{item.address}</Text> : null}

              <View style={styles.summaryRow}>
                <Text style={styles.sumText}>Bills: ₹{item.total_billed ?? '0.00'}</Text>
                <Text style={[styles.sumText, { color: PALETTE.secondary }]}>Paid: ₹{item.total_paid ?? '0.00'}</Text>
                <Text style={[styles.sumText, { color: Number(item.outstanding_balance || 0) > 0 ? PALETTE.danger : PALETTE.textPrimary }]}>
                  Due: ₹{item.outstanding_balance ?? '0.00'}
                </Text>
              </View>

              <View style={styles.actionRow}>
                <TouchableOpacity onPress={() => openEdit(item)} style={styles.smallBtn}>
                  <Ionicons name="create-outline" size={14} color={PALETTE.primary} />
                  <Text style={styles.smallBtnText}>Edit</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  onPress={() =>
                    navigation.navigate('CustomerDetail', {
                      customerId: item.id,
                      customerName: item.name,
                      initialTab: 'PAYMENTS',
                      openPaymentModal: true,
                    })
                  }
                  style={[styles.smallBtn, styles.payQuickBtn]}
                >
                  <Ionicons name="cash-outline" size={14} color="#FFFFFF" />
                  <Text style={[styles.smallBtnText, { color: '#FFFFFF' }]}>Pay</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  onPress={() => navigation.navigate('CustomerDetail', { customerId: item.id, customerName: item.name })}
                  style={styles.smallBtn}
                >
                  <Ionicons name="eye-outline" size={14} color={PALETTE.secondary} />
                  <Text style={[styles.smallBtnText, { color: PALETTE.secondary }]}>
                    Details ({item.order_count ?? 0})
                  </Text>
                </TouchableOpacity>
              </View>
            </AppCard>
          </TouchableOpacity>
        )}
      />

      <Modal visible={modalVisible} animationType="slide" transparent onRequestClose={() => setModalVisible(false)}>
        <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.modalOverlay}>
          <View style={styles.modalCard}>
            <ScrollView keyboardShouldPersistTaps="handled">
              <AppModalHeader
                title={editingId ? 'Edit Customer' : 'Add Customer'}
                subtitle={editingId ? 'Update customer profile & WhatsApp' : 'Save customer & assign cutting staff'}
                onClose={() => setModalVisible(false)}
              />
              <ErrorBanner message={error} />
              <AppInput label="Customer Name *" value={name} onChangeText={setName} />
              <AppInput
                label="WhatsApp Mobile Number *"
                placeholder="+919876543210"
                keyboardType="phone-pad"
                value={whatsapp}
                onChangeText={setWhatsapp}
              />
              <AppInput label="Address (Optional)" value={address} onChangeText={setAddress} multiline />

              <Text style={styles.label}>Hen Preference</Text>
              <View style={styles.prefRow}>
                {['BOTH', 'MARGA', 'MARGEE'].map((p) => (
                  <TouchableOpacity
                    key={p}
                    onPress={() => setPreference(p)}
                    style={[styles.prefChip, preference === p && styles.prefChipActive]}
                  >
                    <Text style={[styles.prefChipText, preference === p && { color: '#FFFFFF' }]}>{p}</Text>
                  </TouchableOpacity>
                ))}
              </View>

              {!editingId && staff.length > 0 && (
                <View style={{ marginTop: 12 }}>
                  <Text style={styles.label}>Assign to Cutting Staff</Text>
                  <View style={styles.staffWrap}>
                    {staff.map((s) => {
                      const active = selectedStaffIds.includes(s.id);
                      return (
                        <TouchableOpacity
                          key={s.id}
                          onPress={() => toggleStaffAssign(s.id)}
                          style={[styles.staffChip, active && styles.staffChipActive]}
                        >
                          <Text style={[styles.staffChipText, active && { color: '#FFFFFF' }]}>
                            {s.full_name}
                          </Text>
                        </TouchableOpacity>
                      );
                    })}
                  </View>
                </View>
              )}

              <View style={{ flexDirection: 'row', gap: 10, marginTop: 14 }}>
                <AppButton title="Cancel" variant="outline" onPress={() => setModalVisible(false)} style={{ flex: 1 }} />
                <AppButton title={editingId ? 'Update' : 'Save'} onPress={handleSave} loading={saving} style={{ flex: 1 }} />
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
  searchBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    padding: 12,
    backgroundColor: PALETTE.surface,
    borderBottomWidth: 1,
    borderColor: PALETTE.border,
  },
  searchBox: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: PALETTE.background,
    borderWidth: 1,
    borderColor: PALETTE.border,
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
  searchInput: { flex: 1, fontSize: 14, color: PALETTE.textPrimary },
  addBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: PALETTE.primary,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 10,
  },
  addBtnText: { color: '#FFFFFF', fontSize: 13, fontWeight: '700' },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 },
  custName: { fontSize: 16, fontWeight: '800', color: PALETTE.textPrimary },
  prefBadge: { backgroundColor: 'rgba(13,148,136,0.12)', paddingHorizontal: 10, paddingVertical: 3, borderRadius: 999 },
  prefText: { fontSize: 11, fontWeight: '700', color: PALETTE.secondary },
  meta: { fontSize: 13, color: PALETTE.textSecondary, marginTop: 2 },
  summaryRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 10,
    paddingTop: 10,
    borderTopWidth: 1,
    borderColor: PALETTE.border,
  },
  sumText: { fontSize: 12, fontWeight: '700', color: PALETTE.textPrimary },
  actionRow: { flexDirection: 'row', gap: 10, marginTop: 10 },
  smallBtn: {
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
  smallBtnText: { fontSize: 12, fontWeight: '700', color: PALETTE.primary },
  payQuickBtn: { backgroundColor: PALETTE.primary, borderColor: PALETTE.primary },
  portfolioCard: { marginBottom: 14, borderColor: '#BFDBFE' },
  portfolioRow: { flexDirection: 'row', gap: 8 },
  portfolioBox: { flex: 1, backgroundColor: PALETTE.background, borderRadius: 8, padding: 10, borderWidth: 1, borderColor: PALETTE.border },
  portfolioLabel: { fontSize: 11, color: PALETTE.textSecondary, fontWeight: '600' },
  portfolioVal: { fontSize: 14, fontWeight: '800', color: PALETTE.textPrimary, marginTop: 2 },
  modalOverlay: { flex: 1, backgroundColor: 'rgba(15,23,42,0.5)', justifyContent: 'flex-end' },
  modalCard: { backgroundColor: PALETTE.surface, borderTopLeftRadius: 18, borderTopRightRadius: 18, padding: 20, maxHeight: '85%' },
  modalTitle: { fontSize: 18, fontWeight: '800', color: PALETTE.textPrimary, marginBottom: 14 },
  label: { fontSize: 13, fontWeight: '600', color: PALETTE.textPrimary, marginBottom: 6 },
  prefRow: { flexDirection: 'row', gap: 8 },
  prefChip: { flex: 1, paddingVertical: 9, borderRadius: 8, borderWidth: 1, borderColor: PALETTE.border, alignItems: 'center' },
  prefChipActive: { backgroundColor: PALETTE.secondary, borderColor: PALETTE.secondary },
  prefChipText: { fontSize: 13, fontWeight: '700', color: PALETTE.textPrimary },
  staffWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  staffChip: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: PALETTE.border,
    backgroundColor: PALETTE.background,
  },
  staffChipActive: { backgroundColor: PALETTE.primary, borderColor: PALETTE.primary },
  staffChipText: { fontSize: 13, fontWeight: '600', color: PALETTE.textPrimary },
});

import React, { useCallback, useEffect, useState } from 'react';
import {
  FlatList,
  KeyboardAvoidingView,
  Modal,
  Platform,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { extractApiError } from '../../api/client';
import { assignmentsApi, customersApi, usersApi } from '../../api/endpoints';
import {
  AppButton,
  AppCard,
  AppConfirmModal,
  AppInput,
  AppModalHeader,
  EmptyView,
  ErrorBanner,
  SuccessBanner,
  UserAvatar,
} from '../../components/CommonUI';
import { PALETTE } from '../../theme/palette';

export default function UsersManageScreen() {
  const [users, setUsers] = useState([]);
  const [customers, setCustomers] = useState([]);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState(null);
  const [success, setSuccess] = useState(null);

  // Create/Edit modal
  const [userModal, setUserModal] = useState(false);
  const [editingUser, setEditingUser] = useState(null);
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [genTemp, setGenTemp] = useState(false);
  const [saving, setSaving] = useState(false);

  // Reset Password modal
  const [resetTarget, setResetTarget] = useState(null);
  const [resetPw, setResetPw] = useState('');
  const [resetGenTemp, setResetGenTemp] = useState(false);

  // Assign Customer modal
  const [assignTarget, setAssignTarget] = useState(null);
  const [assignCustomerId, setAssignCustomerId] = useState(null);
  const [confirmStatusUser, setConfirmStatusUser] = useState(null);

  const load = useCallback(async () => {
    setRefreshing(true);
    setError(null);
    try {
      const [uRes, cRes] = await Promise.all([
        usersApi.list({
          search: search.trim() || undefined,
          status: statusFilter || undefined,
        }),
        customersApi.list(),
      ]);
      setUsers(uRes.data?.results || []);
      const cList = cRes.data?.results || [];
      setCustomers(cList);
      if (!assignCustomerId && cList.length > 0) setAssignCustomerId(cList[0].id);
    } catch (err) {
      setError(extractApiError(err, 'Failed to load users.'));
    } finally {
      setRefreshing(false);
    }
  }, [search, statusFilter, assignCustomerId]);

  useEffect(() => {
    load();
  }, [load]);

  const openCreate = () => {
    setEditingUser(null);
    setFullName('');
    setPhone('');
    setUsername('');
    setPassword('');
    setGenTemp(false);
    setUserModal(true);
  };

  const openEdit = (u) => {
    setEditingUser(u);
    setFullName(u.full_name);
    setPhone(u.phone);
    setUsername(u.username);
    setPassword('');
    setGenTemp(false);
    setUserModal(true);
  };

  const handleSaveUser = async () => {
    setError(null);
    setSuccess(null);
    if (!fullName.trim() || !phone.trim() || !username.trim()) {
      setError('Full name, mobile number, and username are required.');
      return;
    }
    setSaving(true);
    try {
      if (editingUser) {
        await usersApi.update(editingUser.id, {
          full_name: fullName.trim(),
          phone: phone.trim(),
          username: username.trim(),
        });
        setSuccess(`Updated ${fullName.trim()}.`);
      } else {
        const fd = new FormData();
        fd.append('full_name', fullName.trim());
        fd.append('phone', phone.trim());
        fd.append('username', username.trim());
        if (genTemp) {
          fd.append('generate_temp_password', 'true');
        } else {
          if (!password || password.length < 6) {
            setError('Password must be at least 6 characters.');
            setSaving(false);
            return;
          }
          fd.append('password', password);
        }
        const { data } = await usersApi.create(fd);
        setSuccess(
          data.temporary_password
            ? `Created ${data.full_name}. Temp password: ${data.temporary_password}`
            : `Created cutting person ${data.full_name}.`
        );
      }
      setUserModal(false);
      await load();
    } catch (err) {
      setError(extractApiError(err, 'Could not save user.'));
    } finally {
      setSaving(false);
    }
  };

  const toggleActive = (u) => {
    setConfirmStatusUser(u);
  };

  const confirmToggleActive = async () => {
    const u = confirmStatusUser;
    if (!u) return;
    setConfirmStatusUser(null);
    setError(null);
    setSuccess(null);
    try {
      await usersApi.update(u.id, { is_active: !u.is_active });
      setSuccess(`${u.full_name} is now ${!u.is_active ? 'Active' : 'Inactive'}.`);
      await load();
    } catch (err) {
      setError(extractApiError(err, 'Could not update status.'));
    }
  };

  const handleResetPassword = async () => {
    if (!resetTarget) return;
    setError(null);
    setSuccess(null);
    setSaving(true);
    try {
      const { data } = await usersApi.resetPassword(resetTarget.id, {
        new_password: resetGenTemp ? undefined : resetPw,
        generate_temp_password: resetGenTemp,
      });
      setResetTarget(null);
      setResetPw('');
      setResetGenTemp(false);
      setSuccess(
        data.temporary_password
          ? `Password reset for ${resetTarget.full_name}. Temp password: ${data.temporary_password}`
          : `Password reset for ${resetTarget.full_name}.`
      );
    } catch (err) {
      setError(extractApiError(err, 'Could not reset password.'));
    } finally {
      setSaving(false);
    }
  };

  const handleAssignCustomer = async () => {
    if (!assignTarget || !assignCustomerId) return;
    setError(null);
    setSuccess(null);
    setSaving(true);
    try {
      await assignmentsApi.assign(assignCustomerId, assignTarget.id);
      setAssignTarget(null);
      setSuccess(`Assigned customer to ${assignTarget.full_name}.`);
    } catch (err) {
      setError(extractApiError(err, 'Could not assign customer.'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <View style={styles.container}>
      <View style={styles.topBar}>
        <View style={styles.searchBox}>
          <Ionicons name="search-outline" size={17} color={PALETTE.textSecondary} />
          <TextInput
            style={styles.searchInput}
            placeholder="Search name or mobile..."
            placeholderTextColor="#94A3B8"
            value={search}
            onChangeText={setSearch}
          />
        </View>
        <TouchableOpacity onPress={openCreate} style={styles.addBtn}>
          <Ionicons name="person-add-outline" size={16} color="#FFFFFF" />
          <Text style={styles.addBtnText}>Add User</Text>
        </TouchableOpacity>
      </View>

      <View style={styles.filterBar}>
        {[
          { k: '', label: 'All' },
          { k: 'ACTIVE', label: 'Active' },
          { k: 'INACTIVE', label: 'Inactive' },
        ].map((f) => (
          <TouchableOpacity
            key={f.k || 'all'}
            onPress={() => setStatusFilter(f.k)}
            style={[styles.filterPill, statusFilter === f.k && styles.filterActive]}
          >
            <Text style={[styles.filterText, statusFilter === f.k && { color: '#FFFFFF' }]}>{f.label}</Text>
          </TouchableOpacity>
        ))}
      </View>

      <FlatList
        data={users}
        keyExtractor={(item) => String(item.id)}
        contentContainerStyle={{ padding: 16 }}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={load} colors={[PALETTE.primary]} />}
        ListHeaderComponent={
          <>
            <ErrorBanner message={error} />
            <SuccessBanner message={success} />
          </>
        }
        ListEmptyComponent={
          !refreshing ? (
            <EmptyView icon="people-outline" title="No users found" description="Create a cutting-staff account." />
          ) : null
        }
        renderItem={({ item }) => (
          <AppCard>
            <View style={styles.userRow}>
              <UserAvatar uri={item.profile_photo} name={item.full_name} size={44} />
              <View style={{ flex: 1 }}>
                <Text style={styles.name}>{item.full_name}</Text>
                <Text style={styles.meta}>@{item.username} • {item.phone}</Text>
              </View>
              <View style={[styles.statusBadge, { backgroundColor: item.is_active ? 'rgba(13,148,136,0.12)' : PALETTE.dangerBg }]}>
                <Text style={[styles.statusText, { color: item.is_active ? PALETTE.secondary : PALETTE.danger }]}>
                  {item.is_active ? 'Active' : 'Inactive'}
                </Text>
              </View>
            </View>

            <View style={styles.actionRow}>
              <TouchableOpacity onPress={() => openEdit(item)} style={styles.actionChip}>
                <Text style={styles.actionText}>Edit</Text>
              </TouchableOpacity>
              <TouchableOpacity onPress={() => setResetTarget(item)} style={styles.actionChip}>
                <Text style={styles.actionText}>Reset Password</Text>
              </TouchableOpacity>
              {item.role === 'USER' && item.is_active && (
                <TouchableOpacity onPress={() => setAssignTarget(item)} style={styles.actionChip}>
                  <Text style={[styles.actionText, { color: PALETTE.secondary }]}>Assign Customer</Text>
                </TouchableOpacity>
              )}
              {item.role !== 'ADMIN' && (
                <TouchableOpacity onPress={() => toggleActive(item)} style={styles.actionChip}>
                  <Text style={[styles.actionText, { color: item.is_active ? PALETTE.danger : PALETTE.secondary }]}>
                    {item.is_active ? 'Deactivate' : 'Activate'}
                  </Text>
                </TouchableOpacity>
              )}
            </View>
          </AppCard>
        )}
      />

      {/* Create/Edit User Modal */}
      <Modal visible={userModal} animationType="slide" transparent onRequestClose={() => setUserModal(false)}>
        <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.modalOverlay}>
          <View style={styles.modalCard}>
            <ScrollView keyboardShouldPersistTaps="handled">
              <AppModalHeader
                title={editingUser ? 'Edit User' : 'Create Cutting Person'}
                onClose={() => setUserModal(false)}
              />
              <ErrorBanner message={error} />
              <AppInput label="Full Name *" value={fullName} onChangeText={setFullName} />
              <AppInput label="Mobile Number *" keyboardType="phone-pad" value={phone} onChangeText={setPhone} />
              <AppInput label="Username *" autoCapitalize="none" autoCorrect={false} value={username} onChangeText={setUsername} />

              {!editingUser && (
                <>
                  <View style={styles.switchRow}>
                    <Text style={styles.switchLabel}>Auto-generate temporary password</Text>
                    <Switch value={genTemp} onValueChange={setGenTemp} trackColor={{ true: PALETTE.secondary }} />
                  </View>
                  {!genTemp && (
                    <AppInput label="Password *" secureTextEntry value={password} onChangeText={setPassword} />
                  )}
                </>
              )}

              <View style={{ flexDirection: 'row', gap: 10, marginTop: 10 }}>
                <AppButton title="Cancel" variant="outline" onPress={() => setUserModal(false)} style={{ flex: 1 }} />
                <AppButton title="Save" onPress={handleSaveUser} loading={saving} style={{ flex: 1 }} />
              </View>
            </ScrollView>
          </View>
        </KeyboardAvoidingView>
      </Modal>

      {/* Reset Password Modal */}
      <Modal visible={Boolean(resetTarget)} animationType="slide" transparent onRequestClose={() => setResetTarget(null)}>
        <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.modalOverlay}>
          <View style={styles.modalCard}>
            <AppModalHeader
              title="Reset Password"
              subtitle={resetTarget?.full_name}
              onClose={() => setResetTarget(null)}
            />
            <ErrorBanner message={error} />
            <View style={styles.switchRow}>
              <Text style={styles.switchLabel}>Generate temporary password</Text>
              <Switch value={resetGenTemp} onValueChange={setResetGenTemp} trackColor={{ true: PALETTE.secondary }} />
            </View>
            {!resetGenTemp && (
              <AppInput label="New Password *" secureTextEntry value={resetPw} onChangeText={setResetPw} />
            )}
            <View style={{ flexDirection: 'row', gap: 10, marginTop: 8 }}>
              <AppButton title="Cancel" variant="outline" onPress={() => setResetTarget(null)} style={{ flex: 1 }} />
              <AppButton title="Reset" onPress={handleResetPassword} loading={saving} style={{ flex: 1 }} />
            </View>
          </View>
        </KeyboardAvoidingView>
      </Modal>

      {/* Assign Customer Modal */}
      <Modal visible={Boolean(assignTarget)} animationType="slide" transparent onRequestClose={() => setAssignTarget(null)}>
        <View style={styles.modalOverlay}>
          <View style={styles.modalCard}>
            <AppModalHeader
              title="Assign Customer"
              subtitle={assignTarget ? `Assign to ${assignTarget.full_name}` : ''}
              onClose={() => setAssignTarget(null)}
            />
            <ScrollView style={{ maxHeight: 220, marginBottom: 12 }}>
              {customers.map((c) => (
                <TouchableOpacity
                  key={c.id}
                  onPress={() => setAssignCustomerId(c.id)}
                  style={[styles.custRow, assignCustomerId === c.id && styles.custRowActive]}
                >
                  <Text style={[styles.custText, assignCustomerId === c.id && { color: '#FFFFFF' }]}>{c.name}</Text>
                </TouchableOpacity>
              ))}
            </ScrollView>
            <View style={{ flexDirection: 'row', gap: 10 }}>
              <AppButton title="Cancel" variant="outline" onPress={() => setAssignTarget(null)} style={{ flex: 1 }} />
              <AppButton title="Assign" onPress={handleAssignCustomer} loading={saving} style={{ flex: 1 }} />
            </View>
          </View>
        </View>
      </Modal>

      <AppConfirmModal
        visible={Boolean(confirmStatusUser)}
        title={confirmStatusUser?.is_active ? 'Deactivate Account' : 'Activate Account'}
        message={
          confirmStatusUser
            ? `Are you sure you want to ${confirmStatusUser.is_active ? 'deactivate' : 'activate'} ${confirmStatusUser.full_name}?`
            : ''
        }
        icon={confirmStatusUser?.is_active ? 'person-remove-outline' : 'person-add-outline'}
        tone={confirmStatusUser?.is_active ? 'danger' : 'secondary'}
        confirmText={confirmStatusUser?.is_active ? 'Deactivate' : 'Activate'}
        onConfirm={confirmToggleActive}
        onCancel={() => setConfirmStatusUser(null)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: PALETTE.background },
  topBar: { flexDirection: 'row', alignItems: 'center', gap: 8, padding: 12, backgroundColor: PALETTE.surface, borderBottomWidth: 1, borderColor: PALETTE.border },
  searchBox: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: PALETTE.background, borderWidth: 1, borderColor: PALETTE.border, borderRadius: 10, paddingHorizontal: 10, paddingVertical: 8 },
  searchInput: { flex: 1, fontSize: 14, color: PALETTE.textPrimary },
  addBtn: { flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: PALETTE.primary, paddingHorizontal: 12, paddingVertical: 10, borderRadius: 10 },
  addBtnText: { color: '#FFFFFF', fontSize: 12, fontWeight: '700' },
  filterBar: { flexDirection: 'row', gap: 8, paddingHorizontal: 16, paddingTop: 10 },
  filterPill: { paddingHorizontal: 14, paddingVertical: 6, borderRadius: 999, backgroundColor: PALETTE.surface, borderWidth: 1, borderColor: PALETTE.border },
  filterActive: { backgroundColor: PALETTE.primary, borderColor: PALETTE.primary },
  filterText: { fontSize: 12, fontWeight: '700', color: PALETTE.textSecondary },
  userRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  name: { fontSize: 15, fontWeight: '800', color: PALETTE.textPrimary },
  meta: { fontSize: 12, color: PALETTE.textSecondary, marginTop: 2 },
  statusBadge: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999 },
  statusText: { fontSize: 11, fontWeight: '700' },
  actionRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 12, paddingTop: 10, borderTopWidth: 1, borderColor: PALETTE.border },
  actionChip: { paddingHorizontal: 10, paddingVertical: 6, borderRadius: 8, borderWidth: 1, borderColor: PALETTE.border, backgroundColor: PALETTE.background },
  actionText: { fontSize: 12, fontWeight: '700', color: PALETTE.primary },
  modalOverlay: { flex: 1, backgroundColor: 'rgba(15,23,42,0.5)', justifyContent: 'flex-end' },
  modalCard: { backgroundColor: PALETTE.surface, borderTopLeftRadius: 18, borderTopRightRadius: 18, padding: 20, maxHeight: '88%' },
  modalTitle: { fontSize: 18, fontWeight: '800', color: PALETTE.textPrimary, marginBottom: 14 },
  switchRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 },
  switchLabel: { fontSize: 13, fontWeight: '600', color: PALETTE.textPrimary },
  custRow: { padding: 12, borderRadius: 8, borderWidth: 1, borderColor: PALETTE.border, marginBottom: 8 },
  custRowActive: { backgroundColor: PALETTE.primary, borderColor: PALETTE.primary },
  custText: { fontSize: 14, fontWeight: '700', color: PALETTE.textPrimary },
});

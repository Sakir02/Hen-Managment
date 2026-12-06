import React, { useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  TouchableOpacity,
  Modal,
  TextInput,
  ScrollView,
  KeyboardAvoidingView,
  Platform,
} from 'react-native';
import { tokens } from '../styles/tokens';
import { useAdminData } from '../context/AdminDataContext';
import Icon2D from '../components/common/Icon2D';
import EmptyState from '../components/common/EmptyState';

const CATEGORIES = ['Weighing & Intake', 'Payment Collection', 'Farm Operations', 'Dispatch'];
const PRIORITIES = ['HIGH', 'MEDIUM', 'LOW'];

export default function WorkAssignmentsScreen({ mode = 'admin', onBack }) {
  const {
    currentUser,
    staffUsers,
    workAssignments,
    addWorkAssignment,
    updateWorkAssignmentStatus,
    deleteWorkAssignment,
  } = useAdminData();

  const isAdmin = mode === 'admin';
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [isModalOpen, setIsModalOpen] = useState(false);

  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState(CATEGORIES[0]);
  const [priority, setPriority] = useState('MEDIUM');
  const [dueDate, setDueDate] = useState('Today, 05:00 PM');
  const [assignedToId, setAssignedToId] = useState(
    staffUsers.find(u => u.role !== 'Super Admin')?.id || staffUsers[0]?.id || ''
  );
  const [errorMsg, setErrorMsg] = useState('');

  const visibleTasks = workAssignments.filter((t) => {
    if (!isAdmin && currentUser?.id) {
      const assignedToMe = t.assignedToId === currentUser.id;
      if (!assignedToMe) return false;
    }
    if (statusFilter === 'ALL') return true;
    return t.status === statusFilter;
  });

  const handleCreateTask = () => {
    if (!title.trim()) {
      setErrorMsg('Please enter a task title.');
      return;
    }
    addWorkAssignment({
      title: title.trim(),
      description: description.trim(),
      category,
      priority,
      dueDate: dueDate.trim() || 'Today',
      assignedToId,
    });
    setTitle('');
    setDescription('');
    setErrorMsg('');
    setIsModalOpen(false);
  };

  const getStatusStyle = (status) => {
    if (status === 'COMPLETED') return { bg: '#DCFCE7', text: '#16A34A', label: 'Completed' };
    if (status === 'IN_PROGRESS') return { bg: '#DBEAFE', text: '#2563EB', label: 'In Progress' };
    return { bg: '#FEF3C7', text: '#D97706', label: 'Pending' };
  };

  const getPriorityStyle = (prio) => {
    if (prio === 'HIGH') return { bg: '#FEE2E2', text: '#DC2626' };
    if (prio === 'LOW') return { bg: '#F1F5F9', text: '#64748B' };
    return { bg: '#CCFBF1', text: '#0F766E' };
  };

  const filters = [
    { key: 'ALL', label: 'All' },
    { key: 'PENDING', label: 'Pending' },
    { key: 'IN_PROGRESS', label: 'In Progress' },
    { key: 'COMPLETED', label: 'Completed' },
  ];

  const activeStaff = staffUsers.filter(u => u.status === 'ACTIVE');

  return (
    <View style={styles.container}>
      {onBack ? (
        <View style={styles.navBar}>
          <TouchableOpacity style={styles.backBtn} onPress={onBack}>
            <Text style={styles.backBtnText}>← Back</Text>
          </TouchableOpacity>
          <Text style={styles.screenTitle}>
            {isAdmin ? 'Work Assignments' : 'My Assigned Tasks'}
          </Text>
        </View>
      ) : null}

      <View style={styles.filterWrap}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filterRow}>
          {filters.map((f) => {
            const active = statusFilter === f.key;
            return (
              <TouchableOpacity
                key={f.key}
                style={[styles.filterChip, active && styles.filterChipActive]}
                onPress={() => setStatusFilter(f.key)}
              >
                <Text style={[styles.filterText, active && styles.filterTextActive]}>{f.label}</Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>
      </View>

      <FlatList
        data={visibleTasks}
        keyExtractor={(item) => item.id}
        contentContainerStyle={styles.listContent}
        showsVerticalScrollIndicator={false}
        ListEmptyComponent={
          <EmptyState
            icon="document"
            title="No Tasks Found"
            description={
              isAdmin
                ? 'Assign weighing, collection, or farm duties to your staff.'
                : 'No tasks are currently assigned to you.'
            }
            actionLabel={isAdmin ? '+ Assign New Task' : undefined}
            onAction={isAdmin ? () => setIsModalOpen(true) : undefined}
          />
        }
        renderItem={({ item }) => {
          const st = getStatusStyle(item.status);
          const pr = getPriorityStyle(item.priority);
          return (
            <View style={styles.taskCard}>
              <View style={styles.taskTopRow}>
                <View style={[styles.badge, { backgroundColor: st.bg }]}>
                  <Text style={[styles.badgeText, { color: st.text }]}>{st.label}</Text>
                </View>
                <View style={[styles.badge, { backgroundColor: pr.bg }]}>
                  <Text style={[styles.badgeText, { color: pr.text }]}>{item.priority}</Text>
                </View>
                <Text style={styles.categoryText}>{item.category}</Text>
              </View>

              <Text style={styles.taskTitle}>{item.title}</Text>
              {item.description ? <Text style={styles.taskDesc}>{item.description}</Text> : null}

              <View style={styles.metaRow}>
                <Text style={styles.metaText}>Assignee: {item.assignedToName}</Text>
                <Text style={styles.metaText}>Due: {item.dueDate}</Text>
              </View>

              <View style={styles.actionsRow}>
                {item.status === 'PENDING' ? (
                  <TouchableOpacity
                    style={[styles.actionBtn, styles.startBtn]}
                    onPress={() => updateWorkAssignmentStatus(item.id, 'IN_PROGRESS')}
                  >
                    <Text style={styles.startBtnText}>▶ Start Work</Text>
                  </TouchableOpacity>
                ) : null}

                {item.status !== 'COMPLETED' ? (
                  <TouchableOpacity
                    style={[styles.actionBtn, styles.completeBtn]}
                    onPress={() => updateWorkAssignmentStatus(item.id, 'COMPLETED')}
                  >
                    <Text style={styles.completeBtnText}>✓ Mark Completed</Text>
                  </TouchableOpacity>
                ) : null}

                {isAdmin ? (
                  <TouchableOpacity
                    style={[styles.actionBtn, styles.deleteBtn]}
                    onPress={() => deleteWorkAssignment(item.id)}
                  >
                    <Icon2D name="trash" size={16} color="#DC2626" />
                  </TouchableOpacity>
                ) : null}
              </View>
            </View>
          );
        }}
      />

      {isAdmin ? (
        <TouchableOpacity
          style={styles.fab}
          onPress={() => setIsModalOpen(true)}
          activeOpacity={0.85}
        >
          <Icon2D name="plus" size={20} color="#FFFFFF" />
          <Text style={styles.fabText}>Assign Task</Text>
        </TouchableOpacity>
      ) : null}

      {/* Admin Assign Task Modal */}
      <Modal visible={isModalOpen} transparent animationType="slide" onRequestClose={() => setIsModalOpen(false)}>
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
          style={styles.modalOverlay}
        >
          <View style={styles.modalSheet}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Assign Work Task</Text>
              <TouchableOpacity onPress={() => setIsModalOpen(false)}>
                <Icon2D name="close" size={22} color="#64748B" />
              </TouchableOpacity>
            </View>

            <ScrollView showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
              {errorMsg ? <Text style={styles.errorText}>{errorMsg}</Text> : null}

              <Text style={styles.inputLabel}>Task Title *</Text>
              <TextInput
                style={styles.input}
                placeholder="e.g. Weigh 20 Marga hens at Patel Farm"
                placeholderTextColor={tokens.colors.textMuted}
                value={title}
                onChangeText={(t) => { setTitle(t); setErrorMsg(''); }}
              />

              <Text style={styles.inputLabel}>Assign To Staff / Worker *</Text>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipScroll}>
                {activeStaff.map((u) => {
                  const selected = u.id === assignedToId;
                  return (
                    <TouchableOpacity
                      key={u.id}
                      style={[styles.selectChip, selected && styles.selectChipActive]}
                      onPress={() => setAssignedToId(u.id)}
                    >
                      <Text style={[styles.selectChipText, selected && styles.selectChipTextActive]}>
                        {u.name}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </ScrollView>

              <Text style={styles.inputLabel}>Category</Text>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipScroll}>
                {CATEGORIES.map((c) => {
                  const selected = c === category;
                  return (
                    <TouchableOpacity
                      key={c}
                      style={[styles.selectChip, selected && styles.selectChipActive]}
                      onPress={() => setCategory(c)}
                    >
                      <Text style={[styles.selectChipText, selected && styles.selectChipTextActive]}>{c}</Text>
                    </TouchableOpacity>
                  );
                })}
              </ScrollView>

              <Text style={styles.inputLabel}>Priority</Text>
              <View style={styles.prioRow}>
                {PRIORITIES.map((p) => {
                  const selected = p === priority;
                  return (
                    <TouchableOpacity
                      key={p}
                      style={[styles.selectChip, selected && styles.selectChipActive]}
                      onPress={() => setPriority(p)}
                    >
                      <Text style={[styles.selectChipText, selected && styles.selectChipTextActive]}>{p}</Text>
                    </TouchableOpacity>
                  );
                })}
              </View>

              <Text style={styles.inputLabel}>Due Time</Text>
              <TextInput
                style={styles.input}
                placeholder="e.g. Today, 05:00 PM"
                placeholderTextColor={tokens.colors.textMuted}
                value={dueDate}
                onChangeText={setDueDate}
              />

              <Text style={styles.inputLabel}>Instructions / Notes</Text>
              <TextInput
                style={[styles.input, { minHeight: 70, textAlignVertical: 'top' }]}
                placeholder="Additional details for the operator..."
                placeholderTextColor={tokens.colors.textMuted}
                multiline
                value={description}
                onChangeText={setDescription}
              />

              <TouchableOpacity style={styles.submitBtn} onPress={handleCreateTask} activeOpacity={0.85}>
                <Text style={styles.submitBtnText}>Assign Work Task</Text>
              </TouchableOpacity>
            </ScrollView>
          </View>
        </KeyboardAvoidingView>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: tokens.colors.background },
  navBar: {
    height: 50,
    backgroundColor: tokens.colors.surface,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    borderBottomWidth: 1,
    borderBottomColor: tokens.colors.border,
  },
  backBtn: { marginRight: 12, paddingVertical: 4 },
  backBtnText: { color: tokens.colors.primary, fontWeight: '700', fontSize: 14 },
  screenTitle: { fontSize: 16, fontWeight: '700', color: tokens.colors.textPrimary },
  filterWrap: { backgroundColor: tokens.colors.surface, borderBottomWidth: 1, borderBottomColor: tokens.colors.border },
  filterRow: { paddingHorizontal: 16, paddingVertical: 10, gap: 8 },
  filterChip: {
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderRadius: 999,
    backgroundColor: tokens.colors.background,
    borderWidth: 1,
    borderColor: tokens.colors.border,
  },
  filterChipActive: { backgroundColor: tokens.colors.primary, borderColor: tokens.colors.primary },
  filterText: { fontSize: 12, fontWeight: '600', color: tokens.colors.textSecondary },
  filterTextActive: { color: '#FFFFFF' },
  listContent: { padding: 16, paddingBottom: 100 },
  taskCard: {
    backgroundColor: tokens.colors.surface,
    borderRadius: 12,
    padding: 14,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: tokens.colors.border,
    ...tokens.shadows.card,
  },
  taskTopRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 8, flexWrap: 'wrap' },
  badge: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 6 },
  badgeText: { fontSize: 11, fontWeight: '700' },
  categoryText: { fontSize: 11, color: tokens.colors.textSecondary, fontWeight: '600', marginLeft: 'auto' },
  taskTitle: { fontSize: 15, fontWeight: '700', color: tokens.colors.textPrimary, marginBottom: 4 },
  taskDesc: { fontSize: 13, color: tokens.colors.textSecondary, marginBottom: 10, lineHeight: 18 },
  metaRow: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 10 },
  metaText: { fontSize: 12, color: tokens.colors.textSecondary, fontWeight: '500' },
  actionsRow: { flexDirection: 'row', alignItems: 'center', gap: 8, borderTopWidth: 1, borderTopColor: '#F1F5F9', paddingTop: 10 },
  actionBtn: { paddingHorizontal: 12, paddingVertical: 7, borderRadius: 8 },
  startBtn: { backgroundColor: tokens.colors.primaryLight },
  startBtnText: { fontSize: 12, fontWeight: '700', color: tokens.colors.primary },
  completeBtn: { backgroundColor: '#DCFCE7' },
  completeBtnText: { fontSize: 12, fontWeight: '700', color: '#16A34A' },
  deleteBtn: { marginLeft: 'auto', backgroundColor: '#FEE2E2', paddingHorizontal: 10 },
  fab: {
    position: 'absolute',
    right: 18,
    bottom: 24,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: tokens.colors.primary,
    paddingHorizontal: 18,
    paddingVertical: 13,
    borderRadius: 999,
    ...tokens.shadows.float,
  },
  fabText: { color: '#FFFFFF', fontWeight: '700', fontSize: 14 },
  modalOverlay: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(15, 23, 42, 0.5)' },
  modalSheet: {
    backgroundColor: '#FFFFFF',
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    padding: 20,
    maxHeight: '88%',
  },
  modalHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 },
  modalTitle: { fontSize: 18, fontWeight: '700', color: tokens.colors.textPrimary },
  errorText: { color: '#DC2626', fontSize: 12, fontWeight: '600', marginBottom: 10 },
  inputLabel: { fontSize: 12, fontWeight: '700', color: tokens.colors.textPrimary, marginTop: 10, marginBottom: 6 },
  input: {
    backgroundColor: tokens.colors.background,
    borderWidth: 1,
    borderColor: tokens.colors.border,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
    color: tokens.colors.textPrimary,
  },
  chipScroll: { gap: 8, paddingVertical: 4 },
  prioRow: { flexDirection: 'row', gap: 8 },
  selectChip: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 999,
    backgroundColor: tokens.colors.background,
    borderWidth: 1,
    borderColor: tokens.colors.border,
  },
  selectChipActive: { backgroundColor: tokens.colors.primary, borderColor: tokens.colors.primary },
  selectChipText: { fontSize: 12, fontWeight: '600', color: tokens.colors.textPrimary },
  selectChipTextActive: { color: '#FFFFFF' },
  submitBtn: {
    backgroundColor: tokens.colors.primary,
    borderRadius: 12,
    paddingVertical: 14,
    alignItems: 'center',
    marginTop: 18,
    marginBottom: 20,
  },
  submitBtnText: { color: '#FFFFFF', fontWeight: '700', fontSize: 15 },
});

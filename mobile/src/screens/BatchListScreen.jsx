import React, { useCallback, useState } from 'react';
import { FlatList, RefreshControl, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { extractApiError } from '../api/client';
import { batchesApi } from '../api/endpoints';
import { useAuth } from '../context/AuthContext';
import { AppButton, AppCard, EmptyView, ErrorBanner, StatusBadge } from '../components/CommonUI';
import { PALETTE } from '../theme/palette';

const STATUS_FILTERS = [
  { key: '', label: 'All' },
  { key: 'ALLOCATED', label: 'Allocated' },
  { key: 'IN_PROGRESS', label: 'In Progress' },
  { key: 'SUBMITTED', label: 'Submitted' },
  { key: 'COMPLETED', label: 'Completed' },
];

export default function BatchListScreen({ navigation }) {
  const { isAdmin } = useAuth();
  const [batches, setBatches] = useState([]);
  const [statusFilter, setStatusFilter] = useState('');
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState(null);

  const loadData = useCallback(async () => {
    setRefreshing(true);
    setError(null);
    try {
      const batchRes = await batchesApi.list(statusFilter ? { status: statusFilter } : undefined);
      setBatches(batchRes.data?.results || []);
    } catch (err) {
      setError(extractApiError(err, 'Failed to load batches.'));
    } finally {
      setRefreshing(false);
    }
  }, [statusFilter]);

  useFocusEffect(
    useCallback(() => {
      loadData();
    }, [loadData])
  );

  return (
    <View style={styles.container}>
      <View style={styles.topBar}>
        <View style={styles.filterWrap}>
          {STATUS_FILTERS.map((f) => {
            const active = f.key === statusFilter;
            return (
              <TouchableOpacity
                key={f.key || 'all'}
                onPress={() => setStatusFilter(f.key)}
                style={[styles.filterPill, active && styles.filterPillActive]}
              >
                <Text style={[styles.filterText, active && { color: '#FFFFFF' }]}>{f.label}</Text>
              </TouchableOpacity>
            );
          })}
        </View>
      </View>

      <FlatList
        style={{ flex: 1 }}
        data={batches}
        keyExtractor={(item) => String(item.id)}
        contentContainerStyle={{ padding: 16, paddingTop: 10, paddingBottom: 16 }}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={loadData} colors={[PALETTE.primary]} />}
        ListHeaderComponent={<ErrorBanner message={error} />}
        ListEmptyComponent={
          !refreshing ? (
            <EmptyView
              icon="cube-outline"
              title="No batches found"
              description={
                isAdmin
                  ? 'Tap Allocate Batch below to create a batch for a customer.'
                  : 'Tap New Batch below to create a batch or pull down to refresh.'
              }
            />
          ) : null
        }
        renderItem={({ item }) => (
          <TouchableOpacity
            activeOpacity={0.8}
            onPress={() => navigation.navigate('BatchWork', { batchId: item.id, batchCode: item.batch_code })}
          >
            <AppCard>
              <View style={styles.rowBetween}>
                <Text style={styles.batchCode}>{item.batch_code}</Text>
                <StatusBadge status={item.status} />
              </View>
              <Text style={styles.customerName}>{item.customer?.name}</Text>
              <Text style={styles.meta}>
                Date: {item.batch_date}
                {isAdmin && item.assigned_user_name ? ` • Staff: ${item.assigned_user_name}` : ''}
              </Text>
              <View style={styles.tagRow}>
                {(item.items || []).map((it) => (
                  <View key={it.id} style={styles.typeChip}>
                    <Text style={styles.typeText}>
                      {it.hen_type}: {it.hen_count} ({it.before_cutting_weight_kg} kg)
                    </Text>
                  </View>
                ))}
              </View>
              {isAdmin && item.estimated_total ? (
                <Text style={styles.estTotal}>Est. Total: ₹{item.estimated_total}</Text>
              ) : null}
            </AppCard>
          </TouchableOpacity>
        )}
      />

      <View style={styles.stickyFooter}>
        <AppButton
          title={isAdmin ? 'Allocate Batch' : 'New Batch'}
          variant="secondary"
          icon="add-circle-outline"
          onPress={() => navigation.navigate('BatchCreate')}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: PALETTE.background },
  topBar: {
    paddingHorizontal: 14,
    paddingVertical: 10,
    backgroundColor: PALETTE.surface,
    borderBottomWidth: 1,
    borderColor: PALETTE.border,
  },
  filterWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  filterPill: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 999,
    backgroundColor: PALETTE.background,
    borderWidth: 1,
    borderColor: PALETTE.border,
  },
  filterPillActive: { backgroundColor: PALETTE.primary, borderColor: PALETTE.primary },
  filterText: { fontSize: 12, fontWeight: '700', color: PALETTE.textSecondary },
  stickyFooter: {
    paddingHorizontal: 16,
    paddingVertical: 10,
    backgroundColor: PALETTE.surface,
    borderTopWidth: 1,
    borderColor: PALETTE.border,
  },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 },
  batchCode: { fontSize: 15, fontWeight: '800', color: PALETTE.primary },
  customerName: { fontSize: 16, fontWeight: '700', color: PALETTE.textPrimary, marginBottom: 4 },
  meta: { fontSize: 13, color: PALETTE.textSecondary, marginBottom: 8 },
  tagRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  typeChip: { backgroundColor: 'rgba(13,148,136,0.12)', paddingHorizontal: 10, paddingVertical: 4, borderRadius: 6 },
  typeText: { fontSize: 12, fontWeight: '700', color: PALETTE.secondary },
  estTotal: { marginTop: 8, fontSize: 13, fontWeight: '700', color: PALETTE.textPrimary },
});

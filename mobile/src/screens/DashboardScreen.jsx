import React, { useCallback, useEffect, useState } from 'react';
import { RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { extractApiError } from '../api/client';
import { dashboardApi } from '../api/endpoints';
import { useAuth } from '../context/AuthContext';
import { AppButton, AppCard, ErrorBanner, LoadingView, UserAvatar } from '../components/CommonUI';
import { PALETTE } from '../theme/palette';

export default function DashboardScreen({ navigation }) {
  const { user, isAdmin } = useAuth();
  const [summary, setSummary] = useState(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState(null);

  const load = useCallback(async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true);
    else setLoading(true);
    setError(null);
    try {
      const sumRes = await dashboardApi.getSummary();
      setSummary(sumRes.data);
    } catch (err) {
      setError(extractApiError(err, 'Could not load dashboard summary.'));
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    const unsub = navigation.addListener('focus', () => load(false));
    return unsub;
  }, [navigation, load]);

  if (loading && !summary) {
    return <LoadingView label="Loading dashboard..." />;
  }

  const counts = isAdmin ? summary?.batches : summary?.my_batches;

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={styles.content}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => load(true)} colors={[PALETTE.primary]} />}
    >
      <AppCard style={styles.heroCard}>
        <View style={styles.heroRow}>
          <UserAvatar uri={user?.profile_photo} name={user?.full_name} size={54} />
          <View style={{ flex: 1 }}>
            <Text style={styles.greeting}>Hello, {user?.full_name}</Text>
            <View style={styles.dateRow}>
              <Ionicons name="calendar-outline" size={13} color={PALETTE.textSecondary} />
              <Text style={styles.dateText}>{summary?.date || 'Today'}</Text>
            </View>
          </View>
          <View style={[styles.rolePill, { backgroundColor: isAdmin ? 'rgba(37,99,235,0.12)' : 'rgba(13,148,136,0.12)' }]}>
            <Text style={[styles.roleText, { color: isAdmin ? PALETTE.primary : PALETTE.secondary }]}>
              {isAdmin ? 'Admin' : 'Cutting Staff'}
            </Text>
          </View>
        </View>
      </AppCard>

      <ErrorBanner message={error} />

      <View style={styles.sectionHeaderRow}>
        <Text style={styles.sectionHeading}>Today&apos;s Batches</Text>
        <Text style={styles.totalPill}>
          Total:{' '}
          {(counts?.allocated ?? 0) +
            (counts?.in_progress ?? 0) +
            (counts?.submitted ?? 0) +
            (counts?.completed ?? 0)}
        </Text>
      </View>
      <View style={styles.grid}>
        {[
          {
            label: 'Allocated',
            val: counts?.allocated ?? 0,
            color: PALETTE.warning,
            bg: PALETTE.warningBg,
            icon: 'time-outline',
          },
          {
            label: 'In Progress',
            val: counts?.in_progress ?? 0,
            color: PALETTE.primary,
            bg: 'rgba(37,99,235,0.1)',
            icon: 'cut-outline',
          },
          {
            label: 'Submitted',
            val: counts?.submitted ?? 0,
            color: PALETTE.secondary,
            bg: 'rgba(13,148,136,0.1)',
            icon: 'checkmark-done-outline',
          },
          {
            label: 'Completed',
            val: counts?.completed ?? 0,
            color: PALETTE.secondary,
            bg: 'rgba(13,148,136,0.14)',
            icon: 'ribbon-outline',
          },
        ].map((item) => (
          <AppCard key={item.label} style={styles.statCard}>
            <View style={styles.statTop}>
              <Text style={styles.statLabel}>{item.label}</Text>
              <View style={[styles.statIconWrap, { backgroundColor: item.bg }]}>
                <Ionicons name={item.icon} size={16} color={item.color} />
              </View>
            </View>
            <Text style={[styles.statVal, { color: item.color }]}>{item.val}</Text>
          </AppCard>
        ))}
      </View>

      {isAdmin && (
        <AppCard>
          <Text style={styles.sectionTitle}>Daily Financial Summary</Text>
          <View style={styles.finGrid}>
            <View style={styles.finBox}>
              <Text style={styles.finLabel}>Today&apos;s Billed</Text>
              <Text style={styles.finValue}>₹{summary?.total_billed ?? '0.00'}</Text>
            </View>
            <View style={styles.finBox}>
              <Text style={styles.finLabel}>Received</Text>
              <Text style={[styles.finValue, { color: PALETTE.secondary }]}>₹{summary?.payments_received ?? '0.00'}</Text>
            </View>
            <View style={styles.finBox}>
              <Text style={styles.finLabel}>Total Outstanding</Text>
              <Text style={[styles.finValue, { color: PALETTE.danger }]}>₹{summary?.total_outstanding ?? '0.00'}</Text>
            </View>
            <View style={styles.finBox}>
              <Text style={styles.finLabel}>WhatsApp Failed</Text>
              <Text style={[styles.finValue, { color: (summary?.failed_whatsapp_count ?? 0) > 0 ? PALETTE.danger : PALETTE.textPrimary }]}>
                {summary?.failed_whatsapp_count ?? 0}
              </Text>
            </View>
          </View>
        </AppCard>
      )}

      {isAdmin && (
        <View style={{ flexDirection: 'row', gap: 10, marginTop: 4 }}>
          <AppButton
            title="Hen Rates"
            variant="outline"
            icon="pricetag-outline"
            onPress={() => navigation.navigate('HenRates')}
            style={{ flex: 1 }}
          />
          <AppButton
            title="Manage Users"
            variant="outline"
            icon="people-outline"
            onPress={() => navigation.navigate('UsersManage')}
            style={{ flex: 1 }}
          />
        </View>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: PALETTE.background },
  content: { padding: 16, paddingBottom: 28 },
  heroCard: { marginBottom: 16, borderColor: '#DBEAFE' },
  heroRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  greeting: { fontSize: 18, fontWeight: '800', color: PALETTE.textPrimary },
  dateRow: { flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 3 },
  dateText: { fontSize: 13, color: PALETTE.textSecondary },
  rolePill: { paddingHorizontal: 10, paddingVertical: 5, borderRadius: 999 },
  roleText: { fontSize: 12, fontWeight: '700' },
  sectionHeaderRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 },
  sectionHeading: { fontSize: 15, fontWeight: '800', color: PALETTE.textPrimary },
  totalPill: {
    fontSize: 12,
    fontWeight: '700',
    color: PALETTE.primary,
    backgroundColor: '#EFF6FF',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
  },
  grid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between' },
  statCard: { width: '48.5%' },
  statTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  statLabel: { fontSize: 13, color: PALETTE.textSecondary, fontWeight: '600' },
  statIconWrap: { width: 30, height: 30, borderRadius: 9, alignItems: 'center', justifyContent: 'center' },
  statVal: { fontSize: 28, fontWeight: '800', marginTop: 8 },
  sectionTitle: { fontSize: 15, fontWeight: '700', marginBottom: 4, color: PALETTE.textPrimary },
  finGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginTop: 8 },
  finBox: {
    width: '48%',
    backgroundColor: PALETTE.background,
    padding: 10,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: PALETTE.border,
  },
  finLabel: { fontSize: 12, color: PALETTE.textSecondary },
  finValue: { fontSize: 16, fontWeight: '800', color: PALETTE.textPrimary, marginTop: 4 },
});

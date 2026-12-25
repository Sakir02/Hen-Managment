import React from 'react';
import { StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { AppCard } from './CommonUI';
import { PALETTE } from '../theme/palette';
import { formatKg, parsePositiveWeight, sanitizeWeightInput, summarizeWeights } from '../utils/batchHelpers';

export function WeightEntriesEditor({
  entries,
  onChangeEntries,
  editable = true,
  accentColor = PALETTE.secondary,
  extraFooter = null,
}) {
  const summary = summarizeWeights(entries);

  const handleUpdate = (idx, text) => {
    const next = [...entries];
    next[idx] = sanitizeWeightInput(text);
    onChangeEntries(next);
  };

  const handleAdd = () => {
    onChangeEntries([...entries, '']);
  };

  const handleRemove = (idx) => {
    onChangeEntries(entries.filter((_, i) => i !== idx));
  };

  return (
    <View style={{ marginTop: 10 }}>
      {entries.length === 0 ? (
        <View style={styles.emptyWeightsBox}>
          <Ionicons name="scale-outline" size={18} color={PALETTE.textSecondary} />
          <Text style={styles.emptyWeightsText}>
            No weights entered yet. Tap "+ Add Another Weight" to add at least one hen weight.
          </Text>
        </View>
      ) : (
        entries.map((val, idx) => {
          const parsed = parsePositiveWeight(val);
          const isZeroOrInvalid = String(val ?? '').trim().length > 0 && parsed === null;
          return (
            <View key={`hen-row-${idx}`} style={styles.entryRowWrap}>
              <View style={[styles.henBadge, { borderColor: accentColor }]}>
                <Text style={[styles.henBadgeText, { color: accentColor }]}>Hen {idx + 1}</Text>
              </View>
              <View style={[styles.weightInputWrap, isZeroOrInvalid && styles.weightInputError, !editable && styles.weightInputDisabled]}>
                {editable ? (
                  <TextInput
                    style={styles.weightInput}
                    keyboardType="decimal-pad"
                    placeholder="e.g. 2.500"
                    placeholderTextColor="#94A3B8"
                    value={String(val ?? '')}
                    onChangeText={(text) => handleUpdate(idx, text)}
                  />
                ) : (
                  <Text style={styles.weightReadOnly}>{formatKg(val)}</Text>
                )}
                <Text style={styles.unitLabel}>kg</Text>
              </View>
              {editable && (
                <TouchableOpacity
                  onPress={() => handleRemove(idx)}
                  style={styles.removeBtn}
                  accessibilityLabel={`Remove Hen ${idx + 1}`}
                >
                  <Ionicons name="trash-outline" size={16} color={PALETTE.danger} />
                  <Text style={styles.removeBtnText}>Remove</Text>
                </TouchableOpacity>
              )}
            </View>
          );
        })
      )}

      {editable && (
        <TouchableOpacity
          onPress={handleAdd}
          style={[styles.addWeightBtn, { borderColor: accentColor }]}
          activeOpacity={0.75}
        >
          <Ionicons name="add-circle-outline" size={18} color={accentColor} />
          <Text style={[styles.addWeightText, { color: accentColor }]}>Add Another Weight</Text>
        </TouchableOpacity>
      )}

      <View style={styles.autoTotalsBox}>
        <View style={styles.totalStat}>
          <Text style={styles.totalStatLabel}>Total Hen Count</Text>
          <Text style={styles.totalStatValue}>{summary.count}</Text>
        </View>
        <View style={styles.totalDivider} />
        <View style={styles.totalStat}>
          <Text style={styles.totalStatLabel}>Weight</Text>
          <Text style={styles.totalStatValue}>{formatKg(summary.totalWeight)} kg</Text>
        </View>
      </View>

      {extraFooter}
    </View>
  );
}

export function BatchWeightSummaryCard({
  margaCount = 0,
  margaTotal = 0,
  margeeCount = 0,
  margeeTotal = 0,
  margaEnabled = true,
  margeeEnabled = true,
  estimatedTotal = null,
}) {
  const combinedCount = (margaEnabled ? Number(margaCount) : 0) + (margeeEnabled ? Number(margeeCount) : 0);
  const combinedWeight = (margaEnabled ? Number(margaTotal) : 0) + (margeeEnabled ? Number(margeeTotal) : 0);

  return (
    <AppCard style={styles.summaryCard}>
      <View style={styles.summaryHeader}>
        <Ionicons name="calculator-outline" size={18} color={PALETTE.primary} />
        <Text style={styles.summaryTitle}>Batch Weight Summary</Text>
      </View>

      <View style={styles.summaryRow}>
        <Text style={styles.summaryLabel}>Marga Count / Weight</Text>
        <Text style={styles.summaryVal}>
          {margaEnabled ? `${margaCount} hens  •  ${formatKg(margaTotal)} kg` : 'Not selected'}
        </Text>
      </View>

      <View style={styles.summaryRow}>
        <Text style={styles.summaryLabel}>Margee Count / Weight</Text>
        <Text style={styles.summaryVal}>
          {margeeEnabled ? `${margeeCount} hens  •  ${formatKg(margeeTotal)} kg` : 'Not selected'}
        </Text>
      </View>

      <View style={styles.combinedBanner}>
        <View style={{ flex: 1 }}>
          <Text style={styles.combinedLabel}>Combined Hen Count</Text>
          <Text style={styles.combinedValue}>{combinedCount} hens</Text>
        </View>
        <View style={styles.combinedDivider} />
        <View style={{ flex: 1, alignItems: 'flex-end' }}>
          <Text style={styles.combinedLabel}>Combined Total Weight</Text>
          <Text style={styles.combinedValue}>{formatKg(combinedWeight)} kg</Text>
        </View>
      </View>

      {estimatedTotal !== null && estimatedTotal !== undefined ? (
        <View style={styles.estBillRow}>
          <Text style={styles.estBillLabel}>Estimated Bill</Text>
          <Text style={styles.estBillVal}>₹{estimatedTotal}</Text>
        </View>
      ) : null}
    </AppCard>
  );
}

const styles = StyleSheet.create({
  entryRowWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 8,
  },
  henBadge: {
    minWidth: 62,
    paddingVertical: 9,
    paddingHorizontal: 8,
    borderRadius: 8,
    borderWidth: 1,
    backgroundColor: PALETTE.background,
    alignItems: 'center',
  },
  henBadgeText: {
    fontSize: 12,
    fontWeight: '700',
  },
  weightInputWrap: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: PALETTE.border,
    borderRadius: 10,
    backgroundColor: PALETTE.surface,
    paddingHorizontal: 10,
  },
  weightInputError: {
    borderColor: PALETTE.danger,
    backgroundColor: PALETTE.dangerBg,
  },
  weightInputDisabled: {
    backgroundColor: PALETTE.background,
  },
  weightInput: {
    flex: 1,
    paddingVertical: 9,
    fontSize: 15,
    fontWeight: '600',
    color: PALETTE.textPrimary,
  },
  weightReadOnly: {
    flex: 1,
    paddingVertical: 9,
    fontSize: 15,
    fontWeight: '700',
    color: PALETTE.textPrimary,
  },
  unitLabel: {
    fontSize: 13,
    fontWeight: '700',
    color: PALETTE.textSecondary,
    marginLeft: 4,
  },
  removeBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    paddingHorizontal: 9,
    paddingVertical: 9,
    borderRadius: 8,
    backgroundColor: PALETTE.dangerBg,
    borderWidth: 1,
    borderColor: '#FECACA',
  },
  removeBtnText: {
    fontSize: 12,
    fontWeight: '700',
    color: PALETTE.danger,
  },
  emptyWeightsBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    padding: 12,
    borderRadius: 10,
    backgroundColor: PALETTE.background,
    borderWidth: 1,
    borderColor: PALETTE.border,
    marginBottom: 8,
  },
  emptyWeightsText: {
    flex: 1,
    fontSize: 12,
    color: PALETTE.textSecondary,
    lineHeight: 17,
  },
  addWeightBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    marginTop: 4,
    paddingVertical: 10,
    borderRadius: 10,
    borderWidth: 1.5,
    borderStyle: 'dashed',
    backgroundColor: PALETTE.background,
  },
  addWeightText: {
    fontSize: 13,
    fontWeight: '700',
  },
  autoTotalsBox: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 12,
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderRadius: 10,
    backgroundColor: PALETTE.background,
    borderWidth: 1,
    borderColor: PALETTE.border,
  },
  totalStat: {
    flex: 1,
  },
  totalStatLabel: {
    fontSize: 11,
    fontWeight: '600',
    color: PALETTE.textSecondary,
    textTransform: 'uppercase',
  },
  totalStatValue: {
    fontSize: 15,
    fontWeight: '800',
    color: PALETTE.textPrimary,
    marginTop: 2,
  },
  totalDivider: {
    width: 1,
    height: 28,
    backgroundColor: PALETTE.border,
    marginHorizontal: 10,
  },
  summaryCard: {
    borderColor: '#BFDBFE',
    backgroundColor: PALETTE.surface,
  },
  summaryHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 10,
  },
  summaryTitle: {
    fontSize: 15,
    fontWeight: '800',
    color: PALETTE.primary,
  },
  summaryRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 5,
  },
  summaryLabel: {
    fontSize: 13,
    color: PALETTE.textSecondary,
    fontWeight: '600',
  },
  summaryVal: {
    fontSize: 13,
    color: PALETTE.textPrimary,
    fontWeight: '700',
  },
  combinedBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 10,
    padding: 12,
    borderRadius: 10,
    backgroundColor: '#EFF6FF',
    borderWidth: 1,
    borderColor: '#BFDBFE',
  },
  combinedLabel: {
    fontSize: 11,
    fontWeight: '700',
    color: PALETTE.primary,
    textTransform: 'uppercase',
  },
  combinedValue: {
    fontSize: 16,
    fontWeight: '800',
    color: PALETTE.textPrimary,
    marginTop: 2,
  },
  combinedDivider: {
    width: 1,
    height: 30,
    backgroundColor: '#BFDBFE',
    marginHorizontal: 10,
  },
  estBillRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 10,
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: PALETTE.border,
  },
  estBillLabel: {
    fontSize: 13,
    fontWeight: '700',
    color: PALETTE.textSecondary,
  },
  estBillVal: {
    fontSize: 16,
    fontWeight: '800',
    color: PALETTE.primary,
  },
});

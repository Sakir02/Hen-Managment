import React from 'react';
import {
  ActivityIndicator,
  Image,
  Modal,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { PALETTE } from '../theme/palette';

export function AppCard({ children, style }) {
  return <View style={[styles.card, style]}>{children}</View>;
}

export function AppButton({
  title,
  onPress,
  variant = 'primary',
  icon,
  disabled = false,
  loading = false,
  style,
}) {
  const bg =
    variant === 'secondary'
      ? PALETTE.secondary
      : variant === 'danger'
      ? PALETTE.danger
      : variant === 'outline'
      ? PALETTE.surface
      : PALETTE.primary;
  const textColor = variant === 'outline' ? PALETTE.textPrimary : '#FFFFFF';
  const borderColor = variant === 'outline' ? PALETTE.border : 'transparent';

  return (
    <TouchableOpacity
      onPress={onPress}
      disabled={disabled || loading}
      activeOpacity={0.8}
      style={[
        styles.button,
        { backgroundColor: bg, borderColor, opacity: disabled || loading ? 0.55 : 1 },
        style,
      ]}
    >
      {loading ? (
        <ActivityIndicator color={textColor} size="small" />
      ) : (
        <View style={styles.btnContent}>
          {icon ? <Ionicons name={icon} size={18} color={textColor} /> : null}
          <Text style={[styles.buttonText, { color: textColor }]}>{title}</Text>
        </View>
      )}
    </TouchableOpacity>
  );
}

export function AppInput({ label, error, style, ...props }) {
  return (
    <View style={{ marginBottom: 12 }}>
      {label ? <Text style={styles.inputLabel}>{label}</Text> : null}
      <TextInput
        placeholderTextColor="#94A3B8"
        style={[
          styles.input,
          props.editable === false && { backgroundColor: '#F1F5F9', color: PALETTE.textSecondary },
          error && { borderColor: PALETTE.danger },
          style,
        ]}
        {...props}
      />
      {error ? <Text style={styles.fieldError}>{error}</Text> : null}
    </View>
  );
}

export function StatusBadge({ status }) {
  const config =
    status === 'COMPLETED'
      ? { bg: 'rgba(13,148,136,0.14)', color: PALETTE.secondary }
      : status === 'SUBMITTED'
      ? { bg: 'rgba(37,99,235,0.14)', color: PALETTE.primary }
      : status === 'CANCELLED'
      ? { bg: PALETTE.dangerBg, color: PALETTE.danger }
      : { bg: PALETTE.warningBg, color: PALETTE.warning };

  return (
    <View style={[styles.badge, { backgroundColor: config.bg }]}>
      <Text style={[styles.badgeText, { color: config.color }]}>
        {String(status || '').replace('_', ' ')}
      </Text>
    </View>
  );
}

export function ErrorBanner({ message }) {
  if (!message) return null;
  return (
    <View style={styles.errorBox}>
      <Ionicons name="alert-circle" size={18} color={PALETTE.danger} />
      <Text style={styles.errorText}>{message}</Text>
    </View>
  );
}

export function SuccessBanner({ message }) {
  if (!message) return null;
  return (
    <View style={styles.successBox}>
      <Ionicons name="checkmark-circle" size={18} color={PALETTE.secondary} />
      <Text style={styles.successText}>{message}</Text>
    </View>
  );
}

export function UploadProgressBar({ progress, label = 'Uploading...' }) {
  if (progress === null || progress === undefined) return null;
  const pct = Math.min(100, Math.max(0, Math.round(progress * 100)));
  return (
    <View style={styles.progressWrap}>
      <View style={styles.progressHeader}>
        <Text style={styles.progressLabel}>{label}</Text>
        <Text style={styles.progressPct}>{pct}%</Text>
      </View>
      <View style={styles.progressTrack}>
        <View style={[styles.progressFill, { width: `${pct}%` }]} />
      </View>
    </View>
  );
}

export function UserAvatar({ uri, name = 'U', size = 48 }) {
  if (uri) {
    return (
      <Image
        source={{ uri }}
        style={{ width: size, height: size, borderRadius: size / 2, borderWidth: 1, borderColor: PALETTE.border }}
      />
    );
  }
  return (
    <View
      style={{
        width: size,
        height: size,
        borderRadius: size / 2,
        backgroundColor: PALETTE.primary,
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <Text style={{ color: '#FFFFFF', fontWeight: '800', fontSize: size * 0.4 }}>
        {String(name).slice(0, 1).toUpperCase()}
      </Text>
    </View>
  );
}

export function LoadingView({ label = 'Loading...' }) {
  return (
    <View style={styles.centerBox}>
      <ActivityIndicator size="large" color={PALETTE.primary} />
      <Text style={styles.loadingText}>{label}</Text>
    </View>
  );
}

export function EmptyView({ icon = 'cube-outline', title, description, action }) {
  return (
    <AppCard style={styles.emptyCard}>
      <Ionicons name={icon} size={36} color={PALETTE.textSecondary} style={{ marginBottom: 8 }} />
      <Text style={styles.emptyTitle}>{title}</Text>
      {description ? <Text style={styles.emptyDesc}>{description}</Text> : null}
      {action ? <View style={{ marginTop: 14, width: '100%' }}>{action}</View> : null}
    </AppCard>
  );
}

export function AppModalHeader({ title, subtitle, onClose }) {
  return (
    <View style={styles.modalHeaderRow}>
      <View style={{ flex: 1, paddingRight: 10 }}>
        <Text style={styles.modalHeaderTitle}>{title}</Text>
        {subtitle ? <Text style={styles.modalHeaderSub}>{subtitle}</Text> : null}
      </View>
      {onClose ? (
        <TouchableOpacity onPress={onClose} style={styles.modalCloseBtn} accessibilityLabel="Close popup">
          <Ionicons name="close" size={20} color={PALETTE.textSecondary} />
        </TouchableOpacity>
      ) : null}
    </View>
  );
}

export function AppConfirmModal({
  visible,
  title,
  message,
  icon = 'help-circle-outline',
  tone = 'primary', // 'primary' | 'secondary' | 'danger'
  confirmText = 'Confirm',
  cancelText = 'Cancel',
  showCancel = true,
  loading = false,
  onConfirm,
  onCancel,
}) {
  const toneColor =
    tone === 'danger' ? PALETTE.danger : tone === 'secondary' ? PALETTE.secondary : PALETTE.primary;
  const toneBg =
    tone === 'danger'
      ? PALETTE.dangerBg
      : tone === 'secondary'
      ? 'rgba(13,148,136,0.12)'
      : 'rgba(37,99,235,0.12)';

  return (
    <Modal visible={Boolean(visible)} transparent animationType="fade" onRequestClose={onCancel || onConfirm}>
      <View style={styles.confirmOverlay}>
        <View style={styles.confirmBox}>
          <View style={[styles.confirmIconCircle, { backgroundColor: toneBg }]}>
            <Ionicons name={icon} size={28} color={toneColor} />
          </View>
          <Text style={styles.confirmTitle}>{title}</Text>
          {message ? <Text style={styles.confirmMsg}>{message}</Text> : null}
          <View style={styles.confirmBtnRow}>
            {showCancel ? (
              <AppButton
                title={cancelText}
                variant="outline"
                onPress={onCancel}
                disabled={loading}
                style={{ flex: 1 }}
              />
            ) : null}
            <AppButton
              title={confirmText}
              variant={tone === 'danger' ? 'danger' : tone === 'secondary' ? 'secondary' : 'primary'}
              onPress={onConfirm}
              loading={loading}
              style={{ flex: 1 }}
            />
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: PALETTE.surface,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: PALETTE.border,
    padding: 16,
    marginBottom: 12,
    shadowColor: '#0F172A',
    shadowOpacity: 0.04,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 2 },
    elevation: 1,
  },
  button: {
    paddingVertical: 12,
    paddingHorizontal: 16,
    borderRadius: 10,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  btnContent: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  buttonText: { fontSize: 15, fontWeight: '700' },
  inputLabel: { fontSize: 13, fontWeight: '600', color: PALETTE.textPrimary, marginBottom: 5 },
  input: {
    borderWidth: 1,
    borderColor: PALETTE.border,
    backgroundColor: PALETTE.surface,
    borderRadius: 10,
    paddingHorizontal: 13,
    paddingVertical: 11,
    fontSize: 15,
    color: PALETTE.textPrimary,
  },
  fieldError: { color: PALETTE.danger, fontSize: 12, marginTop: 4 },
  badge: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999, alignSelf: 'flex-start' },
  badgeText: { fontSize: 11, fontWeight: '700', letterSpacing: 0.3 },
  errorBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: PALETTE.dangerBg,
    borderColor: 'rgba(220,38,38,0.3)',
    borderWidth: 1,
    padding: 12,
    borderRadius: 10,
    marginBottom: 12,
  },
  errorText: { flex: 1, color: PALETTE.danger, fontSize: 13, fontWeight: '600' },
  successBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: 'rgba(13,148,136,0.1)',
    borderColor: 'rgba(13,148,136,0.3)',
    borderWidth: 1,
    padding: 12,
    borderRadius: 10,
    marginBottom: 12,
  },
  successText: { flex: 1, color: PALETTE.secondary, fontSize: 13, fontWeight: '600' },
  progressWrap: {
    backgroundColor: '#F1F5F9',
    borderRadius: 8,
    padding: 10,
    marginBottom: 12,
  },
  progressHeader: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 6 },
  progressLabel: { fontSize: 12, fontWeight: '600', color: PALETTE.textPrimary },
  progressPct: { fontSize: 12, fontWeight: '700', color: PALETTE.primary },
  progressTrack: { height: 6, backgroundColor: '#CBD5E1', borderRadius: 3, overflow: 'hidden' },
  progressFill: { height: 6, backgroundColor: PALETTE.primary, borderRadius: 3 },
  centerBox: { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: PALETTE.background, padding: 20 },
  loadingText: { marginTop: 10, fontSize: 14, color: PALETTE.textSecondary },
  emptyCard: { alignItems: 'center', paddingVertical: 28 },
  emptyTitle: { fontSize: 16, fontWeight: '700', color: PALETTE.textPrimary, textAlign: 'center' },
  emptyDesc: { fontSize: 13, color: PALETTE.textSecondary, textAlign: 'center', marginTop: 4 },
  modalHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingBottom: 12,
    marginBottom: 14,
    borderBottomWidth: 1,
    borderColor: PALETTE.border,
  },
  modalHeaderTitle: { fontSize: 18, fontWeight: '800', color: PALETTE.textPrimary },
  modalHeaderSub: { fontSize: 12, color: PALETTE.textSecondary, marginTop: 2 },
  modalCloseBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: PALETTE.background,
    borderWidth: 1,
    borderColor: PALETTE.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  confirmOverlay: {
    flex: 1,
    backgroundColor: 'rgba(15,23,42,0.55)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 22,
  },
  confirmBox: {
    width: '100%',
    maxWidth: 360,
    backgroundColor: PALETTE.surface,
    borderRadius: 20,
    padding: 22,
    alignItems: 'center',
    shadowColor: '#0F172A',
    shadowOpacity: 0.16,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 6 },
    elevation: 6,
  },
  confirmIconCircle: {
    width: 56,
    height: 56,
    borderRadius: 28,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 12,
  },
  confirmTitle: { fontSize: 18, fontWeight: '800', color: PALETTE.textPrimary, textAlign: 'center' },
  confirmMsg: {
    fontSize: 14,
    color: PALETTE.textSecondary,
    textAlign: 'center',
    lineHeight: 20,
    marginTop: 8,
    marginBottom: 18,
  },
  confirmBtnRow: { flexDirection: 'row', gap: 10, width: '100%' },
});

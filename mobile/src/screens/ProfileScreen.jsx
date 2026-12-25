import React, { useEffect, useState } from 'react';
import {
  Alert,
  KeyboardAvoidingView,
  Modal,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import Constants from 'expo-constants';
import * as ImagePicker from 'expo-image-picker';
import { Ionicons } from '@expo/vector-icons';
import { extractApiError } from '../api/client';
import { authApi } from '../api/endpoints';
import { useAuth } from '../context/AuthContext';
import {
  AppButton,
  AppCard,
  AppConfirmModal,
  AppInput,
  AppModalHeader,
  ErrorBanner,
  SuccessBanner,
  UploadProgressBar,
  UserAvatar,
} from '../components/CommonUI';
import { PALETTE } from '../theme/palette';

const APP_VERSION = Constants.expoConfig?.version || '1.0.0';

export default function ProfileScreen() {
  const { user, logout, refreshProfile } = useAuth();
  const [fullName, setFullName] = useState(user?.full_name || '');
  const [phone, setPhone] = useState(user?.phone || '');

  useEffect(() => {
    setFullName(user?.full_name || '');
    setPhone(user?.phone || '');
  }, [user?.full_name, user?.phone]);

  const [editModalOpen, setEditModalOpen] = useState(false);
  const [passwordModalOpen, setPasswordModalOpen] = useState(false);
  const [logoutModalOpen, setLogoutModalOpen] = useState(false);

  const [oldPass, setOldPass] = useState('');
  const [newPass, setNewPass] = useState('');
  const [showOldPass, setShowOldPass] = useState(false);
  const [showNewPass, setShowNewPass] = useState(false);

  const [error, setError] = useState(null);
  const [modalError, setModalError] = useState(null);
  const [success, setSuccess] = useState(null);
  const [savingProfile, setSavingProfile] = useState(false);
  const [savingPass, setSavingPass] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(null);

  const handleUploadPhoto = async () => {
    setError(null);
    setSuccess(null);
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) {
      Alert.alert('Permission required', 'Photo library access is needed to upload a profile photo.');
      return;
    }
    const res = await ImagePicker.launchImageLibraryAsync({ quality: 0.75, allowsEditing: true, aspect: [1, 1] });
    if (res.canceled || !res.assets?.length) return;
    const asset = res.assets[0];
    if (asset.fileSize && asset.fileSize > 5 * 1024 * 1024) {
      setError('Profile photo exceeds 5 MB limit.');
      return;
    }
    const fd = new FormData();
    fd.append('profile_photo', {
      uri: asset.uri,
      name: `profile_${Date.now()}.jpg`,
      type: asset.mimeType || 'image/jpeg',
    });
    setUploadProgress(0);
    try {
      await authApi.updateProfile(fd, (ev) => {
        if (ev.total) setUploadProgress(ev.loaded / ev.total);
      });
      await refreshProfile();
      setSuccess('Profile photo updated.');
    } catch (err) {
      setError(extractApiError(err, 'Could not upload profile photo.'));
    } finally {
      setUploadProgress(null);
    }
  };

  const openEditProfile = () => {
    setModalError(null);
    setFullName(user?.full_name || '');
    setPhone(user?.phone || '');
    setEditModalOpen(true);
  };

  const handleSaveProfile = async () => {
    setModalError(null);
    setSuccess(null);
    if (!fullName.trim() || !phone.trim()) {
      setModalError('Full Name and Mobile Number are required.');
      return;
    }
    setSavingProfile(true);
    try {
      await authApi.updateProfile({ full_name: fullName.trim(), phone: phone.trim() });
      await refreshProfile();
      setEditModalOpen(false);
      setSuccess('Profile details updated.');
    } catch (err) {
      setModalError(extractApiError(err, 'Could not update profile details.'));
    } finally {
      setSavingProfile(false);
    }
  };

  const openPasswordModal = () => {
    setModalError(null);
    setOldPass('');
    setNewPass('');
    setShowOldPass(false);
    setShowNewPass(false);
    setPasswordModalOpen(true);
  };

  const handleChangePassword = async () => {
    setModalError(null);
    setSuccess(null);
    if (!oldPass || newPass.length < 6) {
      setModalError('Enter current password and a new password (at least 6 characters).');
      return;
    }
    setSavingPass(true);
    try {
      await authApi.changePassword(oldPass, newPass);
      setPasswordModalOpen(false);
      setOldPass('');
      setNewPass('');
      setSuccess('Password updated successfully.');
    } catch (err) {
      setModalError(extractApiError(err, 'Failed to update password. Check your current password.'));
    } finally {
      setSavingPass(false);
    }
  };

  return (
    <View style={styles.container}>
      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 32 }}>
        {/* Profile Hero Card */}
        <AppCard style={styles.heroCard}>
          <View style={styles.headerRow}>
            <TouchableOpacity onPress={handleUploadPhoto} style={styles.avatarBtn}>
              <UserAvatar uri={user?.profile_photo} name={user?.full_name} size={68} />
              <View style={styles.camBadge}>
                <Ionicons name="camera" size={14} color="#FFFFFF" />
              </View>
            </TouchableOpacity>
            <View style={{ flex: 1 }}>
              <Text style={styles.name}>{user?.full_name}</Text>
              <View style={styles.badgeRow}>
                <View style={styles.roleBadge}>
                  <Text style={styles.roleBadgeText}>
                    {user?.role === 'ADMIN' ? 'Admin (Owner)' : 'Cutting Staff'}
                  </Text>
                </View>
                <Text style={styles.meta}>@{user?.username}</Text>
              </View>
              <View style={styles.phoneRow}>
                <Ionicons name="call-outline" size={13} color={PALETTE.textSecondary} />
                <Text style={styles.meta}>{user?.phone}</Text>
              </View>
            </View>
          </View>
        </AppCard>

        <ErrorBanner message={error} />
        <SuccessBanner message={success} />
        <UploadProgressBar progress={uploadProgress} label="Uploading profile photo..." />

        {/* Compact Account Menu */}
        <AppCard style={styles.menuCard}>
          <TouchableOpacity onPress={openEditProfile} style={styles.menuRow} activeOpacity={0.75}>
            <View style={[styles.menuIconWrap, { backgroundColor: '#EFF6FF' }]}>
              <Ionicons name="person-outline" size={18} color={PALETTE.primary} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.menuTitle}>Edit Profile Details</Text>
              <Text style={styles.menuSub}>{user?.full_name} • {user?.phone}</Text>
            </View>
            <Ionicons name="chevron-forward" size={18} color={PALETTE.textSecondary} />
          </TouchableOpacity>

          <TouchableOpacity onPress={openPasswordModal} style={styles.menuRow} activeOpacity={0.75}>
            <View style={[styles.menuIconWrap, { backgroundColor: 'rgba(13,148,136,0.12)' }]}>
              <Ionicons name="lock-closed-outline" size={18} color={PALETTE.secondary} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.menuTitle}>Change Password</Text>
              <Text style={styles.menuSub}>Update your account login password</Text>
            </View>
            <Ionicons name="chevron-forward" size={18} color={PALETTE.textSecondary} />
          </TouchableOpacity>

          <View style={styles.menuRow}>
            <View style={[styles.menuIconWrap, { backgroundColor: 'rgba(13,148,136,0.12)' }]}>
              <Ionicons name="shield-checkmark-outline" size={18} color={PALETTE.secondary} />
            </View>
            <Text style={[styles.menuTitle, { flex: 1 }]}>Account Status</Text>
            <View style={styles.activeBadge}>
              <Text style={styles.activeBadgeText}>Active</Text>
            </View>
          </View>

          <View style={[styles.menuRow, { borderBottomWidth: 0 }]}>
            <View style={[styles.menuIconWrap, { backgroundColor: PALETTE.background }]}>
              <Ionicons name="information-circle-outline" size={18} color={PALETTE.textSecondary} />
            </View>
            <Text style={[styles.menuTitle, { flex: 1 }]}>App Version</Text>
            <Text style={styles.versionText}>v{APP_VERSION}</Text>
          </View>
        </AppCard>

        <AppButton
          title="Logout"
          variant="danger"
          icon="log-out-outline"
          onPress={() => setLogoutModalOpen(true)}
        />
      </ScrollView>

      {/* Edit Profile Modal */}
      <Modal
        visible={editModalOpen}
        animationType="slide"
        transparent
        onRequestClose={() => setEditModalOpen(false)}
      >
        <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.modalOverlay}>
          <View style={styles.modalCard}>
            <ScrollView keyboardShouldPersistTaps="handled">
              <AppModalHeader
                title="Edit Profile Details"
                subtitle="Update your display name and phone number"
                onClose={() => setEditModalOpen(false)}
              />
              <ErrorBanner message={modalError} />
              <AppInput label="Full Name *" value={fullName} onChangeText={setFullName} />
              <AppInput
                label="Mobile Number *"
                value={phone}
                onChangeText={setPhone}
                keyboardType="phone-pad"
              />
              <View style={{ flexDirection: 'row', gap: 10, marginTop: 8 }}>
                <AppButton
                  title="Cancel"
                  variant="outline"
                  onPress={() => setEditModalOpen(false)}
                  style={{ flex: 1 }}
                />
                <AppButton
                  title="Save Profile"
                  variant="secondary"
                  onPress={handleSaveProfile}
                  loading={savingProfile}
                  style={{ flex: 1 }}
                />
              </View>
            </ScrollView>
          </View>
        </KeyboardAvoidingView>
      </Modal>

      {/* Change Password Modal */}
      <Modal
        visible={passwordModalOpen}
        animationType="slide"
        transparent
        onRequestClose={() => setPasswordModalOpen(false)}
      >
        <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.modalOverlay}>
          <View style={styles.modalCard}>
            <ScrollView keyboardShouldPersistTaps="handled">
              <AppModalHeader
                title="Change Password"
                subtitle="Minimum 6 characters required"
                onClose={() => setPasswordModalOpen(false)}
              />
              <ErrorBanner message={modalError} />

              <Text style={styles.inputLabel}>Current Password</Text>
              <View style={styles.pwInputWrap}>
                <TextInput
                  style={styles.pwInput}
                  secureTextEntry={!showOldPass}
                  value={oldPass}
                  onChangeText={setOldPass}
                  placeholder="Enter current password"
                  placeholderTextColor="#94A3B8"
                />
                <TouchableOpacity onPress={() => setShowOldPass((v) => !v)} style={styles.eyeBtn}>
                  <Ionicons
                    name={showOldPass ? 'eye-off-outline' : 'eye-outline'}
                    size={20}
                    color={PALETTE.textSecondary}
                  />
                </TouchableOpacity>
              </View>

              <Text style={styles.inputLabel}>New Password</Text>
              <View style={styles.pwInputWrap}>
                <TextInput
                  style={styles.pwInput}
                  secureTextEntry={!showNewPass}
                  value={newPass}
                  onChangeText={setNewPass}
                  placeholder="Minimum 6 characters"
                  placeholderTextColor="#94A3B8"
                />
                <TouchableOpacity onPress={() => setShowNewPass((v) => !v)} style={styles.eyeBtn}>
                  <Ionicons
                    name={showNewPass ? 'eye-off-outline' : 'eye-outline'}
                    size={20}
                    color={PALETTE.textSecondary}
                  />
                </TouchableOpacity>
              </View>

              <View style={{ flexDirection: 'row', gap: 10, marginTop: 8 }}>
                <AppButton
                  title="Cancel"
                  variant="outline"
                  onPress={() => setPasswordModalOpen(false)}
                  style={{ flex: 1 }}
                />
                <AppButton
                  title="Update Password"
                  onPress={handleChangePassword}
                  loading={savingPass}
                  style={{ flex: 1 }}
                />
              </View>
            </ScrollView>
          </View>
        </KeyboardAvoidingView>
      </Modal>

      {/* Logout Confirmation Popup */}
      <AppConfirmModal
        visible={logoutModalOpen}
        title="Sign Out"
        message="Are you sure you want to log out of Hen Management?"
        icon="log-out-outline"
        tone="danger"
        confirmText="Logout"
        cancelText="Stay Signed In"
        onConfirm={() => {
          setLogoutModalOpen(false);
          logout();
        }}
        onCancel={() => setLogoutModalOpen(false)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: PALETTE.background },
  heroCard: { borderColor: '#DBEAFE' },
  headerRow: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  avatarBtn: { position: 'relative' },
  camBadge: {
    position: 'absolute',
    bottom: 0,
    right: 0,
    backgroundColor: PALETTE.primary,
    width: 26,
    height: 26,
    borderRadius: 13,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: PALETTE.surface,
  },
  name: { fontSize: 19, fontWeight: '800', color: PALETTE.textPrimary },
  badgeRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 4 },
  roleBadge: {
    backgroundColor: 'rgba(37,99,235,0.12)',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
  },
  roleBadgeText: { fontSize: 11, fontWeight: '700', color: PALETTE.primary },
  phoneRow: { flexDirection: 'row', alignItems: 'center', gap: 5, marginTop: 4 },
  meta: { fontSize: 13, color: PALETTE.textSecondary },
  menuCard: { padding: 0, overflow: 'hidden' },
  menuRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 14,
    paddingVertical: 14,
    borderBottomWidth: 1,
    borderColor: PALETTE.border,
  },
  menuIconWrap: {
    width: 36,
    height: 36,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  menuTitle: { fontSize: 15, fontWeight: '700', color: PALETTE.textPrimary },
  menuSub: { fontSize: 12, color: PALETTE.textSecondary, marginTop: 2 },
  activeBadge: {
    backgroundColor: 'rgba(13,148,136,0.12)',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
  },
  activeBadgeText: { fontSize: 12, fontWeight: '700', color: PALETTE.secondary },
  versionText: { fontSize: 13, fontWeight: '700', color: PALETTE.textSecondary },
  modalOverlay: { flex: 1, backgroundColor: 'rgba(15,23,42,0.55)', justifyContent: 'flex-end' },
  modalCard: {
    backgroundColor: PALETTE.surface,
    borderTopLeftRadius: 22,
    borderTopRightRadius: 22,
    padding: 20,
    maxHeight: '85%',
  },
  inputLabel: { fontSize: 13, fontWeight: '600', color: PALETTE.textPrimary, marginBottom: 5 },
  pwInputWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: PALETTE.border,
    backgroundColor: PALETTE.surface,
    borderRadius: 10,
    marginBottom: 12,
  },
  pwInput: {
    flex: 1,
    paddingHorizontal: 13,
    paddingVertical: 11,
    fontSize: 15,
    color: PALETTE.textPrimary,
  },
  eyeBtn: { paddingHorizontal: 12, paddingVertical: 10 },
});

import React, { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Animated,
  Image,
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
import { SafeAreaView } from 'react-native-safe-area-context';
import * as SecureStore from 'expo-secure-store';
import Constants from 'expo-constants';
import { Ionicons } from '@expo/vector-icons';
import {
  DEFAULT_API_BASE_URL,
  extractApiError,
  getApiBaseUrl,
  resetApiBaseUrl,
  setCustomApiBaseUrl,
  testServerConnection,
} from '../api/client';
import { useAuth } from '../context/AuthContext';
import { ErrorBanner } from '../components/CommonUI';
import { PALETTE } from '../theme/palette';

const APP_VERSION = Constants.expoConfig?.version || '1.0.0';

export default function LoginScreen() {
  const { login } = useAuth();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(true);
  const [focusedField, setFocusedField] = useState(null);
  const [fieldErrors, setFieldErrors] = useState({});
  const [error, setError] = useState(null);
  const [loading, setLoading] = useState(false);
  const [forgotModalVisible, setForgotModalVisible] = useState(false);
  const [serverModalVisible, setServerModalVisible] = useState(false);
  const [serverUrl, setServerUrl] = useState(getApiBaseUrl());
  const [serverDraft, setServerDraft] = useState(getApiBaseUrl());
  const [testingServer, setTestingServer] = useState(false);
  const [serverCheckResult, setServerCheckResult] = useState(null);

  const passwordRef = useRef(null);
  const fadeAnim = useRef(new Animated.Value(0)).current;
  const slideAnim = useRef(new Animated.Value(18)).current;

  useEffect(() => {
    Animated.parallel([
      Animated.timing(fadeAnim, { toValue: 1, duration: 420, useNativeDriver: true }),
      Animated.timing(slideAnim, { toValue: 0, duration: 420, useNativeDriver: true }),
    ]).start();

    SecureStore.getItemAsync('remembered_username')
      .then((saved) => {
        if (saved) setUsername(saved);
      })
      .catch(() => {});

    const active = getApiBaseUrl();
    setServerUrl(active);
    setServerDraft(active);
  }, [fadeAnim, slideAnim]);

  const openServerModal = () => {
    const active = getApiBaseUrl();
    setServerDraft(active);
    setServerCheckResult(null);
    setServerModalVisible(true);
  };

  const handleTestServer = async (target) => {
    setTestingServer(true);
    setServerCheckResult(null);
    const res = await testServerConnection(target || serverDraft);
    setServerCheckResult(res);
    setTestingServer(false);
  };

  const handleSaveServer = async () => {
    try {
      const saved = await setCustomApiBaseUrl(serverDraft);
      setServerUrl(saved);
      setServerDraft(saved);
      setError(null);
      setServerModalVisible(false);
    } catch (err) {
      setServerCheckResult({ ok: false, message: err?.message || 'Invalid URL.' });
    }
  };

  const handleResetServer = async () => {
    const def = await resetApiBaseUrl();
    setServerUrl(def);
    setServerDraft(def);
    setServerCheckResult(null);
  };

  const validate = () => {
    const errs = {};
    if (!username.trim()) errs.username = 'Username is required.';
    if (!password) errs.password = 'Password is required.';
    setFieldErrors(errs);
    return Object.keys(errs).length === 0;
  };

  const handleLogin = async () => {
    if (loading) return;
    setError(null);
    if (!validate()) return;

    setLoading(true);
    try {
      await login(username.trim(), password, rememberMe);
    } catch (err) {
      setError(extractApiError(err, 'Invalid username or password.'));
    } finally {
      setLoading(false);
    }
  };

  return (
    <SafeAreaView style={styles.safe}>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        style={{ flex: 1 }}
      >
        <ScrollView
          contentContainerStyle={styles.scroll}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          <Animated.View
            style={[
              styles.inner,
              { opacity: fadeAnim, transform: [{ translateY: slideAnim }] },
            ]}
          >
            {/* Top Brand Section */}
            <View style={styles.brandSection}>
              <View style={styles.logoFrame}>
                <Image
                  source={require('../../assets/icon.png')}
                  style={styles.logoImage}
                  resizeMode="cover"
                  accessibilityLabel="Hen Management logo"
                />
              </View>
              <Text style={styles.appName}>Hen Management</Text>
              <View style={styles.subtitlePill}>
                <View style={styles.tealDot} />
                <Text style={styles.appSubtitle}>Business Management System</Text>
              </View>
            </View>

            {/* Login Card */}
            <View style={styles.card}>
              <View style={styles.welcomeBox}>
                <Text style={styles.welcomeHeading}>Welcome Back!</Text>
                <Text style={styles.welcomeSubtitle}>Sign in to continue to your account.</Text>
              </View>

              <ErrorBanner message={error} />

              {/* Username Input */}
              <View style={styles.fieldGroup}>
                <Text style={styles.label}>Username</Text>
                <View
                  style={[
                    styles.inputWrap,
                    focusedField === 'username' && styles.inputWrapFocused,
                    fieldErrors.username && styles.inputWrapError,
                  ]}
                >
                  <Ionicons
                    name="person-outline"
                    size={19}
                    color={focusedField === 'username' ? PALETTE.primary : PALETTE.textSecondary}
                  />
                  <TextInput
                    style={styles.input}
                    value={username}
                    onChangeText={(t) => {
                      setUsername(t);
                      if (fieldErrors.username) setFieldErrors({ ...fieldErrors, username: null });
                    }}
                    onFocus={() => setFocusedField('username')}
                    onBlur={() => setFocusedField(null)}
                    placeholder="Enter your username"
                    placeholderTextColor="#94A3B8"
                    autoCapitalize="none"
                    autoCorrect={false}
                    returnKeyType="next"
                    onSubmitEditing={() => passwordRef.current?.focus()}
                    editable={!loading}
                    accessibilityLabel="Username"
                  />
                </View>
                {fieldErrors.username ? <Text style={styles.fieldError}>{fieldErrors.username}</Text> : null}
              </View>

              {/* Password Input */}
              <View style={styles.fieldGroup}>
                <Text style={styles.label}>Password</Text>
                <View
                  style={[
                    styles.inputWrap,
                    focusedField === 'password' && styles.inputWrapFocused,
                    fieldErrors.password && styles.inputWrapError,
                  ]}
                >
                  <Ionicons
                    name="lock-closed-outline"
                    size={19}
                    color={focusedField === 'password' ? PALETTE.primary : PALETTE.textSecondary}
                  />
                  <TextInput
                    ref={passwordRef}
                    style={styles.input}
                    value={password}
                    onChangeText={(t) => {
                      setPassword(t);
                      if (fieldErrors.password) setFieldErrors({ ...fieldErrors, password: null });
                    }}
                    onFocus={() => setFocusedField('password')}
                    onBlur={() => setFocusedField(null)}
                    placeholder="Enter your password"
                    placeholderTextColor="#94A3B8"
                    secureTextEntry={!showPassword}
                    autoCapitalize="none"
                    autoCorrect={false}
                    returnKeyType="done"
                    onSubmitEditing={handleLogin}
                    editable={!loading}
                    accessibilityLabel="Password"
                  />
                  <TouchableOpacity
                    onPress={() => setShowPassword((prev) => !prev)}
                    hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                    accessibilityRole="button"
                    accessibilityLabel={showPassword ? 'Hide password' : 'Show password'}
                  >
                    <Ionicons
                      name={showPassword ? 'eye-off-outline' : 'eye-outline'}
                      size={20}
                      color={PALETTE.textSecondary}
                    />
                  </TouchableOpacity>
                </View>
                {fieldErrors.password ? <Text style={styles.fieldError}>{fieldErrors.password}</Text> : null}
              </View>

              {/* Remember Me + Forgot Password */}
              <View style={styles.optionsRow}>
                <TouchableOpacity
                  style={styles.rememberWrap}
                  onPress={() => setRememberMe((v) => !v)}
                  activeOpacity={0.7}
                  accessibilityRole="checkbox"
                  accessibilityState={{ checked: rememberMe }}
                >
                  <View style={[styles.checkbox, rememberMe && styles.checkboxChecked]}>
                    {rememberMe ? <Ionicons name="checkmark" size={14} color="#FFFFFF" /> : null}
                  </View>
                  <Text style={styles.rememberText}>Remember me</Text>
                </TouchableOpacity>

                <TouchableOpacity
                  onPress={() => setForgotModalVisible(true)}
                  hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                  accessibilityRole="button"
                >
                  <Text style={styles.forgotText}>Forgot Password?</Text>
                </TouchableOpacity>
              </View>

              {/* Primary Login Button */}
              <TouchableOpacity
                onPress={handleLogin}
                disabled={loading}
                activeOpacity={0.85}
                style={[styles.loginBtn, loading && styles.loginBtnDisabled]}
                accessibilityRole="button"
                accessibilityLabel="Sign in to Hen Management"
              >
                {loading ? (
                  <View style={styles.btnInner}>
                    <ActivityIndicator color="#FFFFFF" size="small" />
                    <Text style={styles.loginBtnText}>Signing In...</Text>
                  </View>
                ) : (
                  <View style={styles.btnInner}>
                    <Text style={styles.loginBtnText}>Sign In</Text>
                    <Ionicons name="arrow-forward" size={18} color="#FFFFFF" />
                  </View>
                )}
              </TouchableOpacity>
            </View>

            {/* Bottom Footer */}
            <View style={styles.footer}>
              <Text style={styles.footerTitle}>Hen Management • Secure Internal Access</Text>
              <Text style={styles.footerVersion}>Version {APP_VERSION}</Text>
              <TouchableOpacity
                onPress={openServerModal}
                style={styles.serverPill}
                activeOpacity={0.75}
                accessibilityRole="button"
                accessibilityLabel="Configure server URL"
              >
                <Ionicons name="server-outline" size={13} color={PALETTE.primary} />
                <Text style={styles.serverPillText} numberOfLines={1}>
                  {serverUrl.replace(/^https?:\/\//i, '').replace(/\/api\/v1$/i, '')} • Change
                </Text>
              </TouchableOpacity>
            </View>
          </Animated.View>
        </ScrollView>
      </KeyboardAvoidingView>

      {/* Server URL & Connectivity Test Modal */}
      <Modal
        visible={serverModalVisible}
        transparent
        animationType="fade"
        onRequestClose={() => setServerModalVisible(false)}
      >
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
          style={styles.modalOverlay}
        >
          <View style={styles.modalCard}>
            <View style={styles.modalIconWrap}>
              <Ionicons name="globe-outline" size={24} color={PALETTE.primary} />
            </View>
            <Text style={styles.modalTitle}>Backend Server URL</Text>
            <Text style={styles.modalBody}>
              Point the app to your PC Wi-Fi IP or use 127.0.0.1 over USB (with adb reverse tcp:8000 tcp:8000).
            </Text>

            <TextInput
              style={styles.serverInput}
              value={serverDraft}
              onChangeText={setServerDraft}
              placeholder={DEFAULT_API_BASE_URL}
              placeholderTextColor="#94A3B8"
              autoCapitalize="none"
              autoCorrect={false}
              keyboardType="url"
            />

            <View style={styles.presetRow}>
              <TouchableOpacity
                onPress={() => {
                  setServerDraft(DEFAULT_API_BASE_URL);
                  setServerCheckResult(null);
                }}
                style={styles.presetBtn}
              >
                <Text style={styles.presetBtnText}>Wi-Fi Default</Text>
              </TouchableOpacity>
              <TouchableOpacity
                onPress={() => {
                  setServerDraft('http://127.0.0.1:8000/api/v1');
                  setServerCheckResult(null);
                }}
                style={styles.presetBtn}
              >
                <Text style={styles.presetBtnText}>USB (127.0.0.1)</Text>
              </TouchableOpacity>
            </View>

            {serverCheckResult ? (
              <View
                style={[
                  styles.checkBox,
                  { backgroundColor: serverCheckResult.ok ? 'rgba(13,148,136,0.12)' : '#FEF2F2' },
                ]}
              >
                <Text
                  style={[
                    styles.checkBoxText,
                    { color: serverCheckResult.ok ? PALETTE.secondary : '#DC2626' },
                  ]}
                >
                  {serverCheckResult.message}
                </Text>
              </View>
            ) : null}

            <View style={styles.serverBtnRow}>
              <TouchableOpacity
                onPress={() => handleTestServer()}
                disabled={testingServer}
                style={styles.secondaryModalBtn}
              >
                <Text style={styles.secondaryModalBtnText}>
                  {testingServer ? 'Testing...' : 'Test'}
                </Text>
              </TouchableOpacity>
              <TouchableOpacity onPress={handleResetServer} style={styles.secondaryModalBtn}>
                <Text style={styles.secondaryModalBtnText}>Reset</Text>
              </TouchableOpacity>
              <TouchableOpacity onPress={handleSaveServer} style={styles.primaryModalBtn}>
                <Text style={styles.modalBtnText}>Save</Text>
              </TouchableOpacity>
            </View>

            <TouchableOpacity
              onPress={() => setServerModalVisible(false)}
              style={{ marginTop: 10, alignItems: 'center', paddingVertical: 6 }}
            >
              <Text style={{ color: PALETTE.textSecondary, fontWeight: '600', fontSize: 13 }}>Close</Text>
            </TouchableOpacity>
          </View>
        </KeyboardAvoidingView>
      </Modal>

      {/* Honest Forgot Password Guidance Modal */}
      <Modal
        visible={forgotModalVisible}
        transparent
        animationType="fade"
        onRequestClose={() => setForgotModalVisible(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalCard}>
            <View style={styles.modalIconWrap}>
              <Ionicons name="key-outline" size={24} color={PALETTE.primary} />
            </View>
            <Text style={styles.modalTitle}>Password Reset</Text>
            <Text style={styles.modalBody}>
              Self-service OTP password recovery is not enabled on the server.
            </Text>
            <Text style={styles.modalBody}>
              • <Text style={{ fontWeight: '700' }}>Cutting Staff:</Text> Contact your Admin to reset your password from Staff & User Management.
            </Text>
            <Text style={styles.modalBody}>
              • <Text style={{ fontWeight: '700' }}>Admin:</Text> Reset via Django CLI (<Text style={{ fontWeight: '700' }}>changepassword</Text>) on the backend server.
            </Text>
            <TouchableOpacity
              onPress={() => setForgotModalVisible(false)}
              style={styles.modalBtn}
              accessibilityRole="button"
            >
              <Text style={styles.modalBtnText}>Got It</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: {
    flex: 1,
    backgroundColor: PALETTE.background,
  },
  scroll: {
    flexGrow: 1,
    justifyContent: 'center',
    paddingHorizontal: 22,
    paddingVertical: 28,
  },
  inner: {
    width: '100%',
    maxWidth: 420,
    alignSelf: 'center',
  },
  brandSection: {
    alignItems: 'center',
    marginBottom: 24,
  },
  logoFrame: {
    width: 76,
    height: 76,
    borderRadius: 20,
    backgroundColor: PALETTE.surface,
    padding: 4,
    marginBottom: 14,
    borderWidth: 2,
    borderColor: 'rgba(37, 99, 235, 0.16)',
    shadowColor: PALETTE.primary,
    shadowOpacity: 0.14,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 6 },
    elevation: 4,
  },
  logoImage: {
    width: '100%',
    height: '100%',
    borderRadius: 16,
  },
  appName: {
    fontSize: 26,
    fontWeight: '800',
    color: PALETTE.textPrimary,
    letterSpacing: -0.4,
  },
  subtitlePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 6,
    backgroundColor: 'rgba(13, 148, 136, 0.10)',
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: 999,
  },
  tealDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
    backgroundColor: PALETTE.secondary,
  },
  appSubtitle: {
    fontSize: 12,
    fontWeight: '700',
    color: PALETTE.secondary,
    letterSpacing: 0.2,
  },
  card: {
    backgroundColor: PALETTE.surface,
    borderRadius: 18,
    padding: 22,
    borderWidth: 1,
    borderColor: PALETTE.border,
    shadowColor: '#0F172A',
    shadowOpacity: 0.06,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 6 },
    elevation: 3,
  },
  welcomeBox: {
    marginBottom: 18,
  },
  welcomeHeading: {
    fontSize: 21,
    fontWeight: '800',
    color: PALETTE.textPrimary,
  },
  welcomeSubtitle: {
    fontSize: 13.5,
    color: PALETTE.textSecondary,
    marginTop: 4,
  },
  fieldGroup: {
    marginBottom: 14,
  },
  label: {
    fontSize: 13,
    fontWeight: '700',
    color: PALETTE.textPrimary,
    marginBottom: 6,
  },
  inputWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: PALETTE.background,
    borderWidth: 1.25,
    borderColor: PALETTE.border,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: Platform.OS === 'ios' ? 13 : 10,
  },
  inputWrapFocused: {
    borderColor: PALETTE.primary,
    backgroundColor: PALETTE.surface,
  },
  inputWrapError: {
    borderColor: PALETTE.danger,
  },
  input: {
    flex: 1,
    fontSize: 15,
    color: PALETTE.textPrimary,
    padding: 0,
  },
  fieldError: {
    color: PALETTE.danger,
    fontSize: 12,
    fontWeight: '600',
    marginTop: 5,
  },
  optionsRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 2,
    marginBottom: 18,
  },
  rememberWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  checkbox: {
    width: 20,
    height: 20,
    borderRadius: 6,
    borderWidth: 1.5,
    borderColor: '#94A3B8',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: PALETTE.surface,
  },
  checkboxChecked: {
    backgroundColor: PALETTE.primary,
    borderColor: PALETTE.primary,
  },
  rememberText: {
    fontSize: 13,
    fontWeight: '600',
    color: PALETTE.textSecondary,
  },
  forgotText: {
    fontSize: 13,
    fontWeight: '700',
    color: PALETTE.primary,
  },
  loginBtn: {
    backgroundColor: PALETTE.primary,
    borderRadius: 12,
    paddingVertical: 14,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: PALETTE.primary,
    shadowOpacity: 0.25,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 4 },
    elevation: 3,
  },
  loginBtnDisabled: {
    opacity: 0.65,
  },
  btnInner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  loginBtnText: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '700',
  },
  footer: {
    alignItems: 'center',
    marginTop: 22,
    gap: 3,
  },
  footerTitle: {
    fontSize: 12,
    fontWeight: '600',
    color: PALETTE.textSecondary,
  },
  footerVersion: {
    fontSize: 11,
    color: '#94A3B8',
  },
  serverPill: {
    marginTop: 8,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
    backgroundColor: 'rgba(37, 99, 235, 0.08)',
    borderWidth: 1,
    borderColor: 'rgba(37, 99, 235, 0.18)',
  },
  serverPillText: {
    fontSize: 11.5,
    fontWeight: '600',
    color: PALETTE.primary,
  },
  serverInput: {
    borderWidth: 1,
    borderColor: PALETTE.border,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 13.5,
    color: PALETTE.textPrimary,
    backgroundColor: PALETTE.background,
    marginTop: 4,
    marginBottom: 10,
  },
  presetRow: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 10,
  },
  presetBtn: {
    flex: 1,
    paddingVertical: 8,
    borderRadius: 8,
    backgroundColor: PALETTE.background,
    borderWidth: 1,
    borderColor: PALETTE.border,
    alignItems: 'center',
  },
  presetBtnText: {
    fontSize: 12,
    fontWeight: '600',
    color: PALETTE.textPrimary,
  },
  checkBox: {
    padding: 10,
    borderRadius: 8,
    marginBottom: 10,
  },
  checkBoxText: {
    fontSize: 12.5,
    fontWeight: '600',
  },
  serverBtnRow: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 4,
  },
  secondaryModalBtn: {
    flex: 1,
    paddingVertical: 11,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: PALETTE.border,
    alignItems: 'center',
    backgroundColor: PALETTE.surface,
  },
  secondaryModalBtnText: {
    fontSize: 14,
    fontWeight: '700',
    color: PALETTE.textPrimary,
  },
  primaryModalBtn: {
    flex: 1.2,
    paddingVertical: 11,
    borderRadius: 10,
    backgroundColor: PALETTE.primary,
    alignItems: 'center',
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.5)',
    justifyContent: 'center',
    padding: 24,
  },
  modalCard: {
    backgroundColor: PALETTE.surface,
    borderRadius: 16,
    padding: 22,
    borderWidth: 1,
    borderColor: PALETTE.border,
  },
  modalIconWrap: {
    width: 44,
    height: 44,
    borderRadius: 12,
    backgroundColor: 'rgba(37, 99, 235, 0.1)',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 12,
  },
  modalTitle: {
    fontSize: 18,
    fontWeight: '800',
    color: PALETTE.textPrimary,
    marginBottom: 8,
  },
  modalBody: {
    fontSize: 13.5,
    color: PALETTE.textSecondary,
    lineHeight: 20,
    marginBottom: 8,
  },
  modalBtn: {
    marginTop: 10,
    backgroundColor: PALETTE.primary,
    borderRadius: 10,
    paddingVertical: 12,
    alignItems: 'center',
  },
  modalBtnText: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '700',
  },
});

import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Alert,
  Image,
  Keyboard,
  KeyboardAvoidingView,
  LayoutAnimation,
  Modal,
  Platform,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  TouchableOpacity,
  UIManager,
  View,
} from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { Ionicons } from '@expo/vector-icons';
import { extractApiError } from '../api/client';
import { assignmentsApi, batchesApi, customersApi, ratesApi, usersApi } from '../api/endpoints';
import { useAuth } from '../context/AuthContext';
import {
  AppButton,
  AppCard,
  AppConfirmModal,
  AppInput,
  EmptyView,
  ErrorBanner,
  LoadingView,
  SuccessBanner,
  UploadProgressBar,
} from '../components/CommonUI';
import { WeightEntriesEditor } from '../components/BatchFormSections';
import { PALETTE } from '../theme/palette';
import {
  MAX_BATCH_PHOTOS,
  MAX_PHOTO_BYTES,
  compressBatchPhoto,
  formatKg,
  generateClientRequestId,
  summarizeWeights,
} from '../utils/batchHelpers';

if (Platform.OS === 'android' && UIManager.setLayoutAnimationEnabledExperimental) {
  UIManager.setLayoutAnimationEnabledExperimental(true);
}

function getCustomerInitials(name) {
  const parts = String(name || '')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) return '?';
  if (parts.length === 1) return parts[0].slice(0, 1).toUpperCase();
  return (parts[0][0] + parts[1][0]).toUpperCase();
}

function formatCustomerPreference(preference) {
  const key = String(preference || '').toUpperCase();
  if (key === 'MARGA') return 'MALE';
  if (key === 'MARGEE') return 'FEMALE';
  return key || 'BOTH';
}

export default function BatchCreateScreen({ navigation, route }) {
  const { isAdmin } = useAuth();
  const preselected = route.params?.preselectedCustomerId || null;

  const [customers, setCustomers] = useState([]);
  const [customerSearch, setCustomerSearch] = useState('');
  const [customerDropdownOpen, setCustomerDropdownOpen] = useState(false);
  const [customerDisplayLimit, setCustomerDisplayLimit] = useState(40);
  const [createdPopup, setCreatedPopup] = useState(null);
  const [staff, setStaff] = useState([]);
  const [customerId, setCustomerId] = useState(preselected);
  const [assignedUserId, setAssignedUserId] = useState(null);

  const [useMarga, setUseMarga] = useState(true);
  const [margaWeights, setMargaWeights] = useState(['']);
  const [margaRate, setMargaRate] = useState('');

  const [useMargee, setUseMargee] = useState(false);
  const [margeeWeights, setMargeeWeights] = useState(['']);
  const [margeeRate, setMargeeRate] = useState('');

  const [photos, setPhotos] = useState([]);
  const [previewUri, setPreviewUri] = useState(null);
  const [preparingPhotos, setPreparingPhotos] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(null);

  const [notes, setNotes] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);
  const [success, setSuccess] = useState(null);

  const submitLockRef = useRef(false);
  const clientRequestIdRef = useRef(generateClientRequestId());
  const createdBatchRef = useRef(null);

  useEffect(() => {
    const init = async () => {
      try {
        if (isAdmin) {
          const [cRes, uRes, rRes] = await Promise.all([
            customersApi.list(),
            usersApi.listActiveStaff(),
            ratesApi.list(),
          ]);
          const custList = cRes.data?.results || [];
          setCustomers(custList);
          if (!preselected && custList.length > 0) setCustomerId(custList[0].id);
          const staffList = uRes.data?.results || [];
          setStaff(staffList);
          if (staffList.length > 0) setAssignedUserId(staffList[0].id);
          if (rRes.data?.current_rates?.MARGA?.selling_rate_per_kg) {
            setMargaRate(String(rRes.data.current_rates.MARGA.selling_rate_per_kg));
          }
          if (rRes.data?.current_rates?.MARGEE?.selling_rate_per_kg) {
            setMargeeRate(String(rRes.data.current_rates.MARGEE.selling_rate_per_kg));
          }
        } else {
          const aRes = await assignmentsApi.list();
          const list = (aRes.data?.results || []).map((a) => ({
            id: a.customer,
            name: a.customer_detail?.name,
            preference: a.customer_detail?.preference,
          }));
          setCustomers(list);
          if (!preselected && list.length > 0) setCustomerId(list[0].id);
        }
      } catch (err) {
        setError(extractApiError(err, 'Failed to load customers.'));
      } finally {
        setLoading(false);
      }
    };
    init();
  }, [isAdmin, preselected]);

  const margaSummary = summarizeWeights(margaWeights);
  const margeeSummary = summarizeWeights(margeeWeights);

  const selectedCustomer = useMemo(
    () => customers.find((c) => c.id === customerId) || null,
    [customers, customerId]
  );

  const filteredCustomers = useMemo(() => {
    const q = customerSearch.trim().toLowerCase();
    if (!q) return customers;
    return customers.filter((c) => String(c.name || '').toLowerCase().includes(q));
  }, [customers, customerSearch]);

  const visibleCustomers = useMemo(
    () => filteredCustomers.slice(0, customerDisplayLimit),
    [filteredCustomers, customerDisplayLimit]
  );

  const toggleCustomerDropdown = () => {
    LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
    setCustomerDropdownOpen((prev) => {
      const next = !prev;
      if (next) {
        setCustomerDisplayLimit(40);
      } else {
        Keyboard.dismiss();
      }
      return next;
    });
  };

  const handleCustomerSearchChange = (text) => {
    setCustomerSearch(text);
    setCustomerDisplayLimit(40);
  };

  const handleDropdownScroll = ({ nativeEvent }) => {
    const { layoutMeasurement, contentOffset, contentSize } = nativeEvent;
    if (
      layoutMeasurement.height + contentOffset.y >= contentSize.height - 60 &&
      customerDisplayLimit < filteredCustomers.length
    ) {
      setCustomerDisplayLimit((prev) => prev + 40);
    }
  };

  const handleSelectCustomer = (selectedId) => {
    LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
    setCustomerId(selectedId);
    setCustomerSearch('');
    setCustomerDisplayLimit(40);
    setCustomerDropdownOpen(false);
    Keyboard.dismiss();
  };

  const toggleMarga = (enabled) => {
    setUseMarga(enabled);
    if (enabled && margaWeights.length === 0) setMargaWeights(['']);
  };

  const toggleMargee = (enabled) => {
    setUseMargee(enabled);
    if (enabled && margeeWeights.length === 0) setMargeeWeights(['']);
  };

  const handleAddPhotos = async (useCamera) => {
    setError(null);
    const remainingSlots = MAX_BATCH_PHOTOS - photos.length;
    if (remainingSlots <= 0) {
      setError(`Maximum ${MAX_BATCH_PHOTOS} photos allowed per batch.`);
      return;
    }

    const perm = useCamera
      ? await ImagePicker.requestCameraPermissionsAsync()
      : await ImagePicker.requestMediaLibraryPermissionsAsync();

    if (!perm.granted) {
      Alert.alert('Permission required', 'Camera or photo library access is needed to attach batch photos.');
      return;
    }

    const result = useCamera
      ? await ImagePicker.launchCameraAsync({ quality: 0.9, allowsEditing: false })
      : await ImagePicker.launchImageLibraryAsync({
          allowsMultipleSelection: true,
          selectionLimit: remainingSlots,
          quality: 0.9,
          allowsEditing: false,
        });

    if (result.canceled || !result.assets?.length) return;

    let selectedAssets = result.assets;
    let limitWarning = null;
    if (selectedAssets.length > remainingSlots) {
      selectedAssets = selectedAssets.slice(0, remainingSlots);
      limitWarning = `Only ${remainingSlots} photo slot(s) remaining. Extra photos were skipped (max ${MAX_BATCH_PHOTOS}).`;
    }

    setPreparingPhotos(true);
    try {
      const processed = [];
      for (let i = 0; i < selectedAssets.length; i += 1) {
        const asset = selectedAssets[i];
        if (asset.fileSize && asset.fileSize > MAX_PHOTO_BYTES * 3) {
          throw new Error('One of the selected photos is too large to process (max 15 MB raw).');
        }
        const compressed = await compressBatchPhoto(asset, i);
        processed.push({
          ...compressed,
          localId: `${Date.now()}_${Math.random().toString(36).slice(2, 8)}_${i}`,
          uploaded: false,
        });
      }
      setPhotos((prev) => [...prev, ...processed].slice(0, MAX_BATCH_PHOTOS));
      if (limitWarning) setError(limitWarning);
    } catch (err) {
      setError(err?.message || 'Failed to prepare selected photo(s).');
    } finally {
      setPreparingPhotos(false);
    }
  };

  const handleRemovePhoto = (localId) => {
    setPhotos((prev) => prev.filter((p) => p.localId !== localId));
  };

  const handleCreate = async () => {
    if (submitLockRef.current || saving || preparingPhotos) return;
    setError(null);
    setSuccess(null);

    if (!customerId) {
      setError('Please select a customer.');
      return;
    }
    if (!useMarga && !useMargee) {
      setError('Enable at least Marga or Margee to create a batch.');
      return;
    }
    if (photos.length > MAX_BATCH_PHOTOS) {
      setError(`Maximum ${MAX_BATCH_PHOTOS} photos allowed per batch.`);
      return;
    }

    const items = [];
    if (useMarga) {
      if (margaSummary.count === 0 || margaSummary.hasBlankOrInvalid) {
        setError('Enter valid positive decimal weights for every Marga hen row (e.g. 2.500 kg).');
        return;
      }
      const item = {
        hen_type: 'MARGA',
        hen_count: margaSummary.count,
        before_cutting_weight_kg: formatKg(margaSummary.totalWeight),
        weight_entries: margaSummary.validWeights.map((w) => w.toFixed(3)),
      };
      if (isAdmin && margaRate) {
        item.selling_rate_per_kg = margaRate;
      }
      items.push(item);
    }
    if (useMargee) {
      if (margeeSummary.count === 0 || margeeSummary.hasBlankOrInvalid) {
        setError('Enter valid positive decimal weights for every Margee hen row (e.g. 2.150 kg).');
        return;
      }
      const item = {
        hen_type: 'MARGEE',
        hen_count: margeeSummary.count,
        before_cutting_weight_kg: formatKg(margeeSummary.totalWeight),
        weight_entries: margeeSummary.validWeights.map((w) => w.toFixed(3)),
      };
      if (isAdmin && margeeRate) {
        item.selling_rate_per_kg = margeeRate;
      }
      items.push(item);
    }

    const payload = {
      batch_date: new Date().toISOString().slice(0, 10),
      customer_id: customerId,
      notes: notes.trim() || undefined,
      client_request_id: clientRequestIdRef.current,
      items,
    };
    if (isAdmin) {
      payload.assigned_user_id = assignedUserId;
    }

    submitLockRef.current = true;
    setSaving(true);
    try {
      let savedBatch = createdBatchRef.current;
      if (!savedBatch) {
        const { data } = await batchesApi.create(payload);
        savedBatch = data;
        createdBatchRef.current = data;
      }

      const pendingPhotos = photos.filter((p) => !p.uploaded);
      if (pendingPhotos.length > 0) {
        const formData = new FormData();
        formData.append('photo_stage', 'BEFORE_CUTTING');
        formData.append('hen_type', 'COMBINED');
        pendingPhotos.forEach((p, idx) => {
          formData.append('images', {
            uri: p.uri,
            name: p.name || `batch_${idx}.jpg`,
            type: p.mimeType || 'image/jpeg',
          });
        });

        setUploadProgress(0);
        await batchesApi.uploadPhoto(savedBatch.id, formData, (ev) => {
          if (ev.total) setUploadProgress(ev.loaded / ev.total);
        });
        setPhotos((prev) => prev.map((p) => ({ ...p, uploaded: true })));
      }

      setSuccess(`Batch ${savedBatch.batch_code} saved successfully.`);
      setCreatedPopup({
        batch: savedBatch,
        henCount: items.reduce((s, x) => s + x.hen_count, 0),
        photoCount: photos.length,
      });
    } catch (err) {
      setUploadProgress(null);
      if (createdBatchRef.current) {
        setError(
          `${extractApiError(err, 'Photo upload failed.')} Batch ${createdBatchRef.current.batch_code} was saved; tap Create Batch again to retry photo upload without duplicating the batch.`
        );
      } else {
        setError(extractApiError(err, 'Could not create batch. Please check your connection and try again.'));
      }
    } finally {
      setUploadProgress(null);
      setSaving(false);
      submitLockRef.current = false;
    }
  };

  if (loading) return <LoadingView label="Loading customers..." />;

  if (customers.length === 0) {
    return (
      <View style={styles.container}>
        <View style={{ padding: 16 }}>
          <EmptyView
            icon="people-outline"
            title="No Assigned Customers"
            description={
              isAdmin
                ? 'Add a customer on the Web Portal first.'
                : 'No customers are currently assigned to you by Admin.'
            }
          />
        </View>
      </View>
    );
  }

  return (
    <KeyboardAvoidingView
      style={styles.container}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      keyboardVerticalOffset={90}
    >
      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 32 }} keyboardShouldPersistTaps="handled">
        <ErrorBanner message={error} />
        <SuccessBanner message={success} />

        <AppCard>
          <Text style={styles.sectionTitle}>Select Customer *</Text>
          <TouchableOpacity
            onPress={toggleCustomerDropdown}
            activeOpacity={0.85}
            style={[
              styles.customerSelectorBtn,
              customerDropdownOpen && styles.customerSelectorBtnOpen,
            ]}
          >
            <View style={styles.customerAvatarBadge}>
              <Text style={styles.customerAvatarText}>
                {selectedCustomer ? getCustomerInitials(selectedCustomer.name) : '?'}
              </Text>
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.selectorPrimaryText} numberOfLines={1}>
                {selectedCustomer ? selectedCustomer.name : 'Select customer...'}
              </Text>
              <Text style={styles.selectorSubText}>
                {selectedCustomer
                  ? `Preference: ${formatCustomerPreference(selectedCustomer.preference)}`
                  : `${customers.length} customer(s) available`}
              </Text>
            </View>
            <Ionicons
              name={customerDropdownOpen ? 'chevron-up' : 'chevron-down'}
              size={20}
              color={PALETTE.primary}
            />
          </TouchableOpacity>

          {customerDropdownOpen && (
            <View style={styles.dropdownPanel}>
              <View style={styles.dropdownSearchWrap}>
                <Ionicons name="search-outline" size={17} color="#64748B" />
                <TextInput
                  style={styles.dropdownSearchInput}
                  placeholder="Search customer..."
                  placeholderTextColor="#94A3B8"
                  value={customerSearch}
                  onChangeText={handleCustomerSearchChange}
                  autoCorrect={false}
                  returnKeyType="search"
                />
                {customerSearch.length > 0 && (
                  <TouchableOpacity
                    onPress={() => handleCustomerSearchChange('')}
                    accessibilityLabel="Clear search"
                    hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                  >
                    <Ionicons name="close-circle" size={18} color="#94A3B8" />
                  </TouchableOpacity>
                )}
              </View>

              <ScrollView
                style={styles.dropdownList}
                nestedScrollEnabled
                keyboardShouldPersistTaps="handled"
                showsVerticalScrollIndicator
                onScroll={handleDropdownScroll}
                scrollEventThrottle={100}
              >
                {filteredCustomers.length === 0 ? (
                  <View style={styles.dropdownEmptyWrap}>
                    <Ionicons name="search-outline" size={18} color="#94A3B8" />
                    <Text style={styles.dropdownEmptyText}>No customers found</Text>
                  </View>
                ) : (
                  visibleCustomers.map((c, idx) => {
                    const active = c.id === customerId;
                    const isLast = idx === visibleCustomers.length - 1;
                    return (
                      <TouchableOpacity
                        key={c.id}
                        activeOpacity={0.75}
                        onPress={() => handleSelectCustomer(c.id)}
                        style={[
                          styles.dropdownRow,
                          !isLast && styles.dropdownRowDivider,
                          active && styles.dropdownRowActive,
                        ]}
                      >
                        <View style={[styles.dropdownAvatar, active && styles.dropdownAvatarActive]}>
                          <Text style={[styles.dropdownAvatarText, active && styles.dropdownAvatarTextActive]}>
                            {getCustomerInitials(c.name)}
                          </Text>
                        </View>
                        <View style={{ flex: 1 }}>
                          <Text
                            style={[styles.dropdownRowName, active && styles.dropdownRowNameActive]}
                            numberOfLines={1}
                          >
                            {c.name}
                          </Text>
                          <Text style={styles.dropdownRowMeta}>
                            Preference: {formatCustomerPreference(c.preference)}
                          </Text>
                        </View>
                        {active ? (
                          <Ionicons name="checkmark-circle" size={20} color={PALETTE.primary} />
                        ) : null}
                      </TouchableOpacity>
                    );
                  })
                )}
              </ScrollView>
            </View>
          )}
        </AppCard>

        {isAdmin && (
          <AppCard>
            <Text style={styles.sectionTitle}>Assign Cutting Staff</Text>
            <View style={styles.chipWrap}>
              {staff.map((s) => {
                const active = s.id === assignedUserId;
                return (
                  <TouchableOpacity
                    key={s.id}
                    onPress={() => setAssignedUserId(s.id)}
                    style={[styles.selectChip, active && styles.selectChipActive]}
                  >
                    <Text style={[styles.selectChipText, active && { color: '#FFFFFF' }]}>{s.full_name}</Text>
                  </TouchableOpacity>
                );
              })}
            </View>
          </AppCard>
        )}

        <AppCard>
          <View style={styles.switchRow}>
            <View>
              <Text style={styles.typeTitle}>Marga (Male Hen)</Text>
              <Text style={styles.typeSubtitle}>Enter individual hen weights</Text>
            </View>
            <Switch value={useMarga} onValueChange={toggleMarga} trackColor={{ true: PALETTE.secondary }} />
          </View>
          {useMarga && (
            <WeightEntriesEditor
              entries={margaWeights}
              onChangeEntries={setMargaWeights}
              editable={!saving}
              accentColor={PALETTE.secondary}
              extraFooter={
                isAdmin ? (
                  <View style={{ marginTop: 10 }}>
                    <AppInput
                      label="Marga Selling Rate (₹/kg)"
                      keyboardType="decimal-pad"
                      value={margaRate}
                      onChangeText={setMargaRate}
                    />
                  </View>
                ) : null
              }
            />
          )}
        </AppCard>

        <AppCard>
          <View style={styles.switchRow}>
            <View>
              <Text style={styles.typeTitle}>Margee (Female Hen)</Text>
              <Text style={styles.typeSubtitle}>Enter individual hen weights</Text>
            </View>
            <Switch value={useMargee} onValueChange={toggleMargee} trackColor={{ true: PALETTE.secondary }} />
          </View>
          {useMargee && (
            <WeightEntriesEditor
              entries={margeeWeights}
              onChangeEntries={setMargeeWeights}
              editable={!saving}
              accentColor={PALETTE.secondary}
              extraFooter={
                isAdmin ? (
                  <View style={{ marginTop: 10 }}>
                    <AppInput
                      label="Margee Selling Rate (₹/kg)"
                      keyboardType="decimal-pad"
                      value={margeeRate}
                      onChangeText={setMargeeRate}
                    />
                  </View>
                ) : null
              }
            />
          )}
        </AppCard>

        <AppCard>
          <View style={styles.photoHeaderRow}>
            <View style={{ flex: 1 }}>
              <Text style={styles.sectionTitle}>Batch Photos</Text>
              <Text style={styles.typeSubtitle}>Attach up to {MAX_BATCH_PHOTOS} before-cutting batch photos</Text>
            </View>
            <View style={[styles.photoCounterBadge, photos.length >= MAX_BATCH_PHOTOS && styles.photoCounterFull]}>
              <Text style={[styles.photoCounterText, photos.length >= MAX_BATCH_PHOTOS && { color: PALETTE.primary }]}>
                {photos.length}/{MAX_BATCH_PHOTOS}
              </Text>
            </View>
          </View>

          <View style={styles.photoActions}>
            <AppButton
              title={preparingPhotos ? 'Processing...' : 'Camera'}
              variant="secondary"
              icon="camera-outline"
              onPress={() => handleAddPhotos(true)}
              disabled={photos.length >= MAX_BATCH_PHOTOS || preparingPhotos || saving}
              style={{ flex: 1 }}
            />
            <AppButton
              title={preparingPhotos ? 'Processing...' : 'Gallery'}
              variant="outline"
              icon="images-outline"
              onPress={() => handleAddPhotos(false)}
              disabled={photos.length >= MAX_BATCH_PHOTOS || preparingPhotos || saving}
              style={{ flex: 1 }}
            />
          </View>

          {photos.length >= MAX_BATCH_PHOTOS ? (
            <Text style={styles.limitReachedText}>
              Maximum {MAX_BATCH_PHOTOS}/{MAX_BATCH_PHOTOS} photos selected. Remove a photo to add another.
            </Text>
          ) : null}

          {photos.length === 0 ? (
            <View style={styles.emptyPhotosBox}>
              <Ionicons name="images-outline" size={20} color={PALETTE.textSecondary} />
              <Text style={styles.emptyPhotosText}>No photos selected yet (0/{MAX_BATCH_PHOTOS}).</Text>
            </View>
          ) : (
            <View style={styles.photoGrid}>
              {photos.map((p, idx) => (
                <View key={p.localId} style={styles.photoBox}>
                  <TouchableOpacity onPress={() => setPreviewUri(p.uri)} style={{ flex: 1 }}>
                    <Image source={{ uri: p.uri }} style={styles.photoImg} />
                  </TouchableOpacity>
                  {!saving && (
                    <TouchableOpacity
                      onPress={() => handleRemovePhoto(p.localId)}
                      style={styles.removePhotoBtn}
                      accessibilityLabel={`Remove photo ${idx + 1}`}
                    >
                      <Ionicons name="close" size={14} color="#FFFFFF" />
                    </TouchableOpacity>
                  )}
                </View>
              ))}
            </View>
          )}
        </AppCard>

        <UploadProgressBar progress={uploadProgress} label="Uploading batch photos..." />

        <AppCard>
          <AppInput
            label="Notes (Optional)"
            placeholder="Any special cutting instructions..."
            value={notes}
            onChangeText={setNotes}
            multiline
          />
        </AppCard>

        <AppButton
          title={createdBatchRef.current ? 'Retry Photo Upload' : isAdmin ? 'Allocate Batch' : 'Create Batch'}
          icon="checkmark-circle-outline"
          onPress={handleCreate}
          loading={saving}
          disabled={preparingPhotos || saving}
        />

        <Modal visible={Boolean(previewUri)} transparent animationType="fade" onRequestClose={() => setPreviewUri(null)}>
          <TouchableOpacity style={styles.modalBg} activeOpacity={1} onPress={() => setPreviewUri(null)}>
            {previewUri ? <Image source={{ uri: previewUri }} style={styles.modalImg} resizeMode="contain" /> : null}
          </TouchableOpacity>
        </Modal>

        <AppConfirmModal
          visible={Boolean(createdPopup)}
          title="Batch Created"
          message={
            createdPopup
              ? `Batch ${createdPopup.batch.batch_code} saved with ${createdPopup.henCount} hen(s) and ${createdPopup.photoCount} photo(s).`
              : ''
          }
          icon="checkmark-circle"
          tone="secondary"
          confirmText="View Batch Details"
          showCancel={false}
          onConfirm={() => {
            const targetBatch = createdPopup?.batch;
            setCreatedPopup(null);
            if (targetBatch) {
              navigation.replace('BatchWork', { batchId: targetBatch.id, batchCode: targetBatch.batch_code });
            }
          }}
        />
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: PALETTE.background },
  sectionTitle: { fontSize: 15, fontWeight: '700', color: PALETTE.textPrimary, marginBottom: 10 },
  chipWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  selectChip: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: PALETTE.border,
    backgroundColor: PALETTE.background,
  },
  selectChipActive: { backgroundColor: PALETTE.primary, borderColor: PALETTE.primary },
  selectChipText: { fontSize: 13, fontWeight: '600', color: PALETTE.textPrimary },
  switchRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  typeTitle: { fontSize: 16, fontWeight: '700', color: PALETTE.secondary },
  typeSubtitle: { fontSize: 12, color: PALETTE.textSecondary, marginTop: 2 },
  photoHeaderRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 10 },
  photoCounterBadge: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
    backgroundColor: PALETTE.background,
    borderWidth: 1,
    borderColor: PALETTE.border,
  },
  photoCounterFull: {
    backgroundColor: '#EFF6FF',
    borderColor: '#BFDBFE',
  },
  photoCounterText: { fontSize: 13, fontWeight: '800', color: PALETTE.textPrimary },
  photoActions: { flexDirection: 'row', gap: 10, marginBottom: 12 },
  limitReachedText: { fontSize: 12, fontWeight: '600', color: PALETTE.primary, marginBottom: 10 },
  emptyPhotosBox: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    padding: 16,
    borderRadius: 10,
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: PALETTE.border,
    backgroundColor: PALETTE.background,
  },
  emptyPhotosText: { fontSize: 13, color: PALETTE.textSecondary, fontWeight: '600' },
  photoGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  photoBox: {
    position: 'relative',
    width: 96,
    height: 96,
    borderRadius: 10,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: PALETTE.border,
  },
  photoImg: { width: '100%', height: '100%' },
  removePhotoBtn: {
    position: 'absolute',
    top: 4,
    right: 4,
    backgroundColor: PALETTE.danger,
    width: 24,
    height: 24,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalBg: { flex: 1, backgroundColor: 'rgba(15,23,42,0.9)', justifyContent: 'center', alignItems: 'center', padding: 16 },
  modalImg: { width: '100%', height: '80%' },
  customerSelectorBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 11,
  },
  customerSelectorBtnOpen: {
    borderColor: PALETTE.primary,
    backgroundColor: '#F8FAFF',
  },
  customerAvatarBadge: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: '#EFF6FF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  customerAvatarText: { fontSize: 14, fontWeight: '800', color: PALETTE.primary },
  selectorPrimaryText: { fontSize: 15, fontWeight: '700', color: PALETTE.textPrimary },
  selectorSubText: { fontSize: 12, color: PALETTE.textSecondary, marginTop: 2 },
  dropdownPanel: {
    marginTop: 8,
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.08,
    shadowRadius: 12,
    elevation: 3,
    overflow: 'hidden',
  },
  dropdownSearchWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 12,
    paddingVertical: 9,
    backgroundColor: '#F8FAFC',
    borderBottomWidth: 1,
    borderBottomColor: '#E2E8F0',
  },
  dropdownSearchInput: {
    flex: 1,
    fontSize: 14,
    color: PALETTE.textPrimary,
    paddingVertical: 0,
  },
  dropdownList: {
    maxHeight: 224,
  },
  dropdownEmptyWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 20,
    paddingHorizontal: 12,
  },
  dropdownEmptyText: {
    fontSize: 13,
    fontWeight: '600',
    color: PALETTE.textSecondary,
  },
  dropdownRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    backgroundColor: '#FFFFFF',
  },
  dropdownRowDivider: {
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
  },
  dropdownRowActive: {
    backgroundColor: '#EFF6FF',
  },
  dropdownAvatar: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: '#F1F5F9',
    alignItems: 'center',
    justifyContent: 'center',
  },
  dropdownAvatarActive: {
    backgroundColor: PALETTE.primary,
  },
  dropdownAvatarText: {
    fontSize: 13,
    fontWeight: '800',
    color: PALETTE.textPrimary,
  },
  dropdownAvatarTextActive: {
    color: '#FFFFFF',
  },
  dropdownRowName: {
    fontSize: 14,
    fontWeight: '600',
    color: PALETTE.textPrimary,
  },
  dropdownRowNameActive: {
    fontWeight: '700',
    color: PALETTE.primary,
  },
  dropdownRowMeta: {
    fontSize: 11.5,
    color: PALETTE.textSecondary,
    marginTop: 1,
  },
});

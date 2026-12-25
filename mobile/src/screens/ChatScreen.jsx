import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Alert,
  FlatList,
  Image,
  KeyboardAvoidingView,
  Modal,
  Platform,
  RefreshControl,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import * as ImagePicker from 'expo-image-picker';
import {
  createAudioPlayer,
  RecordingPresets,
  requestRecordingPermissionsAsync,
  setAudioModeAsync,
  useAudioRecorder,
} from 'expo-audio';
import { Ionicons } from '@expo/vector-icons';
import { extractApiError } from '../api/client';
import { chatApi } from '../api/endpoints';
import { useAuth } from '../context/AuthContext';
import { EmptyView, ErrorBanner, LoadingView, UploadProgressBar, UserAvatar } from '../components/CommonUI';
import { PALETTE } from '../theme/palette';

export default function ChatScreen() {
  const { user, isAdmin } = useAuth();
  const [threads, setThreads] = useState([]);
  const [threadSearch, setThreadSearch] = useState('');
  const [activeThreadId, setActiveThreadId] = useState(null);
  const [messages, setMessages] = useState([]);
  const [text, setText] = useState('');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [sending, setSending] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(null);
  const [error, setError] = useState(null);
  const [isRecording, setIsRecording] = useState(false);
  const [recSeconds, setRecSeconds] = useState(0);
  const [playingId, setPlayingId] = useState(null);
  const [previewUri, setPreviewUri] = useState(null);

  const audioRecorder = useAudioRecorder(RecordingPresets.HIGH_QUALITY);
  const activePlayerRef = useRef(null);
  const recTimerRef = useRef(null);
  const listRef = useRef(null);

  useEffect(() => {
    return () => {
      if (recTimerRef.current) clearInterval(recTimerRef.current);
      if (activePlayerRef.current) {
        try {
          activePlayerRef.current.remove();
        } catch {
          // ignore
        }
      }
    };
  }, []);

  const loadThreads = useCallback(async (isManualRefresh = false) => {
    if (isManualRefresh) setRefreshing(true);
    try {
      const { data } = await chatApi.listThreads();
      const list = data.results || [];
      setThreads(list);
      if (!isAdmin && list.length > 0) {
        setActiveThreadId((prev) => prev || list[0].id);
      }
    } catch (err) {
      setError(extractApiError(err, 'Could not load chat threads.'));
    } finally {
      setLoading(false);
      if (isManualRefresh) setRefreshing(false);
    }
  }, [isAdmin]);

  const loadMessages = useCallback(
    async (tid, isManualRefresh = false) => {
      if (!tid) return;
      if (isManualRefresh) setRefreshing(true);
      try {
        const { data } = await chatApi.listMessages(tid);
        const list = data || [];
        setMessages(list);
        const hasUnread = list.some((m) => !m.is_read && m.sender !== user?.id);
        if (hasUnread) {
          await chatApi.markRead(tid);
        }
      } catch (err) {
        setError(extractApiError(err, 'Could not load messages.'));
      } finally {
        if (isManualRefresh) setRefreshing(false);
      }
    },
    [user?.id]
  );

  useFocusEffect(
    useCallback(() => {
      loadThreads();
    }, [loadThreads])
  );

  useEffect(() => {
    if (activeThreadId) {
      loadMessages(activeThreadId);
    }
  }, [activeThreadId, loadMessages]);

  const handleSendText = async () => {
    if (!activeThreadId || !text.trim() || sending) return;
    const msg = text.trim();
    const tempId = `mob_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    setText('');
    setSending(true);
    setError(null);
    try {
      await chatApi.sendText(activeThreadId, msg, tempId);
      await loadMessages(activeThreadId);
    } catch (err) {
      setText(msg);
      setError(extractApiError(err, 'Failed to send message.'));
    } finally {
      setSending(false);
    }
  };

  const handleSendPhoto = async (useCamera) => {
    if (!activeThreadId) return;
    setError(null);
    const perm = useCamera
      ? await ImagePicker.requestCameraPermissionsAsync()
      : await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) {
      Alert.alert('Permission required', 'Camera or photo library access is needed to share photos.');
      return;
    }
    const res = useCamera
      ? await ImagePicker.launchCameraAsync({ quality: 0.75 })
      : await ImagePicker.launchImageLibraryAsync({ quality: 0.75 });
    if (res.canceled || !res.assets?.length) return;
    const asset = res.assets[0];
    if (asset.fileSize && asset.fileSize > 5 * 1024 * 1024) {
      setError('Photo exceeds 5 MB limit.');
      return;
    }

    const formData = new FormData();
    formData.append('message_type', 'IMAGE');
    formData.append('client_temp_id', `img_${Date.now()}`);
    formData.append('media_file', {
      uri: asset.uri,
      name: `chat_${Date.now()}.jpg`,
      type: asset.mimeType || 'image/jpeg',
    });

    setUploadProgress(0);
    try {
      await chatApi.sendMedia(activeThreadId, formData, (ev) => {
        if (ev.total) setUploadProgress(ev.loaded / ev.total);
      });
      await loadMessages(activeThreadId);
    } catch (err) {
      setError(extractApiError(err, 'Failed to send photo.'));
    } finally {
      setUploadProgress(null);
    }
  };

  const toggleVoiceNote = async () => {
    if (!activeThreadId) return;
    setError(null);
    if (isRecording) {
      if (recTimerRef.current) clearInterval(recTimerRef.current);
      const duration = Math.max(1, recSeconds);
      try {
        await audioRecorder.stop();
        setIsRecording(false);
        setRecSeconds(0);
        const uri = audioRecorder.uri;
        if (uri) {
          const formData = new FormData();
          formData.append('message_type', 'AUDIO');
          formData.append('duration_seconds', String(duration));
          formData.append('client_temp_id', `aud_${Date.now()}`);
          formData.append('media_file', {
            uri,
            name: `voice_${Date.now()}.m4a`,
            type: 'audio/m4a',
          });
          setUploadProgress(0);
          await chatApi.sendMedia(activeThreadId, formData, (ev) => {
            if (ev.total) setUploadProgress(ev.loaded / ev.total);
          });
          await loadMessages(activeThreadId);
        }
      } catch (err) {
        setIsRecording(false);
        setRecSeconds(0);
        setError(extractApiError(err, 'Could not upload voice note.'));
      } finally {
        setUploadProgress(null);
      }
      return;
    }

    const perm = await requestRecordingPermissionsAsync();
    if (!perm.granted) {
      Alert.alert('Permission required', 'Microphone permission is needed for voice notes.');
      return;
    }
    await setAudioModeAsync({ allowsRecording: true, playsInSilentMode: true });
    await audioRecorder.prepareToRecordAsync();
    audioRecorder.record();
    setRecSeconds(0);
    setIsRecording(true);
    recTimerRef.current = setInterval(() => setRecSeconds((s) => s + 1), 1000);
  };

  const togglePlayAudio = async (item) => {
    try {
      if (playingId === item.id && activePlayerRef.current) {
        activePlayerRef.current.pause();
        setPlayingId(null);
        return;
      }
      await setAudioModeAsync({ allowsRecording: false, playsInSilentMode: true });
      if (activePlayerRef.current) {
        activePlayerRef.current.remove();
        activePlayerRef.current = null;
      }
      const player = createAudioPlayer({ uri: item.media_file });
      activePlayerRef.current = player;
      setPlayingId(item.id);
      player.addListener('playbackStatusUpdate', (st) => {
        if (st.didJustFinish) {
          setPlayingId(null);
        }
      });
      player.play();
    } catch {
      setPlayingId(null);
      Alert.alert('Error', 'Could not play audio message.');
    }
  };

  if (loading) return <LoadingView label="Loading private 1:1 chats..." />;

  if (threads.length === 0) {
    return (
      <View style={[styles.container, { padding: 16 }]}>
        <ErrorBanner message={error} />
        <EmptyView
          icon="chatbubbles-outline"
          title="No Chat Thread Available"
          description="Ask Admin to create a cutting staff or Admin account to enable 1:1 messaging."
        />
      </View>
    );
  }

  if (isAdmin && !activeThreadId) {
    const q = threadSearch.trim().toLowerCase();
    const filteredThreads = q
      ? threads.filter((t) => String(t.user_name || '').toLowerCase().includes(q))
      : threads;

    return (
      <View style={styles.container}>
        <View style={styles.inboxHeader}>
          <View style={styles.inboxSearchBox}>
            <Ionicons name="search-outline" size={18} color={PALETTE.textSecondary} />
            <TextInput
              style={styles.inboxSearchInput}
              placeholder="Search cutting staff..."
              placeholderTextColor="#94A3B8"
              value={threadSearch}
              onChangeText={setThreadSearch}
            />
            {threadSearch.length > 0 && (
              <TouchableOpacity onPress={() => setThreadSearch('')}>
                <Ionicons name="close-circle" size={18} color="#94A3B8" />
              </TouchableOpacity>
            )}
          </View>
          <TouchableOpacity
            onPress={() => loadThreads(true)}
            style={styles.refreshBtn}
            accessibilityLabel="Refresh conversations"
          >
            <Ionicons name="refresh-outline" size={18} color={PALETTE.primary} />
          </TouchableOpacity>
        </View>

        <FlatList
          data={filteredThreads}
          keyExtractor={(item) => String(item.id)}
          contentContainerStyle={{ padding: 14, flexGrow: 1 }}
          refreshControl={
            <RefreshControl refreshing={refreshing} onRefresh={() => loadThreads(true)} colors={[PALETTE.primary]} />
          }
          ListHeaderComponent={<ErrorBanner message={error} />}
          ListEmptyComponent={
            <EmptyView
              icon="chatbubbles-outline"
              title="No matching staff"
              description="No active 1:1 conversations match your search."
            />
          }
          renderItem={({ item }) => {
            const timeStr = item.last_message_at
              ? new Date(item.last_message_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
              : '';
            return (
              <TouchableOpacity
                activeOpacity={0.8}
                onPress={() => {
                  setMessages([]);
                  setActiveThreadId(item.id);
                }}
                style={styles.inboxRow}
              >
                <UserAvatar uri={item.user_photo} name={item.user_name} size={46} />
                <View style={{ flex: 1 }}>
                  <View style={styles.inboxRowTop}>
                    <Text style={styles.inboxName}>{item.user_name}</Text>
                    {timeStr ? <Text style={styles.inboxTime}>{timeStr}</Text> : null}
                  </View>
                  <Text style={styles.inboxPreview} numberOfLines={1}>
                    {item.last_message_preview || 'Tap to start 1:1 conversation'}
                  </Text>
                </View>
                {item.unread_count > 0 ? (
                  <View style={styles.unreadPill}>
                    <Text style={styles.unreadPillText}>{item.unread_count}</Text>
                  </View>
                ) : (
                  <Ionicons name="chevron-forward" size={18} color={PALETTE.textSecondary} />
                )}
              </TouchableOpacity>
            );
          }}
        />
      </View>
    );
  }

  const activeThread = threads.find((t) => t.id === activeThreadId) || null;
  const partnerName = activeThread ? (isAdmin ? activeThread.user_name : activeThread.admin_name) : '';
  const partnerPhoto = activeThread ? (isAdmin ? activeThread.user_photo : activeThread.admin_photo) : null;

  return (
    <KeyboardAvoidingView
      style={styles.container}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      keyboardVerticalOffset={90}
    >
      {activeThread && (
        <View style={styles.partnerBar}>
          {isAdmin && (
            <TouchableOpacity
              onPress={() => {
                setActiveThreadId(null);
                setMessages([]);
                loadThreads();
              }}
              style={styles.backToInboxBtn}
            >
              <Ionicons name="chevron-back" size={16} color={PALETTE.primary} />
              <Text style={styles.backToInboxText}>Staff</Text>
            </TouchableOpacity>
          )}
          <UserAvatar uri={partnerPhoto} name={partnerName} size={36} />
          <View style={{ flex: 1 }}>
            <Text style={styles.partnerName}>{partnerName}</Text>
            <Text style={styles.partnerSub}>Private 1:1 Conversation</Text>
          </View>
          <TouchableOpacity
            onPress={() => loadMessages(activeThreadId, true)}
            style={styles.refreshBtn}
            accessibilityLabel="Refresh messages"
          >
            <Ionicons name="refresh-outline" size={18} color={PALETTE.primary} />
          </TouchableOpacity>
        </View>
      )}

      <ErrorBanner message={error} />
      <UploadProgressBar progress={uploadProgress} label="Uploading attachment..." />

      {isRecording && (
        <View style={styles.recordingBanner}>
          <Ionicons name="radio-button-on" size={14} color={PALETTE.danger} />
          <Text style={styles.recordingText}>Recording voice message • {recSeconds}s (tap stop to send)</Text>
        </View>
      )}

      <FlatList
        ref={listRef}
        data={messages}
        keyExtractor={(item) => String(item.id)}
        contentContainerStyle={{ padding: 14, flexGrow: 1 }}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => loadMessages(activeThreadId, true)}
            colors={[PALETTE.primary]}
          />
        }
        onContentSizeChange={() => listRef.current?.scrollToEnd({ animated: true })}
        ListEmptyComponent={
          <EmptyView
            icon="chatbubble-ellipses-outline"
            title="Start Conversation"
            description="Send a text, photo, or voice note in this private thread."
          />
        }
        renderItem={({ item }) => {
          const isMe = item.sender === user?.id;
          const time = item.created_at
            ? new Date(item.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
            : '';
          return (
            <View style={[styles.bubble, isMe ? styles.myBubble : styles.theirBubble]}>
              {item.message_type === 'IMAGE' && item.media_file ? (
                <TouchableOpacity activeOpacity={0.9} onPress={() => setPreviewUri(item.media_file)}>
                  <Image source={{ uri: item.media_file }} style={styles.msgImg} />
                </TouchableOpacity>
              ) : null}
              {item.message_type === 'AUDIO' && item.media_file ? (
                <TouchableOpacity onPress={() => togglePlayAudio(item)} style={styles.audioBtn}>
                  <Ionicons
                    name={playingId === item.id ? 'pause-circle' : 'play-circle'}
                    size={26}
                    color={isMe ? '#FFFFFF' : PALETTE.primary}
                  />
                  <Text style={{ color: isMe ? '#FFFFFF' : PALETTE.textPrimary, fontWeight: '600' }}>
                    {playingId === item.id ? 'Pause' : 'Voice Note'}
                    {item.duration_seconds ? ` (${item.duration_seconds}s)` : ''}
                  </Text>
                </TouchableOpacity>
              ) : null}
              {item.body_text ? (
                <Text style={{ color: isMe ? '#FFFFFF' : PALETTE.textPrimary, fontSize: 15 }}>
                  {item.body_text}
                </Text>
              ) : null}
              <View style={styles.metaRow}>
                <Text style={[styles.timeText, { color: isMe ? 'rgba(255,255,255,0.75)' : PALETTE.textSecondary }]}>
                  {time}
                </Text>
                {isMe ? (
                  <Ionicons
                    name={item.is_read ? 'checkmark-done' : 'checkmark'}
                    size={13}
                    color="rgba(255,255,255,0.85)"
                  />
                ) : null}
              </View>
            </View>
          );
        }}
      />

      <View style={styles.inputBar}>
        <TouchableOpacity onPress={() => handleSendPhoto(true)} style={styles.iconBtn} disabled={isRecording}>
          <Ionicons name="camera-outline" size={22} color={PALETTE.secondary} />
        </TouchableOpacity>
        <TouchableOpacity onPress={() => handleSendPhoto(false)} style={styles.iconBtn} disabled={isRecording}>
          <Ionicons name="image-outline" size={22} color={PALETTE.secondary} />
        </TouchableOpacity>
        <TouchableOpacity onPress={toggleVoiceNote} style={styles.iconBtn}>
          <Ionicons
            name={isRecording ? 'stop-circle' : 'mic-outline'}
            size={24}
            color={isRecording ? PALETTE.danger : PALETTE.primary}
          />
        </TouchableOpacity>
        <TextInput
          style={styles.input}
          value={text}
          onChangeText={setText}
          placeholder={isRecording ? `Recording (${recSeconds}s)... tap stop` : 'Type a message...'}
          placeholderTextColor="#94A3B8"
          editable={!isRecording}
        />
        <TouchableOpacity
          onPress={handleSendText}
          style={[styles.sendBtn, (!text.trim() || isRecording || sending) && { opacity: 0.5 }]}
          disabled={!text.trim() || isRecording || sending}
        >
          <Ionicons name="send" size={18} color="#FFFFFF" />
        </TouchableOpacity>
      </View>

      <Modal visible={Boolean(previewUri)} transparent animationType="fade" onRequestClose={() => setPreviewUri(null)}>
        <TouchableOpacity style={styles.modalBg} activeOpacity={1} onPress={() => setPreviewUri(null)}>
          {previewUri ? <Image source={{ uri: previewUri }} style={styles.modalImg} resizeMode="contain" /> : null}
        </TouchableOpacity>
      </Modal>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: PALETTE.background },
  partnerBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 14,
    paddingVertical: 10,
    backgroundColor: PALETTE.surface,
    borderBottomWidth: 1,
    borderColor: PALETTE.border,
  },
  backToInboxBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 999,
    backgroundColor: '#EFF6FF',
    borderWidth: 1,
    borderColor: '#BFDBFE',
  },
  backToInboxText: { fontSize: 12, fontWeight: '700', color: PALETTE.primary },
  inboxHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    padding: 12,
    backgroundColor: PALETTE.surface,
    borderBottomWidth: 1,
    borderColor: PALETTE.border,
  },
  inboxSearchBox: {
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
  inboxSearchInput: { flex: 1, fontSize: 14, color: PALETTE.textPrimary },
  inboxRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: PALETTE.surface,
    borderWidth: 1,
    borderColor: PALETTE.border,
    borderRadius: 14,
    padding: 12,
    marginBottom: 10,
  },
  inboxRowTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 3 },
  inboxName: { fontSize: 15, fontWeight: '800', color: PALETTE.textPrimary },
  inboxTime: { fontSize: 11, color: PALETTE.textSecondary },
  inboxPreview: { fontSize: 13, color: PALETTE.textSecondary },
  unreadPill: {
    backgroundColor: PALETTE.secondary,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
    minWidth: 24,
    alignItems: 'center',
  },
  unreadPillText: { color: '#FFFFFF', fontSize: 12, fontWeight: '800' },
  partnerName: { fontSize: 15, fontWeight: '800', color: PALETTE.textPrimary },
  partnerSub: { fontSize: 11, fontWeight: '600', color: PALETTE.secondary, marginTop: 1 },
  refreshBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: '#EFF6FF',
    borderWidth: 1,
    borderColor: '#BFDBFE',
    alignItems: 'center',
    justifyContent: 'center',
  },
  recordingBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 14,
    paddingVertical: 8,
    backgroundColor: PALETTE.dangerBg,
    borderBottomWidth: 1,
    borderColor: '#FECACA',
  },
  recordingText: { fontSize: 12, fontWeight: '700', color: PALETTE.danger },
  bubble: { maxWidth: '80%', padding: 12, borderRadius: 16, marginBottom: 8 },
  myBubble: { alignSelf: 'flex-end', backgroundColor: PALETTE.primary, borderBottomRightRadius: 4 },
  theirBubble: {
    alignSelf: 'flex-start',
    backgroundColor: PALETTE.surface,
    borderWidth: 1,
    borderColor: PALETTE.border,
    borderBottomLeftRadius: 4,
  },
  msgImg: { width: 205, height: 160, borderRadius: 10, marginBottom: 6 },
  audioBtn: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 2 },
  metaRow: { flexDirection: 'row', justifyContent: 'flex-end', alignItems: 'center', gap: 4, marginTop: 4 },
  timeText: { fontSize: 11 },
  inputBar: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 10,
    backgroundColor: PALETTE.surface,
    borderTopWidth: 1,
    borderColor: PALETTE.border,
    gap: 6,
  },
  iconBtn: { padding: 5 },
  input: {
    flex: 1,
    borderWidth: 1,
    borderColor: PALETTE.border,
    borderRadius: 20,
    paddingHorizontal: 14,
    paddingVertical: 9,
    backgroundColor: PALETTE.background,
    color: PALETTE.textPrimary,
    fontSize: 14,
  },
  sendBtn: {
    backgroundColor: PALETTE.primary,
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalBg: { flex: 1, backgroundColor: 'rgba(15,23,42,0.92)', justifyContent: 'center', alignItems: 'center', padding: 16 },
  modalImg: { width: '100%', height: '80%' },
});

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Image as ImageIcon, Mic, RefreshCw, Send, Square } from 'lucide-react';
import { chatApi } from '../api/endpoints';
import { useAuth } from '../context/AuthContext';
import { EmptyState, ErrorBanner, LoadingState } from '../components/ui/StateViews';

interface ChatThread {
  id: number;
  admin_name: string;
  user_name: string;
  unread_count: number;
}

interface ChatMessage {
  id: number;
  sender: number;
  sender_name: string;
  message_type: 'TEXT' | 'IMAGE' | 'AUDIO';
  body_text?: string | null;
  media_file?: string | null;
  duration_seconds?: number | null;
  created_at: string;
}

export const ChatsPage: React.FC = () => {
  const { user, isAdmin } = useAuth();
  const [threads, setThreads] = useState<ChatThread[]>([]);
  const [activeId, setActiveId] = useState<number | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [text, setText] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [recording, setRecording] = useState(false);

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const recStartRef = useRef<number>(0);

  const loadThreads = useCallback(async () => {
    try {
      const res = await chatApi.listThreads();
      const list: ChatThread[] = res.data.results || [];
      setThreads(list);
      if (list.length > 0) {
        setActiveId((prev) => prev ?? list[0].id);
      }
    } catch {
      setError('Failed to load chats.');
    } finally {
      setLoading(false);
    }
  }, []);

  const loadMessages = useCallback(
    async (threadId: number) => {
      try {
        const res = await chatApi.listMessages(threadId);
        const list: ChatMessage[] = res.data || [];
        setMessages(list);
        const hasUnread = list.some((m) => !(m as ChatMessage & { is_read?: boolean }).is_read && m.sender !== user?.id);
        if (hasUnread) {
          await chatApi.markRead(threadId);
        }
      } catch {
        setError('Failed to load messages.');
      }
    },
    [user?.id]
  );

  useEffect(() => {
    void loadThreads();
  }, [loadThreads]);

  useEffect(() => {
    if (!activeId) return;
    void loadMessages(activeId);
  }, [activeId, loadMessages]);

  const handleSendText = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeId || !text.trim()) return;
    setError(null);
    const msg = text.trim();
    setText('');
    try {
      await chatApi.sendText(activeId, msg);
      await loadMessages(activeId);
    } catch {
      setText(msg);
      setError('Failed to send message.');
    }
  };

  const handlePhotoUpload = async (file: File | null) => {
    if (!activeId || !file) return;
    setError(null);
    const formData = new FormData();
    formData.append('message_type', 'IMAGE');
    formData.append('media_file', file);
    try {
      await chatApi.sendMedia(activeId, formData);
      await loadMessages(activeId);
    } catch {
      setError('Failed to upload image attachment (max 5 MB).');
    }
  };

  const toggleRecording = async () => {
    if (!activeId) return;
    if (recording && mediaRecorderRef.current) {
      mediaRecorderRef.current.stop();
      setRecording(false);
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const recorder = new MediaRecorder(stream);
      audioChunksRef.current = [];
      recStartRef.current = Date.now();
      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) audioChunksRef.current.push(ev.data);
      };
      recorder.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        const blob = new Blob(audioChunksRef.current, { type: 'audio/webm' });
        const secs = Math.max(1, Math.round((Date.now() - recStartRef.current) / 1000));
        const formData = new FormData();
        formData.append('message_type', 'AUDIO');
        formData.append('duration_seconds', String(secs));
        formData.append('media_file', blob, `voice_${Date.now()}.webm`);
        await chatApi.sendMedia(activeId, formData);
        await loadMessages(activeId);
      };
      mediaRecorderRef.current = recorder;
      recorder.start();
      setRecording(true);
    } catch {
      setError('Microphone permission denied or unavailable.');
    }
  };

  if (loading) return <LoadingState label="Loading 1:1 chats..." />;
  if (threads.length === 0) {
    return <EmptyState title="No chat threads available" description="Create cutting staff accounts to start 1:1 chats." />;
  }

  const activeThread = threads.find((t) => t.id === activeId);

  return (
    <div>
      <h1 style={{ margin: '0 0 16px', fontSize: 24 }}>Private 1:1 Chat</h1>
      <ErrorBanner message={error} />

      <div style={{ display: 'grid', gridTemplateColumns: isAdmin ? '260px 1fr' : '1fr', gap: 16, height: '72vh' }}>
        {isAdmin && (
          <div className="card" style={{ padding: 10, overflowY: 'auto' }}>
            <div style={{ fontSize: 12, fontWeight: 700, color: 'var(--color-text-muted)', padding: '6px 10px' }}>
              CUTTING STAFF (1:1 ONLY)
            </div>
            {threads.map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setActiveId(t.id)}
                style={{
                  width: '100%',
                  textAlign: 'left',
                  padding: '10px 12px',
                  borderRadius: 8,
                  border: 'none',
                  cursor: 'pointer',
                  marginBottom: 4,
                  display: 'flex',
                  justifyContent: 'space-between',
                  backgroundColor: t.id === activeId ? 'var(--color-primary)' : 'transparent',
                  color: t.id === activeId ? '#FFFFFF' : 'var(--color-text)',
                  fontWeight: 600,
                }}
              >
                <span>{t.user_name}</span>
                {t.unread_count > 0 && <span className="badge badge-secondary">{t.unread_count}</span>}
              </button>
            ))}
          </div>
        )}

        <div className="card" style={{ display: 'flex', flexDirection: 'column', padding: 0, overflow: 'hidden' }}>
          <div style={{ padding: '14px 18px', borderBottom: '1px solid var(--color-border)', fontWeight: 700, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span>
              {activeThread ? (isAdmin ? `Chat with ${activeThread.user_name}` : `Chat with ${activeThread.admin_name}`) : 'Select a thread'}
            </span>
            {activeId && (
              <button
                type="button"
                className="btn btn-outline"
                style={{ padding: '6px 10px', fontSize: 12 }}
                onClick={() => void loadMessages(activeId)}
                title="Refresh messages"
              >
                <RefreshCw size={14} /> Refresh
              </button>
            )}
          </div>

          <div style={{ flex: 1, padding: 16, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 10, backgroundColor: 'var(--color-bg)' }}>
            {messages.map((m) => {
              const isMe = m.sender === user?.id;
              return (
                <div
                  key={m.id}
                  style={{
                    alignSelf: isMe ? 'flex-end' : 'flex-start',
                    maxWidth: '72%',
                    backgroundColor: isMe ? 'var(--color-primary)' : 'var(--color-surface)',
                    color: isMe ? '#FFFFFF' : 'var(--color-text)',
                    border: isMe ? 'none' : '1px solid var(--color-border)',
                    borderRadius: 12,
                    padding: '10px 14px',
                  }}
                >
                  {m.message_type === 'IMAGE' && m.media_file && (
                    <img src={m.media_file} alt="attachment" style={{ maxWidth: 240, borderRadius: 8, display: 'block', marginBottom: 6 }} />
                  )}
                  {m.message_type === 'AUDIO' && m.media_file && (
                    <audio controls src={m.media_file} style={{ maxWidth: 240, height: 36 }} />
                  )}
                  {m.body_text && <div style={{ fontSize: 14 }}>{m.body_text}</div>}
                  <div style={{ fontSize: 11, opacity: 0.75, marginTop: 4, textAlign: 'right' }}>
                    {new Date(m.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                  </div>
                </div>
              );
            })}
          </div>

          <form onSubmit={handleSendText} style={{ padding: 12, borderTop: '1px solid var(--color-border)', display: 'flex', gap: 8, alignItems: 'center' }}>
            <label className="btn btn-outline" style={{ padding: '8px 10px' }} title="Send photo">
              <ImageIcon size={18} />
              <input type="file" accept="image/*" hidden onChange={(e) => void handlePhotoUpload(e.target.files?.[0] || null)} />
            </label>
            <button
              type="button"
              className={recording ? 'btn btn-danger' : 'btn btn-outline'}
              style={{ padding: '8px 10px' }}
              onClick={() => void toggleRecording()}
              title={recording ? 'Stop recording' : 'Record voice message'}
            >
              {recording ? <Square size={18} /> : <Mic size={18} />}
            </button>
            <input
              className="input"
              placeholder={recording ? 'Recording voice note...' : 'Type a private message...'}
              value={text}
              disabled={recording}
              onChange={(e) => setText(e.target.value)}
            />
            <button type="submit" className="btn btn-primary" disabled={!text.trim() || recording}>
              <Send size={16} />
            </button>
          </form>
        </div>
      </div>
    </div>
  );
};

import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  MessageCircle,
  Search,
  Send,
  Paperclip,
  Image as ImageIcon,
  Film,
  FileText,
  Trash2,
  Palette,
  ArrowLeft,
  Check,
  CheckCheck,
  Download,
  X,
  Plus,
  Loader2,
  AlertCircle,
  Edit3,
  Flag
} from 'lucide-react';
import ReportModal from './ReportModal';
import MoreMenu from './ui/MoreMenu';
import {
  fetchConversations,
  startConversation,
  fetchChatMessages,
  sendChatMessage,
  editChatMessage,
  sendTypingPing,
  updateChatWallpaper,
  deleteChatMessage,
  deleteChatConversation
} from '../api/chat';
import { listStudentDirectory } from '../api/profile';
import { processChatAttachmentFile, formatFileSize } from '../utils/mediaUpload';

const WALLPAPER_THEMES = [
  { id: 'default', label: 'Clean', bg: 'var(--background)' },
  { id: 'emerald', label: 'Emerald', bg: 'linear-gradient(160deg, rgba(16,185,129,0.14), rgba(5,150,105,0.06))' },
  { id: 'ocean', label: 'Ocean', bg: 'linear-gradient(160deg, rgba(59,130,246,0.16), rgba(14,165,233,0.06))' },
  { id: 'sunset', label: 'Sunset', bg: 'linear-gradient(160deg, rgba(249,115,22,0.15), rgba(236,72,153,0.08))' },
  { id: 'lavender', label: 'Lavender', bg: 'linear-gradient(160deg, rgba(139,92,246,0.16), rgba(168,85,247,0.06))' },
  { id: 'midnight', label: 'Midnight', bg: 'linear-gradient(160deg, rgba(15,23,42,0.92), rgba(30,41,59,0.88))', fg: '#e2e8f0' },
  { id: 'paper', label: 'Warm Paper', bg: 'linear-gradient(160deg, rgba(245,240,230,0.94), rgba(235,228,215,0.88))', fg: '#334155' }
];

function getWallpaperStyle(wallpaper) {
  if (!wallpaper) return {};
  if (wallpaper.type === 'image' && typeof wallpaper.value === 'string') {
    const val = wallpaper.value.trim();
    const isSafeScheme = /^https?:\/\//i.test(val) || /^data:image\/(jpeg|jpg|png|webp|gif);base64,/i.test(val) || val.startsWith('/uploads/');
    if (isSafeScheme && !/["'\\\n\r]/.test(val)) {
      return {
        backgroundImage: `linear-gradient(rgba(0,0,0,0.28), rgba(0,0,0,0.28)), url("${val}")`,
        backgroundSize: 'cover',
        backgroundPosition: 'center',
        '--dm-empty-fg': '#f8fafc'
      };
    }
  }
  const found = WALLPAPER_THEMES.find((t) => t.id === wallpaper.value);
  if (!found) return {};
  return found.fg ? { background: found.bg, '--dm-empty-fg': found.fg } : { background: found.bg };
}

function formatTime(val) {
  if (!val) return '';
  const d = new Date(val);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

function formatPresence(peer) {
  if (!peer) return '';
  if (peer.isOnline) return 'Online';
  if (!peer.lastActiveAt) return 'Offline';
  const mins = Math.max(1, Math.floor((Date.now() - new Date(peer.lastActiveAt).getTime()) / 60000));
  if (mins < 60) return `Last seen ${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `Last seen ${hrs}h ago`;
  return `Last seen ${new Date(peer.lastActiveAt).toLocaleDateString()}`;
}

export default function MessagesSection({
  user,
  token,
  initialPeer,
  onClearInitialPeer,
  onUnreadChange,
  onSelectPeer
}) {
  const meId = String(user?._id || '');
  const [conversations, setConversations] = useState([]);
  const [activeConvId, setActiveConvId] = useState(null);
  const [activePeer, setActivePeer] = useState(null);
  const [wallpaper, setWallpaper] = useState({ type: 'theme', value: 'default' });
  const [messages, setMessages] = useState([]);
  const [text, setText] = useState('');
  const [attachment, setAttachment] = useState(null);
  const [loadingList, setLoadingList] = useState(true);
  const [loadingMsgs, setLoadingMsgs] = useState(false);
  const [sending, setSending] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  const [showNewChat, setShowNewChat] = useState(false);
  const [peerSearch, setPeerSearch] = useState('');
  const [peerResults, setPeerResults] = useState([]);
  const [showWallpaperPicker, setShowWallpaperPicker] = useState(false);
  const [zoomMedia, setZoomMedia] = useState(null);
  const [peerTyping, setPeerTyping] = useState(false);
  const [editingMsgId, setEditingMsgId] = useState(null);
  const [showThreadSearch, setShowThreadSearch] = useState(false);
  const [threadSearch, setThreadSearch] = useState('');
  const [reportMsgId, setReportMsgId] = useState(null);
  const [error, setError] = useState('');
  const typingTimerRef = useRef(0);
  const fileInputRef = useRef(null);
  const wallpaperInputRef = useRef(null);
  const bottomRef = useRef(null);
  const onUnreadChangeRef = useRef(onUnreadChange);
  onUnreadChangeRef.current = onUnreadChange;

  const loadConversations = useCallback(async ({ silent = false } = {}) => {
    if (!token) return;
    if (!silent) setLoadingList(true);
    try {
      const data = await fetchConversations({ token });
      const list = data.conversations || [];
      setConversations(list);
      if (onUnreadChangeRef.current) {
        const totalUnread = list.reduce((sum, c) => sum + (c.unreadCount || 0), 0);
        onUnreadChangeRef.current(totalUnread);
      }
    } catch (err) {
      if (!silent) setError(err.message || 'Could not load conversations.');
    } finally {
      if (!silent) setLoadingList(false);
    }
  }, [token]);

  const activeConvIdRef = useRef(activeConvId);
  useEffect(() => {
    activeConvIdRef.current = activeConvId;
  }, [activeConvId]);

  const loadMessages = useCallback(async (convId, { silent = false } = {}) => {
    if (!token || !convId) return false;
    if (!silent) setLoadingMsgs(true);
    try {
      const data = await fetchChatMessages(convId, { token });
      if (String(convId) !== String(activeConvIdRef.current)) return false;
      const nextMsgs = data.messages || [];
      setMessages(nextMsgs);
      if (data.peer) setActivePeer(data.peer);
      const nextTyping = Boolean(data.peerTyping);
      setPeerTyping(nextTyping);
      if (data.wallpaper) setWallpaper(data.wallpaper);
      const lastMsg = nextMsgs[nextMsgs.length - 1];
      const sig = `${convId}:${nextMsgs.length}:${lastMsg?._id || ''}:${lastMsg?.updatedAt || ''}:${nextTyping ? 1 : 0}`;
      const changed = sig !== lastMsgSigRef.current;
      lastMsgSigRef.current = sig;
      return changed;
    } catch (err) {
      if (String(convId) !== String(activeConvIdRef.current)) return false;
      if (!silent) setError(err.message || 'Failed to load messages.');
      return false;
    } finally {
      if (!silent && String(convId) === String(activeConvIdRef.current)) setLoadingMsgs(false);
    }
  }, [token]);

  const lastMsgSigRef = useRef('');
  const syncInFlightRef = useRef(false);
  const idleStepsRef = useRef(0);
  const syncTimerRef = useRef(null);

  useEffect(() => {
    loadConversations();
  }, [loadConversations]);

  // Auto-open chat if user clicked "Message" from someone's profile
  useEffect(() => {
    if (!initialPeer?._id || !token) return;
    let cancelled = false;
    (async () => {
      try {
        const data = await startConversation(initialPeer._id, { token });
        if (cancelled) return;
        if (data.conversation) {
          setActiveConvId(data.conversation._id);
          setActivePeer(data.conversation.peer);
          setWallpaper(data.conversation.wallpaper || { type: 'theme', value: 'default' });
          await loadMessages(data.conversation._id);
          if (!cancelled) loadConversations({ silent: true });
        }
      } catch (err) {
        if (!cancelled) setError(err.message || 'Could not start chat with this user.');
      } finally {
        if (!cancelled && onClearInitialPeer) onClearInitialPeer();
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [initialPeer, token]);

  // Event-driven adaptive sync (replaces blind 5s setInterval to save battery & data):
  // - Skips requests when tab is hidden or browser is offline
  // - Never overlaps slow in-flight requests
  // - Backs off progressively while idle (thread: 6s -> 12s -> 24s -> 45s; inbox: 12s -> 24s -> 45s)
  // - Wakes immediately on tab visibility, window focus, reconnect, or incoming Web Push
  useEffect(() => {
    if (!token) return undefined;
    let cancelled = false;
    idleStepsRef.current = 0;

    const clearTimer = () => {
      if (syncTimerRef.current) {
        clearTimeout(syncTimerRef.current);
        syncTimerRef.current = null;
      }
    };

    const getNextDelay = () => {
      const delays = activeConvId ? [6000, 12000, 24000, 45000] : [12000, 24000, 45000];
      return delays[Math.min(idleStepsRef.current, delays.length - 1)];
    };

    const isEligible = () => {
      if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return false;
      if (typeof navigator !== 'undefined' && navigator.onLine === false) return false;
      return true;
    };

    const scheduleNext = () => {
      clearTimer();
      if (cancelled || !isEligible()) return;
      syncTimerRef.current = setTimeout(runSync, getNextDelay());
    };

    const runSync = async () => {
      clearTimer();
      if (cancelled || !isEligible() || syncInFlightRef.current) {
        scheduleNext();
        return;
      }
      syncInFlightRef.current = true;
      try {
        const currentConvId = activeConvIdRef.current;
        const results = await Promise.all([
          loadConversations({ silent: true }),
          currentConvId ? loadMessages(currentConvId, { silent: true }) : Promise.resolve(false)
        ]);
        const hadActivity = Boolean(results[1]);
        idleStepsRef.current = hadActivity ? 0 : idleStepsRef.current + 1;
      } finally {
        syncInFlightRef.current = false;
        scheduleNext();
      }
    };

    const wakeUp = () => {
      if (cancelled || !isEligible()) return;
      idleStepsRef.current = 0;
      runSync();
    };

    const onVisibilityChange = () => {
      if (document.visibilityState === 'hidden') {
        clearTimer();
      } else {
        wakeUp();
      }
    };

    const onOffline = () => clearTimer();

    const onSwMessage = (event) => {
      if (event.data?.type === 'BDPHARM_PUSH_SYNC') {
        wakeUp();
      }
    };

    scheduleNext();

    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', onVisibilityChange);
    }
    if (typeof window !== 'undefined') {
      window.addEventListener('focus', wakeUp);
      window.addEventListener('online', wakeUp);
      window.addEventListener('offline', onOffline);
    }
    if (typeof navigator !== 'undefined' && navigator.serviceWorker?.addEventListener) {
      navigator.serviceWorker.addEventListener('message', onSwMessage);
    }

    return () => {
      cancelled = true;
      clearTimer();
      if (typeof document !== 'undefined') {
        document.removeEventListener('visibilitychange', onVisibilityChange);
      }
      if (typeof window !== 'undefined') {
        window.removeEventListener('focus', wakeUp);
        window.removeEventListener('online', wakeUp);
        window.removeEventListener('offline', onOffline);
      }
      if (typeof navigator !== 'undefined' && navigator.serviceWorker?.removeEventListener) {
        navigator.serviceWorker.removeEventListener('message', onSwMessage);
      }
    };
  }, [token, activeConvId, loadConversations, loadMessages]);

  useEffect(() => {
    if (bottomRef.current && typeof bottomRef.current.scrollIntoView === 'function') {
      bottomRef.current.scrollIntoView({ behavior: 'smooth' });
    }
  }, [messages.length, activeConvId]);

  useEffect(() => {
    if (typeof document === 'undefined') return undefined;
    if (activeConvId) {
      document.body.classList.add('dm-fullscreen-open');
    } else {
      document.body.classList.remove('dm-fullscreen-open');
    }
    return () => {
      document.body.classList.remove('dm-fullscreen-open');
    };
  }, [activeConvId]);

  useEffect(() => {
    if (!showNewChat || !token) return;
    const timer = setTimeout(() => {
      listStudentDirectory(token, { search: peerSearch.trim(), limit: 15 })
        .then((data) => {
          const list = (data.students || []).filter((s) => String(s._id) !== meId);
          setPeerResults(list);
        })
        .catch(() => {});
    }, 200);
    return () => clearTimeout(timer);
  }, [showNewChat, peerSearch, token, meId]);

  const resetThreadUiState = () => {
    setError('');
    setShowWallpaperPicker(false);
    setEditingMsgId(null);
    setText('');
    setAttachment(null);
    setPeerTyping(false);
    setShowThreadSearch(false);
    setThreadSearch('');
  };

  const handleOpenConversation = (conv) => {
    resetThreadUiState();
    activeConvIdRef.current = conv._id;
    setActiveConvId(conv._id);
    setActivePeer(conv.peer);
    setWallpaper(conv.wallpaper || { type: 'theme', value: 'default' });
    loadMessages(conv._id);
  };

  const handleStartWithPeer = async (peer) => {
    setError('');
    try {
      const data = await startConversation(peer._id, { token });
      resetThreadUiState();
      setShowNewChat(false);
      setPeerSearch('');
      activeConvIdRef.current = data.conversation._id;
      setActiveConvId(data.conversation._id);
      setActivePeer(data.conversation.peer);
      setWallpaper(data.conversation.wallpaper || { type: 'theme', value: 'default' });
      await loadMessages(data.conversation._id);
      loadConversations({ silent: true });
    } catch (err) {
      setError(err.message || 'Unable to message this student.');
    }
  };

  const handlePickAttachment = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setError('');
    try {
      const processed = await processChatAttachmentFile(file);
      setAttachment(processed);
    } catch (err) {
      setError(err.message || 'Could not attach file.');
    }
  };

  const handleSend = async (e) => {
    e.preventDefault();
    if (!activeConvId || sending || (!text.trim() && !attachment)) return;
    setSending(true);
    setError('');
    try {
      if (editingMsgId) {
        const data = await editChatMessage(editingMsgId, text.trim(), { token });
        setMessages((prev) => prev.map((m) => (m._id === editingMsgId ? data.message : m)));
        setEditingMsgId(null);
        setText('');
        loadConversations({ silent: true });
      } else {
        const data = await sendChatMessage(activeConvId, { text: text.trim(), attachment }, { token });
        setMessages((prev) => [...prev, data.message]);
        setText('');
        setAttachment(null);
        sendTypingPing(activeConvId, false, { token });
        loadConversations({ silent: true });
      }
    } catch (err) {
      setError(err.message || 'Failed to send message.');
    } finally {
      setSending(false);
    }
  };

  const handleSelectWallpaperTheme = async (themeId) => {
    if (!activeConvId) return;
    try {
      const data = await updateChatWallpaper(activeConvId, { type: 'theme', value: themeId }, { token });
      setWallpaper(data.wallpaper);
      setShowWallpaperPicker(false);
    } catch (err) {
      setError(err.message || 'Could not update wallpaper.');
    }
  };

  const handleUploadWallpaper = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !activeConvId) return;
    try {
      const processed = await processChatAttachmentFile(file);
      if (processed.kind !== 'image') {
        setError('Wallpaper must be an image file.');
        return;
      }
      const data = await updateChatWallpaper(activeConvId, { type: 'image', value: processed.url }, { token });
      setWallpaper(data.wallpaper);
      setShowWallpaperPicker(false);
    } catch (err) {
      setError(err.message || 'Could not upload wallpaper image.');
    }
  };

  const handleDeleteMsg = async (msgId, scope) => {
    try {
      await deleteChatMessage(msgId, scope, { token });
      if (scope === 'everyone') {
        setMessages((prev) =>
          prev.map((m) => (m._id === msgId ? { ...m, isDeletedForEveryone: true, text: '', attachment: null } : m))
        );
      } else {
        setMessages((prev) => prev.filter((m) => m._id !== msgId));
      }
      loadConversations({ silent: true });
    } catch (err) {
      setError(err.message || 'Could not delete message.');
    }
  };

  const handleDeleteChat = async () => {
    if (!activeConvId) return;
    try {
      await deleteChatConversation(activeConvId, { token });
      setConversations((prev) => prev.filter((c) => c._id !== activeConvId));
      setActiveConvId(null);
      setActivePeer(null);
      setMessages([]);
    } catch (err) {
      setError(err.message || 'Could not delete chat.');
    }
  };

  const filteredConvs = conversations.filter((c) => {
    if (!searchTerm.trim()) return true;
    const q = searchTerm.trim().toLowerCase();
    return (c.peer?.fullName || '').toLowerCase().includes(q) || (c.lastMessageText || '').toLowerCase().includes(q);
  });

  return (
    <div className={`dm-shell ${activeConvId ? 'has-active' : ''}`} data-testid="messages-section">
      {/* LEFT: Inbox List */}
      <aside className="dm-sidebar">
        <div className="dm-sidebar-head">
          <h2>Messages</h2>
          <button
            type="button"
            className="btn-primary btn-sm"
            onClick={() => setShowNewChat((v) => !v)}
            data-testid="new-chat-btn"
          >
            <Plus size={14} /> New
          </button>
        </div>

        <div className="dm-search-wrap">
          <Search size={14} />
          <input
            type="search"
            placeholder="Search conversations..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
          />
        </div>

        {showNewChat && (
          <div className="dm-new-chat-panel">
            <div className="dm-new-chat-head">
              <strong>Start a chat</strong>
              <button type="button" className="btn-icon-close" onClick={() => setShowNewChat(false)}>
                <X size={14} />
              </button>
            </div>
            <input
              type="text"
              placeholder="Search Pharmacy students..."
              value={peerSearch}
              onChange={(e) => setPeerSearch(e.target.value)}
              className="dm-peer-input"
            />
            <div className="dm-peer-results">
              {peerResults.length === 0 ? (
                <div className="dm-empty-small">No matching students found.</div>
              ) : (
                peerResults.map((p) => (
                  <button
                    key={p._id}
                    type="button"
                    className="dm-peer-row"
                    onClick={() => handleStartWithPeer(p)}
                  >
                    <span className="dm-avatar-sm">
                      {p.avatar ? <img src={p.avatar} alt="" /> : (p.fullName || 'S').charAt(0).toUpperCase()}
                      {p.isOnline && <span className="dm-online-dot-sm" />}
                    </span>
                    <span className="dm-peer-text">
                      <strong>{p.fullName}</strong>
                      <small>{p.level}{p.department ? ` · ${p.department}` : ''}</small>
                    </span>
                  </button>
                ))
              )}
            </div>
          </div>
        )}

        <div className="dm-conv-list">
          {loadingList ? (
            <div className="support-empty"><Loader2 size={16} className="admin-spin" /> Loading...</div>
          ) : filteredConvs.length === 0 ? (
            <div className="dm-empty-state">
              <MessageCircle size={28} style={{ opacity: 0.4 }} />
              <p>No messages yet. Tap <strong>New</strong> to chat with a Pharmacy classmate!</p>
            </div>
          ) : (
            filteredConvs.map((conv) => (
              <button
                key={conv._id}
                type="button"
                className={`dm-conv-item ${activeConvId === conv._id ? 'active' : ''}`}
                onClick={() => handleOpenConversation(conv)}
              >
                <span className="dm-avatar">
                  {conv.peer?.avatar ? (
                    <img src={conv.peer.avatar} alt={conv.peer.fullName} />
                  ) : (
                    (conv.peer?.fullName || 'S').charAt(0).toUpperCase()
                  )}
                  {conv.peer?.isOnline && <span className="dm-online-dot" />}
                </span>
                <span className="dm-conv-meta">
                  <span className="dm-conv-top">
                    <strong>{conv.peer?.fullName}</strong>
                    <small>{formatTime(conv.lastMessageAt)}</small>
                  </span>
                  <span className="dm-conv-bottom">
                    <span className="dm-conv-snippet">{conv.lastMessageText || 'Say hello!'}</span>
                    {conv.unreadCount > 0 && <span className="dm-unread-pill">{conv.unreadCount}</span>}
                  </span>
                </span>
              </button>
            ))
          )}
        </div>
      </aside>

      {/* RIGHT: Active Thread */}
      <section className="dm-thread-pane">
        {!activeConvId ? (
          <div className="dm-empty-thread">
            <MessageCircle size={40} style={{ opacity: 0.35 }} />
            <h3>Your BD-Pharm Messages</h3>
            <p>Send private texts, photos, videos, and study files with read receipts and custom wallpapers.</p>
            <button type="button" className="btn-primary btn-sm" onClick={() => setShowNewChat(true)}>
              Start a Conversation
            </button>
          </div>
        ) : (
          <>
            <header className="dm-thread-head">
              <div className="dm-thread-peer">
                <button
                  type="button"
                  className="dm-back-btn"
                  onClick={() => setActiveConvId(null)}
                  aria-label="Back to inbox"
                >
                  <ArrowLeft size={18} />
                </button>
                <button
                  type="button"
                  className="dm-peer-header-btn"
                  onClick={() => onSelectPeer && activePeer && onSelectPeer(activePeer)}
                >
                  <span className="dm-avatar-sm">
                    {activePeer?.avatar ? (
                      <img src={activePeer.avatar} alt="" />
                    ) : (
                      (activePeer?.fullName || 'S').charAt(0).toUpperCase()
                    )}
                    {activePeer?.isOnline && <span className="dm-online-dot-sm" />}
                  </span>
                  <span>
                    <strong>{activePeer?.fullName || 'Student'}</strong>
                    <small style={{ color: peerTyping || activePeer?.isOnline ? 'var(--success, #16a34a)' : 'var(--text-muted)' }}>
                      {peerTyping ? 'typing...' : formatPresence(activePeer)}
                    </small>
                  </span>
                </button>
              </div>
              <div className="dm-thread-tools">
                <MoreMenu
                  label="Conversation options"
                  testId="dm-thread-more-btn"
                  items={[
                    {
                      key: 'search',
                      label: showThreadSearch ? 'Hide search' : 'Search in chat',
                      icon: Search,
                      onClick: () => {
                        setShowThreadSearch((v) => !v);
                        setThreadSearch('');
                      }
                    },
                    {
                      key: 'wallpaper',
                      label: showWallpaperPicker ? 'Hide wallpaper picker' : 'Change wallpaper',
                      icon: Palette,
                      onClick: () => setShowWallpaperPicker((v) => !v)
                    },
                    {
                      key: 'delete',
                      label: 'Delete conversation',
                      icon: Trash2,
                      danger: true,
                      onClick: handleDeleteChat
                    }
                  ]}
                />
              </div>
            </header>

            {showThreadSearch && (
              <div className="dm-wallpaper-bar" style={{ gap: '6px' }}>
                <Search size={14} color="var(--text-muted)" />
                <input
                  type="search"
                  placeholder="Search messages in this chat..."
                  value={threadSearch}
                  onChange={(e) => setThreadSearch(e.target.value)}
                  style={{ flex: 1, fontSize: '0.84rem', padding: '5px 8px', borderRadius: '6px', border: '1px solid var(--border)', background: 'var(--surface)' }}
                  autoFocus
                />
                <button
                  type="button"
                  className="btn-icon-close"
                  onClick={() => {
                    setShowThreadSearch(false);
                    setThreadSearch('');
                  }}
                  aria-label="Close search"
                >
                  <X size={14} />
                </button>
              </div>
            )}

            {showWallpaperPicker && (
              <div className="dm-wallpaper-bar">
                <span className="dm-wallpaper-label">Wallpaper:</span>
                {WALLPAPER_THEMES.map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    className={`dm-swatch ${wallpaper?.type === 'theme' && wallpaper?.value === t.id ? 'active' : ''}`}
                    style={{ background: t.bg }}
                    title={t.label}
                    onClick={() => handleSelectWallpaperTheme(t.id)}
                  />
                ))}
                <button
                  type="button"
                  className="btn-secondary btn-sm"
                  onClick={() => wallpaperInputRef.current?.click()}
                >
                  <ImageIcon size={12} /> Photo
                </button>
                <input
                  ref={wallpaperInputRef}
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  onChange={handleUploadWallpaper}
                  style={{ display: 'none' }}
                />
              </div>
            )}

            {error && (
              <div className="alert-box error" style={{ margin: '8px 12px 0' }}>
                <AlertCircle size={15} />
                <span>{error}</span>
              </div>
            )}

            <div className="dm-messages-area" style={getWallpaperStyle(wallpaper)}>
              {loadingMsgs ? (
                <div className="support-empty"><Loader2 size={18} className="admin-spin" /> Loading messages...</div>
              ) : messages.length === 0 ? (
                <div className="dm-empty-small" style={{ margin: 'auto', textAlign: 'center' }}>
                  No messages yet. Say hi to {activePeer?.fullName}!
                </div>
              ) : (
                messages
                  .filter((m) => !threadSearch.trim() || (m.text || '').toLowerCase().includes(threadSearch.trim().toLowerCase()))
                  .map((m) => {
                  const isMine = String(m.sender) === meId;
                  return (
                    <div key={m._id} className={`dm-bubble-row ${isMine ? 'mine' : 'theirs'}`}>
                      <div className={`dm-bubble ${isMine ? 'mine' : 'theirs'}`}>
                        {m.isDeletedForEveryone ? (
                          <em style={{ opacity: 0.65, fontSize: '0.84rem' }}>Message unsent</em>
                        ) : (
                          <>
                            {m.attachment?.kind === 'image' && (
                              <img
                                src={m.attachment.url}
                                alt={m.attachment.name || 'Photo'}
                                className="dm-att-img"
                                onClick={() => setZoomMedia(m.attachment)}
                              />
                            )}
                            {m.attachment?.kind === 'video' && (
                              <video src={m.attachment.url} controls playsInline preload="metadata" className="dm-att-video" />
                            )}
                            {m.attachment?.kind === 'file' && (
                              <a
                                href={m.attachment.url}
                                download={m.attachment.name || 'file'}
                                className="dm-att-file"
                              >
                                <FileText size={16} />
                                <span>
                                  <strong>{m.attachment.name || 'Document'}</strong>
                                  {m.attachment.size ? <small>{formatFileSize(m.attachment.size)}</small> : null}
                                </span>
                                <Download size={14} />
                              </a>
                            )}
                            {m.text && <p className="dm-bubble-text">{m.text}</p>}
                          </>
                        )}
                        <div className="dm-bubble-meta">
                          <span>
                            {formatTime(m.deliveredAt || m.createdAt)}
                            {m.isEdited && !m.isDeletedForEveryone ? ' · edited' : ''}
                          </span>
                          {isMine && !m.isDeletedForEveryone && (
                            m.readAt ? (
                              <CheckCheck size={13} className="dm-tick read" title={`Read at ${formatTime(m.readAt)}`} />
                            ) : m.deliveredAt ? (
                              <CheckCheck size={13} className="dm-tick delivered" title={`Delivered at ${formatTime(m.deliveredAt)}`} />
                            ) : (
                              <Check size={13} className="dm-tick" title="Sent" />
                            )
                          )}
                          {!m.isDeletedForEveryone && isMine && m.text && (
                            <button
                              type="button"
                              className="dm-msg-del-btn"
                              onClick={() => {
                                setEditingMsgId(m._id);
                                setText(m.text || '');
                              }}
                              title="Edit message"
                              aria-label="Edit message"
                            >
                              <Edit3 size={11} />
                            </button>
                          )}
                          {!m.isDeletedForEveryone && !isMine && (
                            <button
                              type="button"
                              className="dm-msg-del-btn"
                              onClick={() => setReportMsgId(m._id)}
                              title="Report message"
                              aria-label="Report message"
                            >
                              <Flag size={11} />
                            </button>
                          )}
                          {!m.isDeletedForEveryone && (
                            <button
                              type="button"
                              className="dm-msg-del-btn"
                              onClick={() => handleDeleteMsg(m._id, isMine ? 'everyone' : 'me')}
                              title={isMine ? 'Unsend message' : 'Delete for me'}
                              aria-label={isMine ? 'Unsend message' : 'Delete for me'}
                            >
                              <Trash2 size={11} />
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })
              )}
              <div ref={bottomRef} />
            </div>

            {attachment && (
              <div className="dm-pending-att">
                {attachment.kind === 'image' ? <ImageIcon size={14} /> : attachment.kind === 'video' ? <Film size={14} /> : <FileText size={14} />}
                <span className="dm-pending-name">{attachment.name}</span>
                <button type="button" onClick={() => setAttachment(null)} aria-label="Remove attachment">
                  <X size={14} />
                </button>
              </div>
            )}

            {editingMsgId && (
              <div className="dm-pending-att" style={{ justifyContent: 'space-between' }}>
                <span className="dm-pending-name"><Edit3 size={13} /> Editing message</span>
                <button
                  type="button"
                  onClick={() => {
                    setEditingMsgId(null);
                    setText('');
                  }}
                  aria-label="Cancel editing"
                >
                  <X size={14} />
                </button>
              </div>
            )}

            <form onSubmit={handleSend} className="dm-composer">
              <button
                type="button"
                className="btn-icon-close"
                onClick={() => fileInputRef.current?.click()}
                title="Attach photo, video, or file"
                aria-label="Attach photo, video, or file"
              >
                <Paperclip size={18} />
              </button>
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*,video/mp4,video/webm,video/quicktime,.pdf,.doc,.docx,.ppt,.pptx,.txt"
                onChange={handlePickAttachment}
                style={{ display: 'none' }}
              />
              <input
                type="text"
                placeholder={editingMsgId ? 'Edit your message...' : 'Write a message...'}
                value={text}
                onChange={(e) => {
                  const val = e.target.value;
                  setText(val);
                  if (activeConvId && !editingMsgId && Date.now() - typingTimerRef.current > 3000) {
                    typingTimerRef.current = Date.now();
                    sendTypingPing(activeConvId, Boolean(val.trim()), { token });
                  }
                }}
                maxLength={4000}
                className="dm-composer-input"
              />
              <button
                type="submit"
                className="btn-primary btn-sm"
                disabled={sending || (!text.trim() && !attachment)}
                aria-label={editingMsgId ? 'Save edited message' : 'Send message'}
              >
                <Send size={15} />
              </button>
            </form>
          </>
        )}
      </section>

      {zoomMedia && (
        <div
          className="modal-overlay"
          role="dialog"
          aria-modal="true"
          aria-label="Zoomed attachment"
          tabIndex={-1}
          onClick={() => setZoomMedia(null)}
          onKeyDown={(e) => {
            if (e.key === 'Escape') setZoomMedia(null);
          }}
        >
          <button
            type="button"
            className="modal-close"
            aria-label="Close zoomed attachment"
            onClick={() => setZoomMedia(null)}
            style={{ position: 'absolute', top: 16, right: 16, background: 'rgba(15,23,42,0.72)', color: '#fff', borderRadius: '50%', width: 36, height: 36 }}
          >
            ×
          </button>
          <img
            src={zoomMedia.url}
            alt={zoomMedia.name || 'Zoomed attachment'}
            onClick={(e) => e.stopPropagation()}
            style={{ maxWidth: '92vw', maxHeight: '88vh', borderRadius: '10px' }}
          />
        </div>
      )}

      <ReportModal
        isOpen={Boolean(reportMsgId)}
        onClose={() => setReportMsgId(null)}
        contentType="message"
        contentId={reportMsgId}
        token={token}
        user={user}
      />
    </div>
  );
}

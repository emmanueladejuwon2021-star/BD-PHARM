import React, { Suspense, lazy, useEffect, useRef, useState } from 'react';
import {
  BookOpen,
  ShieldCheck,
  Bell,
  Compass,
  HelpCircle,
  Layers,
  User as UserIcon,
  GraduationCap,
  LogOut,
  CheckCircle2,
  Search,
  ShieldAlert,
  Trophy,
  Sun,
  Moon,
  MessageCircle,
  Sparkles,
  MoreHorizontal
} from 'lucide-react';
import AuthModal from './components/AuthModal';
import FeedSection from './components/FeedSection';
import LegalModal from './components/LegalModal';
import WaitingListScreen from './components/WaitingListScreen';
import PublicPreviewTeaser from './components/PublicPreviewTeaser';
import AdminAccessModal from './components/AdminAccessModal';
import { SkeletonList } from './components/ui/StatePrimitives';
import { fetchUnreadCount } from './api/notifications';
import { fetchUnreadMessagesCount } from './api/chat';
import { unsubscribeFromPush } from './utils/pushClient';
import { SeasonalBackdrop, SeasonalBanner, SeasonalLogoAccent } from './components/SeasonalTouch';
import { getSeasonalTheme, getNextSeasonChangeDelay } from './utils/seasonalTheme';

const VerificationSection = lazy(() => import('./components/VerificationSection'));
const AcademicSection = lazy(() => import('./components/AcademicSection'));
const ProfileSection = lazy(() => import('./components/ProfileSection'));
const MaterialsSection = lazy(() => import('./components/MaterialsSection'));
const AnnouncementsSection = lazy(() => import('./components/AnnouncementsSection'));
const AdminConsole = lazy(() => import('./components/AdminConsole'));
const AdminInviteScreen = lazy(() => import('./components/AdminInviteScreen'));
const ResetPasswordScreen = lazy(() => import('./components/ResetPasswordScreen'));
const MessagesSection = lazy(() => import('./components/MessagesSection'));
const SearchModal = lazy(() => import('./components/SearchModal'));
const NotificationsModal = lazy(() => import('./components/NotificationsModal'));
const GamificationSection = lazy(() => import('./components/GamificationSection'));
const HelpSupportModal = lazy(() => import('./components/HelpSupportModal'));
const QuizQuestsSection = lazy(() => import('./components/QuizQuestsSection'));
const PeerProfileModal = lazy(() => import('./components/PeerProfileModal'));
const CommunityHub = lazy(() => import('./components/CommunityHub'));
import './App.css';

export default function App() {
  const [season, setSeason] = useState(() => getSeasonalTheme());

  useEffect(() => {
    if (typeof document !== 'undefined') {
      if (season && season !== 'none') {
        document.documentElement.dataset.season = season;
      } else {
        delete document.documentElement.dataset.season;
      }
    }
    const delay = getNextSeasonChangeDelay();
    if (delay === null || delay <= 0) return undefined;
    const cappedDelay = Math.min(delay, 2_147_000_000);
    const timer = window.setTimeout(() => {
      setSeason(getSeasonalTheme());
    }, cappedDelay);
    return () => window.clearTimeout(timer);
  }, [season]);

  const [health, setHealth] = useState({
    loading: true,
    status: 'checking',
    data: null,
    error: null
  });

  const VALID_VIEWS = [
    'feed',
    'messages',
    'vault',
    'levels',
    'pans',
    'hub',
    'quizzes',
    'gamification',
    'profile',
    'verification',
    'admin'
  ];

  const [user, setUser] = useState(null);
  const [token, setToken] = useState(() => localStorage.getItem('pharmalink_token') || null);
  const [systemStatus, setSystemStatus] = useState({
    maintenanceMode: false,
    postingFreeze: false,
    uploadsFreeze: false,
    signupsFreeze: false,
    maintenanceMessage: ''
  });
  const [activeView, setActiveView] = useState(() => {
    try {
      const h = (window.location.hash || '').replace(/^#/, '');
      if (VALID_VIEWS.includes(h)) return h;
    } catch (_) {}
    return 'feed';
  });
  const [vaultTab, setVaultTab] = useState('materials'); // 'materials' | 'courses'
  const [selectedPostId, setSelectedPostId] = useState(() => {
    try {
      const m = window.location.hash.match(/^#post\/([^/?#]+)$/);
      return m ? decodeURIComponent(m[1]) : null;
    } catch (_) {
      return null;
    }
  });
  const [adminInviteToken, setAdminInviteToken] = useState(() => {
    try {
      const m = window.location.hash.match(/^#admin-invite=([A-Za-z0-9_-]+)$/);
      if (m) {
        window.history.replaceState(null, '', '#home');
        return m[1];
      }
    } catch (_) {}
    return null;
  });
  const [passwordResetToken, setPasswordResetToken] = useState(() => {
    try {
      const m = window.location.hash.match(/^#reset-password=([A-Za-z0-9_-]+)$/);
      if (m) {
        window.history.replaceState(null, '', '#home');
        return decodeURIComponent(m[1]);
      }
    } catch (_) {}
    return null;
  });

  const fromHistoryRef = useRef(false);
  const historyReadyRef = useRef(false);
  const ignoringNextPopRef = useRef(false);
  const prevModalCountRef = useRef(0);
  const activeViewRef = useRef(activeView);
  const openModalStateRef = useRef({
    isSearchOpen: false,
    isNotificationsOpen: false,
    isSupportOpen: false,
    legalTab: null,
    isAdminAccessOpen: false,
    selectedPeer: null
  });

  useEffect(() => {
    activeViewRef.current = activeView;
  }, [activeView]);

  // Sync browser history whenever the user switches main pages
  useEffect(() => {
    try {
      if (!historyReadyRef.current) {
        historyReadyRef.current = true;
        const h = window.location.hash || '';
        if (!h || h === '#home') {
          window.history.replaceState({ view: activeView }, '', `#${activeView}`);
        }
        return;
      }

      if (fromHistoryRef.current) {
        fromHistoryRef.current = false;
        return;
      }

      const targetHash = `#${activeView}`;
      const currentHash = window.location.hash || '';
      const isViewingSpecificPost = activeView === 'feed' && currentHash.startsWith('#post/');
      if (currentHash !== targetHash && !isViewingSpecificPost) {
        if (window.history.state?.modal) {
          // Replacing an open modal's temporary entry prevents a ghost entry behind the new page
          window.history.replaceState({ view: activeView }, '', targetHash);
        } else {
          window.history.pushState({ view: activeView }, '', targetHash);
        }
      }
      if (typeof window !== 'undefined' && typeof window.scrollTo === 'function') {
        window.scrollTo({ top: 0, behavior: 'auto' });
      }
    } catch (_) {}
  }, [activeView]);

  useEffect(() => {
    const closeTopModalIfOpen = () => {
      const m = openModalStateRef.current;
      // Close topmost overlay first (PeerProfile often opens on top of Search/Notifications)
      if (m.selectedPeer) {
        setSelectedPeer(null);
        return true;
      }
      if (m.isAdminAccessOpen) {
        setIsAdminAccessOpen(false);
        return true;
      }
      if (m.legalTab) {
        setLegalTab(null);
        return true;
      }
      if (m.isSupportOpen) {
        setIsSupportOpen(false);
        return true;
      }
      if (m.isNotificationsOpen) {
        setIsNotificationsOpen(false);
        return true;
      }
      if (m.isSearchOpen) {
        setIsSearchOpen(false);
        return true;
      }
      return false;
    };

    const applyHashRoute = (hashValue, isHistoryPop = false) => {
      try {
        const h = hashValue || window.location.hash || '';
        const inviteMatch = h.match(/^#admin-invite=([A-Za-z0-9_-]+)$/);
        if (inviteMatch) {
          setAdminInviteToken(inviteMatch[1]);
          window.history.replaceState({ view: 'feed' }, '', '#home');
          return;
        }
        const resetMatch = h.match(/^#reset-password=([A-Za-z0-9_-]+)$/);
        if (resetMatch) {
          setPasswordResetToken(decodeURIComponent(resetMatch[1]));
          window.history.replaceState({ view: 'feed' }, '', '#home');
          return;
        }
        const postMatch = h.match(/^#post\/([^/?#]+)$/);
        if (postMatch) {
          setSelectedPostId(decodeURIComponent(postMatch[1]));
          if (activeViewRef.current !== 'feed') {
            if (isHistoryPop) fromHistoryRef.current = true;
            setActiveView('feed');
          }
          return;
        }
        const viewName = h.replace(/^#/, '');
        const resolvedView = viewName === 'home' || viewName === '' ? 'feed' : viewName;
        if (VALID_VIEWS.includes(resolvedView)) {
          setSelectedPostId(null);
          if (resolvedView !== activeViewRef.current) {
            if (isHistoryPop) fromHistoryRef.current = true;
            setActiveView(resolvedView);
          }
        }
      } catch (_) {}
    };

    applyHashRoute(window.location.hash, false);

    const onPopState = () => {
      if (ignoringNextPopRef.current) {
        ignoringNextPopRef.current = false;
        return;
      }
      if (prevModalCountRef.current > 0 && closeTopModalIfOpen()) {
        // Decrease count synchronously so the modal effect won't trigger a second history.back()
        prevModalCountRef.current = Math.max(0, prevModalCountRef.current - 1);
        return;
      }
      applyHashRoute(window.location.hash, true);
    };

    const syncHash = () => {
      if (ignoringNextPopRef.current) return;
      applyHashRoute(window.location.hash, true);
    };
    window.addEventListener('popstate', onPopState);
    window.addEventListener('hashchange', syncHash);

    const onSwMessage = (event) => {
      if (event.data?.type === 'BDPHARM_NAVIGATE' && event.data?.url) {
        const hashIdx = event.data.url.indexOf('#');
        if (hashIdx >= 0) applyHashRoute(event.data.url.slice(hashIdx), false);
      }
    };
    if (navigator?.serviceWorker?.addEventListener) {
      navigator.serviceWorker.addEventListener('message', onSwMessage);
    }

    return () => {
      window.removeEventListener('popstate', onPopState);
      window.removeEventListener('hashchange', syncHash);
      if (navigator?.serviceWorker?.removeEventListener) {
        navigator.serviceWorker.removeEventListener('message', onSwMessage);
      }
    };
  }, []);

  const openPostInFeed = (postId) => {
    if (!postId) {
      setSelectedPostId(null);
      if (activeViewRef.current !== 'feed') setActiveView('feed');
      return;
    }
    setSelectedPostId(postId);
    if (activeViewRef.current !== 'feed') {
      fromHistoryRef.current = true;
      setActiveView('feed');
    }
    try {
      const target = `#post/${encodeURIComponent(postId)}`;
      if (window.location.hash !== target) {
        if (window.history.state?.modal) {
          window.history.replaceState({ view: 'feed', postId }, '', target);
        } else {
          window.history.pushState({ view: 'feed', postId }, '', target);
        }
      }
    } catch (_) {}
  };

  const clearSelectedPost = () => {
    setSelectedPostId(null);
    try {
      if (window.location.hash.startsWith('#post/')) {
        window.history.replaceState({ view: 'feed' }, '', '#feed');
      }
    } catch (_) {}
  };

  // Modals
  const [isSearchOpen, setIsSearchOpen] = useState(false);
  const [isNotificationsOpen, setIsNotificationsOpen] = useState(false);
  const [isSupportOpen, setIsSupportOpen] = useState(false);
  const [legalTab, setLegalTab] = useState(null);
  const [isAdminAccessOpen, setIsAdminAccessOpen] = useState(false);
  const [selectedPeer, setSelectedPeer] = useState(null);
  const [chatTargetPeer, setChatTargetPeer] = useState(null);
  const [unreadNotifCount, setUnreadNotifCount] = useState(0);
  const [unreadMessagesCount, setUnreadMessagesCount] = useState(0);
  const [isMobileMoreOpen, setIsMobileMoreOpen] = useState(false);
  const [headerAvatarFailed, setHeaderAvatarFailed] = useState(false);
  const adminTapCountRef = useRef(0);
  const adminTapTimerRef = useRef(null);

  useEffect(() => {
    setHeaderAvatarFailed(false);
  }, [user?.avatar]);

  useEffect(() => {
    setIsMobileMoreOpen(false);
  }, [activeView]);

  useEffect(() => () => {
    if (adminTapTimerRef.current) {
      clearTimeout(adminTapTimerRef.current);
    }
  }, []);

  useEffect(() => {
    openModalStateRef.current = {
      isSearchOpen,
      isNotificationsOpen,
      isSupportOpen,
      legalTab,
      isAdminAccessOpen,
      selectedPeer
    };
    const nextCount = [
      isSearchOpen,
      isNotificationsOpen,
      isSupportOpen,
      legalTab,
      isAdminAccessOpen,
      selectedPeer
    ].filter(Boolean).length;
    const prevCount = prevModalCountRef.current;
    prevModalCountRef.current = nextCount;

    try {
      if (nextCount > prevCount) {
        // Push one history entry per newly opened overlay so stacked modals unwind one by one
        const delta = nextCount - prevCount;
        for (let i = 0; i < delta; i++) {
          window.history.pushState(
            { view: activeViewRef.current, modal: true, modalDepth: prevCount + i + 1 },
            '',
            window.location.hash || `#${activeViewRef.current}`
          );
        }
      } else if (nextCount < prevCount && window.history.state?.modal) {
        // User closed a modal manually (X / Escape / backdrop); pop its dummy history entry cleanly
        const delta = prevCount - nextCount;
        if (delta === 1) {
          ignoringNextPopRef.current = true;
          window.history.back();
        }
      }
    } catch (_) {}
  }, [isSearchOpen, isNotificationsOpen, isSupportOpen, legalTab, isAdminAccessOpen, selectedPeer]);

  const openPeerProfile = (peer) => {
    if (!peer) {
      setActiveView('profile');
      return;
    }
    const peerId = peer._id || peer.id;
    if (user?._id && peerId && String(user._id) === String(peerId)) {
      setActiveView('profile');
      return;
    }
    setSelectedPeer(peer);
  };
  const [theme, setTheme] = useState(() => {
    try {
      const saved = localStorage.getItem('pharmalink_theme');
      if (saved === 'light' || saved === 'dark') return saved;
      if (typeof window !== 'undefined' && window.matchMedia?.('(prefers-color-scheme: dark)')?.matches) {
        return 'dark';
      }
    } catch (_) {}
    return 'light';
  });

  useEffect(() => {
    const isDark = theme === 'dark';
    document.documentElement.classList.toggle('dark', isDark);
    document.documentElement.style.colorScheme = theme;
    const themeMeta = document.querySelector('meta[name="theme-color"]');
    if (themeMeta) {
      themeMeta.setAttribute('content', isDark ? '#000000' : '#047857');
    }
    try {
      localStorage.setItem('pharmalink_theme', theme);
    } catch (_) {}
  }, [theme]);

  const toggleTheme = () => {
    setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'));
  };

  useEffect(() => {
    fetch('/api/health')
      .then((res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return res.json ? res.json() : {};
      })
      .then((data) => {
        setHealth({
          loading: false,
          status: 'online',
          data,
          error: null
        });
      })
      .catch((err) => {
        setHealth({
          loading: false,
          status: 'offline',
          data: null,
          error: err.message
        });
      });

    const loadSystemStatus = () => {
      fetch('/api/admin/system-status')
        .then((res) => (res && res.ok && res.json ? res.json() : null))
        .then((data) => {
          if (data?.status) setSystemStatus(data.status);
        })
        .catch(() => {});
    };
    loadSystemStatus();
    window.addEventListener('bdpharm:system-status-updated', loadSystemStatus);
    return () => window.removeEventListener('bdpharm:system-status-updated', loadSystemStatus);
  }, []);

  // Fetch authenticated session if token exists
  useEffect(() => {
    if (!token) {
      setUser(null);
      return;
    }

    let active = true;
    const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
    fetch('/api/auth/me', {
      headers: { Authorization: `Bearer ${token}` },
      ...(controller ? { signal: controller.signal } : {})
    })
      .then((res) => {
        if (!res.ok) throw new Error('Session invalid');
        return res.json();
      })
      .then((data) => {
        if (!active) return;
        setUser(data.user);
        // Load initial unread notifications & messages count
        fetchUnreadCount({ token })
          .then((nd) => {
            if (active) setUnreadNotifCount(nd.unreadCount || 0);
          })
          .catch(() => {});
        if (data.user?.verificationStatus === 'verified' || data.user?.role === 'admin' || data.user?.role === 'moderator') {
          fetchUnreadMessagesCount({ token })
            .then((md) => {
              if (active) setUnreadMessagesCount(md.unreadCount || 0);
            })
            .catch(() => {});
        }
      })
      .catch((err) => {
        if (!active || err?.name === 'AbortError') return;
        localStorage.removeItem('pharmalink_token');
        localStorage.removeItem('pharmalink_user');
        setToken(null);
        setUser(null);
      });

    return () => {
      active = false;
      if (controller) controller.abort();
    };
  }, [token]);

  const handleAuthSuccess = (newToken, newUser) => {
    localStorage.setItem('pharmalink_token', newToken);
    if (newUser) {
      localStorage.setItem('pharmalink_user', JSON.stringify(newUser));
    }
    setToken(newToken);
    setUser(newUser);
  };

  const handleLogout = () => {
    const prevToken = token;
    if (prevToken) {
      Promise.resolve(unsubscribeFromPush(prevToken)).catch(() => {});
    }
    if (typeof caches !== 'undefined' && typeof caches.keys === 'function') {
      caches.keys()
        .then((keys) => Promise.all(keys.filter((k) => k.startsWith('bdpharm-')).map((k) => caches.delete(k))))
        .catch(() => {});
    }
    localStorage.removeItem('pharmalink_token');
    localStorage.removeItem('pharmalink_user');
    setToken(null);
    setUser(null);
    setSelectedPostId(null);
    setIsSearchOpen(false);
    setIsNotificationsOpen(false);
    setIsSupportOpen(false);
    setLegalTab(null);
    setIsAdminAccessOpen(false);
    setSelectedPeer(null);
    setUnreadNotifCount(0);
    setUnreadMessagesCount(0);
    setChatTargetPeer(null);
    setIsMobileMoreOpen(false);
    setVaultTab('materials');
    prevModalCountRef.current = 0;
    try {
      window.history.replaceState({ view: 'feed' }, '', '#feed');
    } catch (_) {}
    if (activeView !== 'feed') {
      fromHistoryRef.current = true;
      setActiveView('feed');
    }
  };

  const handleStatusUpdated = (newStatus) => {
    if (user) {
      setUser({ ...user, verificationStatus: newStatus });
    }
  };

  const isStaff = user && (user.role === 'admin' || user.role === 'moderator');
  const isLockedUnverified = Boolean(user && !isStaff && (user.verificationStatus !== 'verified' || user.isSuspended));

  // Prevent blank screen if a non-staff user reloads or hits Back onto #admin
  useEffect(() => {
    if (user && !isStaff && activeView === 'admin') {
      try {
        window.history.replaceState({ view: 'feed' }, '', '#feed');
      } catch (_) {}
      fromHistoryRef.current = true;
      setActiveView('feed');
    }
  }, [user, isStaff, activeView]);

  const handleSecretAdminTap = () => {
    if (adminTapTimerRef.current) {
      clearTimeout(adminTapTimerRef.current);
    }
    adminTapCountRef.current += 1;

    if (adminTapCountRef.current >= 7) {
      adminTapCountRef.current = 0;
      if (isStaff) {
            setActiveView('admin');
      } else {
        setIsAdminAccessOpen(true);
      }
      return;
    }

    adminTapTimerRef.current = setTimeout(() => {
      adminTapCountRef.current = 0;
      adminTapTimerRef.current = null;
    }, 2500);
  };

  const handleAdminAuthSuccess = (newToken, newUser) => {
    handleAuthSuccess(newToken, newUser);
    setActiveView('admin');
  };

  const hasMobileNav = Boolean(user && !isLockedUnverified && !(activeView === 'admin' && isStaff));

  return (
    <div className={`app-container ${hasMobileNav ? 'has-mobile-nav' : ''}`} data-testid="pharmalink-app">
      <SeasonalBackdrop season={season} />
      {/* Header */}
      <header className="app-header">
        <div className="brand-section">
          <div
            className="logo-badge"
            onClick={handleSecretAdminTap}
            data-testid="logo-badge"
            style={{
              userSelect: 'none',
              WebkitUserSelect: 'none',
              touchAction: 'manipulation'
            }}
          >
            PANS
            <SeasonalLogoAccent season={season} />
          </div>
          <div className="brand-title">BD-Pharm</div>
        </div>

        <div className="header-actions header-actions-clean">
          {user && !isLockedUnverified && (
            <>
              <button
                type="button"
                onClick={() => setIsSearchOpen(true)}
                data-testid="header-search-btn"
                className="header-icon-btn header-circle-btn"
                title="Search"
                aria-label="Search BD-Pharm"
              >
                <Search size={16} />
              </button>

              <button
                type="button"
                onClick={() => setIsNotificationsOpen(true)}
                data-testid="header-notifications-btn"
                className="header-icon-btn header-circle-btn"
                title="Notifications"
                aria-label="Notifications"
                style={{ position: 'relative' }}
              >
                <Bell size={16} />
                {unreadNotifCount > 0 && (
                  <span className="header-notif-badge" data-testid="unread-badge">
                    {unreadNotifCount > 99 ? '99+' : unreadNotifCount}
                  </span>
                )}
              </button>
            </>
          )}

          <button
            type="button"
            onClick={toggleTheme}
            data-testid="theme-toggle-btn"
            className="header-icon-btn header-circle-btn"
            title={theme === 'dark' ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
            aria-label={theme === 'dark' ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
          >
            {theme === 'dark' ? <Sun size={16} /> : <Moon size={16} />}
          </button>

          {user && (
            <>
              <button
                type="button"
                className="header-avatar-btn"
                data-testid="user-session-badge"
                style={{ cursor: isLockedUnverified ? 'default' : 'pointer' }}
                onClick={() => {
                  if (!isLockedUnverified) setActiveView('profile');
                }}
                title={isLockedUnverified ? 'Awaiting Verification' : `${user.fullName || 'Profile'}${user.level ? ` · ${user.level}` : ''}`}
                aria-label={isLockedUnverified ? 'Awaiting Verification' : 'Open Profile'}
              >
                <span className="user-avatar" aria-hidden="true" style={{ overflow: 'hidden' }}>
                  {user.avatar && !headerAvatarFailed ? (
                    <img
                      src={user.avatar}
                      alt=""
                      onError={() => setHeaderAvatarFailed(true)}
                      style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }}
                    />
                  ) : (
                    (user.fullName || 'U')
                      .trim()
                      .split(/\s+/)
                      .slice(0, 2)
                      .map((p) => p.charAt(0).toUpperCase())
                      .join('')
                  )}
                </span>
                {user.verificationStatus === 'verified' && (
                  <span className="header-verified-dot" aria-hidden="true">
                    <CheckCircle2 size={11} />
                  </span>
                )}
              </button>

              <button
                type="button"
                onClick={handleLogout}
                className="header-icon-btn header-circle-btn header-signout-icon"
                title="Sign Out"
                aria-label="Sign Out"
              >
                <LogOut size={16} />
              </button>
            </>
          )}
        </div>
      </header>

      {/* Main Body */}
      <div className="app-body">
        {/* Sidebar (hidden while logged out, locked, or inside dedicated Admin Console sidebar shell) */}
        {user && !isLockedUnverified && !(activeView === 'admin' && isStaff) && (
        <aside className="sidebar" aria-label="Primary navigation">
          <div className="nav-group-label">Main</div>
          <a
            href="#feed"
            className={`nav-link ${activeView === 'feed' ? 'active' : ''}`}
            onClick={(e) => {
              e.preventDefault();
              clearSelectedPost();
              setActiveView('feed');
            }}
            data-testid="nav-feed"
          >
            <Compass />
            <span>Home</span>
          </a>
          <a
            href="#messages"
            className={`nav-link ${activeView === 'messages' ? 'active' : ''}`}
            onClick={(e) => {
              e.preventDefault();
              setActiveView('messages');
            }}
            data-testid="nav-messages"
          >
            <MessageCircle />
            <span>Messages</span>
            {unreadMessagesCount > 0 && (
              <span className="nav-badge" data-testid="nav-messages-badge">
                {unreadMessagesCount}
              </span>
            )}
          </a>
          <a
            href="#vault"
            className={`nav-link ${activeView === 'vault' ? 'active' : ''}`}
            onClick={(e) => {
              e.preventDefault();
              setActiveView('vault');
            }}
            data-testid="nav-vault"
          >
            <BookOpen />
            <span>Vault</span>
          </a>
          <a
            href="#levels"
            className={`nav-link ${activeView === 'levels' ? 'active' : ''}`}
            onClick={(e) => {
              e.preventDefault();
              setActiveView('levels');
            }}
            data-testid="nav-levels"
          >
            <GraduationCap />
            <span>Courses</span>
          </a>
          <a
            href="#pans"
            className={`nav-link ${activeView === 'pans' ? 'active' : ''}`}
            onClick={(e) => {
              e.preventDefault();
              setActiveView('pans');
            }}
            data-testid="nav-pans"
          >
            <Bell />
            <span>PANS</span>
          </a>

          <div className="nav-divider" />
          <div className="nav-group-label">Study & Rank</div>
          <a
            href="#hub"
            className={`nav-link ${activeView === 'hub' ? 'active' : ''}`}
            onClick={(e) => {
              e.preventDefault();
              setActiveView('hub');
            }}
            data-testid="nav-hub"
          >
            <Sparkles />
            <span>Community Hub</span>
          </a>
          <a
            href="#quizzes"
            className={`nav-link ${activeView === 'quizzes' ? 'active' : ''}`}
            onClick={(e) => {
              e.preventDefault();
              setActiveView('quizzes');
            }}
            data-testid="nav-quizzes"
          >
            <Layers />
            <span>Quizzes</span>
          </a>
          <a
            href="#gamification"
            className={`nav-link ${activeView === 'gamification' ? 'active' : ''}`}
            onClick={(e) => {
              e.preventDefault();
              setActiveView('gamification');
            }}
            data-testid="nav-gamification"
          >
            <Trophy />
            <span>Leaderboards</span>
          </a>

          <div className="nav-divider" />
          <div className="nav-group-label">Account</div>
          <a
            href="#profile"
            className={`nav-link ${activeView === 'profile' ? 'active' : ''}`}
            onClick={(e) => {
              e.preventDefault();
              setActiveView('profile');
            }}
            data-testid="nav-profile"
          >
            <UserIcon />
            <span>Profile</span>
          </a>
          {user?.verificationStatus !== 'verified' && (
          <a
            href="#verification"
            className={`nav-link ${activeView === 'verification' ? 'active' : ''}`}
            onClick={(e) => {
              e.preventDefault();
              setActiveView('verification');
            }}
            data-testid="nav-verification"
          >
            <ShieldCheck />
            <span>Verify</span>
          </a>
          )}
          {isStaff && (
            <a
              href="#admin"
              className={`nav-link ${activeView === 'admin' ? 'active' : ''}`}
              onClick={(e) => {
                e.preventDefault();
                setActiveView('admin');
              }}
              data-testid="nav-admin"
              style={{ color: 'var(--accent, #eab308)' }}
            >
              <ShieldAlert />
              <span>Admin</span>
            </a>
          )}
          <a
            href="#support"
            className="nav-link"
            data-testid="nav-support"
            onClick={(e) => {
              e.preventDefault();
              setIsSupportOpen(true);
            }}
          >
            <HelpCircle />
            <span>Help</span>
          </a>
        </aside>
        )}

        {/* Content */}
        <main className="main-content">
          {activeView !== 'admin' && <SeasonalBanner season={season} />}
          {systemStatus?.maintenanceMode && (
            <div className="system-status-banner" role="alert" data-testid="maintenance-banner">
              <ShieldAlert size={16} style={{ flexShrink: 0, marginTop: '2px' }} />
              <div>
                <strong>Maintenance Notice:</strong>{' '}
                {systemStatus.maintenanceMessage || 'BD-Pharm is undergoing brief maintenance. Please check back shortly.'}
              </div>
            </div>
          )}
          {!systemStatus?.maintenanceMode && (systemStatus?.postingFreeze || systemStatus?.uploadsFreeze || systemStatus?.signupsFreeze) && activeView !== 'admin' && (
            <div className="system-status-banner" role="status" data-testid="freeze-banner">
              <ShieldAlert size={16} style={{ flexShrink: 0, marginTop: '2px' }} />
              <div>
                <strong>Temporary Pause:</strong>{' '}
                {[
                  systemStatus.postingFreeze ? 'new posts & comments' : null,
                  systemStatus.uploadsFreeze ? 'Vault uploads' : null,
                  systemStatus.signupsFreeze ? 'new registrations' : null
                ].filter(Boolean).join(', ')} are temporarily paused by administration.
              </div>
            </div>
          )}
          <Suspense
            fallback={<SkeletonList count={2} lines={3} withAvatar />}
          >
          {adminInviteToken ? (
            <AdminInviteScreen
              inviteToken={adminInviteToken}
              currentUser={user}
              onAuthSuccess={(newToken, newUser) => {
                setAdminInviteToken(null);
                handleAuthSuccess(newToken, newUser);
                setActiveView('admin');
              }}
              onClose={() => setAdminInviteToken(null)}
            />
          ) : passwordResetToken ? (
            <ResetPasswordScreen
              resetToken={passwordResetToken}
              onDone={(shouldLogout = true) => {
                setPasswordResetToken(null);
                if (shouldLogout) {
                  handleLogout();
                }
              }}
            />
          ) : !user ? (
            <>
              <div className="notice-box">
                <strong>Welcome to BD-Pharm:</strong> A dedicated, private academic and social network
                restricted strictly to verified 200L–600L Pharmacy students at the University of Lagos.
              </div>
              <AuthModal onAuthSuccess={handleAuthSuccess} />
              <PublicPreviewTeaser context="landing" />
            </>
          ) : isLockedUnverified ? (
            <WaitingListScreen
              user={user}
              token={token}
              onUserUpdated={(updated) => {
                setUser(updated);
                try {
                  localStorage.setItem('pharmalink_user', JSON.stringify(updated));
                } catch (_) {}
              }}
              onLogout={handleLogout}
              onOpenSupport={() => setIsSupportOpen(true)}
            />
          ) : (
            <div>
              {/* Verification Section */}
              {activeView === 'verification' && (
                <VerificationSection
                  user={user}
                  token={token}
                  onStatusUpdated={handleStatusUpdated}
                />
              )}

              {/* Academic Structure Section (EPIC-004) */}
              {activeView === 'levels' && <AcademicSection user={user} token={token} />}

              {/* User Profile, Student Directory & Verification */}
              {activeView === 'profile' && (
                <div className="profile-shell">
                  <ProfileSection
                    user={user}
                    token={token}
                    onProfileUpdated={(updatedUser) => {
                      setUser(updatedUser);
                      try {
                        localStorage.setItem('pharmalink_user', JSON.stringify(updatedUser));
                      } catch (_) {}
                    }}
                    onTokenUpdated={(newToken) => setToken(newToken)}
                    onSelectPeer={openPeerProfile}
                  />
                  <VerificationSection
                    user={user}
                    token={token}
                    onStatusUpdated={handleStatusUpdated}
                  />
                </div>
              )}

              {/* Direct Messages / Chat Section */}
              {activeView === 'messages' && (
                <MessagesSection
                  user={user}
                  token={token}
                  initialPeer={chatTargetPeer}
                  onClearInitialPeer={() => setChatTargetPeer(null)}
                  onUnreadChange={(cnt) => setUnreadMessagesCount(cnt)}
                  onSelectPeer={openPeerProfile}
                />
              )}

              {/* Vault: Materials & Courses (decluttered with tabs) */}
              {activeView === 'vault' && (
                <div>
                  <div
                    className="segmented-tabs"
                    style={{ marginBottom: '10px' }}
                    role="tablist"
                    aria-label="Vault sections"
                  >
                    <button
                      type="button"
                      role="tab"
                      aria-selected={vaultTab === 'materials'}
                      onClick={() => setVaultTab('materials')}
                      className={`segmented-tab-btn ${vaultTab === 'materials' ? 'active' : ''}`}
                    >
                      Materials
                    </button>
                    <button
                      type="button"
                      role="tab"
                      aria-selected={vaultTab === 'courses'}
                      onClick={() => setVaultTab('courses')}
                      className={`segmented-tab-btn ${vaultTab === 'courses' ? 'active' : ''}`}
                    >
                      Courses
                    </button>
                  </div>
                  {vaultTab === 'materials' ? (
                    <MaterialsSection user={user} token={token} onSelectUploader={openPeerProfile} />
                  ) : (
                    <AcademicSection user={user} token={token} />
                  )}
                </div>
              )}

              {/* Official PANS Announcements Section (EPIC-015) */}
              {activeView === 'pans' && <AnnouncementsSection user={user} token={token} />}

              {/* Points, Badges & Leaderboards (EPIC-018 & EPIC-021) */}
              {activeView === 'gamification' && (
                <GamificationSection token={token} user={user} onSelectStudent={openPeerProfile} />
              )}

              {/* Daily Dose Quizzes & Side Quests (EPIC-019 & EPIC-020) */}
              {activeView === 'quizzes' && <QuizQuestsSection user={user} token={token} />}

              {/* Community Hub (Polls, Ask a Senior, Class Battle, Reviews, Campus Moments) */}
              {activeView === 'hub' && <CommunityHub user={user} token={token} />}

              {/* Admin Console & Verification Queue (dedicated sidebar shell) */}
              {activeView === 'admin' && isStaff && (
                <AdminConsole
                  token={token}
                  currentUser={user}
                  onExitAdmin={() => setActiveView('feed')}
                />
              )}

              {/* Clean Home Feed View */}
              {activeView === 'feed' && (
                <div>
                  <FeedSection
                    user={user}
                    token={token}
                    selectedPostId={selectedPostId}
                    onClearSelectedPost={clearSelectedPost}
                    onSelectAuthor={openPeerProfile}
                    onGoToVerification={() => setActiveView('verification')}
                  />

                  <div className="card" data-testid="authenticated-dashboard" style={{ marginTop: '10px', marginBottom: 0 }}>
                    <h2 className="card-title">Welcome back, {user.fullName}!</h2>
                    <p className="card-subtitle">
                      Academic Level: <strong>{user.level}</strong> &bull; Verification Status:{' '}
                      <span
                        style={{
                          textTransform: 'uppercase',
                          fontWeight: 600,
                          color: user.verificationStatus === 'verified' ? 'var(--success)' : 'var(--accent)'
                        }}
                      >
                        {user.verificationStatus}
                      </span>
                    </p>

                    <div className="feature-grid">
                      <button
                        type="button"
                        className="feature-box feature-box-btn hub-feature-span"
                        onClick={() => setActiveView('hub')}
                        data-testid="home-shortcut-hub"
                      >
                        <h4>Community Hub</h4>
                        <p>
                          Vote in polls, ask seniors anonymously, check the class battle scoreboard, share reviews &amp; campus moments.
                        </p>
                      </button>

                      <button
                        type="button"
                        className="feature-box feature-box-btn"
                        onClick={() => setActiveView('pans')}
                        data-testid="home-shortcut-pans"
                      >
                        <h4>PANS Announcements</h4>
                        <p>
                          Stay informed with official faculty news, election circulars, and level representative updates.
                        </p>
                      </button>

                      <button
                        type="button"
                        className="feature-box feature-box-btn"
                        onClick={() => setIsSearchOpen(true)}
                        data-testid="home-shortcut-search"
                      >
                        <h4>Global Search & Discovery</h4>
                        <p>
                          Instantly find lecture notes, past questions, and fellow pharmacy students across 200L to 600L.
                        </p>
                      </button>

                      <button
                        type="button"
                        className="feature-box feature-box-btn"
                        onClick={() => {
                          setVaultTab('materials');
                          setActiveView('vault');
                        }}
                        data-testid="home-shortcut-vault"
                      >
                        <h4>Materials Vault</h4>
                        <p>
                          Access verified pharmacy lecture notes, past questions, lab resources, and summary sheets.
                        </p>
                      </button>

                      <button
                        type="button"
                        className="feature-box feature-box-btn"
                        onClick={() => setActiveView('verification')}
                        data-testid="home-shortcut-verification"
                      >
                        <h4>Student Verification</h4>
                        <p>
                          {user.verificationStatus === 'verified' ? (
                            <>
                              Your account is <strong>verified</strong>. You have full access to the Vault, chats, and community discussions.
                            </>
                          ) : (
                            <>
                              Current status:{' '}
                              <strong style={{ textTransform: 'capitalize' }}>
                                {user.verificationStatus}
                              </strong>
                              . Submit your UNILAG ID card or signed course form to unlock full access.
                            </>
                          )}
                        </p>
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}
          </Suspense>
        </main>
      </div>

      <Suspense fallback={null}>
      {/* Global Search Modal (EPIC-013) */}
      <SearchModal
        isOpen={isSearchOpen}
        onClose={() => setIsSearchOpen(false)}
        token={token}
        user={user}
        onSelectPost={(post) => openPostInFeed(post?._id)}
        onSelectMaterial={() => {
          setVaultTab('materials');
          setActiveView('vault');
        }}
        onSelectCourse={() => {
          setActiveView('vault');
          setVaultTab('courses');
        }}
        onSelectStudent={(stu) => openPeerProfile(stu)}
      />

      {/* Peer Student Profile Modal */}
      <PeerProfileModal
        isOpen={Boolean(selectedPeer)}
        onClose={() => setSelectedPeer(null)}
        peer={selectedPeer}
        currentUser={user}
        token={token}
        onOpenChat={(peer) => {
          setChatTargetPeer(peer);
          setActiveView('messages');
        }}
        onOpenPost={(postId) => openPostInFeed(postId)}
      />

      {/* Notifications Modal (EPIC-014) */}
      <NotificationsModal
        isOpen={isNotificationsOpen}
        onClose={() => setIsNotificationsOpen(false)}
        token={token}
        onNotificationCountChange={(cnt) => setUnreadNotifCount(cnt)}
        onSelectPost={(postId) => openPostInFeed(postId)}
        onSelectMaterial={() => {
          setVaultTab('materials');
          setActiveView('vault');
        }}
        onSelectAnnouncement={() => setActiveView('pans')}
        onSelectPeer={(peer) => openPeerProfile(peer)}
      />

      {/* Help & Support Modal (EPIC-023) */}
      <HelpSupportModal
        isOpen={isSupportOpen}
        onClose={() => setIsSupportOpen(false)}
        token={token}
        currentUser={user}
      />
      </Suspense>

      {/* Secret multi-tap Admin Sign-In Modal */}
      <AdminAccessModal
        isOpen={isAdminAccessOpen}
        onClose={() => setIsAdminAccessOpen(false)}
        onAdminAuthSuccess={handleAdminAuthSuccess}
      />

      {/* Mobile Bottom Navigation Bar (hidden inside Admin Console) */}
      {user && !isLockedUnverified && !(activeView === 'admin' && isStaff) && (
        <nav className="mobile-nav" data-testid="mobile-nav" aria-label="Mobile navigation">
          <button
            type="button"
            onClick={() => {
              clearSelectedPost();
              setActiveView('feed');
            }}
            className={`mobile-nav-link ${activeView === 'feed' ? 'active' : ''}`}
            data-testid="mobile-nav-feed"
          >
            <Compass />
            <span>Feed</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveView('messages')}
            className={`mobile-nav-link ${activeView === 'messages' ? 'active' : ''}`}
            data-testid="mobile-nav-messages"
            style={{ position: 'relative' }}
          >
            <MessageCircle />
            <span>Chat</span>
            {unreadMessagesCount > 0 && (
              <span className="mobile-nav-badge">{unreadMessagesCount}</span>
            )}
          </button>
          <button
            type="button"
            onClick={() => setActiveView('vault')}
            className={`mobile-nav-link ${activeView === 'vault' ? 'active' : ''}`}
            data-testid="mobile-nav-vault"
          >
            <BookOpen />
            <span>Vault</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveView('pans')}
            className={`mobile-nav-link ${activeView === 'pans' ? 'active' : ''}`}
            data-testid="mobile-nav-pans"
          >
            <Bell />
            <span>PANS</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveView('profile')}
            className={`mobile-nav-link ${activeView === 'profile' ? 'active' : ''}`}
            data-testid="mobile-nav-profile"
          >
            <UserIcon />
            <span>Profile</span>
          </button>
          <button
            type="button"
            onClick={() => setIsMobileMoreOpen((prev) => !prev)}
            className={`mobile-nav-link ${isMobileMoreOpen || ['hub', 'quizzes', 'gamification', 'levels'].includes(activeView) ? 'active' : ''}`}
            data-testid="mobile-nav-more"
            aria-expanded={isMobileMoreOpen}
            aria-haspopup="menu"
          >
            <MoreHorizontal />
            <span>More</span>
          </button>
          {isStaff && (
            <button
              type="button"
              onClick={() => setActiveView('admin')}
              className={`mobile-nav-link ${activeView === 'admin' ? 'active' : ''}`}
              data-testid="mobile-nav-admin"
              style={{ color: activeView === 'admin' ? 'var(--primary)' : 'var(--accent, #eab308)' }}
            >
              <ShieldAlert />
              <span>Admin</span>
            </button>
          )}
        </nav>
      )}

      {isMobileMoreOpen && hasMobileNav && (
        <>
          <div
            className="mobile-more-backdrop"
            onClick={() => setIsMobileMoreOpen(false)}
            aria-hidden="true"
          />
          <div className="mobile-more-sheet" role="menu" aria-label="More navigation links" data-testid="mobile-more-menu">
            <button
              type="button"
              role="menuitem"
              className={`mobile-more-item ${activeView === 'hub' ? 'active' : ''}`}
              onClick={() => {
                setActiveView('hub');
                setIsMobileMoreOpen(false);
              }}
            >
              <Sparkles size={16} />
              <span>Community Hub</span>
            </button>
            <button
              type="button"
              role="menuitem"
              className={`mobile-more-item ${activeView === 'quizzes' ? 'active' : ''}`}
              onClick={() => {
                setActiveView('quizzes');
                setIsMobileMoreOpen(false);
              }}
            >
              <Layers size={16} />
              <span>Quizzes</span>
            </button>
            <button
              type="button"
              role="menuitem"
              className={`mobile-more-item ${activeView === 'gamification' ? 'active' : ''}`}
              onClick={() => {
                setActiveView('gamification');
                setIsMobileMoreOpen(false);
              }}
            >
              <Trophy size={16} />
              <span>Leaderboards</span>
            </button>
            <button
              type="button"
              role="menuitem"
              className={`mobile-more-item ${activeView === 'levels' ? 'active' : ''}`}
              onClick={() => {
                setActiveView('levels');
                setIsMobileMoreOpen(false);
              }}
            >
              <GraduationCap size={16} />
              <span>Courses</span>
            </button>
            <button
              type="button"
              role="menuitem"
              className="mobile-more-item"
              onClick={() => {
                setIsMobileMoreOpen(false);
                setIsSupportOpen(true);
              }}
            >
              <HelpCircle size={16} />
              <span>Help &amp; Support</span>
            </button>
          </div>
        </>
      )}

      {/* Footer */}
      <footer className="app-footer">
        <div className="app-footer-inner">
          <div className="app-footer-top">
            <div className="app-footer-brand-col">
              <div className="app-footer-logo">
                <span className="app-footer-mark" aria-hidden="true">PANS</span>
                <span className="app-footer-name">BD-Pharm</span>
              </div>
              <p className="app-footer-tagline">
                Private study hub and community for verified UNILAG Pharm. D. students (200L–600L).
              </p>
              <div className="app-footer-status-wrap">
                {systemStatus?.maintenanceMode ? (
                  <span className="status-pill footer-status" style={{ background: 'var(--warn-bg)', color: 'var(--warn-text)' }} data-testid="status-maintenance">
                    <span className="indicator-dot"></span>
                    Maintenance mode
                  </span>
                ) : systemStatus?.postingFreeze || systemStatus?.uploadsFreeze || systemStatus?.signupsFreeze ? (
                  <span className="status-pill footer-status" style={{ background: 'var(--warn-bg)', color: 'var(--warn-text)' }} data-testid="status-limited">
                    <span className="indicator-dot"></span>
                    Some features paused
                  </span>
                ) : health.status === 'online' ? (
                  <span className="status-pill online footer-status" data-testid="api-status-online">
                    <span className="indicator-dot"></span>
                    All systems online
                  </span>
                ) : (
                  <span className="status-pill offline footer-status" data-testid="api-status-offline">
                    <span className="indicator-dot"></span>
                    {health.loading ? 'Checking status...' : 'Connection interrupted'}
                  </span>
                )}
              </div>
            </div>

            <nav className="app-footer-nav" aria-label="Footer navigation">
              <div className="app-footer-group">
                <h2 className="app-footer-heading">Community</h2>
                <button
                  type="button"
                  className="app-footer-link"
                  onClick={() => setLegalTab('about')}
                  data-testid="open-about-faculty-btn"
                >
                  About Faculty
                </button>
                <button
                  type="button"
                  className="app-footer-link"
                  onClick={() => setLegalTab('team')}
                  data-testid="open-tech-team-btn"
                >
                  Tech Team
                </button>
                <button
                  type="button"
                  className="app-footer-link"
                  onClick={() => setIsSupportOpen(true)}
                  data-testid="open-support-btn"
                >
                  Help &amp; Support
                </button>
              </div>

              <div className="app-footer-group">
                <h2 className="app-footer-heading">Legal</h2>
                <button
                  type="button"
                  className="app-footer-link"
                  onClick={() => setLegalTab('guidelines')}
                  data-testid="open-guidelines-btn"
                >
                  Guidelines
                </button>
                <button
                  type="button"
                  className="app-footer-link"
                  onClick={() => setLegalTab('privacy')}
                  data-testid="open-privacy-btn"
                >
                  Privacy
                </button>
                <button
                  type="button"
                  className="app-footer-link"
                  onClick={() => setLegalTab('terms')}
                  data-testid="open-terms-btn"
                >
                  Terms
                </button>
              </div>
            </nav>
          </div>

          <div className="app-footer-bottom">
            <p className="app-footer-legal">
              &copy; {new Date().getFullYear()} BD-Pharm. Independent student project &mdash; not officially endorsed by UNILAG.
            </p>
            <button
              type="button"
              className="app-footer-top-btn"
              onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
            >
              Back to top &uarr;
            </button>
          </div>
        </div>
      </footer>
      <LegalModal
        isOpen={Boolean(legalTab)}
        initialTab={legalTab || 'guidelines'}
        onClose={() => setLegalTab(null)}
      />
    </div>
  );
}

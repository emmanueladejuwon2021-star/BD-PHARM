import React, { useEffect, useState } from 'react';
import { Award, Eye, EyeOff, Plus, Trash2, X, Shield } from 'lucide-react';
import {
  fetchAdminSettings,
  saveAdminSettings,
  fetchAdminPointsOverview,
  adjustUserPointsAdmin,
  awardBadgeAdmin,
  toggleLeaderboardVisibilityAdmin,
  fetchReportContextAdmin
} from '../../api/adminSystems';
import { fetchFaqs, createFaq, deleteFaq, fetchFeedback, updateFeedback } from '../../api/support';
import { SkeletonList, EmptyState } from '../ui/StatePrimitives';

const ROLE_LABELS = {
  moderator: 'Moderator',
  pans_exec: 'PANS Executive',
  level_rep: 'Level Representative'
};

const PERM_LABELS = {
  verifications: 'Student Verifications',
  reports: 'Reports & Disputes',
  content: 'Content Moderation',
  vault: 'Vault Moderation',
  vaultVerify: 'Verify Official Vault Files',
  support: 'Help & Support',
  audit: 'Audit Log Access',
  usersEdit: 'Edit Student Profiles',
  announcements: 'Publish Announcements'
};

const DEFAULT_ROLE_KEYS = {
  moderator: ['verifications', 'reports', 'content', 'vault', 'support', 'audit', 'usersEdit', 'announcements'],
  pans_exec: ['announcements', 'vaultVerify'],
  level_rep: ['announcements', 'vaultVerify']
};

const FEEDBACK_STATUSES = ['new', 'reviewed', 'planned', 'resolved', 'dismissed', 'archived'];

function parseKeywords(rawText) {
  return Array.from(
    new Set(
      String(rawText || '')
        .split(',')
        .map((w) => w.trim().toLowerCase().slice(0, 60))
        .filter(Boolean)
    )
  ).slice(0, 200);
}

function buildSettingsSnapshot(s, wordsText) {
  if (!s) return '';
  return JSON.stringify({
    maintenanceMode: Boolean(s.maintenanceMode),
    postingFreeze: Boolean(s.postingFreeze),
    uploadsFreeze: Boolean(s.uploadsFreeze),
    signupsFreeze: Boolean(s.signupsFreeze),
    maintenanceMessage: String(s.maintenanceMessage || '').trim(),
    automodEnabled: Boolean(s.automodEnabled),
    blockSpamLinks: Boolean(s.blockSpamLinks),
    bannedWords: parseKeywords(wordsText),
    rolePermissions: s.rolePermissions || {}
  });
}

export function AdminSettingsPanel({ token, onFeedback }) {
  const [settings, setSettings] = useState(null);
  const [savedSnapshot, setSavedSnapshot] = useState('');
  const [savedSettings, setSavedSettings] = useState(null);
  const [savedWordsText, setSavedWordsText] = useState('');
  const [bannedWordsText, setBannedWordsText] = useState('');
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [localFeedback, setLocalFeedback] = useState(null);
  const [saving, setSaving] = useState(false);
  const reqIdRef = React.useRef(0);

  const loadSettings = React.useCallback(async () => {
    if (!token) return;
    const reqId = ++reqIdRef.current;
    setLoading(true);
    setLoadError('');
    try {
      const res = await fetchAdminSettings(token);
      if (reqId !== reqIdRef.current) return;
      const next = res.settings || {};
      const wordsText = (next.bannedWords || []).join(', ');
      setSettings(next);
      setSavedSettings(next);
      setBannedWordsText(wordsText);
      setSavedWordsText(wordsText);
      setSavedSnapshot(buildSettingsSnapshot(next, wordsText));
    } catch (err) {
      if (reqId !== reqIdRef.current) return;
      const msg = err.message || 'Could not load system settings.';
      setLoadError(msg);
      onFeedback?.('error', msg);
    } finally {
      if (reqId === reqIdRef.current) setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    loadSettings();
  }, [loadSettings]);

  const currentSnapshot = buildSettingsSnapshot(settings, bannedWordsText);
  const isDirty = Boolean(settings && savedSnapshot && currentSnapshot !== savedSnapshot);

  const handleDiscard = () => {
    if (!savedSettings) return;
    setSettings(savedSettings);
    setBannedWordsText(savedWordsText);
    setLocalFeedback(null);
  };

  const handleSave = async () => {
    if (!settings || saving) return;
    setSaving(true);
    setLocalFeedback(null);
    try {
      const cleanedWords = parseKeywords(bannedWordsText);
      const payload = {
        maintenanceMode: Boolean(settings.maintenanceMode),
        postingFreeze: Boolean(settings.postingFreeze),
        uploadsFreeze: Boolean(settings.uploadsFreeze),
        signupsFreeze: Boolean(settings.signupsFreeze),
        maintenanceMessage: String(settings.maintenanceMessage || '').trim().slice(0, 300),
        automodEnabled: Boolean(settings.automodEnabled),
        blockSpamLinks: Boolean(settings.blockSpamLinks),
        bannedWords: cleanedWords,
        rolePermissions: settings.rolePermissions || {}
      };
      const res = await saveAdminSettings(token, payload);
      const next = res.settings || payload;
      const nextWordsText = (next.bannedWords || cleanedWords).join(', ');
      setSettings(next);
      setSavedSettings(next);
      setBannedWordsText(nextWordsText);
      setSavedWordsText(nextWordsText);
      setSavedSnapshot(buildSettingsSnapshot(next, nextWordsText));
      setLocalFeedback({ type: 'success', message: 'System settings saved and applied.' });
      onFeedback?.('success', 'System settings & auto-mod rules saved.');
      try {
        window.dispatchEvent(new CustomEvent('bdpharm:system-status-updated'));
      } catch (_) {}
    } catch (err) {
      const msg = err.message || 'Failed to save system settings.';
      setLocalFeedback({ type: 'error', message: msg });
      onFeedback?.('error', msg);
    } finally {
      setSaving(false);
    }
  };

  if (loading) return <SkeletonList count={3} lines={2} />;

  if (loadError || !settings) {
    return (
      <section className="card" style={{ margin: 0 }} data-testid="admin-settings-error">
        <h3 className="card-title" style={{ marginBottom: '6px' }}>Unable to load settings</h3>
        <p style={{ fontSize: '13px', color: 'var(--error-text)', margin: '0 0 12px' }}>
          {loadError || 'Settings data is currently unavailable.'}
        </p>
        <button type="button" className="btn-primary btn-sm" onClick={loadSettings}>
          Retry Loading Settings
        </button>
      </section>
    );
  }

  const toggleFlag = (key) => {
    setLocalFeedback(null);
    setSettings((prev) => ({ ...prev, [key]: !prev?.[key] }));
  };

  const toggleRolePerm = (role, perm) => {
    setLocalFeedback(null);
    setSettings((prev) => ({
      ...prev,
      rolePermissions: {
        ...(prev.rolePermissions || {}),
        [role]: {
          ...(prev.rolePermissions?.[role] || {}),
          [perm]: !prev.rolePermissions?.[role]?.[perm]
        }
      }
    }));
  };

  const activeFreezeCount = [
    settings.maintenanceMode,
    settings.postingFreeze,
    settings.uploadsFreeze,
    settings.signupsFreeze
  ].filter(Boolean).length;

  const parsedWords = parseKeywords(bannedWordsText);
  const maintenanceLen = String(settings.maintenanceMessage || '').length;
  const automodHasNoRules = settings.automodEnabled && !settings.blockSpamLinks && parsedWords.length === 0;

  return (
    <div className="admin-settings-stack" data-testid="admin-settings-panel">
      <section className="card admin-settings-card">
        <div className="admin-settings-card-head">
          <h3 className="card-title" style={{ margin: 0 }}>Maintenance &amp; Emergency Freezes</h3>
          <span className={`admin-settings-badge ${activeFreezeCount > 0 ? 'warn' : 'ok'}`}>
            {activeFreezeCount > 0 ? `${activeFreezeCount} active` : 'All clear'}
          </span>
        </div>
        <div className="privacy-grid">
          <label className="privacy-row">
            <span><strong>Maintenance Mode</strong><small>Show site-wide notice banner</small></span>
            <input type="checkbox" role="switch" aria-checked={Boolean(settings.maintenanceMode)} checked={Boolean(settings.maintenanceMode)} onChange={() => toggleFlag('maintenanceMode')} />
          </label>
          <label className="privacy-row">
            <span><strong>Posting Freeze</strong><small>Pause new student posts &amp; comments</small></span>
            <input type="checkbox" role="switch" aria-checked={Boolean(settings.postingFreeze)} checked={Boolean(settings.postingFreeze)} onChange={() => toggleFlag('postingFreeze')} />
          </label>
          <label className="privacy-row">
            <span><strong>Vault Uploads Freeze</strong><small>Pause new Vault file uploads</small></span>
            <input type="checkbox" role="switch" aria-checked={Boolean(settings.uploadsFreeze)} checked={Boolean(settings.uploadsFreeze)} onChange={() => toggleFlag('uploadsFreeze')} />
          </label>
          <label className="privacy-row">
            <span><strong>Signups Freeze</strong><small>Pause new account registrations</small></span>
            <input type="checkbox" role="switch" aria-checked={Boolean(settings.signupsFreeze)} checked={Boolean(settings.signupsFreeze)} onChange={() => toggleFlag('signupsFreeze')} />
          </label>
        </div>
        <div className="admin-settings-field">
          <div className="admin-settings-field-head">
            <label htmlFor="admin-maintenance-msg">Maintenance notice message</label>
            <span className="admin-settings-counter">{maintenanceLen}/300</span>
          </div>
          <textarea
            id="admin-maintenance-msg"
            rows={2}
            maxLength={300}
            className="settings-textarea"
            placeholder="Message shown to students while maintenance mode is active..."
            value={settings.maintenanceMessage || ''}
            onChange={(e) => {
              setLocalFeedback(null);
              setSettings((prev) => ({ ...prev, maintenanceMessage: e.target.value }));
            }}
          />
        </div>
      </section>

      <section className="card admin-settings-card">
        <div className="admin-settings-card-head">
          <h3 className="card-title" style={{ margin: 0 }}>Auto-Mod &amp; Spam Filter</h3>
          <span className={`admin-settings-badge ${settings.automodEnabled ? 'ok' : ''}`}>
            {settings.automodEnabled ? 'Enabled' : 'Off'}
          </span>
        </div>
        <div className="privacy-grid">
          <label className="privacy-row">
            <span><strong>Enable Auto-Mod</strong><small>Auto-flag posts/comments matching rules</small></span>
            <input type="checkbox" role="switch" aria-checked={Boolean(settings.automodEnabled)} checked={Boolean(settings.automodEnabled)} onChange={() => toggleFlag('automodEnabled')} />
          </label>
          <label className="privacy-row">
            <span><strong>Block Spam Links</strong><small>Flag Telegram/WhatsApp invite &amp; shortener links</small></span>
            <input type="checkbox" role="switch" aria-checked={Boolean(settings.blockSpamLinks)} checked={Boolean(settings.blockSpamLinks)} onChange={() => toggleFlag('blockSpamLinks')} />
          </label>
        </div>
        <div className="admin-settings-field">
          <div className="admin-settings-field-head">
            <label htmlFor="admin-banned-words">Restricted keywords (comma-separated)</label>
            <span className="admin-settings-counter">{parsedWords.length}/200</span>
          </div>
          <textarea
            id="admin-banned-words"
            rows={2}
            className="settings-textarea"
            placeholder="e.g. scam, betting, giveaway"
            value={bannedWordsText}
            onChange={(e) => {
              setLocalFeedback(null);
              setBannedWordsText(e.target.value);
            }}
          />
          {automodHasNoRules && (
            <p className="admin-settings-hint warn">
              Auto-Mod is on, but no spam links or restricted keywords are set yet.
            </p>
          )}
        </div>
      </section>

      <section className="card admin-settings-card">
        <div className="admin-settings-card-head">
          <h3 className="card-title" style={{ margin: 0, display: 'flex', alignItems: 'center', gap: '6px' }}>
            <Shield size={16} color="var(--primary-text)" /> Role Permissions Matrix
          </h3>
        </div>
        <p className="admin-settings-hint" style={{ marginTop: 0, marginBottom: '10px' }}>
          Full Admins and Super Admins always retain all permissions.
        </p>
        <div className="admin-perm-groups">
          {['moderator', 'pans_exec', 'level_rep'].map((role) => {
            const keys = DEFAULT_ROLE_KEYS[role] || Object.keys(settings.rolePermissions?.[role] || {});
            return (
              <div key={role} className="admin-perm-group">
                <strong className="admin-perm-role">{ROLE_LABELS[role] || role.replace(/_/g, ' ')}</strong>
                <div className="admin-perm-grid">
                  {keys.map((perm) => {
                    const checked = Boolean(settings.rolePermissions?.[role]?.[perm]);
                    return (
                      <label key={perm} className={`admin-perm-chip ${checked ? 'is-on' : ''}`}>
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleRolePerm(role, perm)}
                        />
                        <span>{PERM_LABELS[perm] || perm}</span>
                      </label>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {localFeedback && (
        <div
          className={`alert-box ${localFeedback.type === 'error' ? 'error' : 'success'}`}
          role={localFeedback.type === 'error' ? 'alert' : 'status'}
          style={{ margin: 0 }}
        >
          <span>{localFeedback.message}</span>
        </div>
      )}

      <div className={`admin-settings-savebar ${isDirty ? 'is-dirty' : ''}`}>
        <span className="admin-settings-save-status">
          {isDirty ? 'You have unsaved changes' : 'All changes saved'}
        </span>
        <div className="admin-settings-save-actions">
          {isDirty && (
            <button type="button" className="btn-secondary btn-sm" disabled={saving} onClick={handleDiscard}>
              Discard
            </button>
          )}
          <button type="button" className="btn-primary btn-sm" disabled={saving || !isDirty} onClick={handleSave}>
            {saving ? 'Saving...' : 'Save Settings'}
          </button>
        </div>
      </div>
    </div>
  );
}

export function AdminPointsPanel({ token, onFeedback }) {
  const [leaderboard, setLeaderboard] = useState([]);
  const [badges, setBadges] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [deltaByUser, setDeltaByUser] = useState({});
  const [badgeByUser, setBadgeByUser] = useState({});

  const load = async () => {
    setLoading(true);
    setLoadError('');
    try {
      const res = await fetchAdminPointsOverview(token);
      setLeaderboard(res.leaderboard || []);
      setBadges(res.availableBadges || []);
    } catch (err) {
      setLoadError(err.message || 'Failed to load points overview.');
      onFeedback?.('error', err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, [token]);

  const [busyKey, setBusyKey] = useState('');

  if (loading) return <SkeletonList count={3} lines={1} />;

  if (loadError) {
    return (
      <div className="card" style={{ margin: 0 }}>
        <p style={{ color: 'var(--error-text)', fontSize: '13px', margin: '0 0 10px' }} role="alert">{loadError}</p>
        <button type="button" className="btn-primary btn-sm" onClick={load}>Retry</button>
      </div>
    );
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }} data-testid="admin-points-panel">
      {leaderboard.length === 0 ? (
        <EmptyState title="No point records yet" description="Student points will appear here." />
      ) : (
        <div className="admin-list">
          {leaderboard.map((u) => {
            const rawDelta = deltaByUser[u.userId] ?? '';
            const isValidDelta = /^-?\d+$/.test(String(rawDelta).trim()) && Number(rawDelta) !== 0 && Math.abs(Number(rawDelta)) <= 10000;
            return (
            <div key={u.userId} className="admin-row">
              <div style={{ flex: 1, minWidth: 0 }}>
                <strong>{u.fullName}</strong> {u.hideFromLeaderboard && <small style={{ color: 'var(--warn-text)' }}>(Hidden)</small>}
                <div style={{ fontSize: '12px', color: 'var(--text-muted)' }}>
                  {u.level} · {u.department || 'Pharmacy'} · <strong>{u.points} pts</strong>
                </div>
              </div>
              <div className="admin-row-actions" style={{ flexWrap: 'wrap' }}>
                <input
                  type="number"
                  step={1}
                  min={-10000}
                  max={10000}
                  placeholder="+/- pts"
                  aria-label={`Adjust points for ${u.fullName}`}
                  className="ui-select"
                  style={{ width: '82px' }}
                  value={rawDelta}
                  onChange={(e) => setDeltaByUser((p) => ({ ...p, [u.userId]: e.target.value }))}
                />
                <button
                  type="button"
                  className="btn-secondary btn-sm"
                  disabled={!isValidDelta || busyKey === `pts:${u.userId}`}
                  onClick={async () => {
                    if (!isValidDelta) return;
                    setBusyKey(`pts:${u.userId}`);
                    try {
                      const res = await adjustUserPointsAdmin(token, { userId: u.userId, points: Number(rawDelta), reason: 'Admin moderation' });
                      setDeltaByUser((p) => ({ ...p, [u.userId]: '' }));
                      onFeedback?.('success', res.message);
                      load();
                    } catch (err) {
                      onFeedback?.('error', err.message);
                    } finally {
                      setBusyKey('');
                    }
                  }}
                >
                  Apply
                </button>
                <select
                  className="ui-select"
                  aria-label={`Select badge for ${u.fullName}`}
                  value={badgeByUser[u.userId] || ''}
                  onChange={(e) => setBadgeByUser((p) => ({ ...p, [u.userId]: e.target.value }))}
                >
                  <option value="">Badge...</option>
                  {badges.map((b) => <option key={b.key} value={b.key}>{b.name}</option>)}
                </select>
                <button
                  type="button"
                  className="btn-secondary btn-sm"
                  disabled={!badgeByUser[u.userId] || busyKey === `badge:${u.userId}`}
                  onClick={async () => {
                    setBusyKey(`badge:${u.userId}`);
                    try {
                      await awardBadgeAdmin(token, { userId: u.userId, badgeKey: badgeByUser[u.userId] });
                      setBadgeByUser((p) => ({ ...p, [u.userId]: '' }));
                      onFeedback?.('success', 'Badge awarded.');
                    } catch (err) {
                      onFeedback?.('error', err.message);
                    } finally {
                      setBusyKey('');
                    }
                  }}
                >
                  <Award size={12} /> Award
                </button>
                <button
                  type="button"
                  className="btn-secondary btn-sm"
                  disabled={busyKey === `vis:${u.userId}`}
                  title="Toggle leaderboard visibility"
                  aria-label={`Toggle leaderboard visibility for ${u.fullName}`}
                  onClick={async () => {
                    setBusyKey(`vis:${u.userId}`);
                    try {
                      const res = await toggleLeaderboardVisibilityAdmin(token, u.userId);
                      setLeaderboard((prev) => prev.map((x) => (x.userId === u.userId ? { ...x, hideFromLeaderboard: res.hideFromLeaderboard } : x)));
                    } catch (err) {
                      onFeedback?.('error', err.message);
                    } finally {
                      setBusyKey('');
                    }
                  }}
                >
                  {u.hideFromLeaderboard ? <Eye size={13} /> : <EyeOff size={13} />}
                </button>
              </div>
            </div>
          );})}
        </div>
      )}
    </div>
  );
}

export function AdminFaqFeedbackPanel({ token, onFeedback }) {
  const [subTab, setSubTab] = useState('faqs');
  const [faqs, setFaqs] = useState([]);
  const [feedback, setFeedback] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [busyId, setBusyId] = useState('');
  const [newFaq, setNewFaq] = useState({ question: '', answer: '', category: 'General' });

  const load = async () => {
    setLoading(true);
    setLoadError('');
    try {
      const [faqSettled, fbSettled] = await Promise.allSettled([
        fetchFaqs({ all: true, token }),
        fetchFeedback({ token })
      ]);
      const errors = [];
      if (faqSettled.status === 'fulfilled') {
        setFaqs(faqSettled.value.faqs || []);
      } else {
        errors.push(faqSettled.reason?.message || 'Failed to load FAQs.');
      }
      if (fbSettled.status === 'fulfilled') {
        setFeedback(fbSettled.value.feedback || []);
      } else {
        errors.push(fbSettled.reason?.message || 'Failed to load feedback.');
      }
      if (errors.length > 0) {
        const msg = errors.join(' ');
        setLoadError(msg);
        onFeedback?.('error', msg);
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, [token]);

  if (loading) return <SkeletonList count={3} lines={2} />;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }} data-testid="admin-faq-feedback-panel">
      <div className="segmented-tabs">
        <button type="button" className={`segmented-tab-btn ${subTab === 'faqs' ? 'active' : ''}`} onClick={() => setSubTab('faqs')}>
          FAQs ({faqs.length})
        </button>
        <button type="button" className={`segmented-tab-btn ${subTab === 'feedback' ? 'active' : ''}`} onClick={() => setSubTab('feedback')}>
          Feedback ({feedback.length})
        </button>
      </div>

      {loadError && (
        <div className="alert-box error" role="alert" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px', flexWrap: 'wrap', margin: 0 }}>
          <span>{loadError}</span>
          <button type="button" className="btn-secondary btn-sm" onClick={load}>Retry</button>
        </div>
      )}

      {subTab === 'faqs' ? (
        <>
          <form
            className="card"
            style={{ margin: 0, display: 'flex', flexDirection: 'column', gap: '8px' }}
            onSubmit={async (e) => {
              e.preventDefault();
              if (submitting) return;
              setSubmitting(true);
              try {
                await createFaq(newFaq, { token });
                setNewFaq({ question: '', answer: '', category: 'General' });
                onFeedback?.('success', 'FAQ added.');
                load();
              } catch (err) {
                onFeedback?.('error', err.message);
              } finally {
                setSubmitting(false);
              }
            }}
          >
            <input className="ui-select" required aria-label="FAQ question" placeholder="Question" value={newFaq.question} onChange={(e) => setNewFaq({ ...newFaq, question: e.target.value })} />
            <textarea className="ui-select" required rows="2" aria-label="FAQ answer" placeholder="Answer" value={newFaq.answer} onChange={(e) => setNewFaq({ ...newFaq, answer: e.target.value })} />
            <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
              <input className="ui-select" aria-label="FAQ category" placeholder="Category" value={newFaq.category} onChange={(e) => setNewFaq({ ...newFaq, category: e.target.value })} />
              <button type="submit" className="btn-primary btn-sm" disabled={submitting}>
                <Plus size={13} /> {submitting ? 'Adding...' : 'Add FAQ'}
              </button>
            </div>
          </form>
          {faqs.length === 0 ? (
            <EmptyState title="No FAQs yet" description="Add frequently asked questions using the form above." />
          ) : (
            <div className="admin-list">
              {faqs.map((f) => (
                <div key={f._id} className="admin-row">
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ display: 'flex', gap: '6px', alignItems: 'center', flexWrap: 'wrap' }}>
                      <strong>{f.question}</strong>
                      {f.category && <span className="admin-pill info">{f.category}</span>}
                      {f.isPublished === false && <span className="admin-pill warn">Draft</span>}
                    </div>
                    <div style={{ fontSize: '12px', color: 'var(--text-muted)', marginTop: '2px' }}>{f.answer}</div>
                  </div>
                  <button
                    type="button"
                    className="btn-danger-ghost"
                    title="Delete FAQ"
                    aria-label={`Delete FAQ: ${f.question}`}
                    disabled={busyId === f._id}
                    onClick={async () => {
                      if (!window.confirm(`Delete FAQ "${f.question}"?`)) return;
                      setBusyId(f._id);
                      try {
                        await deleteFaq(f._id, { token });
                        setFaqs((prev) => prev.filter((x) => x._id !== f._id));
                        onFeedback?.('success', 'FAQ deleted.');
                      } catch (err) {
                        onFeedback?.('error', err.message || 'Failed to delete FAQ.');
                      } finally {
                        setBusyId('');
                      }
                    }}
                  >
                    <Trash2 size={12} />
                  </button>
                </div>
              ))}
            </div>
          )}
        </>
      ) : feedback.length === 0 ? (
        <EmptyState title="No feedback yet" description="Student feature ideas and bug reports appear here." />
      ) : (
        <div className="admin-list">
          {feedback.map((fb) => (
            <div key={fb._id} className="admin-row">
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ display: 'flex', gap: '6px', alignItems: 'center', flexWrap: 'wrap' }}>
                  <strong style={{ textTransform: 'capitalize' }}>{fb.type || 'feedback'}</strong>
                  <span className={`admin-pill ${fb.status === 'resolved' ? 'success' : fb.status === 'dismissed' ? 'danger' : fb.status === 'new' ? 'warn' : 'info'}`}>
                    {fb.status || 'new'}
                  </span>
                  {fb.rating ? <span className="admin-pill">{fb.rating}/5</span> : null}
                </div>
                <div style={{ fontSize: '12.5px', color: 'var(--text-secondary)', marginTop: '4px' }}>{fb.message}</div>
                <div style={{ fontSize: '11.5px', color: 'var(--text-muted)', marginTop: '4px' }}>
                  {fb.user?.fullName || 'Student'}
                  {fb.user?.level ? ` · ${fb.user.level}` : ''}
                  {fb.createdAt ? ` · ${new Date(fb.createdAt).toLocaleString()}` : ''}
                </div>
                {fb.adminNote && (
                  <div style={{ fontSize: '11.5px', color: 'var(--primary-text)', marginTop: '2px' }}>
                    Note: {fb.adminNote}
                  </div>
                )}
              </div>
              <div className="admin-row-actions">
                <select
                  aria-label={`Status for feedback from ${fb.user?.fullName || 'student'}`}
                  className="admin-select"
                  value={fb.status || 'new'}
                  disabled={busyId === fb._id}
                  onChange={async (e) => {
                    const nextStatus = e.target.value;
                    setBusyId(fb._id);
                    try {
                      await updateFeedback(fb._id, { status: nextStatus }, { token });
                      setFeedback((prev) => prev.map((x) => (x._id === fb._id ? { ...x, status: nextStatus } : x)));
                      onFeedback?.('success', `Feedback marked ${nextStatus}.`);
                    } catch (err) {
                      onFeedback?.('error', err.message || 'Failed to update feedback.');
                    } finally {
                      setBusyId('');
                    }
                  }}
                >
                  {FEEDBACK_STATUSES.map((s) => (
                    <option key={s} value={s} style={{ textTransform: 'capitalize' }}>
                      {s.charAt(0).toUpperCase() + s.slice(1)}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export function AdminReportContextModal({ reportId, token, onClose }) {
  const [loading, setLoading] = useState(true);
  const [data, setData] = useState(null);
  const [err, setErr] = useState('');

  useEffect(() => {
    if (!reportId) return;
    let active = true;
    setErr('');
    setData(null);
    setLoading(true);
    fetchReportContextAdmin(token, reportId)
      .then((res) => { if (active) setData(res); })
      .catch((e) => { if (active) setErr(e.message); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [reportId, token]);

  useEffect(() => {
    if (!reportId) return undefined;
    const onKey = (e) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [reportId, onClose]);

  if (!reportId) return null;

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label="Report Dispute Context" onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="modal-container" style={{ maxWidth: '560px' }}>
        <div className="modal-header">
          <div className="modal-title">Report Dispute Context</div>
          <button type="button" className="btn-icon-close" aria-label="Close" onClick={onClose}><X size={16} /></button>
        </div>
        <div className="modal-body">
          {loading ? (
            <SkeletonList count={2} lines={2} />
          ) : err ? (
            <p style={{ color: 'var(--error-text)' }} role="alert">{err}</p>
          ) : data?.messages?.length > 0 ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
              {data.messages.map((m) => (
                <div
                  key={m._id}
                  style={{
                    padding: '8px 10px',
                    borderRadius: '8px',
                    border: `1px solid ${String(m._id) === String(data.targetMessageId) ? 'var(--error-text)' : 'var(--border)'}`,
                    background: String(m._id) === String(data.targetMessageId) ? 'var(--error-bg)' : 'var(--surface-muted)',
                    fontSize: '12.5px'
                  }}
                >
                  <div style={{ fontSize: '11px', color: 'var(--text-muted)', marginBottom: '2px' }}>
                    <strong>{m.sender?.fullName || 'Student'}</strong>
                    {m.createdAt ? ` · ${new Date(m.createdAt).toLocaleString()}` : ''}
                    {String(m._id) === String(data.targetMessageId) && (
                      <span className="admin-pill danger" style={{ marginLeft: '6px' }}>Reported</span>
                    )}
                  </div>
                  <div>{m.text || m.content || m.caption || '[Attachment]'}</div>
                </div>
              ))}
            </div>
          ) : data?.comment ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
              {data.post?.title && (
                <div style={{ fontSize: '12px', color: 'var(--text-muted)' }}>
                  On post: <strong>{data.post.title}</strong>
                </div>
              )}
              <div style={{ fontSize: '12px', color: 'var(--text-muted)' }}>
                By <strong>{data.comment.author?.fullName || 'Student'}</strong> {data.comment.author?.level ? `(${data.comment.author.level})` : ''}
              </div>
              <p style={{ fontSize: '13px', color: 'var(--text-secondary)', margin: 0 }}>{data.comment.content}</p>
            </div>
          ) : data?.material ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
              <strong>{data.material.title}</strong>
              <div style={{ fontSize: '12px', color: 'var(--text-muted)' }}>
                {data.material.courseCode} · {data.material.level} · {data.material.department} · Uploaded by {data.material.uploader?.fullName || 'Student'}
              </div>
              {data.material.description && (
                <p style={{ fontSize: '13px', color: 'var(--text-secondary)', margin: 0 }}>{data.material.description}</p>
              )}
            </div>
          ) : data?.user ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '4px', fontSize: '13px' }}>
              <strong>{data.user.fullName}</strong>
              <div style={{ color: 'var(--text-muted)', fontSize: '12px' }}>
                {[data.user.matricNumber, data.user.level, data.user.department, data.user.email].filter(Boolean).join(' · ')}
              </div>
              <div style={{ fontSize: '12px', marginTop: '4px' }}>
                Role: <strong>{data.user.role}</strong> · Status: <strong>{data.user.verificationStatus}</strong>
                {data.user.isSuspended ? ' · Suspended' : ''}
              </div>
            </div>
          ) : data?.post ? (
            <div>
              <strong>{data.post.title || 'Post'}</strong>
              <div style={{ fontSize: '12px', color: 'var(--text-muted)', marginTop: '2px' }}>
                By {data.post.author?.fullName || 'Student'} {data.post.author?.level ? `(${data.post.author.level})` : ''}
              </div>
              <p style={{ fontSize: '13px', color: 'var(--text-secondary)' }}>{data.post.content}</p>
            </div>
          ) : (
            <EmptyState title="No extra context" description="The reported item may already have been deleted." />
          )}
        </div>
      </div>
    </div>
  );
}

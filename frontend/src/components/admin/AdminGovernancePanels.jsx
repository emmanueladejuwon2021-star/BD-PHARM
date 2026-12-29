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
  pans_exec: ['announcements', 'vaultVerify', 'verifications', 'reports'],
  level_rep: ['announcements', 'vaultVerify', 'verifications', 'reports']
};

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

  const loadSettings = React.useCallback(async () => {
    setLoading(true);
    setLoadError('');
    try {
      const res = await fetchAdminSettings(token);
      const next = res.settings || {};
      const wordsText = (next.bannedWords || []).join(', ');
      setSettings(next);
      setSavedSettings(next);
      setBannedWordsText(wordsText);
      setSavedWordsText(wordsText);
      setSavedSnapshot(buildSettingsSnapshot(next, wordsText));
    } catch (err) {
      const msg = err.message || 'Could not load system settings.';
      setLoadError(msg);
      onFeedback?.('error', msg);
    } finally {
      setLoading(false);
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
  const [deltaByUser, setDeltaByUser] = useState({});
  const [badgeByUser, setBadgeByUser] = useState({});

  const load = async () => {
    setLoading(true);
    try {
      const res = await fetchAdminPointsOverview(token);
      setLeaderboard(res.leaderboard || []);
      setBadges(res.availableBadges || []);
    } catch (err) {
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

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }} data-testid="admin-points-panel">
      {leaderboard.length === 0 ? (
        <EmptyState title="No point records yet" description="Student points will appear here." />
      ) : (
        <div className="admin-list">
          {leaderboard.map((u) => {
            const rawDelta = deltaByUser[u.userId] ?? '';
            const numDelta = Number(rawDelta);
            const isValidDelta = rawDelta !== '' && Number.isFinite(numDelta) && numDelta !== 0;
            return (
            <div key={u.userId} className="admin-row">
              <div style={{ flex: 1, minWidth: 0 }}>
                <strong>{u.fullName}</strong> {u.hideFromLeaderboard && <small style={{ color: 'var(--accent)' }}>(Hidden)</small>}
                <div style={{ fontSize: '12px', color: 'var(--text-muted)' }}>
                  {u.level} · {u.department || 'Pharmacy'} · <strong>{u.points} pts</strong>
                </div>
              </div>
              <div className="admin-row-actions" style={{ flexWrap: 'wrap' }}>
                <input
                  type="number"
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
                      const res = await adjustUserPointsAdmin(token, { userId: u.userId, points: Math.trunc(numDelta), reason: 'Admin moderation' });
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
                  title="Toggle leaderboard visibility"
                  aria-label={`Toggle leaderboard visibility for ${u.fullName}`}
                  onClick={async () => {
                    try {
                      const res = await toggleLeaderboardVisibilityAdmin(token, u.userId);
                      setLeaderboard((prev) => prev.map((x) => (x.userId === u.userId ? { ...x, hideFromLeaderboard: res.hideFromLeaderboard } : x)));
                    } catch (err) {
                      onFeedback?.('error', err.message);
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
  const [busyId, setBusyId] = useState('');
  const [newFaq, setNewFaq] = useState({ question: '', answer: '', category: 'General' });

  const load = async () => {
    setLoading(true);
    try {
      const [faqRes, fbRes] = await Promise.all([
        fetchFaqs({ all: true, token }),
        fetchFeedback({ token })
      ]);
      setFaqs(faqRes.faqs || []);
      setFeedback(fbRes.feedback || []);
    } catch (err) {
      onFeedback?.('error', err.message);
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

      {subTab === 'faqs' ? (
        <>
          <form
            className="card"
            style={{ margin: 0, display: 'flex', flexDirection: 'column', gap: '8px' }}
            onSubmit={async (e) => {
              e.preventDefault();
              try {
                await createFaq(newFaq, { token });
                setNewFaq({ question: '', answer: '', category: 'General' });
                onFeedback?.('success', 'FAQ added.');
                load();
              } catch (err) {
                onFeedback?.('error', err.message);
              }
            }}
          >
            <input className="ui-select" required placeholder="Question" value={newFaq.question} onChange={(e) => setNewFaq({ ...newFaq, question: e.target.value })} />
            <textarea className="ui-select" required rows="2" placeholder="Answer" value={newFaq.answer} onChange={(e) => setNewFaq({ ...newFaq, answer: e.target.value })} />
            <div style={{ display: 'flex', gap: '8px' }}>
              <input className="ui-select" placeholder="Category" value={newFaq.category} onChange={(e) => setNewFaq({ ...newFaq, category: e.target.value })} />
              <button type="submit" className="btn-primary btn-sm"><Plus size={13} /> Add FAQ</button>
            </div>
          </form>
          <div className="admin-list">
            {faqs.map((f) => (
              <div key={f._id} className="admin-row">
                <div style={{ flex: 1, minWidth: 0 }}>
                  <strong>{f.question}</strong>
                  <div style={{ fontSize: '12px', color: 'var(--text-muted)' }}>{f.answer}</div>
                </div>
                <button
                  type="button"
                  className="btn-danger-ghost"
                  title="Delete FAQ"
                  aria-label={`Delete FAQ: ${f.question}`}
                  disabled={busyId === f._id}
                  onClick={async () => {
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
        </>
      ) : feedback.length === 0 ? (
        <EmptyState title="No feedback yet" description="Student feature ideas and bug reports appear here." />
      ) : (
        <div className="admin-list">
          {feedback.map((fb) => (
            <div key={fb._id} className="admin-row">
              <div style={{ flex: 1, minWidth: 0 }}>
                <strong>{fb.type || 'feedback'} · {fb.status || 'new'}</strong>
                <div style={{ fontSize: '12.5px', color: 'var(--text-secondary)' }}>{fb.message}</div>
              </div>
              <button
                type="button"
                className="btn-secondary btn-sm"
                disabled={busyId === fb._id || fb.status === 'reviewed'}
                onClick={async () => {
                  setBusyId(fb._id);
                  try {
                    await updateFeedback(fb._id, { status: 'reviewed' }, { token });
                    setFeedback((prev) => prev.map((x) => (x._id === fb._id ? { ...x, status: 'reviewed' } : x)));
                    onFeedback?.('success', 'Feedback marked reviewed.');
                  } catch (err) {
                    onFeedback?.('error', err.message || 'Failed to update feedback.');
                  } finally {
                    setBusyId('');
                  }
                }}
              >
                {fb.status === 'reviewed' ? 'Reviewed' : 'Mark Reviewed'}
              </button>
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
    setErr('');
    setData(null);
    setLoading(true);
    fetchReportContextAdmin(token, reportId)
      .then(setData)
      .catch((e) => setErr(e.message))
      .finally(() => setLoading(false));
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
            <p style={{ color: 'var(--danger)' }}>{err}</p>
          ) : data?.messages?.length > 0 ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
              {data.messages.map((m) => (
                <div
                  key={m._id}
                  style={{
                    padding: '8px 10px',
                    borderRadius: '8px',
                    border: `1px solid ${String(m._id) === String(data.targetMessageId) ? 'var(--danger)' : 'var(--border)'}`,
                    background: String(m._id) === String(data.targetMessageId) ? 'var(--error-bg)' : 'var(--surface-muted)',
                    fontSize: '12.5px'
                  }}
                >
                  {m.text || m.caption || '[Attachment]'}
                </div>
              ))}
            </div>
          ) : data?.post ? (
            <div>
              <strong>{data.post.title || 'Post'}</strong>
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

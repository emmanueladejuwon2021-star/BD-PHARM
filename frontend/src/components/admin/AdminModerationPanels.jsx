import React, { useEffect, useRef, useState } from 'react';
import { Trash2, RotateCcw, ShieldCheck, Search, RefreshCw } from 'lucide-react';
import {
  fetchAdminPosts,
  deleteAdminPost,
  fetchAdminComments,
  deleteAdminComment,
  fetchAdminMaterials,
  toggleVerifyAdminMaterial,
  deleteAdminMaterial,
  fetchAdminTrash,
  restoreAdminTrashItem
} from '../../api/adminSystems';
import { SkeletonList, EmptyState } from '../ui/StatePrimitives';

export function AdminContentPanel({ token, onFeedback }) {
  const [subTab, setSubTab] = useState('posts');
  const [search, setSearch] = useState('');
  const [posts, setPosts] = useState([]);
  const [comments, setComments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [busyId, setBusyId] = useState('');
  const [reasonById, setReasonById] = useState({});
  const reqIdRef = useRef(0);

  const load = async () => {
    const reqId = ++reqIdRef.current;
    setLoading(true);
    setLoadError('');
    try {
      if (subTab === 'posts') {
        const res = await fetchAdminPosts(token, search);
        if (reqId !== reqIdRef.current) return;
        setPosts(res.posts || []);
      } else {
        const res = await fetchAdminComments(token, search);
        if (reqId !== reqIdRef.current) return;
        setComments(res.comments || []);
      }
    } catch (err) {
      if (reqId !== reqIdRef.current) return;
      setLoadError(err.message || 'Failed to load content.');
      onFeedback?.('error', err.message);
    } finally {
      if (reqId === reqIdRef.current) setLoading(false);
    }
  };

  useEffect(() => {
    const t = setTimeout(load, 200);
    return () => clearTimeout(t);
  }, [subTab, search, token]);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }} data-testid="admin-content-panel">
      <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center' }}>
        <div className="segmented-tabs">
          <button type="button" className={`segmented-tab-btn ${subTab === 'posts' ? 'active' : ''}`} onClick={() => setSubTab('posts')}>
            Posts
          </button>
          <button type="button" className={`segmented-tab-btn ${subTab === 'comments' ? 'active' : ''}`} onClick={() => setSubTab('comments')}>
            Comments
          </button>
        </div>
        <div style={{ display: 'flex', gap: '8px', flex: '1 1 220px', maxWidth: '340px' }}>
          <div style={{ position: 'relative', flex: 1 }}>
            <Search size={14} style={{ position: 'absolute', left: '9px', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)' }} />
            <input
              type="text"
              placeholder={`Search ${subTab}...`}
              aria-label={`Search ${subTab}`}
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="ui-select"
              style={{ width: '100%', paddingLeft: '28px' }}
            />
          </div>
          <button type="button" className="btn-secondary btn-sm" onClick={load} title="Refresh" aria-label="Refresh content list">
            <RefreshCw size={13} />
          </button>
        </div>
      </div>

      {loading ? (
        <SkeletonList count={3} lines={2} />
      ) : loadError ? (
        <div className="card" style={{ margin: 0 }}>
          <p style={{ color: 'var(--error-text)', fontSize: '13px', margin: '0 0 10px' }} role="alert">{loadError}</p>
          <button type="button" className="btn-primary btn-sm" onClick={load}>Retry</button>
        </div>
      ) : subTab === 'posts' ? (
        posts.length === 0 ? (
          <EmptyState title="No posts found" description="Try adjusting your search query." />
        ) : (
          <div className="admin-list">
            {posts.map((p) => (
              <div key={p._id} className="admin-row">
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ fontSize: '12px', color: 'var(--text-muted)' }}>
                    <strong style={{ color: 'var(--text-main)' }}>{p.author?.fullName || 'Student'}</strong>
                    {' · '}{p.level || p.author?.level || ''} · {p.category || 'General'}
                  </div>
                  {p.title && <div style={{ fontWeight: 700, fontSize: '13.5px', marginTop: '2px' }}>{p.title}</div>}
                  <p style={{ margin: '4px 0 0', fontSize: '12.5px', color: 'var(--text-secondary)', wordBreak: 'break-word' }}>
                    {String(p.content || '').slice(0, 220)}
                  </p>
                </div>
                <div className="admin-row-actions" style={{ flexDirection: 'column', gap: '6px', minWidth: '170px' }}>
                  <input
                    type="text"
                    placeholder="Removal reason..."
                    aria-label={`Removal reason for ${p.title || 'post'}`}
                    value={reasonById[p._id] || ''}
                    onChange={(e) => setReasonById((prev) => ({ ...prev, [p._id]: e.target.value }))}
                    className="ui-select"
                    style={{ width: '100%', fontSize: '11px' }}
                  />
                  <button
                    type="button"
                    className="btn-primary btn-sm btn-danger"
                    disabled={busyId === p._id}
                    onClick={async () => {
                      setBusyId(p._id);
                      try {
                        await deleteAdminPost(token, p._id, reasonById[p._id]);
                        setPosts((prev) => prev.filter((x) => x._id !== p._id));
                        onFeedback?.('success', 'Post moved to Trash and author notified.');
                      } catch (err) {
                        onFeedback?.('error', err.message);
                      } finally {
                        setBusyId('');
                      }
                    }}
                  >
                    <Trash2 size={12} /> Remove Post
                  </button>
                </div>
              </div>
            ))}
          </div>
        )
      ) : comments.length === 0 ? (
        <EmptyState title="No comments found" description="Try adjusting your search query." />
      ) : (
        <div className="admin-list">
          {comments.map((c) => (
            <div key={c._id} className="admin-row">
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ fontSize: '12px', color: 'var(--text-muted)' }}>
                  <strong style={{ color: 'var(--text-main)' }}>{c.author?.fullName || 'Student'}</strong> · {c.author?.level || ''}
                </div>
                <p style={{ margin: '4px 0 0', fontSize: '12.5px', color: 'var(--text-secondary)', overflowWrap: 'anywhere' }}>{c.content}</p>
              </div>
              <div className="admin-row-actions">
                <button
                  type="button"
                  className="btn-primary btn-sm btn-danger"
                  disabled={busyId === c._id}
                  onClick={async () => {
                    setBusyId(c._id);
                    try {
                      await deleteAdminComment(token, c._id);
                      setComments((prev) => prev.filter((x) => x._id !== c._id));
                      onFeedback?.('success', 'Comment moved to Trash.');
                    } catch (err) {
                      onFeedback?.('error', err.message);
                    } finally {
                      setBusyId('');
                    }
                  }}
                >
                  <Trash2 size={12} /> Remove
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export function AdminVaultPanel({ token, onFeedback }) {
  const [search, setSearch] = useState('');
  const [onlyUnverifiedOfficial, setOnlyUnverifiedOfficial] = useState(false);
  const [materials, setMaterials] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [busyId, setBusyId] = useState('');
  const reqIdRef = useRef(0);

  const load = async () => {
    const reqId = ++reqIdRef.current;
    setLoading(true);
    setLoadError('');
    try {
      const res = await fetchAdminMaterials(token, search, onlyUnverifiedOfficial);
      if (reqId !== reqIdRef.current) return;
      setMaterials(res.materials || []);
    } catch (err) {
      if (reqId !== reqIdRef.current) return;
      setLoadError(err.message || 'Failed to load Vault materials.');
      onFeedback?.('error', err.message);
    } finally {
      if (reqId === reqIdRef.current) setLoading(false);
    }
  };

  useEffect(() => {
    const t = setTimeout(load, 200);
    return () => clearTimeout(t);
  }, [search, onlyUnverifiedOfficial, token]);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }} data-testid="admin-vault-panel">
      <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', alignItems: 'center' }}>
        <input
          type="text"
          placeholder="Search title, course code, lecturer..."
          aria-label="Search Vault materials"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="ui-select"
          style={{ flex: '1 1 220px' }}
        />
        <label style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', fontSize: '12px', cursor: 'pointer' }}>
          <input
            type="checkbox"
            checked={onlyUnverifiedOfficial}
            onChange={(e) => setOnlyUnverifiedOfficial(e.target.checked)}
          />
          Unverified &ldquo;Official&rdquo; claims only
        </label>
        <button type="button" className="btn-secondary btn-sm" onClick={load} title="Refresh" aria-label="Refresh vault materials">
          <RefreshCw size={13} />
        </button>
      </div>

      {loading ? (
        <SkeletonList count={3} lines={2} />
      ) : loadError ? (
        <div className="card" style={{ margin: 0 }}>
          <p style={{ color: 'var(--error-text)', fontSize: '13px', margin: '0 0 10px' }} role="alert">{loadError}</p>
          <button type="button" className="btn-primary btn-sm" onClick={load}>Retry</button>
        </div>
      ) : materials.length === 0 ? (
        <EmptyState title="Vault queue is clear" description="No materials match your filter." />
      ) : (
        <div className="admin-list">
          {materials.map((m) => (
            <div key={m._id} className="admin-row">
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ display: 'flex', gap: '6px', alignItems: 'center', flexWrap: 'wrap' }}>
                  <strong>{m.title}</strong>
                  <span style={{ fontSize: '11px', color: 'var(--primary-text)', fontWeight: 700 }}>{m.courseCode}</span>
                  {m.isVerifiedOfficial && <span style={{ fontSize: '10.5px', color: 'var(--success-text)', fontWeight: 700 }}>Verified Official</span>}
                </div>
                <div style={{ fontSize: '12px', color: 'var(--text-muted)', marginTop: '2px' }}>
                  {m.level} · {m.department} · {m.sourceType || 'unofficial'} · By {m.uploader?.fullName || 'Student'}
                </div>
              </div>
              <div className="admin-row-actions">
                <button
                  type="button"
                  className="btn-secondary btn-sm"
                  disabled={busyId === m._id}
                  onClick={async () => {
                    setBusyId(m._id);
                    try {
                      const res = await toggleVerifyAdminMaterial(token, m._id);
                      const updated = res.material;
                      if (onlyUnverifiedOfficial && updated?.isVerifiedOfficial) {
                        setMaterials((prev) => prev.filter((x) => x._id !== m._id));
                      } else if (updated) {
                        setMaterials((prev) =>
                          prev.map((x) =>
                            x._id === m._id
                              ? { ...x, ...updated, uploader: updated.uploader?.fullName ? updated.uploader : x.uploader }
                              : x
                          )
                        );
                      }
                      onFeedback?.('success', updated?.isVerifiedOfficial ? 'Marked Verified Official.' : 'Verification removed.');
                    } catch (err) {
                      onFeedback?.('error', err.message);
                    } finally {
                      setBusyId('');
                    }
                  }}
                >
                  <ShieldCheck size={13} /> {m.isVerifiedOfficial ? 'Unverify' : 'Verify'}
                </button>
                <button
                  type="button"
                  className="btn-primary btn-sm btn-danger"
                  disabled={busyId === m._id}
                  onClick={async () => {
                    setBusyId(m._id);
                    try {
                      await deleteAdminMaterial(token, m._id);
                      setMaterials((prev) => prev.filter((x) => x._id !== m._id));
                      onFeedback?.('success', 'Material moved to Trash.');
                    } catch (err) {
                      onFeedback?.('error', err.message);
                    } finally {
                      setBusyId('');
                    }
                  }}
                >
                  <Trash2 size={12} /> Remove
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export function AdminTrashPanel({ token, onFeedback }) {
  const [trash, setTrash] = useState({ posts: [], comments: [], materials: [] });
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [busyKey, setBusyKey] = useState('');

  const load = async () => {
    setLoading(true);
    setLoadError('');
    try {
      const res = await fetchAdminTrash(token);
      setTrash(res.trash || { posts: [], comments: [], materials: [] });
    } catch (err) {
      setLoadError(err.message || 'Failed to load Trash.');
      onFeedback?.('error', err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, [token]);

  const restore = async (type, id) => {
    const key = `${type}:${id}`;
    setBusyKey(key);
    try {
      await restoreAdminTrashItem(token, type, id);
      setTrash((prev) => ({
        ...prev,
        [`${type}s`]: (prev[`${type}s`] || []).filter((x) => x._id !== id)
      }));
      onFeedback?.('success', `Restored ${type} successfully.`);
    } catch (err) {
      onFeedback?.('error', err.message);
    } finally {
      setBusyKey('');
    }
  };

  const total = (trash.posts?.length || 0) + (trash.comments?.length || 0) + (trash.materials?.length || 0);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }} data-testid="admin-trash-panel">
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <span style={{ fontSize: '12px', color: 'var(--text-muted)' }}>
          {loading ? 'Loading deleted items...' : `${total} item(s) in Trash`}
        </span>
        <button type="button" className="btn-secondary btn-sm" onClick={load} disabled={loading} aria-label="Refresh trash">
          <RefreshCw size={13} /> Refresh
        </button>
      </div>

      {loading ? (
        <SkeletonList count={3} lines={1} />
      ) : loadError ? (
        <div className="card" style={{ margin: 0 }}>
          <p style={{ color: 'var(--error-text)', fontSize: '13px', margin: '0 0 10px' }} role="alert">{loadError}</p>
          <button type="button" className="btn-primary btn-sm" onClick={load}>Retry</button>
        </div>
      ) : total === 0 ? (
        <EmptyState title="Trash is empty" description="Deleted posts, comments, and Vault materials can be restored here." />
      ) : (
        <>
          {trash.posts?.length > 0 && (
            <div>
              <h4 style={{ margin: '0 0 8px', fontSize: '13px' }}>Deleted Posts ({trash.posts.length})</h4>
              <div className="admin-list">
                {trash.posts.map((p) => (
                  <div key={p._id} className="admin-row">
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <strong>{p.title || String(p.content || '').slice(0, 70)}</strong>
                      <div style={{ fontSize: '11.5px', color: 'var(--text-muted)' }}>
                        By {p.author?.fullName || 'Student'}{p.deleteReason ? ` · ${p.deleteReason}` : ''}
                      </div>
                    </div>
                    <button type="button" className="btn-secondary btn-sm" disabled={busyKey === `post:${p._id}`} onClick={() => restore('post', p._id)}>
                      <RotateCcw size={12} /> Restore
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}
          {trash.comments?.length > 0 && (
            <div>
              <h4 style={{ margin: '0 0 8px', fontSize: '13px' }}>Deleted Comments ({trash.comments.length})</h4>
              <div className="admin-list">
                {trash.comments.map((c) => (
                  <div key={c._id} className="admin-row">
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <span>{String(c.content || '').slice(0, 120)}</span>
                    </div>
                    <button type="button" className="btn-secondary btn-sm" disabled={busyKey === `comment:${c._id}`} onClick={() => restore('comment', c._id)}>
                      <RotateCcw size={12} /> Restore
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}
          {trash.materials?.length > 0 && (
            <div>
              <h4 style={{ margin: '0 0 8px', fontSize: '13px' }}>Deleted Vault Materials ({trash.materials.length})</h4>
              <div className="admin-list">
                {trash.materials.map((m) => (
                  <div key={m._id} className="admin-row">
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <strong>{m.title}</strong> ({m.courseCode})
                    </div>
                    <button type="button" className="btn-secondary btn-sm" disabled={busyKey === `material:${m._id}`} onClick={() => restore('material', m._id)}>
                      <RotateCcw size={12} /> Restore
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}

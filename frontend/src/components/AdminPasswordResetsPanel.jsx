import React, { useEffect, useState, useCallback } from 'react';
import { KeyRound, RefreshCw, Ban, Loader2 } from 'lucide-react';
import { parseJsonResponse } from '../api/http';

export default function AdminPasswordResetsPanel({ token }) {
  const [resets, setResets] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [busyId, setBusyId] = useState(null);

  const loadResets = useCallback(async () => {
    if (!token) return;
    setLoading(true);
    setError('');
    try {
      const res = await fetch('/api/admin/password-resets', {
        headers: { Authorization: `Bearer ${token}` }
      });
      const data = await parseJsonResponse(res, 'Could not load password reset history.');
      setResets(data.resets || []);
    } catch (err) {
      setError(err.message || 'Could not load password reset history.');
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    loadResets();
  }, [loadResets]);

  const handleRevoke = async (r) => {
    if (!window.confirm(`Revoke password reset link for ${r.userName || 'this user'}?`)) return;
    setBusyId(r._id);
    setError('');
    try {
      const res = await fetch(`/api/admin/password-resets/${encodeURIComponent(r._id)}/revoke`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` }
      });
      await parseJsonResponse(res, 'Could not revoke reset link.');
      setResets((prev) =>
        prev.map((item) => (item._id === r._id ? { ...item, status: 'revoked', revokedAt: new Date().toISOString() } : item))
      );
    } catch (err) {
      setError(err.message || 'Could not revoke reset link.');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="card" style={{ marginTop: '14px' }} data-testid="admin-password-resets-panel">
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px', gap: '8px' }}>
        <h4 style={{ margin: 0, display: 'flex', alignItems: 'center', gap: '6px', fontSize: '0.94rem' }}>
          <KeyRound size={15} color="var(--primary-text)" /> Recent Password Reset Links
        </h4>
        <button type="button" className="btn-secondary btn-sm" onClick={loadResets} disabled={loading}>
          <RefreshCw size={12} /> Refresh
        </button>
      </div>

      {error && (
        <div className="alert-box error" role="alert" style={{ marginBottom: '8px', fontSize: '0.8rem', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
          <span>{error}</span>
          <button type="button" className="btn-secondary btn-sm" onClick={loadResets} disabled={loading}>
            Retry
          </button>
        </div>
      )}

      {loading ? (
        <div style={{ fontSize: '0.82rem', color: 'var(--text-muted)', display: 'flex', alignItems: 'center', gap: '6px' }}>
          <Loader2 size={14} className="admin-spin" /> Loading reset history...
        </div>
      ) : resets.length === 0 ? (
        <p style={{ margin: 0, fontSize: '0.82rem', color: 'var(--text-muted)' }}>
          No password reset links have been generated yet.
        </p>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
          {resets.map((r) => (
            <div
              key={r._id}
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                flexWrap: 'wrap',
                gap: '8px',
                padding: '8px 10px',
                border: '1px solid var(--border)',
                borderRadius: '8px',
                fontSize: '0.82rem'
              }}
            >
              <div>
                <strong>{r.userName}</strong>{' '}
                {r.userEmail && <span style={{ color: 'var(--text-muted)' }}>({r.userEmail})</span>}
                <div style={{ color: 'var(--text-muted)', fontSize: '0.75rem' }}>
                  Created {new Date(r.createdAt).toLocaleString()} · Expires {new Date(r.expiresAt).toLocaleString()}
                </div>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                <span
                  className={`admin-pill ${
                    r.status === 'active'
                      ? 'info'
                      : r.status === 'used'
                        ? 'success'
                        : r.status === 'revoked'
                          ? 'danger'
                          : r.status === 'expired'
                            ? 'warn'
                            : ''
                  }`}
                  style={{ textTransform: 'capitalize' }}
                >
                  {r.status}
                </span>
                {r.status === 'active' && (
                  <button
                    type="button"
                    className="btn-secondary btn-sm btn-danger-outline"
                    disabled={busyId === r._id}
                    aria-label={`Revoke reset link for ${r.userName || 'user'}`}
                    onClick={() => handleRevoke(r)}
                  >
                    <Ban size={12} /> Revoke
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

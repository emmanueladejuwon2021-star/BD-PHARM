import React, { useState, useEffect } from 'react';
import {
  ShieldCheck,
  AlertCircle,
  UploadCloud,
  CheckCircle2,
  XCircle,
  Clock,
  FileText,
  RefreshCw,
  Users
} from 'lucide-react';
import {
  submitVerification,
  getVerificationStatus,
  listVerificationRequests,
  reviewVerificationRequest
} from '../api/verification';
import { processProofDocumentFile, processStudentPhotoFile } from '../utils/fileUpload';

const ACCEPTABLE_DOC_TYPES = [
  'Faculty ID Card',
  'UNILAG Student ID Card',
  'Course Registration Form (Duly Signed)',
  'Docket / Exam Slip'
];

export default function VerificationSection({ user, token, onStatusUpdated }) {
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [statusData, setStatusData] = useState(null);
  const [error, setError] = useState(null);
  const [successMsg, setSuccessMsg] = useState(null);

  // Form states
  const [documentType, setDocumentType] = useState(ACCEPTABLE_DOC_TYPES[0]);
  const [selectedFile, setSelectedFile] = useState(null);
  const [fileDataUrl, setFileDataUrl] = useState('');
  const [studentPhotoFile, setStudentPhotoFile] = useState(null);
  const [studentPhotoUrl, setStudentPhotoUrl] = useState('');

  // Admin Queue states
  const [activeTab, setActiveTab] = useState('status'); // 'status' or 'admin'
  const [adminRequests, setAdminRequests] = useState([]);
  const [adminLoading, setAdminLoading] = useState(false);
  const [reviewingId, setReviewingId] = useState('');
  const [rejectingId, setRejectingId] = useState(null);
  const [rejectionReason, setRejectionReason] = useState('');

  const isAdminOrMod = user && ['admin', 'moderator', 'pans_exec'].includes(user.role);

  const loadStatus = async () => {
    if (!token) return;
    try {
      setLoading(true);
      setError(null);
      const data = await getVerificationStatus(token);
      setStatusData(data);
      if (onStatusUpdated && data.verificationStatus !== user?.verificationStatus) {
        onStatusUpdated(data.verificationStatus);
      }
    } catch (err) {
      setStatusData({
        verificationStatus: user?.verificationStatus || 'unverified',
        currentRequest: null
      });
      setError(err.message || 'Failed to load verification status.');
    } finally {
      setLoading(false);
    }
  };

  const loadAdminRequests = async () => {
    if (!isAdminOrMod || !token) return;
    try {
      setAdminLoading(true);
      const data = await listVerificationRequests(token, { status: 'pending' });
      setAdminRequests(data.requests || []);
    } catch (err) {
      setAdminRequests([]);
      setError(err.message || 'Failed to load verification requests.');
    } finally {
      setAdminLoading(false);
    }
  };

  useEffect(() => {
    if (token) {
      loadStatus();
      if (isAdminOrMod) {
        loadAdminRequests();
      }
    }
  }, [token]);

  const handleFileChange = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const processed = await processProofDocumentFile(file);
      setSelectedFile({ name: processed.fileName, size: processed.fileSize });
      setFileDataUrl(processed.dataUrl);
      setError(null);
    } catch (err) {
      setError(err.message || 'Failed to read file. Please select a valid image or PDF under 3 MB.');
    }
  };

  const handleStudentPhotoChange = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const processed = await processStudentPhotoFile(file);
      setStudentPhotoFile({ name: processed.fileName, size: processed.fileSize });
      setStudentPhotoUrl(processed.dataUrl);
      setError(null);
    } catch (err) {
      setError(err.message || 'Failed to read photo. Please select a JPG, PNG, or WebP under 2 MB.');
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!fileDataUrl) {
      setError('Please upload an image or PDF scan of your verification document.');
      return;
    }
    if (!studentPhotoUrl) {
      setError('Please upload a clear photo of yourself so admins can verify your identity.');
      return;
    }

    try {
      setSubmitting(true);
      setError(null);
      setSuccessMsg(null);

      const res = await submitVerification(token, {
        documentType,
        documentUrl: fileDataUrl,
        fileName: selectedFile ? selectedFile.name : 'document',
        fileSize: selectedFile ? selectedFile.size : 0,
        studentPhotoUrl,
        studentPhotoName: studentPhotoFile ? studentPhotoFile.name : 'student_photo'
      });

      setSuccessMsg(res.message);
      setSelectedFile(null);
      setFileDataUrl('');
      setStudentPhotoFile(null);
      setStudentPhotoUrl('');
      await loadStatus();
      if (isAdminOrMod) {
        await loadAdminRequests();
      }
    } catch (err) {
      setError(err.message || 'Failed to submit verification document.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleReview = async (requestId, action) => {
    if (reviewingId === requestId) return;
    setReviewingId(requestId);
    try {
      setError(null);
      if (action === 'reject' && !rejectionReason.trim()) {
        setError('Please provide a reason for rejecting the verification request.');
        return;
      }

      await reviewVerificationRequest(token, requestId, {
        action,
        rejectionReason: action === 'reject' ? rejectionReason.trim() : undefined
      });

      setRejectingId(null);
      setRejectionReason('');
      await loadAdminRequests();
      await loadStatus();
    } catch (err) {
      setError(err.message || 'Failed to review verification request.');
    } finally {
      setReviewingId('');
    }
  };

  const currentStatus = statusData ? statusData.verificationStatus : (user?.verificationStatus || 'unverified');
  const currentReq = statusData ? statusData.currentRequest : null;

  return (
    <div className="verification-card" data-testid="verification-section" style={{ marginBottom: 0 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '14px', flexWrap: 'wrap', gap: '10px' }}>
        <div>
          <h3 style={{ fontSize: '16px', fontWeight: 700, display: 'flex', alignItems: 'center', gap: '8px', color: 'var(--text-main)' }}>
            <ShieldCheck size={18} color="var(--primary-text)" />
            Student Verification
          </h3>
          <p style={{ fontSize: '12px', color: 'var(--text-muted)', marginTop: '2px' }}>
            Strict community boundary: Only verified 200L–600L Pharmacy students can access vault materials and discussions.
          </p>
        </div>

        {isAdminOrMod ? (
          <div className="auth-tabs" style={{ marginBottom: 0 }}>
            <button
              type="button"
              onClick={() => setActiveTab('status')}
              className={`auth-tab-btn ${activeTab === 'status' ? 'active' : ''}`}
              style={{ whiteSpace: 'nowrap' }}
            >
              My Verification
            </button>
            <button
              type="button"
              onClick={() => {
                setActiveTab('admin');
                loadAdminRequests();
              }}
              className={`auth-tab-btn ${activeTab === 'admin' ? 'active' : ''}`}
              style={{ whiteSpace: 'nowrap' }}
              data-testid="admin-tab-btn"
            >
              Review Queue ({adminRequests.length})
            </button>
          </div>
        ) : null}
      </div>

      {error ? (
        <div className="alert-box error" data-testid="verification-error">
          <AlertCircle size={16} />
          <span>{error}</span>
        </div>
      ) : null}

      {successMsg ? (
        <div className="alert-box success">
          <CheckCircle2 size={16} />
          <span>{successMsg}</span>
        </div>
      ) : null}

      {activeTab === 'status' ? (
        <div>
          {/* Status Banner */}
          <div
            className={`verification-status-banner ${currentStatus}`}
            data-testid="verification-status-banner"
            style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '10px' }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px', minWidth: 0 }}>
              {currentStatus === 'verified' && <CheckCircle2 size={20} color="var(--success-text)" style={{ flexShrink: 0 }} />}
              {currentStatus === 'pending' && <Clock size={20} color="var(--secondary)" style={{ flexShrink: 0 }} />}
              {currentStatus === 'rejected' && <XCircle size={20} color="var(--error-text)" style={{ flexShrink: 0 }} />}
              {currentStatus === 'unverified' && <AlertCircle size={20} color="var(--accent)" style={{ flexShrink: 0 }} />}
              <div style={{ minWidth: 0 }}>
                <strong>Status: {currentStatus.toUpperCase()}</strong>
                <div style={{ fontSize: '11.5px', marginTop: '2px' }}>
                  {currentStatus === 'verified' && 'Account verified. Full community access is active.'}
                  {currentStatus === 'pending' && 'Your document is currently under review by the verification team.'}
                  {currentStatus === 'rejected' && 'Your previous document was not approved. Review feedback and resubmit.'}
                  {currentStatus === 'unverified' && 'Submit an acceptable Faculty of Pharmacy credential to unlock full access.'}
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={loadStatus}
              disabled={loading}
              style={{ color: 'inherit', padding: '6px', flexShrink: 0, borderRadius: '8px' }}
              title="Refresh Status"
              aria-label="Refresh verification status"
            >
              <RefreshCw size={14} className={loading ? 'spin' : ''} />
            </button>
          </div>

          {/* Rejection Details */}
          {currentStatus === 'rejected' && currentReq && currentReq.rejectionReason ? (
            <div className="alert-box error" style={{ marginBottom: '16px' }} data-testid="rejection-reason-box">
              <strong>Admin Feedback:</strong> {currentReq.rejectionReason}
            </div>
          ) : null}

          {/* Pending Details */}
          {currentStatus === 'pending' && currentReq ? (
            <div style={{ background: 'var(--surface-muted)', border: '1px solid var(--border)', borderRadius: '8px', padding: '14px', fontSize: '12px' }}>
              <p><strong>Submitted Document:</strong> {currentReq.documentType}</p>
              <p><strong>File Name:</strong> {currentReq.fileName}</p>
              <p><strong>Submitted At:</strong> {new Date(currentReq.createdAt).toLocaleString()}</p>
              <p style={{ marginTop: '8px', color: 'var(--text-muted)' }}>
                Please allow 24 hours for student verification. Once approved, your badge will automatically turn to Verified.
              </p>
            </div>
          ) : null}

          {/* Submission Form (When Unverified or Rejected) */}
          {(currentStatus === 'unverified' || currentStatus === 'rejected') ? (
            <form onSubmit={handleSubmit} className="auth-form" style={{ marginTop: '16px' }} data-testid="verification-form">
              <div className="form-group">
                <label htmlFor="verification-doc-type">Verification Document Type</label>
                <select
                  id="verification-doc-type"
                  value={documentType}
                  onChange={(e) => setDocumentType(e.target.value)}
                  disabled={submitting}
                  data-testid="doc-type-select"
                >
                  {ACCEPTABLE_DOC_TYPES.map((type) => (
                    <option key={type} value={type}>
                      {type}
                    </option>
                  ))}
                </select>
              </div>

              <div className="form-group">
                <label htmlFor="verification-file-input">Upload Document (ID Card, Signed Course Form, or Docket)</label>
                <label
                  htmlFor="verification-file-input"
                  className="verification-upload-area"
                  style={{ display: 'block', cursor: 'pointer' }}
                >
                  <UploadCloud size={24} color="var(--primary-text)" style={{ margin: '0 auto 6px' }} />
                  <p style={{ fontSize: '12px', fontWeight: 600 }}>Click to browse or upload file</p>
                  <p style={{ fontSize: '11px', color: 'var(--text-muted)' }}>JPG, PNG, WebP, or PDF up to 3MB</p>
                  <input
                    id="verification-file-input"
                    type="file"
                    accept="image/png, image/jpeg, image/webp, application/pdf"
                    onChange={handleFileChange}
                    style={{ display: 'none' }}
                    data-testid="file-upload-input"
                  />
                </label>

                {selectedFile ? (
                  <div className="file-preview-card" data-testid="selected-file-preview">
                    <span style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                      <FileText size={14} color="var(--primary-text)" />
                      <strong>{selectedFile.name}</strong> ({(selectedFile.size / 1024).toFixed(1)} KB)
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedFile(null);
                        setFileDataUrl('');
                      }}
                      style={{ color: 'var(--error-text)', fontSize: '11px', fontWeight: 600 }}
                    >
                      Remove
                    </button>
                  </div>
                ) : null}
              </div>

              <div className="form-group">
                <label htmlFor="verification-photo-input">Clear Photo of Yourself (Required for ID Match)</label>
                <label
                  htmlFor="verification-photo-input"
                  className="verification-upload-area"
                  style={{ display: 'block', cursor: 'pointer' }}
                >
                  <UploadCloud size={24} color="var(--primary-text)" style={{ margin: '0 auto 6px' }} />
                  <p style={{ fontSize: '12px', fontWeight: 600 }}>Click to upload a selfie or passport photo</p>
                  <p style={{ fontSize: '11px', color: 'var(--text-muted)' }}>JPG, PNG, or WebP up to 2MB</p>
                  <input
                    id="verification-photo-input"
                    type="file"
                    accept="image/png, image/jpeg, image/webp"
                    onChange={handleStudentPhotoChange}
                    style={{ display: 'none' }}
                    data-testid="student-photo-upload-input"
                  />
                </label>

                {studentPhotoFile ? (
                  <div className="file-preview-card" data-testid="selected-photo-preview">
                    <span style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                      {studentPhotoUrl && (
                        <img
                          src={studentPhotoUrl}
                          alt="Selected student selfie preview"
                          style={{ width: '28px', height: '28px', borderRadius: '6px', objectFit: 'cover' }}
                        />
                      )}
                      <strong>{studentPhotoFile.name}</strong> ({(studentPhotoFile.size / 1024).toFixed(1)} KB)
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setStudentPhotoFile(null);
                        setStudentPhotoUrl('');
                      }}
                      style={{ color: 'var(--error-text)', fontSize: '11px', fontWeight: 600 }}
                    >
                      Remove
                    </button>
                  </div>
                ) : null}
              </div>

              <button
                type="submit"
                className="submit-button"
                disabled={submitting || !fileDataUrl || !studentPhotoUrl}
                data-testid="submit-verification-btn"
              >
                {submitting ? 'Submitting Verification...' : 'Submit Verification Document'}
              </button>
            </form>
          ) : null}
        </div>
      ) : (
        /* Admin Review Queue Tab */
        <div data-testid="admin-queue-view">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px' }}>
            <span style={{ fontSize: '13px', fontWeight: 600 }}>
              Pending Student Verifications ({adminRequests.length})
            </span>
            <button type="button" onClick={loadAdminRequests} disabled={adminLoading} className="auth-tab-btn" style={{ padding: '3px 8px' }}>
              <RefreshCw size={12} className={adminLoading ? 'spin' : ''} /> Refresh
            </button>
          </div>

          {adminRequests.length === 0 ? (
            <div style={{ textAlign: 'center', padding: '24px', color: 'var(--text-muted)', fontSize: '13px' }}>
              No pending verification requests in the queue.
            </div>
          ) : (
            <div className="verification-table-wrap">
              <table className="verification-table" data-testid="admin-requests-table">
                <thead>
                  <tr>
                    <th>Student Name</th>
                    <th>Matric No</th>
                    <th>Level</th>
                    <th>Document</th>
                    <th>Submitted</th>
                    <th>Action</th>
                  </tr>
                </thead>
                <tbody>
                  {adminRequests.map((req) => (
                    <tr key={req._id}>
                      <td><strong>{req.fullName}</strong></td>
                      <td>{req.matricNumber}</td>
                      <td>{req.level}</td>
                      <td>{req.documentType}</td>
                      <td>{new Date(req.createdAt).toLocaleDateString()}</td>
                      <td>
                        <div style={{ display: 'flex', gap: '6px' }}>
                          <button
                            type="button"
                            className="btn-approve"
                            disabled={reviewingId === req._id}
                            onClick={() => handleReview(req._id, 'approve')}
                            data-testid={`approve-btn-${req._id}`}
                          >
                            Approve
                          </button>
                          <button
                            type="button"
                            className="btn-reject"
                            disabled={reviewingId === req._id}
                            onClick={() => {
                              setRejectingId((prev) => (prev === req._id ? null : req._id));
                              setRejectionReason('');
                            }}
                            data-testid={`reject-btn-${req._id}`}
                          >
                            Reject
                          </button>
                        </div>

                        {rejectingId === req._id ? (
                          <div style={{ marginTop: '8px', display: 'flex', gap: '4px' }}>
                            <input
                              type="text"
                              placeholder="Rejection reason..."
                              value={rejectionReason}
                              onChange={(e) => setRejectionReason(e.target.value)}
                              aria-label="Rejection reason"
                              style={{ fontSize: '11px', padding: '4px 6px', border: '1px solid var(--border)', background: 'var(--input-bg)', color: 'var(--text-main)', borderRadius: '4px', flex: 1 }}
                              data-testid="rejection-reason-input"
                            />
                            <button
                              type="button"
                              disabled={reviewingId === req._id}
                              onClick={() => handleReview(req._id, 'reject')}
                              style={{ background: 'var(--danger)', color: '#fff', fontSize: '10px', padding: '4px 8px', borderRadius: '4px' }}
                              data-testid="confirm-reject-btn"
                            >
                              Confirm
                            </button>
                          </div>
                        ) : null}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

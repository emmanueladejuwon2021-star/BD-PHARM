import React, { useEffect, useState, useRef } from 'react';
import {
  BarChart3,
  MessageCircleQuestion,
  Trophy,
  Star,
  Camera,
  Plus,
  X,
  Trash2,
  Heart,
  Crown,
  Send,
  AlertCircle,
  Loader2,
  ChevronDown
} from 'lucide-react';
import {
  fetchPolls,
  createPoll,
  votePoll,
  deletePoll,
  fetchQuestions,
  createQuestion,
  answerQuestion,
  deleteQuestion,
  fetchClassBattle,
  fetchReviews,
  createReview,
  deleteReview,
  fetchMoments,
  createMoment,
  toggleLikeMoment,
  deleteMoment
} from '../api/engagement';

const CORE_TABS = [
  { id: 'polls', label: 'Polls', icon: BarChart3, description: 'Quick faculty votes and pulse checks' },
  { id: 'qa', label: 'Ask a Senior', icon: MessageCircleQuestion, description: 'Named or anonymous advice from seniors' },
  { id: 'battle', label: 'Class Battle', icon: Trophy, description: 'Monthly 200L–600L points scoreboard' }
];

const EXTRA_TABS = [
  { id: 'reviews', label: 'Reviews', icon: Star, description: 'Tips on SIWES, hostels, food & study spots' },
  { id: 'moments', label: 'Moments', icon: Camera, description: 'Lab days, PANS events & campus snapshots' }
];

const ALL_TABS = [...CORE_TABS, ...EXTRA_TABS];

const REVIEW_CATS = ['All', 'SIWES', 'Hostel', 'Food Spot', 'Reading Room', 'Lab / Clinic', 'Other'];
const MOMENT_TAGS = ['All', 'PANS Event', 'Lab Day', 'White Coat', 'Pharmacy Week', 'Study Squad', 'Campus Life'];
const QA_TOPICS = ['General Advice', 'Exams & Reading', 'Practicals', 'SIWES', 'Student Life'];
const POLL_DURATIONS = [
  { days: 1, label: '1 day' },
  { days: 3, label: '3 days' },
  { days: 7, label: '7 days' },
  { days: 14, label: '2 weeks' },
  { days: 30, label: '1 month' }
];

function formatShortTime(val) {
  if (!val) return '';
  const d = new Date(val);
  if (Number.isNaN(d.getTime())) return '';
  const mins = Math.max(1, Math.floor((Date.now() - d.getTime()) / 60000));
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  return d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
}

export default function CommunityHub({ user, token, initialTab = 'polls' }) {
  const [tab, setTab] = useState(initialTab);
  const [showMoreSpaces, setShowMoreSpaces] = useState(() =>
    EXTRA_TABS.some((t) => t.id === initialTab)
  );
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [modalError, setModalError] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [busyIds, setBusyIds] = useState(() => new Set());
  const requestIdRef = useRef(0);

  // Tab states
  const [polls, setPolls] = useState([]);
  const [questions, setQuestions] = useState([]);
  const [battle, setBattle] = useState({ monthLabel: '', standings: [], monthlyCrown: null });
  const [reviews, setReviews] = useState([]);
  const [reviewCat, setReviewCat] = useState('All');
  const [moments, setMoments] = useState([]);
  const [momentTag, setMomentTag] = useState('All');

  // Inline Q&A reply state
  const [replyDrafts, setReplyDrafts] = useState({});
  const [replyOpenId, setReplyOpenId] = useState(null);

  // Modal forms
  const [pollForm, setPollForm] = useState({ question: '', options: ['', ''], durationDays: 7 });
  const [qaForm, setQaForm] = useState({ question: '', topic: 'General Advice', isAnonymous: true });
  const [reviewForm, setReviewForm] = useState({ placeName: '', category: 'SIWES', rating: 5, tip: '' });
  const [momentForm, setMomentForm] = useState({ caption: '', imageUrl: '', tag: 'Campus Life' });
  const momentFileRef = useRef(null);

  const markBusy = (key, on) => {
    setBusyIds((prev) => {
      const next = new Set(prev);
      if (on) next.add(key);
      else next.delete(key);
      return next;
    });
  };

  const closeModal = () => {
    setModalOpen(false);
    setModalError('');
  };

  const loadActiveTab = async (targetTab = tab) => {
    if (!token) return;
    const reqId = ++requestIdRef.current;
    setLoading(true);
    setError('');
    try {
      if (targetTab === 'polls') {
        const res = await fetchPolls(token);
        if (reqId !== requestIdRef.current) return;
        setPolls(res.polls || []);
      } else if (targetTab === 'qa') {
        const res = await fetchQuestions(token);
        if (reqId !== requestIdRef.current) return;
        setQuestions(res.questions || []);
      } else if (targetTab === 'battle') {
        const res = await fetchClassBattle(token);
        if (reqId !== requestIdRef.current) return;
        setBattle({
          monthLabel: res.monthLabel || '',
          standings: res.standings || [],
          monthlyCrown: res.monthlyCrown || null
        });
      } else if (targetTab === 'reviews') {
        const res = await fetchReviews(token, reviewCat);
        if (reqId !== requestIdRef.current) return;
        setReviews(res.reviews || []);
      } else if (targetTab === 'moments') {
        const res = await fetchMoments(token, momentTag);
        if (reqId !== requestIdRef.current) return;
        setMoments(res.moments || []);
      }
    } catch (err) {
      if (reqId !== requestIdRef.current) return;
      setError(err.message || 'Could not load content.');
    } finally {
      if (reqId === requestIdRef.current) setLoading(false);
    }
  };

  useEffect(() => {
    loadActiveTab(tab);
  }, [token, tab, reviewCat, momentTag]);

  const handleVote = async (pollId, optionId) => {
    const busyKey = `vote:${pollId}`;
    if (busyIds.has(busyKey)) return;
    markBusy(busyKey, true);
    setError('');
    try {
      const res = await votePoll(token, pollId, optionId);
      setPolls((prev) =>
        prev.map((p) =>
          p._id === pollId
            ? { ...p, myVoteOptionId: res.myVoteOptionId, totalVotes: res.totalVotes, options: res.options }
            : p
        )
      );
    } catch (err) {
      setError(err.message || 'Could not save your vote. Please try again.');
    } finally {
      markBusy(busyKey, false);
    }
  };

  const handleDeletePoll = async (pollId) => {
    const busyKey = `del_poll:${pollId}`;
    if (busyIds.has(busyKey)) return;
    markBusy(busyKey, true);
    setError('');
    try {
      await deletePoll(token, pollId);
      setPolls((prev) => prev.filter((p) => p._id !== pollId));
    } catch (err) {
      setError(err.message || 'Could not delete poll. Please try again.');
    } finally {
      markBusy(busyKey, false);
    }
  };

  const handleDeleteQuestion = async (qId) => {
    const busyKey = `del_qa:${qId}`;
    if (busyIds.has(busyKey)) return;
    markBusy(busyKey, true);
    setError('');
    try {
      await deleteQuestion(token, qId);
      setQuestions((prev) => prev.filter((item) => item._id !== qId));
    } catch (err) {
      setError(err.message || 'Could not delete question. Please try again.');
    } finally {
      markBusy(busyKey, false);
    }
  };

  const handleDeleteReview = async (id) => {
    const busyKey = `del_rev:${id}`;
    if (busyIds.has(busyKey)) return;
    markBusy(busyKey, true);
    setError('');
    try {
      await deleteReview(token, id);
      setReviews((prev) => prev.filter((item) => item._id !== id));
    } catch (err) {
      setError(err.message || 'Could not delete review. Please try again.');
    } finally {
      markBusy(busyKey, false);
    }
  };

  const handleDeleteMoment = async (id) => {
    const busyKey = `del_mom:${id}`;
    if (busyIds.has(busyKey)) return;
    markBusy(busyKey, true);
    setError('');
    try {
      await deleteMoment(token, id);
      setMoments((prev) => prev.filter((item) => item._id !== id));
    } catch (err) {
      setError(err.message || 'Could not delete photo. Please try again.');
    } finally {
      markBusy(busyKey, false);
    }
  };

  const handleCreateSubmit = async (e) => {
    e.preventDefault();
    setModalError('');

    if (tab === 'polls') {
      const cleaned = pollForm.options.map((o) => o.trim()).filter(Boolean);
      const uniqueLower = new Set(cleaned.map((o) => o.toLowerCase()));
      if (cleaned.length < 2) {
        setModalError('Please add at least 2 poll options.');
        return;
      }
      if (uniqueLower.size !== cleaned.length) {
        setModalError('Each poll option must be different.');
        return;
      }
    }

    if (tab === 'moments' && !momentForm.imageUrl) {
      setModalError('Please pick a photo before posting.');
      return;
    }

    setSubmitting(true);
    try {
      if (tab === 'polls') {
        await createPoll(token, {
          question: pollForm.question,
          options: pollForm.options.map((o) => o.trim()).filter(Boolean),
          durationDays: pollForm.durationDays
        });
        setPollForm({ question: '', options: ['', ''], durationDays: 7 });
      } else if (tab === 'qa') {
        await createQuestion(token, qaForm);
        setQaForm({ question: '', topic: 'General Advice', isAnonymous: true });
      } else if (tab === 'reviews') {
        await createReview(token, reviewForm);
        setReviewForm({ placeName: '', category: 'SIWES', rating: 5, tip: '' });
      } else if (tab === 'moments') {
        await createMoment(token, momentForm);
        setMomentForm({ caption: '', imageUrl: '', tag: 'Campus Life' });
        if (momentFileRef.current) momentFileRef.current.value = '';
      }
      closeModal();
      await loadActiveTab(tab);
    } catch (err) {
      setModalError(err.message || 'Could not post right now. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleMomentFile = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setModalError('');
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      setModalError('Please pick a JPG, PNG, or WebP photo.');
      e.target.value = '';
      return;
    }
    if (file.size > 1.5 * 1024 * 1024) {
      setModalError('Please keep the photo under 1.5 MB.');
      e.target.value = '';
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const result = String(reader.result || '');
      if (result.length > 2 * 1024 * 1024) {
        setModalError('Image is too large after encoding. Please pick a smaller photo.');
        return;
      }
      setModalError('');
      setMomentForm((prev) => ({ ...prev, imageUrl: result }));
    };
    reader.onerror = () => {
      setModalError('Could not read the selected photo. Please try another file.');
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const clearMomentPhoto = () => {
    setMomentForm((prev) => ({ ...prev, imageUrl: '' }));
    if (momentFileRef.current) momentFileRef.current.value = '';
  };

  const handleAnswerSubmit = async (qId) => {
    const text = String(replyDrafts[qId] || '').trim();
    if (!text) return;
    const busyKey = `ans:${qId}`;
    if (busyIds.has(busyKey)) return;
    markBusy(busyKey, true);
    setError('');
    try {
      const res = await answerQuestion(token, qId, text);
      if (res?.answer) {
        setQuestions((prev) =>
          prev.map((q) => (q._id === qId ? { ...q, answers: [...(Array.isArray(q.answers) ? q.answers : []), res.answer] } : q))
        );
      }
      setReplyDrafts((prev) => ({ ...prev, [qId]: '' }));
      setReplyOpenId(null);
    } catch (err) {
      setError(err.message || 'Could not post your answer. Please try again.');
    } finally {
      markBusy(busyKey, false);
    }
  };

  const handleLikeMoment = async (id) => {
    const busyKey = `like:${id}`;
    if (busyIds.has(busyKey)) return;
    markBusy(busyKey, true);
    setError('');
    try {
      const res = await toggleLikeMoment(token, id);
      setMoments((prev) =>
        prev.map((m) => (m._id === id ? { ...m, hasLiked: res.hasLiked, likesCount: res.likesCount } : m))
      );
    } catch (err) {
      setError(err.message || 'Could not update like. Please try again.');
    } finally {
      markBusy(busyKey, false);
    }
  };

  const maxBattlePts = Math.max(
    1,
    ...battle.standings.map((s) => Math.max(s.monthPoints || 0, s.allTimePoints || 0))
  );

  const ctaLabel =
    tab === 'polls'
      ? 'New Poll'
      : tab === 'qa'
      ? 'Ask'
      : tab === 'reviews'
      ? 'Review'
      : tab === 'moments'
      ? 'Share'
      : null;

  const activeTabMeta = ALL_TABS.find((t) => t.id === tab) || CORE_TABS[0];
  const isExtraTabActive = EXTRA_TABS.some((t) => t.id === tab);

  return (
    <div className="hub-shell" data-testid="community-hub">
      {/* Compact Curated Header */}
      <div className="card" style={{ padding: '14px 16px', marginBottom: '10px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '10px', marginBottom: '12px' }}>
          <div style={{ minWidth: 0 }}>
            <h2 className="card-title" style={{ margin: 0, fontSize: '1.12rem' }}>Community Hub</h2>
            <p style={{ margin: '2px 0 0', fontSize: '12px', color: 'var(--text-muted)' }}>
              {activeTabMeta.description}
            </p>
          </div>
          {ctaLabel && (
            <button
              type="button"
              className="btn-primary btn-sm"
              onClick={() => {
                setError('');
                setModalError('');
                setModalOpen(true);
              }}
              style={{ borderRadius: '999px', padding: '7px 14px', whiteSpace: 'nowrap', flexShrink: 0 }}
              data-testid="hub-create-btn"
            >
              <Plus size={14} /> {ctaLabel}
            </button>
          )}
        </div>

        {/* Core 3 spaces fit cleanly on one row without horizontal scrolling */}
        <div className="hub-tabs-bar" role="tablist" aria-label="Core Community Hub spaces">
          {CORE_TABS.map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={tab === id}
              className={`hub-tab-btn ${tab === id ? 'active' : ''}`}
              onClick={() => {
                setError('');
                setTab(id);
              }}
              data-testid={`hub-tab-${id}`}
            >
              <Icon size={13} />
              <span>{label}</span>
            </button>
          ))}
          <button
            type="button"
            className={`hub-tab-btn hub-tab-more ${isExtraTabActive ? 'active' : ''}`}
            aria-expanded={showMoreSpaces}
            aria-controls="hub-extra-spaces"
            onClick={() => setShowMoreSpaces((prev) => !prev)}
            data-testid="hub-tab-more"
          >
            <span>{isExtraTabActive ? activeTabMeta.label : 'More'}</span>
            <ChevronDown
              size={13}
              style={{
                transform: showMoreSpaces ? 'rotate(180deg)' : 'none',
                transition: 'transform 0.18s ease'
              }}
            />
          </button>
        </div>

        {showMoreSpaces && (
          <div
            id="hub-extra-spaces"
            className="hub-extra-bar"
            role="tablist"
            aria-label="Campus life spaces"
          >
            <span className="hub-extra-label">Campus life</span>
            {EXTRA_TABS.map(({ id, label, icon: Icon }) => (
              <button
                key={id}
                type="button"
                role="tab"
                aria-selected={tab === id}
                className={`hub-extra-pill ${tab === id ? 'active' : ''}`}
                onClick={() => {
                  setError('');
                  setTab(id);
                }}
                data-testid={`hub-tab-${id}`}
              >
                <Icon size={12} />
                <span>{label}</span>
              </button>
            ))}
          </div>
        )}
      </div>

      {error && (
        <div className="alert-box error" style={{ marginBottom: '10px', fontSize: '12.5px' }}>
          <AlertCircle size={14} style={{ flexShrink: 0 }} />
          <span>{error}</span>
        </div>
      )}

      {loading ? (
        <div className="card" style={{ textAlign: 'center', padding: '32px', color: 'var(--text-muted)' }}>
          <Loader2 size={20} className="spin" style={{ marginBottom: '6px' }} />
          <div style={{ fontSize: '13px' }}>Loading...</div>
        </div>
      ) : (
        <>
          {/* 1. POLLS */}
          {tab === 'polls' && (
            <div className="hub-stack">
              {polls.length === 0 ? (
                <div className="card hub-empty">
                  <BarChart3 size={28} color="var(--text-muted)" />
                  <strong>No polls yet</strong>
                  <span>Tap &ldquo;New Poll&rdquo; to start a quick faculty vote.</span>
                </div>
              ) : (
                polls.map((poll) => (
                  <div key={poll._id} className="card hub-card" data-testid={`poll-card-${poll._id}`}>
                    <div className="hub-card-head">
                      <span className="hub-meta-line">
                        <strong>{poll.author?.fullName || 'Pharmacy Student'}</strong>
                        {poll.author?.level ? ` · ${poll.author.level}` : ''}
                        {poll.createdAt ? ` · ${formatShortTime(poll.createdAt)}` : ''}
                      </span>
                      {poll.canDelete && (
                        <button
                          type="button"
                          className="hub-icon-btn"
                          aria-label="Delete poll"
                          disabled={busyIds.has(`del_poll:${poll._id}`)}
                          onClick={() => handleDeletePoll(poll._id)}
                        >
                          <Trash2 size={13} />
                        </button>
                      )}
                    </div>
                    <h3 className="hub-card-title">{poll.question}</h3>
                    <div className="hub-poll-options">
                      {poll.options.map((opt) => {
                        const pct = poll.totalVotes > 0 ? Math.round((opt.votes / poll.totalVotes) * 100) : 0;
                        const selected = poll.myVoteOptionId === opt.id;
                        return (
                          <button
                            key={opt.id}
                            type="button"
                            className={`hub-poll-opt ${selected ? 'selected' : ''}`}
                            disabled={poll.isExpired || busyIds.has(`vote:${poll._id}`)}
                            onClick={() => handleVote(poll._id, opt.id)}
                          >
                            <span className="hub-poll-fill" style={{ width: `${poll.myVoteOptionId || poll.isExpired ? pct : 0}%` }} />
                            <span className="hub-poll-label">{opt.text}</span>
                            {(poll.myVoteOptionId || poll.isExpired) && (
                              <span className="hub-poll-pct">{pct}%</span>
                            )}
                          </button>
                        );
                      })}
                    </div>
                    <div className="hub-card-foot">
                      <span>{poll.totalVotes} vote{poll.totalVotes === 1 ? '' : 's'}</span>
                      <span>{poll.isExpired ? 'Ended' : poll.targetLevel}</span>
                    </div>
                  </div>
                ))
              )}
            </div>
          )}

          {/* 2. ASK A SENIOR Q&A */}
          {tab === 'qa' && (
            <div className="hub-stack">
              {questions.length === 0 ? (
                <div className="card hub-empty">
                  <MessageCircleQuestion size={28} color="var(--text-muted)" />
                  <strong>No questions yet</strong>
                  <span>Ask anything about courses, practicals, or campus life - publicly or anonymously.</span>
                </div>
              ) : (
                questions.map((q) => (
                  <div key={q._id} className="card hub-card">
                    <div className="hub-card-head">
                      <span className="hub-meta-line">
                        <span className="hub-pill">{q.topic}</span>
                        <span>
                          {q.isAnonymous
                            ? q.isOwner
                              ? 'You (Anonymous)'
                              : q.author?.id
                              ? `${q.author.fullName}${q.author.level ? ` · ${q.author.level}` : ''}`
                              : 'Anonymous'
                            : `${q.author?.fullName || 'Pharmacy Student'}${q.author?.level ? ` · ${q.author.level}` : ''}`}
                          {q.createdAt ? ` · ${formatShortTime(q.createdAt)}` : ''}
                        </span>
                        {q.isAnonymous && q.isOwner && <span className="hub-pill subtle">Your question</span>}
                        {q.isAnonymous && !q.isOwner && q.author?.id && (
                          <span className="hub-pill subtle">Anonymous (staff view)</span>
                        )}
                      </span>
                      {q.canDelete && (
                        <button
                          type="button"
                          className="hub-icon-btn"
                          aria-label="Delete question"
                          disabled={busyIds.has(`del_qa:${q._id}`)}
                          onClick={() => handleDeleteQuestion(q._id)}
                        >
                          <Trash2 size={13} />
                        </button>
                      )}
                    </div>
                    <p className="hub-qa-text">{q.question}</p>

                    {q.answers.length > 0 && (
                      <div className="hub-answers">
                        {q.answers.map((a) => (
                          <div key={a.id} className="hub-answer-item">
                            <div className="hub-answer-head">
                              <strong>{a.author?.fullName || 'Pharmacy Student'}</strong>
                              {a.author?.level && <span className="hub-pill subtle">{a.author.level}</span>}
                              {a.createdAt && <span className="hub-time-subtle">{formatShortTime(a.createdAt)}</span>}
                            </div>
                            <p>{a.body}</p>
                          </div>
                        ))}
                      </div>
                    )}

                    {replyOpenId === q._id ? (
                      <div className="hub-reply-box">
                        <input
                          type="text"
                          placeholder="Share a helpful answer..."
                          value={replyDrafts[q._id] || ''}
                          onChange={(e) => setReplyDrafts((prev) => ({ ...prev, [q._id]: e.target.value }))}
                        />
                        <button
                          type="button"
                          className="btn-primary btn-sm"
                          disabled={busyIds.has(`ans:${q._id}`)}
                          onClick={() => handleAnswerSubmit(q._id)}
                        >
                          <Send size={13} />
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        className="hub-link-btn"
                        onClick={() => setReplyOpenId(q._id)}
                      >
                        Answer ({q.answers.length})
                      </button>
                    )}
                  </div>
                ))
              )}
            </div>
          )}

          {/* 3. CLASS BATTLE SCOREBOARD */}
          {tab === 'battle' && (
            <div className="hub-stack">
              {battle.monthlyCrown && (
                <div className="card hub-crown-card">
                  <Crown size={22} color="#d97706" />
                  <div>
                    <div className="hub-crown-label">Monthly Leader · {battle.monthLabel}</div>
                    <strong>{battle.monthlyCrown.user?.fullName || 'Pharmacy Student'}</strong>
                    <span className="hub-meta-line">
                      {battle.monthlyCrown.user?.level ? `${battle.monthlyCrown.user.level} · ` : ''}
                      {battle.monthlyCrown.points} pts this month
                    </span>
                  </div>
                </div>
              )}

              <div className="card hub-card">
                <h3 className="hub-card-title" style={{ marginBottom: '10px' }}>
                  Class Battle - {battle.monthLabel || 'Current Month'}
                </h3>
                <div className="hub-battle-list">
                  {battle.standings.map((row, idx) => {
                    const widthPct = Math.max(4, Math.round((row.monthPoints / maxBattlePts) * 100));
                    const isMine = user?.level === row.level;
                    return (
                      <div key={row.level} className={`hub-battle-row ${isMine ? 'mine' : ''}`}>
                        <div className="hub-battle-top">
                          <span>
                            <strong>#{idx + 1} {row.level}</strong>
                            {isMine && <span className="hub-pill">You</span>}
                          </span>
                          <span className="hub-meta-line">
                            <strong>{row.monthPoints} pts</strong> · {row.allTimePoints} all-time
                          </span>
                        </div>
                        <div className="hub-battle-track">
                          <div className="hub-battle-fill" style={{ width: `${row.monthPoints > 0 ? widthPct : 0}%` }} />
                        </div>
                      </div>
                    );
                  })}
                </div>
                <p style={{ margin: '10px 0 0', fontSize: '11.5px', color: 'var(--text-muted)' }}>
                  Every post, vote, answer, review, and shared moment adds points to your level automatically.
                </p>
              </div>
            </div>
          )}

          {/* 4. COMMUNITY REVIEWS */}
          {tab === 'reviews' && (
            <div className="hub-stack">
              <div className="hub-filter-pills">
                {REVIEW_CATS.map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    className={`hub-filter-pill ${reviewCat === cat ? 'active' : ''}`}
                    onClick={() => setReviewCat(cat)}
                  >
                    {cat}
                  </button>
                ))}
              </div>
              {reviews.length === 0 ? (
                <div className="card hub-empty">
                  <Star size={28} color="var(--text-muted)" />
                  <strong>No reviews yet</strong>
                  <span>Review a SIWES spot, hostel, food spot, or reading room to help others.</span>
                </div>
              ) : (
                reviews.map((r) => (
                  <div key={r._id} className="card hub-card">
                    <div className="hub-card-head">
                      <span className="hub-meta-line">
                        <span className="hub-pill">{r.category}</span>
                        {(() => {
                          const stars = Math.min(5, Math.max(0, Math.round(Number(r.rating) || 0)));
                          return <span aria-label={`${stars} out of 5 stars`}>{'★'.repeat(stars)}{'☆'.repeat(5 - stars)}</span>;
                        })()}
                      </span>
                      {r.canDelete && (
                        <button
                          type="button"
                          className="hub-icon-btn"
                          aria-label="Delete review"
                          disabled={busyIds.has(`del_rev:${r._id}`)}
                          onClick={() => handleDeleteReview(r._id)}
                        >
                          <Trash2 size={13} />
                        </button>
                      )}
                    </div>
                    <h3 className="hub-card-title">{r.placeName}</h3>
                    <p className="hub-qa-text">{r.tip}</p>
                    <div className="hub-card-foot">
                      <span>{r.author?.fullName || 'Pharmacy Student'}{r.author?.level ? ` · ${r.author.level}` : ''}</span>
                      <span>{formatShortTime(r.createdAt)}</span>
                    </div>
                  </div>
                ))
              )}
            </div>
          )}

          {/* 5. CAMPUS MOMENTS */}
          {tab === 'moments' && (
            <div className="hub-stack">
              <div className="hub-filter-pills">
                {MOMENT_TAGS.map((t) => (
                  <button
                    key={t}
                    type="button"
                    className={`hub-filter-pill ${momentTag === t ? 'active' : ''}`}
                    onClick={() => setMomentTag(t)}
                  >
                    {t}
                  </button>
                ))}
              </div>
              {moments.length === 0 ? (
                <div className="card hub-empty">
                  <Camera size={28} color="var(--text-muted)" />
                  <strong>No moments shared yet</strong>
                  <span>Post a photo from a PANS event, lab day, or Pharmacy Week.</span>
                </div>
              ) : (
                <div className="hub-moments-grid">
                  {moments.map((m) => (
                    <div key={m._id} className="card hub-moment-card">
                      <img src={m.imageUrl} alt={m.caption || m.tag} className="hub-moment-img" />
                      <div className="hub-moment-body">
                        <span className="hub-pill subtle">{m.tag}</span>
                        {m.caption && <p>{m.caption}</p>}
                        <div className="hub-moment-meta">
                          <span>{m.author?.fullName || 'Pharmacy Student'}{m.author?.level ? ` · ${m.author.level}` : ''}</span>
                          {m.createdAt && <span>{formatShortTime(m.createdAt)}</span>}
                        </div>
                        <div className="hub-card-foot" style={{ marginTop: 'auto' }}>
                          <button
                            type="button"
                            className={`hub-like-btn ${m.hasLiked ? 'liked' : ''}`}
                            disabled={busyIds.has(`like:${m._id}`)}
                            onClick={() => handleLikeMoment(m._id)}
                          >
                            <Heart size={13} fill={m.hasLiked ? 'currentColor' : 'none'} />
                            <span>{m.likesCount}</span>
                          </button>
                          {m.canDelete && (
                            <button
                              type="button"
                              className="hub-icon-btn"
                              aria-label="Delete moment"
                              disabled={busyIds.has(`del_mom:${m._id}`)}
                              onClick={() => handleDeleteMoment(m._id)}
                            >
                              <Trash2 size={13} />
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </>
      )}

      {/* Compact Creation Modal */}
      {modalOpen && (
        <div
          className="vault-modal-backdrop"
          role="dialog"
          aria-modal="true"
          onClick={closeModal}
        >
          <div className="vault-modal-card" style={{ maxWidth: '460px' }} onClick={(e) => e.stopPropagation()}>
            <div className="vault-modal-header">
              <h3 style={{ margin: 0, fontSize: '15px', fontWeight: 700, color: 'var(--primary-text)' }}>
                {tab === 'polls' && 'Create a Poll'}
                {tab === 'qa' && 'Ask a Senior'}
                {tab === 'reviews' && 'Share a Review'}
                {tab === 'moments' && 'Share a Moment'}
              </h3>
              <button type="button" className="btn-icon-close" onClick={closeModal} aria-label="Close">
                <X size={16} />
              </button>
            </div>

            <form onSubmit={handleCreateSubmit} style={{ display: 'flex', flexDirection: 'column', minHeight: 0 }}>
              <div className="vault-modal-body auth-form" style={{ gap: '11px' }}>
                {modalError && (
                  <div className="alert-box error hub-modal-error" role="alert">
                    <AlertCircle size={14} style={{ flexShrink: 0 }} />
                    <span>{modalError}</span>
                  </div>
                )}

                {tab === 'polls' && (
                  <>
                    <div className="form-group">
                      <label>Question *</label>
                      <input
                        type="text"
                        required
                        placeholder="e.g. Hardest course this semester?"
                        value={pollForm.question}
                        onChange={(e) => setPollForm({ ...pollForm, question: e.target.value })}
                      />
                    </div>
                    {pollForm.options.map((opt, idx) => (
                      <div key={idx} className="form-group">
                        <label>Option {idx + 1}{idx < 2 ? ' *' : ''}</label>
                        <div className="hub-poll-opt-row">
                          <input
                            type="text"
                            required={idx < 2}
                            placeholder={`Choice ${idx + 1}`}
                            value={opt}
                            onChange={(e) => {
                              const next = [...pollForm.options];
                              next[idx] = e.target.value;
                              setPollForm({ ...pollForm, options: next });
                            }}
                          />
                          {idx >= 2 && (
                            <button
                              type="button"
                              className="hub-icon-btn"
                              aria-label={`Remove option ${idx + 1}`}
                              onClick={() =>
                                setPollForm({
                                  ...pollForm,
                                  options: pollForm.options.filter((_, i) => i !== idx)
                                })
                              }
                            >
                              <X size={14} />
                            </button>
                          )}
                        </div>
                      </div>
                    ))}
                    <div className="vault-grid-2" style={{ alignItems: 'end' }}>
                      <div className="form-group">
                        <label>Keep poll open for</label>
                        <select
                          value={pollForm.durationDays}
                          onChange={(e) => setPollForm({ ...pollForm, durationDays: Number(e.target.value) })}
                        >
                          {POLL_DURATIONS.map((d) => (
                            <option key={d.days} value={d.days}>{d.label}</option>
                          ))}
                        </select>
                      </div>
                      {pollForm.options.length < 4 && (
                        <button
                          type="button"
                          className="btn-secondary btn-sm"
                          style={{ height: '38px' }}
                          onClick={() => setPollForm({ ...pollForm, options: [...pollForm.options, ''] })}
                        >
                          + Add option
                        </button>
                      )}
                    </div>
                  </>
                )}

                {tab === 'qa' && (
                  <>
                    <div className="form-group">
                      <label>Topic</label>
                      <select value={qaForm.topic} onChange={(e) => setQaForm({ ...qaForm, topic: e.target.value })}>
                        {QA_TOPICS.map((t) => <option key={t} value={t}>{t}</option>)}
                      </select>
                    </div>
                    <div className="form-group">
                      <label>Your Question *</label>
                      <textarea
                        rows="3"
                        required
                        placeholder="Ask anything honestly - courses, practicals, SIWES, or survival tips..."
                        value={qaForm.question}
                        onChange={(e) => setQaForm({ ...qaForm, question: e.target.value })}
                      />
                    </div>
                    <label className="privacy-row" style={{ padding: '8px 10px' }}>
                      <span>
                        <strong>Post anonymously</strong>
                        <small>Hides your name and photo from other students</small>
                      </span>
                      <input
                        type="checkbox"
                        checked={qaForm.isAnonymous}
                        onChange={(e) => setQaForm({ ...qaForm, isAnonymous: e.target.checked })}
                      />
                    </label>
                  </>
                )}

                {tab === 'reviews' && (
                  <>
                    <div className="form-group">
                      <label>Place / Experience Name *</label>
                      <input
                        type="text"
                        required
                        placeholder="e.g. LUTH Pharmacy Unit, New Hall Hostel..."
                        value={reviewForm.placeName}
                        onChange={(e) => setReviewForm({ ...reviewForm, placeName: e.target.value })}
                      />
                    </div>
                    <div className="vault-grid-2">
                      <div className="form-group">
                        <label>Category</label>
                        <select value={reviewForm.category} onChange={(e) => setReviewForm({ ...reviewForm, category: e.target.value })}>
                          {REVIEW_CATS.filter((c) => c !== 'All').map((c) => <option key={c} value={c}>{c}</option>)}
                        </select>
                      </div>
                      <div className="form-group">
                        <label>Rating</label>
                        <select value={reviewForm.rating} onChange={(e) => setReviewForm({ ...reviewForm, rating: Number(e.target.value) })}>
                          {[5, 4, 3, 2, 1].map((n) => <option key={n} value={n}>{n} Star{n === 1 ? '' : 's'}</option>)}
                        </select>
                      </div>
                    </div>
                    <div className="form-group">
                      <label>Honest Tip *</label>
                      <textarea
                        rows="3"
                        required
                        placeholder="What should other students know before going there?"
                        value={reviewForm.tip}
                        onChange={(e) => setReviewForm({ ...reviewForm, tip: e.target.value })}
                      />
                    </div>
                  </>
                )}

                {tab === 'moments' && (
                  <>
                    <div className="form-group">
                      <label>Tag</label>
                      <select value={momentForm.tag} onChange={(e) => setMomentForm({ ...momentForm, tag: e.target.value })}>
                        {MOMENT_TAGS.filter((t) => t !== 'All').map((t) => <option key={t} value={t}>{t}</option>)}
                      </select>
                    </div>
                    <div className="form-group">
                      <label>Photo *</label>
                      <input
                        ref={momentFileRef}
                        type="file"
                        accept="image/jpeg,image/png,image/webp"
                        onChange={handleMomentFile}
                      />
                      <span style={{ fontSize: '11px', color: 'var(--text-muted)', display: 'block', marginTop: '3px' }}>
                        JPG, PNG, or WebP (under 1.5 MB)
                      </span>
                      {momentForm.imageUrl && (
                        <div className="hub-photo-preview">
                          <img src={momentForm.imageUrl} alt="Selected moment preview" />
                          <button type="button" className="btn-secondary btn-sm" onClick={clearMomentPhoto}>
                            Remove
                          </button>
                        </div>
                      )}
                    </div>
                    <div className="form-group">
                      <label>Short Caption</label>
                      <input
                        type="text"
                        placeholder="e.g. Lab squad after dispensing practical!"
                        value={momentForm.caption}
                        onChange={(e) => setMomentForm({ ...momentForm, caption: e.target.value })}
                      />
                    </div>
                  </>
                )}
              </div>

              <div className="vault-modal-footer">
                <button type="button" className="btn-secondary" onClick={closeModal}>Cancel</button>
                <button type="submit" className="btn-primary" disabled={submitting}>
                  {submitting ? 'Posting...' : 'Post'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

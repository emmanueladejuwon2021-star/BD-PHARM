import React, { useEffect, useState, useCallback } from 'react';
import { Plus, Trash2, CheckCircle2, AlertCircle, Loader2, HelpCircle, Award } from 'lucide-react';
import { parseJsonResponse } from '../api/http';

const LEVELS = ['All Levels', '200L', '300L', '400L', '500L', '600L'];
const getLagosDateKey = () => new Date(Date.now() + 60 * 60 * 1000).toISOString().slice(0, 10);
const emptyQuestion = () => ({ text: '', options: ['', '', '', ''], correctIndex: 0 });

export default function AdminQuizzesPanel({ token }) {
  const [subTab, setSubTab] = useState('quizzes'); // 'quizzes' | 'quests'
  const [quizzes, setQuizzes] = useState([]);
  const [quests, setQuests] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [msg, setMsg] = useState('');
  const [saving, setSaving] = useState(false);
  const [busyId, setBusyId] = useState('');

  // Quiz form
  const [quizTitle, setQuizTitle] = useState('');
  const [quizTopic, setQuizTopic] = useState('');
  const [quizDateKey, setQuizDateKey] = useState(getLagosDateKey);
  const [quizLevel, setQuizLevel] = useState('All Levels');
  const [quizStatus, setQuizStatus] = useState('published');
  const [questions, setQuestions] = useState([emptyQuestion()]);

  // Quest extra fields
  const [questDesc, setQuestDesc] = useState('');
  const [questDifficulty, setQuestDifficulty] = useState('medium');
  const [questPassMark, setQuestPassMark] = useState(60);
  const [questReward, setQuestReward] = useState(50);
  const [questDays, setQuestDays] = useState(7);

  const switchSubTab = (next) => {
    setSubTab(next);
    setMsg('');
    setError('');
  };

  const loadAll = useCallback(async () => {
    if (!token) return;
    setLoading(true);
    setError('');
    try {
      const [qzRes, qsRes] = await Promise.all([
        fetch('/api/quizzes/admin/all', { headers: { Authorization: `Bearer ${token}` } }),
        fetch('/api/quests/admin/all', { headers: { Authorization: `Bearer ${token}` } })
      ]);
      const [qzData, qsData] = await Promise.all([
        parseJsonResponse(qzRes, 'Could not load quizzes.'),
        parseJsonResponse(qsRes, 'Could not load quests.')
      ]);
      setQuizzes(qzData.quizzes || []);
      setQuests(qsData.quests || []);
    } catch (err) {
      setError(err.message || 'Could not load quizzes and quests.');
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const updateQuestion = (idx, field, value) => {
    setQuestions((prev) => prev.map((q, i) => (i === idx ? { ...q, [field]: value } : q)));
  };

  const updateOption = (qIdx, oIdx, value) => {
    setQuestions((prev) =>
      prev.map((q, i) =>
        i === qIdx ? { ...q, options: q.options.map((opt, j) => (j === oIdx ? value : opt)) } : q
      )
    );
  };

  const handleCreate = async (e) => {
    e.preventDefault();
    if (saving) return;
    setError('');
    setMsg('');

    if (!quizTitle.trim()) {
      setError('Title is required.');
      return;
    }

    const cleanedQuestions = [];
    for (let i = 0; i < questions.length; i += 1) {
      const q = questions[i];
      const text = String(q.text || '').trim();
      const nonEmptyPairs = q.options
        .map((o, origIdx) => ({ opt: String(o || '').trim(), origIdx }))
        .filter((item) => item.opt.length > 0);
      if (!text || nonEmptyPairs.length < 2) {
        setError(`Question ${i + 1} needs question text and at least 2 answer options.`);
        return;
      }
      const uniqueLower = new Set(nonEmptyPairs.map((item) => item.opt.toLowerCase()));
      if (uniqueLower.size !== nonEmptyPairs.length) {
        setError(`Question ${i + 1} options must be unique.`);
        return;
      }
      const remappedIndex = nonEmptyPairs.findIndex((item) => item.origIdx === (Number(q.correctIndex) || 0));
      if (remappedIndex === -1) {
        setError(`Question ${i + 1}: select a non-empty option as the correct answer.`);
        return;
      }
      cleanedQuestions.push({
        text,
        options: nonEmptyPairs.map((item) => item.opt),
        correctIndex: remappedIndex
      });
    }

    setSaving(true);
    try {
      if (subTab === 'quizzes') {
        const res = await fetch('/api/quizzes/admin', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
          body: JSON.stringify({
            title: quizTitle.trim(),
            topic: quizTopic.trim(),
            dateKey: quizDateKey,
            targetLevels: [quizLevel],
            status: quizStatus,
            questions: cleanedQuestions
          })
        });
        await parseJsonResponse(res, 'Could not create quiz.');
        setMsg('Daily Dose quiz created!');
      } else {
        const startsAt = new Date();
        const endsAt = new Date(Date.now() + Math.max(1, Number(questDays) || 7) * 86400000);
        const parsedReward = questReward === '' ? 50 : Number(questReward);
        const rewardPoints = Number.isFinite(parsedReward) && parsedReward >= 0 ? parsedReward : 50;
        const parsedPassMark = Number(questPassMark);
        const passMark = Number.isFinite(parsedPassMark) && parsedPassMark > 0 ? Math.min(100, parsedPassMark) : 60;
        const res = await fetch('/api/quests/admin', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
          body: JSON.stringify({
            title: quizTitle.trim(),
            description: questDesc.trim(),
            difficulty: questDifficulty,
            passMark,
            rewardPoints,
            startsAt: startsAt.toISOString(),
            endsAt: endsAt.toISOString(),
            targetLevels: [quizLevel],
            status: quizStatus,
            questions: cleanedQuestions
          })
        });
        await parseJsonResponse(res, 'Could not create quest.');
        setMsg('Quest created!');
      }
      setQuizTitle('');
      setQuizTopic('');
      setQuestDesc('');
      setQuestions([emptyQuestion()]);
      loadAll();
    } catch (err) {
      setError(err.message || 'Could not save item.');
    } finally {
      setSaving(false);
    }
  };

  const handleToggleStatus = async (type, item) => {
    if (busyId) return;
    setBusyId(item._id);
    setError('');
    setMsg('');
    const nextStatus = item.status === 'published' ? 'draft' : 'published';
    const url = type === 'quiz'
      ? `/api/quizzes/admin/${encodeURIComponent(item._id)}`
      : `/api/quests/admin/${encodeURIComponent(item._id)}`;
    try {
      const res = await fetch(url, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ status: nextStatus })
      });
      await parseJsonResponse(res, 'Could not update status.');
      setMsg(`Marked as ${nextStatus}.`);
      loadAll();
    } catch (err) {
      setError(err.message || 'Could not update status.');
    } finally {
      setBusyId('');
    }
  };

  const handleDelete = async (type, item) => {
    if (busyId) return;
    if (!window.confirm(`Delete "${item.title}"?`)) return;
    setBusyId(item._id);
    setError('');
    setMsg('');
    const url = type === 'quiz'
      ? `/api/quizzes/admin/${encodeURIComponent(item._id)}`
      : `/api/quests/admin/${encodeURIComponent(item._id)}`;
    try {
      const res = await fetch(url, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` }
      });
      await parseJsonResponse(res, 'Could not delete item.');
      setMsg('Deleted successfully.');
      loadAll();
    } catch (err) {
      setError(err.message || 'Could not delete item.');
    } finally {
      setBusyId('');
    }
  };

  const list = subTab === 'quizzes' ? quizzes : quests;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }} data-testid="admin-quizzes-panel">
      <div className="card" style={{ margin: 0 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px', marginBottom: '12px' }}>
          <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
            <button
              type="button"
              className={subTab === 'quizzes' ? 'btn-primary btn-sm' : 'btn-secondary btn-sm'}
              onClick={() => switchSubTab('quizzes')}
            >
              <HelpCircle size={13} /> Daily Dose Quizzes ({quizzes.length})
            </button>
            <button
              type="button"
              className={subTab === 'quests' ? 'btn-primary btn-sm' : 'btn-secondary btn-sm'}
              onClick={() => switchSubTab('quests')}
            >
              <Award size={13} /> Weekly Quests ({quests.length})
            </button>
          </div>
        </div>

        {msg && (
          <div className="alert-box success" role="status" style={{ marginBottom: '10px', fontSize: '0.82rem' }}>
            <CheckCircle2 size={14} /> <span>{msg}</span>
          </div>
        )}
        {error && (
          <div className="alert-box error" role="alert" style={{ marginBottom: '10px', fontSize: '0.82rem', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
              <AlertCircle size={14} /> <span>{error}</span>
            </span>
            <button type="button" className="btn-secondary btn-sm" onClick={loadAll} disabled={loading}>
              Retry
            </button>
          </div>
        )}

        <form onSubmit={handleCreate} style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
          <div className="form-row">
            <div className="form-group flex-1" style={{ marginBottom: 0 }}>
              <label htmlFor="quiz-title-input">{subTab === 'quizzes' ? 'Quiz Title *' : 'Quest Title *'}</label>
              <input
                id="quiz-title-input"
                className="admin-input"
                type="text"
                placeholder={subTab === 'quizzes' ? 'e.g. Pharmacology Daily Dose #1' : 'e.g. Beta-Lactam Mastery Quest'}
                value={quizTitle}
                onChange={(e) => setQuizTitle(e.target.value)}
                required
              />
            </div>
            {subTab === 'quizzes' ? (
              <div className="form-group flex-1" style={{ marginBottom: 0 }}>
                <label htmlFor="quiz-topic-input">Topic</label>
                <input
                  id="quiz-topic-input"
                  className="admin-input"
                  type="text"
                  placeholder="e.g. Autonomic Pharmacology"
                  value={quizTopic}
                  onChange={(e) => setQuizTopic(e.target.value)}
                />
              </div>
            ) : (
              <div className="form-group flex-1" style={{ marginBottom: 0 }}>
                <label htmlFor="quest-difficulty-select">Difficulty</label>
                <select id="quest-difficulty-select" className="admin-select" value={questDifficulty} onChange={(e) => setQuestDifficulty(e.target.value)}>
                  <option value="easy">Easy</option>
                  <option value="medium">Medium</option>
                  <option value="hard">Hard</option>
                </select>
              </div>
            )}
          </div>

          {subTab === 'quests' && (
            <div className="form-group" style={{ marginBottom: 0 }}>
              <label htmlFor="quest-desc-input">Description</label>
              <input
                id="quest-desc-input"
                className="admin-input"
                type="text"
                placeholder="Brief challenge overview for students..."
                value={questDesc}
                onChange={(e) => setQuestDesc(e.target.value)}
              />
            </div>
          )}

          <div className="form-row">
            {subTab === 'quizzes' ? (
              <div className="form-group flex-1" style={{ marginBottom: 0 }}>
                <label htmlFor="quiz-date-input">Publish Date</label>
                <input id="quiz-date-input" className="admin-input" type="date" value={quizDateKey} onChange={(e) => setQuizDateKey(e.target.value)} required />
              </div>
            ) : (
              <>
                <div className="form-group flex-1" style={{ marginBottom: 0 }}>
                  <label htmlFor="quest-passmark-input">Pass Mark (%)</label>
                  <input id="quest-passmark-input" className="admin-input" type="number" min={1} max={100} value={questPassMark} onChange={(e) => setQuestPassMark(e.target.value)} />
                </div>
                <div className="form-group flex-1" style={{ marginBottom: 0 }}>
                  <label htmlFor="quest-reward-input">Reward Points</label>
                  <input id="quest-reward-input" className="admin-input" type="number" min={0} max={1000} value={questReward} onChange={(e) => setQuestReward(e.target.value)} />
                </div>
                <div className="form-group flex-1" style={{ marginBottom: 0 }}>
                  <label htmlFor="quest-days-input">Open Days</label>
                  <input id="quest-days-input" className="admin-input" type="number" min={1} max={60} value={questDays} onChange={(e) => setQuestDays(e.target.value)} />
                </div>
              </>
            )}
            <div className="form-group flex-1" style={{ marginBottom: 0 }}>
              <label htmlFor="quiz-level-select">Target Level</label>
              <select id="quiz-level-select" className="admin-select" value={quizLevel} onChange={(e) => setQuizLevel(e.target.value)}>
                {LEVELS.map((l) => <option key={l} value={l}>{l}</option>)}
              </select>
            </div>
            <div className="form-group flex-1" style={{ marginBottom: 0 }}>
              <label htmlFor="quiz-status-select">Status</label>
              <select id="quiz-status-select" className="admin-select" value={quizStatus} onChange={(e) => setQuizStatus(e.target.value)}>
                <option value="published">Published</option>
                <option value="draft">Draft</option>
              </select>
            </div>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', marginTop: '4px' }}>
            <strong style={{ fontSize: '0.84rem' }}>Questions ({questions.length})</strong>
            {questions.map((q, qIdx) => (
              <div key={qIdx} style={{ border: '1px solid var(--border)', borderRadius: '8px', padding: '10px', display: 'flex', flexDirection: 'column', gap: '6px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '6px' }}>
                  <input
                    className="admin-input"
                    type="text"
                    placeholder={`Question ${qIdx + 1} text`}
                    aria-label={`Question ${qIdx + 1} text`}
                    value={q.text}
                    onChange={(e) => updateQuestion(qIdx, 'text', e.target.value)}
                    style={{ flex: 1 }}
                    required
                  />
                  {questions.length > 1 && (
                    <button type="button" className="btn-secondary btn-sm" aria-label={`Remove question ${qIdx + 1}`} onClick={() => setQuestions((prev) => prev.filter((_, i) => i !== qIdx))}>
                      <Trash2 size={12} />
                    </button>
                  )}
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))', gap: '6px' }}>
                  {q.options.map((opt, oIdx) => (
                    <div key={oIdx} style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '0.78rem' }}>
                      <input
                        type="radio"
                        name={`correct-${qIdx}`}
                        checked={q.correctIndex === oIdx}
                        onChange={() => updateQuestion(qIdx, 'correctIndex', oIdx)}
                        title="Mark as correct answer"
                        aria-label={`Mark option ${oIdx + 1} as correct answer for question ${qIdx + 1}`}
                      />
                      <input
                        className="admin-input"
                        type="text"
                        placeholder={`Option ${oIdx + 1}`}
                        aria-label={`Question ${qIdx + 1} option ${oIdx + 1}`}
                        value={opt}
                        onChange={(e) => updateOption(qIdx, oIdx, e.target.value)}
                        style={{ flex: 1, minWidth: 0 }}
                      />
                    </div>
                  ))}
                </div>
              </div>
            ))}
            <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
              <button
                type="button"
                className="btn-secondary btn-sm"
                onClick={() => setQuestions((prev) => [...prev, emptyQuestion()])}
                disabled={questions.length >= 20}
              >
                <Plus size={13} /> Add Question
              </button>
              <button type="submit" className="btn-primary btn-sm" disabled={saving}>
                {saving ? 'Saving...' : subTab === 'quizzes' ? 'Create Daily Quiz' : 'Create Quest'}
              </button>
            </div>
          </div>
        </form>
      </div>

      <div className="card" style={{ margin: 0 }}>
        <h4 style={{ margin: '0 0 10px', fontSize: '0.94rem' }}>
          Existing {subTab === 'quizzes' ? 'Daily Quizzes' : 'Quests'}
        </h4>
        {loading ? (
          <div style={{ display: 'flex', alignItems: 'center', gap: '6px', color: 'var(--text-muted)', fontSize: '0.84rem' }}>
            <Loader2 size={14} className="admin-spin" /> Loading...
          </div>
        ) : list.length === 0 ? (
          <p style={{ margin: 0, fontSize: '0.84rem', color: 'var(--text-muted)' }}>
            No {subTab} created yet. Use the form above to add one!
          </p>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
            {list.map((item) => (
              <div
                key={item._id}
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  flexWrap: 'wrap',
                  gap: '8px',
                  padding: '8px 10px',
                  border: '1px solid var(--border)',
                  borderRadius: '8px',
                  fontSize: '0.84rem'
                }}
              >
                <div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
                    <strong>{item.title}</strong>
                    <span className={`admin-pill ${item.status === 'published' ? 'success' : 'warn'}`}>
                      {item.status || 'draft'}
                    </span>
                  </div>
                  <div style={{ fontSize: '0.76rem', color: 'var(--text-muted)' }}>
                    {subTab === 'quizzes' ? `${item.dateKey} · ` : `${item.difficulty} · ${item.rewardPoints} pts · `}
                    {(item.questions || []).length} question(s) · {(item.targetLevels || ['All Levels']).join(', ')}
                  </div>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <button
                    type="button"
                    className="btn-secondary btn-sm"
                    disabled={busyId === item._id}
                    onClick={() => handleToggleStatus(subTab === 'quizzes' ? 'quiz' : 'quest', item)}
                  >
                    {item.status === 'published' ? 'Unpublish' : 'Publish'}
                  </button>
                  <button
                    type="button"
                    className="btn-secondary btn-sm btn-danger-outline"
                    disabled={busyId === item._id}
                    aria-label={`Delete ${item.title}`}
                    onClick={() => handleDelete(subTab === 'quizzes' ? 'quiz' : 'quest', item)}
                  >
                    <Trash2 size={12} />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

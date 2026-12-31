import React, { useState } from 'react';
import {
  BookOpen,
  FolderOpen,
  MessageSquare,
  MessagesSquare,
  Megaphone,
  Trophy,
  Users,
  ShieldCheck,
  Lock,
  Sparkles,
  HelpCircle,
  ChevronDown
} from 'lucide-react';

// Real counts and sample entries from backend/src/services/handbookCourses.js
const HANDBOOK_STATS = [
  { value: '151', label: 'Official Courses', hint: '100L–600L handbook' },
  { value: '8', label: 'Course Areas', hint: 'Faculty departments' },
  { value: '200L–600L', label: 'Eligible Levels', hint: 'Pharm. D. students' },
  { value: '100% Free', label: 'Materials Vault', hint: 'No paid downloads' }
];

const HANDBOOK_LEVELS = [
  {
    level: '200L',
    totalCourses: 27,
    samples: [
      { code: 'ENT 211', title: 'Entrepreneurship and Innovation', units: 2, semester: 'First Semester', status: 'Compulsory' },
      { code: 'LAG-ANA 211', title: 'Introduction to Anatomy', units: 2, semester: 'First Semester', status: 'Compulsory' },
      { code: 'ANA-CM202', title: 'Histology of Basic Tissues', units: 1, semester: 'First Semester', status: 'Compulsory' }
    ]
  },
  {
    level: '300L',
    totalCourses: 27,
    samples: [
      { code: 'CLI 301', title: 'Biopharmaceutics and Pharmacokinetics', units: 3, semester: 'First Semester', status: 'Compulsory' },
      { code: 'PCG-CM301', title: 'Pharmacognosy I', units: 2, semester: 'First Semester', status: 'Compulsory' },
      { code: 'PCG-CM303', title: 'Pharmacognosy I Practical', units: 1, semester: 'First Semester', status: 'Compulsory' }
    ]
  },
  {
    level: '400L',
    totalCourses: 28,
    samples: [
      { code: 'BTG 401', title: 'Pharmaceutical Biotechnology I', units: 2, semester: 'First Semester', status: 'Compulsory' },
      { code: 'BTG 403', title: 'Pharmaceutical Biotechnology I Practical', units: 1, semester: 'First Semester', status: 'Compulsory' },
      { code: 'SWS 499', title: 'SIWES (Students Industrial Work Experience)', units: 3, semester: 'First Semester', status: 'Compulsory' }
    ]
  },
  {
    level: '500L',
    totalCourses: 27,
    samples: [
      { code: 'BTG 501', title: 'Pharmaceutical Biotechnology II', units: 2, semester: 'First Semester', status: 'Compulsory' },
      { code: 'CLI 501', title: 'Pharmacotherapeutics I', units: 2, semester: 'First Semester', status: 'Compulsory' },
      { code: 'CLI 503', title: 'Pharmaceutical Care', units: 2, semester: 'First Semester', status: 'Compulsory' }
    ]
  },
  {
    level: '600L',
    totalCourses: 20,
    samples: [
      { code: 'BTG 601', title: 'Pharmacogenetics and Genomics', units: 2, semester: 'First Semester', status: 'Compulsory' },
      { code: 'CLI 601', title: 'Clinical Pharmacy Clerkship II', units: 6, semester: 'First Semester', status: 'Compulsory' },
      { code: 'CLI 603', title: 'Emergency Preparedness', units: 1, semester: 'First Semester', status: 'Compulsory' }
    ]
  }
];

const FEATURE_HIGHLIGHTS = [
  {
    icon: FolderOpen,
    title: 'Materials Vault',
    description: 'Lecture notes, past questions, lab guides, and summaries organized by level, semester, and course area.'
  },
  {
    icon: MessageSquare,
    title: 'Class Discussions',
    description: 'Text and photo posts for your level or the whole faculty, with threaded replies, bookmarks, and honest view counts.'
  },
  {
    icon: Users,
    title: 'Community Hub',
    description: 'Live polls, Ask a Senior (named or anonymous), Class Battle scoreboards, reviews, and Campus Moments.'
  },
  {
    icon: MessagesSquare,
    title: 'Direct Messages',
    description: 'Private one-on-one chats with coursemates and seniors, backed by block and DM privacy controls.'
  },
  {
    icon: Megaphone,
    title: 'Official PANS Notices',
    description: 'Circulars, election news, events, and welfare updates pinned with clear sender attribution.'
  },
  {
    icon: Trophy,
    title: 'Daily Dose Quizzes',
    description: 'Short daily practice quizzes, side quests, streaks, badges, and level leaderboards.'
  }
];

const PREVIEW_FAQS = [
  {
    q: 'Why is verification required before entering?',
    a: 'BD-Pharm is a private community exclusively for UNILAG Faculty of Pharmacy students (200L–600L). Verifying student status keeps discussions, materials, and direct messages free from outsiders and spam.'
  },
  {
    q: 'Which proof documents are accepted?',
    a: 'You can upload a clear photo or PDF of your Faculty ID card, UNILAG Student ID card, duly signed course registration form, or exam docket alongside a clear photo of yourself.'
  },
  {
    q: 'How long does approval usually take?',
    a: 'Reviews typically take 24 to 48 hours. While waiting, this page checks your status automatically every 30 seconds and unlocks the full network the moment you are approved.'
  },
  {
    q: 'Do I have to pay for notes or past questions?',
    a: 'No. Every academic resource inside the Materials Vault is completely free for verified UNILAG Pharmacy students.'
  }
];

const TABS = [
  { id: 'handbook', label: 'Handbook Sample', icon: BookOpen },
  { id: 'features', label: "What's Inside", icon: Sparkles },
  { id: 'faq', label: 'Quick FAQ', icon: HelpCircle }
];

export default function PublicPreviewTeaser({ context = 'landing' }) {
  const [activeTab, setActiveTab] = useState('handbook');
  const [selectedLevel, setSelectedLevel] = useState('200L');

  const currentLevel = HANDBOOK_LEVELS.find((item) => item.level === selectedLevel) || HANDBOOK_LEVELS[0];
  const isWaiting = context === 'waiting';

  return (
    <section
      className="public-teaser-card"
      aria-label="Read-only preview of BD-Pharm"
      data-testid="public-preview-teaser"
    >
      <div className="public-teaser-header">
        <div>
          <span className="public-teaser-eyebrow">
            <Lock size={11} aria-hidden="true" />
            Read-only preview
          </span>
          <h3 className="public-teaser-title">
            {isWaiting ? 'Explore what unlocks once you are verified' : 'Take a quick look inside BD-Pharm'}
          </h3>
          <p className="public-teaser-subtitle">
            Private student feeds, Vault downloads, DMs, and profiles stay locked until your student ID is approved.
          </p>
        </div>
        <span className="public-teaser-shield" aria-hidden="true">
          <ShieldCheck size={16} />
          Verified Only
        </span>
      </div>

      {/* Real curriculum & platform stats */}
      <div className="public-teaser-stats" role="list" aria-label="BD-Pharm curriculum highlights">
        {HANDBOOK_STATS.map((stat) => (
          <div key={stat.label} className="public-teaser-stat" role="listitem">
            <strong className="public-teaser-stat-value">{stat.value}</strong>
            <span className="public-teaser-stat-label">{stat.label}</span>
            <span className="public-teaser-stat-hint">{stat.hint}</span>
          </div>
        ))}
      </div>

      {/* Segmented tabs */}
      <div className="public-teaser-tabs" role="tablist" aria-label="Preview sections">
        {TABS.map((tab) => {
          const Icon = tab.icon;
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={isActive}
              aria-controls={`teaser-panel-${tab.id}`}
              id={`teaser-tab-${tab.id}`}
              className={`public-teaser-tab ${isActive ? 'active' : ''}`}
              onClick={() => setActiveTab(tab.id)}
              data-testid={`teaser-tab-${tab.id}`}
            >
              <Icon size={13} aria-hidden="true" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* Tab panels */}
      {activeTab === 'handbook' && (
        <div
          id="teaser-panel-handbook"
          role="tabpanel"
          aria-labelledby="teaser-tab-handbook"
          className="public-teaser-panel"
        >
          <div className="public-teaser-level-bar" role="group" aria-label="Select level for sample courses">
            {HANDBOOK_LEVELS.map((item) => (
              <button
                key={item.level}
                type="button"
                className={`public-teaser-level-btn ${selectedLevel === item.level ? 'active' : ''}`}
                aria-pressed={selectedLevel === item.level}
                onClick={() => setSelectedLevel(item.level)}
                data-testid={`teaser-level-${item.level}`}
              >
                {item.level}
              </button>
            ))}
          </div>

          <ul className="public-teaser-course-list">
            {currentLevel.samples.map((course) => (
              <li key={course.code} className="public-teaser-course-item">
                <div className="public-teaser-course-main">
                  <span className="public-teaser-course-code">{course.code}</span>
                  <span className="public-teaser-course-title">{course.title}</span>
                </div>
                <div className="public-teaser-course-meta">
                  <span>{course.units} unit{course.units === 1 ? '' : 's'}</span>
                  <span aria-hidden="true">&middot;</span>
                  <span>{course.semester}</span>
                  <span aria-hidden="true">&middot;</span>
                  <span>{course.status}</span>
                </div>
              </li>
            ))}
          </ul>

          <p className="public-teaser-footnote">
            Showing {currentLevel.samples.length} of {currentLevel.totalCourses} official {currentLevel.level} Pharm. D. courses.
            Full handbook details, course objectives, and linked study materials unlock after verification.
          </p>
        </div>
      )}

      {activeTab === 'features' && (
        <div
          id="teaser-panel-features"
          role="tabpanel"
          aria-labelledby="teaser-tab-features"
          className="public-teaser-panel"
        >
          <div className="public-teaser-features-grid">
            {FEATURE_HIGHLIGHTS.map((item) => {
              const Icon = item.icon;
              return (
                <div key={item.title} className="public-teaser-feature-item">
                  <div className="public-teaser-feature-icon" aria-hidden="true">
                    <Icon size={15} />
                  </div>
                  <div>
                    <strong className="public-teaser-feature-title">{item.title}</strong>
                    <p className="public-teaser-feature-desc">{item.description}</p>
                  </div>
                </div>
              );
            })}
          </div>
          <p className="public-teaser-footnote">
            No member names, posts, messages, or uploaded files are shown here to protect student privacy.
          </p>
        </div>
      )}

      {activeTab === 'faq' && (
        <div
          id="teaser-panel-faq"
          role="tabpanel"
          aria-labelledby="teaser-tab-faq"
          className="public-teaser-panel"
        >
          <div className="public-teaser-faq-list">
            {PREVIEW_FAQS.map((item) => (
              <details key={item.q} className="public-teaser-faq-item">
                <summary className="public-teaser-faq-q">
                  <span>{item.q}</span>
                  <ChevronDown size={14} className="public-teaser-faq-chevron" aria-hidden="true" />
                </summary>
                <p className="public-teaser-faq-a">{item.a}</p>
              </details>
            ))}
          </div>
        </div>
      )}
    </section>
  );
}

import React, { useEffect, useState } from 'react';
import { X, ShieldCheck, Lock, FileText, BookOpen, Users } from 'lucide-react';

const TABS = [
  { id: 'about', label: 'About Faculty', icon: BookOpen },
  { id: 'team', label: 'Tech Team', icon: Users },
  { id: 'guidelines', label: 'Guidelines', icon: ShieldCheck },
  { id: 'privacy', label: 'Privacy', icon: Lock },
  { id: 'terms', label: 'Terms', icon: FileText }
];

const TECH_TEAM = [
  {
    initials: 'AE',
    name: 'Adejuwon Emmanuel',
    role: 'Web Developer',
    level: '200 Level · UNILAG Pharm. D.',
    photo: '/images/developer.jpg'
  },
  {
    initials: 'IC',
    name: 'Ifeka Chidera Charles',
    role: 'Innovator',
    level: '200 Level · UNILAG Pharm. D.'
  }
];

export default function LegalModal({ isOpen, initialTab = 'guidelines', onClose }) {
  const [tab, setTab] = useState(initialTab);
  const [failedPhotos, setFailedPhotos] = useState({});

  useEffect(() => {
    if (isOpen) setTab(initialTab || 'guidelines');
  }, [isOpen, initialTab]);

  useEffect(() => {
    if (!isOpen) return undefined;
    const onKey = (e) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  return (
    <div
      className="modal-overlay"
      role="dialog"
      aria-modal="true"
      aria-label="BD-Pharm Policies and Faculty Guide"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className="modal-content"
        style={{
          maxWidth: '680px',
          width: '94vw',
          maxHeight: '84vh',
          display: 'flex',
          flexDirection: 'column',
          overflow: 'hidden',
          padding: 0
        }}
        data-testid="legal-modal"
      >
        <div style={{ padding: '18px 20px 10px', flexShrink: 0 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px' }}>
            <h3 style={{ margin: 0, fontSize: '1.08rem' }}>About &amp; Policies</h3>
            <button type="button" className="btn-icon-close" onClick={onClose} aria-label="Close policies">
              <X size={18} />
            </button>
          </div>

          <div
            style={{
              display: 'flex',
              gap: '6px',
              flexWrap: 'nowrap',
              overflowX: 'auto',
              borderBottom: '1px solid var(--border)',
              paddingBottom: '10px',
              scrollbarWidth: 'none'
            }}
          >
            {TABS.map(({ id, label, icon: Icon }) => (
              <button
                key={id}
                type="button"
                className={tab === id ? 'btn-primary btn-sm' : 'btn-secondary btn-sm'}
                style={{ flexShrink: 0, whiteSpace: 'nowrap' }}
                onClick={() => setTab(id)}
              >
                <Icon size={13} /> {label}
              </button>
            ))}
          </div>
        </div>

        <div
          style={{
            padding: '4px 20px 20px',
            overflowY: 'auto',
            flex: '1 1 auto',
            minHeight: 0,
            fontSize: '0.88rem',
            lineHeight: 1.6,
            color: 'var(--text-main)',
            display: 'flex',
            flexDirection: 'column',
            gap: '10px'
          }}
        >
          {tab === 'about' && (
            <>
              <p style={{ margin: 0 }}><strong>About the Faculty of Pharmacy, UNILAG</strong></p>
              <p style={{ margin: 0, color: 'var(--text-secondary)' }}>
                The University of Lagos began in April 1962. Pharmacy started inside the College of Medicine in <strong>1980</strong>, received official approval in <strong>May 1984</strong>, graduated its first class in <strong>September 1984</strong>, and became a full Faculty in <strong>2003</strong>. In <strong>January 2020</strong>, a newer department - Pharmaceutical Microbiology &amp; Biotechnology - was added.
              </p>

              <p style={{ margin: '4px 0 0' }}><strong>What We Stand For (in simple terms)</strong></p>
              <ul style={{ margin: 0, paddingLeft: '18px', display: 'flex', flexDirection: 'column', gap: '5px' }}>
                <li><strong>UNILAG Goal:</strong> Excellence in learning, useful research, good character, and service to humanity - helping students compete anywhere in the world.</li>
                <li><strong>Faculty Goal:</strong> Training skilled, honest, practice-ready pharmacists who discover, make, test, and guide the safe use of medicines so patients get better.</li>
              </ul>

              <p style={{ margin: '4px 0 0' }}><strong>Student Support &amp; Welfare</strong></p>
              <ul style={{ margin: 0, paddingLeft: '18px', display: 'flex', flexDirection: 'column', gap: '5px' }}>
                <li><strong>Work Study Programme:</strong> Lets students work 2 hours in a lab during free periods to earn extra money toward school expenses.</li>
                <li><strong>Student Insurance:</strong> Enhanced cover that protects students wherever they are.</li>
                <li><strong>Open-Door Help:</strong> Take academic questions or complaints to your <strong>Course Adviser</strong>, <strong>Sub-Dean</strong>, or <strong>Dean</strong> - or use the Counselling Centre and Quality Assurance &amp; SERVICOM.</li>
              </ul>

              <p style={{ margin: '4px 0 0' }}><strong>Professional Dress Code &amp; Ceremonies</strong></p>
              <ul style={{ margin: 0, paddingLeft: '18px', display: 'flex', flexDirection: 'column', gap: '5px' }}>
                <li><strong>Men:</strong> Shirt and tie, no sagging, neat haircut (no blowout, jerry curls, sheen, or dreadlocks), clean shave, no ear piercings.</li>
                <li><strong>Women:</strong> Neat hairstyle (no bogus or colored hair), no extra-long or wild-colored nails, and <strong>no false eyelashes</strong> (they damage microscope eyepieces).</li>
                <li><strong>Ceremonies:</strong> Wear decent clothes with academic gowns for matriculation, induction, and graduation. Repeat dress-code issues go to the Disciplinary Committee.</li>
              </ul>

              <p style={{ margin: '4px 0 0' }}><strong>Required General Courses (2 units each)</strong></p>
              <p style={{ margin: 0, color: 'var(--text-secondary)' }}>
                GST 111 (English), GST 112 (Nigerian Peoples &amp; Cultures), ENT 211 (Entrepreneurship &amp; Innovation), GST 212 (Philosophy &amp; Logic), GST 312 (Peace &amp; Conflict Resolution), and ENT 312 (Venture Creation).
              </p>

              <p style={{ margin: '4px 0 0' }}><strong>Exams, Grading &amp; Pass Marks</strong></p>
              <ul style={{ margin: 0, paddingLeft: '18px', display: 'flex', flexDirection: 'column', gap: '5px' }}>
                <li><strong>Continuous Assessment:</strong> 30% of every course score; final exam is 70%. Credit units range from 1 to 3.</li>
                <li><strong>Grades:</strong> A (70–100%, 5 pts), B (60–69%, 4 pts), C (50–59%, 3 pts), D (45–49%, 2 pts), E (40–44%, 1 pt), F (&lt;40%, 0 pts). In Pharmacy, courses under 50% still fail the faculty pass mark. Overall CGPA of <strong>2.50–5.00 = PASS</strong>; 0.00–2.49 = FAIL.</li>
                <li><strong>60% Special Pass Mark:</strong> Dispensing Practicals (<strong>PCT-CM 203, 204, 303, 306</strong>) and Forensic Pharmacy (<strong>CLI 323</strong>) require at least 60% under PCN rules.</li>
                <li><strong>Failed Compulsory Courses:</strong> Must be repeated the next time the department offers them.</li>
              </ul>

              <p style={{ margin: '4px 0 0' }}><strong>Academic Standing (Simple Guide)</strong></p>
              <ul style={{ margin: 0, paddingLeft: '18px', display: 'flex', flexDirection: 'column', gap: '5px' }}>
                <li><strong>Good Standing:</strong> Semester GPA and CGPA both 2.50 or higher.</li>
                <li><strong>Warning:</strong> CGPA still 2.50+, but semester GPA fell below 2.50 (does not apply to 1st-year entrants).</li>
                <li><strong>Probation &amp; Withdrawal:</strong> Low GPA/CGPA triggers probation; repeated probations or being absent for 3 consecutive semesters leads to withdrawal.</li>
                <li><strong>100L → 200L Pharmacy:</strong> You need at least <strong>50% in every 100L course</strong> (including GST) and a <strong>2.50+ CGPA</strong>.</li>
              </ul>

              <p style={{ margin: '4px 0 0' }}><strong>Final Year (600L) Pharm. D. Project</strong></p>
              <p style={{ margin: 0, color: 'var(--text-secondary)' }}>
                Includes compulsory courses, an elective in your project area, a supervised research project (30–60 pages typed and bound), a seminar presentation, and an oral exam. Across 100L–600L there are <strong>246 compulsory</strong> and <strong>37 elective</strong> units available (including 12-week SIWES at 400L and 500L, plus Clinical Clerkships I–III). Full course lists live under <strong>Help &amp; Support → FAQs</strong>.
              </p>
            </>
          )}

          {tab === 'team' && (
            <>
              <p style={{ margin: 0 }}><strong>About the Tech Team</strong></p>
              <p style={{ margin: 0, color: 'var(--text-secondary)' }}>
                BD-Pharm was conceived and built by UNILAG Pharm. D. students to give the Faculty of Pharmacy a clean, private home for study materials, discussions, and updates.
              </p>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', marginTop: '4px' }}>
                {TECH_TEAM.map((member) => (
                  <div
                    key={member.name}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: '12px',
                      padding: '12px 14px',
                      borderRadius: 'var(--radius-lg, 14px)',
                      border: '0.5px solid var(--border)',
                      background: 'var(--surface-muted)'
                    }}
                  >
                    <div
                      style={{
                        width: '48px',
                        height: '48px',
                        borderRadius: '50%',
                        background: 'var(--primary)',
                        color: '#ffffff',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        fontWeight: 700,
                        fontSize: '0.92rem',
                        flexShrink: 0,
                        overflow: 'hidden'
                      }}
                      aria-hidden="true"
                    >
                      {member.photo && !failedPhotos[member.name] ? (
                        <img
                          src={member.photo}
                          alt={member.name}
                          onError={() => setFailedPhotos((prev) => ({ ...prev, [member.name]: true }))}
                          style={{
                            width: '100%',
                            height: '100%',
                            objectFit: 'cover',
                            objectPosition: 'center top',
                            display: 'block'
                          }}
                        />
                      ) : (
                        member.initials
                      )}
                    </div>
                    <div style={{ minWidth: 0 }}>
                      <div style={{ fontWeight: 700, fontSize: '0.95rem', color: 'var(--text-main)' }}>
                        {member.name}
                      </div>
                      <div style={{ fontSize: '0.82rem', fontWeight: 600, color: 'var(--primary-text)' }}>
                        {member.role}
                      </div>
                      <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>
                        {member.level}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </>
          )}

          {tab === 'guidelines' && (
            <>
              <p style={{ margin: 0 }}><strong>Community Guidelines (Faculty of Pharmacy, UNILAG)</strong></p>
              <ul style={{ margin: 0, paddingLeft: '18px', display: 'flex', flexDirection: 'column', gap: '6px' }}>
                <li><strong>Verified Pharmacy Students Only:</strong> Accounts are strictly for verified 200L–600L UNILAG Faculty of Pharmacy students and authorized faculty/PANS executives. Every student takes all compulsory courses across every department; only electives are optional.</li>
                <li><strong>Academic Integrity:</strong> Never share leaked exam papers, malpractice tools, or unverified medical/drug misinformation.</li>
                <li><strong>Respectful Conduct:</strong> Harassment, hate speech, bullying, impersonation, and unsolicited commercial spam are not allowed.</li>
                <li><strong>Moderation:</strong> Admins may remove violating posts with a reason sent to the author, or suspend accounts for repeated violations. Use the <strong>Report</strong> or <strong>Block/Mute</strong> tools anytime.</li>
              </ul>
            </>
          )}

          {tab === 'privacy' && (
            <>
              <p style={{ margin: 0 }}><strong>Privacy Policy</strong></p>
              <ul style={{ margin: 0, paddingLeft: '18px', display: 'flex', flexDirection: 'column', gap: '6px' }}>
                <li><strong>Data We Collect:</strong> Your name, UNILAG email, matric number, level, profile photo, verification proof document, and content you choose to post or send.</li>
                <li><strong>Verification Documents:</strong> Your ID card/course form/docket is used strictly by authorized PANS admins to confirm student status and is never shown to other students.</li>
                <li><strong>Privacy Controls:</strong> You control whether peers can see your email, matric number, social links, online status, read receipts, and who can message you under <strong>Profile → Settings</strong>.</li>
                <li><strong>Account Deletion:</strong> You may permanently deactivate/delete your account at any time under <strong>Profile → Settings</strong>.</li>
              </ul>
            </>
          )}

          {tab === 'terms' && (
            <>
              <p style={{ margin: 0 }}><strong>Terms of Use</strong></p>
              <ul style={{ margin: 0, paddingLeft: '18px', display: 'flex', flexDirection: 'column', gap: '6px' }}>
                <li>By registering on BD-Pharm, you confirm that your submitted student details and identity documents are genuine and belong to you.</li>
                <li>Content shared in the Academic Vault is for personal study and educational collaboration among UNILAG Pharmacy students.</li>
                <li>Medical discussions on BD-Pharm are for student education and do not substitute for licensed clinical advice.</li>
                <li>PANS UNILAG reserves the right to update these terms as the platform grows.</li>
              </ul>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

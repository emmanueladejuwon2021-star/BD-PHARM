const FaqItem = require('../models/FaqItem');
const SupportTicket = require('../models/SupportTicket');
const Feedback = require('../models/Feedback');
const { sendNotification } = require('./notificationController');

const TICKET_STATUSES = ['open', 'in_progress', 'resolved', 'closed'];
const TICKET_CATEGORIES = ['account', 'technical', 'content', 'verification', 'other'];
const FEEDBACK_TYPES = ['suggestion', 'bug', 'compliment', 'other'];
const FEEDBACK_STATUSES = ['new', 'reviewed', 'planned', 'resolved', 'dismissed', 'archived'];

const DEFAULT_FAQS = [
  {
    question: 'Why am I on the verification waiting list?',
    answer:
      'BD-Pharm is restricted strictly to verified 200L–600L UNILAG Faculty of Pharmacy students. After you register, an administrator reviews your UNILAG email, matric number, proof document, and selfie before unlocking the feed, vault, and other features.',
    category: 'Verification',
    order: 1,
    isPublished: true
  },
  {
    question: 'Which documents are accepted for student verification?',
    answer:
      'You can upload a clear JPG, PNG, WebP image or PDF (under 3 MB) of your Faculty ID Card, UNILAG Student ID Card, duly signed Course Registration Form, or Exam Docket / Slip - plus a clear photo of yourself so admins can confirm your identity.',
    category: 'Verification',
    order: 2,
    isPublished: true
  },
  {
    question: 'What should I do if my verification was rejected?',
    answer:
      'Sign in to see the exact reason left by the admin on your Waiting List screen. Then upload a clearer or corrected proof document and selfie and tap "Resubmit for Admin Review".',
    category: 'Verification',
    order: 3,
    isPublished: true
  },
  {
    question: 'How long does approval take, and do I need to keep refreshing?',
    answer:
      'Most applications are reviewed promptly by PANS admins. The Waiting List screen automatically checks your status every 30 seconds while open, and you can also tap "Check Status" anytime.',
    category: 'Account',
    order: 4,
    isPublished: true
  },
  {
    question: 'Where can I find lecture notes and past questions?',
    answer:
      'Once your account is verified, open the Vault tab in the navigation bar to browse, search, filter, and download notes, past questions, and lab manuals organized by level and course.',
    category: 'Materials',
    order: 5,
    isPublished: true
  },
  {
    question: 'How do I report an issue or contact PANS admins?',
    answer:
      'Switch to the "Tickets" tab right here in Help & Support to open a support ticket with your category and message. An admin will reply directly on your ticket and update its status.',
    category: 'General',
    order: 6,
    isPublished: true
  },
  {
    question: 'What is the story behind the Faculty of Pharmacy at UNILAG?',
    answer:
      'The University of Lagos was started in April 1962. Pharmacy began there in 1980 as a small school inside the College of Medicine, with just two foundation units. In May 1984 it was officially approved to train pharmacists, and in September 1984 its very first graduates finished. In 2003 it grew into a full Faculty on its own. On 29 January 2020, a newer department - Pharmaceutical Microbiology & Biotechnology - was added to keep up with modern science.',
    category: 'About Faculty',
    order: 7,
    isPublished: true
  },
  {
    question: 'What are the Vision and Mission of UNILAG and the Faculty of Pharmacy?',
    answer:
      'In plain words, UNILAG wants to be a top university known for strong learning, useful research, good character, and helping people everywhere - giving students a supportive place to compete with peers across Nigeria and the world. The Faculty of Pharmacy shares that goal: training skilled, ethical, practice-ready pharmacists who discover, make, test, and guide the safe use of medicines for Nigeria and humanity.',
    category: 'About Faculty',
    order: 8,
    isPublished: true
  },
  {
    question: 'What does the Faculty of Pharmacy stand for?',
    answer:
      'Pharmacy here puts patients first and is built on real science. Students learn how to make, package, store, check, and give out medicines safely - and how to explain medicines clearly to patients and other health workers. The training blends classroom lectures, hands-on lab work, hospital and community experience, research, and teamwork.',
    category: 'About Faculty',
    order: 9,
    isPublished: true
  },
  {
    question: 'What welfare support is available to Pharmacy students?',
    answer:
      'Two big university programmes support you: (1) Work Study Programme (WSP), which lets you work 2 hours in a lab during free periods to earn extra money for school expenses; and (2) Enhanced Student Insurance, which protects students wherever they are. University-wide welfare is overseen by the Student Affairs Division, and inside the Faculty by the Dean.',
    category: 'Student Welfare',
    order: 10,
    isPublished: true
  },
  {
    question: 'Who do I talk to if I have an academic problem or complaint?',
    answer:
      'The Faculty runs an open-door policy. Start with your Course Adviser (your main guide for studies, study habits, and exam prep), or speak to the Sub-Dean or Dean. You can also use the University Counselling Centre, lodge formal complaints with Quality Assurance & SERVICOM, or raise issues at regular staff–student interactive sessions.',
    category: 'Student Welfare',
    order: 11,
    isPublished: true
  },
  {
    question: 'What is the Faculty of Pharmacy dress code?',
    answer:
      'Pharmacy students are expected to dress like future professionals. Men: shirt and tie, no sagging, neat simple haircut (no blowouts, jerry curls, sheen, or dreadlocks), clean shave (no beards), and no ear piercings. Women: neat simple hairstyle (no bogus or colored hair), no extra-long or wild-colored nails, and no false eyelashes (they can scratch and damage microscope eyepieces!). For matriculation, induction, and graduation, wear decent clothes and your academic gown. Lecturers can turn away improperly dressed students, and repeat cases go to the Disciplinary Committee.',
    category: 'Rules & Dress Code',
    order: 12,
    isPublished: true
  },
  {
    question: 'Which general UNILAG courses must Pharmacy students take?',
    answer:
      'Required general courses (2 units each) include: GST 111 Communication in English (100L), GST 112 Nigerian Peoples and Cultures (100L), ENT 211 Entrepreneurship and Innovation (100L/200L), GST 212 Philosophy, Logic and Human Existence (200L), GST 312 Peace and Conflict Resolution (300L), and ENT 312 Venture Creation (300L). Courses not taught inside Pharmacy are taken in the matching UNILAG department.',
    category: 'Courses',
    order: 13,
    isPublished: true
  },
  {
    question: 'What do the 3-letter course codes in Pharmacy stand for?',
    answer:
      'Here is the quick guide: PCH (Pharmaceutical Chemistry - designing and testing medicines), PCT (Pharmaceutics - turning drugs into tablets, syrups, and injections), PCG (Pharmacognosy - medicines from plants and nature), PHM (Pharmaceutical Microbiology & Biotechnology - germs, sterility, and biotech drugs), CLI (Clinical Pharmacy & Biopharmacy - helping patients use medicines safely), PHA (Pharmacology - how drugs work in the body), SAP (Pharmacy Administration - running pharmacies and health rules), BTG (Biotechnology), PIO (Physiology), ANA (Anatomy), BCH (Biochemistry), PAT (Pathology), SWS (SIWES industrial training), COS (Computing), ZOO (Zoology), GST (General Studies), and PAA (Pharm. D. Project).',
    category: 'Courses',
    order: 14,
    isPublished: true
  },
  {
    question: 'How do exams, tests, and pass marks work in Pharmacy?',
    answer:
      'Every course has an end-of-semester exam. Tests, reports, and classwork (Continuous Assessment) count for 30% of your final score, and the final exam makes up the remaining 70%. The normal pass mark for compulsory courses is 50% (grade C). However, to meet Pharmacy Council of Nigeria (PCN) rules, you must score at least 60% in Dispensing Practicals (PCT-CM 203, 204, 303, and 306) and Forensic Pharmacy (CLI 323). If you fail a compulsory course, you repeat it the next time the department offers it.',
    category: 'Exams & Grading',
    order: 15,
    isPublished: true
  },
  {
    question: 'How are grades, GP, GPA, and CGPA calculated?',
    answer:
      'Courses are worth between 1 and 3 credit units. Scoring scale: 70–100% is A (5 points), 60–69% is B (4), 50–59% is C (3), 45–49% is D (2), 40–44% is E (1), and below 50% counts as F (0) for Pharmacy pass/fail. Grade Point (GP) = grade points × credit units. Your Semester GPA = total GP ÷ total credit units for that semester. Your CGPA = total GP across all semesters ÷ total credit units taken so far. A CGPA of 2.50–5.00 is PASS; 0.00–2.49 is FAIL.',
    category: 'Exams & Grading',
    order: 16,
    isPublished: true
  },
  {
    question: 'What do Good Standing, Warning, Probation, and Withdrawal mean?',
    answer:
      'Good Standing: Both your semester GPA and CGPA are 2.50 or higher. Warning (not for 1st-year entrants): You were in Good Standing, your CGPA is still 2.50+, but this semester dipped below 2.50. Probation: You drop onto Probation if (a) you were on Warning and scored below 2.50 again, (b) you were in Good Standing and BOTH your GPA and CGPA fell below 2.50, or (c) you were on Probation, scored 2.50+ this semester, but your CGPA is still below 2.50 (2nd Probation). Withdrawal (asked to leave): You must withdraw if (a) you have 2 consecutive probations and your CGPA is still below 2.50 on the 3rd check (even with a 2.50+ semester), (b) you were on Probation and your semester GPA drops below 2.50 again, or (c) you are absent for 3 consecutive semesters.',
    category: 'Exams & Grading',
    order: 17,
    isPublished: true
  },
  {
    question: 'What are the rules for new students (100L UTME, 200L Direct Entry) and moving to 200L?',
    answer:
      'To move from 100L into 200L Pharmacy, you must score at least 50% in every single 100L course (including GST) AND have a CGPA of at least 2.50. For first-year entrants (100L UTME or 200L Direct Entry): (1) 1st semester below 2.50 = Probation; 2nd semester below 2.50 = Withdrawal. (2) 1st semester 2.50+, 2nd semester below 2.50 = Probation; next semester below 2.50 = Withdrawal. (3) 1st semester below 2.50 = Probation; 2nd semester 2.50+ but CGPA still below 2.50 = 2nd Probation; next semester CGPA still below 2.50 = Withdrawal.',
    category: 'Exams & Grading',
    order: 18,
    isPublished: true
  },
  {
    question: 'What is required for the Final Year (600L) Pharm. D. Project?',
    answer:
      'In Part VI (600L), you take compulsory courses, one research project, and at least one elective in that same subject area. Your department assigns a supervisor. You will do background reading, run experiments, analyze results, and submit a typed and bound project report of 30–60 pages. Afterwards, you present a seminar and take an oral exam in front of a panel of departmental examiners before your final mark is awarded.',
    category: 'Courses',
    order: 19,
    isPublished: true
  },
  {
    question: 'What are the exact 100 Level Pharmacy courses and units?',
    answer:
      '100L 1st Semester (21 compulsory units): GST 111 Communication in English (2), BIO 101 General Biology I (2), BIO 107 Practical I (1), CHM-CM101 General Chemistry I (2), CHM 107 Practical I (1), MTH 101 Elementary Mathematics I (2), PHY-CM101 General Physics I (2), PHY-CM103 General Physics III (2), PHY-CM107 Practical III (1), PCY 101 Introduction to Pharmacy (1), COS 101 Introduction to Computing Science (3), ZOO 101 Mammalian Body (2). 100L 2nd Semester (17 compulsory units): GST 112 Nigerian Peoples and Culture (2), BIO 102 General Biology II (2), BIO 108 Practical II (1), CHM-CM102 General Chemistry II (2), CHM-CM108 Practical II (1), MTH 102 Elementary Mathematics II Calculus (2), PHY-CM102 General Physics II (2), PHY-CM104 General Physics IV (2), PHY-CM108 Practical II (1), ZOO 102 Animal Diversity (2).',
    category: 'Course Lists',
    order: 20,
    isPublished: true
  },
  {
    question: 'What are the exact 200 Level Pharmacy courses and units?',
    answer:
      '200L 1st Semester (22 compulsory units): ENT 211 Entrepreneurship and Innovation (2), LAG-ANA 211 Introduction to Anatomy (2), ANA-CM202 Histology of Basic Tissues (1), BCH-CM201 General Biochemistry I (2), BCH-CM203 Practical (1), PIO 201 Introductory Physiology and Blood (2), PCG-CM201A Introduction to Pharmacognosy (2), PCG-CM201B Practical (1), PCH 201A Physical Pharmaceutical Chemistry (2), PCH 201B Practical (1), PCT-CM 201 Pharmaceutics (2), PCT-CM 203 Dispensing Practical I (1, 60% pass mark), PHM 201A Introduction to Pharmaceutical Microbiology (2), PHM 201B Practical (1). 200L 2nd Semester (17 compulsory + 4 elective units): GST 212 Philosophy, Logic and Human Existence (2), ANA-CM203 General and Systemic Embryology (2), BCH-CM202 General Biochemistry II (2), LAG-PIO 213 Sensory and Motor Physiology (2), PIO 218 Laboratory Physiology I (1), PCH 202A Inorganic Pharmaceutical Chemistry (2), PCH 202B Practical (1), PCT-CM202 Pharmaceutical Preparations and Calculations (2), PCT-CM204 Dispensing Practical II (1, 60% pass mark), LAG-PHM 202 Microbial Culture and Identification Techniques (2). Electives: LAG-PCH 204A Organic Pharm Chem I (2), LAG-PCH 204B Practical (1), LAG-PCG 214 Crude Drugs of Biological Origin (1).',
    category: 'Course Lists',
    order: 21,
    isPublished: true
  },
  {
    question: 'What are the exact 300 Level Pharmacy courses and units?',
    answer:
      '300L 1st Semester (20 compulsory + 2 elective units): CLI 301 Biopharmaceutics and Pharmacokinetics (3, 45 LH), PCG-CM301 Pharmacognosy I (2, 30 LH), PCG-CM303 Practical (1, 45 PH), PCH-CM301 Organic Pharmaceutical Chemistry II (2, 30 LH), PCH-CM303 Practical (1, 45 PH), PCT-CM301 Physical Pharmaceutics (3, 30 LH + 45 PH), PCT-CM303 Dispensing Practical III (1, 45 PH, 60% pass mark), PHM 301 Applied Pharmaceutical Microbiology (2, 30 LH), PHM 303 Practical (1, 45 PH), SAP 301 Pharmacy Administration I (2, 30 LH), PHA 301 General Principles of Pharmacology (2, 30 LH + 45 PH). Elective: LAG-CLI 303 Introduction to Drug/Medication, Herbal and Cosmetic Misuse and Abuse (2, 30 LH). 300L 2nd Semester (23 compulsory + 2 elective units): GST 312 Peace and Conflict Resolution (2, 30 LH), ENT 312 Venture Creation (2, 15 LH + 45 PH), CLI 302 Health Psychology (1, 15 LH), PCG-CM302 Pharmacognosy II (2, 30 LH), PCG-CM304 Practical (1, 45 PH), PCH-CM302 Pharmaceutical Analysis I Non-Instrumental Methods (2, 30 LH), PCH-CM304 Practical (1, 45 PH), PCT-CM302 Rheology (1, 15 LH), PCT-CM304 Physical Pharmaceutics II (2, 30 LH), PCT-CM306 Dispensing Practical IV (1, 45 PH, 60% pass mark), PHA 302 Autonomic/Neuropharmacology (3, 30 LH + 45 PH), CLI 304 Introductory Clinical Pharmacy (2, 30 LH), CLI 306 Essentials of Nutrition (1, 15 LH), LAG-PCH304 Organic Chemistry Foundations of Drug Synthesis (2, 30 LH). Elective: LAG-PHM302 Sanitary Science (2, 15 LH).',
    category: 'Course Lists',
    order: 22,
    isPublished: true
  },
  {
    question: 'What are the exact 400 Level Pharmacy courses and units?',
    answer:
      '400L 1st Semester (22 compulsory + 2 elective units): BTG 401 Pharmaceutical Biotechnology I (2, 30 LH), BTG 403 Practical (1, 45 PH), SWS 499 SIWES Industrial Work Experience (3, 12 weeks), PAT 401 Pathology (2, 30 LH), PAT 403 Practical (1, 45 PH), PCG-CM401 General Phytochemical Methods in Drug Analysis (2, 30 LH), PCH-CM401 Pharmaceutical Analysis II Instrumental Methods (2, 30 LH), PCH-CM403 Practical (1, 45 PH), PCT-CM401 Dosage Form Evaluation and Drug Stability (3, 30 LH + 45 PH), PHA 401 Chemotherapy (2, 30 LH), SAP 401 Pharmacy Laws and Ethics (2, 30 LH), LAG-PCG 405 Evaluation and Analysis of Phytopharmaceuticals (1, 15 LH). Elective: LAG-CLI 405 Pharmacy Health Awareness Programme (2, 30 LH). 400L 2nd Semester (23 compulsory + 6 elective units): CLI 402 Pharmaceutical Immunology and Vaccines (2, 30 LH), PAT 402 Pathophysiology I (2, 30 LH), PCG-CM402 Secondary Plant Metabolites (1, 15 LH), PCG-CM404 Practical (1, 45 PH), PCH-CM402 Medicinal Chemistry I: Drug Design (2, 30 LH), PCT-CM402 Physical Pharmaceutics III (2, 30 LH), PCT-CM404 Practical (1, 45 PH), PHA 402 Cardiovascular and Endocrine Pharmacology (3, 30 LH + 45 PH), PHA 404 Clinical and Environmental Toxicology (2, 30 LH), PHA 406 Central Nervous System Pharmacology (3, 30 LH + 45 PH), PSM 402 Biostatistics and Research Methodology (2, 30 LH), SAP 402 Pharmacy Communication Skills (2, 30 LH). Electives: LAG-PCT 404 Pharmaceutics of Botanical Medicines (2, 30 LH), LAG-PCT 406 Cosmetic Science (2, 30 LH), LAG-PCG 404 Biocides of Natural Origin & Veterinary Pharmacognosy (2, 30 LH).',
    category: 'Course Lists',
    order: 23,
    isPublished: true
  },
  {
    question: 'What are the exact 500 Level Pharmacy courses and units?',
    answer:
      '500L 1st Semester (23 compulsory + 2 elective units): BTG 501 Pharmaceutical Biotechnology II (2, 30 LH), CLI 501 Pharmacotherapeutics I (2, 30 LH), CLI 503 Pharmaceutical Care (2, 30 LH), PCH-CM501 Drug Quality Assurance (2, 30 LH), PCH-CM503 Practical (1, 45 PH), PCG-CM501 Herbal, Complementary and Other Alternative Medicines (2, 30 LH), PCT-CM501 Industrial Set-Up and Formulation Processes (3, 30 LH + 45 PH), SWS 599 SIWES Industrial Work Experience (3, 12 weeks), PHM 501 Microbial Chemotherapy and Bacterial Genetics (2, 30 LH), SAP 501 Pharmacy Administration II (2, 30 LH), LAG-CLI 505 Pharmacovigilance (2, 30 LH). Elective: LAG-PCG 503 Steroids of Biological Origin (2, 30 LH). 500L 2nd Semester (23 compulsory + 8 elective units): CLI 502 Veterinary Pharmacy and Agrochemicals (3, 45 LH), CLI 504 Electronic Pharmacy (2, 30 LH), CLI 506 Clinical Pharmacy Clerkship I (3, 135 PH), CLI 508 Clinical Pharmacokinetics (3, 30 LH), PAT 510 Pathophysiology II (2, 30 LH), PCH-CM502 Medicinal Chemistry II (2, 30 LH), PCG-CM502 Clinical Pharmacognosy (1, 45 PH), PHA 502 Biochemical Pharmacology (2, 30 LH), PHM 502 Preservation and Fermentation Biotechnology (2, 30 LH), SAP 502 Pharmacoeconomics (1, 15 LH), SAP 504 Drug Informatics (2, 30 LH). Electives: LAG-PCT 506 Quality Target Product Profiling for a New Drug Application (3, 45 LH), LAG-PHM504 Bio-Vaccine Production (2, 30 LH), LAG-PHM506 Bio-Vaccine Production Practicals (1, 45 PH), LAG-PCG 504 Poisonous Plants and Mushrooms (2, 30 LH).',
    category: 'Course Lists',
    order: 24,
    isPublished: true
  },
  {
    question: 'What are the exact 600 Level (Final Year) Pharm. D. courses and units?',
    answer:
      '600L 1st Semester (17 compulsory + 5 elective units): BTG 601 Pharmacogenetics and Genomics (2, 30 LH), CLI 601 Clinical Pharmacy Clerkship II (6, 270 PH), CLI 603 Emergency Preparedness (1, 15 LH), CLI 605 Emergency Preparedness Practical (1, 45 PH), PCH 601 Radiopharmaceuticals (2, 30 LH), PCT 601 Industrial Pharmacy Practice (2, 30 LH), PCT 603 Ethical Dispensing (1, 45 PH), SAP 601 Supply Chain Management of Drugs and Other Health Commodities (2, 30 LH). Electives: LAG-CLI 607 Design, Operation and Interpretation of Clinical Trials (1, 30 LH), LAG-CLI 609 Practical (1, 45 PH), LAG-PCH-603 Synthesis and Manufacturing of APIs and PEs (2, 30 LH), LAG-PCH-605 Practical (1, 45 PH). 600L 2nd Semester (18 compulsory + 6 elective units): PAA 602 Pharm. D. Project (6, 270 PH), CLI 602 Clinical Pharmacy Clerkship III (6, 270 PH), CLI 604 Pharmacotherapeutics II (3, 45 LH), CLI 606 Public Health, Pharmacy and Pharmacoepidemiology (3, 30 LH + 45 PH). Electives: LAG-CLI 610 Advances in Clinical Pharmacy–Digital Health Care (1, 15 LH), LAG-CLI 612 Practical (1, 45 PH), LAG-PCT604 Registration and Marketing of Regulated Products (2, 30 LH), LAG-PHM602 Production of Bioagents (2, 30 LH).',
    category: 'Course Lists',
    order: 25,
    isPublished: true
  },
  {
    question: 'How many total credit units are available across the whole Pharm. D. degree (100L–600L)?',
    answer:
      'Full Pharm. D. unit breakdown (Compulsory / Elective): 100L - 1st Sem 21/0, 2nd Sem 17/0 (Total 38C / 0E). 200L - 1st Sem 22/0, 2nd Sem 17/4 (Total 39C / 4E). 300L - 1st Sem 20/2, 2nd Sem 23/2 (Total 43C / 4E). 400L - 1st Sem 22/2, 2nd Sem 23/6 (Total 45C / 8E). 500L - 1st Sem 23/2, 2nd Sem 23/8 (Total 46C / 10E). 600L - 1st Sem 17/5, 2nd Sem 18/6 (Total 35C / 11E). Grand Total across the degree: 1st Semesters 125C / 11E, 2nd Semesters 121C / 26E - overall 246 compulsory units and 37 elective units available.',
    category: 'Course Lists',
    order: 26,
    isPublished: true
  }
];

const bad = (res, message, code = 400) => res.status(code).json({ success: false, message });
const validId = (id) => typeof id === 'string' && id.trim().length > 0;
const str = (v) => (typeof v === 'string' ? v.trim() : '');

let seedPromise = null;
async function ensureDefaultFaqs() {
  try {
    const existing = await FaqItem.find({}).select('question');
    const existingSet = new Set(existing.map((f) => String(f.question || '').trim().toLowerCase()));
    const missing = DEFAULT_FAQS.filter(
      (item) => !existingSet.has(item.question.trim().toLowerCase())
    );
    if (missing.length === 0) return;
    if (!seedPromise) {
      seedPromise = (async () => {
        for (const item of missing) {
          await FaqItem.create(item);
        }
      })().finally(() => {
        seedPromise = null;
      });
    }
    await seedPromise;
  } catch (_) {
    // Non-fatal: still return empty list if seeding fails
  }
}

// ========================================================
// FAQs
// ========================================================
exports.listFaqs = async (req, res, next) => {
  try {
    await ensureDefaultFaqs();

    const q = str(req.query.q).toLowerCase();
    const category = str(req.query.category);
    const isAdmin = req.user && (req.user.role === 'admin' || req.user.role === 'moderator');
    const showAll = isAdmin && req.query.all === 'true';

    const query = {};
    if (!showAll) query.isPublished = true;
    if (category && category.toLowerCase() !== 'all') query.category = category;

    let faqs = await FaqItem.find(query).sort({ order: 1, createdAt: -1 });

    if (q) {
      faqs = faqs.filter((item) => {
        const question = String(item.question || '').toLowerCase();
        const answer = String(item.answer || '').toLowerCase();
        const cat = String(item.category || '').toLowerCase();
        return question.includes(q) || answer.includes(q) || cat.includes(q);
      });
    }

    const allPublished = showAll ? faqs : await FaqItem.find({ isPublished: true });
    const categories = Array.from(
      new Set(allPublished.map((f) => f.category).filter(Boolean))
    ).sort();

    return res.status(200).json({
      success: true,
      count: faqs.length,
      categories,
      faqs
    });
  } catch (e) {
    next(e);
  }
};

exports.createFaq = async (req, res, next) => {
  try {
    const question = str(req.body.question);
    const answer = str(req.body.answer);
    const category = str(req.body.category) || 'General';
    const order = Number.isFinite(Number(req.body.order)) ? Number(req.body.order) : 99;
    const isPublished = req.body.isPublished !== false;

    if (!question || !answer) {
      return bad(res, 'Both question and answer are required.');
    }
    if (question.length > 240) return bad(res, 'Question must be 240 characters or fewer.');
    if (answer.length > 2000) return bad(res, 'Answer must be 2000 characters or fewer.');

    const faq = await FaqItem.create({
      question,
      answer,
      category: category.slice(0, 40),
      order,
      isPublished,
      createdBy: req.user._id
    });

    return res.status(201).json({ success: true, faq });
  } catch (e) {
    next(e);
  }
};

exports.updateFaq = async (req, res, next) => {
  try {
    const { id } = req.params;
    if (!validId(id)) return bad(res, 'Invalid FAQ ID.');

    const updates = {};
    if (req.body.question !== undefined) {
      const q = str(req.body.question);
      if (!q) return bad(res, 'Question cannot be empty.');
      if (q.length > 240) return bad(res, 'Question must be 240 characters or fewer.');
      updates.question = q;
    }
    if (req.body.answer !== undefined) {
      const a = str(req.body.answer);
      if (!a) return bad(res, 'Answer cannot be empty.');
      if (a.length > 2000) return bad(res, 'Answer must be 2000 characters or fewer.');
      updates.answer = a;
    }
    if (req.body.category !== undefined) {
      updates.category = (str(req.body.category) || 'General').slice(0, 40);
    }
    if (req.body.order !== undefined && Number.isFinite(Number(req.body.order))) {
      updates.order = Number(req.body.order);
    }
    if (req.body.isPublished !== undefined) {
      updates.isPublished = Boolean(req.body.isPublished);
    }

    const faq = await FaqItem.findByIdAndUpdate(id, { $set: updates }, { new: true });
    if (!faq) return bad(res, 'FAQ item not found.', 404);

    return res.status(200).json({ success: true, faq });
  } catch (e) {
    next(e);
  }
};

exports.deleteFaq = async (req, res, next) => {
  try {
    const { id } = req.params;
    if (!validId(id)) return bad(res, 'Invalid FAQ ID.');

    const deleted = await FaqItem.findByIdAndDelete(id);
    if (!deleted) return bad(res, 'FAQ item not found.', 404);

    return res.status(200).json({ success: true, message: 'FAQ item deleted.' });
  } catch (e) {
    next(e);
  }
};

// ========================================================
// Support Tickets
// ========================================================
exports.createTicket = async (req, res, next) => {
  try {
    const subject = str(req.body.subject);
    const message = str(req.body.message);
    const category = str(req.body.category) || 'other';
    if (!subject || !message) return bad(res, 'Subject and message are required.');
    if (subject.length > 140) return bad(res, 'Subject must be 140 characters or fewer.');
    if (message.length > 2000) return bad(res, 'Message must be 2000 characters or fewer.');
    if (!TICKET_CATEGORIES.includes(category)) return bad(res, 'Invalid ticket category.');

    const ticket = await SupportTicket.create({
      user: req.user._id,
      subject,
      message,
      category,
      status: 'open'
    });
    return res.status(201).json({ success: true, ticket });
  } catch (e) {
    next(e);
  }
};

exports.listTickets = async (req, res, next) => {
  try {
    const isAdmin = req.user.role === 'admin' || req.user.role === 'moderator';
    const mine = req.query.mine === 'true';
    const status = str(req.query.status);

    const query = {};
    if (!isAdmin || mine) {
      query.user = req.user._id;
    }
    if (status && status !== 'all') {
      if (!TICKET_STATUSES.includes(status)) return bad(res, 'Invalid ticket status filter.');
      query.status = status;
    }

    const tickets = await SupportTicket.find(query)
      .populate('user', 'fullName email matricNumber level verificationStatus')
      .sort({ createdAt: -1 });

    return res.status(200).json({
      success: true,
      count: tickets.length,
      tickets
    });
  } catch (e) {
    next(e);
  }
};

exports.updateTicket = async (req, res, next) => {
  try {
    const { id } = req.params;
    if (!validId(id)) return bad(res, 'Invalid ticket ID.');

    const ticket = await SupportTicket.findById(id);
    if (!ticket) return bad(res, 'Support ticket not found.', 404);

    const updates = {};
    let notifyMessage = null;

    if (req.body.status !== undefined) {
      const nextStatus = str(req.body.status);
      if (!TICKET_STATUSES.includes(nextStatus)) {
        return bad(res, `Invalid status. Must be one of: ${TICKET_STATUSES.join(', ')}.`);
      }
      if ((ticket.status === 'resolved' || ticket.status === 'closed') && nextStatus === 'open') {
        return bad(res, `Cannot move a ${ticket.status} ticket back to open.`);
      }
      updates.status = nextStatus;
      if (nextStatus === 'resolved' || nextStatus === 'closed') {
        updates.resolvedAt = new Date();
      }
      notifyMessage = `Your support ticket "${ticket.subject}" is now marked ${nextStatus.replace('_', ' ')}.`;
    }

    if (req.body.adminResponse !== undefined) {
      const responseText = str(req.body.adminResponse);
      if (responseText.length > 2000) return bad(res, 'Admin response must be 2000 characters or fewer.');
      updates.adminResponse = responseText;
      updates.respondedBy = req.user._id;
      updates.respondedAt = new Date();
      if (responseText) {
        notifyMessage = `An admin replied to your support ticket "${ticket.subject}".`;
      }
    }

    if (Object.keys(updates).length === 0) {
      return bad(res, 'No valid ticket updates provided.');
    }

    const updated = await SupportTicket.findByIdAndUpdate(id, { $set: updates }, { new: true });
    if (updated) await updated.populate('user', 'fullName email matricNumber level verificationStatus');

    if (notifyMessage && ticket.user) {
      await sendNotification({
        recipient: ticket.user,
        sender: req.user._id,
        type: 'support_update',
        message: notifyMessage
      }).catch(() => {});
    }

    return res.status(200).json({ success: true, ticket: updated });
  } catch (e) {
    next(e);
  }
};

// ========================================================
// Feedback
// ========================================================
exports.createFeedback = async (req, res, next) => {
  try {
    const message = str(req.body.message);
    const type = str(req.body.type) || 'suggestion';
    if (!message) return bad(res, 'Feedback message is required.');
    if (message.length > 2000) return bad(res, 'Feedback message must be 2000 characters or fewer.');
    if (!FEEDBACK_TYPES.includes(type)) return bad(res, 'Invalid feedback type.');

    const doc = { user: req.user._id, type, message, status: 'new' };
    if (req.body.rating !== undefined && req.body.rating !== null && req.body.rating !== '') {
      const r = Number(req.body.rating);
      if (!Number.isInteger(r) || r < 1 || r > 5) {
        return bad(res, 'Rating must be a whole number from 1 to 5.');
      }
      doc.rating = r;
    }

    const feedback = await Feedback.create(doc);
    return res.status(201).json({ success: true, feedback });
  } catch (e) {
    next(e);
  }
};

exports.listFeedback = async (req, res, next) => {
  try {
    const status = str(req.query.status);
    const type = str(req.query.type);

    const query = {};
    if (status && status !== 'all') {
      if (!FEEDBACK_STATUSES.includes(status)) return bad(res, 'Invalid feedback status filter.');
      query.status = status;
    }
    if (type && type !== 'all') {
      if (!FEEDBACK_TYPES.includes(type)) return bad(res, 'Invalid feedback type filter.');
      query.type = type;
    }

    const feedback = await Feedback.find(query)
      .populate('user', 'fullName email matricNumber level')
      .sort({ createdAt: -1 });

    return res.status(200).json({
      success: true,
      count: feedback.length,
      feedback
    });
  } catch (e) {
    next(e);
  }
};

exports.updateFeedback = async (req, res, next) => {
  try {
    const { id } = req.params;
    if (!validId(id)) return bad(res, 'Invalid feedback ID.');

    const updates = {};
    if (req.body.status !== undefined) {
      const nextStatus = str(req.body.status);
      if (!FEEDBACK_STATUSES.includes(nextStatus)) {
        return bad(res, `Invalid status. Must be one of: ${FEEDBACK_STATUSES.join(', ')}.`);
      }
      updates.status = nextStatus;
    }
    if (req.body.adminNote !== undefined) {
      updates.adminNote = str(req.body.adminNote).slice(0, 1000);
    }
    if (Object.keys(updates).length === 0) {
      return bad(res, 'No valid feedback updates provided.');
    }

    const feedback = await Feedback.findByIdAndUpdate(id, { $set: updates }, { new: true });
    if (feedback) await feedback.populate('user', 'fullName email matricNumber level');
    if (!feedback) return bad(res, 'Feedback item not found.', 404);

    return res.status(200).json({ success: true, feedback });
  } catch (e) {
    next(e);
  }
};

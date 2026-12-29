const Course = require('../models/Course');

const FIRST = 'First Semester';
const SECOND = 'Second Semester';

function deriveOwnerDepartment(code) {
  const normalized = String(code || '').trim().toUpperCase().replace(/^LAG[-\s]+/, '');
  if (normalized.startsWith('CLI')) return 'CPH';
  if (normalized.startsWith('PCH')) return 'PCH';
  if (normalized.startsWith('PCT')) return 'PCT';
  if (normalized.startsWith('PCG')) return 'PCG';
  if (normalized.startsWith('PHM') || normalized.startsWith('BTG')) return 'PHM';
  if (normalized.startsWith('PHA')) return 'PCL';
  if (normalized.startsWith('SAP')) return 'SAP';
  return 'GEN';
}

// Helper to build a clean handbook course record
const c = (code, title, level, semester, units, status, _ignoredDept, note = '', passMark = 50) => ({
  code,
  title,
  level,
  semester,
  units,
  status, // 'C' = Compulsory, 'E' = Elective
  department: deriveOwnerDepartment(code),
  passMark,
  isActive: true,
  description: [
    status === 'C' ? 'Compulsory' : 'Elective',
    `${units} unit${units === 1 ? '' : 's'}`,
    passMark === 60 ? '60% pass mark required (PCN)' : null,
    note || null
  ]
    .filter(Boolean)
    .join(' · ')
});

/**
 * Complete official UNILAG Pharm. D. curriculum (100L–600L) transcribed
 * directly from the Faculty of Pharmacy Student Handbook.
 */
const HANDBOOK_COURSES = [
  // ============== 100 LEVEL - FIRST SEMESTER (21C) ==============
  c('GST 111', 'Communication in English', '100L', FIRST, 2, 'C', 'GEN', 'Required UNILAG general course'),
  c('BIO 101', 'General Biology I', '100L', FIRST, 2, 'C', 'GEN'),
  c('BIO 107', 'General Biology Practical I', '100L', FIRST, 1, 'C', 'GEN'),
  c('CHM-CM101', 'General Chemistry I', '100L', FIRST, 2, 'C', 'GEN'),
  c('CHM 107', 'General Chemistry Practical I', '100L', FIRST, 1, 'C', 'GEN'),
  c('MTH 101', 'Elementary Mathematics I', '100L', FIRST, 2, 'C', 'GEN'),
  c('PHY-CM101', 'General Physics I', '100L', FIRST, 2, 'C', 'GEN'),
  c('PHY-CM103', 'General Physics III', '100L', FIRST, 2, 'C', 'GEN'),
  c('PHY-CM107', 'General Physics Practical III', '100L', FIRST, 1, 'C', 'GEN'),
  c('PCY 101', 'Introduction to Pharmacy', '100L', FIRST, 1, 'C', 'GEN'),
  c('COS 101', 'Introduction to Computing Science', '100L', FIRST, 3, 'C', 'GEN'),
  c('ZOO 101', 'Mammalian Body', '100L', FIRST, 2, 'C', 'GEN'),

  // ============== 100 LEVEL - SECOND SEMESTER (17C) ==============
  c('GST 112', 'Nigerian Peoples and Culture', '100L', SECOND, 2, 'C', 'GEN', 'Required UNILAG general course'),
  c('BIO 102', 'General Biology II', '100L', SECOND, 2, 'C', 'GEN'),
  c('BIO 108', 'General Biology Practical II', '100L', SECOND, 1, 'C', 'GEN'),
  c('CHM-CM102', 'General Chemistry II', '100L', SECOND, 2, 'C', 'GEN'),
  c('CHM-CM108', 'General Chemistry Practical II', '100L', SECOND, 1, 'C', 'GEN'),
  c('MTH 102', 'Elementary Mathematics II Calculus', '100L', SECOND, 2, 'C', 'GEN'),
  c('PHY-CM102', 'General Physics II', '100L', SECOND, 2, 'C', 'GEN'),
  c('PHY-CM104', 'General Physics IV', '100L', SECOND, 2, 'C', 'GEN'),
  c('PHY-CM108', 'General Physics Practical II', '100L', SECOND, 1, 'C', 'GEN'),
  c('ZOO 102', 'Animal Diversity', '100L', SECOND, 2, 'C', 'GEN'),

  // ============== 200 LEVEL - FIRST SEMESTER (22C) ==============
  c('ENT 211', 'Entrepreneurship and Innovation', '200L', FIRST, 2, 'C', 'GEN', 'Required UNILAG general course'),
  c('LAG-ANA 211', 'Introduction to Anatomy', '200L', FIRST, 2, 'C', 'GEN'),
  c('ANA-CM202', 'Histology of Basic Tissues', '200L', FIRST, 1, 'C', 'GEN'),
  c('BCH-CM201', 'General Biochemistry I', '200L', FIRST, 2, 'C', 'GEN'),
  c('BCH-CM203', 'General Biochemistry Practical', '200L', FIRST, 1, 'C', 'GEN'),
  c('PIO 201', 'Introductory Physiology and Blood', '200L', FIRST, 2, 'C', 'GEN'),
  c('PCG-CM201A', 'Introduction to Pharmacognosy', '200L', FIRST, 2, 'C', 'PCG'),
  c('PCG-CM201B', 'Introduction to Pharmacognosy Practical', '200L', FIRST, 1, 'C', 'PCG'),
  c('PCH 201A', 'Physical Pharmaceutical Chemistry', '200L', FIRST, 2, 'C', 'PCH'),
  c('PCH 201B', 'Physical Pharmaceutical Chemistry Practical', '200L', FIRST, 1, 'C', 'PCH'),
  c('PCT-CM 201', 'Pharmaceutics', '200L', FIRST, 2, 'C', 'PCT'),
  c('PCT-CM 203', 'Dispensing Practical I', '200L', FIRST, 1, 'C', 'PCT', 'Dispensing practical', 60),
  c('PHM 201A', 'Introduction to Pharmaceutical Microbiology', '200L', FIRST, 2, 'C', 'PHM'),
  c('PHM 201B', 'Introduction to Pharmaceutical Microbiology Practical', '200L', FIRST, 1, 'C', 'PHM'),

  // ============== 200 LEVEL - SECOND SEMESTER (17C / 4E) ==============
  c('GST 212', 'Philosophy, Logic, and Human Existence', '200L', SECOND, 2, 'C', 'GEN', 'Required UNILAG general course'),
  c('ANA-CM203', 'General and Systemic Embryology', '200L', SECOND, 2, 'C', 'GEN'),
  c('BCH-CM202', 'General Biochemistry II', '200L', SECOND, 2, 'C', 'GEN'),
  c('LAG-PIO 213', 'Introduction to Sensory and Motor Physiology', '200L', SECOND, 2, 'C', 'GEN'),
  c('PIO 218', 'Introduction to Laboratory Physiology I', '200L', SECOND, 1, 'C', 'GEN'),
  c('PCH 202A', 'Inorganic Pharmaceutical Chemistry', '200L', SECOND, 2, 'C', 'PCH'),
  c('PCH 202B', 'Inorganic Pharmaceutical Chemistry Practical', '200L', SECOND, 1, 'C', 'PCH'),
  c('PCT-CM202', 'Pharmaceutical Preparations and Calculations', '200L', SECOND, 2, 'C', 'PCT'),
  c('PCT-CM204', 'Dispensing Practical II', '200L', SECOND, 1, 'C', 'PCT', 'Dispensing practical', 60),
  c('LAG-PHM 202', 'Microbial Culture and Identification Techniques', '200L', SECOND, 2, 'C', 'PHM'),
  c('LAG-PCH 204A', 'Organic Pharmaceutical Chemistry I', '200L', SECOND, 2, 'E', 'PCH'),
  c('LAG-PCH 204B', 'Organic Pharmaceutical Chemistry I Practical', '200L', SECOND, 1, 'E', 'PCH'),
  c('LAG-PCG 214', 'Introduction to Crude Drugs of Biological Origin', '200L', SECOND, 1, 'E', 'PCG'),

  // ============== 300 LEVEL - FIRST SEMESTER (20C / 2E) ==============
  c('CLI 301', 'Biopharmaceutics and Pharmacokinetics', '300L', FIRST, 3, 'C', 'CPH', '45 LH'),
  c('PCG-CM301', 'Pharmacognosy I', '300L', FIRST, 2, 'C', 'PCG', '30 LH'),
  c('PCG-CM303', 'Pharmacognosy I Practical', '300L', FIRST, 1, 'C', 'PCG', '45 PH'),
  c('PCH-CM301', 'Organic Pharmaceutical Chemistry II', '300L', FIRST, 2, 'C', 'PCH', '30 LH'),
  c('PCH-CM303', 'Organic Pharmaceutical Chemistry II Practical', '300L', FIRST, 1, 'C', 'PCH', '45 PH'),
  c('PCT-CM301', 'Physical Pharmaceutics', '300L', FIRST, 3, 'C', 'PCT', '30 LH, 45 PH'),
  c('PCT-CM303', 'Dispensing Practical III', '300L', FIRST, 1, 'C', 'PCT', '45 PH', 60),
  c('PHM 301', 'Applied Pharmaceutical Microbiology', '300L', FIRST, 2, 'C', 'PHM', '30 LH'),
  c('PHM 303', 'Applied Pharmaceutical Microbiology Practical', '300L', FIRST, 1, 'C', 'PHM', '45 PH'),
  c('SAP 301', 'Pharmacy Administration I', '300L', FIRST, 2, 'C', 'SAP', '30 LH'),
  c('PHA 301', 'General Principles of Pharmacology', '300L', FIRST, 2, 'C', 'PCL', '30 LH, 45 PH'),
  c('LAG-CLI 303', 'Introduction to Drug/Medication, Herbal and Cosmetic Misuse and Abuse', '300L', FIRST, 2, 'E', 'CPH', '30 LH'),

  // ============== 300 LEVEL - SECOND SEMESTER (23C / 2E) ==============
  c('GST 312', 'Peace and Conflict Resolution', '300L', SECOND, 2, 'C', 'GEN', '30 LH · Required UNILAG general course'),
  c('ENT 312', 'Venture Creation', '300L', SECOND, 2, 'C', 'GEN', '15 LH, 45 PH · Required UNILAG general course'),
  c('CLI 302', 'Health Psychology', '300L', SECOND, 1, 'C', 'CPH', '15 LH'),
  c('PCG-CM302', 'Pharmacognosy II', '300L', SECOND, 2, 'C', 'PCG', '30 LH'),
  c('PCG-CM304', 'Pharmacognosy II Practical', '300L', SECOND, 1, 'C', 'PCG', '45 PH'),
  c('PCH-CM302', 'Pharmaceutical Analysis I (Non-Instrumental Methods)', '300L', SECOND, 2, 'C', 'PCH', '30 LH'),
  c('PCH-CM304', 'Pharmaceutical Analysis I (Non-Instrumental Methods) Practical', '300L', SECOND, 1, 'C', 'PCH', '45 PH'),
  c('PCT-CM302', 'Rheology', '300L', SECOND, 1, 'C', 'PCT', '15 LH'),
  c('PCT-CM304', 'Physical Pharmaceutics II', '300L', SECOND, 2, 'C', 'PCT', '30 LH'),
  c('PCT-CM306', 'Dispensing Practical IV', '300L', SECOND, 1, 'C', 'PCT', '45 PH', 60),
  c('PHA 302', 'Autonomic/Neuropharmacology', '300L', SECOND, 3, 'C', 'PCL', '30 LH, 45 PH'),
  c('CLI 304', 'Introductory Clinical Pharmacy', '300L', SECOND, 2, 'C', 'CPH', '30 LH'),
  c('CLI 306', 'Essentials of Nutrition', '300L', SECOND, 1, 'C', 'CPH', '15 LH'),
  c('LAG-PCH304', 'Organic Chemistry Foundations of Drug Synthesis', '300L', SECOND, 2, 'C', 'PCH', '30 LH'),
  c('LAG-PHM302', 'Sanitary Science', '300L', SECOND, 2, 'E', 'PHM', '15 LH'),

  // ============== 400 LEVEL - FIRST SEMESTER (22C / 2E) ==============
  c('BTG 401', 'Pharmaceutical Biotechnology I', '400L', FIRST, 2, 'C', 'PHM', '30 LH'),
  c('BTG 403', 'Pharmaceutical Biotechnology I Practical', '400L', FIRST, 1, 'C', 'PHM', '45 PH'),
  c('SWS 499', 'SIWES (Students Industrial Work Experience)', '400L', FIRST, 3, 'C', 'GEN', '12 weeks industrial placement'),
  c('PAT 401', 'Pathology', '400L', FIRST, 2, 'C', 'GEN', '30 LH'),
  c('PAT 403', 'Pathology Practical', '400L', FIRST, 1, 'C', 'GEN', '45 PH'),
  c('PCG-CM401', 'General Phytochemical Methods in Drug Analysis', '400L', FIRST, 2, 'C', 'PCG', '30 LH'),
  c('PCH-CM401', 'Pharmaceutical Analysis II (Instrumental Methods)', '400L', FIRST, 2, 'C', 'PCH', '30 LH'),
  c('PCH-CM403', 'Pharmaceutical Analysis II (Instrumental Methods) Practical', '400L', FIRST, 1, 'C', 'PCH', '45 PH'),
  c('PCT-CM401', 'Dosage Form Evaluation and Drug Stability', '400L', FIRST, 3, 'C', 'PCT', '30 LH, 45 PH'),
  c('PHA 401', 'Chemotherapy', '400L', FIRST, 2, 'C', 'PCL', '30 LH'),
  c('SAP 401', 'Pharmacy Laws and Ethics', '400L', FIRST, 2, 'C', 'SAP', '30 LH'),
  c('LAG-PCG 405', 'Evaluation and Analysis of Phytopharmaceuticals', '400L', FIRST, 1, 'C', 'PCG', '15 LH'),
  c('LAG-CLI 405', 'Pharmacy Health Awareness Programme', '400L', FIRST, 2, 'E', 'CPH', '30 LH'),

  // ============== 400 LEVEL - SECOND SEMESTER (23C / 6E) ==============
  c('CLI 402', 'Pharmaceutical Immunology and Vaccines', '400L', SECOND, 2, 'C', 'CPH', '30 LH'),
  c('PAT 402', 'Pathophysiology I', '400L', SECOND, 2, 'C', 'GEN', '30 LH'),
  c('PCG-CM402', 'Secondary Plant Metabolites', '400L', SECOND, 1, 'C', 'PCG', '15 LH'),
  c('PCG-CM404', 'Secondary Plant Metabolites Practical', '400L', SECOND, 1, 'C', 'PCG', '45 PH'),
  c('PCH-CM402', 'Medicinal Chemistry I: Drug Design', '400L', SECOND, 2, 'C', 'PCH', '30 LH'),
  c('PCT-CM402', 'Physical Pharmaceutics III', '400L', SECOND, 2, 'C', 'PCT', '30 LH'),
  c('PCT-CM404', 'Physical Pharmaceutics III Practical', '400L', SECOND, 1, 'C', 'PCT', '45 PH'),
  c('PHA 402', 'Cardiovascular and Endocrine Pharmacology', '400L', SECOND, 3, 'C', 'PCL', '30 LH, 45 PH'),
  c('PHA 404', 'Clinical and Environmental Toxicology', '400L', SECOND, 2, 'C', 'PCL', '30 LH'),
  c('PHA 406', 'Central Nervous System Pharmacology', '400L', SECOND, 3, 'C', 'PCL', '30 LH, 45 PH'),
  c('PSM 402', 'Biostatistics and Research Methodology', '400L', SECOND, 2, 'C', 'GEN', '30 LH'),
  c('SAP 402', 'Pharmacy Communication Skills', '400L', SECOND, 2, 'C', 'SAP', '30 LH'),
  c('LAG-PCT 404', 'Pharmaceutics of Botanical Medicines', '400L', SECOND, 2, 'E', 'PCT', '30 LH'),
  c('LAG-PCT 406', 'Cosmetic Science', '400L', SECOND, 2, 'E', 'PCT', '30 LH'),
  c('LAG-PCG 404', 'Biocides of Natural Origin & Veterinary Pharmacognosy', '400L', SECOND, 2, 'E', 'PCG', '30 LH'),

  // ============== 500 LEVEL - FIRST SEMESTER (23C / 2E) ==============
  c('BTG 501', 'Pharmaceutical Biotechnology II', '500L', FIRST, 2, 'C', 'PHM', '30 LH'),
  c('CLI 501', 'Pharmacotherapeutics I', '500L', FIRST, 2, 'C', 'CPH', '30 LH'),
  c('CLI 503', 'Pharmaceutical Care', '500L', FIRST, 2, 'C', 'CPH', '30 LH'),
  c('PCH-CM501', 'Drug Quality Assurance', '500L', FIRST, 2, 'C', 'PCH', '30 LH'),
  c('PCH-CM503', 'Drug Quality Assurance Practical', '500L', FIRST, 1, 'C', 'PCH', '45 PH'),
  c('PCG-CM501', 'Herbal, Complementary and Other Alternative Medicines', '500L', FIRST, 2, 'C', 'PCG', '30 LH'),
  c('PCT-CM501', 'Industrial Set-Up and Formulation Processes', '500L', FIRST, 3, 'C', 'PCT', '30 LH, 45 PH'),
  c('SWS 599', 'SIWES (Students Industrial Work Experience)', '500L', FIRST, 3, 'C', 'GEN', '12 weeks industrial placement'),
  c('PHM 501', 'Microbial Chemotherapy and Bacterial Genetics', '500L', FIRST, 2, 'C', 'PHM', '30 LH'),
  c('SAP 501', 'Pharmacy Administration II', '500L', FIRST, 2, 'C', 'SAP', '30 LH'),
  c('LAG-CLI 505', 'Pharmacovigilance', '500L', FIRST, 2, 'C', 'CPH', '30 LH'),
  c('LAG-PCG 503', 'Steroids of Biological Origin', '500L', FIRST, 2, 'E', 'PCG', '30 LH'),

  // ============== 500 LEVEL - SECOND SEMESTER (23C / 8E) ==============
  c('CLI 502', 'Veterinary Pharmacy and Agrochemicals', '500L', SECOND, 3, 'C', 'CPH', '45 LH'),
  c('CLI 504', 'Electronic Pharmacy', '500L', SECOND, 2, 'C', 'CPH', '30 LH'),
  c('CLI 506', 'Clinical Pharmacy Clerkship I', '500L', SECOND, 3, 'C', 'CPH', '135 PH'),
  c('CLI 508', 'Clinical Pharmacokinetics', '500L', SECOND, 3, 'C', 'CPH', '30 LH'),
  c('PAT 510', 'Pathophysiology II', '500L', SECOND, 2, 'C', 'GEN', '30 LH'),
  c('PCH-CM502', 'Medicinal Chemistry II', '500L', SECOND, 2, 'C', 'PCH', '30 LH'),
  c('PCG-CM502', 'Clinical Pharmacognosy', '500L', SECOND, 1, 'C', 'PCG', '45 PH'),
  c('PHA 502', 'Biochemical Pharmacology', '500L', SECOND, 2, 'C', 'PCL', '30 LH'),
  c('PHM 502', 'Preservation and Fermentation Biotechnology', '500L', SECOND, 2, 'C', 'PHM', '30 LH'),
  c('SAP 502', 'Pharmacoeconomics', '500L', SECOND, 1, 'C', 'SAP', '15 LH'),
  c('SAP 504', 'Drug Informatics', '500L', SECOND, 2, 'C', 'SAP', '30 LH'),
  c('LAG-PCT 506', 'Quality Target Product Profiling for a New Drug Application', '500L', SECOND, 3, 'E', 'PCT', '45 LH'),
  c('LAG-PHM504', 'Bio-Vaccine Production', '500L', SECOND, 2, 'E', 'PHM', '30 LH'),
  c('LAG-PHM506', 'Bio-Vaccine Production Practicals', '500L', SECOND, 1, 'E', 'PHM', '45 PH'),
  c('LAG-PCG 504', 'Poisonous Plants and Mushrooms', '500L', SECOND, 2, 'E', 'PCG', '30 LH'),

  // ============== 600 LEVEL - FIRST SEMESTER (17C / 5E) ==============
  c('BTG 601', 'Pharmacogenetics and Genomics', '600L', FIRST, 2, 'C', 'PHM', '30 LH'),
  c('CLI 601', 'Clinical Pharmacy Clerkship II', '600L', FIRST, 6, 'C', 'CPH', '270 PH'),
  c('CLI 603', 'Emergency Preparedness', '600L', FIRST, 1, 'C', 'CPH', '15 LH'),
  c('CLI 605', 'Emergency Preparedness Practical', '600L', FIRST, 1, 'C', 'CPH', '45 PH'),
  c('PCH 601', 'Radiopharmaceuticals', '600L', FIRST, 2, 'C', 'PCH', '30 LH'),
  c('PCT 601', 'Industrial Pharmacy Practice', '600L', FIRST, 2, 'C', 'PCT', '30 LH'),
  c('PCT 603', 'Ethical Dispensing', '600L', FIRST, 1, 'C', 'PCT', '45 PH'),
  c('SAP 601', 'Supply Chain Management of Drugs and Other Health Commodities', '600L', FIRST, 2, 'C', 'SAP', '30 LH'),
  c('LAG-CLI 607', 'Design, Operation and Interpretation of Clinical Trials', '600L', FIRST, 1, 'E', 'CPH', '30 LH'),
  c('LAG-CLI 609', 'Design, Operation and Interpretation of Clinical Trials Practical', '600L', FIRST, 1, 'E', 'CPH', '45 PH'),
  c('LAG-PCH-603', 'Synthesis and Manufacturing of APIs and PEs', '600L', FIRST, 2, 'E', 'PCH', '30 LH'),
  c('LAG-PCH-605', 'Synthesis and Manufacturing of APIs and PEs Practical', '600L', FIRST, 1, 'E', 'PCH', '45 PH'),

  // ============== 600 LEVEL - SECOND SEMESTER (18C / 6E) ==============
  c('PAA 602', 'Pharm. D. Project', '600L', SECOND, 6, 'C', 'GEN', '270 PH · 30–60 page bound report, seminar & oral exam'),
  c('CLI 602', 'Clinical Pharmacy Clerkship III', '600L', SECOND, 6, 'C', 'CPH', '270 PH'),
  c('CLI 604', 'Pharmacotherapeutics II', '600L', SECOND, 3, 'C', 'CPH', '45 LH'),
  c('CLI 606', 'Public Health, Pharmacy and Pharmacoepidemiology', '600L', SECOND, 3, 'C', 'CPH', '30 LH, 45 PH'),
  c('LAG-CLI 610', 'Advances in Clinical Pharmacy–Digital Health Care', '600L', SECOND, 1, 'E', 'CPH', '15 LH'),
  c('LAG-CLI 612', 'Advances in Clinical Pharmacy–Digital Health Care Practical', '600L', SECOND, 1, 'E', 'CPH', '45 PH'),
  c('LAG-PCT604', 'Registration and Marketing of Regulated Products', '600L', SECOND, 2, 'E', 'PCT', '30 LH'),
  c('LAG-PHM602', 'Production of Bioagents', '600L', SECOND, 2, 'E', 'PHM', '30 LH')
];

let courseSeedPromise = null;

function handbookCourseId(code) {
  return `hb_${String(code || '').trim().toUpperCase().replace(/[^A-Z0-9]+/g, '_').replace(/^_|_$/g, '').toLowerCase()}`;
}

/**
 * Idempotently ensure every official UNILAG Pharm. D. course (100L–600L)
 * exists EXACTLY ONCE in the `courses` table and belongs to its true owning department.
 * Uses deterministic primary keys so concurrent serverless cold starts can never duplicate rows,
 * and self-heals any existing duplicate rows automatically.
 */
async function ensureHandbookCourses({ force = false } = {}) {
  if (!force && process.env.NODE_ENV === 'test') return;
  try {
    const existing = await Course.find({}).select('code department status passMark');
    const byCode = new Map();
    const duplicateIds = [];

    for (const row of existing) {
      const key = String(row.code || '').trim().toUpperCase();
      if (!key) continue;
      if (byCode.has(key)) {
        // Prefer keeping deterministic handbook ID row if present
        const current = byCode.get(key);
        const expectedId = handbookCourseId(key);
        if (String(row._id) === expectedId && String(current._id) !== expectedId) {
          duplicateIds.push(current._id);
          byCode.set(key, row);
        } else {
          duplicateIds.push(row._id);
        }
      } else {
        byCode.set(key, row);
      }
    }

    const missing = HANDBOOK_COURSES.filter(
      (item) => !byCode.has(item.code.trim().toUpperCase())
    );
    const wrongDept = HANDBOOK_COURSES.filter((item) => {
      const row = byCode.get(item.code.trim().toUpperCase());
      if (!row) return false;
      return (
        String(row.department || '').trim().toUpperCase() !== item.department ||
        row.status !== item.status ||
        row.passMark !== item.passMark
      );
    });

    if (duplicateIds.length === 0 && missing.length === 0 && wrongDept.length === 0) return;

    if (!courseSeedPromise) {
      courseSeedPromise = (async () => {
        for (const dupId of duplicateIds) {
          try {
            await Course.findByIdAndDelete(dupId);
          } catch (_) {
            // Ignore if already removed by another concurrent worker
          }
        }
        for (const item of missing) {
          try {
            await Course.create({
              _id: handbookCourseId(item.code),
              ...item
            });
          } catch (err) {
            const msg = String(err?.message || '');
            if (err?.code === 11000 || msg.includes('UNIQUE constraint') || msg.includes('SQLITE_CONSTRAINT')) {
              // Another worker inserted this exact handbook course concurrently - safe to ignore
              continue;
            }
          }
        }
        for (const item of wrongDept) {
          const row = byCode.get(item.code.trim().toUpperCase());
          if (row) {
            await Course.findByIdAndUpdate(row._id, {
              department: item.department,
              status: item.status,
              passMark: item.passMark
            });
          }
        }
      })().finally(() => {
        courseSeedPromise = null;
      });
    }
    await courseSeedPromise;
  } catch (_) {
    // Non-fatal: still serve existing courses if seeding fails
  }
}

module.exports = {
  deriveOwnerDepartment,
  handbookCourseId,
  HANDBOOK_COURSES,
  ensureHandbookCourses
};

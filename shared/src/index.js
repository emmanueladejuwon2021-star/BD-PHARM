/**
 * BD-Pharm / UNILAG Shared Constants
 * Strict product boundaries and domain entities
 */

const {
  MATERIAL_TYPES,
  SEARCH_TYPES,
  NOTIFICATION_TYPES,
  ANNOUNCEMENT_CATEGORIES,
  ANNOUNCEMENT_PRIORITIES,
  REPORT_CONTENT_TYPES,
  REPORT_REASONS,
  REPORT_STATUSES
} = require('./constants');

// Eligible student academic levels in UNILAG Faculty of Pharmacy (Pharm. D.)
const ELIGIBLE_LEVELS = ['200L', '300L', '400L', '500L', '600L'];

// Target audience levels for discussion posts
const POST_AUDIENCE_LEVELS = ['All Levels', '200L', '300L', '400L', '500L', '600L'];

// System roles
const USER_ROLES = {
  STUDENT: 'student',
  LEVEL_REP: 'level_rep',
  PANS_EXEC: 'pans_exec',
  MODERATOR: 'moderator',
  ADMIN: 'admin'
};

// Verification status lifecycle
const VERIFICATION_STATUS = {
  UNVERIFIED: 'unverified',
  PENDING: 'pending',
  VERIFIED: 'verified',
  REJECTED: 'rejected'
};

// Discussion Post Categories (EPIC-006 & EPIC-007)
const POST_CATEGORIES = [
  'Academic Discussion',
  'Exam Preparation',
  'Lab & Practical',
  'General Announcement',
  'PANS Official',
  'Student Life'
];

// Feed Sort Options
const FEED_SORT_OPTIONS = ['latest', 'popular'];

// Materials Vault categories
const MATERIAL_CATEGORIES = [
  'Lecture Notes',
  'Past Questions',
  'Lab Manuals & Reports',
  'Summaries',
  'Textbook References',
  'Exam Study Guides'
];

// Document verification acceptable types
const VERIFICATION_DOC_TYPES = [
  'Faculty ID Card',
  'UNILAG Student ID Card',
  'Course Registration Form (Duly Signed)',
  'Docket / Exam Slip'
];

// UNILAG Faculty of Pharmacy Academic Departments (EPIC-004)
const DEPARTMENTS = [
  {
    code: 'CPH',
    name: 'Clinical Pharmacy and Biopharmacy',
    description: 'Helping patients use medicines safely in hospitals and communities, and choosing the right dose (owns CLI courses).'
  },
  {
    code: 'PCH',
    name: 'Pharmaceutical Chemistry',
    description: 'The chemistry of medicines — how drugs are designed, made, and checked for purity and quality (owns PCH courses).'
  },
  {
    code: 'PCT',
    name: 'Pharmaceutics and Pharmaceutical Technology',
    description: 'Turning raw medicine ingredients into real tablets, capsules, syrups, creams, and safe injections (owns PCT courses).'
  },
  {
    code: 'PCG',
    name: 'Pharmacognosy',
    description: 'Studying medicines from plants and nature, and checking that herbal products are safe and genuine (owns PCG courses).'
  },
  {
    code: 'PHM',
    name: 'Pharmaceutical Microbiology and Biotechnology',
    description: 'Germs, sterile products, antimicrobial drugs, vaccines, and biotechnology medicines (created Jan 2020; owns PHM & BTG courses).'
  },
  {
    code: 'PCL',
    name: 'Pharmacology, Therapeutics and Toxicology',
    description: 'How medicines work inside the body, what they treat, and understanding side effects or poisons (owns PHA courses).'
  },
  {
    code: 'SAP',
    name: 'Pharmacy Administration and Social Pharmacy',
    description: 'Pharmacy laws, ethics, supply chain, drug informatics, communication, and running pharmacies (owns SAP courses).'
  },
  {
    code: 'GEN',
    name: 'General & Cognate Courses',
    description: 'Shared university and basic science courses taught outside core Pharmacy departments (GST, ENT, BIO, CHM, PHY, MTH, ANA, PIO, BCH, PAT, COS, ZOO, PSM, SWS, PCY, PAA).'
  }
];

// Academic Semesters
const SEMESTERS = ['First Semester', 'Second Semester'];

module.exports = {
  ELIGIBLE_LEVELS,
  POST_AUDIENCE_LEVELS,
  USER_ROLES,
  VERIFICATION_STATUS,
  POST_CATEGORIES,
  FEED_SORT_OPTIONS,
  MATERIAL_CATEGORIES,
  MATERIAL_TYPES,
  SEARCH_TYPES,
  NOTIFICATION_TYPES,
  ANNOUNCEMENT_CATEGORIES,
  ANNOUNCEMENT_PRIORITIES,
  REPORT_CONTENT_TYPES,
  REPORT_REASONS,
  REPORT_STATUSES,
  VERIFICATION_DOC_TYPES,
  DEPARTMENTS,
  SEMESTERS,
  isValidMaterialType: (type) => require('./validation').isValidMaterialType(type),
  isValidSearchType: (type) => require('./validation').isValidSearchType(type),
  isValidNotificationType: (type) => require('./validation').isValidNotificationType(type),
  isValidAnnouncementCategory: (cat) => require('./validation').isValidAnnouncementCategory(cat),
  isValidAnnouncementPriority: (prio) => require('./validation').isValidAnnouncementPriority(prio),
  isValidReportContentType: (t) => require('./validation').isValidReportContentType(t),
  isValidReportReason: (r) => require('./validation').isValidReportReason(r),
  isValidUnilagEmail: (e) => require('./validation').isValidUnilagEmail(e),
  isValidMatricNumber: (m) => require('./validation').isValidMatricNumber(m),
  isValidLevel: (l) => require('./validation').isValidLevel(l),
  isValidDepartmentCode: (c) => require('./validation').isValidDepartmentCode(c),
  isValidVerificationDocType: (d) => require('./validation').isValidVerificationDocType(d),
  normalizeFullName: (n) => require('./validation').normalizeFullName(n),
  isValidFullName: (n) => require('./validation').isValidFullName(n),
  isValidStudentPhotoUrl: (u) => require('./validation').isValidStudentPhotoUrl(u),
  isValidProofDocumentUrl: (u) => require('./validation').isValidProofDocumentUrl(u)
};

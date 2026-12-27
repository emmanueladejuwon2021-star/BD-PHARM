/**
 * Shared test fixtures for backend integration tests.
 * Keeps sign-up proof document payloads consistent with the real
 * student verification requirement (UNILAG ID / proof doc + student photo).
 */
const TINY_PNG_DATA_URI =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=';

const TEST_PROOF_FIELDS = {
  documentType: 'UNILAG Student ID Card',
  documentUrl: TINY_PNG_DATA_URI,
  fileName: 'test-student-id.png',
  studentPhotoUrl: TINY_PNG_DATA_URI,
  studentPhotoName: 'test-selfie.png'
};

module.exports = {
  TINY_PNG_DATA_URI,
  TEST_PROOF_FIELDS
};

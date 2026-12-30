const { isSafePushEndpoint } = require('../src/services/pushService');
const { validateQuestions, publicQuestions, scoreAnswers } = require('../src/services/quizEngine');
const { hasValidFileSignature } = require('../src/middleware/uploadMiddleware');

describe('Security & Edge-Case Guards Regression Tests', () => {
  describe('pushService.isSafePushEndpoint', () => {
    it('allows real HTTPS push service endpoints including fcm.googleapis.com', () => {
      expect(isSafePushEndpoint('https://fcm.googleapis.com/fcm/send/abc')).toBe(true);
      expect(isSafePushEndpoint('https://updates.push.services.mozilla.com/wpush/v2/xyz')).toBe(true);
      expect(isSafePushEndpoint('https://wns2-par02p.notify.windows.com/w/?token=123')).toBe(true);
      expect(isSafePushEndpoint('https://[2606:4700:4700::1111]/push')).toBe(true);
    });

    it('blocks non-HTTPS, localhost, private IPv4, IPv6, and IPv4-mapped IPv6 SSRF targets', () => {
      expect(isSafePushEndpoint('http://fcm.googleapis.com/fcm/send/abc')).toBe(false);
      expect(isSafePushEndpoint('https://localhost/push')).toBe(false);
      expect(isSafePushEndpoint('https://internal.local/push')).toBe(false);
      expect(isSafePushEndpoint('https://127.0.0.1/push')).toBe(false);
      expect(isSafePushEndpoint('https://10.0.0.1/push')).toBe(false);
      expect(isSafePushEndpoint('https://100.64.0.1/push')).toBe(false);
      expect(isSafePushEndpoint('https://169.254.169.254/latest/meta-data')).toBe(false);
      expect(isSafePushEndpoint('https://172.16.0.1/push')).toBe(false);
      expect(isSafePushEndpoint('https://192.168.1.1/push')).toBe(false);
      expect(isSafePushEndpoint('https://[::1]/push')).toBe(false);
      expect(isSafePushEndpoint('https://[::]/push')).toBe(false);
      expect(isSafePushEndpoint('https://[::ffff:127.0.0.1]/push')).toBe(false);
      expect(isSafePushEndpoint('https://[::ffff:169.254.169.254]/push')).toBe(false);
      expect(isSafePushEndpoint('https://[fc00::1]/push')).toBe(false);
      expect(isSafePushEndpoint('https://[fd12::1]/push')).toBe(false);
      expect(isSafePushEndpoint('https://[fe80::1]/push')).toBe(false);
      expect(isSafePushEndpoint('not-a-url')).toBe(false);
    });
  });

  describe('quizEngine question IDs', () => {
    it('assigns unique _id values when missing and preserves existing _id values', () => {
      const { error, questions } = validateQuestions([
        { text: 'Q1?', options: ['A', 'B'], correctIndex: 0 },
        { _id: 'custom-q-2', text: 'Q2?', options: ['X', 'Y'], correctIndex: 1 }
      ]);
      expect(error).toBeUndefined();
      expect(questions).toHaveLength(2);
      expect(typeof questions[0]._id).toBe('string');
      expect(questions[0]._id.length).toBeGreaterThan(0);
      expect(questions[1]._id).toBe('custom-q-2');

      const pub = publicQuestions(questions);
      expect(pub[0]._id).toBe(questions[0]._id);
      expect(pub[0].correctIndex).toBeUndefined();

      const scored = scoreAnswers(questions, [0, 1]);
      expect(scored.score).toBe(2);
      expect(scored.review[0].questionId).toBe(questions[0]._id);
      expect(scored.review[1].questionId).toBe('custom-q-2');
    });
  });

  describe('uploadMiddleware.hasValidFileSignature', () => {
    it('rejects empty 0-byte text/plain files and allows short 1-3 byte text/plain files', () => {
      expect(hasValidFileSignature(Buffer.alloc(0), 'text/plain')).toBe(false);
      expect(hasValidFileSignature(Buffer.from('ok'), 'text/plain')).toBe(true);
      expect(hasValidFileSignature(Buffer.from('a'), 'text/plain')).toBe(true);
      expect(hasValidFileSignature(null, 'text/plain')).toBe(false);
    });

    it('still rejects spoofed PNG/PDF signatures', () => {
      expect(hasValidFileSignature(Buffer.from('not-a-png'), 'image/png')).toBe(false);
      expect(hasValidFileSignature(Buffer.from('not-a-pdf'), 'application/pdf')).toBe(false);
    });
  });
});

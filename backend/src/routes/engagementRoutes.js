const express = require('express');
const { requireAuth, requireVerified } = require('../middleware/authMiddleware');
const { writeLimiter } = require('../middleware/rateLimitMiddleware');
const {
  listPolls,
  createPoll,
  votePoll,
  deletePoll,
  listQuestions,
  createQuestion,
  answerQuestion,
  deleteQuestion,
  getClassBattle,
  listReviews,
  createReview,
  deleteReview,
  listMoments,
  createMoment,
  toggleLikeMoment,
  deleteMoment
} = require('../controllers/communityHubController');

const router = express.Router();
router.use(requireAuth, requireVerified);

// Polls
router.get('/polls', listPolls);
router.post('/polls', writeLimiter, createPoll);
router.post('/polls/:id/vote', writeLimiter, votePoll);
router.delete('/polls/:id', deletePoll);

// Ask a Senior Q&A
router.get('/qa', listQuestions);
router.post('/qa', writeLimiter, createQuestion);
router.post('/qa/:id/answer', writeLimiter, answerQuestion);
router.delete('/qa/:id', deleteQuestion);

// Class Battle & Monthly Crown
router.get('/class-battle', getClassBattle);

// Community Reviews
router.get('/reviews', listReviews);
router.post('/reviews', writeLimiter, createReview);
router.delete('/reviews/:id', deleteReview);

// Campus Moments
router.get('/moments', listMoments);
router.post('/moments', writeLimiter, createMoment);
router.post('/moments/:id/like', writeLimiter, toggleLikeMoment);
router.delete('/moments/:id', deleteMoment);

module.exports = router;

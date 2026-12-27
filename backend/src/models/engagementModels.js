const { createTursoModel } = require('../db/createTursoModel');

module.exports = {
  Poll: createTursoModel('polls'),
  PollVote: createTursoModel('poll_votes'),
  QAQuestion: createTursoModel('qa_questions'),
  CommunityReview: createTursoModel('community_reviews'),
  CampusMoment: createTursoModel('campus_moments'),
  MomentLike: createTursoModel('moment_likes')
};

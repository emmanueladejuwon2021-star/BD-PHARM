const { createTursoModel } = require('../db/createTursoModel');

module.exports = createTursoModel('quizzes', {
  beforeSave(doc) {
    if (!Array.isArray(doc.targetLevels) || doc.targetLevels.length === 0) {
      doc.targetLevels = ['All Levels'];
    }
  }
});

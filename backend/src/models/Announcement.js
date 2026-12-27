const { createTursoModel } = require('../db/createTursoModel');

const Announcement = createTursoModel('announcements', {
  beforeSave: async (doc) => {
    if (doc.viewsCount === undefined) doc.viewsCount = 0;
    if (doc.isPinned === undefined) doc.isPinned = false;
    if (doc.isPublished === undefined) doc.isPublished = true;
    if (!doc.category) doc.category = 'General';
    if (!doc.priority) doc.priority = 'normal';
    if (!Array.isArray(doc.targetLevels) || doc.targetLevels.length === 0) {
      doc.targetLevels = ['All Levels'];
    }
  },
  methods: {
    toSafeAnnouncement() {
      const obj = typeof this.toObject === 'function' ? this.toObject() : { ...this };
      obj.viewsCount = Number(obj.viewsCount) || 0;
      obj.isPinned = Boolean(obj.isPinned);
      obj.isPublished = obj.isPublished !== false;
      if (obj.author && typeof obj.author === 'object') {
        const a = { ...obj.author };
        delete a.password;
        delete a.passwordResetToken;
        delete a.passwordResetExpires;
        obj.author = a;
      }
      return obj;
    }
  }
});

module.exports = Announcement;

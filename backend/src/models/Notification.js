const { createTursoModel } = require('../db/createTursoModel');

const Notification = createTursoModel('notifications', {
  beforeSave: async (doc) => {
    if (doc.isRead === undefined) doc.isRead = false;
    if (!doc.type) doc.type = 'system';
    if (doc.message === undefined || doc.message === null) doc.message = '';
  },
  methods: {
    toSafeNotification() {
      const obj = typeof this.toObject === 'function' ? this.toObject() : { ...this };
      obj.isRead = Boolean(obj.isRead);
      if (obj.sender && typeof obj.sender === 'object') {
        const s = { ...obj.sender };
        delete s.password;
        delete s.passwordResetToken;
        delete s.passwordResetExpires;
        obj.sender = s;
      }
      return obj;
    }
  }
});

module.exports = Notification;

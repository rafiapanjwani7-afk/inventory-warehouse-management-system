const ActivityLog = require('../models/ActivityLog');

exports.recordActivity = (req, { action, module, description, relatedRecordId = null, session, actor = req.user } ) => {
  const entry = {
    user: actor?._id || null,
    action,
    module,
    description,
    relatedRecordId,
    ipAddress: req.ip || ''
  };
  return ActivityLog.create([entry], session ? { session } : {}).then(([created]) => created);
};

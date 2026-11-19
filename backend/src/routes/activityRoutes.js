const router = require('express').Router();
const { protect, authorize } = require('../middleware/auth');
const controller = require('../controllers/activityController');

router.get('/', protect, authorize('superAdmin'), controller.list);
module.exports = router;

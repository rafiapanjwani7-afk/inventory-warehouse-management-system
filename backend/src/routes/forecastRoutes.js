const router = require('express').Router();
const { protect, authorize } = require('../middleware/auth');
const c = require('../controllers/forecastController');
router.get('/', protect, authorize('superAdmin', 'warehouseManager'), c.list);
module.exports = router;

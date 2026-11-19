const router = require('express').Router();
const { protect, authorize } = require('../middleware/auth');
const controller = require('../controllers/reportController');

router.get('/:type', protect, authorize('superAdmin', 'warehouseManager', 'salesRepresentative'), controller.getReport);
module.exports = router;

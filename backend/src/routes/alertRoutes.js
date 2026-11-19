const router = require('express').Router();
const { protect, authorize } = require('../middleware/auth');
const controller = require('../controllers/alertController');

router.get('/', protect, authorize('superAdmin', 'warehouseManager'), controller.list);
module.exports = router;

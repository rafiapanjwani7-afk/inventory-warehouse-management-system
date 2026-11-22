const router = require('express').Router();
const { protect, authorize } = require('../middleware/auth');
const c = require('../controllers/stockController');
router.get('/', protect, authorize('superAdmin', 'warehouseManager'), c.transactions);
module.exports = router;

const router = require('express').Router();
const { protect, authorize } = require('../middleware/auth');
const c = require('../controllers/stockController');
router.use(protect);
router.post('/in', authorize('superAdmin', 'warehouseManager'), c.stockIn);
router.post('/out', authorize('superAdmin', 'warehouseManager'), c.stockOut);
router.get('/low', authorize('superAdmin', 'warehouseManager'), c.lowStock);
router.get('/', c.listStock);
module.exports = router;

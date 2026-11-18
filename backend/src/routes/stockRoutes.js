const router = require('express').Router();
const { protect, authorize } = require('../middleware/auth');
const c = require('../controllers/stockController');
router.use(protect);
router.post('/in', authorize('admin', 'warehouseManager'), c.stockIn);
router.post('/out', authorize('admin', 'warehouseManager'), c.stockOut);
router.get('/low', c.lowStock);
router.get('/', c.listStock);
module.exports = router;

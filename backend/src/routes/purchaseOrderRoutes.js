const router = require('express').Router();
const { protect, authorize } = require('../middleware/auth');
const c = require('../controllers/purchaseOrderController');

router.use(protect);
router.get('/', authorize('superAdmin', 'warehouseManager', 'supplier'), c.list);
router.get('/:id', authorize('superAdmin', 'warehouseManager', 'supplier'), c.get);
router.post('/', authorize('superAdmin', 'warehouseManager'), c.create);
router.patch('/:id/approve', authorize('superAdmin'), c.approve);
router.patch('/:id/reject', authorize('superAdmin'), c.reject);
router.post('/:id/receive', authorize('superAdmin', 'warehouseManager'), c.receive);

module.exports = router;

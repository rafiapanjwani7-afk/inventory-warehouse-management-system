const router = require('express').Router();
const { protect, authorize } = require('../middleware/auth');
const c = require('../controllers/orderController');
router.use(protect);
router.route('/').get(c.list).post(authorize('salesRepresentative'), c.create);
router.get('/:id', c.get);
router.put('/:id/status', authorize('superAdmin', 'warehouseManager'), c.updateStatus);
router.put('/:id/cancel', authorize('salesRepresentative', 'superAdmin'), c.cancel);
module.exports = router;

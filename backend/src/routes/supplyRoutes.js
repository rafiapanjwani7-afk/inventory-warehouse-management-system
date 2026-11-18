const router = require('express').Router();
const { protect, authorize } = require('../middleware/auth');
const c = require('../controllers/supplierController');
router.use(protect);
router.route('/').get(c.list).post(authorize('supplier'), c.create);
router.put('/:id/status', authorize('admin'), c.updateStatus);
module.exports = router;

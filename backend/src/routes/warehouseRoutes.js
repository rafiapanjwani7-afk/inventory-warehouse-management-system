const router = require('express').Router();
const { protect, authorize } = require('../middleware/auth');
const c = require('../controllers/catalogController');
router.use(protect);
router.route('/').get(c.listWarehouses).post(authorize('admin'), c.createWarehouse);
router.route('/:id').get(c.getWarehouse).put(authorize('admin'), c.updateWarehouse).delete(authorize('admin'), c.deleteWarehouse);
module.exports = router;

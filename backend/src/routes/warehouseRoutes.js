const router = require('express').Router();
const { protect, authorize } = require('../middleware/auth');
const c = require('../controllers/catalogController');
router.use(protect);
router.route('/').get(c.listWarehouses).post(authorize('superAdmin'), c.createWarehouse);
router.route('/:id').get(c.getWarehouse).put(authorize('superAdmin'), c.updateWarehouse).delete(authorize('superAdmin'), c.deleteWarehouse);
module.exports = router;

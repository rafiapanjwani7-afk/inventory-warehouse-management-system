const router = require('express').Router();
const { protect, authorize } = require('../middleware/auth');
const controller = require('../controllers/transferController');

router.use(protect, authorize('superAdmin', 'warehouseManager'));
router.route('/').get(controller.list).post(controller.create);
router.put('/:id/status', controller.updateStatus);
module.exports = router;

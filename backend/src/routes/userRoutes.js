const router = require('express').Router();
const { protect, authorize } = require('../middleware/auth');
const controller = require('../controllers/userController');
router.use(protect, authorize('admin'));
router.route('/').get(controller.list).post(controller.create);
router.route('/:id').get(controller.get).put(controller.update).delete(controller.remove);
module.exports = router;

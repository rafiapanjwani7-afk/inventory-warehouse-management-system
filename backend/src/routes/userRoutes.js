const router = require('express').Router();
const { protect, authorize } = require('../middleware/auth');
const controller = require('../controllers/userController');

router.route('/me')
  .get(protect, controller.getOwnProfile)
  .put(protect, controller.updateOwnProfile);
router.put('/me/password', protect, controller.changeOwnPassword);
router.put('/me/profile', protect, authorize('supplier'), controller.updateOwnProfile);
router.use(protect, authorize('superAdmin'));
router.route('/').get(controller.list).post(controller.create);
router.route('/:id').get(controller.get).put(controller.update).delete(controller.remove);
module.exports = router;

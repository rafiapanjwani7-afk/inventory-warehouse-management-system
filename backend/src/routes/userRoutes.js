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
router.get('/warehouse-manager-requests', controller.managerRequests);
router.get('/warehouse-managers', controller.warehouseManagers);
router.post('/:id/approve', controller.approveManager);
router.post('/:id/reject', controller.rejectManager);
router.put('/:id/warehouse-assignment', controller.assignManagerWarehouse);
router.patch('/:id/active', controller.setManagerActive);
router.route('/:id').get(controller.get).put(controller.update).delete(controller.remove);
module.exports = router;

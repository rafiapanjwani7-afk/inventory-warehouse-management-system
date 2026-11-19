const router = require('express').Router();
const { protect, authorize } = require('../middleware/auth');
const controller = require('../controllers/expiryController');

router.use(protect, authorize('superAdmin', 'warehouseManager'));
router.get('/summary', controller.summary);
router.route('/batches').get(controller.listBatches).post(controller.receiveBatch);
module.exports = router;

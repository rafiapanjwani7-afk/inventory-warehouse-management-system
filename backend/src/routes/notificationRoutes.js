const router = require('express').Router();
const { protect } = require('../middleware/auth');
const controller = require('../controllers/notificationController');

router.use(protect);
router.get('/', controller.list);
router.patch('/read-all', controller.markAllRead);
router.patch('/:id/read', controller.markRead);
router.delete('/:id', controller.remove);
module.exports = router;

const router = require('express').Router();
const { protect } = require('../middleware/auth');
const c = require('../controllers/supplierController');
router.get('/auth', protect, c.uploadAuth);
module.exports = router;

const router = require('express').Router();
const { protect } = require('../middleware/auth');
const c = require('../controllers/stockController');
router.get('/', protect, c.transactions);
module.exports = router;

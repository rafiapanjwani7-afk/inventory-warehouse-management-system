const router = require('express').Router();
const { protect, authorize } = require('../middleware/auth');
const c = require('../controllers/catalogController');
router.get('/', protect, c.listProducts);
router.post('/', protect, authorize('admin', 'warehouseManager'), c.createProduct);
router.get('/:id', protect, c.getProduct);
router.put('/:id', protect, authorize('admin', 'warehouseManager'), c.updateProduct);
router.delete('/:id', protect, authorize('admin'), c.deleteProduct);
module.exports = router;

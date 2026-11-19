const router = require('express').Router();
const { protect, authorize } = require('../middleware/auth');
const c = require('../controllers/catalogController');
router.get('/', protect, c.listProducts);
router.post('/', protect, authorize('superAdmin', 'warehouseManager'), c.createProduct);
router.get('/:id', protect, c.getProduct);
router.put('/:id', protect, authorize('superAdmin', 'warehouseManager'), c.updateProduct);
router.delete('/:id', protect, authorize('superAdmin'), c.deleteProduct);
module.exports = router;

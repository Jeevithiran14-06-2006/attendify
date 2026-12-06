const router = require('express').Router();
const controller = require('../controllers/leaveController');

router.route('/').get(controller.list).post(controller.create);
router.put('/:id/status', controller.review);
router.delete('/:id', controller.remove);

module.exports = router;

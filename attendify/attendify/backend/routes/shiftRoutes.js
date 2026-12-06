const router = require('express').Router();
const controller = require('../controllers/shiftController');

router.route('/').get(controller.list).post(controller.create);
router.route('/:id').put(controller.update).delete(controller.remove);
router.put('/:id/employees', controller.assign);

module.exports = router;

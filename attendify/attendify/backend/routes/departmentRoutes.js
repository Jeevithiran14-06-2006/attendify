const router = require('express').Router();
const controller = require('../controllers/departmentController');

router.route('/').get(controller.list).post(controller.create);
router.route('/:id').put(controller.update).delete(controller.remove);

module.exports = router;

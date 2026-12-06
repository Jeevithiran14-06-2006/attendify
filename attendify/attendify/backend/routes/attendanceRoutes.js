const router = require('express').Router();
const controller = require('../controllers/attendanceController');

router.route('/').get(controller.register).post(controller.create);
router.put('/register', controller.saveRegister);
router.route('/:id').put(controller.update).delete(controller.remove);

module.exports = router;

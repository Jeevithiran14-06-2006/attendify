const router = require('express').Router();
const controller = require('../controllers/settingsController');

router.get('/', controller.get);
router.put('/company', controller.updateCompany);
router.put('/attendance', controller.updateAttendance);

module.exports = router;

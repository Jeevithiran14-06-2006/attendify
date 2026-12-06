const router = require('express').Router();
const controller = require('../controllers/reportController');

router.get('/', controller.report);
router.get('/dashboard', controller.dashboard);

module.exports = router;

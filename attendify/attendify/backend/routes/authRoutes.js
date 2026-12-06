const router = require('express').Router();
const controller = require('../controllers/authController');
const auth = require('../middleware/auth');

router.get('/config', controller.config);
router.post('/login', controller.login);
router.post('/firebase', controller.firebaseLogin);
router.get('/me', auth, controller.me);
router.put('/profile', auth, controller.updateProfile);
router.put('/password', auth, controller.changePassword);

module.exports = router;

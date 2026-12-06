const router = require('express').Router();
const auth = require('../middleware/auth');
const c = require('../controllers/biometricController');

// Unauthenticated hardware terminal endpoints (authenticated via x-device-key + device_code)
router.post('/hardware/heartbeat', c.hardwareHeartbeat);
router.post('/hardware/punch', c.hardwarePunch);

// Admin & kiosk routes
router.use(auth);
router.get('/overview', c.overview);
router.get('/devices', c.listDevices);
router.post('/devices', c.createDevice);
router.patch('/devices/:id', c.updateDevice);
router.delete('/devices/:id', c.removeDevice);
router.put('/enrollments/:employeeId', c.enrollEmployee);
router.get('/employee/:employeeId', c.employeeProfile);
router.post('/kiosk/verify', c.kioskVerify);

module.exports = router;

const express = require('express');
const controller = require('../controllers/apiController');

const router = express.Router();
router.get('/teams', controller.getTeams);
router.get('/territories', controller.getTerritories);
router.get('/rooms/:roomCode', controller.getRoom);
router.post('/rooms', controller.createRoom);
router.post('/rooms/:roomCode/join', controller.joinRoom);
router.post('/rooms/:roomCode/start', controller.startRoom);

module.exports = router;

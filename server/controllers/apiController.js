const roomService = require('../services/roomService');
const gameService = require('../services/gameService');
const teamRepository = require('../repositories/teamRepository');
const territoryRepository = require('../repositories/territoryRepository');

function handleError(response, error) {
  response.status(error.statusCode || 500).json({ error: error.message || 'Unexpected server error.' });
}

async function getTeams(_request, response) {
  try { response.json(await teamRepository.findAll()); } catch (error) { handleError(response, error); }
}

async function getTerritories(_request, response) {
  try { response.json(await territoryRepository.findAll()); } catch (error) { handleError(response, error); }
}

async function getRoom(request, response) {
  try { response.json(await gameService.getGameState(request.params.roomCode)); } catch (error) { handleError(response, error); }
}

async function createRoom(request, response) {
  try { response.status(201).json(await roomService.createRoom(request.body.playerName)); } catch (error) { handleError(response, error); }
}

async function joinRoom(request, response) {
  try { response.status(201).json(await roomService.joinRoom(request.params.roomCode, request.body.playerName)); } catch (error) { handleError(response, error); }
}

async function startRoom(request, response) {
  try { response.json(await roomService.startRoom(request.params.roomCode)); } catch (error) { handleError(response, error); }
}

module.exports = { handleError, getTeams, getTerritories, getRoom, createRoom, joinRoom, startRoom };

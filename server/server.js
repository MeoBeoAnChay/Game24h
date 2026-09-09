require('dotenv').config();

const path = require('path');
const http = require('http');
const express = require('express');
const cors = require('cors');
const { Server } = require('socket.io');
const { ensureRoomPlayersTable } = require('./config/database');
const healthRoutes = require('./routes/healthRoutes');
const apiRoutes = require('./routes/apiRoutes');
const { registerGameSocket } = require('./socket/gameSocket');

const app = express();
const httpServer = http.createServer(app);
const clientOrigin = process.env.CLIENT_ORIGIN || 'http://localhost:3000';

app.use(cors({ origin: clientOrigin }));
app.use(express.json());
app.use(express.static(path.join(__dirname, '../client')));

app.use('/api', healthRoutes);
app.use('/api', apiRoutes);

const io = new Server(httpServer, {
  cors: {
    origin: clientOrigin,
    methods: ['GET', 'POST']
  }
});

registerGameSocket(io);

const port = Number(process.env.PORT || 3000);

async function startServer() {
  try {
    await ensureRoomPlayersTable();
    console.log('Database schema check completed.');
  } catch (error) {
    console.warn(`Database schema check skipped: ${error.message}`);
  }

  httpServer.listen(port, () => {
    console.log(`Philosophy War server listening at http://localhost:${port}`);
  });
}

startServer();

module.exports = { app, httpServer, io };

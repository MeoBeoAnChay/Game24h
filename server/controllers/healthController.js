const { checkDatabaseConnection } = require('../config/database');

async function getHealth(_request, response) {
  try {
    await checkDatabaseConnection();
    response.status(200).json({
      server: 'ok',
      database: 'ok'
    });
  } catch (error) {
    response.status(503).json({
      server: 'ok',
      database: 'unavailable',
      message: 'Could not connect to SQL Server.'
    });
  }
}

module.exports = { getHealth };

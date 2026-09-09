require('dotenv').config();
const fs = require('fs');
const path = require('path');
const sql = require('mssql');

const config = {
  user: process.env.DB_USER,
  password: process.env.DB_PASSWORD,
  server: process.env.DB_SERVER || 'localhost',
  port: Number(process.env.DB_PORT || 1433),
  database: 'master',
  options: {
    encrypt: process.env.DB_ENCRYPT === 'true',
    trustServerCertificate: process.env.DB_TRUST_SERVER_CERTIFICATE !== 'false'
  }
};

async function setupDatabase() {
  const schemaPath = path.join(__dirname, '07-complete-schema.sql');
  const script = fs.readFileSync(schemaPath, 'utf8');
  const pool = await new sql.ConnectionPool(config).connect();

  try {
    for (const batch of script.split(/^GO\s*$/gim)) {
      if (batch.trim()) await pool.request().batch(batch);
    }
    console.log('Game24h database schema applied successfully.');
  } finally {
    await pool.close();
  }
}

setupDatabase().catch((error) => {
  console.error(error.message);
  process.exit(1);
});

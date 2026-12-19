const { Pool } = require('pg');
const logger = require('./logger');

const useSsl = process.env.DB_SSL === 'true' ||
  (process.env.DB_SSL !== 'false' && process.env.NODE_ENV === 'production');

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: useSsl ? { rejectUnauthorized: false } : false,
  max: 20,
  idleTimeoutMillis: 30000,
  connectionTimeoutMillis: 2000,
});

pool.on('connect', () => {
  logger.info('Connected to PostgreSQL database');
});

pool.on('error', (err) => {
  logger.error('Unexpected error on idle client', err);
  process.exit(-1);
});

// Test database connection
const testConnection = async () => {
  try {
    const client = await pool.connect();
    const result = await client.query('SELECT NOW()');
    client.release();
    logger.info('Database connection test successful:', result.rows[0]);
    return true;
  } catch (err) {
    logger.error('Database connection test failed:', err);
    return false;
  }
};

// Helper function to execute queries with error handling
const query = async (text, params) => {
  const start = Date.now();
  try {
    const res = await pool.query(text, params);
    const duration = Date.now() - start;
    logger.debug('Query executed', { text, duration, rows: res.rowCount });
    return res;
  } catch (err) {
    logger.error('Query error', { text, error: err.message });
    throw err;
  }
};

// Transaction helper
const transaction = async (callback) => {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const result = await callback(client);
    await client.query('COMMIT');
    return result;
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
};

// Get a client from the pool for manual transaction management
const getClient = async () => {
  return await pool.connect();
};

// Ensure database schema is initialized (idempotent)
const ensureSchema = async () => {
  const fs = require('fs');
  const path = require('path');
  const schemaPath = path.join(__dirname, '../../database/init-complete.sql');

  if (!fs.existsSync(schemaPath)) {
    logger.warn('init-complete.sql not found, skipping automatic schema initialization', { schemaPath });
    return;
  }

  const sql = fs.readFileSync(schemaPath, 'utf8');
  await pool.query(sql);
  logger.info('Database schema verified/initialized');
};

module.exports = {
  pool,
  query,
  transaction,
  testConnection,
  getClient,
  ensureSchema
};
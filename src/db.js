// src/db.js
// Replaces db_config.php / connect.php.
// Uses a connection pool instead of a single mysqli connection — this means
// concurrent requests each get their own connection instead of contending
// for one shared handle, which is a meaningful improvement over the
// original single-connection PHP setup.

const mysql = require('mysql2/promise');

const pool = mysql.createPool({
  host: process.env.DB_HOST,
  user: process.env.DB_USER,
  password: process.env.DB_PASSWORD,
  database: process.env.DB_NAME,
  port: process.env.DB_PORT ? Number(process.env.DB_PORT) : 3306,
  waitForConnections: true,
  connectionLimit: 10,
  queueLimit: 0,
  decimalNumbers: true, // return NUMERIC/DECIMAL columns as JS numbers, not strings
});

module.exports = pool;

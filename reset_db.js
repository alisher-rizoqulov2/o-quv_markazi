require('dotenv').config();
const { Pool } = require('pg');

const pool = new Pool({
  host: process.env.DATABASE_HOST,
  port: parseInt(process.env.DATABASE_PORT),
  user: process.env.DATABASE_USER,
  password: process.env.DATABASE_PASS,
  database: process.env.DATABASE_NAME,
});

pool.query(`
  DROP TABLE IF EXISTS student_answers CASCADE;
  DROP TABLE IF EXISTS test_results CASCADE;
  DROP TABLE IF EXISTS questions CASCADE;
  DROP TABLE IF EXISTS tests CASCADE;
  DROP TABLE IF EXISTS group_students CASCADE;
  DROP TABLE IF EXISTS groups CASCADE;
  DROP TABLE IF EXISTS users CASCADE;
`)
  .then(() => { console.log('✅ Baza tozalandi'); pool.end(); })
  .catch(e => { console.error('❌ Xato:', e.message); pool.end(); });

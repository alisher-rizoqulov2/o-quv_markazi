const { Pool } = require('pg');

const pool = new Pool({
  host: process.env.DATABASE_HOST,
  port: parseInt(process.env.DATABASE_PORT),
  user: process.env.DATABASE_USER,
  password: process.env.DATABASE_PASS,
  database: process.env.DATABASE_NAME,
});

async function init() {
  const client = await pool.connect();
  try {
    await client.query(`
      CREATE TABLE IF NOT EXISTS users (
        id SERIAL PRIMARY KEY,
        telegram_id BIGINT UNIQUE NOT NULL,
        full_name VARCHAR(255) NOT NULL,
        role VARCHAR(20) NOT NULL DEFAULT 'student',
        created_at TIMESTAMP DEFAULT NOW()
      );

      CREATE TABLE IF NOT EXISTS groups (
        id SERIAL PRIMARY KEY,
        name VARCHAR(255) NOT NULL,
        teacher_id BIGINT NOT NULL REFERENCES users(telegram_id) ON DELETE CASCADE,
        created_at TIMESTAMP DEFAULT NOW()
      );

      CREATE TABLE IF NOT EXISTS group_students (
        id SERIAL PRIMARY KEY,
        group_id INTEGER NOT NULL REFERENCES groups(id) ON DELETE CASCADE,
        student_id BIGINT NOT NULL REFERENCES users(telegram_id) ON DELETE CASCADE,
        UNIQUE(group_id, student_id)
      );

      CREATE TABLE IF NOT EXISTS tests (
        id SERIAL PRIMARY KEY,
        group_id INTEGER NOT NULL REFERENCES groups(id) ON DELETE CASCADE,
        teacher_id BIGINT NOT NULL REFERENCES users(telegram_id),
        title VARCHAR(255),
        test_date DATE NOT NULL DEFAULT CURRENT_DATE,
        created_at TIMESTAMP DEFAULT NOW()
      );

      CREATE TABLE IF NOT EXISTS questions (
        id SERIAL PRIMARY KEY,
        test_id INTEGER NOT NULL REFERENCES tests(id) ON DELETE CASCADE,
        question_text TEXT NOT NULL,
        option_a TEXT NOT NULL,
        option_b TEXT NOT NULL,
        option_c TEXT NOT NULL,
        option_d TEXT NOT NULL,
        correct_answer CHAR(1) NOT NULL,
        order_num INTEGER NOT NULL DEFAULT 1
      );

      CREATE TABLE IF NOT EXISTS test_results (
        id SERIAL PRIMARY KEY,
        test_id INTEGER NOT NULL REFERENCES tests(id),
        student_id BIGINT NOT NULL REFERENCES users(telegram_id),
        score INTEGER NOT NULL DEFAULT 0,
        total INTEGER NOT NULL,
        completed_at TIMESTAMP DEFAULT NOW(),
        UNIQUE(test_id, student_id)
      );

      CREATE TABLE IF NOT EXISTS student_answers (
        id SERIAL PRIMARY KEY,
        test_id INTEGER NOT NULL REFERENCES tests(id),
        question_id INTEGER NOT NULL REFERENCES questions(id),
        student_id BIGINT NOT NULL REFERENCES users(telegram_id),
        answer CHAR(1),
        is_correct BOOLEAN NOT NULL DEFAULT FALSE
      );
    `);
    console.log('✅ Jadvallar tayyor');
  } finally {
    client.release();
  }
}

// ── Users ─────────────────────────────────────────────────────────────────────
async function getUser(telegramId) {
  const r = await pool.query('SELECT * FROM users WHERE telegram_id = $1', [telegramId]);
  return r.rows[0] || null;
}

async function createUser(telegramId, fullName, role) {
  await pool.query(
    'INSERT INTO users (telegram_id, full_name, role) VALUES ($1, $2, $3) ON CONFLICT (telegram_id) DO NOTHING',
    [telegramId, fullName, role]
  );
}

async function setRole(telegramId, role) {
  await pool.query('UPDATE users SET role = $1 WHERE telegram_id = $2', [role, telegramId]);
}

async function getTeachers() {
  const r = await pool.query("SELECT * FROM users WHERE role = 'teacher' ORDER BY full_name");
  return r.rows;
}

// ── Groups ────────────────────────────────────────────────────────────────────
async function createGroup(name, teacherId) {
  const r = await pool.query(
    'INSERT INTO groups (name, teacher_id) VALUES ($1, $2) RETURNING *',
    [name, teacherId]
  );
  return r.rows[0];
}

async function getTeacherGroups(teacherId) {
  const r = await pool.query(
    'SELECT * FROM groups WHERE teacher_id = $1 ORDER BY created_at DESC',
    [teacherId]
  );
  return r.rows;
}

async function getGroup(groupId) {
  const r = await pool.query('SELECT * FROM groups WHERE id = $1', [groupId]);
  return r.rows[0] || null;
}

async function deleteGroup(groupId) {
  await pool.query('DELETE FROM groups WHERE id = $1', [groupId]);
}

// ── Group Students ────────────────────────────────────────────────────────────
async function addStudentToGroup(groupId, studentId) {
  await pool.query(
    'INSERT INTO group_students (group_id, student_id) VALUES ($1, $2)',
    [groupId, studentId]
  );
}

async function getStudentGroups(studentId) {
  const r = await pool.query(
    `SELECT g.* FROM groups g
     JOIN group_students gs ON g.id = gs.group_id
     WHERE gs.student_id = $1
     ORDER BY gs.id`,
    [studentId]
  );
  return r.rows;
}

async function getGroupStudents(groupId) {
  const r = await pool.query(
    `SELECT u.* FROM users u
     JOIN group_students gs ON u.telegram_id = gs.student_id
     WHERE gs.group_id = $1
     ORDER BY u.full_name`,
    [groupId]
  );
  return r.rows;
}

async function isStudentInGroup(groupId, studentId) {
  const r = await pool.query(
    'SELECT 1 FROM group_students WHERE group_id = $1 AND student_id = $2',
    [groupId, studentId]
  );
  return r.rows.length > 0;
}

async function isStudentInAnyGroup(studentId) {
  const r = await pool.query(
    'SELECT 1 FROM group_students WHERE student_id = $1 LIMIT 1',
    [studentId]
  );
  return r.rows.length > 0;
}

// ── Tests ─────────────────────────────────────────────────────────────────────
async function createTest(groupId, teacherId, title, testDate) {
  const r = await pool.query(
    'INSERT INTO tests (group_id, teacher_id, title, test_date) VALUES ($1, $2, $3, $4) RETURNING *',
    [groupId, teacherId, title, testDate]
  );
  return r.rows[0];
}

async function getTest(testId) {
  const r = await pool.query('SELECT * FROM tests WHERE id = $1', [testId]);
  return r.rows[0] || null;
}

async function addQuestion(testId, questionText, optA, optB, optC, optD, correct, orderNum) {
  const r = await pool.query(
    `INSERT INTO questions (test_id, question_text, option_a, option_b, option_c, option_d, correct_answer, order_num)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8) RETURNING *`,
    [testId, questionText, optA, optB, optC, optD, correct.toUpperCase(), orderNum]
  );
  return r.rows[0];
}

async function getTestQuestions(testId) {
  const r = await pool.query(
    'SELECT * FROM questions WHERE test_id = $1 ORDER BY order_num',
    [testId]
  );
  return r.rows;
}

async function getGroupTestsByDate(groupId) {
  const r = await pool.query(
    `SELECT
       t.test_date::text as test_date,
       json_agg(
         json_build_object(
           'id', t.id,
           'title', t.title,
           'question_count', (SELECT COUNT(*) FROM questions WHERE test_id = t.id)
         ) ORDER BY t.created_at
       ) as tests
     FROM tests t
     WHERE t.group_id = $1
     GROUP BY t.test_date
     ORDER BY t.test_date DESC`,
    [groupId]
  );
  return r.rows;
}

// ── Test Results ──────────────────────────────────────────────────────────────
async function saveTestResult(testId, studentId, score, total) {
  await pool.query(
    `INSERT INTO test_results (test_id, student_id, score, total)
     VALUES ($1, $2, $3, $4)
     ON CONFLICT (test_id, student_id)
     DO UPDATE SET score = $3, total = $4, completed_at = NOW()`,
    [testId, studentId, score, total]
  );
}

async function saveStudentAnswer(testId, questionId, studentId, answer, isCorrect) {
  await pool.query(
    `INSERT INTO student_answers (test_id, question_id, student_id, answer, is_correct)
     VALUES ($1, $2, $3, $4, $5)`,
    [testId, questionId, studentId, answer, isCorrect]
  );
}

async function hasCompletedTest(testId, studentId) {
  const r = await pool.query(
    'SELECT 1 FROM test_results WHERE test_id = $1 AND student_id = $2',
    [testId, studentId]
  );
  return r.rows.length > 0;
}

async function getTestResults(testId) {
  const r = await pool.query(
    `SELECT u.full_name, u.telegram_id, tr.score, tr.total, tr.completed_at
     FROM test_results tr
     JOIN users u ON u.telegram_id = tr.student_id
     WHERE tr.test_id = $1
     ORDER BY tr.score DESC`,
    [testId]
  );
  return r.rows;
}

async function getPendingTests(studentId) {
  const r = await pool.query(
    `SELECT t.*, g.name as group_name,
       COUNT(q.id)::int as question_count
     FROM tests t
     JOIN groups g ON t.group_id = g.id
     JOIN group_students gs ON g.id = gs.group_id
     LEFT JOIN questions q ON t.id = q.test_id
     WHERE gs.student_id = $1
       AND t.id NOT IN (SELECT test_id FROM test_results WHERE student_id = $1)
     GROUP BY t.id, g.name
     HAVING COUNT(q.id) > 0
     ORDER BY t.test_date DESC, t.created_at DESC`,
    [studentId]
  );
  return r.rows;
}

async function getTeacherAllQuestions(teacherId) {
  const r = await pool.query(
    `SELECT q.*, t.title as test_title, t.test_date::text as test_date_str
     FROM questions q
     JOIN tests t ON q.test_id = t.id
     WHERE t.teacher_id = $1
     ORDER BY q.id DESC`,
    [teacherId]
  );
  return r.rows;
}

async function copyQuestionToTest(questionId, targetTestId, orderNum) {
  const src = await pool.query('SELECT * FROM questions WHERE id = $1', [questionId]);
  const q = src.rows[0];
  if (!q) return null;
  const r = await pool.query(
    `INSERT INTO questions (test_id, question_text, option_a, option_b, option_c, option_d, correct_answer, order_num)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8) RETURNING *`,
    [targetTestId, q.question_text, q.option_a, q.option_b, q.option_c, q.option_d, q.correct_answer, orderNum]
  );
  return r.rows[0];
}

module.exports = {
  init, pool,
  getUser, createUser, setRole, getTeachers,
  createGroup, getTeacherGroups, getGroup,
  addStudentToGroup, getStudentGroups, getGroupStudents, isStudentInGroup, isStudentInAnyGroup,
  deleteGroup,
  createTest, getTest, addQuestion, getTestQuestions, getGroupTestsByDate,
  saveTestResult, saveStudentAnswer, hasCompletedTest, getTestResults, getPendingTests,
  getTeacherAllQuestions, copyQuestionToTest,
};

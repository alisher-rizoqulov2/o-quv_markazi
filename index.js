require('dotenv').config();
const { Telegraf, session } = require('telegraf');

const db = require('./src/db');
const adminHandler = require('./src/handlers/admin');
const teacherHandler = require('./src/handlers/teacher');

const bot = new Telegraf(process.env.BOT_TOKEN);

// Student handler needs bot instance for timer callbacks
const studentHandler = require('./src/handlers/student')(bot);

// ── Session ───────────────────────────────────────────────────────────────────
bot.use(session({ defaultSession: () => ({ state: 'idle', data: {} }) }));

// ── Load DB user into ctx ─────────────────────────────────────────────────────
bot.use(async (ctx, next) => {
  if (!ctx.from) return next();
  try {
    ctx.dbUser = await db.getUser(ctx.from.id);
  } catch (_) {
    ctx.dbUser = null;
  }
  return next();
});

// ── /start  (+ deep-link: /start join_<groupId>) ─────────────────────────────
bot.start(async (ctx) => {
  const tid = ctx.from.id;
  let user = ctx.dbUser;

  // Ro'yxatdan o'tish
  if (!user) {
    const first = ctx.from.first_name || '';
    const last  = ctx.from.last_name  || '';
    const fullName = (first + ' ' + last).trim() || 'Foydalanuvchi';
    const role = tid.toString() === process.env.ADMIN_ID ? 'admin' : 'student';
    await db.createUser(tid, fullName, role);
    user = await db.getUser(tid);
    ctx.dbUser = user;
  }

  ctx.session.state = 'idle';
  ctx.session.data  = {};

  // ── Deep-link: guruhga qo'shilish havolasi ──────────────────────────────
  const payload = ctx.startPayload; // "join_5" kabi
  if (payload && payload.startsWith('join_')) {
    const groupId = parseInt(payload.replace('join_', ''));
    return handleJoinGroup(ctx, user, groupId);
  }

  if (user.role === 'admin')   return adminHandler.showPanel(ctx);
  if (user.role === 'teacher') return teacherHandler.showPanel(ctx);
  return studentHandler.showPanel(ctx);
});

// ── Guruhga havolani bosib kirish ────────────────────────────────────────────
async function handleJoinGroup(ctx, user, groupId) {
  // Admin / o'qituvchi havolani bossa — shunchaki panelga yo'naltirish
  if (user.role === 'admin')   return adminHandler.showPanel(ctx);
  if (user.role === 'teacher') return teacherHandler.showPanel(ctx);

  // O'quvchi uchun:
  const group = await db.getGroup(groupId);
  if (!group) {
    return ctx.reply("❌ Guruh topilmadi. Havola eskirgan bo'lishi mumkin.");
  }

  const alreadyInThisGroup = await db.isStudentInGroup(groupId, ctx.from.id);
  if (alreadyInThisGroup) {
    return ctx.reply(`ℹ️ Siz allaqachon "${group.name}" guruhidasiz.`);
  }

  await db.addStudentToGroup(groupId, ctx.from.id);

  await ctx.reply(`🎉 Tabriklaymiz, ${user.full_name}!\n\nSiz "${group.name}" guruhiga qo'shildingiz.`);

  return studentHandler.showPanel(ctx);
}

// ── Text messages ─────────────────────────────────────────────────────────────
bot.on('text', async (ctx) => {
  const user = ctx.dbUser;
  if (!user) return ctx.reply("Iltimos, /start bosing.");

  const text = ctx.message.text;
  if (text.startsWith('/')) return;

  const state = ctx.session.state || 'idle';

  if (user.role === 'admin' && state === 'admin_await_teacher_id') {
    return adminHandler.processTeacherId(ctx);
  }

  if (user.role === 'teacher') {
    const map = {
      teacher_await_group_name:    teacherHandler.processGroupName,
      teacher_await_test_title:    teacherHandler.processTestTitle,
      teacher_await_question_text: teacherHandler.processQuestionText,
      teacher_await_opt_a:         teacherHandler.processOptA,
      teacher_await_opt_b:         teacherHandler.processOptB,
      teacher_await_opt_c:         teacherHandler.processOptC,
      teacher_await_opt_d:         teacherHandler.processOptD,
      teacher_await_correct:       teacherHandler.processCorrectAnswer,
      teacher_await_quick_question: teacherHandler.processQuickQuestion,
    };
    if (map[state]) return map[state](ctx);
  }

  if (user.role === 'admin')   return adminHandler.showPanel(ctx);
  if (user.role === 'teacher') return teacherHandler.showPanel(ctx);
  return studentHandler.showPanel(ctx);
});

// ── Callback queries ──────────────────────────────────────────────────────────
bot.on('callback_query', async (ctx) => {
  const user = ctx.dbUser;
  if (!user) {
    await ctx.answerCbQuery('Iltimos, /start bosing.');
    return;
  }

  const data = ctx.callbackQuery.data;

  try {
    if (data.startsWith('adm_'))      await adminHandler.handleCallback(ctx);
    else if (data.startsWith('tch_')) await teacherHandler.handleCallback(ctx);
    else if (data.startsWith('std_')) await studentHandler.handleCallback(ctx);
    else await ctx.answerCbQuery();
  } catch (err) {
    const desc = err?.response?.description || '';
    if (desc.includes('message is not modified')) return;
    if (desc.includes('query is too old'))        return;
    if (desc.includes('query ID is invalid'))     return;
    console.error('Callback xatosi:', err.message);
    try { await ctx.answerCbQuery('Xatolik yuz berdi.'); } catch (_) {}
  }
});

// ── Launch ────────────────────────────────────────────────────────────────────
db.init()
  .then(async () => {
    const info = await bot.telegram.getMe();
    teacherHandler.setBotUsername(info.username);
    bot.launch();
    console.log(`🤖 @${info.username} ishga tushdi!`);
  })
  .catch((err) => {
    console.error('❌ DB xatosi:', err.message);
    process.exit(1);
  });

process.once('SIGINT', () => bot.stop('SIGINT'));
process.once('SIGTERM', () => bot.stop('SIGTERM'));

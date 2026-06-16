const db = require('../db');
const kb = require('../keyboards');

async function showPanel(ctx) {
  await ctx.reply('👑 Admin paneli\n\nNima qilmoqchisiz?', kb.adminPanel());
}

async function handleCallback(ctx) {
  const data = ctx.callbackQuery.data;
  await ctx.answerCbQuery();

  if (data === 'adm_panel') {
    ctx.session.state = 'idle';
    ctx.session.data = {};
    return ctx.editMessageText('👑 Admin paneli\n\nNima qilmoqchisiz?', kb.adminPanel());
  }

  if (data === 'adm_add_teacher') {
    ctx.session.state = 'admin_await_teacher_id';
    return ctx.editMessageText(
      "➕ O'qituvchi qo'shish\n\nO'qituvchining Telegram ID sini yuboring:\n\n(Foydalanuvchi @userinfobot ga /start yozsa o'z ID sini bilib oladi)",
      { reply_markup: { inline_keyboard: [[{ text: '⬅️ Orqaga', callback_data: 'adm_panel' }]] } }
    );
  }

  if (data === 'adm_teachers') {
    const teachers = await db.getTeachers();
    if (teachers.length === 0) {
      return ctx.editMessageText(
        "👥 O'qituvchilar\n\nHali hech qanday o'qituvchi qo'shilmagan.",
        { reply_markup: { inline_keyboard: [[{ text: '⬅️ Orqaga', callback_data: 'adm_panel' }]] } }
      );
    }
    const list = teachers
      .map((t, i) => `${i + 1}. ${t.full_name}\n   ID: \`${t.telegram_id}\``)
      .join('\n\n');
    return ctx.editMessageText(
      `👥 O'qituvchilar ro'yxati (${teachers.length} ta):\n\n${list}`,
      {
        parse_mode: 'Markdown',
        reply_markup: { inline_keyboard: [[{ text: '⬅️ Orqaga', callback_data: 'adm_panel' }]] },
      }
    );
  }
}

async function processTeacherId(ctx) {
  const text = ctx.message.text.trim();
  const telegramId = parseInt(text);

  if (isNaN(telegramId) || telegramId <= 0) {
    return ctx.reply('❌ Noto\'g\'ri format. Faqat raqamli Telegram ID yuboring.');
  }

  if (telegramId.toString() === process.env.ADMIN_ID) {
    return ctx.reply('⚠️ Siz o\'zingizni o\'qituvchi qila olmaysiz.');
  }

  const user = await db.getUser(telegramId);
  if (!user) {
    return ctx.reply(
      '❌ Bu ID da foydalanuvchi topilmadi.\n\nFoydalanuvchi avval botga /start yuborishi kerak.'
    );
  }

  if (user.role === 'teacher') {
    return ctx.reply(`⚠️ ${user.full_name} allaqachon o'qituvchi.`);
  }

  if (user.role === 'admin') {
    return ctx.reply('⚠️ Bu admin hisobi, o\'zgartirish mumkin emas.');
  }

  await db.setRole(telegramId, 'teacher');
  ctx.session.state = 'idle';
  ctx.session.data = {};

  await ctx.reply(`✅ ${user.full_name} o'qituvchi sifatida tayinlandi!`);

  try {
    await ctx.telegram.sendMessage(
      telegramId,
      "🎉 Tabriklaymiz! Siz o'qituvchi sifatida tayinlandingiz.\n\nBot imkoniyatlarini ko'rish uchun /start bosing."
    );
  } catch (_) {}

  return showPanel(ctx);
}

module.exports = { showPanel, handleCallback, processTeacherId };

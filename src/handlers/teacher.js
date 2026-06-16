const db = require('../db');
const kb = require('../keyboards');

let botUsername = '';
function setBotUsername(username) { botUsername = username; }

async function showPanel(ctx) {
  const user = ctx.dbUser;
  await ctx.reply(
    `👨‍🏫 O'qituvchi paneli\nAssalomu alaykum, ${user.full_name}!`,
    kb.teacherPanel()
  );
}

async function handleCallback(ctx) {
  const data = ctx.callbackQuery.data;
  await ctx.answerCbQuery();
  const teacherId = ctx.from.id;

  // ── Panel ───────────────────────────────────────────────────────────────────
  if (data === 'tch_panel') {
    ctx.session.state = 'idle';
    ctx.session.data = {};
    return ctx.editMessageText(
      `👨‍🏫 O'qituvchi paneli\nAssalomu alaykum, ${ctx.dbUser.full_name}!`,
      kb.teacherPanel()
    );
  }

  if (data === 'tch_noop') return;

  // ── Groups list ─────────────────────────────────────────────────────────────
  if (data === 'tch_groups') {
    const groups = await db.getTeacherGroups(teacherId);
    const text =
      groups.length === 0
        ? "📚 Sizning guruhlaringiz\n\nHali guruh yo'q."
        : `📚 Sizning guruhlaringiz (${groups.length} ta):`;
    return ctx.editMessageText(text, kb.groupsList(groups));
  }

  // ── Delete group: confirm ────────────────────────────────────────────────────
  if (data.startsWith('tch_del_group_confirm_')) {
    const groupId = parseInt(data.replace('tch_del_group_confirm_', ''));
    const group = await db.getGroup(groupId);
    if (!group || Number(group.teacher_id) !== teacherId) {
      return ctx.editMessageText("❌ Guruh topilmadi.", kb.teacherPanel());
    }
    return ctx.editMessageText(
      `🗑 Guruhni o'chirish\n\nGuruh: *${group.name}*\n\n⚠️ Guruh, undagi barcha o'quvchilar va testlar o'chib ketadi. Davom etasizmi?`,
      {
        parse_mode: 'Markdown',
        reply_markup: {
          inline_keyboard: [
            [
              { text: "✅ Ha, o'chirish", callback_data: `tch_del_group_yes_${groupId}` },
              { text: '❌ Bekor qilish', callback_data: 'tch_groups' },
            ],
          ],
        },
      }
    );
  }

  // ── Delete group: confirmed ──────────────────────────────────────────────────
  if (data.startsWith('tch_del_group_yes_')) {
    const groupId = parseInt(data.replace('tch_del_group_yes_', ''));
    const group = await db.getGroup(groupId);
    if (!group || Number(group.teacher_id) !== teacherId) {
      return ctx.editMessageText("❌ Guruh topilmadi.", kb.teacherPanel());
    }
    const name = group.name;
    await db.deleteGroup(groupId);
    const groups = await db.getTeacherGroups(teacherId);
    const text = groups.length === 0
      ? `🗑 *"${name}"* guruhi o'chirildi.\n\n📚 Sizning guruhlaringiz\n\nHali guruh yo'q.`
      : `🗑 *"${name}"* guruhi o'chirildi.\n\n📚 Sizning guruhlaringiz (${groups.length} ta):`;
    return ctx.editMessageText(text, { parse_mode: 'Markdown', ...kb.groupsList(groups) });
  }

  // ── Create group ────────────────────────────────────────────────────────────
  if (data === 'tch_create_group') {
    ctx.session.state = 'teacher_await_group_name';
    return ctx.editMessageText(
      "📁 Yangi guruh yaratish\n\nGuruh nomini kiriting:",
      { reply_markup: { inline_keyboard: [[{ text: '⬅️ Orqaga', callback_data: 'tch_groups' }]] } }
    );
  }

  // ── Group detail ────────────────────────────────────────────────────────────
  if (data.startsWith('tch_group_')) {
    const groupId = parseInt(data.replace('tch_group_', ''));
    const group = await db.getGroup(groupId);
    if (!group || Number(group.teacher_id) !== teacherId) {
      return ctx.editMessageText("❌ Guruh topilmadi.", kb.teacherPanel());
    }
    const students = await db.getGroupStudents(groupId);
    return ctx.editMessageText(
      `📁 Guruh: *${group.name}*\n👨‍🎓 O'quvchilar: ${students.length} ta`,
      { parse_mode: 'Markdown', ...kb.groupMenu(groupId) }
    );
  }

  // ── Students list ───────────────────────────────────────────────────────────
  if (data.startsWith('tch_students_')) {
    const groupId = parseInt(data.replace('tch_students_', ''));
    const group = await db.getGroup(groupId);
    const students = await db.getGroupStudents(groupId);

    let text = `👨‍🎓 *${group.name}* — O'quvchilar\n\n`;
    if (students.length === 0) {
      text += "Hali o'quvchi qo'shilmagan.";
    } else {
      text += students.map((s, i) => `${i + 1}. ${s.full_name}`).join('\n');
    }

    return ctx.editMessageText(text, {
      parse_mode: 'Markdown',
      ...kb.studentsMenu(groupId, students),
    });
  }

  // ── Add student — taklif havolasi ─────────────────────────────────────────
  if (data.startsWith('tch_add_student_')) {
    const groupId = parseInt(data.replace('tch_add_student_', ''));
    const group = await db.getGroup(groupId);
    const link = `https://t.me/${botUsername}?start=join_${groupId}`;

    return ctx.editMessageText(
      `🔗 Guruhga taklif havolasi\n\nGuruh: ${group.name}\n\nQuyidagi havolani o'quvchilarga yuboring:\n\n${link}\n\nHavola bosilganda o'quvchi avtomatik guruhga qo'shiladi.`,
      {
        reply_markup: {
          inline_keyboard: [[{ text: '⬅️ Orqaga', callback_data: `tch_students_${groupId}` }]],
        },
      }
    );
  }

  // ── Create test ─────────────────────────────────────────────────────────────
  if (data.startsWith('tch_create_test_')) {
    const groupId = parseInt(data.replace('tch_create_test_', ''));
    ctx.session.state = 'teacher_await_test_title';
    ctx.session.data = { groupId };
    return ctx.editMessageText(
      "📝 Test yaratish\n\nTest nomini kiriting\n(yoki bugungi sana uchun pastdagi tugmani bosing):",
      {
        reply_markup: {
          inline_keyboard: [
            [{ text: '📅 Bugungi sana', callback_data: `tch_test_today_${groupId}` }],
            [{ text: '⬅️ Orqaga', callback_data: `tch_group_${groupId}` }],
          ],
        },
      }
    );
  }

  // ── Test title = today ──────────────────────────────────────────────────────
  if (data.startsWith('tch_test_today_')) {
    const groupId = parseInt(data.replace('tch_test_today_', ''));
    const today = new Date().toLocaleDateString('uz-UZ');
    ctx.session.data = { groupId, testTitle: today };
    ctx.session.state = 'idle';
    return _startQuestionEntry(ctx);
  }

  // ── Add question: choice (new vs bank) ────────────────────────────────────
  if (data.startsWith('tch_add_question_')) {
    const testId = parseInt(data.replace('tch_add_question_', ''));
    ctx.session.state = 'idle';
    ctx.session.data = { ...ctx.session.data, testId, currentQ: {} };
    const questions = await db.getTestQuestions(testId);
    const num = questions.length + 1;
    return ctx.editMessageText(
      `📝 ${num}-savolni qo'shish\n\nQanday qilmoqchisiz?`,
      kb.questionEntryChoice(testId)
    );
  }

  // ── Quick question entry ───────────────────────────────────────────────────
  if (data.startsWith('tch_quick_q_')) {
    const testId = parseInt(data.replace('tch_quick_q_', ''));
    ctx.session.state = 'teacher_await_quick_question';
    ctx.session.data = { ...ctx.session.data, testId };
    const questions = await db.getTestQuestions(testId);
    const num = questions.length + 1;
    return ctx.editMessageText(
      `⚡ Tezkor kiritish rejimi\n\n${num}-savolni quyidagi formatda yuboring:\n\n` +
      `Savol matni\nA) variant\nB) variant\nC) variant\nD) variant\nA\n\n` +
      `(Oxirgi qatorda to'g'ri javob harfi — A, B, C yoki D)`,
      {
        reply_markup: {
          inline_keyboard: [
            [{ text: '⬅️ Orqaga', callback_data: `tch_add_question_${testId}` }],
          ],
        },
      }
    );
  }

  // ── New question (manual entry) ────────────────────────────────────────────
  if (data.startsWith('tch_new_q_')) {
    const testId = parseInt(data.replace('tch_new_q_', ''));
    ctx.session.state = 'teacher_await_question_text';
    ctx.session.data = { ...ctx.session.data, testId, currentQ: {} };
    return ctx.editMessageText(
      "✍️ Savol matnini kiriting:",
      {
        reply_markup: {
          inline_keyboard: [[{ text: '⬅️ Orqaga', callback_data: `tch_add_question_${testId}` }]],
        },
      }
    );
  }

  // ── Question bank: list ────────────────────────────────────────────────────
  if (data.startsWith('tch_bank_')) {
    const testId = parseInt(data.replace('tch_bank_', ''));
    const allQ = await db.getTeacherAllQuestions(ctx.from.id);
    if (allQ.length === 0) {
      return ctx.editMessageText(
        "📋 Savollar banki hali bo'sh.\n\nAvval yangi savol kiriting.",
        kb.questionEntryChoice(testId)
      );
    }
    return ctx.editMessageText(
      `📋 Savollar banki — ${allQ.length} ta savol\n\nBirini tanlang:`,
      kb.questionBankList(allQ, testId)
    );
  }

  // ── Question bank: select ──────────────────────────────────────────────────
  if (data.startsWith('tch_bsel_')) {
    const parts = data.replace('tch_bsel_', '').split('_');
    const testId = parseInt(parts[0]);
    const questionId = parseInt(parts[1]);
    const questions = await db.getTestQuestions(testId);
    const orderNum = questions.length + 1;
    await db.copyQuestionToTest(questionId, testId, orderNum);
    ctx.session.state = 'idle';
    ctx.session.data = { testId };
    return ctx.editMessageText(
      `✅ ${orderNum}-savol bank dan qo'shildi!\n\nNima qilmoqchisiz?`,
      kb.continueOrFinishTest(testId)
    );
  }

  // ── Finish test ─────────────────────────────────────────────────────────────
  if (data.startsWith('tch_finish_test_')) {
    const testId = parseInt(data.replace('tch_finish_test_', ''));
    const test = await db.getTest(testId);
    const questions = await db.getTestQuestions(testId);
    ctx.session.state = 'idle';
    ctx.session.data = {};

    if (questions.length === 0) {
      return ctx.editMessageText(
        "⚠️ Test hali bo'sh. Kamida 1 ta savol qo'shing.",
        kb.continueOrFinishTest(testId)
      );
    }

    return ctx.editMessageText(
      `✅ *Test yakunlandi!*\n\nNom: ${test.title}\nSavollar: ${questions.length} ta\n\nO'quvchilar endi bu testni ko'rishlari mumkin.`,
      { parse_mode: 'Markdown', ...kb.groupMenu(test.group_id) }
    );
  }

  // ── Correct answer via button ───────────────────────────────────────────────
  if (data.startsWith('tch_correct_')) {
    const parts = data.replace('tch_correct_', '').split('_');
    const testId = parseInt(parts[0]);
    const answer = parts[1];

    if (ctx.session.state !== 'teacher_await_correct' || ctx.session.data.testId !== testId) {
      return ctx.answerCbQuery('Amal amalga oshmadi.');
    }

    try {
      await ctx.editMessageReplyMarkup({ inline_keyboard: [] });
    } catch (_) {}

    return _saveQuestion(ctx, answer);
  }

  // ── Results: list by date ───────────────────────────────────────────────────
  if (data.startsWith('tch_results_')) {
    const groupId = parseInt(data.replace('tch_results_', ''));
    const group = await db.getGroup(groupId);
    const dateGroups = await db.getGroupTestsByDate(groupId);

    if (dateGroups.length === 0) {
      return ctx.editMessageText(
        `📊 *${group.name}* — Natijalar\n\nHali test yo'q.`,
        { parse_mode: 'Markdown', ...kb.backToGroup(groupId) }
      );
    }

    const buttons = dateGroups.map(dg => [
      { text: `📅 ${dg.test_date}`, callback_data: `tch_date_${groupId}_${dg.test_date}` },
    ]);
    buttons.push([{ text: '⬅️ Orqaga', callback_data: `tch_group_${groupId}` }]);

    return ctx.editMessageText(
      `📊 *${group.name}* — Kunlarni tanlang:`,
      { parse_mode: 'Markdown', reply_markup: { inline_keyboard: buttons } }
    );
  }

  // ── Results: tests for a specific date ─────────────────────────────────────
  if (data.startsWith('tch_date_')) {
    const raw = data.replace('tch_date_', '');
    const firstUnderscore = raw.indexOf('_');
    const groupId = parseInt(raw.substring(0, firstUnderscore));
    const dateStr = raw.substring(firstUnderscore + 1);

    const dateGroups = await db.getGroupTestsByDate(groupId);
    const dayData = dateGroups.find(d => d.test_date === dateStr);

    if (!dayData) {
      return ctx.editMessageText("❌ Ma'lumot topilmadi.");
    }

    const buttons = dayData.tests.map(t => [
      {
        text: `📝 ${t.title || 'Test'} · ${t.question_count} savol`,
        callback_data: `tch_test_result_${t.id}`,
      },
    ]);
    buttons.push([{ text: '⬅️ Orqaga', callback_data: `tch_results_${groupId}` }]);

    return ctx.editMessageText(
      `📅 *${dateStr}* — Testlar:`,
      { parse_mode: 'Markdown', reply_markup: { inline_keyboard: buttons } }
    );
  }

  // ── Result detail for one test ──────────────────────────────────────────────
  if (data.startsWith('tch_test_result_')) {
    const testId = parseInt(data.replace('tch_test_result_', ''));
    const test = await db.getTest(testId);
    const questions = await db.getTestQuestions(testId);
    const results = await db.getTestResults(testId);
    const allStudents = await db.getGroupStudents(test.group_id);

    const completedIds = new Set(results.map(r => String(r.telegram_id)));
    const notDone = allStudents.filter(s => !completedIds.has(String(s.telegram_id)));

    let text = `📊 *${test.title || test.test_date}*\n📝 Savollar: ${questions.length} ta\n\n`;

    if (results.length > 0) {
      text += '✅ *Ishlagan o\'quvchilar:*\n';
      results.forEach((r, i) => {
        const pct = Math.round((r.score / r.total) * 100);
        text += `${i + 1}. ${r.full_name} — ${r.score}/${r.total} (${pct}%)\n`;
      });
    } else {
      text += "Hali hech kim test ishlamagan.\n";
    }

    if (notDone.length > 0) {
      text += `\n❌ *Ishlamagan o'quvchilar:*\n`;
      notDone.forEach((s, i) => {
        text += `${i + 1}. ${s.full_name}\n`;
      });
    }

    text += `\n📈 Jami: ${results.length}/${allStudents.length} ta o'quvchi ishlagan`;

    const testDate = test.test_date?.toString?.().split('T')[0] ?? '';
    const groupId = test.group_id;

    return ctx.editMessageText(text, {
      parse_mode: 'Markdown',
      reply_markup: {
        inline_keyboard: [[{ text: '⬅️ Orqaga', callback_data: `tch_date_${groupId}_${testDate}` }]],
      },
    });
  }
}

// ── Internal helpers ──────────────────────────────────────────────────────────

async function _startQuestionEntry(ctx) {
  const { groupId, testTitle } = ctx.session.data;
  const today = new Date().toISOString().split('T')[0];
  const test = await db.createTest(groupId, ctx.from.id, testTitle || today, today);
  ctx.session.data.testId = test.id;
  ctx.session.data.currentQ = {};
  ctx.session.state = 'idle';

  return ctx.reply(
    `✅ Test yaratildi: "${test.title}"\n\n📝 1-savolni qo'shing:`,
    kb.questionEntryChoice(test.id)
  );
}

async function _saveQuestion(ctx, answer) {
  const { testId, currentQ } = ctx.session.data;
  const questions = await db.getTestQuestions(testId);
  const orderNum = questions.length + 1;

  await db.addQuestion(
    testId,
    currentQ.text,
    currentQ.optA,
    currentQ.optB,
    currentQ.optC,
    currentQ.optD,
    answer,
    orderNum
  );

  ctx.session.state = 'idle';
  ctx.session.data = { testId };

  const emoji = ['', '1️⃣', '2️⃣', '3️⃣', '4️⃣', '5️⃣', '6️⃣', '7️⃣', '8️⃣', '9️⃣', '🔟'];
  const num = orderNum <= 10 ? emoji[orderNum] : `${orderNum}.`;

  return ctx.reply(
    `✅ ${num} savol saqlandi! To'g'ri javob: *${answer}*\n\nNima qilmoqchisiz?`,
    { parse_mode: 'Markdown', ...kb.continueOrFinishTest(testId) }
  );
}

// ── Text message handlers ─────────────────────────────────────────────────────

async function processGroupName(ctx) {
  const name = ctx.message.text.trim();
  if (name.length < 2) return ctx.reply("❌ Guruh nomi juda qisqa. Qaytadan kiriting:");

  const group = await db.createGroup(name, ctx.from.id);
  ctx.session.state = 'idle';
  ctx.session.data = {};

  const link = `https://t.me/${botUsername}?start=join_${group.id}`;
  await ctx.reply(
    `✅ "${group.name}" guruhi yaratildi!\n\n🔗 Guruhga taklif havolasi:\n\n${link}\n\nHavolani o'quvchilarga yuboring — bosishsa avtomatik guruhga qo'shiladi.`
  );
  const groups = await db.getTeacherGroups(ctx.from.id);
  return ctx.reply(`📚 Sizning guruhlaringiz:`, kb.groupsList(groups));
}

async function processStudentId(ctx) {
  const text = ctx.message.text.trim();
  const telegramId = parseInt(text);
  const groupId = ctx.session.data.groupId;

  if (isNaN(telegramId) || telegramId <= 0) {
    return ctx.reply("❌ Noto'g'ri format. Faqat raqamli Telegram ID yuboring.");
  }

  const user = await db.getUser(telegramId);
  if (!user) {
    return ctx.reply(
      "❌ Bu ID da foydalanuvchi topilmadi.\nO'quvchi avval botga /start yuborishi kerak."
    );
  }

  if (user.role !== 'student') {
    return ctx.reply("❌ Bu foydalanuvchi o'quvchi emas (admin yoki o'qituvchi).");
  }

  const inGroup = await db.isStudentInAnyGroup(telegramId);
  if (inGroup) {
    return ctx.reply(
      `⚠️ ${user.full_name} allaqachon biror guruhda.\nBir o'quvchi faqat 1 ta guruhga qo'shilishi mumkin.`
    );
  }

  await db.addStudentToGroup(groupId, telegramId);
  ctx.session.state = 'idle';
  ctx.session.data = {};

  await ctx.reply(`✅ *${user.full_name}* guruhga qo'shildi!`, { parse_mode: 'Markdown' });

  try {
    const group = await db.getGroup(groupId);
    await ctx.telegram.sendMessage(
      telegramId,
      `📚 Siz *"${group.name}"* guruhiga qo'shildingiz!\n\nTestlarni ko'rish uchun /start bosing.`,
      { parse_mode: 'Markdown' }
    );
  } catch (_) {}

  const students = await db.getGroupStudents(groupId);
  const group = await db.getGroup(groupId);
  const list = students.map((s, i) => `${i + 1}. ${s.full_name}`).join('\n');
  return ctx.reply(
    `👨‍🎓 *${group.name}* — O'quvchilar:\n\n${list}`,
    { parse_mode: 'Markdown', ...kb.studentsMenu(groupId, students) }
  );
}

async function processTestTitle(ctx) {
  const title = ctx.message.text.trim();
  ctx.session.data.testTitle = title;
  ctx.session.state = 'idle';
  return _startQuestionEntry(ctx);
}

async function processQuestionText(ctx) {
  ctx.session.data.currentQ = { text: ctx.message.text.trim() };
  ctx.session.state = 'teacher_await_opt_a';
  return ctx.reply("🅰 A variantini kiriting:");
}

async function processOptA(ctx) {
  ctx.session.data.currentQ.optA = ctx.message.text.trim();
  ctx.session.state = 'teacher_await_opt_b';
  return ctx.reply("🅱 B variantini kiriting:");
}

async function processOptB(ctx) {
  ctx.session.data.currentQ.optB = ctx.message.text.trim();
  ctx.session.state = 'teacher_await_opt_c';
  return ctx.reply("🅲 C variantini kiriting:");
}

async function processOptC(ctx) {
  ctx.session.data.currentQ.optC = ctx.message.text.trim();
  ctx.session.state = 'teacher_await_opt_d';
  return ctx.reply("🅳 D variantini kiriting:");
}

async function processOptD(ctx) {
  ctx.session.data.currentQ.optD = ctx.message.text.trim();
  ctx.session.state = 'teacher_await_correct';
  const { testId } = ctx.session.data;
  return ctx.reply(
    "✅ To'g'ri javob qaysi biri?",
    kb.correctAnswerButtons(testId)
  );
}

async function processQuickQuestion(ctx) {
  const lines = ctx.message.text.trim().split('\n').map(l => l.trim()).filter(l => l);

  if (lines.length < 6) {
    return ctx.reply(
      "❌ Kamida 6 qator kerak. Format:\n\n" +
      "Savol matni\nA) variant\nB) variant\nC) variant\nD) variant\nA"
    );
  }

  const strip = (line) => line.replace(/^[A-Da-d][).:\-\s]+/, '').trim();
  const questionText = lines[0];
  const optA = strip(lines[1]);
  const optB = strip(lines[2]);
  const optC = strip(lines[3]);
  const optD = strip(lines[4]);
  const answer = lines[5].toUpperCase().replace(/[^ABCD]/g, '');

  if (!['A', 'B', 'C', 'D'].includes(answer)) {
    return ctx.reply("❌ Oxirgi qatorda faqat A, B, C yoki D harfi bo'lishi kerak.");
  }

  const { testId } = ctx.session.data;
  const questions = await db.getTestQuestions(testId);
  const orderNum = questions.length + 1;

  await db.addQuestion(testId, questionText, optA, optB, optC, optD, answer, orderNum);

  const emoji = ['', '1️⃣', '2️⃣', '3️⃣', '4️⃣', '5️⃣', '6️⃣', '7️⃣', '8️⃣', '9️⃣', '🔟'];
  const num = orderNum <= 10 ? emoji[orderNum] : `${orderNum}.`;

  ctx.session.state = 'teacher_await_quick_question';

  return ctx.reply(
    `✅ ${num} savol saqlandi! Javob: ${answer}\n\n⚡ Keyingi savolni yuboring yoki testni yakunlang:`,
    kb.quickFinishTest(testId)
  );
}

async function processCorrectAnswer(ctx) {
  const answer = ctx.message.text.trim().toUpperCase();
  if (!['A', 'B', 'C', 'D'].includes(answer)) {
    return ctx.reply("❌ Faqat A, B, C yoki D harfini yuboring:");
  }
  return _saveQuestion(ctx, answer);
}

module.exports = {
  setBotUsername,
  showPanel, handleCallback,
  processGroupName, processTestTitle,
  processQuestionText, processOptA, processOptB, processOptC, processOptD,
  processCorrectAnswer, processQuickQuestion,
};

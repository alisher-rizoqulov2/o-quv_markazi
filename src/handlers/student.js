const db = require('../db');
const kb = require('../keyboards');

// userId → { testId, questions, currentIndex, score, chatId }
const testStates = new Map();
// userId → timeoutId
const activeTimers = new Map();

function createStudentHandler(bot) {
  // ── Send one question ───────────────────────────────────────────────────────
  async function sendQuestion(userId, chatId) {
    const state = testStates.get(userId);
    if (!state) return;

    const { testId, questions, currentIndex } = state;

    if (currentIndex >= questions.length) {
      return finishTest(userId, chatId);
    }

    const q = questions[currentIndex];
    const num = currentIndex + 1;
    const total = questions.length;

    const text =
      `❓ *${num}/${total}-savol:*\n\n${q.question_text}\n\n` +
      `🅰 A: ${q.option_a}\n` +
      `🅱 B: ${q.option_b}\n` +
      `🅲 C: ${q.option_c}\n` +
      `🅳 D: ${q.option_d}\n\n` +
      `⏱ *60 soniya*`;

    let sent;
    try {
      sent = await bot.telegram.sendMessage(chatId, text, {
        parse_mode: 'Markdown',
        reply_markup: kb.answerButtons(testId, q.id).reply_markup,
      });
    } catch (_) {
      return;
    }

    state.currentMessageId = sent.message_id;

    // Cancel previous timer
    if (activeTimers.has(userId)) clearTimeout(activeTimers.get(userId));

    const timeout = setTimeout(async () => {
      activeTimers.delete(userId);
      const st = testStates.get(userId);
      if (!st || st.currentIndex !== currentIndex) return;

      // Save as skipped
      try { await db.saveStudentAnswer(testId, q.id, userId, null, false); } catch (_) {}

      // Disable buttons and mark expired
      try {
        await bot.telegram.editMessageText(chatId, sent.message_id, null,
          text + '\n\n⏰ *Vaqt tugadi!* Javob berilmadi.',
          { parse_mode: 'Markdown', reply_markup: { inline_keyboard: [] } }
        );
      } catch (_) {}

      st.currentIndex++;
      setTimeout(() => sendQuestion(userId, chatId), 1200);
    }, 60_000);

    activeTimers.set(userId, timeout);
  }

  // ── Finish test ─────────────────────────────────────────────────────────────
  async function finishTest(userId, chatId) {
    const state = testStates.get(userId);
    if (!state) return;

    const { testId, questions, score } = state;
    const total = questions.length;
    const pct = Math.round((score / total) * 100);

    testStates.delete(userId);
    if (activeTimers.has(userId)) {
      clearTimeout(activeTimers.get(userId));
      activeTimers.delete(userId);
    }

    await db.saveTestResult(testId, userId, score, total);

    let badge = '😔';
    if (pct >= 90) badge = '🏆';
    else if (pct >= 70) badge = '👍';
    else if (pct >= 50) badge = '👌';

    try {
      await bot.telegram.sendMessage(
        chatId,
        `${badge} *Test yakunlandi!*\n\n` +
        `✅ To'g'ri javoblar: *${score}* ta\n` +
        `❌ Noto'g'ri: *${total - score}* ta\n` +
        `📊 Natija: *${score}/${total}* (${pct}%)\n\n` +
        `Bosh menyuga qaytish uchun /start bosing.`,
        { parse_mode: 'Markdown' }
      );
    } catch (_) {}
  }

  // ── Show student panel ──────────────────────────────────────────────────────
  async function showPanel(ctx) {
    const user = ctx.dbUser;
    const groups = await db.getStudentGroups(ctx.from.id);

    if (groups.length === 0) {
      return ctx.reply(
        `👤 ${user.full_name}\n\nSiz hali hech qanday guruhga qo'shilmagansiz.\n\nO'qituvchingizdan guruhga qo'shishni so'rang.`
      );
    }

    const groupList = groups.map((g, i) => `${i + 1}. ${g.name}`).join('\n');
    return ctx.reply(
      `👤 ${user.full_name}\n📚 Guruhlar:\n${groupList}\n\nNima qilmoqchisiz?`,
      kb.studentPanel()
    );
  }

  // ── Handle callback queries ─────────────────────────────────────────────────
  async function handleCallback(ctx) {
    const data = ctx.callbackQuery.data;
    await ctx.answerCbQuery();
    const studentId = ctx.from.id;
    const chatId = ctx.chat.id;

    // Panel
    if (data === 'std_panel') {
      const user = ctx.dbUser;
      const groups = await db.getStudentGroups(studentId);
      const groupList = groups.length
        ? groups.map((g, i) => `${i + 1}. ${g.name}`).join('\n')
        : "Yo'q";
      return ctx.editMessageText(
        `👤 ${user.full_name}\n📚 Guruhlar:\n${groupList}\n\nNima qilmoqchisiz?`,
        kb.studentPanel()
      );
    }

    // Profile
    if (data === 'std_profile') {
      const user = ctx.dbUser;
      const groups = await db.getStudentGroups(studentId);
      const groupList = groups.length
        ? groups.map(g => g.name).join(', ')
        : 'Belgilanmagan';
      return ctx.editMessageText(
        `👤 Profil\n\nIsm: ${user.full_name}\nGuruhlar: ${groupList}\nRo'yxatdan: ${new Date(user.created_at).toLocaleDateString('uz-UZ')}`,
        {
          reply_markup: { inline_keyboard: [[{ text: '⬅️ Orqaga', callback_data: 'std_panel' }]] },
        }
      );
    }

    // Tests list
    if (data === 'std_tests') {
      const tests = await db.getPendingTests(studentId);
      if (tests.length === 0) {
        return ctx.editMessageText(
          "📝 *Testlar*\n\nHozircha ishlanmagan test yo'q. ✅",
          {
            parse_mode: 'Markdown',
            reply_markup: {
              inline_keyboard: [
                [{ text: '🔄 Yangilash', callback_data: 'std_tests' }],
                [{ text: '⬅️ Orqaga', callback_data: 'std_panel' }],
              ],
            },
          }
        );
      }
      return ctx.editMessageText(
        `📝 *Ishlanmagan testlar* (${tests.length} ta):`,
        { parse_mode: 'Markdown', ...kb.testsList(tests) }
      );
    }

    // Start test
    if (data.startsWith('std_start_test_')) {
      const testId = parseInt(data.replace('std_start_test_', ''));

      // Check if already in a test
      if (testStates.has(studentId)) {
        return ctx.editMessageText(
          "⚠️ Siz hozir boshqa test yechayapsiz. Avval uni tugating."
        );
      }

      const done = await db.hasCompletedTest(testId, studentId);
      if (done) {
        return ctx.editMessageText(
          "⚠️ Siz bu testni allaqachon ishlagansiz.",
          kb.studentPanel()
        );
      }

      const questions = await db.getTestQuestions(testId);
      if (questions.length === 0) {
        return ctx.editMessageText("❌ Bu testda savollar yo'q.", kb.studentPanel());
      }

      testStates.set(studentId, {
        testId,
        questions,
        currentIndex: 0,
        score: 0,
        chatId,
      });

      await ctx.editMessageText(
        `🎯 *Test boshlandi!*\n\n📝 Jami: ${questions.length} ta savol\n⏱ Har bir savolga 60 soniya\n\nDiqqat! Hozir boshlanadi...`,
        { parse_mode: 'Markdown' }
      );

      setTimeout(() => sendQuestion(studentId, chatId), 2000);
      return;
    }

    // Answer
    if (data.startsWith('std_ans_')) {
      const parts = data.replace('std_ans_', '').split('_');
      const testId = parseInt(parts[0]);
      const questionId = parseInt(parts[1]);
      const answer = parts[2];

      const state = testStates.get(studentId);
      if (!state || state.testId !== testId) {
        return ctx.answerCbQuery("Bu test allaqachon tugagan.");
      }

      const { questions, currentIndex, currentMessageId } = state;
      const q = questions[currentIndex];

      if (q.id !== questionId) {
        return ctx.answerCbQuery("Eski savol, kuting...");
      }

      // Cancel timer
      if (activeTimers.has(studentId)) {
        clearTimeout(activeTimers.get(studentId));
        activeTimers.delete(studentId);
      }

      const isCorrect = answer === q.correct_answer;
      if (isCorrect) state.score++;

      await db.saveStudentAnswer(testId, questionId, studentId, answer, isCorrect);

      const resultLine = isCorrect
        ? '\n\n✅ *To\'g\'ri javob!*'
        : `\n\n❌ *Noto'g'ri!* To'g'ri javob: *${q.correct_answer}*`;

      const origText =
        `❓ *${currentIndex + 1}/${questions.length}-savol:*\n\n${q.question_text}\n\n` +
        `🅰 A: ${q.option_a}\n🅱 B: ${q.option_b}\n🅲 C: ${q.option_c}\n🅳 D: ${q.option_d}\n\n⏱ *60 soniya*`;

      try {
        await ctx.editMessageText(origText + resultLine, {
          parse_mode: 'Markdown',
          reply_markup: { inline_keyboard: [] },
        });
      } catch (_) {}

      state.currentIndex++;
      setTimeout(() => sendQuestion(studentId, chatId), 1500);
    }
  }

  return { showPanel, handleCallback };
}

module.exports = createStudentHandler;

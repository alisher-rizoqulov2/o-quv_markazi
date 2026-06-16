const { Markup } = require('telegraf');

const adminPanel = () =>
  Markup.inlineKeyboard([
    [Markup.button.callback('➕ O\'qituvchi qo\'shish', 'adm_add_teacher')],
    [Markup.button.callback('👥 O\'qituvchilar ro\'yxati', 'adm_teachers')],
  ]);

const teacherPanel = () =>
  Markup.inlineKeyboard([
    [Markup.button.callback('📚 Guruhlarim', 'tch_groups')],
  ]);

const studentPanel = () =>
  Markup.inlineKeyboard([
    [Markup.button.callback('📝 Testlar', 'std_tests')],
    [Markup.button.callback('👤 Profil', 'std_profile')],
  ]);

const groupsList = (groups) => {
  const buttons = groups.map(g => [
    Markup.button.callback(`📁 ${g.name}`, `tch_group_${g.id}`),
    Markup.button.callback('🗑', `tch_del_group_confirm_${g.id}`),
  ]);
  buttons.push([Markup.button.callback('➕ Yangi guruh yaratish', 'tch_create_group')]);
  buttons.push([Markup.button.callback('⬅️ Bosh menyu', 'tch_panel')]);
  return Markup.inlineKeyboard(buttons);
};

const groupMenu = (groupId, groupName) =>
  Markup.inlineKeyboard([
    [Markup.button.callback('👨‍🎓 O\'quvchilar', `tch_students_${groupId}`)],
    [Markup.button.callback('📝 Test yaratish', `tch_create_test_${groupId}`)],
    [Markup.button.callback('📊 Test natijalari', `tch_results_${groupId}`)],
    [Markup.button.callback('⬅️ Guruhlar', 'tch_groups')],
  ]);

const studentsMenu = (groupId, students) => {
  const buttons = students.map(s => [
    Markup.button.callback(`👤 ${s.full_name}`, `tch_noop`),
  ]);
  buttons.push([Markup.button.callback('➕ O\'quvchi qo\'shish', `tch_add_student_${groupId}`)]);
  buttons.push([Markup.button.callback('⬅️ Orqaga', `tch_group_${groupId}`)]);
  return Markup.inlineKeyboard(buttons);
};

const continueOrFinishTest = (testId) =>
  Markup.inlineKeyboard([
    [Markup.button.callback('➕ Yana savol qo\'shish', `tch_add_question_${testId}`)],
    [Markup.button.callback('✅ Testni yakunlash', `tch_finish_test_${testId}`)],
  ]);

const questionEntryChoice = (testId) =>
  Markup.inlineKeyboard([
    [Markup.button.callback('⚡ Tezkor kiritish', `tch_quick_q_${testId}`)],
    [Markup.button.callback('✍️ Bosqichli kiritish', `tch_new_q_${testId}`)],
    [Markup.button.callback('📋 Savollar bankidan tanlash', `tch_bank_${testId}`)],
    [Markup.button.callback('✅ Testni yakunlash', `tch_finish_test_${testId}`)],
  ]);

const quickFinishTest = (testId) =>
  Markup.inlineKeyboard([
    [Markup.button.callback('✅ Testni yakunlash', `tch_finish_test_${testId}`)],
    [Markup.button.callback('🔀 Boshqa usulda qo\'shish', `tch_add_question_${testId}`)],
  ]);

const questionBankList = (questions, testId) => {
  const buttons = questions.map(q => {
    const short = q.question_text.length > 45
      ? q.question_text.substring(0, 45) + '...'
      : q.question_text;
    return [Markup.button.callback(`❓ ${short}`, `tch_bsel_${testId}_${q.id}`)];
  });
  buttons.push([Markup.button.callback('⬅️ Orqaga', `tch_add_question_${testId}`)]);
  return Markup.inlineKeyboard(buttons);
};

const correctAnswerButtons = (testId) =>
  Markup.inlineKeyboard([
    [
      Markup.button.callback('A', `tch_correct_${testId}_A`),
      Markup.button.callback('B', `tch_correct_${testId}_B`),
      Markup.button.callback('C', `tch_correct_${testId}_C`),
      Markup.button.callback('D', `tch_correct_${testId}_D`),
    ],
  ]);

const answerButtons = (testId, questionId) =>
  Markup.inlineKeyboard([
    [
      Markup.button.callback('🅰 A', `std_ans_${testId}_${questionId}_A`),
      Markup.button.callback('🅱 B', `std_ans_${testId}_${questionId}_B`),
    ],
    [
      Markup.button.callback('🅲 C', `std_ans_${testId}_${questionId}_C`),
      Markup.button.callback('🅳 D', `std_ans_${testId}_${questionId}_D`),
    ],
  ]);

const testsList = (tests) => {
  const buttons = tests.map(t => [
    Markup.button.callback(
      `📝 ${t.title || t.test_date} · ${t.group_name} · ${t.question_count} savol`,
      `std_start_test_${t.id}`
    ),
  ]);
  buttons.push([Markup.button.callback('🔄 Yangilash', 'std_tests')]);
  buttons.push([Markup.button.callback('⬅️ Orqaga', 'std_panel')]);
  return Markup.inlineKeyboard(buttons);
};

const backToGroup = (groupId) =>
  Markup.inlineKeyboard([
    [Markup.button.callback('⬅️ Orqaga', `tch_group_${groupId}`)],
  ]);

const backToResults = (groupId) =>
  Markup.inlineKeyboard([
    [Markup.button.callback('⬅️ Orqaga', `tch_results_${groupId}`)],
  ]);

module.exports = {
  adminPanel, teacherPanel, studentPanel,
  groupsList, groupMenu, studentsMenu,
  continueOrFinishTest, questionEntryChoice, questionBankList, quickFinishTest,
  correctAnswerButtons, answerButtons,
  testsList, backToGroup, backToResults,
};

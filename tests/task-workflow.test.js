import test from 'node:test';
import assert from 'node:assert/strict';
import { createTask, normalizeTask, statusFields, taskStatus, taskCounts, todayProgress, completedTodayCount, selectTasks, isOverdue, progressEntry, weekDates, weekTasks, weekLayout } from '../src/modules/task.js';
import { validateAttachments, imagePreviewable, MAX_FILE_SIZE, MAX_TASK_SIZE } from '../src/modules/attachment.js';

const now = '2026-11-23T08:00:00.000Z';
const date = '2026-11-23';
const fields = { title: '学习任务', category: '学习', priority: 'none', dueDate: date, dueTime: '09:00' };

test('搜索跨状态匹配标题、备注、标签和子任务，保留类别筛选并排除已删除内容', () => {
  const base = createTask(fields, 'base', now);
  const tasks = [
    { ...base, id: 'title', title: 'ＡＢＣ 课程', status: 'done' },
    { ...base, id: 'note', note: 'abc 项目', status: 'cancel' },
    { ...base, id: 'tag', tags: ['Abc'], dueDate: '' },
    { ...base, id: 'child', subtasks: [{ title: 'ABC 资料' }] },
    { ...base, id: 'deleted', title: 'abc', deletedAt: now },
    { ...base, id: 'removed-child', subtasks: [{ title: 'abc', deletedAt: now }] },
    { ...base, id: 'other', title: 'abc', category: '工作' },
  ];
  const state = { tab: 'today', category: '学习', filter: 'high', status: 'todo', query: '  aBc  ' };
  assert.deepEqual(selectTasks(tasks, state, date).map(task => task.id), ['child', 'note', 'title', 'tag']);
  assert.deepEqual(selectTasks(tasks, { ...state, query: '资料' }, date).map(task => task.id), ['child']);
  assert.deepEqual(selectTasks(tasks, { ...state, query: ' ' }, date), []);
});

test('周历从周一开始，跨年翻页按本地日历日计算', () => {
  const week = weekDates('2027-01-03');
  assert.deepEqual(week, ['2026-12-28', '2026-12-29', '2026-12-30', '2026-12-31', '2027-01-01', '2027-01-02', '2027-01-03']);
  assert.equal(weekDates(week[0], 1)[0], '2027-01-04');
  assert.equal(weekDates('2027-01-04', -1)[0], week[0]);
});

test('周历按截止时间排序，跨周任务每周只计一次，保留已完成任务', () => {
  const task = createTask(fields, 'first', now);
  const tasks = [
    { ...task, id: 'all-day', dueTime: '' },
    { ...task, id: 'range', timeMode: 'range', startDate: date, dueDate: '2026-11-30' },
    { ...task, id: 'done', status: 'done', dueTime: '08:00' },
    { ...task, id: 'deleted', deletedAt: now },
    { ...task, id: 'canceled', status: 'cancel' },
    { ...task, id: 'undated', dueDate: '' },
    task,
  ];
  assert.deepEqual(weekTasks(tasks, weekDates(date)).map(item => item.id), ['done', 'first', 'all-day', 'range']);
  assert.deepEqual(weekTasks(tasks, weekDates(date, 1)).map(item => item.id), ['range']);
});

test('周历按周边界截取时间段，重叠任务分行，同日时间段保留在当天', () => {
  const dates = weekDates(date);
  const range = (id, startDate, dueDate) => ({ id, timeMode: 'range', startDate, dueDate });
  const tasks = [
    range('long', '2026-11-20', '2026-12-02'),
    range('first', dates[1], dates[3]),
    range('second', dates[4], dates[6]),
    range('same-day', dates[2], dates[2]),
  ];
  const layout = weekLayout(weekTasks(tasks, dates), dates);
  assert.deepEqual(layout.spans.map(s => [s.task.id, s.first, s.end, s.lane]), [
    ['long', 0, 6, 0], ['first', 1, 3, 1], ['second', 4, 6, 1],
  ]);
  assert.equal(layout.days[2][0].id, 'same-day');
  const next = weekDates(date, 1);
  const [continuation] = weekLayout(weekTasks(tasks, next), next).spans;
  assert.deepEqual([continuation.first, continuation.end], [0, 2]);
});

test('五种状态分别计数，Cancel 排除进度，活动状态都能筛选', () => {
  const tasks = ['todo', 'wip', 'pending', 'done', 'cancel'].map(status => createTask({ ...fields, status }, status, now));
  assert.deepEqual(taskCounts(tasks, date, new Date(`${date}T08:00:00`)), { today: 3, upcoming: 3, overdue: 0, completed: 1, canceled: 1 });
  assert.deepEqual(todayProgress(tasks, date), { total: 4, completed: 1, remaining: 3, percent: 25 });
  for (const status of ['todo', 'wip', 'pending']) assert.equal(selectTasks(tasks, { tab: 'upcoming', category: 'all', filter: 'all', sort: 'due', status }, date)[0].status, status);
  assert.equal(isOverdue(tasks[4], new Date('2026-11-24T12:00:00')), false);
  assert.equal(isOverdue(tasks[1], new Date('2026-11-24T12:00:00')), true);
});

test('只有完成最后一项今日任务才触发庆祝，按全部类别统计', () => {
  const first = createTask(fields, 'first', now);
  const second = { ...first, id: 'second', category: '工作', timeMode: 'range', startDate: date, dueDate: '2026-11-24' };
  const ignored = [
    { ...first, id: 'future', dueDate: '2026-11-24' },
    { ...first, id: 'cancel', status: 'cancel' },
    { ...first, id: 'deleted', deletedAt: now },
    { ...first, id: 'undated', dueDate: '' },
  ];
  const done = task => ({ ...task, ...statusFields(task, 'done', now) });
  const before = [first, second, ...ignored];
  const partial = [done(first), second, ...ignored];
  const complete = [done(first), done(second), ...ignored];
  assert.equal(completedTodayCount(before, partial, first.id, date), 0);
  assert.equal(completedTodayCount(partial, complete, second.id, date), 2);
  assert.equal(completedTodayCount(complete, complete, second.id, date), 0);
  assert.equal(completedTodayCount(partial, [done(first), ...ignored], second.id, date), 0);
  assert.equal(completedTodayCount(ignored, [...ignored, done(first)], first.id, date), 0);
  assert.equal(completedTodayCount(complete, complete.map(done), 'future', date), 0);
});

test('旧完成标记兼容，状态切换维护完成与取消时间', () => {
  assert.equal(normalizeTask({ completed: true }).status, 'done');
  assert.equal(taskStatus({ completed: false }), 'todo');
  const done = { ...fields, ...statusFields({ status: 'wip' }, 'done', now) };
  assert.equal(done.completedAt, now);
  assert.equal(statusFields(done, 'done', 'later').completedAt, now);
  assert.equal(statusFields(done, 'pending', 'later').completedAt, null);
  assert.equal(statusFields(done, 'cancel', now).canceledAt, now);
  assert.equal(statusFields({ status: 'cancel' }, 'todo', now).canceledAt, null);
  for (const status of ['other', '__proto__']) assert.throws(() => statusFields(done, status));
});

test('进展记录保留文字与提交时间，拒绝空白和过长文本', () => {
  assert.deepEqual(progressEntry(' 已完成第一章\n等待反馈 ', now, 'entry'), { id: 'entry', text: '已完成第一章\n等待反馈', createdAt: now });
  assert.throws(() => progressEntry('   '));
  assert.throws(() => progressEntry('a'.repeat(2001)));
  assert.deepEqual(normalizeTask({ completed: false }).journal, []);
});

test('常用附件类型、大小和数量边界', () => {
  const files = ['截图.PNG', '报告.docx', '预算.xlsx', '演示.pptx', '说明.pdf', '数据.csv', '旧版.doc', '旧版.xls', '旧版.ppt'].map(name => ({ name, size: 1024 }));
  assert.doesNotThrow(() => validateAttachments(files));
  assert.doesNotThrow(() => validateAttachments([{ name: '报告.docx', size: MAX_FILE_SIZE }]));
  assert.throws(() => validateAttachments([{ name: '过大.pptx', size: MAX_FILE_SIZE + 1 }]));
  assert.throws(() => validateAttachments(Array.from({ length: 21 }, () => ({ name: '截图.png', size: 1 }))));
  assert.throws(() => validateAttachments(Array.from({ length: 6 }, () => ({ name: '报告.docx', size: MAX_TASK_SIZE / 5 }))));
  for (const name of ['script.html', 'app.exe', 'vector.svg']) assert.throws(() => validateAttachments([{ name, size: 1 }]));
  assert.equal(imagePreviewable('截图.PNG'), true);
  assert.equal(imagePreviewable('报告.docx'), false);
});

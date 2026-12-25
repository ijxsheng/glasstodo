import { locale, t } from './i18n.js';
import { escapeHTML as html, isOverdue, localDate, taskStatus, weekLayout } from './task.js';

const rangeFormat = new Intl.DateTimeFormat(locale, { year: 'numeric', month: 'short', day: 'numeric' });
const weekdayFormat = new Intl.DateTimeFormat(locale, { weekday: 'short' });
const shortDate = new Intl.DateTimeFormat(locale, { month: 'numeric', day: 'numeric' });

function taskTime(task) {
  if (task.timeMode !== 'range') return task.dueTime || t('全天');
  if (task.startDate === task.dueDate) return `${task.startTime} – ${task.dueTime}`;
  const start = shortDate.format(new Date(`${task.startDate}T12:00:00`));
  const end = shortDate.format(new Date(`${task.dueDate}T12:00:00`));
  return `${start} ${task.startTime} – ${end} ${task.dueTime}`;
}

function taskCard(task, now, categoryLabel, lane = null) {
  const done = taskStatus(task) === 'done';
  const overdue = isOverdue(task, now);
  const time = taskTime(task);
  const status = done ? t('已完成') : overdue ? t('已逾期') : '';
  const range = lane === null ? '' : `data-range="${lane % 2}"`;
  return `<button class="week-task ${done ? 'done' : overdue ? 'late' : ''}" data-detail="${html(task.id)}" ${range}>
    <span class="week-time">${html(time)}${status ? ` <span>· ${status}</span>` : ''}</span>
    <strong>${html(task.title)}</strong>
    <span class="week-category">${html(categoryLabel(task.category))}</span>
  </button>`;
}

function rangeBar({ task, first, end, lane }, dates, now, categoryLabel) {
  const earlier = task.startDate < dates[0] ? ' continues-before' : '';
  const later = task.dueDate > dates.at(-1) ? ' continues-after' : '';
  const style = `--first:${first + 1};--end:${end + 2};--lane:${lane + 1}`;
  return `<div class="week-span${earlier}${later}" style="${style}" data-range="${lane % 2}">
    ${taskCard(task, now, categoryLabel)}
  </div>`;
}

export function renderWeek(dates, tasks, now, categoryLabel) {
  const days = dates.map(date => new Date(`${date}T12:00:00`));
  const today = localDate(now);
  document.querySelector('#week-range').textContent = rangeFormat.formatRange(days[0], days[6]);
  const layout = weekLayout(tasks, dates);
  const grid = document.querySelector('#week-grid');
  grid.style.setProperty('--lanes', layout.lanes);
  const columns = days.map((day, index) => {
    const date = dates[index];
    const current = date === today;
    const items = layout.days[index];
    const starting = layout.spans.filter(span => span.first === index);
    const covered = layout.spans.some(span => span.first <= index && index <= span.end);
    return `<section class="week-day" data-add-date="${date}" style="--day:${index + 1}" ${current ? 'aria-current="date"' : ''}>
      <h4><button class="week-add" data-write aria-label="${t('新增任务')} · ${date}">
        <time datetime="${date}">${weekdayFormat.format(day)} <b>${day.getDate()}</b></time>
      </button></h4>
      <div class="week-tasks">
        ${starting.map(({ task, lane }) => taskCard(task, now, categoryLabel, lane)).join('')}
        ${items.map(task => taskCard(task, now, categoryLabel)).join('')}
        ${!covered && !items.length ? `<span class="week-empty">${t('无任务')}</span>` : ''}
      </div>
    </section>`;
  }).join('');
  grid.innerHTML = columns + layout.spans.map(span => rangeBar(span, dates, now, categoryLabel)).join('');
}

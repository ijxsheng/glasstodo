import { locale, t } from './i18n.js';
import { escapeHTML as html, isOverdue, localDate, taskStatus } from './task.js';

const rangeFormat = new Intl.DateTimeFormat(locale, { year: 'numeric', month: 'short', day: 'numeric' });
const weekdayFormat = new Intl.DateTimeFormat(locale, { weekday: 'short' });

function taskCard(task, now, categoryLabel) {
  const done = taskStatus(task) === 'done';
  const overdue = isOverdue(task, now);
  const time = task.dueTime || t('全天');
  const status = done ? t('已完成') : overdue ? t('已逾期') : '';
  return `<button class="week-task ${done ? 'done' : overdue ? 'late' : ''}" data-detail="${html(task.id)}">
    <span class="week-time">${html(time)}${status ? ` · ${status}` : ''}</span>
    <strong>${html(task.title)}</strong>
    <span class="week-category">${html(categoryLabel(task.category))}</span>
  </button>`;
}

export function renderWeek(dates, tasks, now, categoryLabel) {
  const days = dates.map(date => new Date(`${date}T12:00:00`));
  const today = localDate(now);
  document.querySelector('#week-range').textContent = rangeFormat.formatRange(days[0], days[6]);
  document.querySelector('#week-grid').innerHTML = days.map((day, index) => {
    const date = dates[index];
    const current = date === today;
    const items = tasks.filter(task => task.dueDate === date);
    return `<section class="week-day" ${current ? 'aria-current="date"' : ''}>
      <h4><time datetime="${date}">${weekdayFormat.format(day)} <b>${day.getDate()}</b></time></h4>
      <div class="week-tasks">${items.length
        ? items.map(task => taskCard(task, now, categoryLabel)).join('')
        : `<span class="week-empty">${t('无任务')}</span>`}</div>
    </section>`;
  }).join('');
}

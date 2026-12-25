import '../celebration.css';
import { language, t, taskCount } from './i18n.js';
import { completedTodayCount } from './task.js';

const dialog = document.createElement('dialog');
dialog.id = 'celebration';
dialog.setAttribute('closedby', 'any');
dialog.setAttribute('aria-labelledby', 'celebration-title');
dialog.setAttribute('aria-describedby', 'celebration-message');
dialog.innerHTML = `
  <div class="celebration-art" aria-hidden="true">
    <span>🎉</span>
    ${Array.from({ length: 24 }, (_, index) => `<i style="--angle:${index * 15}deg"></i>`).join('')}
  </div>
  <h2 id="celebration-title">${t('太棒了！完成了今天的全部任务！')}</h2>
  <p id="celebration-message"></p>
  <form method="dialog">
    <button class="primary-button" autofocus>${t('关闭')}</button>
  </form>
`;
document.body.append(dialog);

export function showDailyCelebration(before, after, id) {
  const count = completedTodayCount(before, after, id);
  if (!count) return;
  dialog.querySelector('#celebration-message').textContent = language === 'zh'
    ? `共完成 ${taskCount(count)}任务，辛苦啦！`
    : `You completed ${taskCount(count)} today.`;
  dialog.showModal();
}

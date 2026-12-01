import { bondScore, touhouLessons } from './touhou.js';

function setText(card, selector, value) {
  const node = card.querySelector(selector);
  if (node && node.textContent !== value) node.textContent = value;
}

export function registerTouhouHeaders({ active, chat, relation, learned }) {
  const root = document.getElementById('chat');
  if (!root) return () => {};

  function refresh() {
    if (!active()) return;
    const index = chat().findLastIndex(message => message && !message.is_user && !message.is_system);
    if (index < 0) return;
    const latest = root.querySelector('.mes[mesid="' + index + '"] .mes_text');
    if (!latest) return;
    const lessons = learned();
    for (const card of latest.querySelectorAll('.th-speaker')) {
      const name = card.querySelector('.th-name')?.textContent?.trim();
      if (!name) continue;
      const score = bondScore(relation(name)?.bond);
      const drills = touhouLessons(name);
      const next = drills.find(drill => !Object.hasOwn(lessons, drill.id));
      const lesson = next || drills.at(-1);
      const status = !lesson ? 'รอข้อมูล' : !next ? 'เรียนครบแล้ว'
        : score >= next.required ? 'พร้อมเรียน' : 'Bond ' + next.required;
      if (card.dataset.bond !== String(score)) {
        card.dataset.bond = String(score);
        card.style.setProperty('--th-bond', score + '%');
      }
      if (card.dataset.lesson !== status) card.dataset.lesson = status;
      setText(card, '.th-score strong', String(score));
      setText(card, '.th-lesson-name strong', lesson?.name || '—');
      setText(card, '.th-status', status);
    }
  }

  new MutationObserver(refresh).observe(root, { childList: true, subtree: true });
  return refresh;
}

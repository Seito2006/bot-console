import { esc, relationshipLevel } from './core.js';
import { hsrContactName } from './story-metadata.js';

const score = (number, fallback) => number != null && Number.isFinite(Number(number)) ? Number(number) : fallback;
const contactKey = name => hsrContactName(name).trim().toLowerCase();

export function changesBetween(previous, current) {
  const prior = new Map(Object.entries(previous).map(([name, value]) => [contactKey(name), value]));
  return Object.entries(current).flatMap(([name, value]) => {
    const old = prior.get(contactKey(name));
    const from = relationshipLevel(old);
    const to = relationshipLevel(value);
    if (!from || !to || from.toLowerCase() === to.toLowerCase()) return [];
    const before = [score(old?.bond, 5), score(old?.trust, 10)];
    const after = [score(value?.bond, before[0]), score(value?.trust, before[1])];
    return [{ name, before, after, from, to }];
  });
}

export function showRelationshipNotice(notice) {
  notice.hidden = false;
  if (typeof notice.showPopover === 'function' && !notice.matches(':popover-open')) notice.showPopover();
}

export function hideRelationshipNotice(notice) {
  if (typeof notice.hidePopover === 'function' && notice.matches(':popover-open')) notice.hidePopover();
  notice.hidden = true;
}

export function createHsrStoryPopups({ canShow, portrait, choose, decide, track, openRelationships }) {
  const missions = new Map();
  const relationships = new Map();
  let selected, timer;
  const dialog = document.createElement('dialog');
  dialog.className = 'bc-hsr-mission-popup';
  dialog.setAttribute('aria-labelledby', 'bc-hsr-mission-title');
  dialog.innerHTML = '<header><small>ภารกิจใหม่</small><h2 id="bc-hsr-mission-title"></h2></header>' +
    '<p class="bc-hsr-mission-objective"></p><div class="bc-hsr-mission-choices"></div><footer>' +
    '<button type="button" data-action="later" autofocus>ไว้ทีหลัง</button><button type="button" data-action="track">ติดตาม</button>' +
    '<button type="button" data-action="decline">ปฏิเสธ</button><button type="button" data-action="accept">รับภารกิจ</button></footer>';
  const notice = document.createElement('aside');
  notice.className = 'bc-hsr-relation-popup';
  notice.hidden = true;
  notice.setAttribute('popover', 'manual');
  notice.setAttribute('aria-label', 'ความสัมพันธ์เปลี่ยนแปลง');
  notice.innerHTML = '<header><button type="button" data-action="relationships">ความสัมพันธ์เปลี่ยนแปลง</button>' +
    '<button type="button" data-action="dismiss" aria-label="ปิดแจ้งเตือน">×</button></header>' +
    '<div class="bc-hsr-relation-list" role="status" aria-live="polite"></div>';
  document.body.append(dialog, notice);

  function hideNotice() { clearTimeout(timer); hideRelationshipNotice(notice); }
  function flush() {
    if (!canShow() || document.hidden || document.querySelector('dialog[open]')) return;
    const next = missions.entries().next().value;
    if (next) {
      const [id, mission] = next;
      selected = id;
      dialog.querySelector('h2').textContent = mission.title;
      dialog.querySelector('.bc-hsr-mission-objective').textContent = mission.objective;
      dialog.querySelector('.bc-hsr-mission-choices').innerHTML = mission.choices.map(option =>
        '<button type="button" data-action="choose" data-choice="' + esc(option.id) + '"><strong>' +
        esc(option.label) + '</strong>' + (option.effect ? '<small>' + esc(option.effect) + '</small>' : '') + '</button>').join('');
      dialog.showModal();
      return;
    }
    if (!relationships.size) return;
    notice.querySelector('.bc-hsr-relation-list').innerHTML = [...relationships.values()].map(change => {
      const details = ['Bond', 'Trust'].map((name, i) => {
        const delta = change.after[i] - change.before[i];
        return delta ? '<small class="' + (delta > 0 ? 'rise' : 'fall') + '">' + name + ' ' + change.before[i] +
          ' → ' + change.after[i] + ' (' + (delta > 0 ? '+' : '') + delta + ')</small>' : '';
      }).join('');
      return '<div class="bc-hsr-relation-item">' + portrait(change.name) + '<div><strong>' + esc(change.name) + '</strong>' +
        '<span>' + esc(change.from) + ' → ' + esc(change.to) + '</span>' + details + '</div></div>';
    }).join('');
    relationships.clear();
    showRelationshipNotice(notice);
    clearTimeout(timer);
    timer = setTimeout(hideNotice, 7200);
  }

  function dismiss() {
    missions.delete(selected);
    selected = undefined;
    dialog.close();
  }
  dialog.addEventListener('click', event => {
    const button = event.target.closest('[data-action]');
    if (!button || !selected) return;
    if (button.dataset.action === 'choose' && !choose(selected, button.dataset.choice)) return;
    if (['accept', 'decline'].includes(button.dataset.action) && !decide(selected, button.dataset.action)) return;
    if (button.dataset.action === 'track') track(selected);
    dismiss();
  });
  dialog.addEventListener('cancel', event => { event.preventDefault(); dismiss(); });
  notice.addEventListener('click', event => {
    const button = event.target.closest('[data-action]');
    if (!button) return;
    hideNotice();
    if (button.dataset.action === 'relationships') openRelationships();
  });
  notice.addEventListener('error', event => { if (event.target.matches?.('img')) event.target.remove(); }, true);
  document.addEventListener('visibilitychange', flush);
  document.addEventListener('close', flush, true);

  return {
    update(previous, current) {
      if (!previous || !current) {
        missions.clear();
        relationships.clear();
        selected = undefined;
        if (dialog.open) dialog.close();
        hideNotice();
        return;
      }
      for (const [id] of missions) {
        const next = current.journey.missions.get(id);
        if (next?.status === 'open' && !next.choice) missions.set(id, next);
        else {
          missions.delete(id);
          if (selected === id) dismiss();
        }
      }
      for (const [id, mission] of current.journey.missions) {
        const older = previous.journey.missions.get(id);
        if (mission.status === 'open' && !mission.choice && (!older || (!older.choices.length && mission.choices.length))) {
          missions.set(id, mission);
        }
      }
      for (const change of changesBetween(previous.state.rel || {}, current.state.rel || {})) {
        const key = contactKey(change.name);
        const earlier = relationships.get(key);
        if (earlier?.from.toLowerCase() === change.to.toLowerCase()) relationships.delete(key);
        else relationships.set(key, earlier ? { ...change, before: earlier.before, from: earlier.from } : change);
      }
      flush();
    },
    flush,
  };
}

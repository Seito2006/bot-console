import { esc } from './core.js';

const strokes = {
  kafkaMusic: 'M9 17V6l11-3v12m-11 1q-5-2-6 2t4 2q2-1 2-4Zm11-3q-5-2-6 2t4 2q2-1 2-4ZM9 9l11-3',
  mission: 'M5 20 9 4q5-3 10 1l-2 8q-4-4-9-1m1 4 5 1',
  journal: 'M4 19q1-8 4-11 4-5 13-5-2 8-9 12l-5 1m-4 5L16 8',
  skills: 'm3 21 5-7m-3-2 6 5m-3-5L19 3l-3 9-6 3',
  bag: 'M4 10h16l-2 10H6Zm4 0 2-5h5l2 5m-7 4 2 2 2-2',
  phone: 'M3 6h18v13H3Zm1 1 8 7 8-7m-15 9 4-4m10 4-4-4',
  social: 'M3 16q8-11 18 0M6 10q6-8 12 0m-7 4 1-2 1 2-1 7Z',
  rel: 'M12 20 4 12Q0 3 8 5l4 3 3-3q8-3 6 5l-9 10Zm0-12-3 4 5 1-2 7',
  settings: 'M3 6h8m4 0h6M3 12h2m4 0h12M3 18h12m4 0h2M11 3l3 3-3 3-3-3Zm-4 6 3 3-3 3-3-3Zm10 6 3 3-3 3-3-3Z',
  map: 'm3 7 6-3 6 3 6-3v13l-6 3-6-3-6 3Zm6-3v13m6-10v13',
  player: 'M12 3q7 2 2 9h-4Q5 5 12 3Zm-9 18q2-7 9-7t9 7Z',
  appt: 'M4 6h16v15H4Zm0 4h16M8 3v5m8-5v5m-7 7 2 2 4-4',
  ui: 'M2 12q10-14 20 0-10 14-20 0Zm10-4 3 4-3 4-3-4Z',
  shop: 'M3 10 6 4h12l3 6q-3 4-6 0-3 4-6 0-3 4-6 0Zm2 3v7h14v-7',
};

export function kafkaIcon(id) {
  return `<span class="kn-glyph" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.35" stroke-linecap="round" stroke-linejoin="round"><path d="${strokes[id]}"/></svg></span>`;
}

export function kafkaHome(apps) {
  const primary = ['mission', 'journal', 'skills', 'bag'];
  const dock = ['phone', 'social', 'rel', 'settings'];
  const groups = [
    ['การเดินทาง', ['map','mission','appt','journal']],
    ['ผู้เล่น', ['player','bag','skills','shop']],
    ['สังคม', ['phone','rel','social']],
    ['เครื่องมือ', ['settings','ui','kafkaMusic']],
  ];
  const tile = (id, badge = false) => {
    const label = id === 'kafkaMusic' ? 'เครื่องเล่นเพลง' : apps.find(a => a.id === id).label;
    return `<button class="kn-app" type="button" data-tab="${id}">${kafkaIcon(id)}<span>${esc(label)}</span>${badge && id === 'phone' ? '<b class="bc-badge" hidden></b>' : ''}</button>`;
  };
  return `<div class="kn-launcher"><div class="kn-pages"><section class="kn-home" aria-label="หน้าหลัก"><header><h2>Kafka</h2></header>
    <div class="kn-app-area"><button type="button" class="kn-ticket" data-tab="kafkaMusic"><i class="kn-seal" aria-hidden="true">♮</i><span><small>เครื่องเล่นเพลง</small><strong>Nocturne in D minor</strong></span><i aria-hidden="true">▷</i></button>
    <nav class="kn-grid" aria-label="แอปพลิเคชัน">${primary.map(id=>tile(id)).join('')}</nav>
    <nav class="kn-grid kn-dock" aria-label="แอปด่วน">${dock.map(id=>tile(id,true)).join('')}</nav></div></section>
    <section class="kn-library" aria-label="คลังแอป"><h2>คลังแอป</h2><label class="kn-search"><i class="fa-solid fa-magnifying-glass" aria-hidden="true"></i><input type="search" placeholder="ค้นหาแอป" aria-label="ค้นหาแอป"></label>
    <div class="kn-groups">${groups.map(([name,ids])=>`<section class="kn-folder"><h3>${name}</h3><div>${ids.map(id=>tile(id)).join('')}</div></section>`).join('')}</div><p class="kn-no-apps" role="status" hidden>ไม่พบแอปที่ค้นหา</p></section></div>
    <nav class="kn-pager" aria-label="เปลี่ยนหน้า"><button data-kn-page="0" aria-current="page">หน้าหลัก</button><button data-kn-page="1">คลังแอป</button></nav></div>`;
}

export function mountKafkaLibrary(panel) {
  panel.addEventListener('click', event => {
    const button = event.target.closest('[data-kn-page]');
    if (!button || button.closest('[inert]')) return;
    const pages = button.closest('.kn-launcher').querySelector('.kn-pages');
    pages.scrollTo({left: Number(button.dataset.knPage) * pages.clientWidth,
      behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth'});
  });
  panel.addEventListener('scroll', event => {
    const pages = event.target;
    if (!pages.matches?.('.kn-pages')) return;
    const page = pages.scrollLeft > pages.clientWidth / 2 ? '1' : '0';
    for (const button of pages.parentElement.querySelectorAll('[data-kn-page]')) {
      if (button.dataset.knPage === page) button.setAttribute('aria-current','page');
      else button.removeAttribute('aria-current');
    }
  }, true);
  panel.addEventListener('input', event => {
    if (!event.target.matches('.kn-search input')) return;
    const library = event.target.closest('.kn-library');
    const query = event.target.value.trim().toLowerCase();
    for (const group of library.querySelectorAll('.kn-folder')) {
      for (const app of group.querySelectorAll('.kn-app')) {
        app.hidden = !(app.textContent.toLowerCase().includes(query) || app.dataset.tab.toLowerCase().includes(query));
      }
      group.hidden = !group.querySelector('.kn-app:not([hidden])');
    }
    library.querySelector('.kn-no-apps').hidden = !!library.querySelector('.kn-folder:not([hidden])');
  });
}

export function kafkaMessage(message) {
  return `<button type="button" class="kn-ticket" data-story="message"><i class="kn-seal" aria-hidden="true">K</i><span><strong>${esc(message.title)}</strong><small>${esc(message.detail)}</small></span><i aria-hidden="true">›</i></button>`;
}

export function kafkaLock(message) {
  return `<section class="hsr-lock kn-lock"><div class="hsr-lock-date"></div><time></time><div class="kn-cover"><small>STELLARON HUNTERS</small><h2>Kafka</h2><div class="kn-message">${kafkaMessage(message)}</div><button class="rail-unlock" type="button" data-act="unlockPhone">เปิดหน้าหลัก</button></div></section>`;
}

export function kafkaPlayer() {
  const src = new URL('./themes/hsr/nocturne.wav', import.meta.url).href;
  return `<section class="kn-player"><div class="kn-record" aria-hidden="true"></div><small>Kafka</small><h2>Nocturne in D minor</h2><p>กล่องดนตรี</p><audio aria-label="Nocturne in D minor" controls preload="metadata" src="${esc(src)}"></audio></section>`;
}

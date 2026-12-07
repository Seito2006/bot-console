import { esc } from './core.js';
import { HIMEKO } from './hsr-skins.js';
import { HSR_TABS } from './hsr-ui.js';

// The same spend ID is merged across tabs/devices, just like the ownership record.
export function redeemHimeko(account) {
  if (account.owned.includes(HIMEKO.id) || account.points < HIMEKO.price) return false;
  account.spends[HIMEKO.id] = HIMEKO.price;
  account.owned.push(HIMEKO.id);
  return true;
}

const apps = [{id:'himekoAtlas',label:'โต๊ะนำทาง',icon:'fa-compass'}, ...HSR_TABS];
function appButton(app, badge = false) {
  return `<button type="button" class="hm-app" data-tab="${app.id}"><i aria-hidden="true" class="hm-glyph fa-solid ${app.icon}"></i><span>${esc(app.label)}</span>${badge ? '<b class="bc-badge" hidden></b>' : ''}</button>`;
}

export function himekoHome(journey, pinned) {
  const place = journey.locations.get(pinned);
  const shortcuts = ['mission','journal','phone','settings'].map(id => appButton(apps.find(app => app.id === id),id === 'phone'));
  return `<section class="hm-home"><h2>Himeko</h2><div class="hm-console">
    <button class="hm-slip" type="button" data-tab="himekoAtlas"><i class="hm-compass fa-regular fa-compass" aria-hidden="true"></i><span><small>${place ? 'จุดหมายที่ปักไว้' : 'โต๊ะนำทาง'}</small><b>${esc(place?.name || 'เลือกจุดหมายจากแผนที่ดาว')}</b></span><span aria-hidden="true">›</span></button>
    <nav class="hm-apps" aria-label="แอปด่วน">${shortcuts.join('')}</nav><button type="button" class="hm-library-link" data-tab="himekoLibrary">คลังแอป　›</button></div></section>`;
}

export function himekoLibrary() {
  return `<section class="hm-library"><input type="search" class="bc-input hm-search" placeholder="ค้นหาแอป" aria-label="ค้นหาแอป"><nav class="hm-apps" aria-label="คลังแอป">${apps.map(app => appButton(app)).join('')}</nav><p hidden role="status">ไม่พบแอปที่ค้นหา</p></section>`;
}

export function himekoMessage(message) {
  return `<button class="hm-pass" type="button" data-story="message"><i aria-hidden="true">H</i><span><small>${esc(message.title)}</small><b>${esc(message.detail)}</b></span>›</button>`;
}
export function himekoLock(message) {
  return `<section class="hsr-lock hm-lock"><div class="hm-line">ASTRAL EXPRESS</div><div class="hsr-lock-date"></div><time></time><div class="hm-message">${himekoMessage(message)}</div><button class="rail-unlock" type="button" data-act="unlockPhone">ปัดขึ้นเพื่อเปิดหน้าหลัก</button></section>`;
}

export function himekoAtlas(journey, selection, pinned) {
  const {locations,current} = journey;
  if (!locations.size) return '<p class="hsr-empty">โต๊ะนำทางจะแสดงดาวเมื่อพบสถานที่ในแชท</p>';
  const selected = [selection,pinned,current].find(id => locations.has(id)) ?? locations.keys().next().value;
  const stars = [...new Set([current,selected,...locations.keys()].filter(id => locations.has(id)))].slice(0,3);
  const options = [...locations].map(([id,place]) => `<option value="${esc(id)}"${id === selected ? ' selected' : ''}>${esc(place.name)}</option>`);
  return `<section class="hm-atlas"><div class="hm-chart" aria-label="แผนที่ดาว">${stars.map((id,i) => `<button type="button" class="hm-star" style="left:${[18,51,83][i]}%;top:${[72,53,30][i]}%" data-act="hsrAtlasSelect" data-id="${esc(id)}" aria-label="${esc(locations.get(id).name)}" aria-pressed="${selected === id}">✦</button>`).join('')}</div>
    <label>สถานที่ที่รู้จัก<select class="bc-input" data-act="atlasSelect">${options.join('')}</select></label>
    <article><small>${selected === current ? 'ตำแหน่งปัจจุบัน' : locations.get(selected).visited ? 'เคยเดินทางไปแล้ว' : 'จุดหมายในแผนที่'}</small><h2>${esc(locations.get(selected).name)}</h2></article>
    <button type="button" class="hm-pin" data-act="hsrAtlasPin" data-id="${esc(selected)}"${selected === pinned ? ' disabled' : ''}>${selected === pinned ? 'ปักเป็นจุดหมายอยู่' : 'ปักเป็นจุดหมายหน้าหลัก'}</button></section>`;
}

export function mountHimeko(panel, navigate) {
  panel.addEventListener('input',event => {
    if (!event.target.matches('.hm-search')) return;
    const library = event.target.closest('.hm-library');
    const query = event.target.value.trim().toLowerCase();
    for (const button of library.querySelectorAll('.hm-app')) button.hidden = !(button.textContent + button.dataset.tab).toLowerCase().includes(query);
    library.querySelector('[role="status"]').hidden = !!library.querySelector('.hm-app:not([hidden])');
  });
  let start;
  panel.addEventListener('touchstart',event => {
    const area = event.target.closest('.hm-home,.hm-library');
    start = area && !area.closest('[inert]') && !event.target.closest('input') ? {area,x:event.touches[0].clientX,y:event.touches[0].clientY} : null;
  },{passive:true});
  panel.addEventListener('touchcancel',()=>{start=null},{passive:true});
  panel.addEventListener('touchend',event => {
    const from = start;
    start = null;
    if (!from?.area.isConnected) return;
    const touch = event.changedTouches[0], dx = touch.clientX - from.x;
    if (Math.abs(dx)<60 || Math.abs(dx)<=Math.abs(touch.clientY-from.y)) return;
    if (dx<0 && from.area.matches('.hm-home')) navigate('himekoLibrary');
    if (dx>0 && from.area.matches('.hm-library')) navigate('home');
  },{passive:true});
}

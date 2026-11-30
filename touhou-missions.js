import { deepMerge, esc } from './core.js';

const text = (value, limit) => typeof value === 'string' ? value.trim().slice(0, limit) : '';
const entry = (value) => value && typeof value === 'object' && !Array.isArray(value);
const validOfferId = (id) => /^[a-z0-9][a-z0-9_-]{0,63}$/i.test(id) &&
  !/^u-/i.test(id) && !['constructor', 'prototype'].includes(id.toLowerCase());

function readOffer(mission) {
  const title = text(mission.title, 120);
  const objective = text(mission.objective, 600);
  if (!title || !objective) return null;
  const reward = typeof mission.reward === 'number' && Number.isSafeInteger(mission.reward) && mission.reward > 0
    ? mission.reward + ' Mon' : text(mission.reward, 120);
  const steps = Number(mission.steps);
  return {
    title, objective, reward, rank: text(mission.rank, 36),
    giver: text(mission.giver, 100), location: text(mission.location, 140),
    progress: Number.isSafeInteger(steps) && steps > 0 && steps <= 100 ? '0/' + steps : '',
  };
}

export function applyTouhouMissions(state, updates) {
  if (!entry(updates)) return;
  const missions = state.mission ||= {};
  const offers = state.touhouMissionOffers ||= {};
  for (const [id, patch] of Object.entries(updates)) {
    if (!entry(patch)) continue;
    if (patch.status === 'offered') {
      if (!validOfferId(id) || Object.hasOwn(missions, id) || Object.hasOwn(offers, id)) continue;
      const offer = readOffer(patch);
      if (offer) offers[id] = offer;
      continue;
    }
    // The player inserts an accepted mission into the replay at the turn they accepted.
    if (Object.hasOwn(offers, id) && !Object.hasOwn(missions, id)) continue;
    deepMerge(missions, { [id]: patch });
  }
}

export function touhouPendingMissions(state, decisions) {
  return Object.entries(state.touhouMissionOffers || {}).filter(([id]) =>
    !Object.hasOwn(state.mission || {}, id) && decisions?.[id] !== 'declined');
}

export function touhouMissionDetails(offer) {
  return `<p class="th-mission-objective">${esc(offer.objective)}</p>
    <dl class="th-mission-details">
      ${[['ผู้มอบหมาย', offer.giver], ['สถานที่', offer.location], ['ระดับ', offer.rank], ['จำนวนขั้น', offer.steps || offer.progress?.split('/')[1]], ['รางวัล', offer.reward]]
        .filter(([, value]) => value).map(([label, value]) => `<div><dt>${label}</dt><dd>${esc(value)}</dd></div>`).join('')}
    </dl>`;
}

const localBoardMissions = [
  { title: 'สำรวจเส้นทาง', rank: 'D', steps: 2, reward: 80, objective: 'ตรวจทางเข้าออกและจดจุดที่ผ่านได้อย่างปลอดภัย' },
  { title: 'เตรียมเสบียงภาคสนาม', rank: 'D', steps: 2, reward: 100, objective: 'เตรียมน้ำดื่มและเสบียงสำหรับการออกสำรวจครั้งถัดไป' },
  { title: 'บันทึกร่องรอยผิดปกติ', rank: 'C', steps: 3, reward: 170, objective: 'รวบรวมข้อสังเกตที่ตรวจสอบได้ แล้วเปรียบเทียบข้อมูลก่อนและหลังสำรวจ' },
  { title: 'ฝึกหลบแพตเทิร์น', rank: 'D', steps: 2, reward: 100, objective: 'หาพื้นที่เปิดปลอดภัยและซ้อมหลบกระสุนตามกติกา Danmaku' },
  { title: 'ตรวจจุดพักและทางกลับ', rank: 'C', steps: 3, reward: 150, objective: 'กำหนดจุดพักและเส้นทางสำรองสำหรับกลับจากการสำรวจ' },
  { title: 'รวบรวมคำบอกเล่า', rank: 'C', steps: 2, reward: 160, objective: 'สอบถามคนที่พบระหว่างทางและบันทึกเฉพาะข้อเท็จจริงที่ยืนยันได้' },
  { title: 'เฝ้าดูพื้นที่', rank: 'D', steps: 2, reward: 90, objective: 'สังเกตบริเวณรอบตัวจากจุดปลอดภัยและจดสิ่งที่เปลี่ยนไป' },
];

export function touhouLocalBoard(player, avoid) {
  const location = text(player?.location, 65);
  const existing = new Set(avoid);
  return localBoardMissions.map(mission => ({
    ...mission, location, title: location ? `${mission.title} · ${location}` : mission.title,
  })).filter(mission => !existing.has(mission.title)).slice(0, 3);
}

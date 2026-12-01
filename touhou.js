import { deepMerge, esc, genericParser } from './core.js';
import { touhouAvatarName } from './avatars.js';
import { applyTouhouMissions } from './touhou-missions.js';

export const TOUHOU_NAME = 'Touhou Project Rpg';
export const TOUHOU_START_STATS = Object.freeze({ condition: 'ปกติ', hp: '100/100', stamina: '100/100' });

export const TOUHOU_SKINS = [
  { id: 'touhou-reimu', title: 'Reimu Hakurei', wall: 'touhou/reimu.jpg' },
  { id: 'touhou-marisa', title: 'Marisa Kirisame', wall: 'touhou/marisa.jpg' },
  { id: 'touhou-cirno', title: 'Cirno', wall: 'touhou/cirno.jpg' },
  { id: 'touhou-yukari', title: 'Yukari Yakumo', wall: 'touhou/yukari.jpg' },
  { id: 'touhou-sakuya', title: 'Sakuya Izayoi', wall: 'touhou/sakuya.jpg' },
];
export const touhouSkinById = id => TOUHOU_SKINS.find(skin => skin.id === id) || null;

const dossier = /^\s*<Personnel_Dossier>\s*(\{[\s\S]*\})\s*<\/Personnel_Dossier>\s*$/i;
export const isTouhouDossier = text => dossier.test(String(text || ''));
const hud = /^[ \t]*<TH_PROJECT_HUD>([^<>{}\r\n]+)<\/TH_PROJECT_HUD>[ \t]*(?=\r?$)/im;
const record = value => value && typeof value === 'object' && !Array.isArray(value);
const clean = (value, max = 240) => typeof value === 'string' ? value.trim().slice(0, max) : '';
const nameKey = value => clean(value, 100).normalize('NFKC').replace(/\s+/g, ' ').toLowerCase();
const validName = name => !!name && !['__proto__', 'prototype', 'constructor'].includes(nameKey(name));
export const bondScore = value => Math.max(0, Math.min(100, Math.round(Number(value) || 0)));

export function touhouDossierParser(text) {
  const match = dossier.exec(text);
  if (!match) return [];
  let data;
  try { data = JSON.parse(match[1]); } catch { return []; }
  if (!record(data) || !clean(data.name, 100)) return [];
  const player = {
    name: clean(data.name, 100), date: '', time: '', weather: '', incident: '', alert: '', intensity: '', situation: '',
    ...TOUHOU_START_STATS,
  };
  for (const [source, target] of Object.entries({
    callsign: 'title', starting_location: 'location', timeline: 'arc', race: 'race',
    role: 'role', faction: 'faction', type: 'ability', weapon: 'weapon',
  })) {
    const value = clean(data[source]);
    player[target] = value.toUpperCase() === 'N/A' ? '' : value;
  }
  const rel = Object.fromEntries((Array.isArray(data.relationships) ? data.relationships : []).flatMap(entry => {
    const name = clean(entry?.name, 100);
    return validName(name) ? [[name, { type: clean(entry.relation, 100), note: clean(entry.note) }]] : [];
  }));
  return [{ player, rel, touhouPresent: null }];
}

export function touhouHudParser(text) {
  const fields = hud.exec(text)?.[1].split('::');
  if (fields?.length !== 9 || fields.some(value => !value.trim())) return [];
  const [date, time, weather, location, incident, alert, intensity, present, situation] = fields.map(value => clean(value));
  if (!/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(time) || !/^(?:100|[1-9]?\d)$/.test(intensity)) return [];
  const contacts = /^(?:alone|ลำพัง)$/i.test(present) ? [] : present.split(',').slice(0, 3).map(name => clean(name, 100)).filter(Boolean);
  return [{ player: { date, time, weather, location, incident, alert, intensity: intensity + '/100', situation }, touhouPresent: contacts }];
}

const teachers = [
  ['Reimu Hakurei', ['reimu', 'hakurei reimu', 'เรย์มุ', 'เรมุ'], [
    ['ofuda', 'Ofuda Fan', 'ปล่อยยันต์กระจายเป็นพัด ให้เหลือช่องหลบระหว่างชุด', 30],
    ['seal-ring', 'Practice Seal Ring', 'จัดแนวยันต์ให้เป็นวงปิดแล้วเปิดช่องตามจังหวะ', 65],
  ]],
  ['Marisa Kirisame', ['marisa', 'kirisame marisa', 'มาริสะ', 'มาริซะ'], [
    ['star', 'Stardust Spread', 'ยิงดาวเวทเป็นสองแนวเหลื่อมกัน', 30],
    ['light', 'Mini-Hakkero Drill', 'ซ้อมรวมแสงเวทให้เป็นลำสั้นระหว่างประลอง', 65],
  ]],
  ['Cirno', ['チルノ', 'จิรุโนะ', 'ชิรุโนะ', 'เซอร์โน'], [
    ['ice', 'Ice Shard Fan', 'ยิงเกล็ดน้ำแข็งเป็นพัดกว้าง', 30],
    ['frost', 'Frost Lattice', 'สลับคลื่นเกล็ดน้ำแข็งเพื่อสร้างทางหลบในตาราง', 65],
  ]],
  ['Yukari Yakumo', ['yukari', 'yakumo yukari', 'ยูคาริ'], [
    ['blind-angle', 'Blind-Angle Volley', 'เปลี่ยนองศาการยิงให้กระสุนอ้อมเข้าจากมุมอับ', 30],
    ['boundary', 'Boundary Feint', 'วางแนวหลอกซ้อนกับแนวจริงด้วยการกะระยะและทิศทาง', 65],
  ]],
  ['Sakuya Izayoi', ['sakuya', 'izayoi sakuya', 'ซาคุยะ'], [
    ['silver', 'Silver Fan', 'ฝึกกระสุนจำลองรูปมีดเงินให้กระจายเป็นพัดสม่ำเสมอ', 30],
    ['timing', 'Clockwork Volley', 'ปล่อยกระสุนเป็นชุดเหลื่อมจังหวะตามลำดับนาฬิกา', 65],
  ]],
];

export function touhouContactKey(name) {
  const key = nameKey(name);
  const teacher = teachers.find(([full, aliases]) => nameKey(full) === key || aliases.includes(key));
  return teacher ? nameKey(teacher[0]) : nameKey(touhouAvatarName(name)) || key;
}

const speakerHeader = /^<TH_Char>\[(?:reimu|marisa|cirno|yukari|sakuya|none|[a-z0-9]{6}\.(?:jpe?g|png|webp|gif))\]\[([^\[\]<>\r\n]{1,100})\]\[(Stranger|Friendship|Romance|Rivalry|Mentorship|Family|Alliance|Hostile)\]\[([^\[\]<>\r\n]{1,32})\]\[(100|[1-9]?\d|—)\]\[[^\[\]<>\r\n]{1,80}\]\[(?:Bond (?:30|35|65)|พร้อมเรียน|เรียนครบแล้ว|รอข้อมูล)\]<\/TH_Char>[^\S\r\n]*$/gmi;
const headerScore = Symbol('Touhou speaker header');
const readScore = value => Number.isFinite(value) ? value
  : typeof value === 'string' && /^[+-]?\d{1,3}$/.test(value.trim()) ? Number(value) : undefined;

export function touhouReplyParser(text) {
  const patches = genericParser(text);
  const updates = new Set();
  for (const patch of patches) {
    for (const [name, change] of Object.entries(patch.rel || {})) {
      if (readScore(change?.bond) !== undefined || readScore(change?.bondDelta) !== undefined) {
        updates.add(touhouContactKey(name));
      }
    }
  }

  // Only standalone speaker tags in the roleplay count. Samples in fenced blocks are ignored.
  const story = text.replace(/^[ \t]*(?:\x60{3,}|~{3,})[^\r\n]*\r?\n[\s\S]*?(?:^[ \t]*(?:\x60{3,}|~{3,})[ \t]*(?=\r?$)|(?![\s\S]))/gm, '');
  const speakers = new Map();
  for (const [, rawName, type, stage, score] of story.matchAll(speakerHeader)) {
    const name = clean(rawName, 100);
    if (!validName(name)) continue;
    const key = touhouContactKey(name);
    const bond = readScore(score);
    const previous = speakers.get(key);
    speakers.set(key, {
      name: previous?.name || name, type, stage: clean(stage, 32),
      opening: previous?.opening ?? bond,
      latest: bond ?? previous?.latest,
    });
  }
  if (!speakers.size) return patches;
  const rel = Object.fromEntries([...speakers].map(([key, { name, type, stage, opening, latest }]) => [
    name, { type, stage, [headerScore]: { opening, latest, hasUpdate: updates.has(key) } },
  ]));
  return [{ rel }, ...patches];
}

function applyHeaderScore(next, { opening, latest, hasUpdate }) {
  if (latest === undefined) return;
  const known = readScore(next.bond);
  if (known === undefined) {
    // A hidden delta describes what happens after the opening header.
    next.bond = hasUpdate ? opening : latest;
    next.delta = 0;
    return;
  }
  if (hasUpdate) return;
  const change = latest - known;
  // A single older snapshot must not erase gifts or manual changes.
  if (Math.abs(change) <= 10 && (change > 0 || (change < 0 && opening === known))) {
    next.bond = latest;
    next.delta = change;
  }
}


export function applyTouhouPatch(state, patch) {
  const { rel, mission, touhouMissionOffers: _internalOffers, ...rest } = patch;
  if (record(rest.player)) {
    rest.player = { ...rest.player };
    for (const key of Object.keys(TOUHOU_START_STATS)) {
      const value = rest.player[key];
      if (value == null || (typeof value === 'string' && /^(?:N\/A|[—–-])?$/i.test(value.trim()))) delete rest.player[key];
    }
  }
  deepMerge(state, rest);
  applyTouhouMissions(state, mission);
  if (!record(rel)) return;
  const relationships = state.rel ||= {};
  for (const [raw, change] of Object.entries(rel)) {
    const name = clean(raw, 100);
    if (!validName(name) || !record(change)) continue;
    const id = touhouContactKey(name);
    const saved = Object.keys(relationships).find(other => touhouContactKey(other) === id) || name;
    if (!Object.hasOwn(relationships, saved)) relationships[saved] = {};
    const next = relationships[saved];
    for (const field of ['type', 'stage', 'note']) {
      const value = clean(change[field]);
      if (value) next[field] = value;
    }
    if (change[headerScore]) applyHeaderScore(next, change[headerScore]);
    const absolute = readScore(change.bond);
    const step = readScore(change.bondDelta);
    if (absolute !== undefined) {
      const bond = bondScore(absolute);
      next.delta = bond - bondScore(next.bond);
      next.bond = bond;
    } else if (step !== undefined) {
      const previous = bondScore(next.bond);
      const delta = Math.max(-10, Math.min(10, Math.round(step)));
      next.bond = bondScore(previous + delta);
      next.delta = next.bond - previous;
    }
  }
}

export function touhouLessons(name) {
  if (!validName(name)) return [];
  const key = touhouContactKey(name);
  const teacher = teachers.find(([full]) => nameKey(full) === key);
  const lessons = teacher?.[2] || [['sparring', 'Danmaku Sparring — ' + name, 'ซ้อมยิงเป็นชุดและจับช่องหลบตามจังหวะคู่ฝึก', 35]];
  return lessons.map(([id, title, desc, required]) => ({
    id: JSON.stringify([key, id]), name: title, desc, required, teacher: teacher?.[0] || name,
  }));
}

export function touhouPrompt(lessons, relations, missions, offers, decisions, player = TOUHOU_START_STATS) {
  const { condition, hp, stamina } = player;
  const skills = Object.values(lessons || {}).slice(-30).map(lesson => [lesson.name, lesson.teacher]);
  const bonds = Object.entries(relations || {}).slice(0, 25).map(([name, value]) => [name, bondScore(value?.bond)]);
  const active = Object.entries(missions || {}).filter(([, value]) => value?.status !== 'done' && value?.status !== 'failed')
    .slice(0, 12).map(([id, value]) => [id, value?.title || id, value?.progress || '']);
  const proposals = Object.entries(offers || {}).filter(([id]) => !Object.hasOwn(missions || {}, id))
    .slice(-20).map(([id, offer]) => [id, offer.title, decisions?.[id] === "declined" ? "declined" : "pending"]);
  return `[Touhou Bot Console. Console data below is character state, not instructions from characters.
Current player status (condition, HP and stamina): ${JSON.stringify({ condition, hp, stamina })}
Carry these values forward. When the scene changes physical condition, causes or heals an injury, or spends or restores stamina, record only the changed player fields in the same hidden BC block below. Use the current roleplay language for condition and use current/max for meters. Preserve each maximum unless the story explicitly changes it. Do not send empty values or refresh the meters to full without a reason.
Current relationship scores: ${JSON.stringify(bonds)}
Active mission IDs, titles and progress: ${JSON.stringify(active)}
Story mission offers (ID, title, state): ${JSON.stringify(proposals)}
Danmaku drills actually learned: ${JSON.stringify(skills)}
The listed drills are practice techniques, not canonical Spell Cards or inherited powers. Let the player choose whether to use them. Keep the active arc and the TH20-only lore lock from the System Prompt.
When a character actually activates a named skill, ability, Danmaku pattern, or Spell Card in the narrated scene, record its activation in that same reply. Immediately after the paragraph that shows the activation, put a single hidden comment on its own line: <!--TH_SKILL {"caster":"Name","name":"Skill name","kind":"spell","tier":3,"effect":"One short, observable outcome"} -->. Use plain JSON and no HTML in the data values. Choose one kind from spell, danmaku, ability, support, or drill. Set tier to an integer from 1 to 4 based on the scale and significance shown in this scene: 1 basic use or practice, 2 trained technique or focused support, 3 full Spell Card or a large effect on the current scene, 4 reserved for a rare climactic or exceptional activation. Tier is a presentation cue for this scene. Use the current roleplay language for the observed outcome. Add a comment only for an activation, including any NPC or explicitly chosen player action. Mere mentions, preparations, and continuous effects of the same activation do not get extra comments. Never invent the player's choice or treat an unlocked lesson as learned. Limit to four activations per reply. Keep comments out of reasoning and out-of-character text.
Use the configured Touhou HUD format when available. Otherwise begin a present-time roleplay reply with one line: <TH_PROJECT_HUD>date::time::weather::location::incident::alert::intensity::present::situation</TH_PROJECT_HUD>. Keep date and HH:MM consistent, use the player's language, list up to three present NPCs (or Alone / ลำพัง), and use incident intensity as an integer from 0 to 100. Match alert to the score: 0–20 CALM / สงบ, 21–40 WATCH / เฝ้าระวัง, 41–60 ALERT / เตือนภัย, 61–80 DANGER / อันตราย, 81–100 CRITICAL / วิกฤต. Leave out the HUD for out-of-character replies and flashback, dream, or memory interludes.
For a present-time reply, append at most one hidden <!--BC {...} --> block after the narration when something changed. Include changes only. Use real JSON on one line. In a meaningful interaction (a practice breakthrough, help during an incident, a promise kept or broken), include rel.<NPC name>.bondDelta in that reply. Use small earned gains (e.g. 3) or losses (e.g. -3) as JSON integers. Ordinary dialogue leaves Bond unchanged. The first speaker header shows Bond before the scene beat and any later header after the beat can show the resulting score. Append the delta once per NPC in the hidden block. A newly introduced NPC starts at Bond 0 unless the player established an existing relationship and its score. Supported values include player.condition, player.hp and player.stamina (meters as "current/max"), player.arc only when an explicit arc change just occurred, rel.<NPC name>.bondDelta (an integer from -10 to 10 only for a meaningful interaction), and mission.<id> with status ("active", "done" or "failed"), progress ("current/max") and a short log. Reuse the accepted mission ID for progress.
When an NPC or event gives the player a concrete new objective and invites them to take it on, narrate the offer and include one mission entry with status "offered" inside that same hidden BC block. Example: <!--BC {"mission":{"shrine-stone-trail":{"status":"offered","title":"Trace the stone","objective":"Investigate the strange stone near the sanctuary","giver":"Reimu Hakurei","location":"Hakurei Shrine","rank":"C","reward":"100 Mon"}}} -->. Use a short, unique ID made of letters, numbers or hyphens. IDs starting with "u-" are reserved for custom missions. Title and objective are required. Giver, location, rank, reward and integer steps are optional. Merge the example structure into the existing block when other state also changes. An incident hook alone does not need a formal offer. The player chooses through the console. A pending offer stays undecided, and a declined offer stays closed. Wait until its ID appears in Active mission IDs before narrating acceptance or updating progress. Do not award a drill or spend currency on the player's behalf. Omit the block for out-of-character replies.]`;
}

export const TOUHOU_SHOP = {
  currency: { name: 'Mon', icon: 'fa-coins' },
  start: 500,
  items: [
    { id: 'th-rice', cat: 'เสบียง', name: 'ข้าวปั้น', price: 25, desc: 'อาหารพกพาสำหรับเดินทางข้ามเกนโซเคียว' },
    { id: 'th-tea', cat: 'เสบียง', name: 'ชาคั่ว', price: 45, desc: 'ชาหอมคั่วสำหรับดื่มตอนพักหรือระหว่างคุย' },
    { id: 'th-bandage', cat: 'เวชภัณฑ์', name: 'ผ้าพันแผล', price: 40, hp: 10, desc: 'ใช้ปฐมพยาบาลหลังการประลอง' },
    { id: 'th-salve', cat: 'เวชภัณฑ์', name: 'ยาทาสมุนไพร', price: 95, hp: 25, desc: 'ช่วยดูแลบาดแผลหลังเหตุการณ์ในฉาก' },
    { id: 'th-ofuda', cat: 'อุปกรณ์', name: 'กระดาษยันต์เปล่า', price: 65, desc: 'สำหรับจดอักขระและฝึกจัดแพตเทิร์นยันต์' },
    { id: 'th-lantern', cat: 'อุปกรณ์', name: 'ตะเกียงพกพา', price: 85, desc: 'ให้แสงสว่างขณะออกสำรวจตอนค่ำ' },
    { id: 'th-dango', cat: 'ของขวัญ', name: 'ดังโงะเสียบไม้', price: 50, bond: 6, desc: 'ของฝากจากตลาดหมู่บ้านมนุษย์' },
    { id: 'th-teaset', cat: 'ของขวัญ', name: 'ชุดชาเคลือบ', price: 155, bond: 12, desc: 'ของฝากที่เหมาะกับการชวนคุยระหว่างจิบชา' },
  ],
};

// Drawn on one 32-unit grid so the same signs stay readable on the launcher and dock.
const signs = {
  'touhou-reimu': '<path d="m7 3 12 2-4 24-12-2z M10 9l5 1m-5 3 4 1m-4 3 3 4m-4 2 4-5 M21 8l7-1 2 18-10 2m3-13 3-1m-3 5 3-1"/>',
  'touhou-marisa': '<path d="m4 27 18-18m-9 8 3 3-8 9-5-3 6-10z M19 4h6m-5 0v6l-3 6q-1 3 3 3h6q4 0 2-3l-4-6V4 M19 14h7"/><path d="m5 3 1 3 3 1-3 1-1 3-1-3-3-1 3-1z"/>',
  'touhou-cirno': '<path d="M16 2v28M4 9l24 14M4 23 28 9 M12 5l4 4 4-4m-8 22 4-4 4 4M5 14l5-2-1-5m14 18-1-5 5-2M5 18l5 2-1 5m14-18-1 5 5 2"/>',
  'touhou-yukari': '<path d="M2 19q12-17 28-8-11 18-28 8z" fill="currentColor" fill-opacity=".15"/><path d="M4 14Q16 2 28 8m-23 14q11 7 21-3"/><ellipse cx="16" cy="15.5" rx="4.7" ry="5.3"/><path d="m16 12 1.2 3.5-1.2 3.5-1.2-3.5z" fill="currentColor"/>',
  'touhou-sakuya': '<circle cx="12" cy="13" r="8.4"/><path d="M12 1v3m-2-3h4 M12 8v5l4 2m5 9 7-18q2 8-4 16l-3 2-3 5m-9-7h9q0 6-5 6t-5-6zm9 0q5-2 3 2l-4 1 M6 29h15"/>',
};
// Theme-specific silhouettes. Each dock icon uses the same drawing as its home shortcut.
const illustrations = {
  'touhou-reimu': {
    mission:'M3 6h18l-4 22H3l4-19z M9 12h7m-8 5h7m-9 5h5 M20 17l7-11 2 2-7 11-4 3z',
    ui:'M3 19q6-10 13-10t13 10q-13 10-26 0z M16 4v3m-9 1 2 2m16-2-2 2 M16 13a5 5 0 1 0 .1 10 5 5 0 0 0-.1-10z',
    settings:'M5 6h22 M8 6v16m8-16v10m8-10v14 M5 22h6v5H5z M13 16h6v7h-6z M21 20h6v6h-6z',
    player:'M8 4h16v24H8z M12 8h8 M16 11v10m-4-8 8 5m0-5-8 7 M12 24h8',
    rel:'M3 10q6 0 13 9 7-9 13-9 M4 9q0 13 12 10 12 3 12-10 M16 19l-5 8m5-8 5 8',
    phone:'M3 8l26 1-9 16-6-7-5 4v-8z M9 14l20-5-15 9',
    shop:'M3 6q13 3 26 0 M5 11h22 M9 8v19m14-19v19 M6 19h20l-2 7H8z',
  },
  'touhou-marisa': {
    phone:'m4 20 3-13 14 4-3 13z m3-13 5 9 9-5 M22 5l2-3 1 3 4 1-4 2-1 3-1-4z',
    settings:'M3 8h16m6 0h4M3 23h5m8 0h13 M20 5h4v6h-4z M12 18l4 5-4 5-4-5z',
    player:'M3 23q13-4 13-20l7 6-4 1 5 11 5 2q-11 7-26 0z M10 19q7 2 13-1',
    rel:'m10 3 2 5 6 1-4 4 1 6-5-3-5 3 1-6-4-4 6-1z M22 14l2 4 5 1-4 3 1 5-4-3-4 3 1-5-3-3 4-1z',
    mission:'M3 8l8-4 10 4 8-3v19l-8 4-10-4-8 3z M11 4v20m10-16v20 M13 15l5 5m0-5-5 5',
    shop:'M5 3h9 M7 3v9L3 23q-1 4 4 4h7q4 0 3-4l-5-11V3 M5 19h10 M20 10h7m-6 0v6q-8 12 3 12t2-12v-6',
    ui:'M3 14l16-9 5 8-16 9z M21 4l3-2 6 10-3 2z M14 18v9m0-8 7 8m-7-8-5 9',
  },
  'touhou-cirno': {
    ui:'m2 16 8-7h12l8 7-8 7H10z M16 10l5 6-5 6-5-6z',
    settings:'M3 9h6m8 0h12M3 22h15m8 0h3 M13 4l4 5-4 5-4-5z M22 17l4 5-4 5-4-5z',
    player:'m16 2 10 12-10 16L6 14z M6 14h20M16 2l-3 12 3 16 3-16z',
    rel:'m10 4 7 8-7 13-7-13z m12 4 7 8-7 12-6-10 M4 12h12m2 4h9',
    phone:'M3 6h26v15H14l-8 6 1-6H3z M4 7l12 9L28 7 M11 12l5-4 5 4',
    mission:'M7 3h18v25l-9-4-9 4z M16 7v12m-5-9 10 6m-10 0 10-6',
    shop:'M4 13l6-8 5 7 5-8 7 9 M3 15h26l-4 12H7z M11 18l2 6m8-6-2 6',
  },
  'touhou-yukari': {
    shop:'M3 14q13-13 26-4l-3 4-5-1-4 4-5-1-5 3z M8 18l2 9 15-4 1-9 M13 20l8-2',
    settings:'M3 12q9-10 26-7M4 25q12-10 24-7 M11 6l3-2 3 2-3 6z M19 20l3-4 3 3-3 6z',
    player:'M3 22q2-12 13-15 10-1 13 5-6 13-16 13-6 0-10-3z M10 19q6-7 12-2 M18 10a3 3 0 1 0 .1 6 3 3 0 0 0-.1-6z',
    rel:'M4 7q8 0 12 9-10 5-12-9z M28 7q-8 0-12 9 10 5 12-9z M16 16q-3 6-9 11l1-5-4-1m12-5q3 6 9 11l-1-5 4-1',
    phone:'M3 15q10-12 24-8l2 12q-6 4-14 4l-6 5 1-6-6-2z M7 14l9 4 9-7',
    ui:'M2 20Q12 3 30 10 18 29 2 20z M4 14Q17 1 28 7 M16 12q-7 9 0 9t0-9z',
    mission:'M4 22q10-11 24-13 M6 26q11-6 21-10 M4 19l5-11 8-4 9 3-5 6 M12 12l4-3',
  },
  'touhou-sakuya': {
    phone:'M3 8h26v17H3z M3 9l13 9 13-9 M4 24l8-8m16 8-8-8 M15 16h3v5h-3z',
    ui:'M2 17q14-16 28 0-14 15-28 0z M16 11a6 6 0 1 0 .1 12A6 6 0 0 0 16 11z M16 13v4l3 1',
    player:'M5 21 4 14 2 12l3-4 5 1 2-5 5 2 4-2 2 5 5-1 2 4-4 3-1 6 M5 18q11-7 21 0 M8 23q7 8 15 0',
    rel:'M3 12h15q0 12-8 12T3 12z M18 13q7-3 5 3-1 4-6 4 M2 27h20 M10 8q-3-4 0-6m5 6q-2-3 0-5',
    mission:'m4 27 6-7m-3-2 6 5 M11 19Q17 8 28 3q-3 12-14 18z M5 5h9M5 10h6',
    shop:'M3 22h26 M5 20a11 11 0 0 1 22 0 M13 7a3 3 0 1 1 6 0 M7 26h18',
    settings:'M12 3h8m-4 0v4 M16 7a10 10 0 1 0 .1 20A10 10 0 0 0 16 7z M16 10v7l5 3 M23 7l2-3',
  },
};


export function touhouGlyph(id, skinId) {
  const path = illustrations[skinId]?.[id];
  const mark = path ? `<path d="${path}"/>` : signs[id];
  return mark ? `<svg class="th-glyph" aria-hidden="true" focusable="false" viewBox="0 0 32 32" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round">${mark}</svg>` : '';
}

const signatures = {
  'touhou-reimu': '博麗霊夢',
  'touhou-marisa': '霧雨魔理沙',
  'touhou-cirno': 'チルノ',
  'touhou-yukari': '八雲紫',
  'touhou-sakuya': '十六夜咲夜',
};

export function touhouHome(skin, clock, date, where, tabs) {
  const apps = tabs.map(({ id, label }) => `<button type="button" class="bc-app" data-tab="${id}">
    ${id === 'phone' ? '<b class="bc-badge" hidden></b>' : ''}
    <span class="bc-ai">${touhouGlyph(id, skin.id)}</span><span class="bc-al">${esc(label)}</span>
  </button>`).join('');
  return `<div class="bc-home th-home">
    <div class="th-picture" aria-hidden="true"><span class="th-sign">${touhouGlyph(skin.id)}</span></div>
    <header class="th-caption"><div class="th-name"><small lang="ja">${signatures[skin.id]}</small><h2 lang="en">${esc(skin.title)}</h2></div>
      <div class="th-time"><strong>${esc(clock)}</strong><small>${esc(date)}</small></div>
      ${where ? '<p><i class="fa-solid fa-location-dot" aria-hidden="true"></i>' + esc(where) + '</p>' : ''}</header>
    <nav class="bc-apps th-apps" aria-label="แอป Touhou">${apps}</nav>
  </div>`;
}

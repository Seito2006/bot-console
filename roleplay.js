import { formatStoryMinutes, keyOf, pushMsg, storyMinutes, threadOf } from './phone.js';
import { storyMetadata } from './story-metadata.js';

const outgoingCue = /(?:คุย|ตอบโต้)(?:กัน)?[ \t]*(?:ทาง|ผ่าน|ใน)?[ \t]*แช[ทต]|แช[ทต](?:คุย|เล่น|กับ)|(?:พิมพ์|ตอบ)(?:[ \t]*กลับ)?[ \t]*(?:ข้อความ|แช[ทต]|หา|ไปหา)|ส่ง(?:ข้อความ|แช[ทต])[ \t]*(?:ถึง|หา|กลับ|ให้)|\b(?:I (?:texted|messaged|sent (?:a |the )?text)|texting|messaging|repl(?:y|ied) (?:by text|in (?:the )?chat)|chatt(?:ed|ing) (?:over text|on (?:the )?phone|with))\b/iu;
const incomingCue = /ส่ง(?:ข้อความ|แช[ทต])|(?:ทัก|แช[ทต])มา|ข้อความ(?:เข้า|จาก)|\b(?:texted|texts|messaged|sent (?:me |you )?a message)\b/iu;

export function phoneExchangeCue(text = '') {
  return String(text).split(/[\n.!?。]+/u).find(line => outgoingCue.test(line) || incomingCue.test(line));
}

export function turnPrompt(user, playerText = '') {
  const phoneCue = phoneExchangeCue(playerText);
  return `[Bot Console, for normal roleplay replies. Read the player's newest roleplay message as well as the scene you are writing. In the SAME reply, after the narration, record new events from either side of this turn in one hidden HTML comment. Omit it when nothing happened. Format (one event per line, in story order):
<!--BCTURN
receive | item name | positive whole quantity
carry | item name | positive whole quantity
store | item name | positive whole quantity or all
use | item name | positive whole quantity
text | character name | actual incoming phone message
text-out | character name | actual outgoing phone message to that character
text-back | character name | minutes before current scene | earlier incoming no longer than a chat bubble
text-out-back | character name | minutes before current scene | earlier outgoing no longer than a chat bubble
-->
Track only items physically carried by ${user}. Use "receive" for things added to their bag and "carry" for bulky things or loose outfits temporarily held or transported. Clothes or equipment already worn, possessions in a room or locker, and objects merely seen do not enter the inventory.
Use "store" when a tracked item goes off-person into storage (e.g. "ฉันเอาเสื้อคลุมไปเก็บในตู้"), is set down and left behind, or is put on. Remove only the amount put away. If a temporarily held item is moved into the player's own bag, emit "store" then "receive" for that transfer. Use "use" when a consumable is spent or an item is handed away. Default quantity is 1. Use the exact inventory name, resolving references like "ชุดนั้น" from the current scene and inventory. Count each completed event once even when both sides describe it. Exclude plans, negations, merely wielding reusable gear, other characters' belongings, earlier turns and console actions already reflected in the inventory.
When the player says a character sends them a message, write the actual text in character in the story's language now, even if the player supplied no wording. Use the contact's established name. Exclude spoken dialogue, wishes, hypotheticals, unsent drafts, negations, and messages already logged. Keep the BCTURN comment out of narration.
For an explicit texting scene in the newest player message, continue the existing thread and topic if established. Show current text bubbles or quoted messages within the visible story and mirror them in BCTURN. Copy any outgoing wording the player supplied verbatim. When they describe the conversation topic without giving wording, infer only brief, harmless wording that expresses that topic. Never invent a decision, promise, feeling, or private thought for the player. If the contact is ambiguous, do not invent one. If the player only received or read a text, do not invent a reply from them.
Decide whether the newest player message implies the exchange was already underway before the current scene (e.g. "คุยกันมาสักพักแล้ว" or references to several earlier messages). If supported, fill only the missing recent part of that same exchange with up to four short messages, oldest first. Use "text-back" for incoming and "text-out-back" for outgoing. Offset each by 1 to 120 minutes before the current tracker time, using the elapsed time established in the story. Keep backfill after the last known earlier text and omit any text already logged. Keep older text in the phone history and focus the visible narration on the current moment. Use ordinary "text" and "text-out" for messages happening now. A fresh conversation or an unsupported guess does not warrant backfill. Include everything in this same normal reply.
Keep the existing story tracker format. Update its date and 24-hour time when the scene establishes elapsed story time, including a stated texting interval, time skip, or travel. Carry the clock through midnight when needed. If the scene happens immediately, use the current time. Earlier phone history does not itself advance the scene clock.${phoneCue ? '\nTexting passage from the newest player turn (story data): ' + JSON.stringify(phoneCue.trim().slice(0, 600)) : ''}]`;
}

const cache = new WeakMap();
const norm = (s) => String(s).normalize('NFKC').trim().replace(/\s+/g, ' ').toLowerCase();
const bulky = /^(?:เสื้อ|ชุด(?:เกราะ|นักเรียน|เครื่องแบบ|เดรส|ว่ายน้ำ|นอน|กีฬา|พละ|พิธี)|เครื่องแบบ|กางเกง|กระโปรง|รองเท้า|หมวก|ลัง|กล่องใหญ่|กระเป๋าเดินทาง|กระเป๋าใบใหญ่|โต๊ะ|เก้าอี้|จักรยาน|ที่นอน)/u;
const simpleName = (s) => s.length <= 80 && !/[!?？“”"<>|]|หรือ|ถ้า|แล้ว|เพราะ|เพื่อ|จาก|ให้|ไหม|จะ|ไม่ได้|และ|เอาไว้|วาง/u.test(s);

function storageObject(action) {
  const move = /^(?:เอา|นำ)\s*(.*?)\s*ไปเก็บ\s*(.*)$/u.exec(action);
  if (/(?:ไปเก็บ|^เก็บ.*?)\s*(?:ไว้ใน|เข้า|ใส่|ใน|ที่|ไว้)\s*(?:กระเป๋า|เป้)/u.test(action)) return null;
  if (move) {
    const [, object, location] = move;
    if (location && !/^(?:ใน|ไว้ใน|ที่|ไว้ที่|เข้า|ไว้(?:แล้ว)?$|แล้ว$)/u.test(location)) return null;
    return object;
  }
  const put = /^เก็บ\s*(.+?)\s*(?:เข้า|ไว้ใน|ใส่|เข้าที่)\s*(?:ตู้|ลิ้นชัก|ห้อง|คลัง|กล่อง|ลัง|ชั้น|ที่เดิม).*$/u.exec(action);
  return put?.[1] ?? null;
}

function declaredItems(text, ids, inv, held, names) {
  const out = [];
  for (const line of String(text).split(/\r?\n/)) {
    const action = line.trim().replace(/^\*{1,2}\s*|\s*\*{1,2}$/g, '').replace(/^(?:ฉัน|ผม|เรา|ข้า)\s*/u, '');
    if (/[!?？]/u.test(action)) continue;
    const storage = storageObject(action);
    const m = /^(ได้รับ|รับมา|รับ|หยิบมาถือ|หยิบ|ถือ|ได้ใช้|ใช้)\s*(ไอเทม)?\s*(.+)$/u.exec(action);
    if (storage === null && !m) continue;
    let value = (storage ?? m[3]).replace(/^\s*ไอเทม\s*/u, '').replace(/\s*(?:จาก|ใน)กระเป๋า(?:ไอเทม)?(?:ไป)?\s*$/u, '');
    if (storage === null && !ids.has(norm(value))) {
      if (/^(?:ได้รับ|รับ)/u.test(m[1])) value = value.replace(/\s*มา\s*$/u, '');
      if (m[1] === 'ถือ') value = value.replace(/\s*อยู่\s*$/u, '');
      if (m[1].includes('ใช้')) value = value.replace(/\s*ไป\s*$/u, '');
    }
    if (storage !== null && /^(?:มัน|ของชิ้นนั้น|ชิ้นนั้น|ชุดนั้น|เสื้อตัวนั้น)?$/u.test(value.trim())) {
      const current = Object.keys(held);
      if (current.length !== 1) continue;
      value = names[current[0]];
    }
    const parts = /^(.+?)(?:\s*(?:จำนวน\s*)?(\d+)\s*(?:ชิ้น|ขวด|อัน|ใบ|ชุด|ดอก|ครั้ง|ตัว|คู่|กล่อง)|\s*(ทั้งหมด|ทุกชิ้น))?$/u.exec(value);
    if (!parts) continue;
    let name = parts[1].trim().replace(/^["“](.+)["”]$/u, '$1');
    const quantity = Number(parts[2] || 1);
    if (!Number.isSafeInteger(quantity) || quantity < 1 || !name) continue;
    if (storage !== null && !ids.has(norm(name)) && /^(?:ชุด|เสื้อ|กล่อง|ลัง)(?:นั้น|ตัวนั้น|ใบเดิม)?$/u.test(name)) {
      const noun = name.replace(/(?:ตัวนั้น|ใบเดิม|นั้น)$/u, '');
      const candidates = Object.keys(held).filter(id => names[id].startsWith(noun));
      if (candidates.length === 1) name = names[candidates[0]];
    }
    const id = ids.get(norm(name));
    if (storage !== null) {
      if (id) out.push({ type: 'store', name, quantity: parts[3] ? 'all' : quantity });
      continue;
    }
    const isBulky = bulky.test(name);
    if (!id && !((m[2] || isBulky) && simpleName(name))) continue;
    const verb = m[1];
    const type = verb.includes('ใช้') ? 'use' : isBulky || /ถือ/u.test(verb) ? 'carry' : 'receive';
    if (verb === 'หยิบ' && !isBulky) continue;
    if (/^(?:หยิบ|ถือ)/u.test(verb) && (inv[id] > 0 || held[id] > 0)) continue;
    out.push({ type, name, quantity });
  }
  return out;
}

function eventsOf(msg) {
  const source = storyMetadata(msg.mes);
  const cached = cache.get(msg);
  if (cached?.source === source) return cached.events;
  const events = [];
  let backfillCount = 0;
  for (const block of source.matchAll(/<!--\s*BCTURN\b([^]*?)-->/gi)) {
    for (const line of block[1].split(/\r?\n/)) {
      const m = /^\s*(receive|carry|store|use|text(?:-out)?(?:-back)?)\s*\|([^|]+)\|(.+)$/i.exec(line);
      if (!m) continue;
      const type = m[1].toLowerCase(), name = m[2].trim(), value = m[3].trim();
      if (!name || name.length > 160 || !value) continue;
      if (type.startsWith('text')) {
        if (name.toLowerCase() in Object.prototype) continue;
        const from = type.includes('-out') ? 'me' : 'them';
        if (type.endsWith('-back')) {
          const earlier = /^(\d{1,3})\s*\|\s*(\S.*)$/u.exec(value);
          if (!earlier || +earlier[1] < 1 || +earlier[1] > 120 || backfillCount >= 4) continue;
          backfillCount++;
          events.push({ type: 'text', name, text: earlier[2], from, earlier: +earlier[1] });
        } else events.push({ type: 'text', name, text: value, from });
      } else if (type === 'store' && /^all$/i.test(value)) {
        events.push({ type, name, quantity: 'all' });
      } else if (/^\d+$/.test(value) && Number.isSafeInteger(+value) && +value > 0) {
        events.push({ type, name, quantity: Number(value) });
      }
    }
  }
  cache.set(msg, { source, events });
  return events;
}

export function readTurns(chat, shop, catalog, { beforeReply = false, replyStamps, baseline } = {}) {
  const inv = Object.assign(Object.create(null), shop.inv);
  const held = Object.assign(Object.create(null), baseline?.held);
  const names = Object.assign(Object.create(null), baseline?.names);
  const ids = new Map();
  for (const item of [...shop.log, ...catalog]) {
    names[item.id] = item.name;
    ids.set(norm(item.name), item.id);
  }
  for (const [id, name] of Object.entries(names)) if (!ids.has(norm(name))) ids.set(norm(name), id);
  function adjust(items, id, delta) {
    const next = Math.min(Number.MAX_SAFE_INTEGER, (Number(items[id]) || 0) + delta);
    if (next > 0) items[id] = next;
    else delete items[id];
  }
  function itemChange(e) {
    const key = norm(e.name);
    const id = ids.get(key) || 'rp:' + key;
    ids.set(key, id);
    names[id] ??= e.name;
    const { type, quantity } = e;
    if (type === 'receive' || type === 'carry') {
      adjust(type === 'carry' ? held : inv, id, quantity);
      return;
    }
    const first = type === 'store' ? held : inv;
    const second = type === 'store' ? inv : held;
    const count = quantity === 'all' ? Infinity : quantity;
    const removed = Math.min(count, Number(first[id]) || 0);
    adjust(first, id, -removed);
    if (count > removed) adjust(second, id, removed - count);
  }
  const changes = [...(shop.adjustments || [])].sort((a, b) => a.at - b.at);
  const messages = new Map(), dates = new Map(), matched = new Set();
  let j = 0, playerText = '';
  for (let i = 0; i <= chat.length; i++) {
    while (j < changes.length && (changes[j].at <= i || i === chat.length)) {
      const { id, name, delta } = changes[j++];
      names[id] ??= name;
      ids.set(norm(names[id]), id);
      adjust(inv, id, delta);
    }
    const msg = chat[i];
    if (!msg || msg.is_system) continue;
    if (msg.is_user) {
      playerText = msg.mes || '';
      if (!msg.extra?.bcBagTurn) continue;
      const declared = declaredItems(msg.mes, ids, inv, held, names);
      if (!declared.length) continue;
      let next = i + 1;
      while (chat[next]?.is_system) next++;
      if (beforeReply && next === chat.length) continue;
      const reply = chat[next];
      const reported = reply && !reply.is_user ? eventsOf(reply) : [];
      for (const e of declared) {
        const hit = reported.find(r => !matched.has(r) && norm(r.name) === norm(e.name) &&
          (r.type === e.type || (['carry', 'receive'].includes(r.type) && ['carry', 'receive'].includes(e.type))));
        if (hit && !(changes[j]?.at <= next)) continue;
        if (hit) matched.add(hit);
        itemChange(hit || e);
      }
      continue;
    }
    const events = eventsOf(msg);
    const allowOutgoing = outgoingCue.test(playerText);
    playerText = '';
    if (!events.length) continue;
    const date = msg.send_date ?? i, occurrence = dates.get(date) || 0;
    dates.set(date, occurrence + 1);
    let slot = 0;
    const phoneEvents = [];
    for (const e of events) {
      if (e.type === 'text') {
        const source = JSON.stringify([date, occurrence, slot++]);
        if ((e.from === 'them' && !e.earlier) || allowOutgoing) {
          phoneEvents.push([source, { name: e.name, text: e.text, from: e.from, at: i + 1, earlier: e.earlier, stamp: replyStamps?.get(msg) }]);
        }
      } else if (!matched.has(e)) {
        itemChange(e);
      }
    }
    phoneEvents.sort((a, b) => (b[1].earlier || 0) - (a[1].earlier || 0));
    for (const [source, event] of phoneEvents) messages.set(source, event);
  }
  return { inv, held, names, messages };
}

function messageStamp(event, fallback) {
  const { sd = '', st = '' } = event.stamp || fallback || {};
  const minutes = storyMinutes(st);
  if (minutes === null) return { sd: event.earlier ? '' : sd, st: event.earlier ? '—' : '' };
  const time = minutes - (event.earlier || 0);
  return { sd: time < 0 ? 'วันก่อนหน้า' : sd, st: formatStoryMinutes(time) };
}

export function syncTurnTexts(phone, messages, { contact, visible, stamp, incoming }) {
  const receipts = phone.turnReceipts || {};
  let changed = false;
  for (const [source, receipt] of Object.entries(receipts)) {
    const wanted = messages.get(source);
    const th = threadOf(phone, receipt.contact);
    const idx = th?.msgs.findIndex(m => m.id === receipt.id) ?? -1;
    if (wanted?.name === receipt.sender && wanted.text === receipt.text && wanted.from === (receipt.from || 'them') &&
      (wanted.earlier || 0) === (receipt.earlier || 0)) {
      if (idx >= 0) {
        const when = messageStamp(wanted, stamp);
        const message = th.msgs[idx];
        if (message.sd !== when.sd || message.st !== when.st) {
          Object.assign(message, when);
          changed = true;
        }
      }
      continue;
    }
    if (idx >= 0) {
      const later = th.msgs.slice(idx + 1).filter(m => m.from === 'them' && !m.earlier).length;
      if (!receipt.earlier && th.msgs[idx].from === 'them' && th.unread > later) th.unread--;
      th.msgs.splice(idx, 1);
      th.updated = th.msgs.at(-1)?.ts || 0;
    }
    delete receipts[source];
    changed = true;
  }
  const order = new Map([...messages.keys()].map((source, index) => [source, index]));
  const recorded = new Map(Object.entries(receipts).map(([source, receipt]) => [receipt.id, order.get(source)]));
  for (const [source, event] of messages) {
    if (receipts[source]) continue;
    const name = contact(event.name);
    const th = threadOf(phone, name);
    if (event.earlier && th?.msgs.slice(-12).some(m => m.from === event.from && m.text === event.text)) continue;
    if (event.from === 'me' && th?.msgs.some(m => m.from === 'me' && !recorded.has(m.id) &&
      m.at >= event.at - 2 && m.at < event.at && m.text === event.text)) continue;
    const m = pushMsg(phone, name, { ...messageStamp(event, stamp), from: event.from, text: event.text, at: event.at });
    if (event.earlier) m.earlier = event.earlier;
    const thread = threadOf(phone, name);
    const next = thread.msgs.findIndex(other => other !== m &&
      (other.at > event.at || recorded.get(other.id) > order.get(source)));
    if (next >= 0) {
      thread.msgs.pop();
      thread.msgs.splice(next, 0, m);
    }
    recorded.set(m.id, order.get(source));
    const liveIncoming = event.from === 'them' && !event.earlier;
    if (liveIncoming && !visible(keyOf(name))) thread.unread = (thread.unread || 0) + 1;
    receipts[source] = { sender: event.name, contact: name, text: event.text, from: event.from, earlier: event.earlier, id: m.id };
    changed = true;
    if (liveIncoming) incoming(name, event);
  }
  if (changed) phone.turnReceipts = receipts;
  return changed;
}

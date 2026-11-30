const paths = [
  ['manual'], ['mCustom'], ['mClaimed'], ['board'], ['customRel'], ['touhouMissionChoices'], ['touhouLessons'],
  ['events'], ['formMemo'], ['phone', 'threads'], ['phone', 'turnReceipts'], ['shop', 'inv'], ['shop', 'adjustments'], ['shop', 'log'],
];
const runtime = new WeakMap();
const signatures = new WeakMap();
const equal = (a, b) => JSON.stringify(a) === JSON.stringify(b);

function hash(text) {
  let a = 2166136261, b = 5381;
  for (let i = 0; i < text.length; i++) {
    const byte = text.charCodeAt(i);
    a = Math.imul(a ^ byte, 16777619);
    b = Math.imul(b, 33) ^ byte;
  }
  return (a >>> 0).toString(36) + '.' + (b >>> 0).toString(36);
}

function timeline(chat) {
  const keys = ['start'];
  let chain = 'story';
  for (const message of chat) {
    if (!message || message.is_system) {
      keys.push(keys.at(-1));
      continue;
    }
    const source = [!!message.is_user, message.send_date ?? '', message.mes ?? ''];
    const cached = signatures.get(message);
    const id = cached && source.every((value, index) => value === cached.source[index]) ? cached.id : hash(JSON.stringify(source));
    signatures.set(message, { source, id });
    chain = hash(chain + '|' + id);
    keys.push(chain);
  }
  return keys;
}

function snapshot(meta) {
  const out = {};
  for (const [parent, item] of paths) {
    const value = item ? meta[parent]?.[item] : meta[parent];
    out[item ? parent + '.' + item : parent] = value === undefined ? null : structuredClone(value);
  }
  return out;
}

function restore(meta, values) {
  for (const [parent, item] of paths) {
    const value = values[item ? parent + '.' + item : parent];
    const target = item ? meta[parent] : meta;
    const key = item || parent;
    if (value == null) delete target[key];
    else target[key] = structuredClone(value);
  }
}

// Earlier console versions recorded turn offsets and used time-based IDs for board/custom missions.
// Unknown legacy provenance stays in the base rather than guessing which swipe it belonged to.
function initialize(meta, chat, keys) {
  const imported = snapshot(meta);
  const times = chat.map(message => Date.parse(message?.send_date || ''));
  const chronological = times.every((time, index) => Number.isFinite(time) && (!index || time >= times[index - 1]));
  const offsetOf = (id) => {
    if (!chronological || typeof id !== 'string' || !/^[cu]-[a-z0-9]{10,14}$/.test(id)) return 0;
    const time = parseInt(id.slice(2, -4), 36);
    if (!Number.isFinite(time) || time < 946684800000) return 0;
    const after = times.findIndex(stamp => stamp > time);
    return after < 0 ? chat.length : after;
  };
  const at = (value) => Number.isSafeInteger(value?.at) ? Math.max(0, Math.min(chat.length, value.at)) : 0;
  const scope = {
    manual: imported.manual?.map(item => [at(item), item]),
    events: imported.events?.map(item => [at(item), item]),
    'shop.adjustments': imported['shop.adjustments']?.map(item => [at(item), item]),
  };
  const prepared = (length) => {
    const values = { ...imported };
    for (const [field, rows] of Object.entries(scope)) if (rows?.length) {
      values[field] = rows.filter(([turn]) => turn <= length).map(([, item]) => item);
    }
    values.mCustom = Object.fromEntries(Object.entries(imported.mCustom || {}).filter(([id]) => offsetOf(id) <= length));
    values.board = { ...imported.board, offers: imported.board.offers.filter(offer => offsetOf(offer.id) <= length) };
    if (length === chat.length) return values;
    const ids = new Set();
    values['phone.threads'] = {};
    for (const [key, thread] of Object.entries(imported['phone.threads'] || {})) {
      const msgs = thread.msgs.filter(message => at(message) <= length);
      if (thread.msgs.length && !msgs.length) continue;
      for (const message of msgs) ids.add(message.id);
      const removedUnread = thread.msgs.filter(message => at(message) > length && message.from === 'them' && !message.earlier).length;
      values['phone.threads'][key] = { ...thread, msgs, updated: msgs.at(-1)?.ts || 0,
        unread: Math.max(0, (thread.unread || 0) - removedUnread) };
    }
    const receipts = imported['phone.turnReceipts'];
    if (receipts) values['phone.turnReceipts'] = Object.fromEntries(Object.entries(receipts).filter(([, receipt]) => ids.has(receipt.id)));
    return values;
  };
  const offsets = new Set([chat.length]);
  for (const rows of Object.values(scope)) for (const [turn] of rows || []) offsets.add(turn);
  for (const id of Object.keys(imported.mCustom || {})) offsets.add(offsetOf(id));
  for (const offer of imported.board.offers) offsets.add(offsetOf(offer.id));
  for (const thread of Object.values(imported['phone.threads'] || {})) {
    for (const message of thread.msgs) offsets.add(at(message));
  }
  const base = prepared(0), branches = {};
  let previous = base;
  for (const length of [...offsets].sort((a, b) => a - b).filter(turn => turn > 0)) {
    const next = prepared(length);
    const delta = Object.entries(next).filter(([key, value]) => !equal(previous[key], value));
    if (delta.length) Object.assign(branches[keys[length]] ||= {}, Object.fromEntries(delta));
    previous = next;
  }
  return { base, branches, active: keys.at(-1) };
}

function materialize(journal, keys) {
  const values = { ...journal.base };
  for (const key of keys) {
    if (Object.hasOwn(journal.branches, key)) Object.assign(values, journal.branches[key]);
  }
  return values;
}

export function captureReplyBranch(meta) {
  const active = runtime.get(meta);
  if (!active || !meta.replyBranches) return false;
  const next = snapshot(meta);
  const delta = Object.entries(next).filter(([key, value]) => !equal(active.values[key], value));
  if (!delta.length) return false;
  Object.assign(meta.replyBranches.branches[active.key] ||= {}, Object.fromEntries(delta));
  active.values = next;
  return true;
}

export function syncReplyBranch(meta, chat, fullChat = chat) {
  const keys = timeline(chat);
  const nextKey = keys.at(-1);
  let initialized = false;
  if (!meta.replyBranches) {
    meta.replyBranches = initialize(meta, fullChat, fullChat === chat ? keys : timeline(fullChat));
    initialized = true;
  }
  const journal = meta.replyBranches;
  const prior = journal.active;
  const rewound = prior !== nextKey && !keys.includes(prior);
  const saved = captureReplyBranch(meta);
  if (prior !== nextKey) {
    restore(meta, materialize(journal, keys));
    journal.active = nextKey;
  }
  runtime.set(meta, { key: nextKey, values: snapshot(meta) });
  return { dirty: initialized || prior !== nextKey || saved, rewound };
}

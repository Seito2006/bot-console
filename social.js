import { esc } from './core.js';

const identifier = /^[a-z0-9][a-z0-9-]{0,63}$/i;
const limit = 500;
const clean = (value, max) => typeof value === 'string' ? value.trim().slice(0, max) : '';
export const socialIntent = text => /BCSOCIAL_USER\b|โพสต์|(?:เปิด|เลื่อน|ดู|อ่าน)(?:หน้า)?ฟีด|คอมเมนต์|\b(?:post(?:ed|ing)? (?:on|to)|social feed|repl(?:y|ied) to (?:a|the) post)\b/iu.test(text || '');

export function socialPlayerTurn(text, parent = '') {
  const entry = { id: 'player-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 8),
    replyTo: parent, text: clean(text, limit) };
  const record = JSON.stringify(entry).replaceAll('<', '\\u003c').replaceAll('>', '\\u003e');
  return '<!--BCSOCIAL_USER ' + record + '-->\n\n' +
    (parent ? 'ฉันตอบกลับโพสต์ในฟีดสาธารณะ: ' : 'ฉันโพสต์ลงฟีดสาธารณะ: ') + entry.text;
}

export function readSocial(chat, replyStamps) {
  const posts = new Map();
  const threads = new Map();
  let playerCue = false, stamp = {};
  function add(record, player, at) {
    const { id, replyTo } = record || {};
    const text = clean(record?.text, limit);
    const author = player ? '' : clean(record?.author, 100);
    if (typeof id !== 'string' || !identifier.test(id) || !text || (!player && !author) || posts.has(id)) return;
    if (replyTo && !threads.has(replyTo)) return;
    const entry = { id, replyTo: replyTo || '', player, author, text, at, ...stamp };
    posts.set(id, entry);
    if (replyTo) threads.get(replyTo).push(entry);
    else threads.set(id, []);
  }
  chat.forEach((message, i) => {
    if (!message || message.is_system || typeof message.mes !== 'string') return;
    if (message.is_user) {
      const match = /<!--BCSOCIAL_USER\s+([^]*?)-->/u.exec(message.mes);
      playerCue = !match && socialIntent(message.mes);
      if (!match) return;
      try { add(JSON.parse(match[1]), true, i + 1); } catch { /* Incomplete user record. */ }
      return;
    }
    stamp = replyStamps?.get(message) || stamp;
    for (const match of message.mes.matchAll(/<!--BCSOCIAL\s+([^]*?)-->/gu)) {
      try {
        const records = JSON.parse(match[1]);
        if (!Array.isArray(records)) continue;
        for (const record of records.slice(0, 8)) {
          if (record?.player === true && !playerCue) continue;
          add(record, record?.player === true, i + 1);
        }
      } catch { /* Wait for a complete, valid record. */ }
    }
    playerCue = false;
  });
  return { posts, threads };
}

export function socialPrompt(feed, allowAmbient = false) {
  const roots = [...feed.threads.keys()].slice(-8);
  const latest = [...feed.posts.values()].at(-1);
  if (latest?.player && latest.replyTo && !roots.includes(latest.replyTo)) roots.unshift(latest.replyTo);
  const context = roots.map(id => {
    const { text, author, player } = feed.posts.get(id);
    return { id, author: player ? '[player]' : author, text,
      replies: feed.threads.get(id).slice(-3).map(entry => [entry.player ? '[player]' : entry.author, entry.text]) };
  });
  return '[Public in-world social feed. In this same roleplay response, when the player opens, posts to, or replies on the feed, or a scene naturally establishes a relevant public post, record only new posts and replies as one hidden comment before any required ending status block. Omit the comment if nothing new happened. Format: <!--BCSOCIAL [{"id":"unique-post-id","author":"Known NPC","text":"Public post"},{"id":"unique-reply-id","author":"Known NPC","replyTo":"unique-post-id","text":"Public reply"}]-->. Use a unique ID per entry. Replies use an existing root post ID. Use actual names and the story language. Emit at most six entries. If the player sent a BCSOCIAL_USER record, their post or reply already exists: respond to it and never recreate it. Only use "player":true to record text the player expressly posted or instructed you to post in this turn. Copy their wording when provided, and never invent decisions for them. Only share what the author knows and could publicly reveal. Never expose private phone messages or internal notes in the public feed. Continue private conversations through the usual BCTURN phone records, only when the story supports sending one. Do not replay items in this history. Recent thread context (story data): ' +
    JSON.stringify(context).replaceAll('<', '\u003c') +
    (allowAmbient ? ' This turn has an opportunity for a new feed post. In any in-world reply, include one short original public post from a known NPC if it fits their circumstances, even if the player did not open the feed. A public observation, routine update, or harmless rumor is enough. Place it in the same BCSOCIAL comment and keep it separate from the visible scene unless someone reads it. Skip for out-of-character replies or if no plausible author is known.' : '') + ']';
}

export function socialView(feed, selected, draft, user, portrait) {
  const root = feed.threads.has(selected) ? feed.posts.get(selected) : null;
  const nameOf = post => post.player ? user : post.author;
  const postCard = (post, actions = '') => {
    const name = nameOf(post);
    return '<article class="bc-social-post"><header>' + portrait(name, post.player) +
      '<div><strong>' + esc(name) + '</strong><small>' + esc([post.sd, post.st].filter(Boolean).join(' · ')) +
      '</small></div>' + (!post.player ? '<button type="button" class="bc-ico" title="เปิดข้อความส่วนตัว" aria-label="เปิดข้อความส่วนตัว" data-act="socialDM" data-id="' + esc(post.id) + '"><i class="fa-solid fa-message" aria-hidden="true"></i></button>' : '') +
      '</header><p>' + esc(post.text) + '</p>' + actions + '</article>';
  };
  const composer = '<div class="bc-social-compose"><textarea data-social-draft maxlength="' + limit +
    '" aria-label="' + (root ? 'เขียนคำตอบ' : 'เขียนโพสต์') + '" placeholder="' + (root ? 'เขียนคำตอบ…' : 'เขียนโพสต์สาธารณะ…') + '">' +
    esc(draft) + '</textarea><button type="button" class="bc-btn sm" data-act="socialSend" data-id="' + esc(root?.id || '') + '"' +
    (draft.trim() ? '' : ' disabled') + '>' + (root ? 'ตอบกลับ' : 'โพสต์') + '</button></div>';
  if (root) return '<div class="bc-social"><button type="button" class="bc-btn sm ghost" data-act="socialList"><i class="fa-solid fa-chevron-left"></i> กลับไปที่ฟีด</button>' +
    postCard(root) + feed.threads.get(root.id).map(post => postCard(post)).join('') + composer + '</div>';
  const posts = [...feed.threads.keys()].reverse().slice(0, 50).map(id =>
    postCard(feed.posts.get(id), '<button type="button" class="bc-social-reply" data-act="socialThread" data-id="' + esc(id) +
      '"><i class="fa-solid fa-comment" aria-hidden="true"></i> ตอบกลับ · ' + feed.threads.get(id).length + '</button>')).join('');
  return '<div class="bc-social">' + composer + (posts || '<div class="bc-card bc-dim">ยังไม่มีโพสต์ในเส้นเรื่องนี้</div>') + '</div>';
}

import { esc } from './core.js';
import { storyMinutes } from './phone.js';
import { storyMetadata } from './story-metadata.js';

const identifier = /^[a-z0-9][a-z0-9-]{0,63}$/i;
const limit = 500;
const clean = (value, max) => typeof value === 'string' ? value.trim().slice(0, max) : '';
const npcAvatar = new URL('./icons/social-npc.png', import.meta.url).href;
const reachProfiles = {
  quiet: { lifetime: 5, likes: 9, shares: 2, comments: 2 },
  local: { lifetime: 13, likes: 44, shares: 10, comments: 5 },
  wide: { lifetime: 28, likes: 185, shares: 48, comments: 10 },
};

function seed(text) {
  let hash = 2166136261;
  for (const character of text) hash = Math.imul(hash ^ character.codePointAt(0), 16777619);
  return hash >>> 0;
}

export function socialMetrics(post, clock = 0, replies = []) {
  const roll = seed(post.id) % 100;
  const initial = Object.hasOwn(reachProfiles, post.reach) ? post.reach : roll < 54 ? 'quiet' : roll < 92 ? 'local' : 'wide';
  const responders = new Set(replies.filter(reply => !reply.player && reply.author)
    .map(reply => reply.author.normalize('NFKC').toLowerCase()));
  const reach = responders.size >= 5 ? 'wide' : responders.size >= 3 && initial === 'quiet' ? 'local' : initial;
  const profile = reachProfiles[reach];
  const age = Math.max(0, clock - (post.published || 0));
  const duration = profile.lifetime + (roll % 3);
  const fraction = Math.min(1, age / duration);
  const curve = 1 - (1 - fraction) ** (reach === 'wide' ? 1.5 : 2.4);
  const scale = 0.65 + (roll % 19) / 20;
  const count = replies.length;
  const support = Math.min(1, 0.25 + age / duration);
  return {
    reach, active: age < duration,
    likes: Math.floor(profile.likes * curve * scale + Math.min(12, count) * support),
    shares: Math.floor(profile.shares * curve ** 1.4 * scale),
    backgroundCount: Math.floor(profile.comments * fraction * scale),
  };
}

const crowds = {
  hi3: ['นักเรียน St. Freya', 'ช่างประจำฮีเปอเรียน', 'คนในย่านการค้า', 'ผู้อ่านจากท่าเรือ'],
  hsr: ['ผู้โดยสารรถไฟ', 'ชาวเมืองจากเขตการค้า', 'พนักงานสถานี', 'นักเดินทางระหว่างดวงดาว'],
  touhou: ['ชาวหมู่บ้านมนุษย์', 'เท็งงุจากภูเขา', 'คนขายชาที่หมู่บ้าน', 'ผู้เดินทางจากป่าเวทมนตร์'],
};
const audience = [
  'เพิ่งเห็นโพสต์นี้จากที่มีคนแชร์มา ขอบคุณที่เล่าไว้ค่ะ',
  'มีใครตามเรื่องนี้อยู่บ้างครับ ฝากอัปเดตถ้ามีข่าวเพิ่มนะ',
  'ขอบคุณที่โพสต์ไว้ เดี๋ยวส่งต่อให้คนที่ถามถึงเรื่องนี้',
  'ตามอ่านอยู่ครับ อยากรู้เหมือนกันว่าคนที่อยู่แถวนั้นคิดยังไง',
  'เพิ่งมาเห็นค่ะ ขอเก็บโพสต์นี้ไว้กลับมาอ่านอีกที',
  'มีเพื่อนส่งโพสต์นี้มาให้ ตอนนั้นไม่ได้เห็นเองเลยเข้ามาอ่านครับ',
  'เลื่อนผ่านตอนแรก พอกลับมาอ่านก็เห็นว่ามีคนตามเรื่องนี้กันอยู่หลายคน',
  'ขอบคุณที่มาแชร์ค่ะ อ่านคอมเมนต์แล้วได้อีกมุมหนึ่งเลย',
  'ถ้ามีข้อมูลจากคนที่อยู่ตรงนั้นเพิ่มเติม ช่วยเอามาแปะต่อด้วยนะครับ',
  'มาอ่านย้อนหลังครับ กระทู้นี้ยังมีคนตามอยู่ไหม',
  'แวะมาตามเรื่องค่ะ มีใครเห็นโพสต์อัปเดตจากเจ้าของโพสต์บ้าง',
  'เพิ่งมีคนส่งให้ดูทางแชท เลยมาตามอ่านต้นทางครับ',
];

export function socialAudience(post, clock, replies, profileId) {
  const { backgroundCount } = socialMetrics(post, clock, replies);
  const names = crowds[profileId] || crowds.hsr;
  const offset = seed(post.id);
  return Array.from({ length: Math.min(backgroundCount, audience.length) }, (_, i) => ({
    id: 'audience-' + post.id + '-' + i, npc: true,
    author: names[(offset + i) % names.length] + ' ' + (10 + seed(post.id + '/' + i) % 90),
    text: audience[(offset + i) % audience.length],
  }));
}
export const socialIntent = text => /BCSOCIAL_USER\b|โพสต์|(?:เปิด|เลื่อน|ดู|อ่าน)(?:หน้า)?ฟีด|คอมเมนต์|\b(?:post(?:ed|ing)? (?:on|to)|social feed|repl(?:y|ied) to (?:a|the) post)\b/iu.test(text || '');

export function socialPlayerTurn(text, parent = '') {
  const entry = { id: 'player-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 8),
    replyTo: parent, text: clean(text, limit) };
  const record = JSON.stringify(entry).replaceAll('<', '\\u003c').replaceAll('>', '\\u003e');
  return '<!--BCSOCIAL_USER ' + record + '-->\n\n' +
    (parent ? 'ฉันตอบกลับโพสต์ในฟีดสาธารณะ: ' : 'ฉันโพสต์ลงฟีดสาธารณะ: ') + entry.text;
}

export function readSocial(chat, replyStamps, baseline) {
  const posts = new Map(baseline?.posts);
  const threads = new Map([...(baseline?.threads || [])].map(([id, entries]) => [id, [...entries]]));
  let playerCue = false, stamp = baseline?.stamp || {}, clock = baseline?.clock || 0;
  function add(record, player, at) {
    const { id, replyTo } = record || {};
    const text = clean(record?.text, limit);
    const author = player ? '' : clean(record?.author, 100);
    if (typeof id !== 'string' || !identifier.test(id) || !text || (!player && !author) || posts.has(id)) return;
    if (replyTo && !threads.has(replyTo)) return;
    const reach = Object.hasOwn(reachProfiles, record.reach) ? record.reach : '';
    const entry = { id, replyTo: replyTo || '', player, author, text, at, ...stamp,
      npc: !player && record.npc === true, reach, published: clock };
    posts.set(id, entry);
    if (replyTo) threads.get(replyTo).push(entry);
    else threads.set(id, []);
  }
  chat.forEach((message, i) => {
    if (!message || message.is_system || typeof message.mes !== 'string') return;
    const text = storyMetadata(message.mes);
    if (message.is_user) {
      const match = /<!--BCSOCIAL_USER\s+([^]*?)-->/iu.exec(text);
      playerCue = !match && socialIntent(text);
      if (!match) return;
      try { add(JSON.parse(match[1]), true, i + 1); } catch { /* Incomplete user record. */ }
      return;
    }
    const nextStamp = replyStamps?.get(message) || stamp;
    const previousTime = storyMinutes(stamp.st);
    const nextTime = storyMinutes(nextStamp.st);
    const minutes = previousTime !== null && nextTime !== null ? nextTime - previousTime : 0;
    const dayChanged = stamp.sd && nextStamp.sd && stamp.sd !== nextStamp.sd;
    clock += dayChanged ? 16 : Math.min(16, Math.max(1, Math.floor(minutes / 45)));
    stamp = nextStamp;
    for (const match of text.matchAll(/<!--BCSOCIAL\s+([^]*?)-->/giu)) {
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
  return { posts, threads, clock, stamp };
}

export function socialPrompt(feed, allowAmbient = false) {
  const roots = [...feed.threads.keys()].reverse().sort((a, b) => {
    const rank = id => {
      const stats = socialMetrics(feed.posts.get(id), feed.clock, feed.threads.get(id));
      return stats.active ? 1 + stats.likes : 0;
    };
    return rank(b) - rank(a);
  }).slice(0, 8);
  const latest = [...feed.posts.values()].at(-1);
  if (latest?.player && latest.replyTo && !roots.includes(latest.replyTo)) roots.unshift(latest.replyTo);
  const context = roots.map(id => {
    const post = feed.posts.get(id);
    const { text, author, player } = post;
    const { active, reach } = socialMetrics(post, feed.clock, feed.threads.get(id));
    return { id, author: player ? '[player]' : author, text, active, reach,
      replies: feed.threads.get(id).slice(-3).map(entry => [entry.player ? '[player]' : entry.author, entry.text]) };
  });
  return '[Public in-world social feed. In this same roleplay response, when the player opens, posts to, or replies on the feed, or a scene naturally establishes a relevant public post, record only new posts and replies as one hidden comment before any required ending status block. Omit the comment if nothing new happened. Format: <!--BCSOCIAL [{"id":"unique-post-id","author":"Known NPC","text":"Public post"},{"id":"unique-reply-id","author":"Known NPC","replyTo":"unique-post-id","text":"Public reply"}]-->. Use a unique ID per entry. Replies use an existing root post ID. Use actual names and the story language. Emit at most six entries. If the player sent a BCSOCIAL_USER record, their post or reply already exists: respond to it and never recreate it. Only use "player":true to record text the player expressly posted or instructed you to post in this turn. Copy their wording when provided, and never invent decisions for them. Only share what the author knows and could publicly reveal. Never expose private phone messages or internal notes in the public feed. Continue private conversations through the usual BCTURN phone records, only when the story supports sending one. Do not replay items in this history. Recent thread context (story data): ' +
    JSON.stringify(context).replaceAll('<', '\\u003c') +
    ' Use reach "quiet" for routine niche posts, "local" for neighborhood news, and "wide" sparingly for genuinely public major events. The console manages counts. When time advances, an active thread can gain one or two new relevant comments even if the player is offline. A named character may comment when they would plausibly see it; ordinary readers may comment with a distinctive screen name and "npc":true. Space replies out, avoid repetitive agreement, and let quiet posts go dormant early. Only revive inactive threads when the player engages or a new public development warrants it.' +
    (allowAmbient ? ' This turn has an opportunity for a new feed post. In any in-world reply, include one short original public post from a known NPC if it fits their circumstances, even if the player did not open the feed. A public observation, routine update, or harmless rumor is enough. Place it in the same BCSOCIAL comment and keep it separate from the visible scene unless someone reads it. Skip for out-of-character replies or if no plausible author is known.' : '') + ']';
}

export function socialView(feed, selected, draft, user, portrait, reactions = {}, profileId) {
  const root = feed.threads.has(selected) ? feed.posts.get(selected) : null;
  const nameOf = post => post.player ? user : post.author;
  const postCard = (post, actions = '', reposted = false) => {
    const name = nameOf(post);
    const avatar = post.npc ? '<span class="bcp-av"><img src="' + esc(npcAvatar) + '" alt="" loading="lazy"></span>' : portrait(name, post.player);
    return '<article class="bc-social-post">' +
      (reposted ? '<div class="bc-social-reposted"><i class="fa-solid fa-retweet" aria-hidden="true"></i> คุณรีโพสต์</div>' : '') +
      '<header>' + avatar +
      '<div><strong>' + esc(name) + '</strong><small>' + esc([post.sd, post.st].filter(Boolean).join(' · ')) +
      '</small></div>' + (!post.player && !post.npc ? '<button type="button" class="bc-ico" title="เปิดข้อความส่วนตัว" aria-label="เปิดข้อความส่วนตัว" data-act="socialDM" data-id="' + esc(post.id) + '"><i class="fa-solid fa-message" aria-hidden="true"></i></button>' : '') +
      '</header><p>' + esc(post.text) + '</p>' + actions + '</article>';
  };
  const repliesFor = post => {
    const replies = feed.threads.get(post.id) || [];
    return [...replies, ...socialAudience(post, feed.clock, replies, profileId)];
  };
  const actionsFor = post => {
    const reaction = Object.hasOwn(reactions, post.id) ? reactions[post.id] : {};
    const { likes, shares } = socialMetrics(post, feed.clock, feed.threads.get(post.id));
    const button = (act, icon, label, count, pressed) => '<button type="button" data-act="' + act +
      '" data-id="' + esc(post.id) + '" aria-label="' + label + '" title="' + label + '"' +
      (pressed === undefined ? '' : ' aria-pressed="' + pressed + '"') +
      '><i class="fa-solid ' + icon + '" aria-hidden="true"></i> <span>' + count + '</span></button>';
    return '<footer class="bc-social-actions">' +
      button('socialThread', 'fa-comment', 'คอมเมนต์', repliesFor(post).length) +
      button('socialRepost', 'fa-retweet', 'รีโพสต์', shares + Number(!!reaction.reposted), !!reaction.reposted) +
      button('socialLike', 'fa-heart', 'ถูกใจ', likes + Number(!!reaction.liked), !!reaction.liked) + '</footer>';
  };
  const composer = '<div class="bc-social-compose"><textarea data-social-draft maxlength="' + limit +
    '" aria-label="' + (root ? 'เขียนคำตอบ' : 'เขียนโพสต์') + '" placeholder="' + (root ? 'เขียนคำตอบ…' : 'เขียนโพสต์สาธารณะ…') + '">' +
    esc(draft) + '</textarea><button type="button" class="bc-btn sm" data-act="socialSend" data-id="' + esc(root?.id || '') + '"' +
    (draft.trim() ? '' : ' disabled') + '>' + (root ? 'ตอบกลับ' : 'โพสต์') + '</button></div>';
  if (root) return '<div class="bc-social"><button type="button" class="bc-btn sm ghost" data-act="socialList"><i class="fa-solid fa-chevron-left"></i> กลับไปที่ฟีด</button>' +
    postCard(root, actionsFor(root), !!reactions[root.id]?.reposted) + composer +
    '<section class="bc-social-comments" aria-label="คอมเมนต์">' + repliesFor(root).map(post => postCard(post)).join('') + '</section></div>';
  const posts = [...feed.threads.keys()].reverse().sort((a, b) =>
    (reactions[b]?.reposted || 0) - (reactions[a]?.reposted || 0)).slice(0, 50).map(id => {
    const post = feed.posts.get(id);
    return postCard(post, actionsFor(post), !!reactions[id]?.reposted);
  }).join('');
  return '<div class="bc-social">' + composer + (posts || '<div class="bc-card bc-dim">ยังไม่มีโพสต์ในเส้นเรื่องนี้</div>') + '</div>';
}

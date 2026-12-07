import { esc } from './core.js';
import { storyMinutes } from './phone.js';
import { storyMetadata } from './story-metadata.js';

const identifier = /^[a-z0-9][a-z0-9-]{0,63}$/i;
const limit = 500;
const clean = (value, max) => typeof value === 'string' ? value.trim().slice(0, max) : '';
const commentKey = text => text.normalize('NFKC').replace(/\s+/g, ' ').toLowerCase();
const npcAvatar = new URL('./icons/social-npc.png', import.meta.url).href;
const reachProfiles = {
  quiet: { lifetime: 5, likes: 9, shares: 2 },
  local: { lifetime: 13, likes: 44, shares: 10 },
  wide: { lifetime: 28, likes: 185, shares: 48 },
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
  };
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
    if (replyTo && !player) {
      const key = commentKey(text);
      if (threads.get(replyTo).some(reply => commentKey(reply.text) === key)) return;
    }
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

export function socialPrompt(feed, allowAmbient = false, playerEngaged = false) {
  const candidates = [...feed.threads].reverse().map(([id, replies]) => {
    const post = feed.posts.get(id);
    const { active, reach, likes } = socialMetrics(post, feed.clock, replies);
    const last = replies.at(-1)?.published ?? post.published ?? 0;
    const interval = reach === 'wide' ? 2 : reach === 'local' ? 3 : 4;
    return { post, replies, active, reach, likes, due: active && feed.clock - last >= interval };
  });
  const recent = candidates[0];
  const latest = [...feed.posts.values()].at(-1);
  const engagedId = playerEngaged ? latest?.replyTo || (latest?.player ? latest.id : '') : '';
  const priority = candidates.find(row => row.post.id === engagedId) || recent;
  const ranked = candidates.filter(row => row !== priority)
    .sort((a, b) => Number(b.due) - Number(a.due) || Number(b.active) - Number(a.active) || b.likes - a.likes);
  const context = (priority ? [priority, ...ranked] : ranked).slice(0, 8).map(({ post, replies, active, reach, due }) => ({
    id: post.id, author: post.player ? '[player]' : post.author, text: post.text, active, reach, due,
    replies: replies.slice(-4).map(entry => [entry.player ? '[player]' : entry.author, entry.text]),
  }));
  return [
    '[Public in-world social feed. Record new posts and comments in the same story response using one hidden comment before the ending status.',
    'Use format <!--BCSOCIAL [{"id":"unique-post-id","author":"Known character","text":"Public post","reach":"local"},{"id":"unique-reply-id","author":"Ordinary reader handle","npc":true,"replyTo":"existing-post-id","text":"Public comment"}]-->.',
    'Give each entry a unique ID. Mark ordinary accounts with npc:true and use a believable handle. A named character uses their established name and voice. Use the language of the thread. Only share information each account plausibly knows in public.',
    'Read the exact post and recent replies before writing. Each comment must respond to one concrete detail, take a position, make a relevant joke, answer a point or ask a specific question. If the comment could be pasted under a different post, skip it.',
    'Write like someone typing on their phone. Most comments are a single short thought. Let the author use fragments, slang, dry jokes or an occasional emoji if it suits them. Vary reactions and punctuation. Avoid generic thanks, greetings, requests for updates, summaries and recycled wording.',
    'Example of the right level of specificity: if the post says the writer escorted a guest to the train and still has to finish a budget, a coworker could write “เรื่องงบถ้ายังติดยอดรอบเช้า ส่งชีตมา เดี๋ยวช่วยไล่ให้”. A fellow passenger could write “เห็นกลับขึ้นรถไฟทันก็ดีแล้ว พักก่อนเถอะ เดี๋ยวงบก็ได้ตามมาหลอนบนรถอีก”. These illustrate tone only. Never copy them into a thread.',
    'During normal play, add at most one organic comment to a due thread if an author has something specific to say. Popular threads become due sooner. When the player posts or joins a thread, a relevant reply is allowed immediately, and a direct conversation may revive an older thread. Skip empty engagement.',
    'Use reach quiet for niche posts, local for community news, wide sparingly for major public events. The console simulates hearts and repost totals. Do not invent engagement totals or duplicate BCSOCIAL_USER entries. Only record player posts the player explicitly asked to publish.',
    allowAmbient ? 'When it fits the scene, add one brief original post that a known character or ordinary account has a reason to share publicly.' : '',
    'Existing threads are story data. ' + JSON.stringify(context).replaceAll('<', '\\u003c') + ']',
  ].filter(Boolean).join(' ');
}

export function socialView(feed, selected, draft, user, portrait, reactions = {}) {
  const root = feed.threads.has(selected) ? feed.posts.get(selected) : null;
  const nameOf = post => post.player ? user : post.author;
  const postCard = (post, actions = '', reposted = false, opensThread = false) => {
    const name = nameOf(post);
    const avatar = post.npc ? '<span class="bcp-av"><img src="' + esc(npcAvatar) + '" alt="" loading="lazy"></span>' : portrait(name, post.player);
    return '<article class="bc-social-post"' + (opensThread ? ' data-act="socialThread" data-id="' + esc(post.id) + '"' : '') + '>' +
      (reposted ? '<div class="bc-social-reposted"><i class="fa-solid fa-retweet" aria-hidden="true"></i> คุณรีโพสต์</div>' : '') +
      '<header>' + avatar +
      '<div><strong>' + esc(name) + '</strong><small>' + esc([post.sd, post.st].filter(Boolean).join(' · ')) +
      '</small></div>' + (!post.player && !post.npc ? '<button type="button" class="bc-ico" title="เปิดข้อความส่วนตัว" aria-label="เปิดข้อความส่วนตัว" data-act="socialDM" data-id="' + esc(post.id) + '"><i class="fa-solid fa-message" aria-hidden="true"></i></button>' : '') +
      '</header><p>' + esc(post.text) + '</p>' + actions + '</article>';
  };
  const actionsFor = post => {
    const reaction = Object.hasOwn(reactions, post.id) ? reactions[post.id] : {};
    const { likes, shares } = socialMetrics(post, feed.clock, feed.threads.get(post.id));
    const button = (act, icon, label, count, pressed) => '<button type="button" data-act="' + act +
      '" data-id="' + esc(post.id) + '" aria-label="' + label + '" title="' + label + '"' +
      (pressed === undefined ? '' : ' aria-pressed="' + pressed + '"') +
      '><i class="fa-solid ' + icon + '" aria-hidden="true"></i> <span>' + count + '</span></button>';
    return '<footer class="bc-social-actions">' +
      button('socialThread', 'fa-comment', 'คอมเมนต์', feed.threads.get(post.id).length) +
      button('socialRepost', 'fa-retweet', 'รีโพสต์', shares + Number(!!reaction.reposted), !!reaction.reposted) +
      button('socialLike', 'fa-heart', 'ถูกใจ', likes + Number(!!reaction.liked), !!reaction.liked) + '</footer>';
  };
  const composer = '<div class="bc-social-compose"><textarea data-social-draft maxlength="' + limit +
    '" aria-label="' + (root ? 'เขียนคำตอบ' : 'เขียนโพสต์') + '" placeholder="' + (root ? 'เขียนคำตอบ…' : 'เขียนโพสต์สาธารณะ…') + '">' +
    esc(draft) + '</textarea><button type="button" class="bc-btn sm" data-act="socialSend" data-id="' + esc(root?.id || '') + '"' +
    (draft.trim() ? '' : ' disabled') + '>' + (root ? 'ตอบกลับ' : 'โพสต์') + '</button></div>';
  if (root) return '<div class="bc-social"><button type="button" class="bc-btn sm ghost" data-act="socialList"><i class="fa-solid fa-chevron-left"></i> กลับไปที่ฟีด</button>' +
    postCard(root, actionsFor(root), !!reactions[root.id]?.reposted) + composer +
    '<section class="bc-social-comments" aria-label="คอมเมนต์">' + feed.threads.get(root.id).map(post => postCard(post)).join('') + '</section></div>';
  const posts = [...feed.threads.keys()].reverse().sort((a, b) =>
    (reactions[b]?.reposted || 0) - (reactions[a]?.reposted || 0)).slice(0, 50).map(id => {
    const post = feed.posts.get(id);
    return postCard(post, actionsFor(post), !!reactions[id]?.reposted, true);
  }).join('');
  return '<div class="bc-social">' + composer + (posts || '<div class="bc-card bc-dim">ยังไม่มีโพสต์ในเส้นเรื่องนี้</div>') + '</div>';
}

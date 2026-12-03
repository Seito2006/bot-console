import { esc } from './core.js';
import { formVisuals, formLayers, skillArtUrl } from './hsr-form-effects.js';

const clean = (value, length) => typeof value === 'string' ? value.trim().replace(/\s+/g, ' ').slice(0, length) : '';
const key = value => clean(value, 120).normalize('NFKC').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const forms = new Map();
function design(ids, layout, image, light, dark, symbol) {
  for (const id of ids.split(' ')) forms.set(id, { layout, image, light, dark, symbol });
}

design('stelle stelle-destruction', 'arc', 'Stelle.jpg', '#f9d88d', '#2e2433', '✦');
design('caelus caelus-destruction', 'bastion', 'Caelus.jpg', '#a4dded', '#193044', '◆');
design('stelle-preservation', 'bastion', 'Stelle.jpg', '#ffaa72', '#382424', '◈');
design('caelus-preservation', 'bastion', 'Caelus.jpg', '#ffd086', '#3c2b22', '◈');
design('stelle-harmony', 'stage', 'Stelle.jpg', '#f1a8bb', '#38253b', '♫');
design('caelus-harmony', 'stage', 'Caelus.jpg', '#ffcb99', '#3c2852', '♫');
design('stelle-remembrance', 'crystal', 'Stelle.jpg', '#a9e2ff', '#253c54', '✧');
design('caelus-remembrance', 'crystal', 'Caelus.jpg', '#bcddff', '#303452', '✧');
design('march-7th march-7th-preservation march', 'snapshot', 'March.jpg', '#ffbdde', '#452846', '❄');
design('march-7th-hunt march-7th-swordmaster', 'arc', 'March.jpg', '#ffd7a9', '#483347', '✿');
design('evernight march-7th-evernight', 'eclipse', 'Evernight.jpg', '#e69add', '#2d1833', '◕');
design('dan-heng dan-heng-hunt', 'arc', 'Dan Heng.jpg', '#9ef2c9', '#133a38', '╱');
design('dan-heng-imbibitor-lunae imbibitor-lunae', 'tide', 'Dan Heng Imbibitor Lunae.jpg', '#9bf3dc', '#12383d', '≈');
design('dan-heng-permansor-terrae permansor-terrae', 'bastion', 'Dan Heng Permansor Terrae.jpg', '#e8c883', '#2f3028', '◇');
design('herta', 'crystal', 'Herta.jpg', '#dcb7ff', '#2c2054', '✧');
design('the-herta herta-the-herta', 'grimoire', 'the herta.jpg', '#efcbff', '#372353', '✶');
design('kafka', 'signal', 'Kafka.jpg', '#ffa5c5', '#391c39', '⌁');
design('acheron', 'eclipse', 'Acheron.jpg', '#ffa2ac', '#29142d', '◐');
design('firefly sam firefly-sam', 'reactor', 'Firefly.jpg', '#b8ffd5', '#263b34', '✹');
design('himeko', 'reactor', 'Himeko.jpg', '#ffb085', '#412126', '☄');
design('jing-yuan', 'bastion', 'Jing Yuan.jpg', '#ffe7a4', '#403226', 'ϟ');
design('jingliu', 'crystal', 'Jingliu.jpg', '#b7ebff', '#263757', '❄');
design('blade', 'arc', 'Blade.jpg', '#ff9ba5', '#381d2a', '╱');
design('welt', 'eclipse', 'Welt.jpg', '#f7cb9a', '#312334', '◉');
design('silver-wolf', 'signal', 'Silver Wolf.jpg', '#89ecff', '#2b2953', '⌘');
design('black-swan', 'grimoire', 'Black Swan.jpg', '#e4b7ff', '#32204d', '✦');
design('sparkle', 'stage', 'Sparkle.jpg', '#ffa1be', '#4c1c35', '❀');
design('robin', 'stage', 'Robin.jpg', '#c6daff', '#253651', '♫');
design('aventurine', 'bastion', 'Aventurine.jpg', '#ffe2a6', '#213d36', '♦');
design('castorice', 'eclipse', 'Castorice.jpg', '#e8b0fc', '#321f48', '◔');
design('phainon', 'arc', 'Phainon.jpg', '#ffe6a0', '#31394e', '✴');
design('seele', 'signal', 'Seele.jpg', '#b2b5ff', '#30225a', '✣');
design('fugue tingyun-fugue', 'reactor', 'Fugue.jpg', '#ffb6a0', '#452039', '✦');
design('tingyun', 'stage', 'Tingyun.jpg', '#ffc987', '#49302e', '♫');

const paths = new Map([
  ['destruction', 'arc'], ['hunt', 'arc'], ['preservation', 'bastion'], ['erudition', 'grimoire'],
  ['harmony', 'stage'], ['nihility', 'eclipse'], ['abundance', 'tide'], ['remembrance', 'crystal'], ['elation', 'signal'],
]);
const elements = new Map([
  ['physical','#e8d1b6'], ['fire','#ffac83'], ['ice','#b7efff'], ['lightning','#d3baff'],
  ['wind','#98f0c7'], ['quantum','#bdb6ff'], ['imaginary','#ffe2a3'],
]);
const elementLayouts = new Map([['fire','reactor'], ['ice','crystal'], ['wind','tide'], ['quantum','signal'], ['lightning','eclipse']]);
const portraits = new Map(('Aglaea|Anaxa|Argenti|Arlan|Asta|Bailu|Boothill|Bronya|Cerydra|Cipher|Clara|Cyrene|Dr. Ratio|Feixiao|Fu Xuan|Gallagher|Gepard|Guinaifen|Hanya|Hook|Hyacine|Hysilens|Jade|Jiaoqiu|Lingsha|Luka|Lynx|Mem|Misha|Moze|Mydei|Natasha|Nihilux|Pearl|Pela|Phainon|Phantylia|Polyxia|Qingque|Rappa|Ruan Mei|Sampo|Serval|Sparxie|Sunday|Sushang|The Dahlia|Tribbie|Welt|Xueyi|Yanqing|Yao Guang|Yukong|Yunli|Zandar|Topaz|Trinnon|Clock|Evanescia|Pompom').split('|').map(name => [key(name), name + '.jpg']));
for (const [name, file] of [
  ['pom-pom', 'Pompom.jpg'], ['clockie', 'Clock.jpg'], ['oleg', 'hsr Oleg.jpg'],
  ['lygus', 'lygus.jpg'], ['trianne', 'Trianne.png'],
]) portraits.set(name, file);
portraits.set('luocha', 'Luocha.png');
portraits.set('cocolia', 'cocolia.jpg');

function skillData(raw) {
  const actor = clean(raw?.actor, 100);
  const name = clean(raw?.name, 120);
  if (!name) return null;
  return { actor, name, power: raw.power, player: raw.player === true, form: clean(raw.form, 100), path: key(raw.path),
    element: key(raw.element), kind: clean(raw.kind, 32), effect: clean(raw.effect, 350), visual: formVisuals(raw.visual) };
}

// A single standalone marker per use lets the formatter place it next to the action.
const marker = /^[ \t]*(\x60{3,}|~{3,})([^\r\n]*)|<HSR_CHAR>\s*\[[^\]\r\n]+\]\[([^\]\r\n]+)\][^\r\n]*?<\/HSR_CHAR>|<!--[ \t]*BCSKILL\b([^\r\n]*)|<HSR_SKILL>([\s\S]*?)(?:<\/HSR_SKILL>|(?![\s\S]))/gim;
function scanSkills(text, transform) {
  let actor = '', fence = '', count = 0;
  return String(text || '').replace(marker, (source, boundary, suffix, speaker, payload, legacy) => {
    if (boundary) {
      if (!fence) fence = boundary;
      else if (boundary[0] === fence[0] && boundary.length >= fence.length && !suffix.trim()) fence = '';
      return source;
    }
    if (fence) return source;
    if (speaker) { actor = clean(speaker, 100); return source; }
    let skill, rest = '';
    if (payload !== undefined) {
      const close = payload.indexOf('-->');
      if (close < 0) return '';
      rest = payload.slice(close + 3);
      try { skill = skillData(JSON.parse(payload.slice(0, close).trim())); } catch { /* Ignore malformed events. */ }
      if (!skill?.actor) return rest;
    } else if (/<\/HSR_SKILL>$/i.test(source)) {
      const fields = Object.fromEntries([...legacy.matchAll(/^\s*(type|name|desc)\s*:\s*([^\r\n<]+)/gim)]
        .map(([, field, value]) => [field.toLowerCase(), value]));
      skill = skillData({ actor, name: fields.name?.replace(/^\[|\]$/g, ''), kind: fields.type, effect: fields.desc });
    }
    return (skill && count++ < 8 ? transform(skill, legacy !== undefined) : '') + rest;
  });
}

export function readHsrSkillUses(text) {
  const events = [];
  scanSkills(text, (skill, legacy) => { events.push({ ...skill, legacy }); return ''; });
  return events;
}

function presentation(skill) {
  const actor = ['ไฟนอน', 'ไฟน่อน'].includes(skill.actor) ? 'phainon' : key(skill.actor), form = key(skill.form);
  const specific = forms.get(actor + '-' + form) || forms.get(form);
  const base = forms.get(actor);
  const pathLayout = paths.get(skill.path) || paths.get(form) || form.split('-').map(word => paths.get(word)).find(Boolean);
  if (specific) return specific;
  if (base && (!form || form === actor) && (!skill.path || actor !== 'stelle' && actor !== 'caelus')) return base;
  return {
    layout: pathLayout || (form ? elementLayouts.get(skill.element) : undefined) || base?.layout || elementLayouts.get(skill.element) || 'orbit',
    image: base?.image || portraits.get(actor),
    light: elements.get(skill.element) || base?.light || '#c2d6ff', dark: base?.dark || '#203047', symbol: base?.symbol || '✦',
  };
}

const crestImages = {
  arc: 'shard-sword', bastion: 'winged-shield', tide: 'sea-dragon', snapshot: 'photo-camera',
  crystal: 'crystal-cluster', stage: 'drama-masks', grimoire: 'spell-book', orbit: 'orbital',
  eclipse: 'eclipse', reactor: 'burning-embers', signal: 'lightning-storm',
};

function crest(layout, path) {
  const url = paths.has(path)
    ? skillArtUrl('hsr/' + path[0].toUpperCase() + path.slice(1) + '.png')
    : skillArtUrl((crestImages[layout] || crestImages.orbit) + '.svg');
  return '<span class="hsk-crest" aria-hidden="true" style="--crest:url(&quot;' + esc(url) + '&quot;)"></span>';
}

function completedFormHtml(skill, art, light, dark, motes) {
  const visual = formVisuals(skill.visual);
  const layers = visual?.phases.length ? formLayers(visual) : formLayers({ phases: [{ type: 'wings', color: '' }] });
  const identity = [skill.actor, skill.form].filter((value, i, list) =>
    value && value.toLowerCase() !== skill.name.toLowerCase() && list.findIndex(other => other?.toLowerCase() === value.toLowerCase()) === i);
  return '<section class="bc-hsr-skill-card hsk-ascension' + (visual ? ' hsk-directed' : '') + '" aria-label="แปลงร่างสำเร็จ" style="--hsk-light:' + (visual?.glow || light) + ';--hsk-dark:' + (visual?.primary || dark) + '">' +
    '<div class="hsk-ritual"><div class="hsk-theatre"><div class="hsk-aureole" aria-hidden="true"></div>' +
    layers + art + '<div class="hsk-motes" aria-hidden="true">' + motes + '</div></div>' +
    '<div class="hsk-revelation"><span class="hsk-form-status">แปลงร่างสำเร็จ</span><strong>' + esc(skill.name) + '</strong>' +
    (skill.effect ? '<p>' + esc(skill.effect) + '</p>' : '') + '</div>' +
    '<div class="hsk-form-footer"><span>' + identity.map(esc).join(' · ') + '</span>' +
    (skill.path ? '<span class="hsk-path-name">' + (paths.has(key(skill.path)) ? crest(paths.get(key(skill.path)), key(skill.path)) : '') +
      esc(skill.path) + '</span>' : '') + '</div></div></section>';
}

function powerTier(power, kind) {
  if (Number.isInteger(power) && power >= 1 && power <= 4) return power;
  if (/ultimate|finisher|ไม้ตาย|อัลติ/.test(kind)) return 4;
  if (/enhanced|empowered|burst|เสริมพลัง|ระเบิดพลัง/.test(kind)) return 3;
  if (/basic|normal attack|โจมตีปกติ|พื้นฐาน/.test(kind)) return 1;
  return 2;
}

export function hsrSkillCardHtml(skill, playerName = '') {
  const { layout, image, light, dark } = presentation(skill);
  const kind = (skill.kind || '').toLowerCase();
  const actor = (skill.actor || '').trim();
  const owner = actor.toLowerCase();
  const player = skill.player || ['{{user}}', 'user', 'player', 'ผู้เล่น'].includes(owner) ||
    (owner && owner === playerName.trim().toLowerCase());
  const url = !player && image ? new URL('./avatars/hsr/' + encodeURIComponent(image), import.meta.url).href : '';
  const portrait = url ? '<img decoding="async" alt="" src="' + esc(url) + '">' : '';
  if (/transform|awaken|แปลงร่าง|เปลี่ยนร่าง|ปลุกพลัง/.test(kind)) {
    const figure = '<div class="bc-hsr-skill-art" aria-hidden="true">' + (portrait || (player ? '' : crest(layout))) + '</div>';
    const sparks = [7, 19, 30, 43].flatMap((x, i) => [x, 100 - x].map(pos =>
      '<i style="--x:' + pos + '%;--y:' + (13 + i * 19) + '%;--delay:-' + (i * .41).toFixed(2) + 's"></i>')).join('');
    return completedFormHtml(skill, figure, light, dark, sparks);
  }
  const tier = powerTier(skill.power, kind);
  const caster = [actor, skill.form === actor ? '' : skill.form].filter(Boolean).map(esc).join(' · ');
  const art = portrait || (player ? '' : crest(layout));
  return '<section class="bc-hsr-skill-card hsk-combat hsk-tier-' + tier + ' bc-hsr-skill-' + layout +
    (art ? '' : ' hsk-text-only') + '" style="--hsk-light:' + light + ';--hsk-dark:' + dark + ';--element:' +
    (elements.get(skill.element) || light) + '" aria-label="' + esc(skill.name) + '">' +
    '<div class="hsk-scene"><div class="hsk-horizon" aria-hidden="true"></div>' +
    (art ? '<div class="bc-hsr-skill-art" aria-hidden="true">' + art + '</div>' : '') +
    (tier >= 3 ? '<div class="hsk-impact" aria-hidden="true"></div>' : '') +
    '<div class="hsk-script"><div class="hsk-class"><span class="hsk-charge" aria-label="ระดับพลัง ' +
    tier + ' จาก 4">' + '<i></i>'.repeat(tier) + '</span>' + esc(skill.kind || 'สกิล') + '</div><strong>' +
    esc(skill.name) + '</strong>' + (skill.effect ? '<p>' + esc(skill.effect) + '</p>' : '') +
    (caster ? '<div class="hsk-caster">' + caster + '</div>' : '') + '</div></div></section>';
}

export function registerHsrSkillCards(formatter, enabled, getChat, getPlayerName = () => '') {
  const anchored = new Map();
  let serial = 0;
  if (formatter?.addHook && formatter.stage?.BEFORE_REGEX != null) {
    formatter.addHook((text, context) => {
      if (!enabled() || context.isUser || context.isSystem || context.isReasoning) return text;
      return scanSkills(text, skill => {
        const token = 'BCHSRSKILLTOKEN' + (++serial).toString(36) + 'END';
        anchored.set(token, skill);
        if (anchored.size > 1024) anchored.delete(anchored.keys().next().value);
        return '\n\n' + token + '\n\n';
      });
    }, { stage: formatter.stage.BEFORE_REGEX });
  }

  // Replace plain-text anchors after the host has sanitized and mounted its formatted reply.
  const tokenPattern = /BCHSRSKILLTOKEN[0-9a-z]+END/g;
  function mountAnchors(target) {
    if (!target.textContent.includes('BCHSRSKILLTOKEN')) return;
    const walker = document.createTreeWalker(target, NodeFilter.SHOW_TEXT);
    const matches = [];
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      if (node.data.includes('BCHSRSKILLTOKEN')) matches.push(node);
    }
    for (const node of matches) {
      const fragment = document.createDocumentFragment();
      let offset = 0;
      for (const match of node.data.matchAll(tokenPattern)) {
        const skill = anchored.get(match[0]);
        if (!skill) continue;
        if (offset < match.index) fragment.append(node.data.slice(offset, match.index));
        const template = document.createElement('template');
        template.innerHTML = hsrSkillCardHtml(skill, getPlayerName());
        fragment.append(template.content);
        offset = match.index + match[0].length;
      }
      if (!offset) continue;
      if (offset < node.data.length) fragment.append(node.data.slice(offset));
      const paragraph = node.parentElement;
      if (paragraph.tagName === 'P' && paragraph.childNodes.length === 1 && fragment.childElementCount === 1 &&
        /^(?:BCHSRSKILLTOKEN[0-9a-z]+END)$/.test(node.data.trim())) paragraph.replaceWith(fragment);
      else node.replaceWith(fragment);
    }
  }

  // Hosts without formatter hooks still get cards under the matching saved reply.
  let chatNode, observer, frame;
  const signatures = new WeakMap();
  function render() {
    const active = enabled();
    const chat = getChat() || [];
    const recent = new Set();
    for (let i = chat.length - 1; i >= 0 && recent.size < 3; i--) {
      if (chat[i] && !chat[i].is_system) recent.add(i);
    }
    for (const message of chatNode.querySelectorAll('.mes[mesid]')) {
      const target = message.querySelector('.mes_text');
      if (!target) continue;
      const index = Number(message.getAttribute('mesid'));
      const entry = chat[index];
      const latest = recent.has(index);
      message.classList.toggle('bc-older-skill-message', !latest);
      const source = active && latest && !entry?.is_user && !entry?.is_system ? entry?.mes || '' : '';
      if (active && !entry?.is_user && !entry?.is_system) mountAnchors(target);
      const prior = target.querySelector(':scope > .bc-hsr-skill-fallback');
      if (target.querySelector('.bc-hsr-skill-card:not(.bc-hsr-skill-fallback .bc-hsr-skill-card)')) {
        prior?.remove();
        continue;
      }
      if (prior && signatures.get(target) === source) continue;
      prior?.remove();
      signatures.set(target, source);
      if (!source || !/BCSKILL|HSR_SKILL/i.test(source)) continue;
      const skills = readHsrSkillUses(source);
      if (!skills.length) continue;
      const cards = document.createElement('div');
      cards.className = 'bc-hsr-skill-fallback';
      cards.innerHTML = skills.map(skill => hsrSkillCardHtml(skill, getPlayerName())).join('');
      target.append(cards);
    }
  }
  return () => {
    const node = document.getElementById('chat');
    if (!node) return;
    if (node !== chatNode) {
      observer?.disconnect();
      chatNode = node;
      observer = new MutationObserver(() => {
        if (!frame) frame = requestAnimationFrame(() => { frame = 0; render(); });
      });
      observer.observe(chatNode, { childList: true, subtree: true });
    }
    if (!frame) frame = requestAnimationFrame(() => { frame = 0; render(); });
  };
}

export const hsrSkillPrompt = `[HSR skill events. Immediately after the paragraph in which a character actually uses a named skill, emit one standalone comment on its own line. Example:
<!--BCSKILL {"actor":"Dan Heng","form":"Imbibitor Lunae","path":"Destruction","element":"Imaginary","kind":"Ultimate","power":4,"name":"ชื่อสกิล","effect":"ผลที่เกิดขึ้นในฉากหนึ่งประโยค"}-->
Set power to an integer from 1 to 4 based on the actual impact of this use, including healing, shielding and control: 1 minor, 2 standard, 3 enhanced or high impact, 4 climactic or ultimate. Reassess each action independently.
Use the actor's established name in English and their actual form, even when the story and skill text are in Thai. For Trailblazers use Stelle or Caelus and their current Path as the form. For March 7th distinguish Preservation, Hunt/Swordmaster, and Evernight. Use The Herta for the real character and Herta for the puppet. Firefly in armor uses form SAM. Use English Path and element keys when known. Keep kind, name and effect in the story's language. Record completed named or important skills used by an ally, enemy, boss, or player. For a player skill use set "player":true only if the player already took that action. Skip routine attacks, proposals, explanations and out-of-character replies. Use up to eight cards per reply. Omit unused metadata rather than guessing. Keep each comment on one line, use valid JSON, and keep the story's usual required status block at the end.]`;

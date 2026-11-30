import { esc } from './core.js';
const defaultTier = { spell: 3, danmaku: 2, ability: 1, support: 2, drill: 1 };
const field = (value, limit) => typeof value === 'string' ? value.trim().replace(/\s+/g, ' ').slice(0, limit) : '';
const marker = /^[ \t]*(?:(`{3,}|~{3,})([^\r\n]*)|<!--[ \t]*TH_SKILL\b[^\r\n]*)/gim;

function skillData(payload) {
  let data;
  try { data = JSON.parse(payload); } catch { return null; }
  if (!data || typeof data !== 'object' || Array.isArray(data)) return null;
  const caster = field(data.caster, 100);
  const name = field(data.name, 120);
  if (!caster || !name) return null;
  const type = field(data.kind, 12).toLowerCase();
  const kind = Object.hasOwn(defaultTier, type) ? type : 'ability';
  const rawTier = data.tier;
  const tier = (typeof rawTier === 'number' || typeof rawTier === 'string') && /^[1-4]$/.test(String(rawTier).trim())
    ? Number(rawTier) : defaultTier[kind];
  return { caster, name, kind, tier, effect: field(data.effect, 250) };
}

function cardHtml({ caster, name, effect, kind, tier }, skin) {
  return `<div class="th-skill-card" data-th-kind="${kind}" data-th-tier="${tier}" data-th-skin="${esc(skin)}">
    <span class="th-skill-ornament" aria-hidden="true"></span>
    <span class="th-skill-sweep" aria-hidden="true"></span>
    <div class="th-skill-body">
      <b class="th-skill-name">${esc(name)}</b>
      <span class="th-skill-caster">${esc(caster)}</span>
      ${effect ? `<div class="th-skill-effect">${esc(effect)}</div>` : ''}
    </div>
  </div>`;
}

export function registerTouhouSkillCards(formatter, enabled, skin) {
  if (!formatter?.addHook || !formatter?.stage) return;
  let sequence = 0;
  let cards = new Map();
  formatter.addHook((message, context) => {
    cards = new Map();
    if (!enabled() || context.isUser || context.isSystem || context.isReasoning) return message;
    let fence = '';
    return message.replace(marker, (line, boundary, suffix) => {
      if (boundary) {
        if (!fence) fence = boundary;
        else if (boundary[0] === fence[0] && boundary.length >= fence.length && !suffix.trim()) fence = '';
        return line;
      }
      const close = line.indexOf('-->');
      if (close < 0) return ''; // Keep a streaming or interrupted marker out of the chat display.
      const rest = line.slice(close + 3);
      const json = line.slice(line.toUpperCase().indexOf('TH_SKILL') + 'TH_SKILL'.length, close).trim();
      const skill = skillData(json);
      if (!skill || fence || cards.size >= 6) return rest;
      const token = 'BCTSKILLINLINE' + (++sequence).toString(36) + 'CARD';
      cards.set(token, skill);
      return '\n\n' + token + '\n\n' + rest;
    });
  }, { stage: formatter.stage.BEFORE_REGEX });
  formatter.addHook((html) => {
    if (!cards.size) return html;
    const active = cards;
    cards = new Map();
    return html.replace(/<p>(BCTSKILLINLINE[0-9a-z]+CARD)<\/p>|(BCTSKILLINLINE[0-9a-z]+CARD)/g, (match, paragraph, bare) => {
      const skill = active.get(paragraph || bare);
      return skill ? cardHtml(skill, skin()) : match;
    });
  }, { stage: formatter.stage.AFTER_MARKDOWN });
}

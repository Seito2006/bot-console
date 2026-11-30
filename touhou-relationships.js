import { esc } from './core.js';
import { bondScore, touhouContactKey } from './touhou.js';

const relationship = value => ({
  bond: bondScore(value?.bond),
  label: [value?.type, value?.stage].map(part => String(part || '').trim()).filter(Boolean).join(' · '),
});

export function collectTouhouRelationshipChanges(previous, current, pending) {
  const before = new Map(Object.entries(previous || {}).map(([name, value]) => [touhouContactKey(name), relationship(value)]));
  for (const [name, value] of Object.entries(current || {})) {
    const key = touhouContactKey(name);
    const old = before.get(key) || relationship();
    const now = relationship(value);
    if (old.bond === now.bond && old.label === now.label) continue;
    const from = pending.get(key)?.before || old;
    if (from.bond === now.bond && from.label === now.label) pending.delete(key);
    else pending.set(key, { name, before: from, after: now });
  }
}

export function touhouRelationshipChangeHtml({ name, before, after }, portrait) {
  const delta = after.bond - before.bond;
  const badge = delta ? `<strong class="th-relation-delta ${delta > 0 ? 'up' : 'down'}">${delta > 0 ? '+' : '−'}${Math.abs(delta)}</strong>` : '';
  const status = after.label ? `<span class="th-relation-stage">${esc(after.label)}</span>` : '';
  const oldStatus = before.label && before.label !== after.label
    ? `<span class="th-relation-old">${esc(before.label)} <span aria-hidden="true">→</span> </span>` : '';
  return `<div class="th-relation-change">${portrait}
    <div class="th-relation-text"><b>${esc(name)}</b><div>${oldStatus}${status}</div>
      ${delta ? `<div class="th-bond-update"><span>Bond ${before.bond} → ${after.bond}</span>${badge}</div>` : ''}
    </div>
  </div>`;
}

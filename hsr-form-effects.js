const motifs = {
  flame: 'flame_04.png',
  shards: 'spark_07.png',
  lightning: 'trace_02.png',
  mist: 'smoke_04.png',
  halo: 'light_03.png',
  wings: 'slash_03.png',
};

export function skillArtUrl(file) {
  return new URL('./art/skill-effects/' + file, import.meta.url).href;
}

const hex = value => typeof value === 'string' && /^#[0-9a-f]{6}$/i.test(value) ? value : '';

export function formVisuals(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const phases = [];
  for (const phase of Array.isArray(raw.phases) ? raw.phases : []) {
    const type = typeof phase === 'string' ? phase : phase?.type;
    if (typeof type !== 'string' || !Object.hasOwn(motifs, type)) continue;
    phases.push({ type, color: hex(phase?.color) });
    if (phases.length === 4) break;
  }
  return { primary: hex(raw.primary), glow: hex(raw.glow), phases };
}

export function formLayers(visuals) {
  return visuals.phases.map(({ type, color }, i) => {
    const asset = skillArtUrl(motifs[type]);
    const stamp = '<div><i class="hsk-sprite"></i></div>';
    return '<div aria-hidden="true" class="hsk-phase hsk-fx-' + type + '" style="--start:' + i * 1.25 +
      's;--tone:' + (color || 'var(--hsk-light)') + ';--sprite:url(&quot;' + asset + '&quot;)">' +
      stamp + stamp + '</div>';
  }).join('');
}

export const formDirectionPrompt = 'For each completed Transformation BCSKILL include a visual object in that same event. ' +
  'Set primary (main body/palette color) and glow (emitted light color) to six-digit #RRGGBB strings. ' +
  'Supply phases, one to four objects in narrative order, each with type chosen from ' + Object.keys(motifs).join(', ') +
  ' and optional color (#RRGGBB). Use the player’s stated colors, Appearance, Ability and effect order first. Infer unspecified details from the actual scene, character, Path and element. ' +
  'For black crystalline wings shattering before blue fire spreads, for example: "visual":{"primary":"#21112E","glow":"#63D9FF","phases":[{"type":"wings","color":"#4B355E"},{"type":"shards","color":"#9178AC"},{"type":"flame","color":"#63D9FF"}]}. Choose a different combination when the scene differs.';

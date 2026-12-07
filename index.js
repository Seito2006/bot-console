import { PROFILES, pickProfile, REQUIRED_NAME, HSR_NAME, hasName } from './profiles.js';
import { computeState, parseBar, esc } from './core.js';
import { avatarCandidates as bundledAvatarCandidates, findChar as findBundledChar, detectForm, fileUrl, touhouAvatarName } from './avatars.js';
import {
  keyOf, ensurePhone, threadOf, pushMsg, totalUnread, clock, storyMinutes, formatStoryMinutes, cleanReply, cleanThought, aliasesFor,
  sceneChecker, chatSig, buildPhonePrompt, buildThoughtPrompt, phoneContextBlock, latestThoughts, thoughtFor, thoughtsPrompt,
  ensureAuto, buildAutoPrompt, parseAuto, stripNoise,
} from './phone.js';
import {
  eventsBlock, applyBar, giftBond, itemEffects, itemStatKey, itemStatName, appointPrompt, parseAppts, apptKey, whenState, buildBoardPrompt, parseBoard,
} from './features.js';
import { readTurns, syncTurnTexts, turnPrompt } from './roleplay.js';
import { readSocial, socialIntent, socialPlayerTurn, socialPrompt, socialView } from './social.js';
import { captureReplyBranch, syncReplyBranch } from './reply-branches.js';
import { premium, themeEntitled, setLicense, licenseRecords, licenseReason } from './edition.js';
import { skinById, SKINS, fontHref, uiPalette } from './skins.js';
import { themeRegex, themeVisibleCards } from './ui-theme.js';
import { API_DEFAULT, PROVIDERS, apiReady, fetchModels, chat as apiChat, buildMessages } from './api.js';
import { DEFAULT_SHOP, rewardAmount, toMoney, fmtMoney, ensureShop, catalog, localShop, newItemId, tryBuy, shopContextBlock, storyStock } from './shop.js';

import { createSyncedDoc, emptyPrefs, mergePrefs, prefValue, setPref, uploadFile, deleteFile, serverFileUrl, accountHandle } from './sync.js';
import { createProgressStore, grantActivity, accountLevel, missionExp, XP_PER_LEVEL, POINTS_PER_LEVEL } from './progress.js';
import { createUpdater } from './updates.js';
import { createBotUpdater } from './bot-update.js';
import { hsrPhoneOffers, hsrPortrait, journeyPrompt, missionFinished, readJourney, readTrailblazer } from './hsr.js';
import { hsrLocalShop, hsrStoryStock } from './hsr-shop.js';
import { HSR_SKINS, KAFKA, HIMEKO, hsrSkinById } from './hsr-skins.js';
import { redeemHimeko, himekoHome, himekoLibrary, himekoAtlas, himekoLock, himekoMessage, mountHimeko } from './hsr-himeko.js';
import { kafkaHome, kafkaIcon, kafkaLock, kafkaMessage, kafkaPlayer, mountKafkaLibrary } from './hsr-kafka.js';
import { HSR_TABS, hsrHome, hsrProfile, hsrJournal, hsrMap, hsrMissions, hsrSkillRow } from './hsr-ui.js';
import { appIcon, launcher, mountLauncher } from './hsr-launcher.js';
import { storyCards, lockCards } from './hsr-widgets.js';
import {
  TOUHOU_NAME, TOUHOU_SKINS, touhouSkinById, touhouHome, touhouGlyph, isTouhouDossier,
  touhouContactKey, bondScore, touhouLessons, touhouPrompt,
} from './touhou.js';
import { touhouLocalBoard, touhouMissionDetails, touhouPendingMissions } from './touhou-missions.js';
import { registerTouhouSkillCards } from './touhou-skills.js';
import { registerTouhouHeaders } from './touhou-headers.js';
import { hsrSkillPrompt, registerHsrSkillCards } from './hsr-skill-cards.js';
import { hsrContactName, storyMetadata } from './story-metadata.js';
import { downloadChatBackup, readChatBackup, restoreCampaign, serializeCampaign, storeChatBackup } from './chat-backup.js';
import { createHsrStoryPopups, hideRelationshipNotice, showRelationshipNotice } from './hsr-popups.js';
import { hsrTransformationPrompt, registerHsrTransformation } from './hsr-transformation.js';
import { collectTouhouRelationshipChanges, touhouRelationshipChangeHtml } from './touhou-relationships.js';

const EXT_ID = 'bot_console';
let hsrPopups, refreshHsrSkillCards, syncHsrTransformation, refreshTouhouHeaders;
const TOP_KEY = 'bc_fab_top';
const CFG_KEY = 'bc_settings';
const POS_KEY = 'bc_fab_pos';
const HI3_ICON = new URL('./icons/hi3/icon.jpg', import.meta.url).href;
const HSR_ICON = new URL('./icons/hsr/icon.jpg', import.meta.url).href;
const THEMES_URL = new URL('./themes/', import.meta.url).href;
const SKINS_CSS = new URL('./skins.css?v=2.0.1', import.meta.url).href;
const TABS = [
  { id: 'player', label: 'ผู้เล่น', icon: 'fa-user' },
  { id: 'rel', label: 'ความสัมพันธ์', icon: 'fa-heart' },
  { id: 'phone', label: 'ข้อความ', icon: 'fa-message' },
  { id: 'shop', label: 'ร้านค้า', icon: 'fa-store' },
  { id: 'mission', label: 'ภารกิจ', icon: 'fa-flag' },
  { id: 'appt', label: 'นัดหมาย', icon: 'fa-calendar-check' },
  { id: 'ui', label: 'UI', icon: 'fa-eye' },
  { id: 'settings', label: 'ตั้งค่า', icon: 'fa-gear' },
  { id: 'social', label: 'ฟีด', icon: 'fa-bullhorn' },
];

const TOUHOU_TABS = ['player', 'rel', 'phone', 'mission', 'shop', 'social', 'ui', 'settings']
  .map(id => TABS.find(tab => tab.id === id))
  .map(tab => tab.id === 'phone' ? { ...tab, label: 'แชท' } : tab);
const isTouhou = () => cur?.profile.id === 'touhou';
const appTabs = () => cur?.journey ? HSR_TABS : isTouhou() ? TOUHOU_TABS : TABS;

let tab = 'home';
let socialThread = '', socialDraft = '';
let skinPreview = null;
let hsrLocation = '';
let settingsSection = 'account';
let progressStore;
let updater;
let botUpdater;
let open = false;
let editing = null;
let imgMenu = null;
let urlFor = null;
let skillForm = null;
let relForm = null;
let regexBusy = false;
let cur = null;
let timer = null;
let panel = null;
let missionPopup = null;
let relationPopup = null;
let relationPopupTimer;
const pendingRelationshipChanges = new Map();
let fab = null;

let lastMd = null;
let lastChatKey = null;
let epoch = 0;
let phoneName = null;
let phoneDraft = {};
let phoneBusy = {};
let phoneSel = null;
let phoneForm = false;
let phoneStick = false;
let thoughtOpen = null;
let thoughtBusy = null;
let thoughtErr = null;
let missionForm = null;
let apptForm = null;
let giftFor = null;
let boardBusy = false;
let boardErr = null;
let notifyOpen = null;
let notify = null;
let notifyTimer = null;
let notifyName = null;
let notifyCount = 0;
let shopForm = null;
let shopCategory = '';
let autoBusy = false;

const sceneForce = new Map();

const ctx = () => SillyTavern.getContext();
const $ = (sel) => panel?.querySelector(sel);

function hasChat() {
  const c = ctx();
  return !!c.chatMetadata && (c.groupId || c.characterId !== undefined);
}

function getMeta() {
  if (!hasChat()) return null;
  const md = ctx().chatMetadata;
  if (!md[EXT_ID]) md[EXT_ID] = { profileId: null, manual: [], hidden: {} };
  const m = md[EXT_ID];
  if (!m.forms) m.forms = {};
  if (!m.manual) m.manual = [];
  if (!m.hidden) m.hidden = {};
  if (!m.me) m.me = {};
  if (!m.relImg) m.relImg = {};
  if (!m.customRel) m.customRel = {};
  if (!m.formMemo) m.formMemo = {};
  if (!m.thoughts) m.thoughts = {};
  if (m.thoughtsOn === undefined) m.thoughtsOn = true;
  ensurePhone(m);
  ensureAuto(m.phone, (ctx().chat || []).length);
  if (!m.mCustom) m.mCustom = {};
  if (!m.mClaimed) m.mClaimed = {};
  if (!Array.isArray(m.events)) m.events = [];
  if (!Array.isArray(m.appts)) m.appts = [];
  if (!m.apptState || typeof m.apptState !== 'object') m.apptState = {};
  if (!m.board || typeof m.board !== 'object') m.board = {};
  if (!Array.isArray(m.board.offers)) m.board.offers = [];
  if (!Array.isArray(m.board.declined)) m.board.declined = [];
  if (m.appointOn === undefined) m.appointOn = true;
  ensureShop(m);
  return m;
}

function save() {
  const c = ctx();
  const meta = c.chatMetadata?.[EXT_ID];
  if (meta) captureReplyBranch(meta);
  try {
    if (c.saveMetadataDebounced) c.saveMetadataDebounced();
    else c.saveMetadata();
  } catch (e) {
    console.warn('[Bot Console] save failed', e);
  }
}

async function saveNow() {
  const c = ctx();
  const meta = c.chatMetadata?.[EXT_ID];
  if (meta) captureReplyBranch(meta);
  try {
    if (c.saveMetadata) await c.saveMetadata();
    else if (c.saveMetadataDebounced) c.saveMetadataDebounced();
  } catch (e) {
    console.warn('[Bot Console] save failed', e);
    save();
  }
}

const toast = (kind, msg) => { try { toastr[kind](msg); } catch { } };
const formOpen = () => editing !== null || skillForm !== null || relForm !== null || urlFor !== null || phoneForm || shopForm !== null || missionForm !== null || apptForm !== null || giftFor !== null;

function visibilityState() {
  if (!hasChat()) return 'nochat';
  if (REQUIRED_NAME && extSlot().showAll !== true && ![REQUIRED_NAME, HSR_NAME, TOUHOU_NAME].some(name => hasName(ctx(), name))) return 'name';
  return 'ok';
}

function resolveProfile() {
  if (visibilityState() !== 'ok') return null;
  const c = ctx();
  const selected = pickProfile(c);
  if (selected.id === 'touhou') return selected;
  const saved = c.chatMetadata?.[EXT_ID]?.profileId;
  return PROFILES.find((p) => p.id === saved && p.id !== 'touhou') || selected;
}

function showVisibilityStatus() {
  const el = document.getElementById('bcx-vis');
  if (!el) return;
  const st = visibilityState();
  el.className = `bcx-vis ${st === 'ok' ? 'ok' : 'bad'}`;
  el.textContent = st === 'ok' ? 'ตอนนี้ปุ่มคอนโซลแสดงอยู่ในแชทนี้'
    : st === 'nochat' ? 'ยังไม่ได้เปิดแชท จึงยังไม่แสดงปุ่มคอนโซล'
      : `ปุ่มคอนโซลซ่อนอยู่ เพราะแชทนี้ไม่ได้เปิดบอท ${REQUIRED_NAME}, ${HSR_NAME} หรือ ${TOUHOU_NAME} (เปิดสวิตช์ด้านบนเพื่อแสดงในทุกแชท)`;
}

function updateVisibility() {
  if (fab) {
    fab.style.display = cur ? '' : 'none';
    fab.dataset.profile = cur?.profile.id || '';
  }
  const profile = cur?.profile.id || '';
  if (panel && panel.dataset.profile !== profile) {
    panel.dataset.profile = profile;
    applySkin();
  }
  if (!cur && open) setOpen(false);
  if (!cur) hideNotify();
  showVisibilityStatus();
}

const seenCache = new Map();
function seenForm(c, avatar) {
  const k = `${c.id}|${avatar || ''}`;
  if (!seenCache.has(k)) seenCache.set(k, detectForm(c, avatar, ctx().chat));
  return seenCache.get(k);
}

function computeConsoleState(profile, chat, meta, onReply, baseline) {
  const source = baseline ? { ...profile, defaults: baseline } : ['hsr', 'touhou'].includes(profile.id)
    ? { ...profile, defaults: { ...profile.defaults, rel: meta.customRel } }
    : profile;
  return computeState(source, chat, meta.manual, onReply);
}

function chatViewKey(c, md) {
  const chatId = md ? c.getCurrentChatId?.() ?? c.chatId : null;
  const owner = c.groupId || c.characters?.[c.characterId]?.avatar || c.characterId;
  return chatId != null && chatId !== '' ? JSON.stringify([c.groupId ? 'group' : 'character', owner, chatId]) : md;
}

function mergeHsrPhoneAliases(phone) {
  let changed = false;
  for (const [key, thread] of Object.entries(phone.threads)) {
    const name = hsrContactName(thread.name);
    const canonical = keyOf(name);
    if (canonical === key) continue;
    const target = phone.threads[canonical];
    if (!target) phone.threads[canonical] = { ...thread, name };
    else {
      const ids = new Set(target.msgs.map(message => message.id));
      target.msgs = [...target.msgs, ...thread.msgs.filter(message => !ids.has(message.id))]
        .sort((a, b) => a.at - b.at || a.ts - b.ts);
      target.unread += thread.unread || 0;
      target.updated = Math.max(target.updated || 0, thread.updated || 0);
    }
    for (const receipt of Object.values(phone.turnReceipts || {})) {
      if (keyOf(receipt.contact) === key) receipt.contact = name;
    }
    delete phone.threads[key];
    changed = true;
  }
  return changed;
}

function rebuild() {
  seenCache.clear();
  const c = ctx();
  const md = hasChat() ? c.chatMetadata : null;
  const chatKey = chatViewKey(c, md);
  const changedView = chatKey !== lastChatKey;
  lastChatKey = chatKey;
  const changedChat = md !== lastMd;
  if (changedChat || changedView) {
    if (missionPopup?.open) missionPopup.close();
    clearTouhouRelationshipPopup();
    pendingRelationshipChanges.clear();
    boardBusy = false; boardErr = null;
    lastMd = md;
    epoch++;
    phoneName = null; phoneDraft = {}; phoneBusy = {}; phoneSel = null; phoneForm = false;
    socialThread = ''; socialDraft = '';
    thoughtOpen = null; thoughtBusy = null; thoughtErr = null; sceneForce.clear();
    shopForm = null; missionForm = null; apptForm = null; giftFor = null; hideNotify();
  }
  const previous = cur?.profile.id;
  const previousHsr = !changedChat && !changedView && previous === 'hsr' ? cur : null;
  const previousRelations = previous === "touhou" && !changedChat && !changedView ? cur.state.rel || {} : null;
  const profile = resolveProfile();
  syncHsrTransformation?.();
  if (previous === 'touhou' && profile?.id !== 'touhou') {
    clearTouhouRelationshipPopup();
    pendingRelationshipChanges.clear();
  }
  if ([previous, profile?.id].some(id => id === 'hsr' || id === 'touhou') &&
      (changedView || previous !== profile?.id)) {
    skinPreview = null;
    tab = 'home'; hsrLocation = ''; editing = null; imgMenu = null; urlFor = null; skillForm = null; relForm = null;
  }
  if (!profile) {
    hsrPopups?.update(null, null);
    refreshHsrSkillCards?.();
    clearTouhouRelationshipPopup();
    pendingRelationshipChanges.clear();
    cur = null;
    applyUi();
    applyBlock();
    applyPhoneCtx();
    updateBadges();
    updateVisibility();
    syncTouhouMissionPopup();
    return;
  }
  let meta = getMeta();
  const chat = storyChat(c);
  const branch = ['hi3', 'hsr', 'touhou'].includes(profile.id)
    ? syncReplyBranch(meta, chat, c.chat || []) : {};
  if (branch.rewound) {
    epoch++;
    phoneName = null; phoneDraft = {}; phoneBusy = {}; phoneSel = null; phoneForm = false;
    socialThread = ''; socialDraft = ''; relForm = null; missionForm = null; imgMenu = null; giftFor = null;
    thoughtOpen = null; thoughtBusy = null; thoughtErr = null; sceneForce.clear();
    boardBusy = false; boardErr = null;
    hideNotify();
    clearTouhouRelationshipPopup();
    pendingRelationshipChanges.clear();
    if (missionPopup?.open) missionPopup.close();
  }
  meta = getMeta();
  const hsr = profile.id === 'hsr';
  const listingLocations = [];
  const replyStamps = new Map();
  const onReply = (message, turn) => {
    replyStamps.set(message, storyStamp(turn.player || {}));
    if (hsr) {
      const offers = hsrPhoneOffers(message.mes || '');
      if (offers) listingLocations.push([turn.player?.location, offers]);
    } else if (profile.id === 'hi3' && message.mes?.includes('BCSHOP')) {
      listingLocations.push([message, turn.player?.location]);
    }
  };
  const baseline = restoreCampaign(meta.campaign);
  const turns = campaignChat(chat, meta);
  const state = computeConsoleState(profile, turns, meta, onReply, baseline?.state);
  cur = { profile, state, baseline, stock: hsr ? hsrStoryStock(listingLocations, baseline?.stock) : storyStock(listingLocations, baseline?.stock) };
  if (hsr) cur.journey = readJourney(turns, baseline?.journey);
  mergeCustomRel(cur.state, meta);
  mergeCustomMission(cur.state, meta);
  if (isTouhou() && previousRelations && !branch.rewound) collectTouhouRelationshipChanges(previousRelations, cur.state.rel, pendingRelationshipChanges);
  awardActivity();
  recoverRecentPoints(c, meta);
  cur.bag = readTurns(turns, meta.shop, shopCatalog(profile, meta.shop), { replyStamps, baseline: baseline?.bag });
  cur.feed = readSocial(turns, replyStamps, baseline?.feed);
  cur.socialStamps = replyStamps;
  if (giftFor && !(cur.bag.inv[giftFor] > 0)) giftFor = null;
  const contacts = [...Object.keys(cur.state.rel || {}), ...Object.values(meta.phone.threads).map(th => th.name)];
  const migrated = hsr && mergeHsrPhoneAliases(meta.phone);
  const changed = syncTurnTexts(meta.phone, cur.bag.messages, {
    contact: name => hsr ? hsrContactName(name) :
      contacts.find(n => keyOf(n) === keyOf(name)) || contacts.find(n => sameName(n, name)) || name,
    visible: phoneVisible,
    stamp: storyStamp(),
    incoming: (name, event) => {
      if (!changedChat && !branch.rewound && !open && event.at === chat.length) showNotify(name, event.text);
    },
  });
  if (changed || migrated || branch.dirty) save();
  try { rememberForms(); } catch (e) { console.warn('[Bot Console] form memory failed', e); }
  try { pruneEvents(); cur.appts = collectAppts(); checkAppts(); } catch (e) { console.warn('[Bot Console] appointments failed', e); }
  applyUi();
  applyBlock();
  applyPhoneCtx();
  updateBadges();
  updateVisibility();
  syncTouhouMissionPopup();
  showTouhouRelationshipChanges();
  hsrPopups?.update(branch.rewound ? null : previousHsr, hsr ? cur : null);
  refreshHsrSkillCards?.();
  refreshTouhouHeaders?.();
}

function mergeCustomMission(state, meta) {
  const ms = state.mission || (state.mission = {});
  if (isTouhou()) {
    for (const id of Object.keys(ms)) {
      if (id.startsWith('u-') && !Object.hasOwn(meta.mCustom, id)) delete ms[id];
    }
  }
  for (const [id, c] of Object.entries(meta.mCustom || {})) {
    ms[id] = {
      title: c.title, rank: c.rank, objective: c.objective, reward: c.reward, log: c.log, giver: c.giver,
      ...(isTouhou() && c.location ? { location: c.location } : {}),
      status: c.status || '', progress: Number(c.max) > 0 ? `${Number(c.cur) || 0}/${Number(c.max)}` : '',
      ...(isTouhou() ? ms[id] : {}),
      custom: true,
    };
  }
}

function mergeCustomRel(state, meta) {
  const rel = state.rel || (state.rel = {});
  for (const [name, base] of Object.entries(meta.customRel || {})) {
    const normalize = isTouhou() ? touhouContactKey : keyOf;
    const hit = Object.keys(rel).find(k => normalize(k) === normalize(name));
    if (hit) rel[hit] = { ...base, ...rel[hit], custom: true, ckey: name };
    else rel[name] = { ...base, custom: true, ckey: name };
  }
}

function refresh() {
  clearTimeout(timer);
  timer = setTimeout(() => {
    try {
      rebuild();
      if (open && !formOpen()) render();
    } catch (e) {
      console.error('[Bot Console] refresh failed', e);
      if (open && panel) $('#bc-body').innerHTML = empty(`เกิดข้อผิดพลาด<br><code>${esc(e?.message || e)}</code>`);
    }
  }, 120);
}

function applyUi() {
  [...document.body.classList]
    .filter((c) => c.startsWith('bc-hide-'))
    .forEach((c) => document.body.classList.remove(c));

  let style = document.getElementById('bc-ui-style');
  if (!style) {
    style = document.createElement('style');
    style.id = 'bc-ui-style';
    document.head.appendChild(style);
  }
  if (!cur) {
    style.textContent = '';
    return;
  }
  const meta = getMeta();
  style.textContent = (cur.profile.uiToggles || [])
    .map((t) => `body.bc-hide-${t.key} ${t.selector}{display:none!important}`)
    .join('\n');
  for (const t of cur.profile.uiToggles || []) {
    if (meta.hidden[t.key]) document.body.classList.add(`bc-hide-${t.key}`);
  }
}

function getPersonaAvatarUrl() {
  const c = ctx();
  const full = (file) => `User Avatars/${encodeURIComponent(file)}`;
  try {
    const file =
      document.querySelector('#user_avatar_block .avatar-container.selected')?.getAttribute('imgfile') ||
      c.userAvatar ||
      c.user_avatar ||
      window.user_avatar;
    if (file && typeof file === 'string') return full(file);
  } catch { }
  try {
    const chat = c.chat || [];
    for (let i = chat.length - 1; i >= 0; i--) {
      if (chat[i]?.is_user && chat[i].force_avatar) return chat[i].force_avatar;
    }
    const img = document.querySelector('#chat .mes[is_user="true"] .avatar img');
    if (img?.getAttribute('src')) return img.getAttribute('src');
  } catch { }
  return '';
}

const avatarPack = () => cur?.profile.id === 'hsr' ? 'hsr' : isTouhou() ? 'th-project' : 'hi3';
const findChar = (name) => findBundledChar(name, avatarPack());
const avatarCandidates = (name, avatar) => {
  if (!isTouhou()) return bundledAvatarCandidates(name, avatar, avatarPack());
  const portraitName = touhouAvatarName(touhouContactKey(name));
  const bundled = portraitName ? fileUrl(portraitName + '.jpg', 'th-project') : '';
  return [bundled, ...bundledAvatarCandidates('', avatar, 'th-project')].filter(Boolean);
};

function formFor(name, r) {
  const c = findChar(name);
  if (!c) return null;
  const meta = getMeta();
  const byFile = (file) => c.forms.find((f) => f.file === file);
  const manual = byFile(meta?.forms?.[c.id]);
  if (manual) return { c, form: manual, source: 'manual' };
  const seen = seenForm(c, r?.avatar);
  if (seen) return { c, form: seen, source: 'auto' };
  const memo = byFile(meta?.formMemo?.[c.id]);
  if (memo) return { c, form: memo, source: 'memo' };
  return { c, form: c.forms[0], source: 'default' };
}

function rememberForms() {
  const meta = getMeta();
  if (!meta || !cur) return;
  let changed = false;
  for (const [name, r] of Object.entries(cur.state.rel || {})) {
    const c = findChar(name);
    if (!c) continue;
    const seen = seenForm(c, r?.avatar);
    if (seen && meta.formMemo[c.id] !== seen.file) { meta.formMemo[c.id] = seen.file; changed = true; }
  }
  if (changed) save();
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const isTouch = () => !!window.matchMedia?.('(pointer: coarse)').matches;
const lastOf = (a) => (a && a.length ? a[a.length - 1] : undefined);

function userName() {
  return getMeta()?.me?.name || cur?.state?.player?.name || ctx().name1 || 'Player';
}

function relOf(name) {
  const rel = cur?.state?.rel || {};
  const normalize = isTouhou() ? touhouContactKey : keyOf;
  const id = normalize(name);
  const hit = Object.keys(rel).find(key => normalize(key) === id);
  return hit ? rel[hit] : null;
}

function portraitCands(name, r, fs = formFor(name, r)) {
  const mine = relImgFor(name);
  if (mine) return [mine];
  return fs ? [fileUrl(fs.form.file), ...avatarCandidates(name, '')] : avatarCandidates(name, characterAvatar(name, r));
}

const characterAvatar = (name, r) => r?.avatar || (cur?.journey ? hsrPortrait(cur.state, name) : '');

function avatarCircle(name, r, cls = '') {
  const list = portraitCands(name, r).filter(Boolean);
  const img = list.length
    ? `<img class="bc-rimg" src="${esc(list[0])}" ${list.length > 1 ? `data-c="${esc(JSON.stringify(list))}" ` : ''}data-i="0" alt="">`
    : '';
  return `<span class="bcp-av ${cls}">${esc(firstChar(name).toUpperCase())}${img}</span>`;
}

function storyStamp(player = cur?.state?.player || {}) {
  const minutes = storyMinutes(player.time);
  return { sd: String(player.date ?? ''), st: minutes === null ? '' : formatStoryMinutes(minutes) };
}

function hereStatus(name) {
  const c = ctx();
  const key = keyOf(name);
  if (sceneForce.get(key) === chatSig(c.chat)) return { here: true, via: 'force' };
  if (!cur) return { here: false, via: 'none' };
  if (isTouhou() && cur.state.touhouPresent) {
    return { here: cur.state.touhouPresent.some(n => touhouContactKey(n) === touhouContactKey(name)), via: 'hud' };
  }
  if (thoughtOf(name)) return { here: true, via: 'thought' };
  if (!cur.scene) cur.scene = sceneChecker(cur.state.player, c.chat || []);
  return cur.scene(aliasesFor(name, findChar(name)?.mentions));
}

function thoughtOf(name) {
  if (!cur) return '';
  if (cur.bct === undefined) cur.bct = campaignThoughts();
  if (!cur.bct) return '';
  if (cur.journey) {
    const target = keyOf(hsrContactName(name));
    return Object.entries(cur.bct.map).find(([speaker]) => keyOf(hsrContactName(speaker)) === target)?.[1] || '';
  }
  return thoughtFor(cur.bct.map, name, findChar(name)?.mentions);
}

function applyThoughtPrompt(off = false) {
  const c = ctx();
  if (typeof c.setExtensionPrompt !== 'function') return;
  const text = cur && !off && getMeta()?.thoughtsOn !== false ? thoughtsPrompt(userName()) : '';
  try {
    const types = c.extension_prompt_types || {};
    const roles = c.extension_prompt_roles || {};
    c.setExtensionPrompt(`${EXT_ID}_thoughts`, text, types.IN_CHAT ?? 1, 0, false, roles.SYSTEM ?? 0);
  } catch (e) {
    console.warn('[Bot Console] thoughts prompt failed', e);
  }
}

function addEvent(text) {
  const m = getMeta();
  m.events.push({ id: newItemId(), text, at: (ctx().chat || []).length });
  if (m.events.length > 8) m.events.splice(0, m.events.length - 8);
}

function pruneEvents() {
  const m = getMeta();
  const keep = m.events.filter((e) => !storyChat().slice(e.at).some((x) => x && !x.is_user && !x.is_system));
  if (keep.length !== m.events.length) { m.events = keep; save(); }
}

function applyEventsCtx(off = false) {
  const c = ctx();
  if (typeof c.setExtensionPrompt !== 'function') return;
  const text = cur && !off ? eventsBlock(getMeta()?.events, userName()) : '';
  try {
    const types = c.extension_prompt_types || {};
    const roles = c.extension_prompt_roles || {};
    c.setExtensionPrompt(`${EXT_ID}_events`, text, types.IN_CHAT ?? 1, 4, false, roles.SYSTEM ?? 0);
  } catch (e) {
    console.warn('[Bot Console] events prompt failed', e);
  }
}

function applyApptPrompt(off = false) {
  const c = ctx();
  if (typeof c.setExtensionPrompt !== 'function') return;
  const text = cur && !off && getMeta()?.appointOn !== false ? appointPrompt(userName()) : '';
  try {
    const types = c.extension_prompt_types || {};
    const roles = c.extension_prompt_roles || {};
    c.setExtensionPrompt(`${EXT_ID}_appt`, text, types.IN_CHAT ?? 1, 0, false, roles.SYSTEM ?? 0);
  } catch (e) {
    console.warn('[Bot Console] appointment prompt failed', e);
  }
}

function applyShopCtx(off = false) {
  const c = ctx();
  if (typeof c.setExtensionPrompt !== 'function') return;
  let text = '';
  if (cur && !off) {
    const sh = getMeta()?.shop;
    if (sh) {
      const input = storyChat(c);
      const bag = input.at(-1)?.extra?.bcBagTurn
        ? readTurns(campaignChat(input, getMeta()), sh, shopCatalog(cur.profile, sh), { beforeReply: true, baseline: cur.baseline?.bag }) : cur.bag;
      text = shopContextBlock({ balance: balanceOf(), currency: shopCfg().currency, ...bag, user: userName(), stock: shopShelf(sh).items, storyShop: cur.profile.id === 'hi3' });
    }
  }
  try {
    const types = c.extension_prompt_types || {};
    const roles = c.extension_prompt_roles || {};
    c.setExtensionPrompt(`${EXT_ID}_shop`, text, types.IN_CHAT ?? 1, 3, false, roles.SYSTEM ?? 0);
  } catch (e) {
    console.warn('[Bot Console] shop context failed', e);
  }
}

let memMod = null;
let memReady = false;
let memMissing = false;
let memSig = '';
let memText = '';
const memOn = () => premium() && memReady && extSlot().mem !== false;

async function initMemory() {
  if (!premium() || memReady) return;
  try {
    const c = ctx();
    const et = c.eventTypes || c.event_types || {};
    if (!et.CHAT_COMPLETION_PROMPT_READY || !c.eventSource) return;
    memMod = await import('./memory.js');
    c.eventSource.on(et.CHAT_COMPLETION_PROMPT_READY, (data) => {
      try {
        if (cur && memOn() && data && Array.isArray(data.chat)) memMod.stripPrompt(data.chat);
      } catch (e) {
        console.warn('[Bot Console] memory strip failed', e);
      }
    });
    memReady = true;
    applyPhoneCtx();
  } catch (e) {
    memMissing = /memory\.js|module|import|fetch/i.test(String(e?.message || e));
    console.warn('[Bot Console] memory unavailable', e);
  }
}

function applyMemoryCtx(off = false) {
  const c = ctx();
  if (typeof c.setExtensionPrompt !== 'function') return;
  let text = '';
  if (cur && !off && memOn() && memMod) {
    const chat = storyChat(c);
    const last = String(chat[chat.length - 1]?.mes || '');
    const sig = `${chat.length}|${last.length}|${last.slice(-80)}`;
    if (sig !== memSig) {
      const texts = chat.filter((m) => m && !m.is_user && !m.is_system).map((m) => String(m.mes || ''));
      memText = memMod.memoryBlock(memMod.collectTracker(texts));
      memSig = sig;
    }
    text = memText;
  }
  try {
    const types = c.extension_prompt_types || {};
    const roles = c.extension_prompt_roles || {};
    c.setExtensionPrompt(`${EXT_ID}_memory`, text, types.IN_CHAT ?? 1, 1, false, roles.SYSTEM ?? 0);
  } catch (e) {
    console.warn('[Bot Console] memory prompt failed', e);
  }
}

let generationType = '';
let pendingReply = null;
let ambientPost = false;

function storyChat(c = ctx()) {
  const chat = c.chat || [];
  return pendingReply && pendingReply.metadata === c.chatMetadata ? chat.slice(0, pendingReply.index) : chat;
}

function campaignChat(chat, meta) {
  const start = meta?.campaign?.start;
  return start ? chat.map((message, index) => index < start ? null : message) : chat;
}

function campaignThoughts() {
  const turns = campaignChat(storyChat(), getMeta());
  return latestThoughts(turns) || (turns.some(message => message && !message.is_user && !message.is_system) ? null : cur.baseline?.thoughts || null);
}
let quietTasks = 0;

function applyTurnPrompt(off) {
  const c = ctx();
  const enabled = cur && !off && !['quiet', 'impersonate'].includes(generationType);
  const chat = storyChat(c);
  const latest = chat.findLast(message => message && !message.is_system);
  const playerText = latest?.is_user && !latest.is_system ? latest.mes : '';
  const extra = [];
  if (enabled && socialEnabled()) {
    extra.push(socialPrompt(readSocial(campaignChat(chat, getMeta()), cur.socialStamps, cur.baseline?.feed), ambientPost, socialIntent(playerText)));
    const phone = getMeta()?.phone?.auto;
    if (phone?.on) {
      const interval = Math.max(1, Number(phone.every) || 3);
      const replies = chat.slice(Math.min(phone.lastLen || 0, chat.length)).filter(m => m && !m.is_user && !m.is_system).length;
      if ((replies + 1) % interval === 0) {
        extra.push('If appropriate in this scene, a known character may send up to one brief private text. Write it in this same reply and log it once as an incoming BCTURN text. Skip if it would interrupt the scene or no suitable character is known.');
      }
    }
  }
  const prompt = enabled ? [turnPrompt(userName(), playerText), ...extra].join('\n\n') : '';
  c.setExtensionPrompt?.(EXT_ID + '_turn', prompt,
    c.extension_prompt_types?.IN_CHAT ?? 1, 0, false, c.extension_prompt_roles?.SYSTEM ?? 0);
}

function applyJourneyPrompt(off = false) {
  const c = ctx();
  const chat = storyChat(c);
  const enabled = cur?.journey && !off && !['quiet', 'impersonate'].includes(generationType);
  c.setExtensionPrompt?.(EXT_ID + '_hsr_journey', enabled ?
    [journeyPrompt(cur.journey, cur.state.rel, readTrailblazer(chat, cur.baseline?.trailblazer)), hsrSkillPrompt, hsrTransformationPrompt,
      'End each in-character reply with a complete <Hsr_Status> JSON block after all hidden comments. Carry forward known values for name, title, condition, path, outfit and held_item; hp and stamina use numeric current/max objects. Omit unknown values. Emit protocol tags and HTML comments directly, without Markdown fences or backslashes. Use established contact names in protocol fields even when localizing narration.'].join('\n\n') : '',
    c.extension_prompt_types?.IN_CHAT ?? 1, 1, false, c.extension_prompt_roles?.SYSTEM ?? 0);
}

function applyTouhouPrompt(off = false) {
  const c = ctx();
  const enabled = isTouhou() && !off && !['quiet', 'impersonate'].includes(generationType);
  const state = cur?.state;
  const meta = enabled ? getMeta() : null;
  const text = enabled ? touhouPrompt(meta.touhouLessons, state.rel, state.mission, state.touhouMissionOffers, meta.touhouMissionChoices, state.player) : '';
  c.setExtensionPrompt?.(EXT_ID + '_touhou', text,
    c.extension_prompt_types?.IN_CHAT ?? 1, 1, false, c.extension_prompt_roles?.SYSTEM ?? 0);
}

function applyPhoneCtx(off = false) {
  off ||= quietTasks > 0;
  applyTurnPrompt(off);
  applyJourneyPrompt(off);
  applyTouhouPrompt(off);
  applyMemoryCtx(off);
  applyThoughtPrompt(off);
  applyShopCtx(off);
  applyEventsCtx(off);
  applyApptPrompt(off);
  const c = ctx();
  if (typeof c.setExtensionPrompt !== 'function') return;
  let text = '';
  if (cur && !off) {
    const ph = getMeta()?.phone;
    if (ph && ph.share !== false) text = phoneContextBlock(ph, userName());
  }
  try {
    const types = c.extension_prompt_types || {};
    const roles = c.extension_prompt_roles || {};
    c.setExtensionPrompt(`${EXT_ID}_phone`, text, types.IN_CHAT ?? 1, 2, false, roles.SYSTEM ?? 0);
  } catch (e) {
    console.warn('[Bot Console] phone context failed', e);
  }
}

async function withoutPhoneCtx(fn) {
  if (apiOn()) return fn();
  quietTasks++;
  applyPhoneCtx(true);
  try {
    return await fn();
  } finally {
    quietTasks--;
    if (!quietTasks && generationType === "quiet") generationType = "";
    applyPhoneCtx();
  }
}

const GEN_TIMEOUT = 150000;
let abortGen = null;

async function quiet(prompt) {
  if (apiOn()) return apiQuiet(prompt);
  const c = ctx();
  const fn = c.generateQuietPrompt;
  if (typeof fn !== 'function') throw new Error('SillyTavern เวอร์ชันนี้ไม่มี generateQuietPrompt (ลองอัปเดต ST)');
  const objStyle = /quietPrompt/.test(Function.prototype.toString.call(fn));
  const run = Promise.resolve(objStyle ? fn({ quietPrompt: prompt, quietToLoud: false, skipWIAN: false }) : fn(prompt, false, false));
  run.catch(() => {});
  let timer;
  const guard = new Promise((_, rej) => {
    timer = setTimeout(() => rej(new Error('โมเดลใช้เวลานานเกิน 2 นาที จึงหยุดรอ')), GEN_TIMEOUT);
    abortGen = () => rej(Object.assign(new Error('ยกเลิกแล้ว'), { cancelled: true }));
  });
  try {
    return String((await Promise.race([run, guard])) ?? '');
  } catch (e) {
    try { c.stopGeneration?.(); } catch { }
    throw e;
  } finally {
    clearTimeout(timer);
    abortGen = null;
  }
}

function cancelGen() {
  if (abortGen) abortGen();
}

function updateBadges() {
  const n = cur ? totalUnread(getMeta()?.phone) : 0;
  const txt = n > 99 ? '99+' : String(n);
  if (fab) {
    if (n) fab.dataset.unread = txt;
    else delete fab.dataset.unread;
  }
  const b = panel?.querySelector('.bc-badge');
  if (b) {
    b.hidden = !n;
    b.textContent = txt;
  }
}

function thoughtHtml(name) {
  const key = keyOf(name);
  const meta = getMeta();
  const sc = hereStatus(name);
  const n = esc(name);
  const card = (inner, extra = '') => `<div class="bc-thought"><i class="fa-solid fa-brain"></i><div class="bc-tbody">${inner}${extra}</div></div>`;
  if (!sc.here) {
    return `<div class="bc-thought off"><i class="fa-solid fa-eye-slash"></i><div class="bc-tbody"><b>${n} ไม่ได้อยู่ในฉากตอนนี้</b>
      <div class="bc-btns"><button class="bc-btn ghost sm" data-act="thoughtForce" data-name="${n}">ที่จริงเขาอยู่ในฉาก</button></div></div></div>`;
  }
  const stamp = (th) => {
    const when = [th?.sd, th?.st].filter(Boolean).join(' ');
    return when ? `<span class="bc-chip">${esc(when)}</span>` : '';
  };
  const text = (t) => `<div class="bc-ttext">${esc(t).replace(/\n/g, '<br>')}</div>`;
  const bot = thoughtOf(name);
  if (bot) {
    const p = cur.state.player || {};
    return card(`<div class="bc-line"><b>ความคิดในใจ</b>${stamp({ sd: p.date, st: p.time })}</div>${text(bot)}`);
  }
  if (thoughtBusy === key) {
    return card(`<b>กำลังอ่านความคิดของ ${n}…</b>`, '<div class="bc-btns"><button class="bc-btn ghost sm" data-act="genCancel">ยกเลิก</button></div>');
  }
  if (thoughtErr && thoughtErr.key === key) {
    return `<div class="bc-thought off"><i class="fa-solid fa-triangle-exclamation"></i><div class="bc-tbody"><b>อ่านไม่สำเร็จ</b>
      <div class="bc-dim">${esc(thoughtErr.msg)}</div>
      <div class="bc-btns"><button class="bc-btn sm" data-act="thoughtRegen" data-name="${n}">ลองใหม่</button></div></div></div>`;
  }
  const th = meta.thoughts[key];
  if (th) {
    const stale = th.sig !== chatSig(ctx().chat);
    return card(`<div class="bc-line"><b>ความคิดในใจ (ตีความเอง)</b>${stamp(th)}</div>${text(th.text)}`,
      `<div class="bc-btns"><button class="bc-btn ghost sm" data-act="thoughtRegen" data-name="${n}"><i class="fa-solid fa-rotate-right"></i>${stale ? 'อ่านใหม่ตอนนี้' : 'คิดใหม่'}</button></div>`);
  }
  return card(`<b>ข้อความล่าสุดของบอทไม่มีความคิดของ ${n}</b>`,
    `<div class="bc-btns"><button class="bc-btn sm" data-act="thoughtRegen" data-name="${n}">ให้ตีความตอนนี้</button></div>`);
}

function rerenderRel() {
  if (open && tab === 'rel' && !formOpen()) render();
}

function toggleThought(name) {
  thoughtOpen = thoughtOpen === name ? null : name;
  thoughtErr = null;
  render();
}

async function genThought(name) {
  const meta = getMeta();
  const key = keyOf(name);
  if (!meta || !cur || thoughtBusy) return;
  if (mainBusy()) { toast('warning', 'รอให้บอทตอบจบก่อน'); return; }
  const md = ctx().chatMetadata;
  const ep = epoch;
  const user = userName();
  thoughtBusy = key;
  thoughtErr = null;
  rerenderRel();
  try {
    const msgs = threadOf(meta.phone, name)?.msgs || [];
    const prompt = buildThoughtPrompt({ user, char: name, player: cur.state.player, here: true, msgs });
    const raw = await withoutPhoneCtx(() => quiet(prompt));
    const text = cleanThought(raw, { char: name, user, aliases: aliasesFor(name, findChar(name)?.mentions) });
    if (!text) throw new Error('โมเดลส่งข้อความว่างกลับมา');
    if (ctx().chatMetadata !== md || ep !== epoch) return;
    meta.thoughts[key] = { sig: chatSig(ctx().chat), text, ...storyStamp() };
    saveNow();
  } catch (e) {
    console.warn('[Bot Console] thought failed', e);
    if (ep === epoch && !e?.cancelled) thoughtErr = { key, msg: String(e?.message || e) };
  } finally {
    if (ep === epoch) {
      thoughtBusy = null;
      rerenderRel();
    }
  }
}

const phoneVisible = (key) => open && !panel?.classList.contains('hsr-locked') && tab === 'phone' && !!phoneName && keyOf(phoneName) === key;

function sizeTa(ta) {
  ta.style.height = 'auto';
  ta.style.height = `${Math.min(ta.scrollHeight, 110)}px`;
}

function phoneRefresh() {
  if (open && hsrSkinById(activeSkin()) && (phoneLocked || tab === 'home')) {
    if (!panel.querySelector('.rail-launcher.arranging')) render();
    return;
  }
  if (!open || tab !== 'phone' || !panel) return;
  if (phoneName) updateThread();
  else if (!formOpen()) render();
}

function updateThread(toBottom = true) {
  if (!open || tab !== 'phone' || !phoneName || !panel) return;
  const box = $('.bcp-msgs');
  if (!box) { render(); return; }
  const key = keyOf(phoneName);
  const near = box.scrollHeight - box.scrollTop - box.clientHeight < 90;
  box.innerHTML = msgsHtml(threadOf(getMeta().phone, phoneName), key);
  if (toBottom || near) box.scrollTop = box.scrollHeight;
  const send = $('.bcp-send');
  if (send) {
    send.classList.toggle('busy', !!phoneBusy[key]);
    send.disabled = !!phoneBusy[key];
  }
}

async function deliver(meta, th, name, parts, md, ep) {
  const key = keyOf(name);
  for (let i = 0; i < parts.length; i++) {
    if (ctx().chatMetadata !== md || ep !== epoch) return false;
    if (i) await sleep(Math.min(1600, 450 + parts[i].length * 20));
    if (ctx().chatMetadata !== md || ep !== epoch) return false;
    pushMsg(meta.phone, name, { from: 'them', text: parts[i], ...storyStamp(), at: (ctx().chat || []).length });
    th.unread = phoneVisible(key) ? 0 : (th.unread || 0) + 1;
    save();
    updateBadges();
    phoneRefresh();
  }
  return true;
}

async function requestReply(name, mode, note = '') {
  const meta = getMeta();
  const key = keyOf(name);
  if (!meta || !cur || phoneBusy[key]) return;
  if (mainBusy()) { toast('warning', 'รอให้บอทตอบจบก่อน'); return; }
  const md = ctx().chatMetadata;
  const ep = epoch;
  const user = userName();
  const th = threadOf(meta.phone, name, true);
  const char = th.name || name;
  phoneBusy[key] = true;
  phoneRefresh();
  try {
    const prompt = buildPhonePrompt({ user, char, player: cur.state.player, here: hereStatus(name).here, msgs: th.msgs, mode, note });
    const raw = await withoutPhoneCtx(() => quiet(prompt));
    const parts = cleanReply(raw, { char, user, aliases: aliasesFor(name, findChar(name)?.mentions) });
    if (!parts.length) throw new Error('โมเดลส่งข้อความว่างกลับมา');
    const done = await deliver(meta, th, name, parts, md, ep);
    if (done && mode === 'gift' && !phoneVisible(key)) {
      try { toastr.info(parts[parts.length - 1].replace(/\s+/g, ' ').slice(0, 90), `${char} ตอบเรื่องของขวัญ`, { timeOut: 9000 }); } catch { }
    }
  } catch (e) {
    console.warn('[Bot Console] phone reply failed', e);
    if (ep === epoch && !e?.cancelled) toast('error', `ตัวละครยังไม่ตอบ: ${e?.message || e}`);
  } finally {
    if (ep === epoch) {
      phoneBusy[key] = false;
      applyPhoneCtx();
      saveNow();
      phoneRefresh();
    }
  }
}

async function phoneSend() {
  const meta = getMeta();
  if (!meta || !phoneName) return;
  const key = keyOf(phoneName);
  if (phoneBusy[key]) return;
  const ta = $('.bcp-ta');
  const text = (ta ? ta.value : phoneDraft[key] || '').trim();
  const th = threadOf(meta.phone, phoneName, true);
  const lastMine = lastOf(th.msgs)?.from === 'me';
  if (!text && !lastMine) return;
  if (text) {
    pushMsg(meta.phone, phoneName, { from: 'me', text, ...storyStamp(), at: (ctx().chat || []).length });
    phoneDraft[key] = '';
    if (ta) { ta.value = ''; sizeTa(ta); }
    save();
    applyPhoneCtx();
    updateThread();
  }
  await requestReply(phoneName, 'reply');
}

function phoneRegen() {
  const meta = getMeta();
  if (!meta || !phoneName || phoneBusy[keyOf(phoneName)]) return;
  const th = threadOf(meta.phone, phoneName);
  if (!th || !th.msgs.length) return;
  while (th.msgs.length && lastOf(th.msgs).from === 'them') th.msgs.pop();
  save();
  applyPhoneCtx();
  updateThread();
  requestReply(phoneName, th.msgs.length ? 'reply' : 'initiate');
}

function mountNotify() {
  notify = document.createElement('div');
  notify.id = 'bc-notify';
  notify.hidden = true;
  document.body.appendChild(notify);
  notify.addEventListener('click', (e) => {
    if (e.target.closest('[data-x]')) { hideNotify(); return; }
    const n = notifyName;
    const fn = notifyOpen;
    hideNotify();
    if (fn) fn();
    else if (n) openThread(n);
  });
  notify.addEventListener('error', (e) => {
    const img = e.target;
    if (!img?.classList?.contains('bc-rimg')) return;
    let list = [];
    try { list = JSON.parse(img.dataset.c || '[]'); } catch { }
    const next = Number(img.dataset.i || 0) + 1;
    if (next < list.length) { img.dataset.i = String(next); img.src = list[next]; }
    else img.remove();
  }, true);
}

function hideNotify() {
  clearTimeout(notifyTimer);
  notifyName = null;
  notifyOpen = null;
  notifyCount = 0;
  if (notify) notify.hidden = true;
}

function placeNotify() {
  if (!notify || !fab) return;
  const r = fab.getBoundingClientRect();
  const W = window.innerWidth;
  const H = window.innerHeight;
  const right = r.left + r.width / 2 > W / 2;
  const room = right ? r.left - 12 : W - r.right - 12;
  notify.style.top = `${Math.round(clampN(r.top + r.height / 2 - 31, 8, H - 80))}px`;
  notify.style.maxWidth = `${Math.round(Math.min(310, Math.max(180, room)))}px`;
  if (right) { notify.style.right = `${Math.round(W - r.left + 8)}px`; notify.style.left = 'auto'; }
  else { notify.style.left = `${Math.round(r.right + 8)}px`; notify.style.right = 'auto'; }
  notify.classList.toggle('right', right);
}

function showNotify(name, text, count = 1, opts = {}) {
  if (!notify || !fab || !cur) return;
  const same = notifyName && keyOf(notifyName) === keyOf(name);
  notifyCount = same ? notifyCount + count : count;
  notifyName = name;
  notifyOpen = opts.open || null;
  const msg = String(text || '').replace(/\s+/g, ' ').trim().slice(0, 120);
  notify.innerHTML = `${opts.icon ? `<span class="bcp-av"><i class="fa-solid ${esc(opts.icon)}"></i></span>` : avatarCircle(name, relOf(name), 'here')}<div class="bcn-body"><b>${esc(opts.label || name)}</b><span>${esc(msg)}</span></div>${notifyCount > 1 ? `<em class="bcn-n">${notifyCount > 9 ? '9+' : notifyCount}</em>` : ''}<button class="bcn-x" data-x aria-label="ปิด"><i class="fa-solid fa-xmark"></i></button>`;
  placeNotify();
  notify.hidden = false;
  notify.classList.remove('pop');
  void notify.offsetWidth;
  notify.classList.add('pop');
  clearTimeout(notifyTimer);
  notifyTimer = setTimeout(hideNotify, 9000);
}

function autoCands() {
  const meta = getMeta();
  const chat = ctx().chat || [];
  const map = new Map();
  for (const [n, r] of Object.entries(cur.state.rel || {})) map.set(keyOf(n), { name: n, r });
  for (const [k, th] of Object.entries(meta.phone.threads)) if (!map.has(k) && th.msgs.length) map.set(k, { name: th.name, r: null });
  return [...map.values()].map(({ name, r }) => {
    const th = threadOf(meta.phone, name);
    const last = lastOf(th?.msgs);
    return {
      name,
      type: [r?.type, r?.stage].map((x) => String(x ?? '').trim()).filter(Boolean).join(' / '),
      bond: Number(r?.bond) || 0,
      max: Number(r?.max) || Number(cur.profile.bondMax) || 100,
      here: hereStatus(name).here,
      last: last ? { from: last.from, text: last.text, when: [last.sd, last.st].filter(Boolean).join(' ') } : null,
      waiting: last?.from === 'them',
      gap: last ? Math.max(0, chat.length - (last.at || 0)) : null,
    };
  });
}

const sameName = (cand, said) => {
  if (keyOf(cand) === keyOf(said)) return true;
  const a = aliasesFor(cand, findChar(cand)?.mentions);
  return aliasesFor(said).some((x) => a.includes(x));
};

function openTab(id) {
  hideNotify();
  if (!open) setOpen(true);
  tab = id;
  editing = null; missionForm = null; apptForm = null; giftFor = null; shopForm = null;
  render();
}

function openThread(name) {
  hideNotify();
  if (!open) setOpen(true);
  tab = 'phone';
  phoneName = name;
  phoneSel = null;
  phoneStick = true;
  const th = threadOf(getMeta().phone, name);
  if (th && th.unread) { th.unread = 0; save(); }
  updateBadges();
  render();
}

async function autoText(manual = false) {
  const meta = getMeta();
  if (!meta || !cur || autoBusy) return;
  if (mainBusy() || Object.values(phoneBusy).some(Boolean)) { if (manual) toast('warning', 'รอให้บอทตอบจบก่อน'); return; }
  const cands = autoCands();
  if (!cands.length) { if (manual) toast('info', isTouhou() ? 'เพิ่มรายชื่อในแอปแชทหรือความสัมพันธ์ก่อน' : 'ยังไม่มีตัวละครในรายชื่อ ให้บอทส่งแท็ก HI_Char หรือเพิ่มเอง'); return; }
  const md = ctx().chatMetadata;
  const ep = epoch;
  const user = userName();
  autoBusy = true;
  syncAutoUi();
  try {
    const prompt = buildAutoPrompt({ user, player: cur.state.player, cands });
    const raw = await withoutPhoneCtx(() => quiet(prompt));
    if (ctx().chatMetadata !== md || ep !== epoch) return;
    const d = parseAuto(raw);
    if (!d) { if (manual) toast('warning', 'โมเดลตอบกลับมาในรูปแบบที่อ่านไม่ได้ ลองอีกครั้ง'); return; }
    if (!d.send) { if (manual) toast('info', 'ตอนนี้ยังไม่มีใครอยากส่งข้อความมา'); return; }
    const hit = cands.find((c) => sameName(c.name, d.from));
    if (!hit) { if (manual) toast('warning', `โมเดลเลือกชื่อที่ไม่อยู่ในรายชื่อ: ${d.from}`); return; }
    const aliases = aliasesFor(hit.name, findChar(hit.name)?.mentions);
    const parts = cleanReply(d.messages.join('\n---\n'), { char: hit.name, user, aliases });
    if (!parts.length) return;
    const th = threadOf(meta.phone, hit.name, true);
    const ok = await deliver(meta, th, hit.name, parts, md, ep);
    if (!ok) return;
    const key = keyOf(hit.name);
    if (!open) {
      showNotify(hit.name, parts[parts.length - 1], parts.length);
    } else if (!phoneVisible(key)) {
      try {
        toastr.info(parts[0].replace(/\s+/g, ' ').slice(0, 90), `${hit.name} ส่งข้อความมา`, {
          timeOut: 9000, closeButton: true, onclick: () => { try { openThread(hit.name); } catch (e) { console.warn(e); } },
        });
      } catch { }
    }
  } catch (e) {
    console.warn('[Bot Console] auto text failed', e);
    if (ep === epoch && !e?.cancelled && manual) toast('error', `ตัดสินใจไม่สำเร็จ: ${e?.message || e}`);
  } finally {
    autoBusy = false;
    if (ep === epoch) { applyPhoneCtx(); saveNow(); syncAutoUi(); }
  }
}

function syncAutoUi() {
  const b = panel?.querySelector('[data-act="autoNow"]');
  if (!b) return;
  b.disabled = autoBusy;
  b.querySelector('span').textContent = autoBusy ? 'กำลังคิด…' : 'ลองให้ตัดสินใจตอนนี้';
}

const shopCatalog = (profile, shop, includeArchived = false) => catalog(profile, { ...shop, story: cur?.stock }, includeArchived);
function shopShelf(shop) {
  const items = shopCatalog(cur.profile, shop);
  const location = cur.state.player?.location;
  if (cur.journey) return hsrLocalShop(items, location);
  if (isTouhou()) return { name: 'ร้านเสบียงเกนโซเคียว', items };
  return cur.profile.id === 'hi3' ? localShop(items, location) : { name: '', items };
}
const shopCfg = () => cur?.profile?.shop || DEFAULT_SHOP;

function balanceOf() {
  const v = toMoney(cur?.state?.player?.money);
  return v === null ? toMoney(shopCfg().start) ?? 0 : v;
}

function setPlayer(meta, key, val) {
  meta.manual = meta.manual.filter((m) => !(m?.patch?.player && Object.keys(m.patch.player).length === 1 && key in m.patch.player));
  meta.manual.push({ at: ctx().chat.length, patch: { player: { [key]: String(val) } } });
}
const setMoney = (meta, n) => setPlayer(meta, 'money', n);

function setBond(meta, relKey, r, value, delta) {
  if (cur.journey || isTouhou()) {
    meta.manual.push({ at: ctx().chat.length, patch: { rel: { [relKey]: { bond: value, delta } } } });
    return;
  }
  if (r?.custom && meta.customRel?.[r.ckey]) { meta.customRel[r.ckey].bond = value; return; }
  meta.manual = meta.manual.filter((m) => {
    const x = m?.patch?.rel;
    return !(x && Object.keys(x).length === 1 && x[relKey] && Object.keys(x[relKey]).length === 1 && 'bond' in x[relKey]);
  });
  meta.manual.push({ at: ctx().chat.length, patch: { rel: { [relKey]: { bond: String(value) } } } });
}

function adjustBag(meta, item, delta) {
  (meta.shop.adjustments ||= []).push({ at: ctx().chat.length, id: item.id, name: item.name, delta });
}

function buyItem(id) {
  const meta = getMeta();
  if (!meta || !cur) return;
  const item = shopShelf(meta.shop).items.find((i) => i.id === id);
  if (!item) return;
  const r = tryBuy(balanceOf(), Number(item.price) || 0, 1);
  const cu = shopCfg().currency?.name || 'Coin';
  if (!r.ok) {
    toast('warning', r.reason === 'poor' ? `เงินไม่พอ ขาดอีก ${fmtMoney(r.need)} ${cu}` : 'ซื้อไม่ได้');
    return;
  }
  setMoney(meta, r.balance);
  adjustBag(meta, item, 1);
  meta.shop.log.push({ id, name: item.name, qty: 1, cost: r.cost, ...storyStamp(), ts: Date.now() });
  if (meta.shop.log.length > 40) meta.shop.log.splice(0, meta.shop.log.length - 40);
  rebuild();
  render();
  saveNow();
  toast('success', `ซื้อ ${item.name} แล้ว (-${fmtMoney(r.cost)} ${cu})`);
}

function itemById(id) {
  const meta = getMeta();
  return shopCatalog(cur.profile, meta.shop, true).find((i) => i.id === id) || { id, name: cur.bag.names[id] || id, price: 0 };
}

function itemEffectChips(item) {
  return itemEffects(item).filter(effect => effect.amount)
    .map(({ name, amount }) => `<span class="bc-chip">${esc(name)} ${amount > 0 ? '+' : ''}${esc(amount)}</span>`)
    .join('');
}

function useItem(id) {
  const meta = getMeta();
  if (!meta || !cur || !(cur.bag.inv[id] > 0)) return;
  const item = itemById(id);
  const p = cur.state.player || {};
  const fx = [];
  for (const { name, amount } of itemEffects(item)) {
    const slot = itemStatKey(name);
    if (slot === 'bond' || !amount) continue;
    const custom = slot.startsWith('itemStat:');
    // Custom status names keep their original spelling in the player panel.
    const key = custom ? Object.keys(p).find(key => key.toLowerCase() === slot.toLowerCase()) || 'itemStat:' + name : slot;
    const raw = p[key];
    const bar = parseBar(raw);
    const numeric = raw != null && String(raw).trim() !== '' && Number.isFinite(Number(raw));
    if (!bar && !numeric && !custom && !Array.isArray(item.effects)) continue;
    const current = bar?.cur ?? (numeric ? Number(raw) : 0);
    const next = bar ? applyBar(raw, amount) : String(current + amount);
    const change = (bar ? parseBar(next)?.cur : Number(next)) - current;
    if (next == null || !Number.isFinite(change)) continue;
    setPlayer(meta, key, next);
    fx.push(`${name} ${change >= 0 ? '+' : ''}${change}`);
  }
  adjustBag(meta, item, -1);
  addEvent(`${userName()} used "${item.name}"${fx.length ? ` (${fx.join(', ')})` : ''}.`);
  rebuild();
  render();
  saveNow();
  toast('success', `ใช้ ${item.name} แล้ว${fx.length ? ` (${fx.join(', ')})` : ''}`);
}

function giveItem(id, who) {
  const meta = getMeta();
  if (!meta || !cur || !(cur.bag.inv[id] > 0) || !who) return;
  const item = itemById(id);
  const relKey = Object.keys(cur.state.rel || {}).find((k) => keyOf(k) === keyOf(who));
  if (!relKey) return;
  const r = cur.state.rel[relKey];
  const max = Number(r?.max) || Number(cur.profile.bondMax) || 100;
  const bond = Number(r?.bond) || 0;
  const next = Math.max(0, Math.min(max, bond + giftBond(item)));
  adjustBag(meta, item, -1);
  setBond(meta, relKey, r, next, next - bond);
  const here = hereStatus(relKey).here;
  if (here || isTouhou()) addEvent(`${userName()} gave "${item.name}" to ${relKey} (their bond with ${userName()} rose by ${next - bond}).`);
  giftFor = null;
  rebuild();
  render();
  saveNow();
  toast('success', `มอบ ${item.name} ให้ ${relKey} แล้ว (Bond ${next - bond >= 0 ? '+' : ''}${next - bond})`);
  if (!here && !isTouhou()) requestReply(relKey, 'gift', item.name);
}

function bagButton() {
  const { inv, held } = cur.bag;
  const count = new Set([...Object.keys(inv).filter(id => inv[id] > 0), ...Object.keys(held)]).size;
  return `<button type="button" class="bc-btn ghost bc-bag-open" data-tab="bag">
    <i class="fa-solid fa-box-open" aria-hidden="true"></i><span>คลังไอเทม</span>
    <span class="bc-chip">${count} รายการ</span></button>`;
}

function viewBag() {
  const { inv, held, names } = cur.bag;
  const ownedIds = Object.keys(inv).filter((id) => inv[id] > 0);
  const relNames = Object.keys(cur.state.rel || {});
  const bagRow = (id) => {
    const it = itemById(id);
    const fx = itemEffectChips(it);
    const gain = giftBond(it);
    const picker =
      giftFor === id
        ? `<div class="bc-gift" data-form><select class="bc-input bc-sel" data-f="who">${relNames.map((n) => `<option value="${esc(n)}">${esc(n)}</option>`).join('')}</select>
            <button class="bc-btn sm" data-primary data-act="giftSend" data-id="${esc(id)}">มอบให้ (${gain >= 0 ? '+' : ''}${gain} Bond)</button>
            <button class="bc-btn sm ghost" data-act="cancelForm">ยกเลิก</button></div>`
        : '';
    return `<div class="bc-card bc-bagrow"><div class="bc-line"><b>${esc(it.name)}</b><span class="bc-chip here">มี ×${inv[id]}</span></div>
      ${fx ? `<div class="bc-tags">${fx}</div>` : ''}
      <div class="bc-btns"><button class="bc-btn sm" data-act="useItem" data-id="${esc(id)}"><i class="fa-solid fa-hand-holding-medical"></i>ใช้</button>
      <button class="bc-btn sm ghost" data-act="giftOpen" data-id="${esc(id)}"><i class="fa-solid fa-gift"></i>มอบให้</button></div>${picker}</div>`;
  };
  const carried = Object.entries(held);
  const temporary = carried.length ? `<div class="bc-sec"><span>ถือไว้ชั่วคราว</span><i class="bc-fill"></i></div>
    ${carried.map(([id, quantity]) => `<div class="bc-row bc-held-item"><b>${esc(names[id] || id)}</b><span class="bc-chip">×${quantity}</span></div>`).join('')}` : '';
  const bag = ownedIds.map(bagRow).join('');
  const player = cur.journey ? cur.state.player : null;
  const trackedNames = player && new Set([...ownedIds, ...Object.keys(held)].map(id => keyOf(itemById(id).name)));
  const storyItems = Array.isArray(player?.hsrInventory) ? player.hsrInventory.filter(name => !trackedNames.has(keyOf(name))) : [];
  const gear = Array.isArray(player?.hsrEquipment) ? player.hsrEquipment : [];
  const storyBag = storyItems.map(name => `<div class="bc-row bc-held-item"><b>${esc(name)}</b><span class="bc-chip">จากสถานะในแชท</span></div>`).join('');
  const equipped = gear.length ? `<div class="bc-sec"><span>สวมใส่อยู่</span><i class="bc-fill"></i></div>
    ${gear.map(item => `<div class="bc-row bc-held-item"><b>${esc(item.name)}</b>${item.slot ? `<span class="bc-chip">${esc(item.slot)}</span>` : ''}</div>`).join('')}` : '';
  return `<div class="bc-sec"><span>ในกระเป๋า</span><em class="bc-count">${ownedIds.length + storyItems.length}</em><i class="bc-fill"></i></div>
    ${bag || storyBag ? bag + storyBag : empty(carried.length ? 'กระเป๋ายังว่างอยู่' : 'คลังยังว่างอยู่<br>ของที่ซื้อหรือพกในโรลเพลย์จะปรากฏที่นี่')}${temporary}${equipped}`;
}

function itemEffectRow({ name = '', amount = '' } = {}) {
  return `<div class="bc-item-effect" data-item-effect>
    <input class="bc-input" data-effect-name maxlength="60" placeholder="ชื่อสถานะ" aria-label="ชื่อสถานะ" value="${esc(name)}">
    <input class="bc-input" data-effect-amount inputmode="decimal" maxlength="18" placeholder="เช่น +30" aria-label="ค่าที่เพิ่มหรือลด" value="${esc(amount)}">
    <button type="button" class="bc-ico" data-act="itemEffectRemove" aria-label="ลบคุณสมบัติ"><i class="fa-solid fa-xmark" aria-hidden="true"></i></button>
  </div>`;
}

function viewShop() {
  const meta = getMeta();
  const sh = meta.shop;
  const conf = shopCfg();
  const cu = conf.currency?.name || 'Coin';
  const bal = balanceOf();
  const { name: shopName, items } = shopShelf(sh);
  const location = cur.state.player?.location;
  const inv = cur.bag.inv;

  const balBox =
    editing === 'money'
      ? `<div class="bc-wallet editing" data-form><span class="bc-k">ยอดเงิน</span>
          <input class="bc-input" type="number" inputmode="decimal" value="${esc(Math.round(bal))}">
          <button class="bc-ico" data-primary data-act="save" title="บันทึก"><i class="fa-solid fa-check"></i></button>
          <button class="bc-ico" data-act="cancel" title="ยกเลิก"><i class="fa-solid fa-xmark"></i></button></div>`
      : `<div class="bc-wallet"><span class="bc-hexi"><i class="fa-solid ${esc(conf.currency?.icon || 'fa-coins')}"></i></span>
          <div class="bc-wbody"><span class="bc-dim">ยอดเงินที่มี</span><b class="bc-num">${fmtMoney(bal)}<small>${esc(cu)}</small></b></div>
          <button class="bc-ico" data-act="edit" data-key="money" title="แก้ยอดเงิน"><i class="fa-solid fa-pen"></i></button></div>`;

  const form = (it) => `<div class="bc-card" data-form>
      <input class="bc-input" data-f="name" placeholder="ชื่อสินค้า" value="${esc(it?.name || '')}">
      <input class="bc-input" data-f="price" type="number" inputmode="numeric" min="0" placeholder="ราคา (${esc(cu)})" value="${it ? esc(it.price) : ''}">
      <input class="bc-input" data-f="desc" placeholder="รายละเอียด (ไม่ใส่ก็ได้)" value="${esc(it?.desc || '')}">
      <label class="bc-item-type">ประเภทไอเทม <input class="bc-input" data-f="cat" list="bc-shop-types" placeholder="เลือกหรือพิมพ์ประเภท" value="${esc(it?.cat || '')}"></label>
      <fieldset class="bc-item-effects">
        <legend>คุณสมบัติไอเทม</legend>
        <p class="bc-dim">พิมพ์ชื่อสถานะและค่าที่เปลี่ยน เช่น พลังชีวิต +20 หรือ Bond +30 เมื่อมอบเป็นของขวัญ</p>
        <div data-item-effects>${(itemEffects(it).length ? itemEffects(it) : [{}]).map(itemEffectRow).join('')}</div>
        <button type="button" class="bc-btn sm ghost" data-act="itemEffectAdd"><i class="fa-solid fa-plus" aria-hidden="true"></i> เพิ่มคุณสมบัติ</button>
      </fieldset>
      <div class="bc-btns"><button class="bc-btn" data-primary data-act="saveItem" data-id="${it ? esc(it.id) : ''}">${it ? 'บันทึก' : 'เพิ่มสินค้า'}</button>
      <button class="bc-btn ghost" data-act="cancelForm">ยกเลิก</button></div></div>`;

  const row = (i) => {
    const n = inv[i.id] || 0;
    const can = bal >= (Number(i.price) || 0);
    const fx = itemEffectChips(i);
    const tools = i.own
      ? `<button class="bc-ico" data-act="itemEdit" data-id="${esc(i.id)}" title="แก้ไข"><i class="fa-solid fa-pen"></i></button>
         <button class="bc-ico" data-act="itemDel" data-id="${esc(i.id)}" title="ลบ"><i class="fa-solid fa-trash"></i></button>`
      : '';
    return `<div class="bc-skill bc-item"><span class="bc-hexi"><i class="fa-solid fa-box-open"></i></span>
      <div class="bc-sbody"><div class="bc-line"><b>${esc(i.name)}</b>${n ? `<span class="bc-chip here">มี ×${n}</span>` : ''}</div>
        ${i.desc ? `<div class="bc-dim">${esc(i.desc)}</div>` : ''}${fx ? `<div class="bc-tags">${fx}</div>` : ''}</div>${tools}
      <button class="bc-btn sm bc-buy${can ? '' : ' poor'}" data-act="buy" data-id="${esc(i.id)}" ${can ? '' : 'disabled'}>
        <i class="fa-solid ${esc(conf.currency?.icon || 'fa-coins')}"></i>${fmtMoney(Number(i.price) || 0)}</button></div>`;
  };

  const cats = [...new Set(items.map((i) => i.cat || 'อื่นๆ'))];
  const editedItem = shopForm && items.find(item => item.id === shopForm);
  const activeCategory = editedItem ? editedItem.cat : cats.includes(shopCategory) ? shopCategory : '';
  const types = [...new Set(['ของขวัญ', 'เวชภัณฑ์', 'เสบียง', 'ของใช้', ...cats])];
  const typeOptions = '<datalist id="bc-shop-types">' + types.map(type => '<option value="' + esc(type) + '"></option>').join('') + '</datalist>';
  const filter = `<select class="bc-input bc-sel" data-act="shopCategory" aria-label="หมวดสินค้า">
    <option value="">ทุกหมวด</option>${cats.map((cat) => `<option value="${esc(cat)}"${cat === activeCategory ? ' selected' : ''}>${esc(cat)}</option>`).join('')}</select>`;
  const shelves = cats.filter((cat) => !activeCategory || cat === activeCategory)
    .map((c) => `<div class="bc-cat">${esc(c)}</div>${items.filter((i) => (i.cat || 'อื่นๆ') === c).map((i) => (shopForm === i.id ? form(i) : row(i))).join('')}`)
    .join('');

  const recent = sh.log.slice(-5).reverse();
  const history = recent.length
    ? `<div class="bc-sec"><span>ซื้อล่าสุด</span><i class="bc-fill"></i></div>${recent
        .map((l) => `<div class="bc-row"><div class="bc-v">${esc(l.name)}${l.qty > 1 ? ` ×${l.qty}` : ''}<div class="bc-dim">${esc([l.sd, l.st].filter(Boolean).join(' '))}</div></div><b class="bc-down">-${fmtMoney(l.cost)}</b></div>`)
        .join('')}`
    : '';

  return `<button type="button" class="bc-btn ghost bc-bag-open" data-tab="decorations"><i class="fa-solid fa-gem" aria-hidden="true"></i><span>ร้านแต้ม</span></button>${balBox}
    <div class="bc-sec"><span>${esc(shopName || 'สินค้า')}</span><em class="bc-count">${items.length}</em><i class="bc-fill"></i>
      <button class="bc-btn sm" data-act="itemNew"><i class="fa-solid fa-plus"></i>เพิ่ม</button></div>
    ${shopName && location ? `<div class="bc-cat"><i class="fa-solid fa-location-dot" aria-hidden="true"></i> ${esc(location)}</div>` : ''}
    ${typeOptions}${filter}${shopForm === '@new' ? form(null) : ''}${shelves}
    ${cur.journey ? '' : viewBag()}${history}`;
}

function apiCfg() {
  const all = ctx().extensionSettings;
  const slot = all[EXT_ID] || (all[EXT_ID] = {});
  if (!slot.api || typeof slot.api !== 'object') slot.api = {};
  const a = slot.api;
  if (!a.p || typeof a.p !== 'object') {
    a.p = { custom: { url: a.url || '', key: a.key || '', model: a.model || '', models: Array.isArray(a.models) ? a.models : [] } };
    delete a.url; delete a.key; delete a.model; delete a.models;
  }
  for (const [k, v] of Object.entries(API_DEFAULT)) {
    if (k === 'p') {
      for (const [pk, pv] of Object.entries(v)) {
        const cur = a.p[pk] || (a.p[pk] = {});
        for (const [f, fv] of Object.entries(pv)) if (cur[f] === undefined) cur[f] = Array.isArray(fv) ? [...fv] : fv;
      }
    } else if (a[k] === undefined) a[k] = v;
  }
  if (!PROVIDERS[a.provider]) a.provider = 'custom';
  return a;
}
const apiP = () => { const a = apiCfg(); return a.p[a.provider]; };
function apiNow() {
  const a = apiCfg();
  const p = apiP();
  return { provider: a.provider, url: p.url || '', key: p.key || '', model: p.model || '', temp: a.temp, maxTokens: a.maxTokens };
}
const apiOn = () => apiCfg().on && apiReady(apiNow());
const mainBusy = () => (apiOn() ? false : isGenerating());
const saveApi = () => { try { ctx().saveSettingsDebounced?.(); } catch { } };

function apiContext() {
  const c = ctx();
  const ch = c.characters?.[c.characterId];
  const d = ch?.data || ch || {};
  const card = [ch?.name && `Name: ${ch.name}`, d.description && `Description:\n${d.description}`, d.personality && `Personality: ${d.personality}`, d.scenario && `Scenario: ${d.scenario}`]
    .filter(Boolean)
    .join('\n');
  const persona = String(c.powerUserSettings?.persona_description || '');
  const p = cur?.state?.player || {};
  const rels = Object.entries(cur?.state?.rel || {}).map(([n, r]) => `${n} (${[r?.type, r?.stage].filter(Boolean).join(' / ') || 'relationship unknown'}, bond ${Number(r?.bond) || 0})`);
  const summary = [
    [p.date, p.time].filter(Boolean).join(' ') && `Story date/time: ${[p.date, p.time].filter(Boolean).join(' ')}`,
    p.location && `Location: ${p.location}`,
    p.weather && `Weather: ${p.weather}`,
    p.party && `Party: ${p.party}`,
    p.scene && `Scene: ${p.scene}`,
    rels.length && `Characters: ${rels.join('; ')}`,
  ].filter(Boolean).join('\n');
  const n = Math.max(0, Math.min(80, Number(apiCfg().history) || 20));
  const history = (c.chat || [])
    .filter((m) => m && !m.is_system)
    .slice(-n)
    .map((m) => ({ who: m.is_user ? userName() : m.name || ch?.name || 'Narrator', text: stripNoise(m.mes).replace(/\n{3,}/g, '\n\n').trim() }))
    .filter((m) => m.text)
    .map((m) => `${m.who}: ${m.text.length > 1800 ? `${m.text.slice(0, 1800)}…` : m.text}`);
  return { card, persona, user: userName(), summary, history };
}

async function apiQuiet(prompt) {
  const a = apiNow();
  const ac = new AbortController();
  let timer;
  const guard = new Promise((_, rej) => {
    timer = setTimeout(() => { ac.abort(); rej(new Error('โมเดลใช้เวลานานเกิน 2 นาที จึงหยุดรอ')); }, GEN_TIMEOUT);
    abortGen = () => { ac.abort(); rej(Object.assign(new Error('ยกเลิกแล้ว'), { cancelled: true })); };
  });
  const run = apiChat(a, buildMessages({ prompt, ...apiContext() }), ac.signal);
  run.catch(() => {});
  try {
    return await Promise.race([run, guard]);
  } finally {
    clearTimeout(timer);
    abortGen = null;
  }
}

function mountApiDrawer(tries = 0) {
  if (document.getElementById('bc-api-drawer')) return;
  const host = document.getElementById('extensions_settings') || document.getElementById('extensions_settings2');
  if (!host) {
    if (tries < 40) setTimeout(() => mountApiDrawer(tries + 1), 1000);
    return;
  }
  const a = apiCfg();
  const wrap = document.createElement('div');
  wrap.id = 'bc-api-drawer';
  wrap.innerHTML = `<div class="inline-drawer">
    <div class="inline-drawer-toggle inline-drawer-header"><b class="bcx-title">Seito's bot Console</b><div class="inline-drawer-icon fa-solid fa-circle-chevron-down down"></div></div>
    <div class="inline-drawer-content">
      <label class="checkbox_label"><input type="checkbox" id="bcx-all"><span>แสดงปุ่มคอนโซลในทุกแชท</span></label>
      <div id="bcx-vis" class="bcx-vis"></div>
      <label class="checkbox_label"><input type="checkbox" id="bcx-on"><span>ใช้ API แยกสำหรับส่วนเสริมนี้ (ข้อความอัตโนมัติ ความคิดในใจ กระดานภารกิจ แชทข้อความ)</span></label>
      <div class="bcx-grid">
        <label class="bcx-l">ผู้ให้บริการ<select class="text_pole" id="bcx-prov">${Object.entries(PROVIDERS).map(([k, v]) => `<option value="${k}">${esc(v.label)}</option>`).join('')}</select></label>
        <label class="bcx-l" id="bcx-urlrow">Base URL<input class="text_pole" id="bcx-url" placeholder="https://api.openai.com/v1" autocomplete="off"></label>
        <label class="bcx-l">API Key
          <span class="bcx-row"><input class="text_pole" id="bcx-key" type="password" autocomplete="off">
          <button class="menu_button bcx-ico" id="bcx-eye" title="แสดง/ซ่อนคีย์"><i class="fa-solid fa-eye"></i></button></span></label>
        <label class="bcx-l">โมเดล
          <span class="bcx-row"><input class="text_pole" id="bcx-model" autocomplete="off">
          <button class="menu_button" id="bcx-fetch"><i class="fa-solid fa-rotate"></i>ดึงรายชื่อ</button></span></label>
        <label class="bcx-l">รายชื่อโมเดล
          <input class="text_pole" id="bcx-find" placeholder="พิมพ์เพื่อค้นหาในรายชื่อ" autocomplete="off">
          <select class="text_pole" id="bcx-models"></select></label>
        <div class="bcx-row bcx-nums">
          <label class="bcx-l">Temperature<input class="text_pole" id="bcx-temp" type="number" step="0.1" min="0" max="2"></label>
          <label class="bcx-l">Max tokens<input class="text_pole" id="bcx-max" type="number" step="128" min="64"></label>
          <label class="bcx-l">ข้อความย้อนหลัง<input class="text_pole" id="bcx-hist" type="number" step="1" min="0" max="80"></label>
        </div>
        <div class="bcx-row"><button class="menu_button" id="bcx-test"><i class="fa-solid fa-plug"></i>ทดสอบการเชื่อมต่อ</button><span id="bcx-status"></span></div>
        <div class="bcx-note">คีย์เก็บในการตั้งค่าของ SillyTavern (ไม่ถูกบันทึกลงแชท) แยกตามผู้ให้บริการ · ปิดสวิตช์ด้านบนเมื่อไหร่ ส่วนเสริมจะกลับไปใช้การเชื่อมต่อหลักของ SillyTavern</div>
      </div>
    </div></div>`;
  host.appendChild(wrap);
  applyDrawerTheme(wrap);
  showVisibilityStatus();

  const $d = (id) => wrap.querySelector(`#${id}`);
  const status = (msg, kind = '') => {
    const el = $d('bcx-status');
    el.textContent = msg;
    el.className = kind;
  };
  const fillModels = () => {
    const sel = $d('bcx-models');
    const p = apiP();
    const q = $d('bcx-find').value.trim().toLowerCase();
    const list = p.models.filter((m) => !q || m.toLowerCase().includes(q));
    sel.innerHTML = p.models.length
      ? `<option value="">— เลือกโมเดล (${list.length}/${p.models.length}) —</option>${list.map((m) => `<option value="${esc(m)}"${m === p.model ? ' selected' : ''}>${esc(m)}</option>`).join('')}`
      : '<option value="">ยังไม่มีรายชื่อ กด “ดึงรายชื่อ”</option>';
  };
  const sync = () => {
    const p = apiP();
    const info = PROVIDERS[a.provider];
    $d('bcx-on').checked = !!a.on;
    $d('bcx-all').checked = extSlot().showAll === true;
    $d('bcx-prov').value = a.provider;
    $d('bcx-urlrow').style.display = a.provider === 'custom' ? '' : 'none';
    $d('bcx-url').value = p.url || '';
    $d('bcx-key').value = p.key || '';
    $d('bcx-key').placeholder = info.keyHint;
    $d('bcx-model').value = p.model || '';
    $d('bcx-model').placeholder = info.modelHint;
    $d('bcx-temp').value = a.temp;
    $d('bcx-max').value = a.maxTokens;
    $d('bcx-hist').value = a.history;
    $d('bcx-find').value = '';
    fillModels();
    status('');
  };
  sync();

  const setters = {
    'bcx-on': (el) => { a.on = el.checked; },
    'bcx-all': (el) => { extSlot().showAll = el.checked; refresh(); },
    'bcx-url': (el) => { apiP().url = el.value.trim(); },
    'bcx-key': (el) => { apiP().key = el.value.trim(); },
    'bcx-model': (el) => { apiP().model = el.value.trim(); },
    'bcx-temp': (el) => { a.temp = el.value === '' ? '' : Number(el.value); },
    'bcx-max': (el) => { a.maxTokens = el.value === '' ? '' : Number(el.value); },
    'bcx-hist': (el) => { a.history = el.value === '' ? 20 : Number(el.value); },
  };
  wrap.addEventListener('input', (e) => {
    if (e.target.id === 'bcx-find') { fillModels(); return; }
    const f = setters[e.target.id];
    if (!f) return;
    f(e.target);
    saveApi();
  });
  wrap.addEventListener('change', (e) => {
    const id = e.target.id;
    if (id === 'bcx-prov') { a.provider = PROVIDERS[e.target.value] ? e.target.value : 'custom'; saveApi(); sync(); return; }
    if (id === 'bcx-models') {
      if (!e.target.value) return;
      apiP().model = e.target.value;
      $d('bcx-model').value = apiP().model;
      saveApi();
      return;
    }
    setters[id]?.(e.target);
    saveApi();
  });
  wrap.addEventListener('click', async (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    if (b.id === 'bcx-eye') {
      const k = $d('bcx-key');
      k.type = k.type === 'password' ? 'text' : 'password';
    } else if (b.id === 'bcx-fetch') {
      b.disabled = true;
      status('กำลังดึงรายชื่อโมเดล…');
      try {
        const p = apiP();
        p.models = await fetchModels(apiNow());
        if (!p.model && p.models.length) { p.model = p.models[0]; $d('bcx-model').value = p.model; }
        saveApi();
        fillModels();
        status(`ได้ ${p.models.length} โมเดล`, 'ok');
      } catch (err) {
        status(String(err?.message || err), 'bad');
      } finally {
        b.disabled = false;
      }
    } else if (b.id === 'bcx-test') {
      const n = apiNow();
      if (!apiReady(n)) { status(a.provider === 'custom' ? 'ใส่ Base URL และชื่อโมเดลก่อน' : 'ใส่ API Key และชื่อโมเดลก่อน', 'bad'); return; }
      b.disabled = true;
      status('กำลังทดสอบ…');
      const t0 = Date.now();
      try {
        const out = await apiChat(n, [{ role: 'user', content: 'Reply with the single word: OK' }]);
        status(`เชื่อมต่อได้ (${((Date.now() - t0) / 1000).toFixed(1)} วินาที) · ตอบว่า “${out.replace(/\s+/g, ' ').trim().slice(0, 40)}”`, 'ok');
      } catch (err) {
        status(String(err?.message || err), 'bad');
      } finally {
        b.disabled = false;
      }
    }
  });
}

function barHtml(raw) {
  const b = parseBar(raw);
  return b ? `<div class="bc-bar"><i style="width:${b.pct}%"></i></div>` : '';
}

function empty(msg) {
  return `<div class="bc-empty">${msg}</div>`;
}

function pickFile() {
  return new Promise((res) => {
    const inp = document.createElement('input');
    inp.type = 'file';
    inp.accept = 'image/*';
    inp.onchange = () => res(inp.files?.[0] || null);
    inp.oncancel = () => res(null);
    inp.click();
  });
}

async function toDataUrl(file, w = 288, h = 360) {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise((ok, bad) => {
      const i = new Image();
      i.onload = () => ok(i);
      i.onerror = bad;
      i.src = url;
    });
    const cv = document.createElement('canvas');
    cv.width = w;
    cv.height = h;
    const g = cv.getContext('2d');
    g.fillStyle = '#0b1424';
    g.fillRect(0, 0, w, h);
    const s = Math.max(w / img.naturalWidth, h / img.naturalHeight);
    const dw = img.naturalWidth * s;
    const dh = img.naturalHeight * s;
    g.drawImage(img, (w - dw) / 2, 0, dw, dh);
    return cv.toDataURL('image/jpeg', 0.82);
  } finally {
    URL.revokeObjectURL(url);
  }
}

function doUpload(key) {
  const picked = pickFile();
  (async () => {
    const file = await picked;
    if (!file) return;
    try {
      setImage(key, await toDataUrl(file));
    } catch (e) {
      console.error('[Bot Console] image failed', e);
      toast('error', 'อ่านรูปนี้ไม่ได้');
    }
  })();
}

function setImage(key, value) {
  const meta = getMeta();
  if (!meta) return;
  if (key === 'me') {
    if (value) meta.me.avatar = value;
    else delete meta.me.avatar;
  } else if (key.startsWith('rel:')) {
    const n = key.slice(4).trim().toLowerCase();
    for (const k of Object.keys(meta.relImg)) if (k.trim().toLowerCase() === n) delete meta.relImg[k];
    if (value) meta.relImg[key.slice(4)] = value;
  }
  imgMenu = null;
  urlFor = null;
  rebuild();
  render();
  saveNow();
  toast('success', value ? 'บันทึกรูปแล้ว' : 'ลบรูปแล้ว');
}

function relImgFor(name) {
  const m = getMeta()?.relImg || {};
  if (m[name]) return m[name];
  const ln = String(name).trim().toLowerCase();
  const k = Object.keys(m).find((x) => x.trim().toLowerCase() === ln);
  return k ? m[k] : '';
}

const firstChar = (name) => {
  const t = String(name || '').trim();
  try {
    const seg = new Intl.Segmenter(undefined, { granularity: 'grapheme' });
    const g = [...seg.segment(t)][0]?.segment || '';
    return /^[\u0E40-\u0E44]/.test(g) ? t.slice(0, 2) : g;
  } catch { return t.slice(0, 1); }
};

function portrait(cands, letter, key, cls) {
  const list = (cands || []).filter(Boolean);
  const img = list.length
    ? `<img class="bc-rimg" src="${esc(list[0])}" ${list.length > 1 ? `data-c="${esc(JSON.stringify(list))}" ` : ''}data-i="0" alt="">`
    : '';
  if (cur?.journey && key === 'me') {
    return `<button type="button" class="bc-port" data-act="imgMenu" data-key="me"
      aria-label="เปลี่ยนรูปประจำตัว" aria-expanded="${imgMenu === 'me'}"><span class="bc-port-in">${letter}${img}</span></button>`;
  }
  return `<div class="bc-port ${cls}" data-act="imgMenu" data-key="${esc(key)}" title="เปลี่ยนรูป"><div class="bc-port-in">${letter}${img}</div><span class="bc-cam"><i class="fa-solid fa-camera"></i></span></div>`;
}

function imgMenuHtml(key, extra = '') {
  if (imgMenu !== key) return '';
  const k = esc(key);
  const link =
    urlFor === key
      ? `<div class="bc-urlrow" data-form><input class="bc-input" placeholder="วางลิงก์รูป (https://…)" inputmode="url"><button class="bc-btn" data-primary data-act="saveUrl" data-key="${k}">ใช้รูปนี้</button></div>`
      : '';
  return `<div class="bc-imgmenu"><div class="bc-btns">
    <button class="bc-btn" data-act="upload" data-key="${k}"><i class="fa-solid fa-upload"></i>อัปโหลด</button>
    <button class="bc-btn ghost" data-act="urlMode" data-key="${k}"><i class="fa-solid fa-link"></i>ลิงก์</button>
    <button class="bc-btn ghost" data-act="clearImg" data-key="${k}"><i class="fa-solid fa-trash"></i>ลบรูป</button></div>${link}${extra}</div>`;
}

const ELEMENTS = [
  [/light|thunder|สายฟ้า|ฟ้าผ่า|ไฟฟ้า|อสนี/i, '#b98cff'],
  [/fire|ไฟ|เพลิง|flame/i, '#ff7a4d'],
  [/ice|น้ำแข็ง|เยือกแข็ง|frost/i, '#6fe3ff'],
  [/phys|กายภาพ/i, '#ffd05a'],
  [/quant|ควอนตัม/i, '#8f86ff'],
  [/imag|จินตภาพ|จินตนาการ/i, '#ffe36e'],
  [/wind|ลม/i, '#7dffb4'],
];
const elColor = (v) => ELEMENTS.find(([re]) => re.test(String(v || '')))?.[1] || '';

function skillList() {
  const meta = getMeta();
  const out = (meta?.me?.skills || []).map((s, i) => ({ n: s.n, d: s.d || '', own: true, i }));
  const raw = cur?.state?.player?.skills;
  const bot = (Array.isArray(raw) ? raw : String(raw ?? '').split(/[|\n;]+/)).map((x) => String(x).trim()).filter(Boolean);
  const seen = new Set(out.map((s) => String(s.n).trim().toLowerCase()));
  const story = cur?.journey ? Object.values(cur.state.hsrPlayerSkills || {}).filter(skill => typeof skill?.n === 'string') : [];
  const drills = isTouhou() ? Object.values(meta?.touhouLessons || {}).map(lesson => ({
    n: lesson.name, d: lesson.desc + ' · ผู้สอน ' + lesson.teacher, learned: true,
  })) : [];
  for (const skill of [...drills, ...story, ...bot.map(n => ({ n }))]) {
    const k = skill.n.toLowerCase();
    if (!seen.has(k)) { seen.add(k); out.push({ ...skill, d: skill.d || skill.type || '', own: false }); }
  }
  return out;
}

function skillFormHtml() {
  const meta = getMeta();
  const s = typeof skillForm === 'number' ? meta.me.skills?.[skillForm] : null;
  return `<div class="bc-card" data-form>
    <input class="bc-input" data-f="n" placeholder="ชื่อสกิล" value="${esc(s?.n || '')}">
    <input class="bc-input" data-f="d" placeholder="รายละเอียด / ประเภท (ไม่ใส่ก็ได้)" value="${esc(s?.d || '')}">
    <div class="bc-btns"><button class="bc-btn" data-primary data-act="saveSkill">${s ? 'บันทึก' : 'เพิ่มสกิล'}</button>
    <button class="bc-btn ghost" data-act="cancelForm">${s ? 'ยกเลิก' : 'เสร็จ'}</button></div></div>`;
}

function playerNameBlock(name) {
  return editing === '@name'
    ? `<div class="bc-nameedit" data-form><input class="bc-input" value="${esc(name)}" placeholder="ชื่อของคุณ">
        <button class="bc-ico" data-primary data-act="save" title="บันทึก"><i class="fa-solid fa-check"></i></button>
        <button class="bc-ico" data-act="cancel" title="ยกเลิก"><i class="fa-solid fa-xmark"></i></button></div>`
    : `<div class="bc-name"><span>${esc(name)}</span><button class="bc-ico" data-act="edit" data-key="@name" title="เปลี่ยนชื่อ"><i class="fa-solid fa-pen"></i></button></div>`;
}

function viewPlayer() {
  const { state, profile } = cur;
  const p = state.player || {};
  const customFields = Object.keys(p).filter(key => key.startsWith('itemStat:'))
    .map(key => ({ key, label: key.slice('itemStat:'.length) }));
  const tiles = [...profile.playerFields, ...customFields]
    .map((f) => {
      const raw = p[f.key] ?? '';
      const col = f.key === 'element' ? elColor(raw) : '';
      const sty = col ? ` style="--el:${col}"` : '';
      if (editing === f.key) {
        return `<div class="bc-tile editing"${sty} data-form><span class="bc-k">${esc(f.label)}</span>
          <input class="bc-input" value="${esc(raw)}">
          <button class="bc-ico" data-primary data-act="save" title="บันทึก"><i class="fa-solid fa-check"></i></button>
          <button class="bc-ico" data-act="cancel" title="ยกเลิก"><i class="fa-solid fa-xmark"></i></button></div>`;
      }
      return `<div class="bc-tile"${sty}><span class="bc-k">${esc(f.label)}</span>
        <span class="bc-v">${raw === '' ? '<i class="bc-dim">—</i>' : esc(raw)}</span>
        <button class="bc-ico" data-act="edit" data-key="${f.key}" title="แก้ไข"><i class="fa-solid fa-pen"></i></button></div>`;
    })
    .join('');

  if (cur.journey) return (hsrSkinById(activeSkin()) ? hsrProfile(hsrProfileData()) : '') + tiles;
  const name = userName();
  const pic = getMeta().me.avatar || getPersonaAvatarUrl();
  const letter = esc(firstChar(name).toUpperCase());
  const hero = `<div class="bc-hero">${portrait([pic], letter, 'me', '')}
    <div class="bc-hbody">${playerNameBlock(name)}<div class="bc-slash"></div><div class="bc-dim">แตะรูปเพื่อเปลี่ยนรูปประจำตัว</div></div></div>${imgMenuHtml('me')}`;
  return `${hero}${bagButton()}${tiles}${viewSkills()}`;
}

function viewSkills() {
  const skills = skillList();
  const items = skills
    .map(
      (s) => cur.journey ? hsrSkillRow(s) : `<div class="bc-skill"><span class="bc-hexi"><i class="fa-solid fa-bolt"></i></span>
      <div class="bc-sbody"><b>${esc(s.n)}</b>${s.d ? `<div class="bc-dim">${esc(s.d)}</div>` : ''}</div>
      ${
        s.own
          ? `<button class="bc-ico" data-act="skillEdit" data-i="${s.i}" title="แก้ไข"><i class="fa-solid fa-pen"></i></button>
             <button class="bc-ico" data-act="skillDel" data-i="${s.i}" title="ลบ"><i class="fa-solid fa-trash"></i></button>`
          : s.learned ? '<span class="bc-chip">Danmaku</span>' : '<span class="bc-chip">จากบอท</span>'
      }</div>`,
    )
    .join('');
  const skillBody =
    (skillForm !== null ? skillFormHtml() : '') +
    (items || (skillForm === null ? empty('ยังไม่มีสกิล<br>กด “เพิ่ม” เพื่อใส่สกิลที่ครอบครอง') : ''));

  return `<div class="bc-sec"><span>สกิลที่ครอบครอง</span><em class="bc-count">${skills.length}</em><i class="bc-fill"></i>
      <button class="bc-btn sm" data-act="skillNew"><i class="fa-solid fa-plus"></i>เพิ่ม</button></div>${skillBody}`;
}

function danmakuLessonRows(name, bond) {
  const learned = getMeta().touhouLessons || {};
  return `<div class="th-lessons">${touhouLessons(name).map(lesson => {
    const done = Object.hasOwn(learned, lesson.id);
    return `<div class="th-lesson"><div><b>${esc(lesson.name)}</b><p>${esc(lesson.desc)} · Bond ${lesson.required}/100</p></div>
      ${done ? '<span class="bc-chip here">เรียนแล้ว</span>' : `<button type="button" class="bc-btn sm" data-act="learnDanmaku"
        data-name="${esc(name)}" data-id="${esc(lesson.id)}"${bond < lesson.required ? ' disabled' : ''}>เรียน Danmaku</button>`}</div>`;
  }).join('')}</div>`;
}

function viewRel() {
  const { state, profile } = cur;
  const list = Object.entries(state.rel || {});
  if (cur.bct === undefined) cur.bct = campaignThoughts();
  const latest = Object.entries(cur.bct?.map || {});
  const thoughts = !latest.length || getMeta().thoughtsOn === false ? '' :
    `<details class="bc-card"><summary>ความคิดในฉากล่าสุด</summary>${latest.map(([name, text]) =>
      `<p><b>${esc(cur.journey ? hsrContactName(name) : name)}</b><br>${esc(text)}</p>`).join('')}</details>`;
  const defMax = Number(profile.bondMax) || 100;
  const head = `<div class="bc-sec"><span>ตัวละครที่ผูกพัน</span><em class="bc-count">${list.length}</em><i class="bc-fill"></i>
    <button class="bc-btn sm" data-act="relNew"><i class="fa-solid fa-user-plus"></i>เพิ่ม</button></div>`;
  const newForm =
    relForm === '@new'
      ? `<div class="bc-card" data-form>
          <input class="bc-input" data-f="name" placeholder="ชื่อตัวละคร">
          <input class="bc-input" data-f="type" placeholder="ความสัมพันธ์ (ไม่ใส่ก็ได้) เช่น เพื่อนสนิท">
          <div class="bc-btns"><button class="bc-btn" data-primary data-act="relCreate">เพิ่มตัวละคร</button>
          <button class="bc-btn ghost" data-act="cancelForm">ยกเลิก</button></div></div>`
      : '';
  if (!list.length) return thoughts + head + newForm + empty(cur.journey || isTouhou()
    ? 'ความสัมพันธ์จะปรากฏเมื่อมีการบันทึกในเรื่อง หรือกด “เพิ่ม” เพื่อใส่เอง'
    : 'ยังไม่มีตัวละคร<br>กด “เพิ่ม” หรือให้บอทส่งแท็ก <code>HI_Char</code>');

  const hint = isTouhou()
    ? '<div class="bc-dim bc-hint">เพิ่ม Bond ผ่านฉากโรลเพลย์หรือของขวัญ เพื่อปลดล็อกบทฝึก Danmaku</div>'
    : '<div class="bc-dim bc-hint">แตะที่การ์ดตัวละครเพื่อดูความคิดในใจ (ต้องอยู่ในฉากปัจจุบัน)</div>';
  const cards = list
    .map(([name, r]) => {
      const max = Number(r?.max) || defMax;
      const bond = Number(r?.bond) || 0;
      const pct = Math.max(0, Math.min(100, (bond / max) * 100));
      const delta = Number(r?.delta) || 0;
      const dTxt = delta ? `<b class="${delta > 0 ? 'bc-up' : 'bc-down'}">${delta > 0 ? '+' : ''}${delta}</b>` : '';
      const mine = relImgFor(name);
      const fs = formFor(name, r);
      const cands = portraitCands(name, r, fs);
      const letter = esc(firstChar(name).toUpperCase());
      const chips = [...new Set([r?.type, r?.stage, r?.tag].map((x) => String(x ?? '').trim()).filter(Boolean))]
        .map((x) => `<span class="bc-chip">${esc(x)}</span>`)
        .join('');
      const key = `rel:${name}`;
      const here = hereStatus(name).here;
      const sceneChip = `<span class="bc-chip ${here ? 'here' : 'away'}">${here ? 'อยู่ในฉาก' : 'ไม่อยู่ในฉาก'}</span>`;
      const multi = fs && fs.c.forms.length > 1;
      const strip = multi
        ? `<div class="bc-forms">${fs.c.forms
            .map(
              (f) => `<button class="bc-form${!mine && f.file === fs.form.file ? ' on' : ''}" data-act="setForm" data-name="${esc(name)}" data-char="${esc(fs.c.id)}" data-file="${esc(f.file)}" title="${esc(f.label)}">
                <img class="bc-rimg" src="${esc(fileUrl(f.file))}" data-i="0" alt=""><span>${esc(f.label)}</span></button>`,
            )
            .join('')}<button class="bc-form auto" data-act="setForm" data-name="${esc(name)}" data-char="${esc(fs.c.id)}" data-file=""><span>อัตโนมัติ</span></button></div>`
        : '';
      const tools = r?.custom
        ? `<span class="bc-tools"><button class="bc-ico" data-act="relEdit" data-name="${esc(r.ckey)}" title="แก้ไข"><i class="fa-solid fa-pen"></i></button>
           <button class="bc-ico" data-act="relDel" data-name="${esc(r.ckey)}" title="ลบ"><i class="fa-solid fa-trash"></i></button></span>`
        : '';
      const edit =
        r?.custom && relForm === r.ckey
          ? `<div class="bc-relform" data-form>
              <input class="bc-input" data-f="type" placeholder="ความสัมพันธ์" value="${esc(r.type || '')}">
              <input class="bc-input" data-f="stage" placeholder="ขั้น (ไม่ใส่ก็ได้)" value="${esc(r.stage || '')}">
              <input class="bc-input" data-f="bond" type="number" inputmode="numeric" placeholder="Bond" value="${bond}">
              <div class="bc-btns"><button class="bc-btn" data-primary data-act="saveRel" data-name="${esc(r.ckey)}">บันทึก</button>
              <button class="bc-btn ghost" data-act="cancelForm">ยกเลิก</button></div></div>`
          : '';
      return `<div class="bc-card bc-rel" data-rel="${esc(name)}"><div class="bc-rcard">${portrait(cands, letter, key, 'sm')}
        <div class="bc-rbody"><div class="bc-line"><b class="bc-rname">${esc(name)}</b>${tools}</div>
        <div class="bc-tags">${sceneChip}${chips}</div>
        <div class="bc-bondline"><i class="fa-solid fa-heart"></i><span class="bc-num">${bond}<small>/${max}</small></span>${dTxt}
          ${cur.journey && Number.isFinite(r?.trust) ? `<span class="bc-dim">ความไว้ใจ ${r.trust}/100</span>` : ''}</div>
        <div class="bc-bar seg"><i style="width:${pct}%"></i></div></div></div>${edit}${imgMenuHtml(key, strip)}${isTouhou() ? danmakuLessonRows(name, bondScore(bond)) : ''}${thoughtOpen === name ? thoughtHtml(name) : ''}</div>`;
    })
    .join('');
  return thoughts + head + hint + newForm + cards;
}

const stOf = (m) => {
  const v = String(m?.status ?? '').toLowerCase();
  return v === 'failed' ? 'failed' : v === 'done' || (m?.completed && !m?.reopened) ? 'done' : 'active';
};

function missionFormHtml(id) {
  const c = id === '@new' ? null : getMeta().mCustom[id];
  return `<div class="bc-card" data-form>
    <input class="bc-input" data-f="title" placeholder="ชื่อภารกิจ" value="${esc(c?.title || '')}">
    <input class="bc-input" data-f="rank" placeholder="ระดับ (ไม่ใส่ก็ได้) เช่น S, B, เควสหลัก" value="${esc(c?.rank || '')}">
    <input class="bc-input" data-f="objective" placeholder="เป้าหมาย / รายละเอียด" value="${esc(c?.objective || '')}">
    <input class="bc-input" data-f="max" type="number" inputmode="numeric" min="0" placeholder="ต้องทำกี่ครั้ง (ไม่ใส่ = ไม่มีแถบความคืบหน้า)" value="${c?.max ? esc(c.max) : ''}">
    <input class="bc-input" data-f="reward" placeholder="รางวัล เช่น 300 ${esc(shopCfg().currency?.name || 'Coin')}" value="${esc(c?.reward || '')}">
    <div class="bc-btns"><button class="bc-btn" data-primary data-act="mSave" data-id="${c ? esc(id) : ''}">${c ? 'บันทึก' : 'เพิ่มภารกิจ'}</button>
    <button class="bc-btn ghost" data-act="cancelForm">ยกเลิก</button></div></div>`;
}

function activityChat(c, chatId) {
  const character = c.groupId ? ['group', c.groupId] : ['character', c.characters?.[c.characterId]?.avatar || c.name2];
  return c.chatMetadata?.[EXT_ID]?.activitySource || JSON.stringify([...character, chatId]);
}

const rewardInFlight = new WeakSet();

function recoverRecentPoints(c, meta) {
  if (meta.pointRecoveryVersion || rewardInFlight.has(meta) || !progressStore) return;
  const indices = [];
  for (let i = c.chat.length - 1; i >= (meta.campaign?.start || 0) && indices.length < 3; i--) {
    const message = c.chat[i];
    if (message?.is_user && !message.is_system && message.mes?.trim()) indices.unshift(i);
  }
  if (!indices.length) return;
  rewardInFlight.add(meta);
  void awardActivity(indices).then(success => {
    if (success && ctx().chatMetadata?.[EXT_ID] === meta) {
      meta.pointRecoveryVersion = 1;
      save();
    }
  }).finally(() => rewardInFlight.delete(meta));
}

async function awardActivity(playerIndices = []) {
  const c = ctx();
  const chatId = c.getCurrentChatId?.() ?? c.chatId;
  if (!progressStore || chatId == null) return false;
  const chat = activityChat(c, chatId);
  const cached = progressStore.get();
  const missions = Object.entries(c.chatMetadata === lastMd ? cur?.state?.mission || {} : {})
    .filter(([id, mission]) => (mission.completed || stOf(mission) === 'done') && !Object.hasOwn(cached.missions, JSON.stringify([chat, id])))
    .filter(([id]) => !cur?.baseline?.completed?.includes(id))
    .map(([id, mission]) => [id, mission.completionRank || mission.rank]);
  const replies = playerIndices.flatMap(index => {
    if (!Number.isInteger(index) || index < (c.chatMetadata?.[EXT_ID]?.campaign?.start || 0)) return [];
    const player = c.chat[index];
    if (!player?.is_user || player.is_system || !player.mes?.trim()) return [];
    const key = [index, player.send_date ?? ''];
    return Object.hasOwn(cached.replies, JSON.stringify([chat, key])) ? [] : [key];
  });
  if (!missions.length && !replies.length) return true;
  try {
    const result = await progressStore.update(account => {
      const outcome = grantActivity(account, chat, missions, replies[0]);
      for (const reply of replies.slice(1)) outcome.points += grantActivity(account, chat, [], reply).points;
      return outcome;
    });
    if (result?.levels) toast('success', `เลเวลอัป! +${result.levels * POINTS_PER_LEVEL} Point`);
    return !!result;
  } catch (error) {
    console.warn('[Bot Console] points update failed', error);
    return false;
  }
}

function accountCard() {
  const { xp, points } = progressStore.get();
  const step = xp % XP_PER_LEVEL;
  return `<section class="bc-card bc-account"><div class="bc-line">
    <div><div class="bc-h">บัญชี${progressStore.isOnline() ? ' · ซิงค์กับเซิร์ฟเวอร์แล้ว' : ' · ออฟไลน์ (จะซิงค์เมื่อเชื่อมต่อได้)'}</div><b class="bc-account-level">เลเวล ${accountLevel(xp)}</b></div>
    <b class="bc-account-points"><i class="fa-solid fa-gem" aria-hidden="true"></i> ${fmtMoney(points)} Point</b></div>
    <progress class="bc-account-xp" aria-label="ความคืบหน้าเลเวลบัญชี" value="${step}" max="${XP_PER_LEVEL}"></progress>
    <div class="bc-line"><span class="bc-dim">${step} / ${XP_PER_LEVEL} EXP</span>
    ${tab === 'decorations' ? '' : '<button type="button" class="bc-btn sm ghost" data-tab="decorations">ร้านแต้ม</button>'}</div></section>`;
}

function viewDecorations() {
  if (!cur?.journey) return accountCard() + '<div class="bc-card bc-coming-soon">Coming Soon</div>';
  const {points,owned} = progressStore.get();
  const collected = owned.includes(HIMEKO.id);
  const active = activeSkin() === HIMEKO.id;
  return accountCard() + `<section class="bc-card hm-offer"><img src="${esc(THEMES_URL + HIMEKO.wall)}" alt=""><div><small>ธีม HSR</small><h2>Himeko</h2>
    <p>${collected ? 'แลกแล้ว' : HIMEKO.price + ' Point'}</p>
    <button type="button" class="bc-btn sm ghost" data-act="previewSkin" data-v="${HIMEKO.id}" data-pack="${HIMEKO.id}">ดูตัวอย่าง</button>
    <button type="button" class="bc-btn sm" data-act="${collected ? 'setSkin' : 'redeemHimeko'}" data-v="${HIMEKO.id}"
      ${active || (!collected && points < HIMEKO.price) ? 'disabled' : ''}>${active ? 'กำลังใช้งาน' : collected ? 'ใช้ธีม' : 'แลกธีม'}</button>
    ${!collected && points < HIMEKO.price ? '<small>ขาดอีก ' + (HIMEKO.price - points) + ' Point</small>' : ''}</div></section>`;
}

function missionCard(id, m) {
  const meta = getMeta();
  const st = stOf(m);
  if (st === 'done' && m.completed) m = { ...m, rank: m.completionRank || m.rank, progress: m.completionProgress || m.progress };
  const conf = shopCfg();
  const cu = conf.currency?.name || 'Coin';
  const b = parseBar(m.progress);
  const amount = rewardAmount(m.reward, cu);
  const claimed = !!meta.mClaimed[id];
  const stChip = st === 'done' ? '<span class="bc-chip here">สำเร็จ</span>' : st === 'failed' ? '<span class="bc-chip bad">ล้มเหลว</span>' : '';
  const prog = b
    ? `<div class="bc-line"><span class="bc-dim">ความคืบหน้า</span><span class="bc-num sm">${esc(b.cur)}<small>/${esc(b.max)}</small></span></div>${barHtml(m.progress)}`
    : m.progress
      ? `<div class="bc-line"><span class="bc-dim">ความคืบหน้า</span><span>${esc(m.progress)}</span></div>`
      : '';
  const reward = m.reward
    ? `<div class="bc-reward"><i class="fa-solid ${esc(conf.currency?.icon || 'fa-coins')}"></i><span>${esc(m.reward)}</span></div>`
    : '';
  const btn = (act, label, ico, cls = '') => `<button class="bc-btn sm ${cls}" data-act="${act}" data-id="${esc(id)}"><i class="fa-solid ${ico}"></i>${label}</button>`;
  const acts = [];
  if (st === 'active') {
    if (m.custom && b && b.cur < b.max) acts.push(btn('mPlus', '+1', 'fa-plus', 'ghost'));
    acts.push(btn('mDone', 'สำเร็จ', 'fa-check'), btn('mFail', 'ล้มเหลว', 'fa-xmark', 'ghost'));
  } else {
    if (st === 'done' && amount && !claimed) acts.push(btn('mClaim', `รับรางวัล +${fmtMoney(amount)}`, 'fa-gift'));
    if (st === 'done' && amount && claimed) acts.push('<span class="bc-chip">รับรางวัลแล้ว</span>');
    acts.push(btn('mReopen', 'เปิดใหม่', 'fa-rotate-left', 'ghost'));
  }
  const tools = m.custom
    ? `<span class="bc-tools"><button class="bc-ico" data-act="mEdit" data-id="${esc(id)}" title="แก้ไข"><i class="fa-solid fa-pen"></i></button>
       <button class="bc-ico" data-act="mDel" data-id="${esc(id)}" title="ลบ"><i class="fa-solid fa-trash"></i></button></span>`
    : '';
  return `<div class="bc-card bc-mission ${st}"><div class="bc-line"><b class="bc-mt">${esc(m.title || id)}</b>${tools}</div>
    <div class="bc-tags">${m.rank ? `<span class="bc-chip">${esc(m.rank)}</span>` : ''}${stChip}<span class="bc-chip">+${missionExp(m.rank)} EXP บัญชี</span>${m.giver ? `<span class="bc-chip">จาก ${esc(m.giver)}</span>` : ''}${m.custom ? '<span class="bc-chip">ของฉัน</span>' : ''}</div>
    ${m.objective ? `<div class="bc-mobj">${esc(m.objective)}</div>` : ''}${prog}${reward}
    ${m.log ? `<div class="bc-dim bc-mlog">${esc(m.log)}</div>` : ''}
    <div class="bc-btns bc-macts">${acts.join('')}</div></div>`;
}

async function genBoard() {
  const meta = getMeta();
  if (!meta || !cur || boardBusy) return;
  if (isTouhou()) {
    const titles = [
      ...Object.values(cur.state.mission || {}), ...Object.values(cur.state.touhouMissionOffers || {}), ...meta.board.offers,
    ].map(offer => offer.title);
    const offers = touhouLocalBoard(cur.state.player, [...titles, ...meta.board.declined]);
    const deferred = meta.board.offers.filter(offer => offer.deferred);
    meta.board.offers = [...deferred, ...offers.map(offer => ({ ...offer, id: newItemId() }))];
    boardErr = offers.length ? null : 'ยังไม่มีภารกิจใหม่สำหรับพื้นที่นี้';
    saveNow();
    if (open && tab === 'mission' && !formOpen()) render();
    syncTouhouMissionPopup();
    return;
  }
  if (mainBusy()) { toast('warning', 'รอให้บอทตอบจบก่อน'); return; }
  const md = ctx().chatMetadata;
  const ep = epoch;
  const ms = Object.values(cur.state.mission || {});
  const titles = (f) => ms.filter(f).map((m) => m.title).filter(Boolean);
  boardBusy = true;
  boardErr = null;
  if (open && tab === 'mission' && !formOpen()) render();
  try {
    const prompt = buildBoardPrompt({
      user: userName(), player: cur.state.player, rels: Object.keys(cur.state.rel || {}),
      active: titles((m) => stOf(m) === 'active'),
      avoid: [...titles((m) => stOf(m) !== 'active'), ...meta.board.declined, ...meta.board.offers.map((o) => o.title)],
      currency: shopCfg().currency?.name || 'Coin',
    });
    const raw = await withoutPhoneCtx(() => quiet(prompt));
    if (ctx().chatMetadata !== md || ep !== epoch) return;
    const offers = parseBoard(raw);
    if (!offers.length) throw new Error('โมเดลตอบกลับมาในรูปแบบที่อ่านไม่ได้ ลองอีกครั้ง');
    meta.board.offers = offers.map(offer => ({ ...offer, id: newItemId() }));
    saveNow();
  } catch (e) {
    console.warn('[Bot Console] board failed', e);
    if (ep === epoch && !e?.cancelled) boardErr = String(e?.message || e);
  } finally {
    if (ep === epoch) {
      boardBusy = false;
      if (open && tab === 'mission' && !formOpen()) render();
    }
  }
}

function offerCard(o) {
  const cu = shopCfg().currency?.name || 'Coin';
  return `<div class="bc-card bc-offer"><div class="bc-line"><b class="bc-mt">${esc(o.title)}</b></div>
    <div class="bc-tags">${o.rank ? `<span class="bc-chip">${esc(o.rank)}</span>` : ''}${o.giver ? `<span class="bc-chip">จาก ${esc(o.giver)}</span>` : ''}${o.steps ? `<span class="bc-chip">${o.steps} ขั้น</span>` : ''}</div>
    ${o.objective ? `<div class="bc-mobj">${esc(o.objective)}</div>` : ''}
    ${o.reward ? `<div class="bc-reward"><i class="fa-solid ${esc(shopCfg().currency?.icon || 'fa-coins')}"></i><span>${fmtMoney(o.reward)} ${esc(cu)}</span></div>` : ''}
    <div class="bc-btns bc-macts">${isTouhou() ? `<button class="bc-btn sm" data-act="bReview" data-id="${esc(o.id)}"><i class="fa-solid fa-scroll"></i>พิจารณาข้อเสนอ</button>` : `<button class="bc-btn sm" data-act="bAccept" data-id="${esc(o.id)}"><i class="fa-solid fa-check"></i>รับภารกิจ</button>
    <button class="bc-btn sm ghost" data-act="bDecline" data-id="${esc(o.id)}"><i class="fa-solid fa-xmark"></i>ปฏิเสธ</button>`}</div></div>`;
}

function boardHtml() {
  const offers = getMeta().board.offers;
  const btn = `<button class="bc-btn sm" data-act="bGen" ${boardBusy ? 'disabled' : ''}><i class="fa-solid fa-wand-magic-sparkles"></i>${offers.length ? 'สร้างใหม่' : 'ดูภารกิจใหม่'}</button>`;
  const busy = boardBusy
    ? '<div class="bc-card"><b>กำลังคิดภารกิจจากสถานการณ์ตอนนี้…</b><div class="bc-btns" style="margin-top:8px"><button class="bc-btn ghost sm" data-act="genCancel">ยกเลิก</button></div></div>'
    : '';
  const err = boardErr && !boardBusy ? `<div class="bc-card"><b>สร้างภารกิจไม่สำเร็จ</b><div class="bc-dim">${esc(boardErr)}</div></div>` : '';
  return `<div class="bc-sec"><span>กระดานภารกิจ</span><em class="bc-count">${offers.length}</em><i class="bc-fill"></i>${btn}</div>${busy}${err}${offers.map(offerCard).join('')}`;
}

function touhouPendingOffers() {
  if (!isTouhou()) return [];
  return touhouPendingMissions(cur.state, getMeta()?.touhouMissionChoices);
}

function syncTouhouMissionPopup() {
  if (!missionPopup) return;
  const meta = isTouhou() ? getMeta() : null;
  const story = touhouPendingOffers();
  const board = meta?.board.offers || [];
  const { offer: id, source } = missionPopup.dataset;
  const current = source === 'board' ? board.some(item => item.id === id) : story.some(([key]) => key === id);
  if (missionPopup.open && !current) missionPopup.close();
  if (missionPopup.open || generationType || isGenerating() || quietTasks || document.hidden) return;
  const newBoard = board.find(offer => !offer.deferred);
  if (newBoard) {
    openTouhouMissionOffer(newBoard.id, newBoard, 'board');
    return;
  }
  const next = story.find(([key]) => !meta?.touhouMissionChoices?.[key]);
  if (next) openTouhouMissionOffer(...next);
}

function openTouhouMissionOffer(id, offer, source = 'story') {
  missionPopup.dataset.offer = id;
  missionPopup.dataset.source = source;
  missionPopup.dataset.skin = activeSkin();
  missionPopup.querySelector('.th-mission-source').textContent = source === 'board' ? 'กระดานภารกิจ' : 'ภารกิจในเนื้อเรื่อง';
  missionPopup.querySelector('.th-popup-seal').innerHTML = touhouGlyph(activeSkin());
  missionPopup.querySelector('#th-mission-title').textContent = offer.title;
  missionPopup.querySelector('.th-mission-body').innerHTML = touhouMissionDetails(source === 'board'
    ? { ...offer, reward: offer.reward ? `${fmtMoney(offer.reward)} Mon` : '' }
    : offer);
  if (!missionPopup.open) missionPopup.showModal();
}

function decideBoardOffer(offer, choice) {
  const meta = getMeta();
  if (!meta || !offer) return;
  if (choice === 'later') {
    offer.deferred = true;
  } else {
    if (choice === 'accept') {
      const currency = shopCfg().currency?.name || 'Coin';
      meta.mCustom[`u-${newItemId().slice(2)}`] = {
        title: offer.title, rank: offer.rank, objective: offer.objective, giver: offer.giver, status: '', cur: 0,
        max: offer.steps || 0, reward: offer.reward ? `${offer.reward} ${currency}` : '',
        ...(isTouhou() && offer.location ? { location: offer.location } : {}),
      };
      addEvent(`${userName()} accepted a new mission: "${offer.title}"${offer.objective ? ` - ${offer.objective}` : ''}${offer.giver ? ` (asked by ${offer.giver})` : ''}.`);
      toast('success', `รับภารกิจ “${offer.title}” แล้ว`);
    } else {
      meta.board.declined.push(offer.title);
      if (meta.board.declined.length > 30) meta.board.declined.shift();
    }
    meta.board.offers = meta.board.offers.filter(item => item.id !== offer.id);
  }
  if (isTouhou() || choice === 'accept') rebuild();
  if (open) render();
  saveNow();
}

function decideTouhouMission(choice) {
  const { offer: id, source } = missionPopup.dataset;
  missionPopup.close();
  if (ctx().chatMetadata !== lastMd || resolveProfile()?.id !== 'touhou') return;
  const meta = getMeta();
  if (source === 'board') {
    decideBoardOffer(meta.board.offers.find(offer => offer.id === id), choice);
    return;
  }
  const offer = touhouPendingOffers().find(([key]) => key === id)?.[1];
  if (!offer) return;
  if (choice === 'accept') {
    meta.manual.push({ at: ctx().chat.length, patch: { mission: { [id]: { ...offer, status: 'active' } } } });
  }
  (meta.touhouMissionChoices ||= {})[id] = choice === 'accept' ? 'accepted' : choice;
  rebuild();
  if (open && tab === 'mission') render();
  saveNow();
  if (choice === 'accept') toast('success', `รับภารกิจ “${offer.title}” แล้ว`);
}

function mountTouhouMissionPopup() {
  missionPopup = document.createElement('dialog');
  missionPopup.className = 'th-mission-popup';
  missionPopup.setAttribute('aria-labelledby', 'th-mission-title');
  missionPopup.innerHTML = `
    <header>
      <div class="th-popup-seal" aria-hidden="true"></div>
      <div><span class="th-mission-source"></span><h2 id="th-mission-title"></h2></div>
    </header>
    <div class="th-mission-body"></div>
    <footer>
      <button type="button" data-th-decision="accept"><i class="fa-solid fa-check" aria-hidden="true"></i>ยอมรับ</button>
      <button type="button" data-th-decision="declined"><i class="fa-solid fa-xmark" aria-hidden="true"></i>ปฏิเสธ</button>
      <button type="button" data-th-decision="later" autofocus><i class="fa-solid fa-bookmark" aria-hidden="true"></i>คิดดูก่อน</button>
    </footer>`;
  missionPopup.addEventListener('click', event => {
    const button = event.target.closest('[data-th-decision]');
    if (button) decideTouhouMission(button.dataset.thDecision);
  });
  missionPopup.addEventListener('cancel', event => {
    event.preventDefault();
    decideTouhouMission('later');
  });
  document.body.appendChild(missionPopup);
  document.addEventListener('visibilitychange', () => {
    syncTouhouMissionPopup();
    showTouhouRelationshipChanges();
  });
}


function clearTouhouRelationshipPopup() {
  clearTimeout(relationPopupTimer);
  if (relationPopup) hideRelationshipNotice(relationPopup);
}

function showTouhouRelationshipChanges() {
  if (!relationPopup || !isTouhou() || !pendingRelationshipChanges.size || missionPopup?.open ||
      generationType || isGenerating() || quietTasks || document.hidden) return;
  relationPopup.dataset.skin = activeSkin();
  relationPopup.querySelector('.th-relation-status').innerHTML = [...pendingRelationshipChanges.values()]
    .map(change => touhouRelationshipChangeHtml(change, avatarCircle(change.name, relOf(change.name)))).join('');
  showRelationshipNotice(relationPopup);
  pendingRelationshipChanges.clear();
  clearTimeout(relationPopupTimer);
  relationPopupTimer = setTimeout(clearTouhouRelationshipPopup, 7200);
}

function mountTouhouRelationshipPopup() {
  relationPopup = document.createElement('aside');
  relationPopup.className = 'th-relation-popup';
  relationPopup.setAttribute('popover', 'manual');
  relationPopup.hidden = true;
  relationPopup.setAttribute('aria-label', 'ความสัมพันธ์เปลี่ยนแปลง');
  relationPopup.innerHTML = `
    <header><span><i class="fa-solid fa-heart" aria-hidden="true"></i> ความสัมพันธ์เปลี่ยนแปลง</span>
      <button type="button" aria-label="ปิดแจ้งเตือน"><i class="fa-solid fa-xmark" aria-hidden="true"></i></button></header>
    <div class="th-relation-status" role="status" aria-live="polite" aria-atomic="true"></div>`;
  relationPopup.querySelector('button').addEventListener('click', clearTouhouRelationshipPopup);
  relationPopup.addEventListener('error', event => {
    if (event.target.classList.contains('bc-rimg')) event.target.remove();
  }, true);
  document.body.appendChild(relationPopup);
}


function touhouMissionOffersHtml() {
  const offers = touhouPendingOffers();
  if (!offers.length) return '';
  return `<div class="bc-sec"><span>ข้อเสนอที่รอตัดสินใจ</span><em class="bc-count">${offers.length}</em><i class="bc-fill"></i></div>
    ${offers.map(([id, offer]) => `<div class="bc-card th-mission-offer">
      <b class="bc-mt">${esc(offer.title)}</b>${touhouMissionDetails(offer)}
      <button type="button" class="bc-btn sm" data-act="thReviewMission" data-id="${esc(id)}">พิจารณาข้อเสนอ</button>
    </div>`).join('')}`;
}


function viewMission() {
  const all = Object.entries(cur.state.mission || {});
  const group = (st) => all.filter(([, m]) => stOf(m) === st);
  const act = group('active');
  const done = group('done');
  const fail = group('failed');
  const head = (label, n, extra = '') => `<div class="bc-sec"><span>${label}</span><em class="bc-count">${n}</em><i class="bc-fill"></i>${extra}</div>`;
  const add = '<button class="bc-btn sm" data-act="mNew"><i class="fa-solid fa-plus"></i>เพิ่ม</button>';
  const cards = (list) => list.map(([id, m]) => (missionForm === id ? missionFormHtml(id) : missionCard(id, m))).join('');
  return `${isTouhou() ? touhouMissionOffersHtml() : ''}${boardHtml()}${head('กำลังทำ', act.length, add)}${missionForm === '@new' ? missionFormHtml('@new') : ''}${cards(act) || (missionForm === '@new' ? '' : empty('ยังไม่มีภารกิจที่กำลังทำ'))}
    ${done.length ? head('สำเร็จแล้ว', done.length) + cards(done) : ''}${fail.length ? head('ล้มเหลว', fail.length) + cards(fail) : ''}`;
}

function collectAppts() {
  const meta = getMeta();
  const out = (cur.baseline?.appointments || []).map(a => ({ ...a, ...meta.apptState[a.key] }));
  const seen = new Set(out.map(a => a.key));
  for (const m of campaignChat(ctx().chat || [], meta)) {
    if (!m || m.is_user || m.is_system) continue;
    for (const a of parseAppts(m.mes)) {
      const key = apptKey(a);
      if (seen.has(key)) continue;
      seen.add(key);
      const st = meta.apptState[key] || {};
      out.push({ ...a, key, src: 'bot', status: st.status || 'upcoming', notified: !!st.notified });
    }
  }
  for (const a of meta.appts) out.push({ ...a, key: a.id, src: 'me', status: a.status || 'upcoming', notified: !!a.notified });
  return out;
}

const refOfAppt = (a) => {
  const m = getMeta();
  if (a.src === 'me') return m.appts.find((x) => x.id === a.key);
  return m.apptState[a.key] || (m.apptState[a.key] = {});
};

const apptWhen = (a) => whenState(a, cur?.state?.player);

function checkAppts() {
  const user = userName();
  let hit = 0;
  for (const a of cur.appts) {
    if (a.status !== 'upcoming' || a.notified || apptWhen(a) !== 'due') continue;
    const ref = refOfAppt(a);
    if (!ref) continue;
    ref.notified = true;
    a.notified = true;
    hit++;
    const when = [a.date, a.time].filter(Boolean).join(' ');
    addEvent(`Reminder: ${user} has an appointment${a.who ? ` with ${a.who}` : ''}${a.place ? ` at ${a.place}` : ''}: ${a.title}${when ? ` (${when})` : ''}. It is time now; bring it up naturally if it fits the scene.`);
    const label = `${a.title}${a.who ? ` · ${a.who}` : ''}`;
    if (open) toast('info', `ถึงเวลานัดแล้ว: ${label}`);
    else showNotify('นัดหมาย', `ถึงเวลานัดแล้ว: ${label}`, 1, { icon: 'fa-calendar-check', open: () => openTab('appt') });
  }
  if (hit) save();
}

function apptFormHtml(id) {
  const a = id === '@new' ? null : getMeta().appts.find((x) => x.id === id);
  const p = cur.state.player || {};
  const names = Object.keys(cur.state.rel || {});
  return `<div class="bc-card" data-form>
    <input class="bc-input" data-f="title" placeholder="เรื่องที่นัด เช่น ดื่มชาด้วยกัน" value="${esc(a?.title || '')}">
    <input class="bc-input" data-f="who" list="bc-names" placeholder="นัดกับใคร (ไม่ใส่ก็ได้)" value="${esc(a?.who || '')}">
    <datalist id="bc-names">${names.map((n) => `<option value="${esc(n)}">`).join('')}</datalist>
    <input class="bc-input" data-f="date" placeholder="วันที่ในเรื่อง${p.date ? ` (ตอนนี้: ${esc(p.date)})` : ''}" value="${esc(a?.date || '')}">
    <input class="bc-input" data-f="time" placeholder="เวลา${p.time ? ` (ตอนนี้: ${esc(p.time)})` : ' เช่น 14:30'}" value="${esc(a?.time || '')}">
    <input class="bc-input" data-f="place" placeholder="สถานที่ (ไม่ใส่ก็ได้)" value="${esc(a?.place || '')}">
    <div class="bc-btns"><button class="bc-btn" data-primary data-act="aSave" data-id="${a ? esc(id) : ''}">${a ? 'บันทึก' : 'เพิ่มนัดหมาย'}</button>
    <button class="bc-btn ghost" data-act="cancelForm">ยกเลิก</button></div></div>`;
}

function apptCard(a) {
  const st = apptWhen(a);
  const when = [a.date, a.time].filter(Boolean).join(' ');
  const upcoming = a.status === 'upcoming';
  const chip = !upcoming
    ? `<span class="bc-chip ${a.status === 'done' ? 'here' : 'bad'}">${a.status === 'done' ? 'เสร็จแล้ว' : 'ยกเลิก'}</span>`
    : st === 'due' ? '<span class="bc-chip here">ถึงเวลาแล้ว</span>' : st === 'late' ? '<span class="bc-chip bad">เลยกำหนด</span>' : '';
  const btn = (act, label, ico, cls = '') => `<button class="bc-btn sm ${cls}" data-act="${act}" data-key="${esc(a.key)}"><i class="fa-solid ${ico}"></i>${label}</button>`;
  const acts = upcoming ? btn('aDone', 'เสร็จแล้ว', 'fa-check') + btn('aCancel', 'ยกเลิก', 'fa-xmark', 'ghost') : btn('aReopen', 'เปิดใหม่', 'fa-rotate-left', 'ghost');
  const tools = a.src === 'me'
    ? `<span class="bc-tools"><button class="bc-ico" data-act="aEdit" data-key="${esc(a.key)}" title="แก้ไข"><i class="fa-solid fa-pen"></i></button>
       <button class="bc-ico" data-act="aDel" data-key="${esc(a.key)}" title="ลบ"><i class="fa-solid fa-trash"></i></button></span>`
    : '';
  return `<div class="bc-card bc-appt ${upcoming ? st : 'past'}"><div class="bc-line"><b class="bc-mt">${esc(a.title || '(ไม่มีชื่อ)')}</b>${tools}</div>
    <div class="bc-tags">${when ? `<span class="bc-chip">${esc(when)}</span>` : ''}${chip}${a.who ? `<span class="bc-chip">${esc(a.who)}</span>` : ''}<span class="bc-chip">${a.src === 'bot' ? 'จากบอท' : 'ของฉัน'}</span></div>
    ${a.place ? `<div class="bc-place"><i class="fa-solid fa-location-dot"></i>${esc(a.place)}</div>` : ''}
    <div class="bc-btns bc-macts">${acts}</div></div>`;
}

function viewAppt() {
  const list = cur.appts || [];
  const order = { due: 0, soon: 1, unknown: 2, late: 3 };
  const up = list.filter((a) => a.status === 'upcoming').sort((x, y) => order[apptWhen(x)] - order[apptWhen(y)]);
  const past = list.filter((a) => a.status !== 'upcoming');
  const head = (label, n, extra = '') => `<div class="bc-sec"><span>${label}</span><em class="bc-count">${n}</em><i class="bc-fill"></i>${extra}</div>`;
  const add = '<button class="bc-btn sm" data-act="aNew"><i class="fa-solid fa-plus"></i>เพิ่ม</button>';
  const cards = (arr) => arr.map((a) => (apptForm === a.key && a.src === 'me' ? apptFormHtml(a.key) : apptCard(a))).join('');
  return `${head('นัดหมาย', up.length, add)}${apptForm === '@new' ? apptFormHtml('@new') : ''}${cards(up) || (apptForm === '@new' ? '' : empty('ยังไม่มีนัดหมาย'))}
    ${past.length ? head('ผ่านไปแล้ว', past.length) + cards(past) : ''}`;
}

function msgsHtml(th, key) {
  const msgs = th?.msgs || [];
  if (!msgs.length && !phoneBusy[key]) {
    return `<div class="bcp-empty">ยังไม่มีข้อความ<br>พิมพ์ทักได้เลย หรือให้เขาทักมาก่อน
      <div class="bc-btns"><button class="bc-btn sm" data-act="phoneInitiate"><i class="fa-solid fa-comment-dots"></i>ให้เขาทักมา</button></div></div>`;
  }
  let lastDay = null;
  const out = msgs.map((m) => {
    const day = m.sd && m.sd !== lastDay ? `<div class="bcp-day"><span>${esc(m.sd)}</span></div>` : '';
    if (m.sd) lastDay = m.sd;
    const sel = phoneSel === m.id;
    const tools = sel
      ? `<div class="bcp-mtools"><button class="bc-ico" data-act="msgEdit" data-id="${m.id}" title="แก้ไข"><i class="fa-solid fa-pen"></i></button>
         <button class="bc-ico" data-act="msgDel" data-id="${m.id}" title="ลบ"><i class="fa-solid fa-trash"></i></button></div>`
      : '';
    return `${day}<div class="bcp-m ${m.from === 'me' ? 'me' : 'them'}${sel ? ' sel' : ''}" data-act="msgSel" data-id="${m.id}">
      <div class="bcp-b">${esc(m.text).replace(/\n/g, '<br>')}</div><span class="bcp-t">${esc(m.st || clock(m.ts))}</span>${tools}</div>`;
  });
  if (phoneBusy[key]) out.push('<div class="bcp-m them"><div class="bcp-b typing"><i></i><i></i><i></i></div><button class="bcp-cancel" data-act="genCancel">ยกเลิก</button></div>');
  return out.join('');
}

function viewPhoneList() {
  const meta = getMeta();
  const map = new Map();
  for (const [n, r] of Object.entries(cur.state.rel || {})) map.set(keyOf(n), { name: n, r });
  for (const [k, th] of Object.entries(meta.phone.threads)) if (!map.has(k) && th.msgs.length) map.set(k, { name: th.name, r: null });
  const rows = [...map.entries()].map(([k, e]) => ({ ...e, th: meta.phone.threads[k] }));
  const chats = rows.filter((x) => x.th?.msgs.length).sort((a, b) => b.th.updated - a.th.updated);
  const rest = rows.filter((x) => !x.th?.msgs.length);

  const row = (x) => {
    const last = lastOf(x.th?.msgs);
    const typing = phoneBusy[keyOf(x.name)];
    const prev = typing ? 'กำลังพิมพ์…' : last ? `${last.from === 'me' ? 'คุณ: ' : ''}${last.text.replace(/\s+/g, ' ')}` : x.r?.type || 'ยังไม่เคยคุยกัน';
    const here = hereStatus(x.name).here;
    return `<button class="bcp-row" data-act="phoneOpen" data-name="${esc(x.name)}">${avatarCircle(x.name, x.r, here ? 'here' : '')}
      <span class="bcp-mid"><b>${esc(x.name)}</b><span class="bcp-prev${typing ? ' typing' : ''}">${esc(prev)}</span></span>
      <span class="bcp-end">${last ? `<small>${esc(last.st || clock(last.ts))}</small>` : ''}${x.th?.unread ? `<em class="bcp-unread">${x.th.unread}</em>` : ''}</span></button>`;
  };
  const head = (label, n, extra = '') => `<div class="bc-sec"><span>${label}</span><em class="bc-count">${n}</em><i class="bc-fill"></i>${extra}</div>`;
  const addBtn = '<button class="bc-btn sm" data-act="phoneNew"><i class="fa-solid fa-user-plus"></i>เพิ่ม</button>';
  const form = phoneForm
    ? `<div class="bc-card" data-form><input class="bc-input" data-f="name" placeholder="ชื่อตัวละครที่จะเพิ่มในรายชื่อ">
        <div class="bc-btns"><button class="bc-btn" data-primary data-act="phoneContactCreate">เพิ่มรายชื่อ</button>
        <button class="bc-btn ghost" data-act="cancelForm">ยกเลิก</button></div></div>`
    : '';
  const none = !rows.length ? empty(isTouhou()
    ? 'ยังไม่มีรายชื่อ<br>กด “เพิ่ม” หรือเลือกตัวละครจากแอปความสัมพันธ์'
    : 'ยังไม่มีรายชื่อ<br>กด “เพิ่ม” หรือให้บอทส่งแท็ก <code>HI_Char</code>') : '';
  return `<div class="bcp-screen">${form}${chats.length ? head('การสนทนา', chats.length) + chats.map(row).join('') : ''}
    ${head('รายชื่อ', rest.length, addBtn)}${rest.map(row).join('')}${none}</div>`;
}

function viewPhoneThread() {
  const meta = getMeta();
  const key = keyOf(phoneName);
  const th = threadOf(meta.phone, phoneName);
  if (th) th.unread = 0;
  const name = th?.name || phoneName;
  const here = hereStatus(name).here;
  const busy = !!phoneBusy[key];
  const draft = phoneDraft[key] || '';
  return `<div class="bcp-thread">
    <div class="bcp-bar"><button class="bc-ico" data-act="phoneBack" title="กลับ"><i class="fa-solid fa-chevron-left"></i></button>
      ${avatarCircle(name, relOf(name), here ? 'here' : '')}
      <div class="bcp-who"><b>${esc(name)}</b><span class="bcp-sub${here ? ' here' : ''}"><i class="fa-solid fa-circle"></i>${here ? 'อยู่ในฉากเดียวกัน' : 'ไม่อยู่ในฉาก'}</span></div>
      <button class="bc-ico" data-act="phoneInitiate" title="ให้เขาทักมา"><i class="fa-solid fa-comment-dots"></i></button>
      <button class="bc-ico" data-act="phoneRegen" title="ให้ตอบใหม่"><i class="fa-solid fa-rotate-right"></i></button>
      <button class="bc-ico" data-act="phoneClear" title="ล้างแชทนี้"><i class="fa-solid fa-trash"></i></button></div>
    <div class="bcp-msgs">${msgsHtml(th, key)}</div>
    <div class="bcp-comp"><textarea class="bcp-ta" rows="1" data-key="${esc(key)}" placeholder="ข้อความถึง ${esc(name)}">${esc(draft)}</textarea>
      <button class="bcp-send${busy ? ' busy' : ''}" data-act="phoneSend" title="ส่ง" ${busy ? 'disabled' : ''}><i class="fa-solid fa-paper-plane"></i></button></div></div>`;
}

function viewPhone() {
  return `<div class="bcp">${phoneName ? viewPhoneThread() : viewPhoneList()}</div>`;
}

const socialEnabled = () => ['hi3', 'hsr', 'touhou'].includes(cur?.profile.id);

function viewSocial() {
  return socialView(cur.feed, socialThread, socialDraft, userName(),
    (name, player) => player ? avatarCircle(name, { avatar: getMeta().me.avatar || getPersonaAvatarUrl() }) : avatarCircle(name, relOf(name)),
    getMeta().socialReactions);
}

const isDisplayOnly = (s) => !!s.markdownOnly && !s.promptOnly;

const HIDE_FROM_LIST = [/^reg[ae]x\s*hide$/i, /^omega console/i, /^personnel create$/i, /^dossier$/i];
const HSR_HIDE_FROM_LIST = /^(?:Trailblaze Dossier|Phone|Trailblaze Create|Skill)$/i;

function listRegex() {
  const c = ctx();
  const out = [];
  const g = c.extensionSettings?.regex;
  if (Array.isArray(g)) g.forEach((s, i) => out.push({ scope: 'global', key: s.id || `#${i}`, s }));
  const cid = c.characterId;
  const sc = cid !== undefined ? c.characters?.[cid]?.data?.extensions?.regex_scripts : null;
  if (Array.isArray(sc)) sc.forEach((s, i) => out.push({ scope: 'char', key: s.id || `#${i}`, s }));
  return out;
}

function findRegex(scope, key) {
  return listRegex().find((r) => r.scope === scope && String(r.key) === String(key));
}

function isGenerating() {
  const el = document.querySelector('#mes_stop');
  return !!el && getComputedStyle(el).display !== 'none';
}

const HELPER_PREFIX = 'BC off · ';
const isHelper = (s) => !!s.bcHelperFor || String(s.scriptName || '').startsWith(HELPER_PREFIX);

const PLAIN_HTML = new Set(('div span p br b i u s em strong style script img a details summary table thead tbody tr td th ul ol li ' +
  'h1 h2 h3 h4 h5 h6 center font svg path g defs rect circle line html body head section article header footer code pre ' +
  'blockquote hr button input label small sup sub marquee video audio source canvas').split(' '));

function tagsOf(script) {
  const src = String(script.findRegex || '').replace(/\\/g, '');
  const names = [...src.matchAll(/<\s*\/?\s*([A-Za-z][\w-]*)/g)].map((m) => m[1]);
  return [...new Set(names)].filter((n) => !PLAIN_HTML.has(n.toLowerCase()));
}

function regexArray(scope) {
  const c = ctx();
  return scope === 'global' ? c.extensionSettings?.regex : c.characters?.[c.characterId]?.data?.extensions?.regex_scripts;
}

async function persistRegex(scope) {
  const c = ctx();
  if (scope === 'global') (c.saveSettingsDebounced || (() => {}))();
  else await c.writeExtensionField(c.characterId, 'regex_scripts', regexArray('char'));
}

async function setRegexEnabled(scope, key, enabled) {
  if (regexBusy) return false;
  const r = findRegex(scope, key);
  if (!r || !isDisplayOnly(r.s)) return false;
  if (isGenerating()) {
    try { toastr.warning('รอให้บอทตอบจบก่อนค่อยสลับ UI'); } catch { }
    return false;
  }
  const arr = regexArray(scope);
  if (!Array.isArray(arr)) return false;
  regexBusy = true;
  const snapshot = JSON.stringify(arr);
  const name = r.s.scriptName;
  try {
    for (let i = arr.length - 1; i >= 0; i--) if (arr[i].bcHelperFor === name) arr.splice(i, 1);
    if (enabled) {
      r.s.disabled = false;
    } else {
      r.s.disabled = true;
      const twin = JSON.parse(JSON.stringify(r.s));
      Object.assign(twin, {
        id: globalThis.crypto?.randomUUID?.() || `bc-${Date.now()}`,
        scriptName: HELPER_PREFIX + name,
        bcHelperFor: name,
        replaceString: '',
        disabled: false,
      });
      arr.push(twin);
    }
    await persistRegex(scope);
    await ctx().reloadCurrentChat?.();
  } catch (e) {
    console.error('[Bot Console] regex toggle failed', e);
    arr.splice(0, arr.length, ...JSON.parse(snapshot));
    try { toastr.error('สลับ UI ไม่สำเร็จ'); } catch { }
    return false;
  } finally {
    regexBusy = false;
  }
  return true;
}

function toggleList() {
  return listRegex().filter(({ s }) => {
    if (isTouhou() && tagsOf(s).some(tag => /^(Char_Create|Personnel_Dossier)$/i.test(tag))) return false;
    const name = String(s.scriptName || '').trim();
    return !isHelper(s) && !HIDE_FROM_LIST.some(re => re.test(name)) &&
      !(cur?.profile.id === 'hsr' && HSR_HIDE_FROM_LIST.test(name));
  });
}

function applyBlock() {
  const c = ctx();
  if (typeof c.setExtensionPrompt !== 'function') return;
  let text = '';
  if (cur) {
    const tags = new Set();
    for (const r of toggleList()) if (r.s.disabled && isDisplayOnly(r.s)) tagsOf(r.s).forEach((t) => tags.add(t));
    if (tags.size) {
      text = `[System note: the user turned these output blocks off. Do not write them in your reply at all, and do not copy them from earlier messages: ${[...tags].map((t) => `<${t}>…</${t}>`).join(', ')}. Everything else in the reply stays the same.]`;
    }
  }
  try {
    const types = c.extension_prompt_types || {};
    const roles = c.extension_prompt_roles || {};
    c.setExtensionPrompt(`${EXT_ID}_block`, text, types.IN_CHAT ?? 1, 1, false, roles.SYSTEM ?? 0);
  } catch (e) {
    console.warn('[Bot Console] block prompt failed', e);
  }
}

const MENU = [
  ['honkai track', 'Tracker'],
  ['char banner', 'Banner'],
  ['hi3 status', 'Status'],
  ['hi3 stage', 'Bond'],
  ['skill', 'Skill'],
  ['mission ui', 'Mission'],
];
const menuIndex = (r) => {
  const i = MENU.findIndex(([k]) => k === String(r.s.scriptName || '').trim().toLowerCase());
  return i < 0 ? MENU.length : i;
};

function viewUi() {
  const controls = isTouhou() ? cur.profile.uiToggles.map(({ key, label }) =>
    `<div class="bc-row"><div class="bc-v">${esc(label)}</div>
      <label class="bc-sw"><input type="checkbox" aria-label="${esc(label)}" data-act="touhouUi" data-key="${key}" ${getMeta().hidden[key] ? '' : 'checked'}><span></span></label></div>`).join('') : '';
  const all = toggleList().filter(({ s, scope }) => !isTouhou() || (scope === 'char' &&
    !tagsOf(s).some(tag => /^(Char_Create|Personnel_Dossier|TH_PROJECT_HUD)$/i.test(tag))))
    .sort((x, y) => menuIndex(x) - menuIndex(y));
  if (!all.length) return controls || empty('ยังไม่มีสคริปต์ Regex');
  return controls + all
    .map((r) => {
      const ok = isDisplayOnly(r.s);
      const i = menuIndex(r);
      const label = i < MENU.length ? MENU[i][1] : r.s.scriptName || '(ไม่มีชื่อ)';
      return `<div class="bc-row"><div class="bc-v">${esc(label)}</div>
        <label class="bc-sw"><input type="checkbox" data-act="regexToggle" data-scope="${r.scope}" data-key="${esc(r.key)}" ${r.s.disabled ? '' : 'checked'} ${ok && !regexBusy ? '' : 'disabled'}><span></span></label></div>`;
    })
    .join('');
}

const autoCfg = () => ensureAuto(getMeta().phone, (ctx().chat || []).length);

let licMsg = null;
let licDraft = '';
let licBusy = false;

const LIC_MSG = {
  clock: 'นาฬิกาของเครื่องนี้ไม่ตรงกับเวลาจริง (ช้ากว่าเวลาที่ออกรหัสเกิน 5 นาที) ตั้งเวลาเป็นอัตโนมัติแล้วลองใหม่',
  expired: 'รหัสนี้หมดเวลาสำหรับเปิดใช้แล้ว',
  signature: 'รหัสไม่ถูกต้อง (ลายเซ็นไม่ตรง) ลองคัดลอกใหม่ให้ครบทั้งบรรทัด',
  format: 'รูปแบบรหัสไม่ถูกต้อง ต้องขึ้นต้นด้วย BC1. และคัดลอกมาให้ครบ',
};

function licenseCardHtml() {
  return `<div class="bc-card"><div class="bc-h">Itemcode</div>
      <div class="bc-licrow"><input id="bc-lic" class="bc-input" type="password" aria-label="Itemcode" value="${esc(licDraft)}" autocomplete="off" autocapitalize="off" spellcheck="false" maxlength="1024" placeholder="Itemcode">
        <button class="bc-segb" data-act="licApply" ${licBusy || !licDraft.trim() ? 'disabled' : ''}><i class="fa-solid fa-unlock"></i>ใช้รหัส</button></div>
      <div id="bc-licmsg" role="status" class="bc-licmsg${licMsg ? (licMsg.ok ? ' ok' : ' bad') : ''}">${licMsg ? esc(licMsg.t) : ''}</div></div>`;
}

async function applyLicense() {
  if (licBusy) return;
  const inp = $('#bc-lic');
  const raw = inp?.value || '';
  if (!String(raw).trim()) {
    licMsg = { ok: false, t: 'กรอก Itemcode ก่อน' };
    const el = $('#bc-licmsg');
    if (el) { el.textContent = licMsg.t; el.className = 'bc-licmsg bad'; }
    return;
  }
  licBusy = true;
  const button = panel?.querySelector('[data-act="licApply"]');
  if (button) button.disabled = true;
  try {
    const existing = licenseRecords().find(record => record.key === raw.replace(/\s+/g, ''));
    if (!await setLicense(raw, { preserveActive: true, savedActivation: existing?.activation })) {
      licMsg = { ok: false, t: LIC_MSG[licenseReason()] || LIC_MSG.format };
      const el = $('#bc-licmsg');
      if (el) { el.textContent = licMsg.t; el.className = 'bc-licmsg bad'; }
      return;
    }
    storeLicense();
    saveApi();
    licDraft = '';
    licMsg = { ok: true, t: 'บันทึก Itemcode แล้ว' };
    applyCfg();
    await initMemory();
    render();
    toast('success', 'ใช้ Itemcode สำเร็จ');
  } catch (e) {
    console.warn('[Bot Console] license verification failed', e);
    licMsg = { ok: false, t: 'ตรวจสอบรหัสไม่สำเร็จ กรุณาใช้เบราว์เซอร์เวอร์ชันล่าสุด' };
    const el = $('#bc-licmsg');
    if (el) { el.textContent = licMsg.t; el.className = 'bc-licmsg bad'; }
  } finally {
    licBusy = false;
    const currentButton = panel?.querySelector('[data-act="licApply"]');
    if (currentButton) currentButton.disabled = !String(panel?.querySelector('#bc-lic')?.value || '').trim();
  }
}

function storeLicense() {
  const slot = extSlot();
  slot.licenses = licenseRecords();
  delete slot.license;
  delete slot.licenseActivation;
}

async function restoreLicenses(slot) {
  const records = Array.isArray(slot?.licenses) ? slot.licenses :
    slot?.license ? [{ key: slot.license, activation: slot.licenseActivation }] : [];
  let changed = false;
  for (const record of records) {
    if (!record?.key) continue;
    changed = await setLicense(record.key, {
      preserveActive: true, onlyMissing: true, savedActivation: record.activation,
    }) || changed;
  }
  return changed;
}

let licSyncAt = 0;
async function syncLicense() {
  if (licBusy || Date.now() - licSyncAt < 60000) return;
  licSyncAt = Date.now();
  try {
    const c = ctx();
    const headers = c.getRequestHeaders?.();
    if (!headers) return;
    const res = await fetch('/api/settings/get', { method: 'POST', headers, body: '{}', cache: 'no-cache' });
    if (!res.ok) return;
    const data = await res.json();
    const saved = typeof data?.settings === 'string' ? JSON.parse(data.settings) : data?.settings;
    const remoteSlot = saved?.extension_settings?.[EXT_ID];
    if (licBusy || !await restoreLicenses(remoteSlot)) return;
    storeLicense();
    saveApi();
    applyCfg();
    await initMemory();
    render();
    toast('success', 'พบ Itemcode ที่บันทึกไว้ในเซิร์ฟเวอร์');
  } catch (e) {
    console.warn('[Bot Console] license sync failed', e);
  }
}

function skinCardHtml() {
  const hsr = !!cur.journey;
  const touhou = isTouhou();
  const entitled = canCustomizeTheme();
  const canSetWall = canCustomizeTheme(activeSkin());
  const tile = (id, title, img, on, lock) => `<button type="button" data-pack="${id}" class="bc-skin${on ? ' on' : ''}${lock ? ' lock' : ''}" aria-pressed="${on}" ${lock ? 'aria-label="' + esc(title) + ' · ดูตัวอย่าง"' : ''} data-act="${lock ? 'previewSkin' : 'setSkin'}" data-v="${id}">
      <span class="bc-skth">${img ? `<img src="${esc(THEMES_URL + img)}" alt="" loading="lazy" decoding="async" draggable="false">` : ''}</span>${lock ? '<i class="fa-solid fa-lock bc-lk"></i>' : ''}
      ${hsrSkinById(id) ? `<span class="rail-pack-icons" aria-hidden="true">${['map','phone','settings'].map(app => `<img src="${esc(appIcon(id,app))}" alt="">`).join('')}</span>` : ''}
      <span class="bc-skn"><b>${esc(title)}</b></span></button>`;
  const active = activeSkin();
  const tiles = touhou ? [] : [tile('default', 'ปกติ', '', active === 'default', false)];
  tiles.push(...(touhou ? TOUHOU_SKINS : hsr ? HSR_SKINS : SKINS)
    .map(k => tile(k.id, k.title, k.wall, active === k.id, !entitled)));
  const wallCard = (screen, label) => `
    <div class="bc-card"><div class="bc-h">${label}</div>
      <div class="bc-wallprev" data-screen="${screen}">${wallCustom() || active !== 'default' ? '' : 'ยังไม่มีวอลเปเปอร์'}</div>
      <div class="bc-seg"><button class="bc-segb${canSetWall ? '' : ' lock'}" data-act="wallPick" data-screen="${screen}"${canSetWall ? '' : ' disabled'}><i class="fa-solid fa-image"></i>เลือกรูป</button>
        <button class="bc-segb${canSetWall ? '' : ' lock'}" data-act="wallClear" data-screen="${screen}"${canSetWall ? '' : ' disabled'}><i class="fa-solid fa-rotate-left"></i>ใช้ของสกิน</button></div>
      ${canSetWall ? '' : '<div class="bc-locknote"><i class="fa-solid fa-lock"></i>สำหรับ Premium Version</div>'}</div>
`;
  const wallpaper = !hsr ? wallCard('home', 'วอลเปเปอร์ของธีมนี้') : active === 'default' ? '' :
    wallCard('home', 'วอลเปเปอร์หน้าหลัก') + wallCard('lock', 'วอลเปเปอร์หน้าจอล็อก');
  const unlock = !entitled ? `<button type="button" class="bc-btn sm ghost" data-act="settingsSection" data-id="account">ใช้ Itemcode</button>` : '';
  return `<div class="bc-card"><div class="bc-line"><div class="bc-h">${touhou ? 'Touhou Project' : hsr ? 'HSR Premium Set' : 'สกินตัวละคร'}</div><span class="bc-ed${!touhou && entitled ? '' : ' free'}">${!touhou && entitled ? 'Premium' : 'Free'}</span></div>
      <div class="bc-skins">${tiles.join('')}</div>${unlock}</div>
      ${hsr ? `<div class="bc-card"><div class="bc-h">ธีมพิเศษ</div>
        <button type="button" class="kn-theme-choice" data-pack="${KAFKA.id}" data-v="${KAFKA.id}" data-act="${themeEntitled(KAFKA.id) ? 'setSkin' : 'previewSkin'}"
          aria-pressed="${active === KAFKA.id}" aria-label="Kafka · ${active === KAFKA.id ? 'กำลังใช้งาน' : themeEntitled(KAFKA.id) ? 'เลือกธีม' : 'ดูตัวอย่าง'}">
          <img src="${esc(THEMES_URL + KAFKA.wall)}" alt=""><b>${esc(KAFKA.title)}</b><i class="fa-solid ${active === KAFKA.id ? 'fa-check' : themeEntitled(KAFKA.id) ? 'fa-chevron-right' : 'fa-lock'}" aria-hidden="true"></i>
        </button>${themeEntitled(KAFKA.id) ? '' : '<button type="button" class="bc-btn sm ghost" data-act="settingsSection" data-id="account">ใช้ Itemcode</button>'}</div>
        <div class="bc-card"><div class="bc-h">ธีมร้านแต้ม</div><button type="button" class="kn-theme-choice hm-choice" data-pack="${HIMEKO.id}" data-v="${HIMEKO.id}" aria-pressed="${active === HIMEKO.id}"
          ${ownsHimeko() ? 'data-act="setSkin"' : 'data-tab="decorations"'}><img src="${esc(THEMES_URL + HIMEKO.wall)}" alt=""><b>Himeko</b><span>${active === HIMEKO.id ? 'ใช้อยู่' : ownsHimeko() ? 'ใช้ธีม' : HIMEKO.price + ' Point'}</span></button></div>` : ''}
      ${hsr && hsrSkinById(active) ? `<label class="bc-card rail-fx-option"><input type="checkbox" data-act="railEffects" ${extSlot().railEffects !== false ? 'checked' : ''}> เอฟเฟกต์ปลดล็อกและเปิดแอป</label>` : ''}${wallpaper}`;
}

function memorySettings() {
  return `<div class="bc-card"><div class="bc-h">ความจำสถานะ</div>
      <div class="bc-opt"><div><div class="bc-ot">ตัดแท็กเก่าออกจากสิ่งที่ส่งให้โมเดล</div>
        <div class="bc-dim">เก็บเฉพาะค่าล่าสุดของความสัมพันธ์และเควสต์ ข้อความในแชทไม่ถูกแก้</div></div>
        <label class="bc-sw"><input type="checkbox" data-act="memOn" ${premium() && extSlot().mem !== false ? 'checked' : ''}${premium() ? '' : ' disabled'}><span></span></label></div>
      ${premium() ? (memReady ? '' : `<div class="bc-locknote"><i class="fa-solid fa-circle-info"></i>${memMissing ? 'ไม่พบไฟล์ memory.js ของ Premium ในโฟลเดอร์ส่วนเสริม' : 'SillyTavern เวอร์ชันนี้ไม่รองรับ (ใช้ได้กับ Chat Completion)'}</div>`) : '<div class="bc-locknote"><i class="fa-solid fa-lock"></i>สำหรับ Premium Version</div>'}</div>`;
}

function exportActiveChat() {
  const c = ctx();
  const id = c.getCurrentChatId?.() ?? c.chatId;
  if (!cur || !id || isGenerating()) {
    toast('warning', 'เปิดแชทและรอให้บอทตอบจบก่อนส่งออก');
    return;
  }
  const data = structuredClone(getMeta());
  delete data.replyBranches;
  delete data.activitySource;
  delete data.pointRecoveryVersion;
  data.manual = [];
  data.shop.inv = { ...cur.bag.inv };
  data.shop.adjustments = [];
  delete data.phone.turnReceipts;
  if (data.phone.auto) data.phone.auto.lastLen = 0;
  for (const thread of Object.values(data.phone.threads)) {
    for (const message of thread.msgs) message.at = 0;
  }
  for (const event of data.events) event.at = 0;
  data.campaign = serializeCampaign({
    state: cur.state, journey: cur.journey, stock: cur.stock, feed: cur.feed,
    bag: { held: cur.bag.held, names: cur.bag.names },
    appointments: cur.appts?.filter(appointment => appointment.src === 'bot'),
    thoughts: campaignThoughts(),
    trailblazer: readTrailblazer(storyChat(), cur.baseline?.trailblazer),
    completed: Object.entries(cur.state.mission || {}).filter(([, mission]) => mission.completed || stOf(mission) === 'done')
      .map(([id]) => id),
  });
  downloadChatBackup(data, cur.profile.id, id);
}

let chatImportBusy = false;
async function importActiveChat(file) {
  const c = ctx();
  const id = c.getCurrentChatId?.() ?? c.chatId;
  const destination = chatViewKey(c, c.chatMetadata);
  if (!cur || !id || chatImportBusy || isGenerating()) {
    toast('warning', 'เปิดแชทปลายทางและรอให้บอทตอบจบก่อนนำเข้า');
    return;
  }
  chatImportBusy = true;
  try {
    const data = readChatBackup(await file.text());
    if (data.profile !== resolveProfile()?.id) throw new Error('กรุณาเลือกแชทของบอทประเภทเดียวกับไฟล์สำรอง');
    const current = ctx();
    if (chatViewKey(current, current.chatMetadata) !== destination || isGenerating()) {
      throw new Error('แชทปลายทางเปลี่ยนระหว่างอ่านไฟล์');
    }
    if (!window.confirm('ใช้สถานะจากไฟล์แทนข้อมูล Extension ของแชทนี้หรือไม่?')) return;
    data.consoleData.campaign.start = current.chat.length;
    for (const event of data.consoleData.events || []) event.at = current.chat.length;
    if (data.consoleData.phone?.auto) data.consoleData.phone.auto.lastLen = current.chat.length;
    await storeChatBackup(current, id, EXT_ID, data.consoleData);
    if (chatViewKey(ctx(), ctx().chatMetadata) === destination) await ctx().reloadCurrentChat();
    toast('success', 'นำเข้าข้อมูล Extension แล้ว');
  } catch (error) {
    toast('error', error?.message || 'นำเข้าแชทไม่สำเร็จ');
  } finally {
    chatImportBusy = false;
  }
}

function consoleSettings() {
  return `<div class="bc-card"><div class="bc-h">ปุ่ม Console</div>
      <div class="bc-opt"><div><div class="bc-ot">ล็อคปุ่มไว้ข้างจอ</div></div>
        <label class="bc-sw"><input type="checkbox" data-act="cfgLock" ${cfg.lock ? 'checked' : ''}><span></span></label></div>
      <div class="bc-rng"><div class="bc-line"><span>ขนาด</span><b id="bc-v-size">${cfg.size}px</b></div>
        <input type="range" min="36" max="88" step="2" value="${cfg.size}" data-cfg="size"></div>
      <div class="bc-rng"><div class="bc-line"><span>ความโปร่งใส</span><b id="bc-v-transparent">${cfg.transparent}%</b></div>
        <input type="range" min="0" max="70" step="5" value="${cfg.transparent}" data-cfg="transparent"></div>
      <button class="bc-segb" data-act="fabReset"><i class="fa-solid fa-arrows-to-dot"></i>รีเซ็ตตำแหน่งและขนาดปุ่ม</button></div>
    <div class="bc-card"><div class="bc-h">สำรองข้อมูล Extension</div>
      <div class="bc-dim">ถ่ายโอนสถานะผู้เล่น ความสัมพันธ์ ภารกิจ และข้อมูลในคอนโซลไปต่อในแชทใหม่</div>
      <button class="bc-segb" data-act="exportChat">ส่งออก JSON</button>
      <button class="bc-segb" data-act="chooseChatBackup">นำเข้า JSON</button>
      <input hidden type="file" accept=".json,application/json" data-act="importChat"></div>
    ${cur.journey ? '' : `<div class="bc-card"><div class="bc-h">ซิงค์ข้อมูล</div>
      <button class="bc-segb" data-act="syncServer"><i class="fa-solid fa-cloud-arrow-down"></i>ซิงค์แต้ม/ตั้งค่ากับเซิร์ฟเวอร์</button>
      <button class="bc-segb" data-act="syncNow"><i class="fa-solid fa-rotate"></i>โหลดข้อมูลล่าสุดจากแชท</button></div>`}`;
}

function roleplaySettings() {
  return `${memorySettings()}<div class="bc-card"><div class="bc-h">ข้อความ</div>
      <div class="bc-opt"><div><div class="bc-ot">ให้เนื้อเรื่องรู้ข้อความที่คุยกัน</div></div>
        <label class="bc-sw"><input type="checkbox" data-act="phoneShare" ${getMeta()?.phone?.share === false ? '' : 'checked'}><span></span></label></div>
      ${isTouhou() ? '' : `<div class="bc-opt"><div><div class="bc-ot">ให้ตัวละครส่งข้อความมากับคำตอบหลัก</div></div>
        <label class="bc-sw"><input type="checkbox" data-act="autoOn" ${autoCfg().on ? 'checked' : ''}><span></span></label></div>
      <div class="bc-opt"><div><div class="bc-ot">ตรวจทุกๆ</div></div>
        <select class="bc-input bc-sel" data-act="autoEvery">${[1, 2, 3, 5, 8, 12].map((n) => `<option value="${n}"${autoCfg().every === n ? ' selected' : ''}>${n} ข้อความ</option>`).join('')}</select></div>
      <button class="bc-segb" data-act="autoNow"${autoBusy ? ' disabled' : ''}><i class="fa-solid fa-wand-magic-sparkles"></i><span>${autoBusy ? 'กำลังคิด…' : 'ลองให้ตัดสินใจตอนนี้'}</span></button>`}</div>
    <div class="bc-card"><div class="bc-h">ความคิดในใจ</div>
      <div class="bc-opt"><div><div class="bc-ot">ให้บอทเขียนความคิดมาพร้อมข้อความ</div></div>
        <label class="bc-sw"><input type="checkbox" data-act="thoughtsOn" ${getMeta()?.thoughtsOn === false ? '' : 'checked'}><span></span></label></div></div>
    <div class="bc-card"><div class="bc-h">นัดหมาย</div>
      <div class="bc-opt"><div><div class="bc-ot">ให้บอทจดนัดหมายให้</div></div>
        <label class="bc-sw"><input type="checkbox" data-act="appointOn" ${getMeta()?.appointOn === false ? '' : 'checked'}><span></span></label></div></div>`;
}

function updateActions() {
  const { status } = updater.get();
  const bots = botUpdater.get();
  const hsr = cur.journey && bots.find(bot => bot.folder === 'hsr');
  const touhou = isTouhou() && bots.find(bot => bot.folder === 'touhou');
  const available = ['available', 'installed', 'failed', 'forbidden'].includes(status);
  return `<div class="bc-btns bc-update-links">
    ${available ? '<button type="button" class="bc-btn sm" data-act="checkUpdate">อัปเดตส่วนเสริม</button>' : ''}
    ${cur.journey ? `<button type="button" class="bc-btn sm ghost" data-act="checkHsrCard">
      ${hsr ? 'อัปเดตการ์ด HSR · ' + esc(hsr.version) : 'ตรวจสอบอัปเดตการ์ด HSR'}</button>` : ''}
    ${isTouhou() ? `<button type="button" class="bc-btn sm ghost" data-act="checkTouhouCard">${touhou ? 'อัปเดตการ์ด Touhou · ' + esc(touhou.version) : 'ตรวจสอบอัปเดตการ์ด Touhou'}</button>` : ''}
    ${(cur.journey ? [] : bots.filter(bot => bot.folder !== 'hsr' && bot.folder !== 'touhou')).map(bot => `<button type="button" class="bc-btn sm ghost" data-act="botUpdate" data-avatar="${esc(bot.avatar)}">
      อัปเดตบอท · ${esc(bot.name)}</button>`).join('')}</div>`;
}

function viewSettings() {
  const sections = [
    ['account', 'บัญชีและ Itemcode', () => accountCard() + licenseCardHtml()],
    ['theme', 'ธีมและวอลเปเปอร์', skinCardHtml],
    ['roleplay', 'โรลเพลย์', roleplaySettings],
    ['system', 'ทั่วไป', () => consoleSettings() + updateActions()],
  ];
  const current = sections.find(([id]) => id === settingsSection) || sections[0];
  const buttons = sections.map(([id, label]) => `<button type="button" class="bc-segb${id === current[0] ? ' on' : ''}"
    aria-pressed="${id === current[0]}" data-act="settingsSection" data-id="${id}">${label}</button>`).join('');
  return `<nav class="bc-settings-sections" aria-label="หมวดการตั้งค่า">${buttons}</nav>${current[2]()}`;
}

function hsrPins() {
  const pins = getMeta()?.hsr?.pins;
  return new Set(Array.isArray(pins) ? pins : []);
}

function hsrProfileData() {
  const player = cur.state.player || {};
  const meta = getMeta();
  const name = userName();
  const pic = meta.me.avatar || getPersonaAvatarUrl();
  const values = { '@name': name, title: player.title || '', money: String(balanceOf()) };
  const labels = { '@name': 'ชื่อของคุณ', title: 'ฉายา', money: 'Credits' };
  const editor = Object.hasOwn(values, editing) ? `<div class="hsr-editor" data-form>
    <input class="bc-input" aria-label="${labels[editing]}" placeholder="${labels[editing]}" value="${esc(values[editing])}">
    <button type="button" class="bc-btn sm" data-primary data-act="save">บันทึก</button>
    <button type="button" class="bc-btn sm ghost" data-act="cancel">ยกเลิก</button></div>` : '';
  const tracked = cur.journey.missions.get(meta.hsr?.tracked);
  return {
    player,
    portrait: portrait([pic], esc(firstChar(name).toUpperCase()), 'me', ''),
    name, title: player.title, money: fmtMoney(balanceOf()), editor, imageMenu: imgMenuHtml('me'),
    location: cur.journey.locations.get(cur.journey.current)?.name || player.location,
    tracked: tracked && !missionFinished(tracked) ? tracked : null,
  };
}

function viewHsrHome(id = activeSkin()) {
  if (id === HIMEKO.id) return himekoHome(cur.journey,getMeta().hsr?.atlasPin);
  if (id === KAFKA.id) return kafkaHome(HSR_TABS);
  const skin = hsrSkinById(id);
  return skin ? launcher(skin, HSR_TABS, currentStoryCards()) : hsrHome(hsrProfileData());
}

function currentStoryCards() {
  return storyCards(cur.journey, cur.state.player || {}, getMeta(), cur.appts || []);
}

function phoneEffect(origin) {
  if (!hsrSkinById(activeSkin()) || extSlot().railEffects === false || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const fx = panel.querySelector('.rail-effect');
  const bounds = panel.getBoundingClientRect();
  const at = origin.getBoundingClientRect();
  fx.style.setProperty('--fx-x', (at.left + at.width / 2 - bounds.left) + 'px');
  fx.style.setProperty('--fx-y', (at.top + at.height / 2 - bounds.top) + 'px');
  fx.getAnimations().forEach(a => a.cancel());
  fx.animate([
    { opacity: 0, transform: 'scale(.8)' },
    { opacity: .4, offset: .25 },
    { opacity: 0, transform: 'scale(1.4)' },
  ], { duration: 200, easing: 'ease-out' });
}

function sendStoryAction(text, keepPanel = false) {
  const composer = document.querySelector('#send_textarea');
  const send = document.querySelector('#send_but');
  if (!composer || !send || composer.disabled || send.disabled || isGenerating()) {
    toast('warning', 'รอให้แชทพร้อมก่อนเริ่มฉาก');
    return false;
  }
  if (composer.value.trim()) {
    toast('warning', 'มีข้อความร่างอยู่ในแชท กรุณาจัดการข้อความนั้นก่อน');
    return false;
  }
  composer.value = text;
  composer.dispatchEvent(new Event('input', { bubbles: true }));
  if (!keepPanel) setOpen(false);
  send.click();
  return true;
}

function handleHsrAction({ act, id, choice }, meta) {
  if (!cur?.journey || !meta || ctx().chatMetadata !== lastMd || resolveProfile()?.id !== 'hsr') return;
  const journey = cur.journey = readJourney(campaignChat(ctx().chat || [], meta), cur.baseline?.journey);
  switch (act) {
    case 'hsrAtlasSelect':
    case 'hsrAtlasPin':
      if (activeSkin() !== HIMEKO.id || !journey.locations.has(id)) return;
      hsrLocation = id;
      if (act === 'hsrAtlasPin') {
        (meta.hsr ||= {}).atlasPin = id;
        save();
        openTab('home');
      } else render();
      break;
    case 'hsrMissionPlace':
    case 'hsrSelectPlace':
      if (!journey.locations.has(id)) return;
      hsrLocation = id;
      tab = 'map';
      render();
      break;
    case 'hsrTravel': {
      const route = journey.routes.get(journey.current)?.get(id);
      if (!route || route.locked || !journey.locations.has(id)) return;
      sendStoryAction(`ฉันเริ่มเดินทางไปยัง ${journey.locations.get(id).name}${route.minutes ? ` ตามเส้นทางที่ใช้เวลา ${route.minutes} นาที` : ''}`);
      break;
    }
    case 'hsrChoose': {
      const mission = journey.missions.get(id);
      if (!mission || missionFinished(mission) || mission.choice) return;
      const option = mission.choices.find(item => item.id === choice);
      return !!option && sendStoryAction(`สำหรับภารกิจ “${mission.title}” ฉันเลือกแนวทาง “${option.label}”`);
    }
    case 'hsrDecide': {
      const mission = journey.missions.get(id);
      if (mission?.status !== 'open' || !['accept', 'decline'].includes(choice)) return false;
      return sendStoryAction(choice === 'accept' ? `ฉันตกลงรับภารกิจ “${mission.title}”` : `ฉันปฏิเสธข้อเสนอภารกิจ “${mission.title}”`);
    }
    case 'hsrTrack': {
      const mission = journey.missions.get(id);
      if (!mission || missionFinished(mission)) return;
      const settings = (meta.hsr ||= {});
      settings.tracked = settings.tracked === id ? '' : id;
      save();
      render();
      break;
    }
    case 'hsrPin': {
      if (!journey.journal.has(id)) return;
      const pins = hsrPins();
      if (pins.has(id)) pins.delete(id);
      else pins.add(id);
      (meta.hsr ||= {}).pins = [...pins];
      save();
      render();
      break;
    }
    case 'hsrSource': {
      const entry = journey.journal.get(id);
      if (!entry) return;
      const selector = `#chat .mes[mesid="${entry.turn}"]`;
      let message = document.querySelector(selector);
      for (let batch = 0; !message && batch < 8; batch++) {
        const moreButton = document.querySelector('#chat #show_more_messages');
        if (!moreButton) break;
        const first = document.querySelector('#chat .mes');
        moreButton.click();
        message = document.querySelector(selector);
        if (first === document.querySelector('#chat .mes')) break;
      }
      if (!message) {
        toast('info', `โหลดข้อความเก่าในแชทก่อนเปิดข้อความที่ ${entry.turn + 1}`);
        return;
      }
      setOpen(false);
      message.scrollIntoView({ block: 'center', behavior: 'smooth' });
      break;
    }
  }
}

function viewHome(skin = activeSkin()) {
  if (cur.journey) return viewHsrHome(skin);
  const p = cur?.state?.player || {};
  const now = new Date();
  const clock = String(p.time || '').trim() || now.toLocaleTimeString('th-TH', { hour: '2-digit', minute: '2-digit', hour12: false });
  const date = String(p.date || '').trim() || now.toLocaleDateString('th-TH', { weekday: 'long', day: 'numeric', month: 'short' });
  const where = [p.location, p.weather].map((x) => String(x || '').trim()).filter(Boolean).join(' · ');
  if (isTouhou()) return touhouHome(touhouSkinById(skin) || TOUHOU_SKINS[0], clock, date, where, TOUHOU_TABS);
  const apps = appTabs().filter(t => t.id !== 'social' || socialEnabled()).map((t) => `<button class="bc-app" data-tab="${t.id}">${t.id === 'phone' ? '<b class="bc-badge" hidden></b>' : ''}<span class="bc-ai"><i class="fa-solid ${t.icon}"></i></span><span class="bc-al">${esc(t.label)}</span></button>`).join('');
  const meiMode = skin === 'mei';
  const kianaMode = skin === 'kiana';
  if (skin === 'seele') {
    return `<div class="bc-home rebirth-home">
      <header class="rebirth-title"><div><span>Seele Vollerei</span><h2 lang="en">Herrscher of Rebirth</h2></div>
        <div class="rebirth-time"><strong>${esc(clock)}</strong><small>${esc(date)}</small></div></header>
      <nav class="rebirth-wings" aria-label="เมนูหลัก">${apps}</nav>
      ${where ? `<p class="folio-place">${esc(where)}</p>` : ''}</div>`;
  }
  if (skin === 'fenghuang') {
    return `<div class="bc-home phoenix-home">
      <header class="phoenix-sky"><h2 lang="en">Fenghuang</h2><div class="phoenix-sunset">
        <strong>${esc(clock)}</strong><span>${esc(date)}</span></div></header>
      <nav class="phoenix-feathers" aria-label="เมนูหลัก">${apps}</nav>
      ${where ? `<p class="hua-place">${esc(where)}</p>` : ''}
    </div>`;
  }
  if (skin === 'sentience') {
    return `<div class="bc-home sentience-home">
      <header class="ink-spine"><h2 lang="en">Sentience</h2><strong>${esc(clock)}</strong></header>
      <section class="ink-sheet"><p class="ink-date">${esc(date)}</p>
        <nav class="ink-index" aria-label="เมนูหลัก">${apps}</nav>
        ${where ? `<p class="hua-place">${esc(where)}</p>` : ''}
      </section>
    </div>`;
  }
  if (skin === 'theresa') {
    return `<div class="bc-home lunar-book">
      <header class="lunar-cover">
        <span class="lunar-moon" aria-hidden="true"></span>
        <span class="lunar-author">Theresa Apocalypse</span>
        <h2 lang="en">Lunar Vow</h2>
        <div class="lunar-time"><strong>${esc(clock)}</strong><span>${esc(date)}</span></div>
        ${where ? `<p>${esc(where)}</p>` : ''}
      </header>
      <nav class="lunar-index" aria-label="เมนูหลัก">${apps}</nav>
    </div>`;
  }
  if (skin === 'bronya') {
    return `<div class="bc-home bronya-home">
      <header class="bc-night-heading">
        <span>Bronya Zaychik</span><h2 lang="en">Heart of the Night</h2>
      </header>
      <nav class="bc-night-dial" aria-label="เมนูหลัก">
        <div class="bc-night-time"><strong>${esc(clock)}</strong><span>${esc(date)}</span></div>
        ${apps}
      </nav>
      ${where ? `<p class="bc-night-location"><i class="fa-solid fa-location-dot" aria-hidden="true"></i><span>${esc(where)}</span></p>` : ''}
    </div>`;
  }
    const location = where ? `<p class="folio-place">${esc(where)}</p>` : '';
  if (meiMode) {
    return `<div class="bc-home mei-home">
      <header class="mei-dawn"><div class="mei-halo"><span>Raiden Mei</span><strong>${esc(clock)}</strong><small>${esc(date)}</small></div>
      <h2 lang="en">Xentinel</h2></header>
      <nav class="mei-petals" aria-label="เมนูหลัก">${apps}</nav>${location}</div>`;
  }
  if (kianaMode) {
    return `<div class="bc-home kiana-home">
      <header class="pop-ticket"><div><span>Kiana Kaslana</span><h2 lang="en">Ba-Dum!</h2></div>
        <div class="pop-stub"><strong>${esc(clock)}</strong><small>${esc(date)}</small></div></header>
      <nav class="pop-stage" aria-label="เมนูหลัก">${apps}</nav>${location}</div>`;
  }
  return `<div class="bc-home console-home">
    <header class="bc-widget"><div class="bc-clock">${esc(clock)}</div><div class="bc-wd"><b>${esc(date)}</b>${where ? `<span>${esc(where)}</span>` : ''}</div></header>
    <nav class="bc-apps" aria-label="เมนูหลัก">${apps}</nav></div>`;
}
let phoneLocked = false;
let lockClockTimer;

function hsrLockScreen(skin) {
  if (skin.id === HIMEKO.id) return himekoLock(currentStoryCards().message);
  if (skin.id === KAFKA.id) return kafkaLock(currentStoryCards().message);
  return `<section class="hsr-lock">
    <div class="hsr-lock-date"></div><time></time>
    <div class="rail-lock-stories">${lockCards(skin, currentStoryCards())}</div>
    <div class="rail-lock-controls">
      <button type="button" data-act="unlockPhone" data-unlock-tab="phone" aria-label="เปิดข้อความ"><i class="fa-solid fa-message" aria-hidden="true"></i></button>
      <button type="button" class="rail-unlock" data-act="unlockPhone"><i class="fa-solid fa-chevron-up" aria-hidden="true"></i><span>ปลดล็อก</span></button>
      <button type="button" data-act="unlockPhone" data-unlock-tab="social" aria-label="เปิดฟีด"><i class="fa-solid fa-tower-broadcast" aria-hidden="true"></i></button>
    </div></section>`;
}

function paintConsoleClock() {
  const now = new Date();
  const story = storyStamp();
  const time = story.st || clock(now.getTime());
  $('.bc-phone-meta time').textContent = time;
  const bar = panel.querySelector('.rail-status');
  bar.querySelector('time').textContent = time;
  bar.classList.toggle('offline', !navigator.onLine);
  const lockTime = panel.querySelector('.hsr-lock time');
  if (!lockTime) return;
  lockTime.textContent = time;
  lockTime.previousElementSibling.textContent = story.sd || (story.st ? '' : now.toLocaleDateString('th-TH', { weekday: 'long', month: 'long', day: 'numeric' }));
}

function render() {
  refreshTouhouHeaders?.();
  if (!panel) return;
  const body = $('#bc-body');
  const preview = open && cur ? skinPreview : null;
  const previewBar = $('.bc-preview-bar');
  if (tab === 'kafkaMusic' && activeSkin() !== KAFKA.id) tab = 'home';
  if ((tab === 'himekoAtlas' || tab === 'himekoLibrary') && activeSkin() !== HIMEKO.id) tab = 'home';
  if (!preview && panel.classList.contains('bc-previewing')) applySkin();
  previewBar.hidden = !preview;
  panel.classList.toggle('bc-previewing', !!preview);
  const phoneSkin = open && cur?.journey && hsrSkinById(preview?.id || activeSkin());
  const lockedSkin = (preview ? preview.locked : phoneLocked) && phoneSkin;
  const kafkaApp = !preview && !lockedSkin && open && cur?.journey && activeSkin() === KAFKA.id &&
    !['home','settings'].includes(tab) ? tab : '';
  if (panel.dataset.kafkaApp !== kafkaApp) {
    panel.dataset.kafkaApp = kafkaApp;
    panel.querySelector('.kn-head-mark').innerHTML = kafkaApp ? kafkaIcon(kafkaApp === 'decorations' ? 'shop' : kafkaApp) : '';
  }
  const phonePage = !!(open && cur && !preview && !lockedSkin && tab === 'phone');
  panel.classList.toggle('bc-phone-page', phonePage);
  if (phonePage) {
    const player = cur.state.player || {};
    const location = $('.bc-phone-meta span');
    location.textContent = [player.location, player.weather].filter(Boolean).join(' · ');
    location.title = location.textContent;
  }
  if (cur?.journey || phonePage) {
    paintConsoleClock();
    lockClockTimer ??= setInterval(paintConsoleClock, 10000);
  } else {
    clearInterval(lockClockTimer);
    lockClockTimer = undefined;
  }
  panel.classList.toggle('at-home', !!preview || !!lockedSkin || tab === 'home');
  panel.classList.toggle('hsr-locked', !!lockedSkin);
  if (preview) {
    $('.bc-skin-dock').hidden = true;
    $('[data-act="previewScreen"]').hidden = !phoneSkin;
    $('[data-act="previewScreen"]').textContent = preview.locked ? 'ดูหน้าหลัก' : 'ดูหน้าล็อก';
    const html = lockedSkin
      ? hsrLockScreen(lockedSkin)
      : viewHome(preview.id);
    if (body._bcHtml !== html) {
      body.classList.remove('phone');
      body.innerHTML = html;
      body._bcHtml = html;
      for (const child of body.children) child.inert = true;
      body.scrollTop = 0;
    }
    if (phoneSkin) paintConsoleClock();
    updateBadges();
    return;
  }
  if (lockedSkin) {
    panel.querySelector('.bc-skin-dock').hidden = true;
    $('#bc-title').textContent = lockedSkin.title;
    if (!body.querySelector('.hsr-lock:not([inert])') || body.dataset.lockSkin !== lockedSkin.id) {
      body.classList.remove('phone');
      body._bcHtml = null;
      body.innerHTML = hsrLockScreen(lockedSkin);
      body.dataset.lockSkin = lockedSkin.id;
      body.scrollTop = 0;
      body.querySelector('.rail-unlock').focus({ preventScroll: true });
    }
    const kafka = lockedSkin.id === KAFKA.id;
    const himeko = lockedSkin.id === HIMEKO.id;
    const stories = body.querySelector(himeko ? '.hm-message' : kafka ? '.kn-message' : '.rail-lock-stories');
    const cards = currentStoryCards();
    const html = himeko ? himekoMessage(cards.message) : kafka ? kafkaMessage(cards.message) : lockCards(lockedSkin, cards);
    if (stories._html !== html) { stories.innerHTML = html; stories._html = html; }
    paintConsoleClock();
    return;
  }
  const dock = panel.querySelector('.bc-skin-dock');
  const dockTab = tab === 'bag' ? 'player' : tab === 'decorations' ? 'shop' : tab;
  const showDock = !!cur && (isTouhou() || !!skinById(panel.dataset.skin)) && tab !== 'home';
  dock.hidden = !showDock;
  const dockKey = [cur?.profile.id, isTouhou() ? panel.dataset.skin : '', dockTab].join(':');
  if (showDock && dock.dataset.current !== dockKey) {
    dock.dataset.current = dockKey;
    for (const button of dock.children) {
      button.hidden = isTouhou() && !TOUHOU_TABS.some(t => t.id === button.dataset.tab);
      const icon = button.querySelector('.th-dock-sign');
      if (isTouhou() && !button.hidden && icon.dataset.skin !== panel.dataset.skin) {
        icon.innerHTML = touhouGlyph(button.dataset.tab, panel.dataset.skin);
        icon.dataset.skin = panel.dataset.skin;
      }
      if (button.dataset.tab === dockTab) button.setAttribute('aria-current', 'page');
      else button.removeAttribute('aria-current');
    }
    const current = dock.querySelector('[aria-current]');
    if (current && dock.scrollWidth > dock.clientWidth) {
      dock.scrollLeft = current.offsetLeft - (dock.clientWidth - current.offsetWidth) / 2;
    }
  }
  if (!cur) {
    $('#bc-title').textContent = "Seito's bot Console";
    body.classList.remove('phone');
    body.innerHTML = empty('เปิดแชทกับตัวละครก่อน แล้วแผงนี้จะแสดงข้อมูลของแชทนั้น');
    body._bcHtml = null;
    updateBadges();
    return;
  }
  const app = ({kafkaMusic:{label:'เครื่องเล่นเพลง'}, himekoLibrary:{label:'คลังแอป'}, himekoAtlas:{label:'โต๊ะนำทาง'}})[tab] || appTabs().find((t) => t.id === tab);
  $('#bc-title').textContent = tab === 'bag' ? 'คลังไอเทม' : tab === 'decorations' ? 'ร้านแต้ม' : app?.label || cur.profile.label;
  const back = $('#bc-back');
  back.title = tab === 'bag' && !cur.journey ? 'กลับหน้าผู้เล่น' : tab === 'decorations' ? 'กลับร้านค้า' : 'กลับหน้าหลัก';
  back.setAttribute('aria-label', back.title);
  const ta0 = $('.bcp-ta');
  const box0 = $('.bcp-msgs');
  const socialInput = document.activeElement?.matches('[data-social-draft]') ? document.activeElement : null;
  const licenseFocused = document.activeElement?.id === 'bc-lic';
  const licenseCaret = licenseFocused ? document.activeElement.selectionStart : null;
  let hadFocus = false;
  let selS = 0;
  let selE = 0;
  if (ta0) {
    phoneDraft[ta0.dataset.key] = ta0.value;
    hadFocus = document.activeElement === ta0;
    selS = ta0.selectionStart;
    selE = ta0.selectionEnd;
  }
  const stick = phoneStick || !box0 || box0.scrollHeight - box0.scrollTop - box0.clientHeight < 90;
  const top0 = box0 ? box0.scrollTop : 0;
  body.classList.toggle('phone', tab === 'phone');
  const views = { home: viewHome, player: viewPlayer, bag: viewBag, rel: viewRel, phone: viewPhone, social: viewSocial, shop: viewShop, decorations: viewDecorations, mission: viewMission, appt: viewAppt, ui: viewUi, settings: viewSettings };
  if (cur.journey) Object.assign(views, {
    map: () => hsrMap(cur.journey, hsrLocation),
    mission: () => hsrMissions(cur.journey, getMeta().hsr?.tracked),
    journal: () => hsrJournal(cur.journey, hsrPins()),
    skills: viewSkills,
    kafkaMusic: kafkaPlayer,
    himekoLibrary,
    himekoAtlas: () => himekoAtlas(cur.journey,hsrLocation,getMeta().hsr?.atlasPin),
  });
  let html;
  try {
    html = views[tab]();
  } catch (e) {
    console.error('[Bot Console] render failed', e);
    html = empty(`แสดงผลไม่สำเร็จ<br><code>${esc(e?.message || e)}</code>`);
  }
  if (body._bcTab === tab && body._bcHtml === html) {
    updateBadges();
    return;
  }
  const tabChanged = body._bcTab !== tab;
  body._bcTab = tab;
  body._bcHtml = html;
  const previousRail = !tabChanged && body.querySelector('.bc-skins');
  const railLeft = previousRail ? previousRail.scrollLeft : 0;
  body.innerHTML = html;
  if (socialInput && tab === 'social') {
    const input = $('[data-social-draft]');
    input?.focus({ preventScroll: true });
    input?.setSelectionRange(socialInput.selectionStart, socialInput.selectionEnd);
  }
  if (licenseFocused && licDraft) {
    const field = $('#bc-lic');
    field?.focus({ preventScroll: true });
    if (licenseCaret !== null) field?.setSelectionRange(licenseCaret, licenseCaret);
  }
  if (railLeft) {
    const rail = body.querySelector('.bc-skins');
    if (rail) rail.scrollLeft = railLeft;
  }
  if (tabChanged) body.scrollTop = 0;
  body.querySelectorAll('img').forEach((i) => { i.decoding = 'async'; });
  const box = $('.bcp-msgs');
  if (box) {
    box.scrollTop = stick ? box.scrollHeight : top0;
    phoneStick = false;
  }
  const ta = $('.bcp-ta');
  if (ta) {
    sizeTa(ta);
    if (hadFocus) {
      ta.focus();
      try { ta.setSelectionRange(selS, selE); } catch { }
    }
  }
  if (formOpen()) {
    const inp = $('[data-form] .bc-input');
    inp?.focus();
    try { inp?.setSelectionRange?.(inp.value.length, inp.value.length); } catch { }
  }
  updateBadges();
}

function commitEdit() {
  const inp = $('[data-form] .bc-input');
  const meta = getMeta();
  if (!inp || !editing || !meta) return;
  const v = inp.value.trim();
  if (editing === '@name') {
    if (v) meta.me.name = v;
    else delete meta.me.name;
  } else if (editing === 'money') {
    const n = toMoney(v);
    if (n === null || n < 0) { toast('warning', 'ใส่ยอดเงินเป็นตัวเลข'); return; }
    setMoney(meta, Math.round(n));
  } else {
    meta.manual = meta.manual.filter((m) => !(m?.patch?.player && Object.keys(m.patch.player).length === 1 && editing in m.patch.player));
    meta.manual.push({ at: ctx().chat.length, patch: { player: { [editing]: v } } });
  }
  editing = null;
  rebuild();
  render();
  saveNow();
}

let layoutRaf = 0;
let safeProbe = null;
let fabDragging = false;

function safeInsets() {
  if (!safeProbe) {
    safeProbe = document.createElement('div');
    safeProbe.style.cssText = 'position:fixed;left:0;top:0;width:0;height:0;visibility:hidden;pointer-events:none;padding:env(safe-area-inset-top,0px) env(safe-area-inset-right,0px) env(safe-area-inset-bottom,0px) env(safe-area-inset-left,0px)';
    document.body.appendChild(safeProbe);
  }
  const cs = getComputedStyle(safeProbe);
  return { t: parseFloat(cs.paddingTop) || 0, r: parseFloat(cs.paddingRight) || 0, b: parseFloat(cs.paddingBottom) || 0, l: parseFloat(cs.paddingLeft) || 0 };
}

function applyLayout() {
  if (!panel) return;
  const vv = window.visualViewport;
  const vw = Math.round(vv?.width || window.innerWidth);
  const vh = Math.round(vv?.height || window.innerHeight);
  const insets = safeInsets();
  const gutter = vw <= 560 ? 6 : 12;
  const usableWidth = Math.max(1, vw - insets.l - insets.r - 2 * gutter);
  const w = Math.min(usableWidth, vw <= 560 ? 410 : vw <= 1100 ? 460 : 410);
  let mt = 64;
  let mb = 88;
  if (vw <= 560) { mt = 12; mb = 12; }
  else if (vw <= 1100) { mt = 56; mb = 72; }
  if (vh < 520) { mt = 8; mb = 8; }
  const st = panel.style;
  document.documentElement.style.setProperty('--bc-notice-top', `${(vv?.offsetTop || 0) + Math.max(12, insets.t)}px`);
  document.documentElement.style.setProperty('--bc-notice-width', `${usableWidth}px`);
  st.setProperty('--bc-vh', `${vh}px`);
  st.setProperty('--bc-w', `${w}px`);
  st.setProperty('--bc-left', `${(vv?.offsetLeft || 0) + vw - insets.r - gutter - w}px`);
  st.setProperty('--bc-view-top', `${vv?.offsetTop || 0}px`);
  st.setProperty('--bc-mt', `${mt}px`);
  st.setProperty('--bc-mb', `${mb}px`);
}

function layoutPanel() {
  if (layoutRaf) return;
  layoutRaf = requestAnimationFrame(() => {
    layoutRaf = 0;
    escapeBodyContext();
    applyLayout();
    if (!fabDragging) fitFab();
    updateCovered();
  });
}

function escapeBodyContext() {
  if (!panel || !fab || fab.parentNode === document.documentElement) return;
  const cs = getComputedStyle(document.body);
  const odd = (v) => v && v !== 'none' && v !== 'auto' && v !== 'normal';
  if (odd(cs.transform) || odd(cs.filter) || odd(cs.perspective) || /paint|layout|strict|content/.test(cs.contain || '') || odd(cs.backdropFilter)) {
    document.documentElement.append(panel, fab, notify);
  }
}

function updateCovered() {
  if (!fab || !panel) return;
  let cov = false;
  if (open) {
    const a = fab.getBoundingClientRect();
    const b = panel.getBoundingClientRect();
    const m = 30;
    cov = a.right > b.left - m && a.left < b.right + m && a.bottom > b.top - m && a.top < b.bottom + m;
  }
  fab.classList.toggle('covered', cov);
}

function setOpen(v) {
  const endedPreview = !v && !!skinPreview;
  if (endedPreview) skinPreview = null;
  if (v !== open) phoneLocked = v;
  if (!v) {
    panel.querySelector('.kn-player audio')?.pause();
    panel.classList.remove('open');
    panel.querySelector('.rail-effect')?.getAnimations().forEach(animation => animation.cancel());
    clearInterval(lockClockTimer);
    lockClockTimer = undefined;
  }
  open = v;
  if (endedPreview) { applySkin(); render(); }
  applyLayout();
  if (v) {
    if (!cur?.journey) tab = 'home';
    editing = null; imgMenu = null; urlFor = null; skillForm = null; relForm = null;
    phoneForm = false; phoneSel = null; thoughtOpen = null; shopForm = null; missionForm = null; apptForm = null; giftFor = null;
    hideNotify();
    try { rebuild(); } catch (e) { console.error('[Bot Console] rebuild failed', e); }
    render();
  }
  panel.classList.toggle('open', open);
  fab.classList.toggle('active', open);
  if (open) panel.querySelector('.hsr-lock [data-act="unlockPhone"]')?.focus({ preventScroll: true });
  updateCovered();
}

const CFG_DEFAULT = { theme: 'dark', lock: true, size: 52, transparent: 0, skin: 'default', hsrSkin: 'default', touhouSkin: 'touhou-reimu' };
let cfg = { ...CFG_DEFAULT };
let fabPos = { x: 1, y: 0.4 };

const clampN = (v, lo, hi) => Math.min(Math.max(v, lo), hi);

function loadCfg() {
  try {
    const raw = JSON.parse(localStorage.getItem(CFG_KEY) || '{}');
    cfg = { ...CFG_DEFAULT, ...raw };
  } catch { cfg = { ...CFG_DEFAULT }; }
  cfg.theme = cfg.theme === 'light' ? 'light' : 'dark';
  cfg.lock = cfg.lock !== false;
  cfg.size = clampN(Number(cfg.size) || CFG_DEFAULT.size, 36, 88);
  cfg.transparent = clampN(Number(cfg.transparent) || 0, 0, 70);
  if (!skinById(cfg.skin)) cfg.skin = 'default';
  if (!hsrSkinById(cfg.hsrSkin)) cfg.hsrSkin = 'default';
  if (!touhouSkinById(cfg.touhouSkin)) cfg.touhouSkin = CFG_DEFAULT.touhouSkin;
  try {
    const p = JSON.parse(localStorage.getItem(POS_KEY) || 'null');
    if (p && Number.isFinite(p.x) && Number.isFinite(p.y)) fabPos = { x: clampN(p.x, 0, 1), y: clampN(p.y, 0, 1) };
    else {
      const oldTop = parseFloat(localStorage.getItem(TOP_KEY));
      if (Number.isFinite(oldTop)) fabPos = { x: 1, y: clampN(oldTop, 0, 1) };
    }
  } catch { }
}

function saveCfg() {
  try { localStorage.setItem(CFG_KEY, JSON.stringify(cfg)); } catch { }
}
function savePos() {
  try { localStorage.setItem(POS_KEY, JSON.stringify(fabPos)); } catch { }
}

const FAB_M = 6;
const FAB_TOP = 8;

function fabBox() {
  const sf = safeInsets();
  const s = cfg.size;
  const xmin = FAB_M + sf.l;
  const xmax = Math.max(xmin, window.innerWidth - s - FAB_M - sf.r);
  const ymin = FAB_TOP + sf.t;
  const ymax = Math.max(ymin, window.innerHeight - s - FAB_TOP - sf.b);
  return { xmin, xmax, ymin, ymax, xr: xmax - xmin, yr: ymax - ymin };
}

function placeFab(animate = false) {
  if (!fab) return;
  if (cfg.lock) fabPos.x = fabPos.x < 0.5 ? 0 : 1;
  const b = fabBox();
  if (animate) {
    fab.classList.add('snap');
    setTimeout(() => fab.classList.remove('snap'), 260);
  }
  fab.style.transform = '';
  fab.style.left = `${Math.round(b.xmin + fabPos.x * b.xr)}px`;
  fab.style.top = `${Math.round(b.ymin + fabPos.y * b.yr)}px`;
}

function fitFab() {
  if (!fab || getComputedStyle(fab).display === 'none') return;
  const b = fabBox();
  const rect = fab.getBoundingClientRect();
  const x = cfg.lock
    ? (fabPos.x < 0.5 ? b.xmin : b.xmax)
    : clampN(rect.left, b.xmin, b.xmax);
  const y = clampN(rect.top, b.ymin, b.ymax);
  fab.style.transform = '';
  fab.style.left = `${Math.round(x)}px`;
  fab.style.top = `${Math.round(y)}px`;
  fabPos = {
    x: b.xr ? clampN((x - b.xmin) / b.xr, 0, 1) : (x <= b.xmin ? 0 : 1),
    y: b.yr ? clampN((y - b.ymin) / b.yr, 0, 1) : 0,
  };
  savePos();
}

const extSlot = () => {
  const all = ctx().extensionSettings;
  return all[EXT_ID] || (all[EXT_ID] = {});
};
const SYNC_CFG = ['theme', 'skin', 'hsrSkin', 'touhouSkin', 'transparent', 'size', 'lock'];
const LOCAL_WALL = 'bc_wall_local:';
let prefs;
const pendingPrefs = new Map();
let pushTimer = 0;

const ownsHimeko = () => progressStore?.get().owned.includes(HIMEKO.id) === true;
const canCustomizeTheme = id => cur?.journey && id === HIMEKO.id ? ownsHimeko() :
  isTouhou() || themeEntitled(cur?.journey ? (id === KAFKA.id ? KAFKA.id : 'hsr') : 'hi3');
const currentSkinById = id => isTouhou() ? touhouSkinById(id) : cur?.journey ? hsrSkinById(id) : skinById(id);

function activeSkin() {
  if (isTouhou()) return touhouSkinById(cfg.touhouSkin)?.id || CFG_DEFAULT.touhouSkin;
  if (!canCustomizeTheme(cur?.journey ? cfg.hsrSkin : cfg.skin)) return 'default';
  return currentSkinById(cur?.journey ? cfg.hsrSkin : cfg.skin)?.id || 'default';
}
const wallVersion = id => (prefs ? prefValue(prefs.get(), 'wall.' + id, '') : '');

function wallFor(id) {
  if (!touhouSkinById(id) && !premium() && !(id.replace(/-lock$/, '') === HIMEKO.id && ownsHimeko())) return '';
  try {
    const local = localStorage.getItem(LOCAL_WALL + id);
    if (local) return local;
  } catch { }
  const version = wallVersion(id);
  return version ? serverFileUrl(`bc_wall_${id}_${version}.jpg`) : '';
}
const wallCustom = () => cur?.journey && activeSkin() === 'default' ? '' : wallFor(activeSkin());

function pullPrefs() {
  if (!prefs) return false;
  const doc = prefs.get();
  let changed = false;
  for (const key of SYNC_CFG) {
    if (pendingPrefs.has(key)) continue;
    let value = prefValue(doc, key, undefined);
    if (value === undefined) continue;
    if (key === 'theme') value = value === 'light' ? 'light' : 'dark';
    else if (key === 'skin') value = skinById(value) ? value : 'default';
    else if (key === 'hsrSkin') value = hsrSkinById(value) ? value : 'default';
    else if (key === 'touhouSkin') value = touhouSkinById(value) ? value : CFG_DEFAULT.touhouSkin;
    else if (key === 'size') value = clampN(Number(value) || CFG_DEFAULT.size, 36, 88);
    else if (key === 'lock') value = value !== false;
    else value = clampN(Number(value) || 0, 0, 70);
    if (cfg[key] !== value) { cfg[key] = value; changed = true; }
  }
  return changed;
}

async function flushPrefs() {
  if (!prefs || !pendingPrefs.size) return;
  const batch = new Map(pendingPrefs);
  const saved = await prefs.update(doc => {
    for (const [key, value] of batch) setPref(doc, key, value);
    return true;
  });
  if (saved) {
    for (const [key, value] of batch) if (pendingPrefs.get(key) === value) pendingPrefs.delete(key);
    onPrefsChanged();
  }
}

function pushPrefs(keys, delay = 500) {
  for (const key of keys) pendingPrefs.set(key, cfg[key]);
  clearTimeout(pushTimer);
  pushTimer = setTimeout(() => void flushPrefs(), delay);
}

function onPrefsChanged() {
  const previousSkin = panel?.dataset.skin;
  if (pullPrefs()) saveCfg();
  applyCfg();
  if (open && (previousSkin !== panel?.dataset.skin || (tab === 'settings' && !formOpen()))) render();
}

async function saveWall(id, dataUrl) {
  const headers = ctx().getRequestHeaders?.();
  const version = String(Date.now());
  const previous = wallVersion(id);
  try {
    if (!prefs) throw new Error('sync not ready');
    await uploadFile(headers, `bc_wall_${id}_${version}.jpg`, dataUrl.slice(dataUrl.indexOf(',') + 1));
    if (!await prefs.update(doc => { setPref(doc, 'wall.' + id, version); return true; })) throw new Error('wallpaper reference not saved');
    try { localStorage.removeItem(LOCAL_WALL + id); } catch { }
    if (previous && prefs.isOnline()) void deleteFile(headers, `bc_wall_${id}_${previous}.jpg`);
    return prefs.isOnline() ? 'server' : 'pending';
  } catch (error) {
    console.warn('[Bot Console] wallpaper upload failed, keeping it on this device only', error);
    localStorage.setItem(LOCAL_WALL + id, dataUrl);
    return 'device';
  }
}

async function clearWall(id) {
  const previous = wallVersion(id);
  try { localStorage.removeItem(LOCAL_WALL + id); } catch { }
  if (!prefs || !previous) return;
  await prefs.update(doc => { setPref(doc, 'wall.' + id, ''); return true; });
  if (prefs.isOnline()) void deleteFile(ctx().getRequestHeaders?.(), `bc_wall_${id}_${previous}.jpg`);
}

async function migrateLegacyWall() {
  const legacy = extSlot().wall;
  if (legacy === undefined) return;
  const id = skinById(cfg.skin) ? cfg.skin : 'default';
  if (typeof legacy === 'string' && legacy.startsWith('data:image') && !wallVersion(id)) {
    try { if (await saveWall(id, legacy) !== 'server') return; } catch { return; }
  }
  delete extSlot().wall;
  saveApi();
}

async function startPrefs() {
  const headers = ctx().getRequestHeaders?.();
  const handle = await accountHandle(headers);
  if (handle === null) return;
  prefs = createSyncedDoc({
    name: 'bc_prefs.json', headers, cacheKey: 'bc_prefs_v1:' + encodeURIComponent(handle),
    empty: emptyPrefs, merge: mergePrefs, onChange: () => { if (prefs) onPrefsChanged(); },
  });
  await prefs.ready;
  await flushPrefs();
  await prefs.update(doc => {
    let any = false;
    for (const key of SYNC_CFG) {
      if (!Object.hasOwn(doc.keys, key) && cfg[key] !== CFG_DEFAULT[key]) { setPref(doc, key, cfg[key]); any = true; }
    }
    return any;
  });
  onPrefsChanged();
  await migrateLegacyWall();
}

function loadSkinAssets(id) {
  if (!document.getElementById('bc-skins-css')) {
    const l = document.createElement('link');
    l.id = 'bc-skins-css';
    l.rel = 'stylesheet';
    l.href = SKINS_CSS;
    document.head.appendChild(l);
  }
  const href = fontHref(id);
  if (href && !document.getElementById(`bc-font-${id}`)) {
    const l = document.createElement('link');
    l.id = `bc-font-${id}`;
    l.rel = 'stylesheet';
    l.href = href;
    document.head.appendChild(l);
  }
}

const CHAT_PALETTE_KEYS = ['ac', 'ac2', 't1', 't2', 'pale', 'ink', 'deep', 'mu', 'rgb', 'drgb'];
let readHostRegex;
let chatSkinId;

function syncChatRegex() {
  const scripts = listRegex().map(row => row.s);
  try {
    if (readHostRegex) scripts.push(...readHostRegex({ allowedOnly: true }));
  } catch (error) { console.warn('[Bot Console] preset Regex unavailable', error); }
  try {
    themeRegex(new Set(scripts));
  } catch (error) { console.warn('[Bot Console] chat Regex palette failed', error); }
}

function applyChatSkin(id) {
  if (chatSkinId === id) return;
  chatSkinId = id;
  const palette = uiPalette(id);
  const root = document.documentElement;
  if (palette) root.dataset.bcSkin = id;
  else delete root.dataset.bcSkin;
  for (const key of CHAT_PALETTE_KEYS) {
    if (palette) root.style.setProperty('--bcu-' + key, palette[key]);
    else root.style.removeProperty('--bcu-' + key);
  }
  syncChatRegex();
}

function applyDrawerTheme(drawer = document.getElementById('bc-api-drawer')) {
  if (!drawer) return;
  const profile = cur?.profile.id || '';
  drawer.dataset.profile = profile;
  drawer.dataset.theme = profile === 'hsr' ? 'dark' : cfg.theme;
  drawer.dataset.skin = activeSkin();
  drawer.querySelector('.bcx-title').textContent = profile === 'hsr' ? 'Honkai Star Rail Console'
    : profile === 'touhou' ? 'Gensokyo Console' : "Seito's bot Console";
}

function applySkin() {
  const hsr = cur?.profile.id === 'hsr';
  const id = activeSkin();
  const displayId = skinPreview?.id || id;
  const touhou = isTouhou();
  const meta = touhou ? touhouSkinById(displayId) : hsr ? hsrSkinById(displayId) : skinById(displayId);
  if (meta && !hsr) loadSkinAssets(displayId);
  if (notify) notify.dataset.profile = cur?.profile.id || '';
  for (const el of [panel, notify]) {
    if (!el) continue;
    el.dataset.skin = el === panel ? displayId : id;
    el.dataset.theme = hsr ? 'dark' : cfg.theme;
  }
  applyDrawerTheme();
  const launcherIcon = fab?.querySelector('.bc-hsr-icon img');
  const launcherSrc = hsr && hsrSkinById(id) ? hsrSkinById(id).consoleIcon || appIcon(id, 'console') : HSR_ICON;
  if (launcherIcon && launcherIcon.src !== launcherSrc) launcherIcon.src = launcherSrc;
  if (fab) {
    fab.dataset.skin = touhou || (hsr && hsrSkinById(id)) ? id : '';
    const seal = fab.querySelector('.th-launch-seal');
    if (seal.dataset.skin !== (touhou ? id : '')) {
      seal.innerHTML = touhou ? touhouGlyph(id) : '';
      seal.dataset.skin = touhou ? id : '';
    }
  }
  applyChatSkin(hsr ? 'default' : id);
  const custom = skinPreview ? '' : wallCustom();
  panel?.classList.toggle('custom-wall', !!custom);
  const wall = custom ? `url("${custom}")` : meta?.wall ? `url("${THEMES_URL}${meta.wall}")` : '';
  if (!panel) return;
  if (hsr && meta) panel.style.setProperty('--rail-lock-wall', `url("${(!skinPreview && wallFor(id + '-lock')) || meta.lockWall}")`);
  else panel.style.removeProperty('--rail-lock-wall');
  if (wall) panel.style.setProperty('--bc-wall', wall);
  else panel.style.removeProperty('--bc-wall');
  panel.classList.toggle('has-wall', !!wall);
}

async function packWallpaper(file) {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise((ok, bad) => {
      const i = new Image();
      i.onload = () => ok(i);
      i.onerror = bad;
      i.src = url;
    });
    const LIMIT = 280 * 1024;
    let max = 1280;
    let q = 0.82;
    let out = '';
    for (let step = 0; step < 9; step++) {
      const k = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight));
      const w = Math.max(1, Math.round(img.naturalWidth * k));
      const h = Math.max(1, Math.round(img.naturalHeight * k));
      const cv = document.createElement('canvas');
      cv.width = w;
      cv.height = h;
      const g = cv.getContext('2d');
      g.fillStyle = '#101018';
      g.fillRect(0, 0, w, h);
      g.drawImage(img, 0, 0, w, h);
      out = cv.toDataURL('image/jpeg', q);
      if (out.length * 0.75 <= LIMIT) return out;
      if (q > 0.55) q -= 0.09;
      else max = Math.round(max * 0.8);
    }
    return out;
  } finally {
    URL.revokeObjectURL(url);
  }
}

function applyCfg() {
  if (fab) {
    fab.dataset.theme = cfg.theme;
    fab.style.setProperty('--bc-fab-size', `${cfg.size}px`);
    fab.style.opacity = String(1 - cfg.transparent / 100);
  }
  applySkin();
  placeFab();
}

function mountUi() {
  fab = document.createElement('div');
  fab.id = 'bc-fab';
  fab.title = "Seito's bot Console";
  fab.innerHTML = `
    <span class="bc-hex"><i class="fa-solid fa-terminal"></i><span class="th-launch-seal"></span><img src="${esc(HI3_ICON)}" alt="" draggable="false"></span>
    <span class="bc-hsr-icon"><i class="fa-solid fa-terminal"></i><img src="${esc(HSR_ICON)}" alt="" draggable="false"></span>`;
  for (const img of fab.querySelectorAll('img')) img.addEventListener('error', () => img.remove());
  loadCfg();
  fab.style.display = 'none';
  document.body.appendChild(fab);

  panel = document.createElement('div');
  panel.id = 'bc-panel';
  panel.innerHTML = `
    <div class="rail-status"><time></time><span class="rail-island" aria-hidden="true"><i class="fa-solid fa-train"></i></span><span class="rail-status-right"><span class="rail-signal" aria-hidden="true"><i></i><i></i><i></i></span><i class="fa-solid fa-wifi" aria-hidden="true"></i><button type="button" data-act="close" aria-label="ปิดคอนโซล">×</button></span></div>
    <div class="bc-head"><span class="bc-head-decoration" aria-hidden="true"></span><button class="bc-ico bc-back" id="bc-back" data-act="home" title="กลับหน้าหลัก"><i class="fa-solid fa-chevron-left"></i></button><span class="bc-dot"></span><div class="bc-head-copy"><b id="bc-title">Seito's bot Console</b><div class="bc-phone-meta"><time></time><span></span></div></div>
      <button class="bc-ico" data-act="close" title="ปิด"><i class="fa-solid fa-xmark"></i></button></div>
    <div class="bc-mei-atmosphere bc-kiana-atmosphere bc-bronya-atmosphere" aria-hidden="true"></div>
    <div id="bc-body"></div><div class="rail-effect" aria-hidden="true"></div>
    <div class="bc-preview-bar" hidden><span>กำลังดูตัวอย่าง</span><button type="button" class="bc-btn sm ghost" data-act="previewScreen"></button><button type="button" class="bc-btn sm" data-act="exitPreview">ออกจากพรีวิว</button></div>
    <nav class="bc-skin-dock" aria-label="สลับหน้า" hidden>${TABS.map(t =>
      `<button type="button" data-tab="${t.id}" title="${esc(t.label)}" aria-label="${esc(t.label)}"><i class="fa-solid ${t.icon}" aria-hidden="true"></i><span class="th-dock-sign"></span></button>`
    ).join('')}</nav>
    <button class="bc-homebar" data-act="home" title="หน้าหลัก"><i></i></button><div class="bc-scan"></div>`;
  document.body.appendChild(panel);
  const kafkaMark = document.createElement('span');
  kafkaMark.className = 'kn-head-mark';
  panel.querySelector('.bc-head-copy').before(kafkaMark);
  mountKafkaLibrary(panel);
  mountHimeko(panel,openTab);
  mountLauncher(panel, render);
  let lockGesture;
  panel.addEventListener('pointerdown', event => {
    const handle = event.target.closest('.rail-unlock');
    if (!handle || !event.isPrimary || event.button !== 0 || skinPreview) return;
    lockGesture = { id: event.pointerId, x: event.clientX, y: event.clientY, handle };
    handle.setPointerCapture(event.pointerId);
  });
  panel.addEventListener('pointerup', event => {
    if (lockGesture?.id !== event.pointerId) return;
    const { x, y, handle } = lockGesture;
    lockGesture = null;
    if (y - event.clientY >= 36 && Math.abs(x - event.clientX) < 60 && phoneLocked) handle.click();
  });
  panel.addEventListener('pointercancel', () => { lockGesture = null; });
  mountNotify();
  escapeBodyContext();
  window.addEventListener('resize', layoutPanel);
  window.addEventListener('orientationchange', layoutPanel);
  window.visualViewport?.addEventListener('resize', layoutPanel);
  window.visualViewport?.addEventListener('scroll', layoutPanel);
  window.addEventListener('pageshow', layoutPanel);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) return;
    layoutPanel();
    syncLicense();
  });
  applyLayout();
  applyCfg();

  let skinRailDrag = null;
  let skinDragSuppressUntil = 0;
  panel.addEventListener('pointerdown', (e) => {
    if (e.pointerType !== 'mouse' || e.button !== 0) return;
    const rail = e.target.closest('.bc-skins');
    if (!rail) return;
    skinRailDrag = { rail, pointerId: e.pointerId, startX: e.clientX, startScroll: rail.scrollLeft, moved: false, frame: 0, left: rail.scrollLeft };
  });
  window.addEventListener('pointermove', (e) => {
    const dragState = skinRailDrag;
    if (!dragState || dragState.pointerId !== e.pointerId) return;
    const dx = e.clientX - dragState.startX;
    if (!dragState.moved && Math.abs(dx) > 5) {
      dragState.moved = true;
      dragState.rail.classList.add('dragging');
    }
    if (!dragState.moved) return;
    dragState.left = dragState.startScroll - dx;
    if (!dragState.frame) {
      dragState.frame = requestAnimationFrame(() => {
        dragState.frame = 0;
        dragState.rail.scrollLeft = dragState.left;
      });
    }
    e.preventDefault();
  });
  const endSkinRailDrag = (e) => {
    const dragState = skinRailDrag;
    if (!dragState || (e && dragState.pointerId !== e.pointerId)) return;
    if (dragState.frame) {
      cancelAnimationFrame(dragState.frame);
      dragState.rail.scrollLeft = dragState.left;
    }
    if (dragState.moved) skinDragSuppressUntil = performance.now() + 120;
    dragState.rail.classList.remove('dragging');
    skinRailDrag = null;
  };
  window.addEventListener('pointerup', endSkinRailDrag);
  window.addEventListener('pointercancel', endSkinRailDrag);

  let drag = null;
  let dragRaf = 0;
  fab.addEventListener('pointerdown', (e) => {
    e.stopPropagation();
    fabDragging = true;
    fab.classList.remove('snap');
    const rect = fab.getBoundingClientRect();
    const box = fabBox();
    drag = {
      px: e.clientX, py: e.clientY,
      left: rect.left, top: rect.top, nx: rect.left, ny: rect.top,
      box,
      moved: false, threshold: e.pointerType === 'touch' ? 12 : 6,
    };
    try { fab.setPointerCapture(e.pointerId); } catch { }
  });
  fab.addEventListener('pointermove', (e) => {
    if (!drag) return;
    const dx = e.clientX - drag.px;
    const dy = e.clientY - drag.py;
    if (!drag.moved && Math.hypot(dx, dy) > drag.threshold) { drag.moved = true; fab.classList.add('dragging'); }
    if (!drag.moved) return;
    drag.nx = clampN(drag.left + dx, drag.box.xmin, drag.box.xmax);
    drag.ny = clampN(drag.top + dy, drag.box.ymin, drag.box.ymax);
    if (dragRaf) return;
    dragRaf = requestAnimationFrame(() => {
      dragRaf = 0;
      if (drag) {
        fab.style.left = `${Math.round(drag.nx)}px`;
        fab.style.top = `${Math.round(drag.ny)}px`;
      }
    });
  });
  const endDrag = (cancelled) => {
    if (!drag) return;
    const d = drag;
    drag = null;
    fabDragging = false;
    cancelAnimationFrame(dragRaf);
    dragRaf = 0;
    fab.classList.remove('dragging');
    if (d.moved) {
      const b = fabBox();
      const x = clampN(d.nx, b.xmin, b.xmax);
      const y = clampN(d.ny, b.ymin, b.ymax);
      fab.style.left = `${Math.round(x)}px`;
      fab.style.top = `${Math.round(y)}px`;
      fab.style.transform = '';
      fabPos = {
        x: b.xr ? clampN((x - b.xmin) / b.xr, 0, 1) : (x <= b.xmin ? 0 : 1),
        y: b.yr ? clampN((y - b.ymin) / b.yr, 0, 1) : 0,
      };
      if (cfg.lock) placeFab(true);
      savePos();
      updateCovered();
    } else if (!cancelled) {
      setOpen(!open);
    }
  };
  fab.addEventListener('pointerup', (e) => { e.stopPropagation(); endDrag(false); });
  fab.addEventListener('pointercancel', (e) => { e.stopPropagation(); endDrag(true); });
  fab.addEventListener('click', (e) => { e.preventDefault(); e.stopPropagation(); });
  window.addEventListener('resize', () => { if (notify && !notify.hidden) placeNotify(); });

  panel.addEventListener('input', (e) => {
    if (e.target?.matches('[data-social-draft]')) {
      socialDraft = e.target.value;
      $('[data-act="socialSend"]').disabled = !socialDraft.trim();
      return;
    }
    if (e.target?.id === 'bc-lic') {
      licDraft = e.target.value;
      const button = panel.querySelector('[data-act="licApply"]');
      if (button && !licBusy) button.disabled = !String(e.target.value || '').trim();
      return;
    }
    if (e.target?.classList?.contains('bcp-ta')) {
      phoneDraft[e.target.dataset.key] = e.target.value;
      sizeTa(e.target);
      return;
    }
    const k = e.target?.dataset?.cfg;
    if (!k) return;
    cfg[k] = Number(e.target.value);
    saveCfg();
    if (SYNC_CFG.includes(k)) pushPrefs([k]);
    applyCfg();
    const lab = $(`#bc-v-${k}`);
    if (lab) lab.textContent = k === 'size' ? `${cfg.size}px` : `${cfg.transparent}%`;
  });
  panel.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && e.target?.id === 'bc-lic') { e.preventDefault(); applyLicense(); }
  });
  panel.addEventListener('change', (e) => {
    if (e.target.matches('[data-act="atlasSelect"]')) {
      handleHsrAction({act:'hsrAtlasSelect',id:e.target.value},getMeta());
      return;
    }
    const act = e.target?.dataset?.act;
    if (act === 'touhouUi' && isTouhou()) {
      const key = e.target.dataset.key;
      if (!cur.profile.uiToggles.some(toggle => toggle.key === key)) return;
      getMeta().hidden[key] = !e.target.checked;
      applyUi();
      saveNow();
      return;
    }
    if (act === 'railEffects' && hsrSkinById(activeSkin())) {
      extSlot().railEffects = e.target.checked;
      saveApi();
      return;
    }
    if (act === 'memOn') {
      if (!premium()) return;
      extSlot().mem = e.target.checked;
      saveApi();
      memSig = '';
      applyPhoneCtx();
      return;
    }
    if (act !== 'cfgLock') return;
    cfg.lock = e.target.checked;
    saveCfg();
    pushPrefs(['lock']);
    placeFab(true);
    savePos();
  });

  panel.addEventListener('click', (e) => {
    if (e.target.closest('.bc-skins') && performance.now() < skinDragSuppressUntil) {
      e.preventDefault();
      e.stopPropagation();
      return;
    }
    const relCard = e.target.closest('.bc-rel[data-rel]');
    if (relCard && !e.target.closest('[data-act],[data-tab],[data-form],input,textarea,button,.bc-imgmenu,.bc-thought')) {
      toggleThought(relCard.dataset.rel);
      return;
    }
    const t = e.target.closest('[data-act],[data-tab],[data-story]');
    if (!t) return;
    if (skinPreview && !['previewScreen', 'exitPreview'].includes(t.dataset.act)) return;
    if (t.dataset.story && cur?.journey && hsrSkinById(activeSkin())) {
      const card = currentStoryCards()[t.dataset.story];
      if (!card) return;
      phoneEffect(t);
      phoneLocked = false;
      if (card.sender) openThread(card.sender);
      else {
        if (card.tab === 'map') hsrLocation = card.place;
        if (card.tab === 'phone') phoneName = null;
        openTab(card.tab);
      }
      return;
    }
    if (t.dataset.tab) {
      if (t.dataset.tab === tab) return;
      if (t.closest('.rail-launcher')) phoneEffect(t);
      const launchFrom = t.closest('.kn-launcher,.hm-home,.hm-library') && extSlot().railEffects !== false &&
        !matchMedia('(prefers-reduced-motion: reduce)').matches ? t.getBoundingClientRect() : null;
      tab = t.dataset.tab; editing = null; imgMenu = null; urlFor = null; skillForm = null; relForm = null; phoneForm = false; phoneSel = null; shopForm = null; missionForm = null; apptForm = null; giftFor = null;
      if (tab === 'phone' && phoneName) phoneStick = true;
      render();
      if (launchFrom) {
        const body = $('#bc-body'), bounds = body.getBoundingClientRect();
        const origin = (launchFrom.left + launchFrom.width / 2 - bounds.left) + 'px ' +
          (launchFrom.top + launchFrom.height / 2 - bounds.top) + 'px';
        body.animate([{transformOrigin:origin,transform:'scale(.84)',opacity:.45,borderRadius:'28px'},
          {transformOrigin:origin,transform:'scale(1)',opacity:1,borderRadius:'0'}],
          {duration:290,easing:'cubic-bezier(.2,.8,.2,1)'});
      }
      return;
    }
    const meta = getMeta();
    if (t.dataset.act?.startsWith('hsr')) {
      handleHsrAction(t.dataset, meta);
      return;
    }
    switch (t.dataset.act) {
      case 'socialThread':
        if (cur?.feed.threads.has(t.dataset.id)) {
          if (socialThread === t.dataset.id) {
            $('[data-social-draft]')?.focus();
            break;
          }
          const selection = window.getSelection();
          if (t.matches('article') && selection?.type === 'Range' && t.contains(selection.anchorNode)) break;
          socialThread = t.dataset.id;
          socialDraft = '';
          $('#bc-body').scrollTop = 0;
          render();
        }
        break;
      case 'socialList':
        socialThread = ''; socialDraft = '';
        $('#bc-body').scrollTop = 0;
        render();
        break;
      case 'socialDM': {
        const post = cur?.feed.posts.get(t.dataset.id);
        if (post && !post.player && !post.npc) openThread(post.author);
        break;
      }
      case 'socialLike':
      case 'socialRepost': {
        const id = t.dataset.id;
        if (!socialEnabled() || ctx().chatMetadata !== lastMd || !cur.feed.threads.has(id)) break;
        const reactions = (meta.socialReactions ||= Object.create(null));
        const reaction = Object.hasOwn(reactions, id) ? reactions[id] : {};
        if (t.dataset.act === 'socialLike') reaction.liked = !reaction.liked;
        else reaction.reposted = reaction.reposted ? 0 : Date.now();
        if (reaction.liked || reaction.reposted) Object.defineProperty(reactions, id, {
          value: reaction, configurable: true, writable: true, enumerable: true,
        });
        else delete reactions[id];
        save();
        render();
        panel.querySelector(`[data-act="${t.dataset.act}"][data-id="${id}"]`)?.focus({ preventScroll: true });
        break;
      }
      case 'socialSend':
        if (socialEnabled() && ctx().chatMetadata === lastMd && socialDraft.trim() &&
          (!t.dataset.id || cur.feed.threads.has(t.dataset.id)) &&
          sendStoryAction(socialPlayerTurn(socialDraft, t.dataset.id), true)) {
          socialDraft = '';
          render();
        }
        break;
      case 'previewSkin': {
        const id = t.dataset.v;
        if (!currentSkinById(id)) break;
        const showPreview = () => {
          skinPreview = { id, locked: false };
          hideNotify();
          applySkin();
          render();
          $('[data-act="exitPreview"]').focus();
        };
        if (id === KAFKA.id && !themeEntitled(id)) {
          const dialog = document.createElement('dialog');
          dialog.className = 'bc-update-popup';
          dialog.setAttribute('aria-labelledby', 'bc-kafka-purchase-title');
          dialog.innerHTML = `<h2 id="bc-kafka-purchase-title">Kafka</h2>
            <p>ติดต่อขอซื้อที่เจ้าของ ราคา 29 บาท</p>
            <form method="dialog" class="bc-update-actions">
              <button value="close" autofocus>ปิด</button>
              <button value="preview">ดูตัวอย่าง</button>
            </form>`;
          dialog.addEventListener('close', () => {
            dialog.remove();
            if (dialog.returnValue === 'preview' && currentSkinById(id)) showPreview();
          }, { once: true });
          document.body.append(dialog);
          dialog.showModal();
        } else {
          showPreview();
        }
        break;
      }
      case 'previewScreen':
        if (skinPreview && cur?.journey) { skinPreview.locked = !skinPreview.locked; render(); }
        break;
      case 'exitPreview': {
        const id = skinPreview?.id;
        skinPreview = null;
        applySkin();
        render();
        if (id) panel.querySelector('[data-pack="' + id + '"]')?.focus();
        break;
      }
      case 'unlockPhone':
        phoneEffect(t);
        phoneLocked = false;
        if (['phone', 'social'].includes(t.dataset.unlockTab)) {
          if (t.dataset.unlockTab === 'phone') phoneName = null;
          openTab(t.dataset.unlockTab);
          break;
        }
        if ([KAFKA.id,HIMEKO.id].includes(activeSkin())) tab = 'home';
        render();
        break;
      case 'close': setOpen(false); break;
      case 'home':
        editing = null; imgMenu = null; urlFor = null; skillForm = null; relForm = null; phoneForm = false; phoneSel = null; shopForm = null; missionForm = null; apptForm = null; giftFor = null;
        tab = tab === 'bag' && !cur?.journey ? 'player' : tab === 'decorations' ? 'shop' : 'home';
        render();
        break;
      case 'licApply': applyLicense(); break;
      case 'redeemHimeko':
        if (cur?.journey && tab === 'decorations') {
          void progressStore.update(redeemHimeko).then(changed => {
            if (changed) toast('success', 'แลกธีม Himeko แล้ว');
            else if (!ownsHimeko()) toast('warning', progressStore.get().points < HIMEKO.price ? 'แต้มไม่พอสำหรับแลกธีม' : 'บันทึกการแลกไม่สำเร็จ ลองอีกครั้ง');
            if (open && tab === 'decorations') render();
          }).catch(() => toast('error','บันทึกการแลกไม่สำเร็จ'));
        }
        break;
      case 'exportChat': exportActiveChat(); break;
      case 'chooseChatBackup': $('[data-act="importChat"]')?.click(); break;
      case 'settingsSection':
        settingsSection = t.dataset.id;
        render();
        break;
      case 'checkUpdate': updater.open(); break;
      case 'checkHsrCard':
        void botUpdater.check('hsr').then(detail => { if (detail) toast('info', detail); });
        break;
      case 'checkTouhouCard':
        void botUpdater.check('touhou').then(detail => { if (detail) toast('info', detail); });
        break;
      case 'botUpdate': botUpdater.open(t.dataset.avatar); break;
      case 'fabReset':
        fabPos = { x: 1, y: 0.4 };
        cfg.size = CFG_DEFAULT.size;
        cfg.transparent = 0;
        saveCfg();
        pushPrefs(['size', 'transparent']);
        savePos();
        applyCfg();
        placeFab(true);
        updateCovered();
        render();
        toast('success', 'รีเซ็ตตำแหน่งและขนาดปุ่มแล้ว');
        break;
      case 'setSkin': {
        if (!canCustomizeTheme(t.dataset.v) && t.dataset.v !== 'default') break;
        const key = isTouhou() ? 'touhouSkin' : cur?.journey ? 'hsrSkin' : 'skin';
        const skin = currentSkinById(t.dataset.v);
        if (!skin && t.dataset.v !== 'default') break;
        cfg[key] = skin?.id || 'default';
        saveCfg();
        pushPrefs([key], 0);
        applyCfg();
        render();
        break;
      }
      case 'wallPick': {
        if (!canCustomizeTheme(activeSkin())) break;
        const skinId = activeSkin();
        if (cur?.journey && skinId === 'default') break;
        const id = cur?.journey && t.dataset.screen === 'lock' ? skinId + '-lock' : skinId;
        const picked = pickFile();
        (async () => {
          const f = await picked;
          if (!f) return;
          try {
            const where = await saveWall(id, await packWallpaper(f));
            applySkin();
            render();
            if (where === 'server') toast('success', 'เปลี่ยนวอลเปเปอร์ของธีมนี้แล้ว');
            else if (where === 'pending') toast('warning', 'บันทึกรูปแล้ว กำลังรอซิงค์ค่ากับเซิร์ฟเวอร์');
            else toast('warning', 'บันทึกไว้เฉพาะเครื่องนี้ (อัปโหลดขึ้นเซิร์ฟเวอร์ไม่สำเร็จ)');
          } catch (err) {
            console.error('[Bot Console] wallpaper failed', err);
            toast('error', 'อ่านรูปนี้ไม่ได้');
          }
        })();
        break;
      }
      case 'wallClear':
        if (!canCustomizeTheme(activeSkin()) || (cur?.journey && activeSkin() === 'default')) break;
        void clearWall(activeSkin() + (cur?.journey && t.dataset.screen === 'lock' ? '-lock' : '')).then(() => { applySkin(); render(); });
        break;
      case 'imgMenu': { const k = t.dataset.key; imgMenu = imgMenu === k ? null : k; urlFor = null; render(); break; }
      case 'upload': doUpload(t.dataset.key); break;
      case 'urlMode': urlFor = t.dataset.key; render(); break;
      case 'saveUrl': {
        const v = t.closest('[data-form]')?.querySelector('.bc-input')?.value.trim() || '';
        if (!/^(https?:\/\/|data:image)/i.test(v)) { toast('warning', 'ลิงก์ต้องขึ้นต้นด้วย https://'); break; }
        setImage(t.dataset.key, v);
        break;
      }
      case 'clearImg': setImage(t.dataset.key, ''); break;
      case 'setForm':
        if (meta) {
          if (t.dataset.file) meta.forms[t.dataset.char] = t.dataset.file;
          else delete meta.forms[t.dataset.char];
          const n = String(t.dataset.name || '').trim().toLowerCase();
          for (const k of Object.keys(meta.relImg)) if (k.trim().toLowerCase() === n) delete meta.relImg[k];
          imgMenu = null;
          rebuild();
          render();
          saveNow();
        }
        break;
      case 'skillNew': skillForm = 'new'; render(); break;
      case 'skillEdit': skillForm = Number(t.dataset.i); render(); break;
      case 'skillDel':
        if (meta && confirm('ลบสกิลนี้?')) {
          meta.me.skills.splice(Number(t.dataset.i), 1);
          skillForm = null;
          render();
          saveNow();
        }
        break;
      case 'saveSkill': {
        if (!meta) break;
        const box = t.closest('[data-form]');
        const n = box.querySelector('[data-f="n"]').value.trim();
        const d = box.querySelector('[data-f="d"]').value.trim();
        if (!n) { toast('warning', 'ใส่ชื่อสกิลก่อน'); break; }
        if (!Array.isArray(meta.me.skills)) meta.me.skills = [];
        if (typeof skillForm === 'number') { meta.me.skills[skillForm] = { n, d }; skillForm = null; }
        else { meta.me.skills.push({ n, d }); skillForm = 'new'; }
        render();
        saveNow();
        break;
      }
      case 'cancelForm': editing = null; skillForm = null; relForm = null; urlFor = null; phoneForm = false; shopForm = null; missionForm = null; apptForm = null; giftFor = null; render(); break;
      case 'thoughtRegen': thoughtOpen = t.dataset.name; genThought(t.dataset.name); break;
      case 'thoughtForce':
        sceneForce.set(keyOf(t.dataset.name), chatSig(ctx().chat));
        thoughtOpen = t.dataset.name;
        render();
        break;
      case 'phoneOpen': {
        phoneName = t.dataset.name;
        phoneSel = null;
        phoneStick = true;
        const th = meta && threadOf(meta.phone, phoneName);
        if (th && th.unread) { th.unread = 0; save(); }
        render();
        break;
      }
      case 'phoneBack': phoneName = null; phoneSel = null; render(); break;
      case 'phoneNew': phoneForm = true; render(); break;
      case 'phoneContactCreate': {
        if (!meta) break;
        const name = t.closest('[data-form]').querySelector('[data-f="name"]').value.trim();
        if (!name) { toast('warning', 'ใส่ชื่อตัวละครก่อน'); break; }
        const normalize = isTouhou() ? touhouContactKey : keyOf;
        if (isTouhou() && !touhouLessons(name).length) break;
        if (Object.keys(cur.state.rel || {}).some(n => normalize(n) === normalize(name))) { toast('warning', 'มีรายชื่อนี้อยู่แล้ว'); break; }
        meta.customRel[name] = { type: '', bond: 0 };
        phoneForm = false;
        phoneName = name;
        phoneStick = true;
        rebuild();
        render();
        saveNow();
        break;
      }
      case 'genCancel': cancelGen(); break;
      case 'phoneSend': phoneSend(); break;
      case 'phoneInitiate':
        if (phoneName) requestReply(phoneName, 'initiate');
        break;
      case 'phoneRegen': phoneRegen(); break;
      case 'phoneClear':
        if (meta && phoneName && confirm(`ล้างข้อความทั้งหมดกับ ${phoneName}?`)) {
          const th = threadOf(meta.phone, phoneName);
          if (th) { th.msgs = []; th.unread = 0; th.updated = 0; }
          phoneSel = null;
          applyPhoneCtx();
          updateBadges();
          updateThread();
          saveNow();
        }
        break;
      case 'msgSel': phoneSel = phoneSel === t.dataset.id ? null : t.dataset.id; updateThread(false); break;
      case 'msgEdit': {
        const m = meta && phoneName && threadOf(meta.phone, phoneName)?.msgs.find((x) => x.id === t.dataset.id);
        if (!m) break;
        const v = prompt('แก้ข้อความ', m.text);
        if (v !== null && v.trim()) { m.text = v.trim(); save(); applyPhoneCtx(); }
        phoneSel = null;
        updateThread(false);
        break;
      }
      case 'msgDel': {
        const th = meta && phoneName && threadOf(meta.phone, phoneName);
        if (!th) break;
        th.msgs = th.msgs.filter((x) => x.id !== t.dataset.id);
        phoneSel = null;
        save();
        applyPhoneCtx();
        updateThread(false);
        break;
      }
      case 'aNew': apptForm = '@new'; render(); break;
      case 'aEdit': apptForm = t.dataset.key; render(); break;
      case 'aDel':
        if (meta && confirm('ลบนัดหมายนี้?')) {
          meta.appts = meta.appts.filter((x) => x.id !== t.dataset.key);
          apptForm = null;
          rebuild();
          render();
          saveNow();
        }
        break;
      case 'aSave': {
        if (!meta) break;
        const box = t.closest('[data-form]');
        const get = (f) => box.querySelector(`[data-f="${f}"]`).value.trim();
        const title = get('title');
        if (!title) { toast('warning', 'ใส่เรื่องที่นัดก่อน'); break; }
        const f = { title, who: get('who'), date: get('date'), time: get('time'), place: get('place') };
        const old = t.dataset.id && meta.appts.find((x) => x.id === t.dataset.id);
        if (old) {
          if (old.date !== f.date || old.time !== f.time) old.notified = false;
          Object.assign(old, f);
        } else meta.appts.push({ id: `m-${newItemId().slice(2)}`, ...f, status: 'upcoming', notified: false });
        apptForm = null;
        rebuild();
        render();
        saveNow();
        break;
      }
      case 'aDone': case 'aCancel': case 'aReopen': {
        const a = (cur.appts || []).find((x) => x.key === t.dataset.key);
        const ref = a && refOfAppt(a);
        if (!ref) break;
        ref.status = { aDone: 'done', aCancel: 'cancelled', aReopen: 'upcoming' }[t.dataset.act];
        rebuild();
        render();
        saveNow();
        break;
      }
      case 'thReviewMission': {
        const pending = touhouPendingOffers().find(([id]) => id === t.dataset.id);
        if (pending) openTouhouMissionOffer(...pending);
        break;
      }
      case 'bGen': genBoard(); break;
      case 'bReview': {
        const offer = isTouhou() && meta?.board.offers.find(item => item.id === t.dataset.id);
        if (offer) openTouhouMissionOffer(offer.id, offer, 'board');
        break;
      }
      case 'bDecline':
      case 'bAccept':
        decideBoardOffer(meta?.board.offers.find(item => item.id === t.dataset.id), t.dataset.act === 'bAccept' ? 'accept' : 'declined');
        break;
      case 'mNew': missionForm = '@new'; render(); break;
      case 'mEdit': missionForm = t.dataset.id; render(); break;
      case 'mDel':
        if (meta && confirm('ลบภารกิจนี้?')) {
          const id = t.dataset.id;
          delete meta.mCustom[id];
          if (isTouhou()) {
            meta.manual = meta.manual.filter(entry => {
              const mission = entry.patch?.mission;
              return !(mission && Object.keys(mission).length === 1 && Object.hasOwn(mission, id));
            });
          }
          missionForm = null; apptForm = null; giftFor = null;
          rebuild();
          render();
          saveNow();
        }
        break;
      case 'mSave': {
        if (!meta) break;
        const box = t.closest('[data-form]');
        const get = (f) => box.querySelector(`[data-f="${f}"]`).value.trim();
        const title = get('title');
        if (!title) { toast('warning', 'ใส่ชื่อภารกิจก่อน'); break; }
        const max = Math.max(0, Math.round(Number(get('max')) || 0));
        const id = t.dataset.id;
        const old = id && meta.mCustom[id];
        const base = old || { cur: 0, status: '' };
        const nid = old ? id : `u-${newItemId().slice(2)}`;
        meta.mCustom[nid] = { ...base, title, rank: get('rank'), objective: get('objective'), reward: get('reward'), max, cur: Math.min(Number(base.cur) || 0, max || Infinity) };
        missionForm = null; apptForm = null; giftFor = null;
        rebuild();
        render();
        saveNow();
        break;
      }
      case 'mPlus': case 'mDone': case 'mFail': case 'mReopen': {
        if (!meta) break;
        const id = t.dataset.id;
        const c = meta.mCustom[id];
        const v = { mDone: 'done', mFail: 'failed', mReopen: '' }[t.dataset.act];
        if (c && isTouhou()) {
          const progress = parseBar(cur.state.mission[id]?.progress);
          const max = progress?.max || Number(c.max) || 0;
          const current = progress?.cur || 0;
          const patch = t.dataset.act === 'mPlus'
            ? { progress: `${Math.min(max, current + 1)}/${max}` }
            : { status: v, reopened: t.dataset.act === 'mReopen',
              ...(v === 'done' && max > 0 ? { progress: `${max}/${max}` } : {}) };
          meta.manual.push({ at: ctx().chat.length, patch: { mission: { [id]: patch } } });
        } else if (t.dataset.act === 'mPlus') {
          if (c) c.cur = Math.min(Number(c.max) || Infinity, (Number(c.cur) || 0) + 1);
        } else if (c) {
          c.status = v;
          if (v === 'done' && Number(c.max)) c.cur = Number(c.max);
        } else {
          meta.manual = meta.manual.filter((m) => {
            const ms = m?.patch?.mission;
            return !(ms && Object.keys(ms).length === 1 && ms[id] && Object.keys(ms[id]).length === 1 && 'status' in ms[id]);
          });
          meta.manual.push({ at: ctx().chat.length, patch: { mission: { [id]: { status: v, reopened: t.dataset.act === 'mReopen' } } } });
        }
        rebuild();
        render();
        saveNow();
        break;
      }
      case 'mClaim': {
        if (!meta) break;
        const id = t.dataset.id;
        const m = cur.state.mission?.[id];
        const amount = rewardAmount(m?.reward, shopCfg().currency?.name);
        if (!m || !amount || meta.mClaimed[id]) break;
        meta.mClaimed[id] = true;
        setMoney(meta, balanceOf() + amount);
        rebuild();
        render();
        saveNow();
        toast('success', `ได้รับ ${fmtMoney(amount)} ${shopCfg().currency?.name || 'Coin'}`);
        break;
      }
      case 'autoNow': {
        const a = meta && ensureAuto(meta.phone, 0);
        if (a) { a.lastLen = (ctx().chat || []).length; save(); }
        autoText(true);
        break;
      }
      case 'buy': buyItem(t.dataset.id); break;
      case 'useItem': useItem(t.dataset.id); break;
      case 'giftOpen':
        if (!Object.keys(cur.state.rel || {}).length) { toast('warning', 'ยังไม่มีตัวละครในรายชื่อให้มอบ'); break; }
        giftFor = giftFor === t.dataset.id ? null : t.dataset.id;
        render();
        break;
      case 'giftSend': giveItem(t.dataset.id, t.closest('[data-form]')?.querySelector('[data-f="who"]')?.value); break;
      case 'itemEffectAdd': {
        const rows = t.closest('[data-form]')?.querySelector('[data-item-effects]');
        if (!rows) break;
        rows.insertAdjacentHTML('beforeend', itemEffectRow());
        rows.lastElementChild.querySelector('[data-effect-name]').focus();
        break;
      }
      case 'itemEffectRemove':
        t.closest('[data-item-effect]')?.remove();
        break;
      case 'itemNew': shopForm = '@new'; render(); break;
      case 'itemEdit': shopForm = t.dataset.id; render(); break;
      case 'itemDel':
        if (meta && confirm('ลบสินค้านี้ออกจากร้าน? (ของที่ซื้อไปแล้วยังอยู่ในรายการของที่มี)')) {
          const item = meta.shop.custom.find(entry => entry.id === t.dataset.id);
          if (item) item.archived = true;
          shopForm = null;
          render();
          saveNow();
        }
        break;
      case 'saveItem': {
        if (!meta) break;
        const box = t.closest('[data-form]');
        const get = (f) => box.querySelector('[data-f="' + f + '"]')?.value.trim() || '';
        const name = get('name');
        const price = Math.round(Number(get('price')));
        if (!name) { toast('warning', 'ใส่ชื่อสินค้าก่อน'); break; }
        if (!Number.isFinite(price) || price < 0) { toast('warning', 'ใส่ราคาเป็นตัวเลข'); break; }
        const id = t.dataset.id;
        const hit = id && meta.shop.custom.find((x) => x.id === id);
        const effects = [];
        const keys = new Set();
        let error = "";
        for (const row of box.querySelectorAll('[data-item-effect]')) {
          const name = itemStatName(row.querySelector('[data-effect-name]').value).slice(0, 60);
          const text = row.querySelector('[data-effect-amount]').value.trim().normalize('NFKC')
            .replace(/−/g, '-').replace(/[๐-๙]/g, ch => String(ch.charCodeAt(0) - 0x0e50));
          if (!name && !text) continue;
          const amount = Number(text);
          if (!name || !/^[+-]?\d+$/.test(text) || !Number.isSafeInteger(amount)) {
            error = 'ใส่ชื่อสถานะและค่าบวกหรือลบเป็นจำนวนเต็ม';
            break;
          }
          const key = itemStatKey(name);
          if (keys.has(key)) { error = 'ไม่ต้องใส่ชื่อสถานะซ้ำ'; break; }
          keys.add(key);
          effects.push({ name, amount });
        }
        if (error) { toast('warning', error); break; }
        const data = { name, price, cat: get('cat').slice(0, 60) || 'ของที่เพิ่มเอง', desc: get('desc'), effects };
        if (hit) { Object.assign(hit, data); shopForm = null; }
        else { meta.shop.custom.push({ id: newItemId(), ...data }); shopForm = '@new'; }
        shopCategory = data.cat;
        applyPhoneCtx();
        render();
        saveNow();
        break;
      }
      case 'learnDanmaku': {
        if (!meta || !isTouhou()) break;
        const name = t.dataset.name;
        const rel = relOf(name);
        const lesson = touhouLessons(name).find(entry => entry.id === t.dataset.id);
        if (!rel || !lesson || bondScore(rel.bond) < lesson.required) break;
        const learned = meta.touhouLessons ||= {};
        if (Object.hasOwn(learned, lesson.id)) break;
        learned[lesson.id] = lesson;
        applyPhoneCtx();
        saveNow();
        render();
        toast('success', `เรียน ${lesson.name} แล้ว`);
        break;
      }
      case 'relNew': relForm = '@new'; render(); break;
      case 'relCreate': {
        if (!meta) break;
        const box = t.closest('[data-form]');
        const name = box.querySelector('[data-f="name"]').value.trim();
        const type = box.querySelector('[data-f="type"]').value.trim();
        if (!name) { toast('warning', 'ใส่ชื่อตัวละครก่อน'); break; }
        const normalize = isTouhou() ? touhouContactKey : keyOf;
        if (isTouhou() && !touhouLessons(name).length) break;
        const exists = n => normalize(n) === normalize(name);
        if (Object.keys(cur.state.rel || {}).some(exists)) { toast('warning', 'มีตัวละครนี้อยู่แล้ว'); break; }
        meta.customRel[name] = { type, bond: 0 };
        relForm = null;
        imgMenu = `rel:${name}`;
        rebuild();
        render();
        saveNow();
        break;
      }
      case 'relEdit': relForm = t.dataset.name; render(); break;
      case 'saveRel': {
        const c = meta?.customRel?.[t.dataset.name];
        if (!c) break;
        const box = t.closest('[data-form]');
        const get = (f) => box.querySelector(`[data-f="${f}"]`).value.trim();
        const values = { type: get('type'), stage: get('stage'), bond: Math.max(0, Number(get('bond')) || 0) };
        if (cur.journey || isTouhou()) {
          values.bond = Math.min(100, Math.round(values.bond));
          meta.manual.push({ at: ctx().chat.length, patch: { rel: { [t.dataset.name]: { ...values, delta: 0 } } } });
        } else Object.assign(c, values);
        relForm = null;
        rebuild();
        render();
        saveNow();
        break;
      }
      case 'relDel':
        if (meta && confirm('ลบตัวละครที่เพิ่มไว้นี้?')) {
          const name = t.dataset.name;
          delete meta.customRel[name];
          if (cur.journey || isTouhou()) {
            meta.manual = meta.manual.filter(entry => {
              const patch = entry?.patch;
              return !(patch?.rel && Object.keys(patch).length === 1 && Object.keys(patch.rel).length === 1 &&
                Object.hasOwn(patch.rel, name));
            });
          }
          relForm = null;
          imgMenu = null;
          rebuild();
          render();
          saveNow();
        }
        break;
      case 'syncServer':
        (async () => {
          await Promise.all([progressStore.sync(), prefs?.sync()]);
          applyCfg();
          render();
          toast('success', 'ซิงค์กับเซิร์ฟเวอร์แล้ว');
        })();
        break;
      case 'syncNow':
        (async () => {
          try { await ctx().reloadCurrentChat?.(); toast('success', 'โหลดข้อมูลล่าสุดแล้ว'); }
          catch (err) { console.warn('[Bot Console] reload failed', err); toast('error', 'โหลดแชทไม่สำเร็จ'); }
        })();
        break;
      case 'edit': editing = t.dataset.key; render(); break;
      case 'cancel': editing = null; render(); break;
      case 'save': commitEdit(); break;
      default: break;
    }
  });

  panel.addEventListener('error', (e) => {
    const img = e.target;
    if (!img?.classList?.contains('bc-rimg')) return;
    let list = [];
    try { list = JSON.parse(img.dataset.c || '[]'); } catch { }
    const next = Number(img.dataset.i || 0) + 1;
    if (next < list.length) { img.dataset.i = String(next); img.src = list[next]; }
    else img.remove();
  }, true);

  panel.addEventListener('keydown', (e) => {
    if (e.target.classList?.contains('bcp-ta')) {
      if (e.key === 'Enter' && !e.shiftKey && !e.isComposing && !isTouch()) { e.preventDefault(); phoneSend(); }
      return;
    }
    if (e.target.tagName !== 'INPUT' || !e.target.classList?.contains('bc-input') || e.isComposing) return;
    if (e.key === 'Enter') e.target.closest('[data-form]')?.querySelector('[data-primary]')?.click();
    if (e.key === 'Escape') { editing = null; skillForm = null; relForm = null; urlFor = null; phoneForm = false; shopForm = null; missionForm = null; apptForm = null; giftFor = null; render(); }
  });

  panel.addEventListener('change', async (e) => {
    const t = e.target;
    if (t.dataset?.act === 'importChat') {
      const file = t.files?.[0];
      t.value = '';
      if (file) await importActiveChat(file);
      return;
    }
    if (t.dataset?.act === 'shopCategory') {
      shopCategory = t.value;
      shopForm = null;
      render();
      panel.querySelector('[data-act="shopCategory"]')?.focus({ preventScroll: true });
      return;
    }
    if (t.dataset?.act === 'regexToggle') {
      const done = await setRegexEnabled(t.dataset.scope, t.dataset.key, t.checked);
      if (!done) t.checked = !t.checked;
      try { rebuild(); } catch { }
      render();
      return;
    }
    const meta = getMeta();
    if (!meta) return;
    if (t.dataset?.act === 'appointOn') {
      meta.appointOn = t.checked;
      save();
      applyApptPrompt();
      return;
    }
    if (t.dataset?.act === 'thoughtsOn') {
      meta.thoughtsOn = t.checked;
      save();
      applyThoughtPrompt();
      return;
    }
    if (t.dataset?.act === 'autoOn') {
      ensureAuto(meta.phone, 0).on = t.checked;
      if (t.checked) meta.phone.auto.lastLen = (ctx().chat || []).length;
      save();
      return;
    }
    if (t.dataset?.act === 'autoEvery') {
      ensureAuto(meta.phone, 0).every = Number(t.value) || 3;
      save();
      return;
    }
    if (t.dataset?.act === 'phoneShare') {
      meta.phone.share = t.checked;
      save();
      applyPhoneCtx();
      return;
    }
    if (t.dataset?.act === 'toggle') {
      meta.hidden[t.dataset.key] = !t.checked;
      save();
      applyUi();
    }
  });
}

function bindEvents() {
  const c = ctx();
  const et = c.eventTypes || c.event_types || {};
  for (const event of [et.CHAT_CHANGED, et.CHARACTER_EDITED]) {
    if (event) c.eventSource.on(event, () => {
      syncChatRegex();
      themeVisibleCards(document.getElementById('chat'));
      refreshHsrSkillCards?.();
    });
  }
  if (et.GENERATION_STARTED) c.eventSource.on(et.GENERATION_STARTED, (type, _options, dryRun) => {
    if (dryRun) return;
    syncChatRegex();
    generationType = type || 'normal';
    ambientPost = ['normal', 'regenerate', 'swipe', 'continue', 'group_chat'].includes(generationType) && Math.random() < .35;
    const c = ctx();
    const last = c.chat?.at(-1);
    pendingReply = ['regenerate', 'swipe'].includes(type) && last && !last.is_user && !last.is_system
      ? { metadata: c.chatMetadata, index: c.chat.length - 1 } : null;
    if (pendingReply || c.chatMetadata !== lastMd || !cur) {
      rebuild();
      if (open && !formOpen()) render();
    } else applyPhoneCtx(quietTasks > 0);
  });
  if (et.MESSAGE_SENT) c.eventSource.on(et.MESSAGE_SENT, (id) => {
    const msg = ctx().chat?.[id];
    if (!msg?.is_user || msg.is_system || !resolveProfile()) return;
    (msg.extra ||= {}).bcBagTurn = true;
    void awardActivity([Number(id)]);
    applyTurnPrompt(quietTasks > 0);
    if (cur?.journey && /<HSR_DOSSIER\b/i.test(msg.mes)) applyJourneyPrompt(quietTasks > 0);
    if (isTouhou() && isTouhouDossier(msg.mes)) rebuild();
  });
  if (et.USER_MESSAGE_RENDERED) c.eventSource.on(et.USER_MESSAGE_RENDERED, id => {
    if (resolveProfile()) void awardActivity([Number(id)]);
  });
  const endTurn = () => {
    generationType = '';
    ambientPost = false;
    pendingReply = null;
  };
  if (et.GENERATION_ENDED) c.eventSource.on(et.GENERATION_ENDED, endTurn);
  if (et.GENERATION_STOPPED) c.eventSource.on(et.GENERATION_STOPPED, () => { endTurn(); refresh(); });
  ['CHAT_CHANGED', 'MESSAGE_SENT', 'MESSAGE_RECEIVED', 'MESSAGE_EDITED', 'MESSAGE_DELETED', 'MESSAGE_SWIPED', 'MESSAGE_UPDATED', 'GENERATION_ENDED', 'CHARACTER_EDITED']
    .forEach((n) => { if (et[n]) c.eventSource.on(et[n], refresh); });
  const flushNotices = () => {
    hsrPopups?.flush();
    showTouhouRelationshipChanges();
  };
  const stopButton = document.querySelector('#mes_stop');
  if (stopButton) new MutationObserver(flushNotices)
    .observe(stopButton, { attributes: true, attributeFilter: ['style', 'class', 'hidden'] });
  document.addEventListener('visibilitychange', showTouhouRelationshipChanges);

  document.addEventListener('click', (e) => {
    if (e.target.closest?.('#user_avatar_block .avatar-container')) setTimeout(refresh, 400);
  });
}

jQuery(() => {
  if (!window.SillyTavern?.getContext) {
    console.error('[Bot Console] SillyTavern.getContext() not found - SillyTavern is too old.');
    return;
  }
  progressStore = createProgressStore(ctx().getRequestHeaders?.(), () => {
    if (panel) panel.dataset.decoration = progressStore.get().equipped;
    if (panel && cur?.journey && cfg.hsrSkin === HIMEKO.id && !skinPreview && panel.dataset.skin !== activeSkin()) {
      applySkin();
      if (open) render();
    }
    if (open && ['settings', 'decorations'].includes(tab) && !formOpen()) render();
  });
  const showUpdateSettings = () => { if (open && tab === 'settings' && settingsSection === 'system') render(); };
  updater = createUpdater(ctx, showUpdateSettings);
  botUpdater = createBotUpdater(ctx, showUpdateSettings, isGenerating);
  mountUi();
  mountTouhouMissionPopup();
  mountTouhouRelationshipPopup();
  for (const sheet of ['./hsr-skill-cards.css', './hsr-transformation.css', './hsr-modern.css', './hsr-kafka.css', './hsr-himeko.css']) {
    const link = document.createElement('link');
    link.rel = 'stylesheet';
    link.href = new URL(sheet + '?v=2.1.4-compact-cards', import.meta.url).href;
    document.head.append(link);
  }
  const formatter = ctx().messageFormatter;
  if (formatter?.stage?.BEFORE_REGEX != null) formatter.addHook((text, context) =>
    context.isUser || context.isReasoning || !resolveProfile() ? text : storyMetadata(text),
  { stage: formatter.stage.BEFORE_REGEX });
  registerTouhouSkillCards(formatter, () => hasName(ctx(), TOUHOU_NAME), () => cfg.touhouSkin);
  refreshTouhouHeaders = registerTouhouHeaders({
    active: isTouhou,
    chat: () => ctx().chat || [],
    relation: relOf,
    learned: () => getMeta()?.touhouLessons || {},
  });
  refreshHsrSkillCards = registerHsrSkillCards(ctx().messageFormatter, () => resolveProfile()?.id === 'hsr', () => ctx().chat, userName);
  refreshHsrSkillCards();
  let sendOnEnter = () => {
    const setting = document.getElementById('send_on_enter')?.value;
    return setting === '1' || (setting !== '-1' && !matchMedia('(pointer: coarse)').matches);
  };
  void import('/scripts/RossAscends-mods.js').then(host => {
    if (typeof host.shouldSendOnEnter === 'function') sendOnEnter = host.shouldSendOnEnter;
  }).catch(() => {});
  syncHsrTransformation = registerHsrTransformation({
    chatKey: () => {
      const c = ctx();
      return hasChat() && resolveProfile()?.id === 'hsr' ? chatViewKey(c, c.chatMetadata) : null;
    },
    canSend: (composer, button) => !composer.disabled && !composer.readOnly && !button.disabled,
    playerName: userName,
    sendOnEnter: () => sendOnEnter(),
  });
  hsrPopups = createHsrStoryPopups({
    canShow: () => !!cur?.journey && !generationType && !isGenerating() && !quietTasks,
    portrait: name => avatarCircle(name, relOf(name)),
    choose: (id, choice) => handleHsrAction({ act: 'hsrChoose', id, choice }, getMeta()),
    decide: (id, choice) => handleHsrAction({ act: 'hsrDecide', id, choice }, getMeta()),
    track: id => {
      const meta = getMeta();
      if (meta?.hsr?.tracked !== id) handleHsrAction({ act: 'hsrTrack', id }, meta);
    },
    openRelationships: () => {
      if (!open) setOpen(true);
      phoneLocked = false;
      openTab('rel');
    },
  });
  panel.dataset.decoration = progressStore.get().equipped;
  bindEvents();
  setTimeout(() => void updater.check(), 3000);
  setTimeout(() => void botUpdater.check(), 4000);
  const eventTypes = ctx().eventTypes || ctx().event_types || {};
  for (const event of [eventTypes.CHAT_CHANGED, eventTypes.CHARACTER_EDITED, eventTypes.GENERATION_ENDED]) {
    if (event) ctx().eventSource.on(event, () => { void botUpdater.check(); });
  }
  refresh();
  mountApiDrawer();
  applySkin();
  themeVisibleCards(document.getElementById('chat'));
  void import('/scripts/extensions/regex/engine.js').then(module => {
    readHostRegex = module.getRegexScripts;
    syncChatRegex();
  }).catch(() => {});
  initMemory();
  void startPrefs().catch(error => console.warn('[Bot Console] settings sync failed', error));
  void restoreLicenses(extSlot()).then(async (valid) => {
    if (valid) { storeLicense(); saveApi(); }
    applyCfg();
    await initMemory();
    render();
    void syncLicense();
  }).catch((e) => console.warn('[Bot Console] saved license verification failed', e));
});

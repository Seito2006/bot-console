import { formDirectionPrompt } from './hsr-form-effects.js';

const thaiAction = /(?:แปลงร่าง|เปลี่ยน(?:ไปเป็น|เป็น)?ร่าง|สลับร่าง|เข้าสู่ร่าง|คืนร่าง|ปลดล็อก(?:ร่าง|วิถี)|(?:เปลี่ยนไปใช้|เปลี่ยน|สลับ)\s*(?:Path\b|วิถี))/i;
const thaiPlayer = /(?:^|\s|จากนั้น|แล้ว|ก่อนที่)(?:ตัวฉัน|ตัวผม|ฉัน|ผม|เรา|ข้า|ดิฉัน|หนู|\{\{user\}\})\s*(?:จึง|ก็)?\s*(?:ขอ|จะ|กำลัง|เริ่ม|ตัดสินใจ(?:ที่จะ)?|เลือก(?:ที่จะ)?|ทำการ|ลอง|ค่อย ๆ)?\s*$/;
const thaiBodyChange = /(?:ร่าง(?:กาย)?(?:ของ)?\s*(?:ฉัน|ผม|ข้า|เรา|ดิฉัน|หนู|\{\{user\}\})[^?？]{0,180}?(?:แปรสภาพ|เปลี่ยน(?:แปลง)?(?:ไป)?เป็น|เผย(?:ให้เห็น)?ร่าง(?:จริง|แท้|ใหม่|เดิม|ที่อยู่ภายใน))|ร่าง(?:นั้น|นี้|ใหม่)\s*(?:ของ)?(?:ฉัน|ผม|ข้า|เรา|ดิฉัน|หนู)\s*(?:ก็|ได้)?\s*เปลี่ยน(?:ไป)?เป็น)/;
const englishAction = /\b(?:transform(?:ing)?(?=\s*(?:$|,|!|\bnow\b)|\s+(?:myself|into|to)\b)|(?:chang(?:e|ing)|switch(?:ing)?|shift(?:ing)?)\s+(?:(?:into|to|my)\s+)?(?:form|path)|(?:enter|take(?:\s+on)?|assume|revert\s+to|(?:change|switch|shift)\s+(?:into|to))\s+(?:my|the|a|an)\s+(?:[^.!?\r\n]{0,68}\s)?form)\b/i;

export function isHsrTransformation(draft, playerName = '') {
  const text = draft.trim();
  if (!text || text.startsWith('/') || /^\(?\s*OOC\b/i.test(text)) return false;
  const prose = text.replace(/[*_]/g, ' ');
  const narration = prose.replace(/“[^”\r\n]*”|"[^"\r\n]*"|「[^」\r\n]*」/g, ' ');
  const actionText = narration.trim() ? narration : prose.replace(/[“”"「」]/g, ' ');
  return actionText.split(/[\n.!。;,]+/).some(line => {
    const clause = line.trim().replace(/^[\s*_>(\[]+/, '').replace(/[\s*_\])]+$/, '');
    if (!clause || /[?？]|(?:ถ้า|สมมุติ|สมมติ|ทำไม|ยังไม่|ไม่(?:ได้|อยาก|ขอ|จะ|ยอม|ต้องการ)?\s*(?:แปลง|เปลี่ยน|สลับ|เข้าสู่|คืนร่าง|แปรสภาพ|เผยร่าง))|\b(?:if|whether|why|how|never|cannot|can't|don't|didn't|won't|not)\b/i.test(clause)) return false;
    if (thaiBodyChange.test(clause)) return true;
    if (/(?:ร่าง(?:กาย)?(?:ของ)?(?:ผม|ฉัน|ข้า|เรา)|ตัว(?:ผม|ฉัน))\s*(?:ก็|จึง|กำลัง|เริ่ม|ค่อย\s*ๆ|ได้|พลัน|นั้น|เอง|\s)*(?:กลาย(?:ร่าง|เป็น)|แปรเปลี่ยน|เปลี่ยนรูปลักษณ์|เปลี่ยนไป(?:อย่างสิ้นเชิง)?)/.test(clause)) return true;
    const thai = thaiAction.exec(clause);
    if (thai) {
      const before = clause.slice(0, thai.index).trim();
      if (!before || thaiPlayer.test(before) || (playerName && thaiPlayer.test(before.replaceAll(playerName, ' ฉัน'))) ||
        /^(?:ขอ|จะ|กำลัง|เริ่ม|ลอง|จากนั้น|แล้ว|ค่อย ๆ|ถึงเวลา(?:ที่จะ)?|ได้เวลา(?:ที่จะ)?)\s*$/.test(before)) return true;
      if (/^(?:ผม|ฉัน|ข้า|เรา).{0,100}(?:ก่อนจะ|จากนั้นจึง|แล้วจึง|พร้อมกับ|แล้วก็)\s*$/.test(before)) return true;
    }
    const english = englishAction.exec(clause);
    if (!english) return false;
    const before = clause.slice(0, english.index).trim();
    return (!before && /^(?:transform(?:\s+(?:into|to)|$)|(?:change|switch|shift)\s+(?:my\s+)?(?:form|path)\b)/i.test(clause)) ||
      /(?:^|\bthen\s+)(?:I(?:\s+(?:will|now|begin\s+to|choose\s+to|start\s+to))?|I['’]m(?:\s+now)?)$/i.test(before);
  });
}

const paths = ['Destruction', 'Hunt', 'Erudition', 'Harmony', 'Nihility', 'Preservation', 'Abundance', 'Remembrance', 'Elation'];
const fields = [
  ['formName', 'ชื่อร่าง'], ['path', 'Path'], ['element', 'ธาตุ'], ['appearance', 'Appearance'],
  ['ability', 'Ability'], ['limits', 'ข้อจำกัด / ระยะเวลา'], ['trigger', 'เงื่อนไขการแปลงหรือคืนร่าง'],
];

function withTransformation(draft, values) {
  const details = fields.flatMap(([name, label]) => {
    const value = values.get(name)?.trim();
    return value ? ['**' + label + '** — ' + value] : [];
  });
  return draft.trimEnd() + '\n\n**ข้อมูลร่างที่ผู้เล่นยืนยัน**\n\n' + details.join('\n\n');
}

export function registerHsrTransformation({ chatKey, canSend, sendOnEnter, playerName = () => '' }) {
  const dialog = document.createElement('dialog');
  dialog.className = 'bc-hsr-transform';
  dialog.setAttribute('aria-labelledby', 'bc-hsr-transform-title');
  dialog.innerHTML = `
    <form>
      <header>
        <span class="bc-hsr-transform-mark" aria-hidden="true">✧</span>
        <div><h2 id="bc-hsr-transform-title">กำหนดร่างใหม่</h2>
        <p>รายละเอียดร่างจะส่งไปพร้อมข้อความของคุณ</p></div>
        <button type="button" data-action="edit" class="bc-hsr-transform-close" aria-label="กลับไปแก้ข้อความ">×</button>
      </header>
      <p class="bc-hsr-transform-draft"></p>
      <div class="bc-hsr-transform-fields">
        <label>ชื่อร่าง <small>ไม่บังคับ</small><input name="formName" maxlength="100" placeholder="ชื่อที่ใช้เรียกร่างนี้"></label>
        <label>Path <span aria-hidden="true">*</span><input name="path" list="bc-hsr-transform-paths" maxlength="80" placeholder="เลือกหรือพิมพ์ Path" required autofocus>
          <datalist id="bc-hsr-transform-paths">${paths.map(path => '<option value="' + path + '"></option>').join('')}</datalist>
        </label>
        <label class="bc-hsr-transform-wide">Appearance <span aria-hidden="true">*</span><textarea name="appearance" maxlength="650" rows="2" placeholder="รูปลักษณ์ ชุด อาวุธ หรือสิ่งที่เปลี่ยนไป" required></textarea></label>
        <label class="bc-hsr-transform-wide">Ability <span aria-hidden="true">*</span><textarea name="ability" maxlength="950" rows="3" placeholder="ความสามารถใหม่และผลของมันในฉาก" required></textarea></label>
        <details class="bc-hsr-transform-wide"><summary>ธาตุและเงื่อนไขเพิ่มเติม</summary>
          <div class="bc-hsr-transform-extra">
            <label>ธาตุ<input name="element" maxlength="80" placeholder="เช่น Ice, Quantum"></label>
            <label>ข้อจำกัด / ระยะเวลา<input name="limits" maxlength="260" placeholder="เช่น ใช้ได้ 3 นาที"></label>
            <label class="bc-hsr-transform-wide">เงื่อนไขการแปลงหรือคืนร่าง<input name="trigger" maxlength="300" placeholder="เหตุการณ์หรือเงื่อนไขที่ทำให้เปลี่ยนร่าง"></label>
          </div>
        </details>
      </div>
      <p class="bc-hsr-transform-error" role="status" hidden></p>
      <footer>
        <button type="button" data-action="edit">กลับไปแก้</button>
        <button type="button" data-action="original">ส่งข้อความเดิม</button>
        <button type="submit" class="bc-hsr-transform-confirm">ยืนยันและส่ง</button>
      </footer>
    </form>`;
  document.body.append(dialog);
  const fitKeyboard = () => {
    if (dialog.open && window.visualViewport) dialog.style.setProperty('--hsr-keyboard-height', Math.max(100, window.visualViewport.height - 16) + 'px');
  };
  window.visualViewport?.addEventListener('resize', fitKeyboard);
  const form = dialog.querySelector('form');
  const error = dialog.querySelector('.bc-hsr-transform-error');
  let pending, replay = false;

  function close() {
    pending = undefined;
    if (dialog.open) dialog.close();
  }

  function editDraft() {
    const composer = pending?.key === chatKey() ? pending?.composer : null;
    close();
    composer?.focus();
  }

  function send(text) {
    if (!pending || pending.key !== chatKey()) { close(); return; }
    const { composer, draft } = pending;
    const button = document.getElementById('send_but');
    if (!composer.isConnected || composer.value !== draft || !button || !canSend(composer, button)) {
      error.textContent = 'ช่องแชทยังไม่พร้อมหรือข้อความร่างเปลี่ยนแล้ว กรุณากลับไปตรวจข้อความ';
      error.hidden = false;
      return;
    }
    close();
    if (text !== draft) {
      composer.value = text;
      composer.dispatchEvent(new Event('input', { bubbles: true }));
    }
    replay = true;
    try { button.click(); } finally { replay = false; }
  }

  form.addEventListener('submit', event => {
    event.preventDefault();
    if (!pending) return;
    const values = new FormData(form);
    for (const name of ['path', 'appearance', 'ability']) {
      if (values.get(name)?.trim()) continue;
      const field = form.elements.namedItem(name);
      field.setCustomValidity('กรุณากรอกข้อมูล');
      field.reportValidity();
      return;
    }
    send(withTransformation(pending.draft, values));
  });
  form.addEventListener('input', event => event.target.setCustomValidity?.(''));
  form.addEventListener('click', event => {
    const action = event.target.closest('[data-action]')?.dataset.action;
    if (action === 'edit') editDraft();
    if (action === 'original' && pending) send(pending.draft);
  });
  dialog.addEventListener('cancel', event => { event.preventDefault(); editDraft(); });

  function intercept(event) {
    if (replay || event.defaultPrevented) return;
    const key = chatKey();
    const composer = document.getElementById('send_textarea');
    const button = document.getElementById('send_but');
    if (key == null || !composer || !button) return;
    if (event.type === 'submit') {
      if (composer.form !== event.target) return;
    } else if (event.type === 'click' || event.type === 'pointerup') {
      if (event.target.closest?.('#send_but') !== button || (event.type === 'pointerup' && event.pointerType !== 'touch')) return;
    } else if (event.target !== composer) return;
    if (event.type === 'beforeinput' && (event.isComposing || !['insertParagraph','insertLineBreak'].includes(event.inputType) ||
      composer.enterKeyHint !== 'send')) return;
    if (event.type === 'keydown' && event.key !== 'Enter') return;
    if (event.type === 'keydown' && (event.shiftKey || event.altKey ||
      event.isComposing || event.keyCode === 229 || !sendOnEnter() ||
      (event.ctrlKey && [...document.querySelectorAll('.mes_edit_done, .mes_reasoning_edit_done')].some(el => el.getClientRects().length)))) return;
    if (!dialog.open && !isHsrTransformation(composer.value, playerName())) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    if (dialog.open) return;
    for (const input of form.querySelectorAll('input,textarea')) input.setCustomValidity('');
    form.reset();
    form.querySelector('details').open = false;
    error.hidden = true;
    pending = { key, composer, draft: composer.value };
    dialog.querySelector('.bc-hsr-transform-draft').textContent = pending.draft;
    dialog.showModal();
    fitKeyboard();
  }

  for (const event of ['click', 'pointerup', 'keydown', 'beforeinput', 'submit']) {
    window.addEventListener(event, intercept, true);
  }
  return () => { if (pending && pending.key !== chatKey()) close(); };
}

export const hsrTransformationPrompt = '[When a player message contains “ข้อมูลร่างที่ผู้เล่นยืนยัน”, use those fields as the player-confirmed form for that scene. Respect the stated Path, appearance, abilities and limits. Continue the story from the player’s declared action and preserve the new form until the story confirms another change or a return. Use the actual form and Path for any corresponding skill event. When the story shows a character successfully changing form, emit exactly one BCSKILL event immediately after that moment with kind "Transformation", actor, form, path, element if known, name (the resulting form or its established title), and effect (the visible result). For the player use their confirmed details. A declaration, preparation, interrupted attempt, or mention of an already active form does not emit this completion event. A separate skill actually used afterward gets its own event.]' + ' ' + formDirectionPrompt;

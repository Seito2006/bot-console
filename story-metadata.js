// Some chat exports escape the delimiters or put a continuation backslash at EOL.
export function storyMetadata(text) {
  return String(text ?? '')
    .replace(/\\?(?:&lt;|<)!--\s*(HSR_JOURNEY|BCT|BCTURN|BCSOCIAL(?:_USER)?)\b([\s\S]*?)\\?--(?:&gt;|>)(?:\\(?=\r?\n|$))?/gi,
      (_, tag, body) => '<!--' + tag + body.replace(/\\(?=\r?$)/gm, '') + '-->')
    .replace(/\\?(?:&lt;|<)(\/?(?:Hsr_Status|User_Status|HSR_PHONE))\s*(?:&gt;|>)/gi, '<$1>');
}

const names = new Map();
for (const [name, ...aliases] of [
  ['Robin', 'โรบิน', 'โรบิ้น'], ['Firefly', 'โฮตารุ', 'ไฟร์ฟลาย', 'ไฟร์ฟลายล์', 'ฮตารุ'],
  ['Herta', 'เฮอร์ต้า', 'เฮอร์ตา'], ['The Herta', 'ท่านเฮอร์ต้า', 'เดอะเฮอร์ต้า'],
  ['Stelle', 'สเตลเล่', 'สเตลล่า', 'สเตลล์', 'สเตล'],
  ['Mitsuki Nanako', 'มิสึกิ นานะโกะ', 'มิซึกิ นานาโกะ'],
  ['Dan Heng', 'ตันเหิง', 'ตานเหิง', 'ดันเฮง'], ['Sunday', 'ซันเดย์'],
  ['Himeko', 'ฮิเมโกะ'], ['Welt', 'เวลท์', 'เวลต์'], ['March 7th', 'มาร์ช 7th', 'มาร์ชเซเว่นธ์', 'มาร์ช'],
  ['Caelus', 'เคลัส'], ['Kafka', 'คาฟก้า', 'คาฟคา'], ['Phainon', 'ไฟนอน', 'ไฟน่อน'],
  ['Acheron', 'อาเครอน'], ['Silver Wolf', 'ซิลเวอร์วูล์ฟ'],
]) {
  for (const alias of [name, ...aliases]) names.set(alias.toLowerCase(), name);
}

export function hsrContactName(name) {
  return names.get(String(name).normalize('NFKC').trim().toLowerCase()) || name;
}

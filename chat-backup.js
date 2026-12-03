const format = 'bot-console-data';
const blocked = new Set(['__proto__', 'constructor', 'prototype']);
const record = value => value && typeof value === 'object' && !Array.isArray(value);

export function downloadChatBackup(consoleData, profile, filename) {
  const data = JSON.stringify({ format, version: 1, profile, consoleData }, null, 2);
  const url = URL.createObjectURL(new Blob([data], { type: 'application/json' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = String(filename || 'Bot Console').replace(/[<>:"/\\|?*\u0000-\u001f]/g, '_') + ' - Console.json';
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function readChatBackup(text) {
  const data = JSON.parse(text, (key, value) => blocked.has(key) ? undefined : value);
  if (data?.format !== format || data.version !== 1 || !record(data.consoleData) ||
      !record(data.consoleData.campaign?.state)) {
    throw new Error('กรุณาใช้ไฟล์ JSON ที่ส่งออกจากเมนูสำรองข้อมูล Extension');
  }
  return data;
}

export function serializeCampaign(campaign) {
  return JSON.parse(JSON.stringify(campaign, (_, value) => value instanceof Map ? { $map: [...value] } : value));
}

export function restoreCampaign(campaign) {
  return campaign && JSON.parse(JSON.stringify(campaign), (key, value) =>
    blocked.has(key) ? undefined : Array.isArray(value?.$map) ? new Map(value.$map) : value);
}

export async function storeChatBackup(context, id, extensionId, consoleData) {
  const character = context.characters?.[context.characterId];
  if (!context.groupId && !character?.avatar) throw new Error('กรุณาเลือกแชทปลายทางก่อน');
  const metadata = { ...context.chatMetadata, [extensionId]: consoleData };
  const chat = [{ chat_metadata: metadata, user_name: 'unused', character_name: 'unused' }, ...context.chat];
  const request = context.groupId ? { id, chat } : {
    ch_name: character.name, file_name: id, avatar_url: character.avatar, chat,
  };
  const response = await fetch(context.groupId ? '/api/chats/group/save' : '/api/chats/save', {
    method: 'POST', headers: context.getRequestHeaders(), body: JSON.stringify(request),
  });
  if (!response.ok) throw new Error('บันทึกแชทไม่ได้ (' + response.status + ')');
}

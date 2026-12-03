const food = 'อาหารและเครื่องดื่ม';
const med = 'เวชภัณฑ์';
const tool = 'อุปกรณ์เดินทาง';
const gift = 'ของฝาก';

const markets = [
  { id: 'supply', name: 'เสบียงนักเดินทาง', goods: [
    ['water', 'น้ำดื่มบรรจุขวด', 20, food, 'น้ำดื่มสำหรับพกติดตัว'],
    ['ration', 'เสบียงอัดแท่ง', 40, food, 'อาหารมื้อเบาระหว่างเดินทาง'],
    ['bandage', 'ผ้าพันแผลพกพา', 55, med, 'ใช้ปฐมพยาบาลบาดแผลเล็กน้อย'],
    ['first-aid', 'ชุดปฐมพยาบาลสนาม', 150, med, 'ชุดทำแผลสำหรับการสำรวจระยะไกล'],
    ['battery', 'เซลล์พลังงานสำรอง', 75, tool, 'แหล่งพลังงานสำหรับอุปกรณ์พกพา'],
    ['lamp', 'ไฟส่องทางแบบหนีบ', 95, tool, 'ใช้ส่องทางโดยไม่ต้องถือ'],
    ['notebook', 'สมุดบันทึกกันชื้น', 65, tool, 'สำหรับจดแผนที่หรือเบาะแส'],
    ['postcard', 'โปสการ์ดเส้นทางดวงดาว', 45, gift, 'ของฝากขนาดเล็กสำหรับเพื่อนร่วมทาง'],
  ] },
  { id: 'luofu', name: 'ร้านค้าบนเซียนโจว', match: /เซียนโจว|หลัวฝู|xianzhou|luofu|aurum alley|ตรอกอรุณ/i, goods: [
    ['tea', 'ชาหอมหลัวฝู', 80, food, 'ชาใบหอมสำหรับแบ่งดื่ม'],
    ['dumpling', 'เกี๊ยวนึ่งไส้เห็ด', 95, food, 'อาหารร้อนจากแผงตลาด'],
    ['plum', 'บ๊วยแห้งเคลือบน้ำผึ้ง', 70, food, 'ของว่างรสเปรี้ยวหวาน'],
    ['balm', 'ยาหม่องสมุนไพร', 130, med, 'ของใช้สำหรับบรรเทาอาการปวดเมื่อย'],
    ['tassel', 'พู่ไหมปักลายเมฆ', 185, gift, 'ของฝากจากช่างทอท้องถิ่น'],
    ['jade', 'ที่คั่นหนังสือหยก', 220, gift, 'ที่คั่นลายเรือดารา'],
    ['compass', 'เข็มทิศช่องเดินเรือ', 260, tool, 'ช่วยอ่านทิศทางตามท่าเรือ'],
  ] },
  { id: 'herta', name: 'ร้านเสบียงสถานีอวกาศ', match: /herta|เฮอร์ต้า|แฮร์ทา|สถานีอวกาศ|space station/i, goods: [
    ['coffee', 'กาแฟจากห้องวิจัย', 65, food, 'กาแฟเข้มสำหรับเวรดึก'],
    ['meal', 'อาหารกล่องสถานี', 110, food, 'มื้อพร้อมอุ่นจากโรงอาหาร'],
    ['med-gel', 'เจลปิดแผลแบบหลอด', 140, med, 'เวชภัณฑ์พกพาจากจุดจ่ายเสบียง'],
    ['scanner', 'เครื่องสแกนแร่พกพา', 320, tool, 'ใช้สำรวจตัวอย่างตามทาง'],
    ['seal', 'แผ่นซีลอุปกรณ์สุญญากาศ', 175, tool, 'ใช้ปิดรอยรั่วของกล่องบรรจุตัวอย่าง'],
    ['toolkit', 'กล่องเครื่องมือไมโคร', 280, tool, 'สำหรับซ่อมชิ้นส่วนขนาดเล็ก'],
    ['model', 'โมเดลสถานีขนาดจิ๋ว', 245, gift, 'ของที่ระลึกจากจุดต้อนรับ'],
  ] },
  { id: 'belobog', name: 'ร้านเสบียงเบโลบ็อก', match: /belobog|jarilo|เบโลบ็อก|เบโลบอก|จาริโล|โบลเดอร์|boulder town/i, goods: [
    ['stew', 'สตูว์ร้อนหม้อเล็ก', 100, food, 'อาหารอุ่นรสเข้ม'],
    ['bread', 'ขนมปังไรย์อบเตาถ่าน', 60, food, 'อาหารที่เก็บได้นาน'],
    ['cocoa', 'โกโก้ร้อนกระติกเล็ก', 85, food, 'เครื่องดื่มสำหรับวันอากาศหนาว'],
    ['warmer', 'ถุงให้ความอบอุ่น', 95, tool, 'ใช้เก็บความอุ่นในเสื้อคลุม'],
    ['goggles', 'แว่นกันหิมะ', 190, tool, 'ช่วยกันลมและหิมะเข้าตา'],
    ['boot-grip', 'แผ่นกันลื่นติดรองเท้า', 240, tool, 'ช่วยเดินบนพื้นน้ำแข็ง'],
    ['crystal', 'เครื่องประดับหินแกะสลัก', 200, gift, 'ของฝากงานฝีมือจากย่านช่าง'],
  ] },
  { id: 'penacony', name: 'ร้านค้าเพนาโคนี', match: /penacony|เพนาโคนี|พีนาโคนี|พินาโคนี|golden hour|ชั่วโมงทอง/i, goods: [
    ['soda', 'โซดาฟองสีอำพัน', 85, food, 'เครื่องดื่มอัดลมจากย่านบันเทิง'],
    ['pastry', 'พายดาววิบวับ', 120, food, 'ขนมอบจากร้านริมถนน'],
    ['candy', 'ลูกอมเปลี่ยนรส', 70, food, 'ของหวานกลิ่นผลไม้'],
    ['mask', 'หน้ากากนอนลายดาว', 160, tool, 'ของใช้สำหรับพักผ่อนระหว่างเดินทาง'],
    ['pen', 'ปากกาหมึกเรืองแสง', 155, tool, 'ใช้บันทึกเรื่องราวในที่แสงน้อย'],
    ['pin', 'เข็มกลัดป้ายโรงละคร', 210, gift, 'ของฝากจากย่านการแสดง'],
    ['box', 'กล่องดนตรีจังหวะวอลซ์', 340, gift, 'ของฝากจากร้านเครื่องดนตรี'],
  ] },
  { id: 'amphoreus', name: 'แผงเสบียงแอมโฟเรียส', match: /amphoreus|[แอ]อมโฟเ?รียส|โอเคมา|okhema|อัมโฟเรียส/i, goods: [
    ['loaf', 'ขนมปังแผ่นเตาหิน', 55, food, 'อาหารเดินทางจากเตาในตลาด'],
    ['figs', 'มะเดื่ออบแห้ง', 70, food, 'ของว่างสำหรับพกไปไกล'],
    ['honey', 'น้ำผึ้งในเหยือกดิน', 90, food, 'น้ำผึ้งจากแผงตลาด'],
    ['salve', 'ขี้ผึ้งสมุนไพร', 115, med, 'เวชภัณฑ์พื้นบ้านสำหรับทำแผล'],
    ['rope', 'เชือกถักใยหนา', 135, tool, 'ใช้ผูกสัมภาระหรืออุปกรณ์'],
    ['lantern', 'ตะเกียงน้ำมันพกพา', 180, tool, 'ให้แสงสว่างระหว่างเดินทาง'],
    ['charm', 'จี้ทองแดงลายอาทิตย์', 215, gift, 'ของฝากจากแผงช่างโลหะ'],
  ] },
  { id: 'express', name: 'จุดเสบียงขบวนรถไฟ', match: /astral express|รถไฟดารา|ขบวนรถไฟ|ขบวนเอ็กซ์เพรส/i, goods: [
    ['tea', 'ชาร้อนประจำขบวน', 55, food, 'เครื่องดื่มจากตู้พักผ่อน'],
    ['bento', 'ชุดอาหารบนขบวน', 105, food, 'อาหารกล่องสำหรับผู้โดยสาร'],
    ['blanket', 'ผ้าห่มเดินทาง', 180, tool, 'พับเก็บได้ในกระเป๋า'],
    ['case', 'กล่องจัดระเบียบสัมภาระ', 170, tool, 'ช่วยเก็บอุปกรณ์ชิ้นเล็ก'],
    ['stamp', 'ตราประทับสมุดเดินทาง', 120, gift, 'ของฝากสำหรับสะสมร่องรอยการเดินทาง'],
    ['train', 'พวงกุญแจรูปขบวนรถไฟ', 160, gift, 'ของที่ระลึกจากขบวน'],
  ] },
];

const locationTypes = [
  { id: 'clinic', name: 'จุดจ่ายเวชภัณฑ์', match: /ห้องพยาบาล|คลินิก|โรงพยาบาล|medbay|clinic|infirmary/i, goods: [
    ['wash', 'น้ำเกลือล้างแผล', 40, med, 'สำหรับทำความสะอาดแผล'],
    ['gauze', 'ผ้าก๊อซปลอดเชื้อ', 50, med, 'ผ้าปิดแผลแยกซอง'],
    ['cool-pack', 'แผ่นประคบเย็น', 75, med, 'อุปกรณ์ปฐมพยาบาลพกพา'],
    ['splint', 'เฝือกดามแบบพับได้', 150, med, 'อุปกรณ์ช่วยพยุงชั่วคราว'],
  ] },
  { id: 'market', name: 'ร้านค้าในย่านการค้า', match: /ตลาด|ย่านการค้า|ตลาดนัด|ร้านค้า|market|bazaar|shopping district/i, goods: [
    ['bun', 'ซาลาเปาร้อน', 45, food, 'อาหารว่างจากแผงริมทาง'],
    ['fruit', 'ผลไม้ตามฤดูกาล', 50, food, 'ผลไม้สำหรับรับประทานระหว่างทาง'],
    ['basket', 'ชุดของฝากจากตลาด', 180, gift, 'รวมของฝากชิ้นเล็กจากแผงท้องถิ่น'],
    ['pouch', 'ถุงผ้าสำหรับเก็บของจุกจิก', 95, tool, 'พับเก็บได้และพกง่าย'],
  ] },
  { id: 'cafe', name: 'ร้านอาหารในพื้นที่', match: /โรงอาหาร|ร้านอาหาร|ร้านชา|คาเฟ่|canteen|caf[eé]|restaurant/i, goods: [
    ['soup', 'ซุปประจำร้าน', 75, food, 'อาหารปรุงร้อน'],
    ['set', 'ชุดอาหารประจำวัน', 135, food, 'อาหารจานหลักพร้อมเครื่องเคียง'],
    ['juice', 'น้ำผลไม้เย็น', 55, food, 'เครื่องดื่มจากผลไม้ตามฤดู'],
    ['cookie', 'คุกกี้กล่องเล็ก', 85, gift, 'ขนมอบสำหรับฝากเพื่อนร่วมทาง'],
  ] },
  { id: 'dock', name: 'จุดเสบียงท่าเทียบ', match: /ท่าเรือ|ท่าเทียบ|ชานชาลา|คลังเสบียง|docks?|platform|supply depot/i, goods: [
    ['strap', 'สายรัดสัมภาระ', 80, tool, 'ช่วยยึดของระหว่างขนย้าย'],
    ['case', 'กล่องใส่อุปกรณ์กันกระแทก', 160, tool, 'เก็บของเปราะบางระหว่างเดินทาง'],
    ['kit', 'ชุดซ่อมอุปกรณ์เดินทาง', 220, tool, 'รวมอะไหล่ขนาดเล็กและเครื่องมือ'],
    ['snack', 'ชุดของว่างสำหรับเดินทาง', 75, food, 'พกขึ้นขบวนหรือเรือได้ง่าย'],
  ] },
];

export const hsrShopKey = value => String(value ?? '').normalize('NFKC').trim().replace(/\s+/g, ' ').toLowerCase();

export const HSR_SHOP = {
  currency: { name: 'Credits', icon: 'fa-coins' },
  start: 0,
  items: [...markets, ...locationTypes].flatMap(({ id: area, goods }) =>
    goods.map(([id, name, price, cat, desc]) => ({ id: `hsr:${area}:${id}`, area, name, price, cat, desc }))),
};

export function hsrLocalShop(items, location) {
  const place = hsrShopKey(location);
  const market = markets.find(({ match }) => match?.test(place));
  const local = locationTypes.find(({ match }) => match.test(place));
  const areas = ['supply', market?.id, local?.id].filter(Boolean);
  const shelf = items.flatMap(item => {
    if (item.locations) {
      const offer = item.locations.get(place);
      return offer ? [{ ...item, ...offer }] : [];
    }
    return item.own || areas.includes(item.area) ? [item] : [];
  });
  return { name: local?.name || market?.name || markets[0].name, items: shelf };
}

export function hsrStoryStock(listings, baseline = []) {
  const shelves = new Map();
  for (const item of baseline) for (const [location, offer] of item.locations) {
    if (!shelves.has(location)) shelves.set(location, []);
    shelves.get(location).push(offer);
  }
  for (const [location, offers] of listings) {
    if (location) shelves.set(hsrShopKey(location), offers);
  }
  const items = new Map();
  for (const [location, offers] of shelves) {
    for (const offer of offers) {
      if (!items.has(offer.id)) items.set(offer.id, { ...offer, locations: new Map() });
      items.get(offer.id).locations.set(location, offer);
    }
  }
  return [...items.values()];
}

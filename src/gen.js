// 以 seed 生成一整晚：房間、當晚規則、房客、訂房表、歷史名冊。
import { mulberry32 } from './util.js';
import { SURNAMES, GIVEN, LINES } from './data.js';

export const ROOM_IDS = ['101', '102', '103', '104', '201', '202', '203', '204', '301', '302', '303', '304'];

const pad = (n) => String(n).padStart(2, '0');
export const fmtDate = (d) => `${d.getFullYear()}/${pad(d.getMonth() + 1)}/${pad(d.getDate())}`;
const addDays = (d, n) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
const addYears = (d, n) => new Date(d.getFullYear() + n, d.getMonth(), d.getDate());

export function generateNight(seed, player, today) {
  const r = mulberry32(seed);
  const pick = (a) => a[Math.floor(r() * a.length)];
  const between = (a, b) => a + Math.floor(r() * (b - a + 1));
  const shuffle = (a) => {
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(r() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  };
  const used = new Set([player]);
  const newName = () => {
    let n;
    do n = pick(SURNAMES) + pick(GIVEN);
    while (used.has(n));
    used.add(n);
    return n;
  };

  const tonight = fmtDate(today);
  const tomorrow = fmtDate(addDays(today, 1));
  const old = addYears(today, -30);
  const oldDate = fmtDate(old);
  const oldNext = fmtDate(addDays(old, 1));

  // ---- 房間 ----
  const rooms = ROOM_IDS.map((id) => ({
    id, floor: +id[0], idx: +id[2],
    status: id === '204' ? 'none' : 'empty',
    guest: null, gid: null, note: '', mirror: false, ghostKey: false,
  }));
  const room = (id) => rooms.find((x) => x.id === id);
  const free = (ex = []) => rooms.filter((x) => x.status === 'empty' && !ex.includes(x.id));

  const ghostRoom = pick(['101', '104', '301', '304']);
  const reserved = [ghostRoom];
  const forbidden = pick(free(reserved)).id;
  reserved.push(forbidden);
  const maint = pick(free(reserved));
  maint.status = 'maint';
  maint.note = '水管維修中';
  shuffle(free(reserved)).slice(0, 2).forEach((x) => { x.mirror = true; });
  const rules = { ghostRoom, forbidden, mimicRule: r() < 0.5 ? 'floor' : 'adjacent' };

  // ---- 房客 ----
  let gid = 0;
  function makeLook(type) {
    const female = type === 'parasite' || type === 'timelost' ? true : r() < 0.5;
    const look = {
      female,
      age: type === 'timelost' ? 2 : Math.floor(r() * 3),
      skin: Math.floor(r() * 4),
      hair: Math.floor(r() * 4),
      style: female ? pick([0, 1, 2, 2, 3]) : pick([0, 0, 1, 4]),
      outfit: Math.floor(r() * 4),
      color: Math.floor(r() * 6),
      glasses: r() < 0.3,
      hat: !female && r() < 0.2,
    };
    if (type === 'timelost') Object.assign(look, { style: 3, outfit: 2, glasses: true });
    if (type === 'parasite') look.style = pick([2, 3]);
    return look;
  }
  function makeGuest(type, arrive) {
    const look = makeLook(type);
    const name = newName();
    const birth = type === 'timelost' ? 1931 : look.age === 0 ? between(1996, 2004) : look.age === 1 ? between(1970, 1988) : between(1948, 1962);
    let herring = null;
    if (type === 'normal') herring = r() < 0.45 ? pick(['expired', 'date']) : null;
    const expYear = herring === 'expired' ? between(2021, today.getFullYear() - 1) : type === 'timelost' ? 1998 : between(today.getFullYear() + 1, today.getFullYear() + 9);
    const g = {
      id: gid++, type, origType: type, name, look, arrive,
      persons: type === 'parasite' ? 2 : 1,
      herring,
      idCard: {
        name,
        sex: look.female ? '女' : '男',
        birth: `${birth}/${pad(between(1, 12))}/${pad(between(1, 28))}`,
        no: `${String.fromCharCode(65 + between(0, 25))}${look.female ? 2 : 1}${String(between(0, 99999999)).padStart(8, '0')}`,
        expiry: `${expYear}/${pad(between(1, 12))}/${pad(between(1, 28))}`,
      },
      slip: type === 'timelost' ? { no: `No.${between(10000, 99999)}`, date: oldDate, persons: 1 } : null,
      shadow: !(type === 'ghost' || type === 'ghost2'),
      childShadow: type === 'parasite',
    };
    const set = LINES[type === 'ghost2' ? 'ghost' : type] || LINES.normal;
    g.lines = set.map((l) => l.replace('{s}', name[0]));
    if (herring === 'expired') g.lines.push(LINES.herring_expired);
    if (herring === 'date') g.lines.push(LINES.herring_date);
    return g;
  }

  // 開班前已入住的房客
  const pre = makeGuest('pre', -1);
  const preRoom = pick(free(reserved).filter((x) => !x.mirror));
  preRoom.status = 'occupied';
  preRoom.guest = pre.name;
  preRoom.gid = pre.id;
  preRoom.note = '21:40 入住，預計明早退房';

  // 今晚抵達的 9 位房客
  const times = [6, 34, 64, 96, 128, 160, 200, 236, 272].map((t) => t + between(0, 9));
  const slots = new Array(9).fill(null);
  slots[0] = 'normal';
  slots[1] = 'normal';
  slots[pick([2, 3, 4, 5])] = 'ghost';
  slots[pick([6, 7, 8])] = 'ghost2';
  const rest = shuffle(['normal', 'normal', 'mimic', 'parasite', 'timelost']);
  for (let i = 2; i < 9; i++) if (!slots[i]) slots[i] = rest.pop();
  const guests = slots.map((type, i) => makeGuest(type, times[i]));
  // 第一位一定帶個煙霧彈，讓玩家學會「可疑 ≠ 危險」
  if (!guests[0].herring) {
    guests[0].herring = 'expired';
    guests[0].idCard.expiry = `${today.getFullYear() - 2}/03/31`;
    guests[0].lines.push(LINES.herring_expired);
  }

  // ---- 今晚訂房表 ----
  const bookings = [];
  bookings.push({ name: pre.name, persons: 1, date: tonight, status: '已入住 21:40' });
  for (const g of guests) {
    if (g.type === 'mimic' || g.type === 'timelost') continue;
    bookings.push({ name: g.name, persons: g.persons, date: g.herring === 'date' ? tomorrow : tonight, status: '' });
  }
  for (let i = 0; i < 2; i++) bookings.push({ name: newName(), persons: between(1, 2), date: tonight, status: '' });
  shuffle(bookings);

  // ---- 三十年前的名冊 ----
  const history = [];
  for (let i = 0; i < 6; i++) {
    history.push({ name: newName(), room: pick(ROOM_IDS.filter((x) => x !== '204')), in: oldDate, out: oldNext });
  }
  const timelost = guests.find((g) => g.type === 'timelost');
  history.push({ key: 'timelost', name: timelost.name, room: '', in: oldDate, out: '', hidden: true });
  history.push({ key: 'towel', name: newName(), room: '', in: oldDate, out: oldNext, hidden: true });
  shuffle(history);
  history.push({ key: 'player', name: player, room: '204', in: oldDate, out: '' });

  return { rooms, rules, guests, pre, bookings, history, dates: { tonight, tomorrow, oldDate, oldNext } };
}

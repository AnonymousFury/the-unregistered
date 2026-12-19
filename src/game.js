// 遊戲規則：狀態、處置判定、條件觸發的後果與事件。
import { mulberry32 } from './util.js';
import { generateNight } from './gen.js';

export const END_MIN = 420; // 23:00 → 06:00
export const TWO_AM = 180;
export const SEC_PER_MIN_BUSY = 1.5; // 有客人或電話時
export const SEC_PER_MIN_IDLE = 0.6; // 沒事時時間走快一點

export const EVENTS = [
  { id: 'breakfast', at: 85 },
  { id: 'elevator', at: 168 },
  { id: 'key204', at: 184 },
  { id: 'missingKey', at: 240 },
  { id: 'towel', at: 260 },
  { id: 'roomQ', at: 312 },
  { id: 'receptionist', at: 390 },
  { id: 'manager', at: 405 },
];

export function createGame(seed, player, today = new Date()) {
  const night = generateNight(seed, player, today);
  return {
    seed, player, ...night,
    rand: mulberry32(seed ^ 0x9e3779b9),
    phase: 'title', // title | playing | ending
    minute: 0,
    view: 0,
    queue: [],
    current: null,
    leaving: null,
    nextGuest: 0,
    gap: 0,
    events: EVENTS.map((e) => ({ ...e, done: false })),
    pending: [],
    phone: null,
    danger: 0,
    refusedNormal: 0,
    missedCalls: 0,
    used204: false,
    key204: false,
    cleared: false,
    elevator: { floor: '1', strange: 0 },
    cctvViews: 0,
    creepStart: 60,
    log: [],
    fx: { guest: 0, vanish: 0, glitch: 0.03, phoneShake: 0 },
  };
}

export const roomOf = (s, id) => s.rooms.find((r) => r.id === id);
export const clockText = (m) => {
  const total = (23 * 60 + Math.floor(m)) % 1440;
  return `${String(Math.floor(total / 60)).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`;
};

export function hasKey(s, room) {
  if (room.id === '204') return s.key204 && room.status === 'empty';
  return (room.status === 'empty' || room.status === 'maint') && !room.ghostKey;
}

/** Rooms the system will let you pick. Traps (forbidden, missing key, 204) are intentionally selectable. */
export const selectable = (room) => room.status === 'empty';

function areAdjacent(a, b) {
  return a.floor === b.floor && Math.abs(a.idx - b.idx) === 1;
}

/** 不是陷阱、也不是保留給亡靈的空房。 */
function cleanRooms(s) {
  return s.rooms.filter((r) => r.status === 'empty' && r.id !== '204' && r.id !== s.rules.forbidden && r.id !== s.rules.ghostRoom && !r.ghostKey);
}

function mimicFits(s, room, orig) {
  if (room.mirror) return false;
  return s.rules.mimicRule === 'floor' ? room.floor !== orig.floor : !areAdjacent(room, orig) && room.id !== orig.id;
}

/**
 * 房客走到櫃檯時決定它「這一刻」的真實類型。
 * 回傳 false 表示這位客人今晚不會出現（沒有任何正解可安排時，寧可不出題）。
 */
export function arrive(s, g) {
  g.arrivedAt = s.minute;
  if (g.type === 'ghost' && s.minute >= TWO_AM) g.type = 'ghost2';
  if (g.type === 'mimic') {
    const clean = cleanRooms(s);
    // 只模仿「還找得到合規房間」的住客，確保這題有解
    const targets = s.rooms.filter((r) => (r.status === 'occupied' || r.status === 'special') && r.gid !== null && clean.some((c) => mimicFits(s, c, r)));
    const target = targets[Math.floor(s.rand() * targets.length)];
    const src = target && [s.pre, ...s.guests].find((x) => x.id === target.gid);
    if (!src || src.type === 'receptionist') return false;
    g.copyRoom = target.id;
    g.copyOf = src.id;
    g.name = src.name;
    g.look = src.look;
    g.idCard = { ...src.idCard };
    g.lines = g.lines.map((l) => l.replace(/姓./, `姓${src.name[0]}`));
  }
  if (g.type === 'timelost') {
    const cand = cleanRooms(s);
    if (!cand.length) return false;
    g.ledgerRoom = cand[Math.floor(s.rand() * cand.length)].id;
    const h = s.history.find((x) => x.key === 'timelost');
    h.room = g.ledgerRoom;
    h.hidden = false;
  }
  s.current = g;
  s.fx.guest = 0;
  return true;
}

export function judge(s, g, decision, roomId) {
  const room = roomId ? roomOf(s, roomId) : null;
  const r = s.rules;
  let ok = false;
  let danger = false;
  let victim = null;
  let trap = null;
  if (room) {
    if (room.id === '204') trap = '204';
    else if (room.id === r.forbidden) trap = 'forbidden';
    else if (room.ghostKey) trap = 'ghostKey';
  }
  switch (g.type) {
    case 'normal':
      ok = decision === 'admit' && room && room.id !== r.ghostRoom;
      if (decision === 'reject') s.refusedNormal++;
      break;
    case 'ghost':
      ok = decision === 'special' && room?.id === r.ghostRoom;
      break;
    case 'ghost2':
      ok = decision === 'reject';
      danger = !ok;
      break;
    case 'mimic': {
      if (decision === 'reject') break;
      const orig = roomOf(s, g.copyRoom);
      const fits = mimicFits(s, room, orig);
      ok = decision === 'special' && fits;
      danger = !fits;
      if (danger) victim = orig;
      break;
    }
    case 'parasite':
      ok = decision === 'reject';
      danger = !ok;
      break;
    case 'timelost':
      ok = decision === 'special' && room?.id === g.ledgerRoom;
      break;
    default:
      break;
  }
  if (trap) {
    ok = false;
    if (trap === '204') s.used204 = true;
    else { danger = true; victim = room; }
  }
  return { ok, danger, victim, trap };
}

/** 套用處置結果：更新房間、記錄、排程後果。 */
export function finalize(s, decision, roomId) {
  const g = s.current;
  if (!g) return null;
  const res = judge(s, g, decision, roomId);
  if (roomId) {
    const room = roomOf(s, roomId);
    room.status = decision === 'special' ? 'special' : 'occupied';
    room.guest = g.name;
    room.gid = g.id;
    room.note = decision === 'special' ? '特殊安置' : '預計明早退房';
    room.ghostKey = false;
  }
  s.log.push({ g, decision, roomId, ok: res.ok, at: s.minute });

  if (res.danger) {
    s.danger++;
    s.pending.push({ at: s.minute + 25 + s.rand() * 25, kind: 'vanish', roomId, victimId: res.victim?.id || null });
  }
  if (g.type === 'ghost' && decision === 'reject') {
    s.pending.push({ at: s.minute + 20, kind: 'silentCall' });
    s.pending.push({ at: s.minute + 55, kind: 'silentCall' });
  }
  if (g.type === 'ghost' && decision !== 'reject' && roomId !== s.rules.ghostRoom) {
    s.pending.push({ at: s.minute + 30, kind: 'shower' });
  }
  if (g.type === 'parasite' && decision !== 'reject') g.childRoom = roomId;

  s.leaving = { g, t: 1 };
  s.current = null;
  s.gap = 4;
  return res;
}

/** 選出後果的受害房間：優先同樓層的一般住客。 */
export function pickVictim(s, roomId, victimId) {
  if (victimId) return roomOf(s, victimId);
  const src = roomId ? roomOf(s, roomId) : null;
  const normals = s.rooms.filter((r) => r.status === 'occupied' && r.id !== roomId);
  const same = src ? normals.filter((r) => r.floor === src.floor) : [];
  const list = same.length ? same : normals;
  return list.length ? list[Math.floor(s.rand() * list.length)] : src;
}

export function endingAtDawn(s) {
  if (s.used204) return 'room204';
  if (s.danger >= 2) return 'full';
  return 'handover';
}

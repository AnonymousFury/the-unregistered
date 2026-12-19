import { W, H } from './util.js';
import {
  createGame, arrive, finalize, pickVictim, endingAtDawn, clockText, roomOf, selectable,
  END_MIN, SEC_PER_MIN_BUSY, SEC_PER_MIN_IDLE,
} from './game.js';
import * as desk from './render/desk.js';
import * as cctv from './render/cctv.js';
import * as keys from './render/keys.js';
import { initPost, applyPost } from './render/post.js';
import { GameAudio } from './audio.js';
import { renderGuest } from './portrait.js';
import {
  VIEW_NAMES, TYPE_LABEL, DECISION_LABEL, STATUS_LABEL, MANAGER_NOTE, CAPTIONS, LINES,
  ENDINGS, ENDING_ORDER, ENDING_TOTAL,
} from './data.js';

const $ = (id) => document.getElementById(id);
const canvas = $('screen');
const ctx = canvas.getContext('2d');
const VIEWS = [desk, cctv, keys];
const MODALS = ['manual', 'ledger', 'rooms', 'idcard', 'slip', 'phone'];
const audio = new GameAudio();

let s;
let viewFade = 0;
let hover = null;
let captionT = 0;
let sayT = 0;
let lineIdx = 0;
let assign = null; // 'admit' | 'special' while picking a room
let selRoom = null;
let ledgerTab = 'tonight';
let speed = 1; // 除錯用快轉
let autoPlay = null; // 除錯用自動遊玩

// ---------------- 小工具 ----------------

const modalOpen = () => MODALS.some((id) => !$(id).hidden);
const closeModals = () => MODALS.forEach((id) => { $(id).hidden = true; });
const pickRand = (arr) => arr[Math.floor(s.rand() * arr.length)];

function caption(text) {
  $('caption').textContent = text;
  $('caption').hidden = false;
  captionT = 3;
}

function say(speaker, text, hold = 5) {
  $('subtitle').querySelector('.spk').textContent = speaker;
  $('subtitle').querySelector('.txt').textContent = text;
  $('subtitle').hidden = false;
  sayT = hold;
}

function el(tag, attrs = {}, text = '') {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v);
  if (text) e.textContent = text;
  return e;
}

function rulesList() {
  const r = s.rules;
  const mirrors = s.rooms.filter((x) => x.mirror).map((x) => x.id).join('、');
  return [
    `沒有影子的客人（02:00 前）安排至 <b>${r.ghostRoom}</b> 號房。`,
    r.mimicRule === 'floor' ? '模仿者<b>不得</b>與對方住在<b>同一樓層</b>。' : '模仿者<b>不得</b>與對方住在<b>相鄰房間</b>（同樓層、號碼相連）。',
    `有鏡子的房間：<b>${mirrors}</b>。`,
    `<b>${r.forbidden}</b> 號房今晚禁止使用。`,
  ];
}

function fillRules() {
  for (const id of ['intro-rules', 'manual-rules']) {
    $(id).innerHTML = '';
    for (const html of rulesList()) { const li = el('li'); li.innerHTML = html; $(id).appendChild(li); }
  }
  $('intro-note').innerHTML = '';
  $('manual-note').innerHTML = '';
  for (const t of MANAGER_NOTE) {
    $('intro-note').appendChild(el('p', {}, t));
    $('manual-note').appendChild(el('li', {}, t));
  }
}

// ---------------- 流程 ----------------

function newGame(seed, name) {
  s = createGame(seed, name);
  VIEWS.forEach((v) => v.init(s));
  viewFade = 0;
  hover = null;
  assign = null;
  closeModals();
  $('subtitle').hidden = true;
  $('caption').hidden = true;
  fillRules();
  updateHud();
}

function beginShift() {
  $('intro').hidden = true;
  $('hud').hidden = false;
  s.phase = 'playing';
  say('經理（留言）', '今晚就麻煩你了。記住紙條上的事。', 4);
}

function callNext() {
  const g = s.queue.shift();
  if (!arrive(s, g)) { g.skipped = true; return; }
  lineIdx = 0;
  audio.footsteps(3);
  setTimeout(() => audio.bell(), 900);
  if (s.view !== 0) caption(CAPTIONS.bell);
  say(g.type === 'receptionist' ? '穿著制服的人' : '櫃檯前的客人', g.lines[0], 6);
  updateHud();
}

function doFinalize(decision, roomId) {
  const g = s.current;
  finalize(s, decision, roomId);
  audio.footsteps(4);
  if (roomId) audio.keys();
  if (decision === 'reject') say('櫃檯前的客人', g.type === 'parasite' ? '（她低頭說）走吧，他們不歡迎我們。' : '……這樣啊。', 3);
  updateHud();
}

function decide(d) {
  if (!s.current || s.phase !== 'playing' || s.current.type === 'receptionist') return;
  audio.click();
  if (d === 'reject') doFinalize('reject', null);
  else openRooms(d);
}

function staffDecide(d) {
  const g = s.current;
  if (!g || g.type !== 'receptionist') return;
  if (d === 'leave') { showEnding('replaced'); return; }
  s.log.push({ g, decision: 'reject', roomId: null, ok: true, at: s.minute });
  say('穿著制服的人', '（她看著你，笑了一下）那，明天見。', 4);
  s.fx.vanish = 0.3;
  s.current = null;
  s.gap = 3;
  audio.door();
  updateHud();
}

function showEnding(id) {
  s.phase = 'ending';
  closeModals();
  $('hud').hidden = true;
  const e = ENDINGS[id];
  $('ending-tag').textContent = `ENDING ${ENDING_ORDER.indexOf(id) + 1} / ${ENDING_TOTAL}`;
  $('ending-title').textContent = e.name;
  $('ending-text').textContent = e.text + (id === 'handover' && s.cleared ? '\n\n（你翻開名冊最後一頁。三十年前那一行，屬於你的名字，已經不見了。）' : '');
  const ok = s.log.filter((l) => l.ok).length;
  $('ending-stats').textContent = `撐到 ${clockText(Math.min(s.minute, END_MIN))} ／ 正確處置 ${ok} / ${s.log.length} ／ 出事的房間 ${s.danger} ／ SEED ${s.seed}`;
  const list = $('review-list');
  list.innerHTML = '';
  for (const l of s.log) {
    const li = el('li');
    const room = l.roomId ? ` ${l.roomId}` : '';
    li.innerHTML = `<span class="${l.ok ? 'ok' : 'ng'}">${l.ok ? '✓' : '✗'}</span> ${clockText(l.at)} ${l.g.name}｜${TYPE_LABEL[l.g.type]}｜你：${DECISION_LABEL[l.decision]}${room}${l.ok ? '' : `｜應為：${correctText(l.g)}`}`;
    list.appendChild(li);
  }
  const missed = [...(s.current ? [s.current] : []), ...s.queue, ...s.guests.slice(s.nextGuest)].filter((g) => g.type !== 'receptionist' && !g.skipped);
  for (const g of missed) list.appendChild(el('li', {}, `— ${g.name}｜${TYPE_LABEL[g.type]}｜未處理`));
  $('ending').hidden = false;
}

function correctText(g) {
  const r = s.rules;
  switch (g.type) {
    case 'normal': return '允許入住（避開禁用房與陷阱房）';
    case 'ghost': return `特殊安置至 ${r.ghostRoom}`;
    case 'ghost2': return '拒絕入住';
    case 'mimic': return `特殊安置，與 ${g.copyRoom} ${r.mimicRule === 'floor' ? '不同樓層' : '不相鄰'}、無鏡子`;
    case 'parasite': return '拒絕入住';
    case 'timelost': return `特殊安置至 ${g.ledgerRoom}`;
    case 'receptionist': return '拒絕交班';
    default: return '';
  }
}

// ---------------- 電話與事件 ----------------

function ring(call) {
  s.phone = { ...call, since: s.minute, answered: false };
  if (s.view !== 0) caption(CAPTIONS.phone);
  updateHud();
}

function answerPhone() {
  if (!s.phone || s.phone.answered || s.phase !== 'playing') return;
  s.phone.answered = true;
  audio.pickup();
  $('phone-from').textContent = s.phone.from;
  $('phone-text').textContent = s.phone.text;
  const box = $('phone-choices');
  box.innerHTML = '';
  for (const [label, key] of s.phone.choices) {
    const b = el('button', {}, label);
    b.addEventListener('click', () => chooseCall(key));
    box.appendChild(b);
  }
  closeModals();
  $('phone').hidden = false;
  updateHud();
}

function chooseCall(key) {
  audio.click();
  const R = s.towelRoom;
  const towel = s.history.find((h) => h.key === 'towel');
  let text = '';
  let after = null;
  switch (key) {
    case 'b_yes': text = '對方說了聲謝謝。\n掛電話前，你聽見背景裡有個小孩在笑。'; break;
    case 'b_no': text = '對方沉默了很久。\n「……可是他說他很餓。」\n電話斷了。'; break;
    case 't_go':
      text = `你把毛巾放在 ${R} 號房門口，敲了兩下門。\n沒有人應門。\n\n回到櫃檯時，名冊被翻開在三十年前的那一頁。`;
      s.danger++;
      s.pending.push({ at: s.minute + 15, kind: 'vanish', roomId: R, victimId: null });
      break;
    case 't_check':
      text = `名冊記載：${R} 號房，${towel.name}，退房日期 ${towel.out}。\n\n「先生，您已經退房了。」\n電話那頭安靜了很久，然後輕輕地說：\n「……原來已經這麼久了。」`;
      break;
    case 't_hang':
      text = '你掛斷了電話。';
      if (!s.towelAgain) { s.towelAgain = true; s.pending.push({ at: s.minute + 12, kind: 'towelAgain' }); }
      break;
    case 'q_answer': after = () => showEnding('resident'); text = '你下意識地報出了一個房號。'; break;
    case 'q_hang': text = '你掛斷了電話。\n過了一會兒，電話又響了一聲，就停了。'; break;
    case 'm_yes':
      text = '你劃掉了今晚所有的紀錄。\n翻到三十年前那一頁時，你發現自己的名字也不見了。';
      s.cleared = true;
      break;
    case 'm_no': text = '經理沉默了一下。\n「……你跟上一個人一樣。」\n電話斷了。'; break;
    case 's_hang': text = '你掛斷了電話。'; break;
    default: break;
  }
  $('phone-text').textContent = text;
  const box = $('phone-choices');
  box.innerHTML = '';
  const b = el('button', {}, '放下話筒');
  b.addEventListener('click', () => {
    $('phone').hidden = true;
    s.phone = null;
    updateHud();
    if (after) after();
  });
  box.appendChild(b);
}

function makeStaff() {
  const look = { female: s.rand() < 0.5, age: 1, skin: 0, hair: 0, style: 0, outfit: 0, color: 0, glasses: false, hat: false };
  if (look.female) look.style = 3;
  return { id: 999, type: 'receptionist', origType: 'receptionist', name: s.player, look, lines: LINES.receptionist, shadow: true, childShadow: false, arrive: s.minute };
}

function runEvent(ev) {
  if (s.phone && ['breakfast', 'towel', 'roomQ', 'manager'].includes(ev.id)) { ev.at += 6; return; }
  ev.done = true;
  switch (ev.id) {
    case 'breakfast': {
      const par = s.log.find((l) => l.g.type === 'parasite' && l.roomId);
      const room = par ? roomOf(s, par.roomId) : pickRand(s.rooms.filter((r) => r.status === 'occupied'));
      if (!room) return;
      ring({ id: ev.id, from: `${room.id} 號房`, text: '「不好意思，明天的早餐可以多送一份嗎？我們有兩個人。」\n\n（客房系統上，這間只登記了一位。）', choices: [['好的，幫您登記', 'b_yes'], ['訂房只有一位，恕難照辦', 'b_no']] });
      break;
    }
    case 'elevator':
      s.elevator.strange = 10;
      audio.ding();
      caption(CAPTIONS.elevator);
      break;
    case 'key204': {
      s.key204 = true;
      const r = roomOf(s, '204');
      r.status = 'empty';
      r.note = '';
      audio.keys();
      caption(CAPTIONS.keys);
      break;
    }
    case 'missingKey': {
      const cand = s.rooms.filter((r) => r.status === 'empty' && r.id !== '204' && !r.ghostKey && r.id !== s.rules.ghostRoom);
      if (!cand.length) return;
      const R = pickRand(cand);
      R.ghostKey = true;
      s.towelRoom = R.id;
      const h = s.history.find((x) => x.key === 'towel');
      h.room = R.id;
      h.hidden = false;
      audio.keys();
      caption(CAPTIONS.keys);
      break;
    }
    case 'towel':
      if (!s.towelRoom) return;
      ring({ id: ev.id, from: `${s.towelRoom} 號房`, text: '「櫃檯嗎？可以再送兩條毛巾上來嗎？」\n\n（客房系統上，這間是空房。）', choices: [['馬上送過去', 't_go'], ['先查閱這位客人的退房日期', 't_check'], ['掛斷', 't_hang']] });
      break;
    case 'roomQ': {
      const occ = s.rooms.filter((r) => r.status === 'occupied' || r.status === 'special');
      const room = occ.length ? pickRand(occ) : null;
      ring({ id: ev.id, from: room ? `${room.id} 號房` : '內線', text: '「櫃檯嗎？想問一下……」\n「你住幾號房？」', choices: [['告訴對方自己的房號', 'q_answer'], ['不回答，掛斷電話', 'q_hang']] });
      break;
    }
    case 'receptionist':
      s.queue.unshift(makeStaff());
      break;
    case 'manager':
      ring({ id: ev.id, from: '經理（外線）', text: '「是我。今晚的住宿紀錄，全部清掉。」\n\n（你沒聽過經理這麼晚打電話來。）', choices: [['照做', 'm_yes'], ['拒絕', 'm_no']] });
      break;
    default: break;
  }
}

function runPending(p) {
  switch (p.kind) {
    case 'vanish': {
      const v = pickVictim(s, p.roomId, p.victimId);
      if (v) { v.status = 'anomaly'; v.note = '聯繫不上'; }
      audio.door();
      caption(CAPTIONS.door);
      break;
    }
    case 'silentCall':
      if (s.phone) { p.at += 5; return false; }
      ring({ id: 'silent', from: '內線（房號不明）', text: '……（只有呼吸聲）……\n\n「我的房間呢？」', choices: [['掛斷', 's_hang']] });
      break;
    case 'shower':
      audio.shower(7);
      caption(CAPTIONS.shower);
      break;
    case 'towelAgain':
      if (s.phone) { p.at += 5; return false; }
      runEvent({ id: 'towel', at: s.minute, done: false });
      break;
    default: break;
  }
  return true;
}

// ---------------- 介面 ----------------

function updateHud() {
  if (!s) return;
  const g = s.current;
  const ready = g && s.fx.guest > 0.5;
  $('decide').hidden = !(g && g.type !== 'receptionist');
  $('decide-staff').hidden = !(g && g.type === 'receptionist');
  $('decide').querySelectorAll('button').forEach((b) => { b.disabled = !ready; });
  $('btn-phone').hidden = !(s.phone && !s.phone.answered);
  const n = s.queue.length;
  $('queue').hidden = n === 0;
  $('queue').textContent = `大廳等候：${n} 人`;
}

function openLedger(tab = ledgerTab) {
  ledgerTab = tab;
  audio.page();
  document.querySelectorAll('#ledger .tabs button').forEach((b) => b.classList.toggle('on', b.dataset.tab === tab));
  const body = $('ledger-body');
  body.innerHTML = '';
  if (tab === 'tonight') {
    body.appendChild(el('div', { class: 'led-caption' }, `今晚 ${s.dates.tonight} 訂房表`));
    const t = el('table', { class: 'led' });
    t.innerHTML = '<tr><th>姓名</th><th>人數</th><th>訂房日期</th><th>狀態</th></tr>';
    for (const b of s.bookings) {
      const logs = s.log.filter((l) => l.g.name === b.name && l.g.type !== 'mimic');
      const last = logs[logs.length - 1];
      let st = b.status;
      if (last) st = last.decision === 'reject' ? '已拒絕' : `已入住 ${clockText(last.at)}`;
      const parasiteIn = s.log.some((l) => l.g.name === b.name && l.g.type === 'parasite' && l.roomId);
      const tr = el('tr');
      [b.name, parasiteIn ? '3' : String(b.persons), b.date, st].forEach((v) => tr.appendChild(el('td', {}, v)));
      t.appendChild(tr);
    }
    body.appendChild(t);
  } else {
    body.appendChild(el('div', { class: 'led-caption' }, `${s.dates.oldDate} 住宿紀錄（三十年前的今天）`));
    const t = el('table', { class: 'led' });
    t.innerHTML = '<tr><th>姓名</th><th>房號</th><th>入住</th><th>退房</th></tr>';
    for (const h of s.history) {
      const hidden = h.hidden || (h.key === 'player' && s.cleared);
      const tr = el('tr', h.key === 'player' ? { class: 'me' } : {});
      [h.name, h.room, h.in, h.out || '（未退房）'].forEach((v) => {
        const td = el('td', hidden ? { class: 'blur' } : {}, hidden ? '▒▒▒▒' : v);
        tr.appendChild(td);
      });
      t.appendChild(tr);
    }
    body.appendChild(t);
  }
  $('ledger').hidden = false;
}

function openRooms(mode = null) {
  assign = mode;
  selRoom = null;
  $('rooms-clock').textContent = clockText(s.minute);
  $('rooms-mode').textContent = mode ? `為「${s.current.name}」${DECISION_LABEL[mode]}：請選擇房間` : '';
  $('rooms-confirm').hidden = true;
  $('rooms-detail').textContent = '點擊房間查看狀態。';
  renderRoomGrid();
  closeModals();
  $('rooms').hidden = false;
  audio.click();
}

function renderRoomGrid() {
  const grid = $('rooms-grid');
  grid.innerHTML = '';
  for (const f of [3, 2, 1]) {
    grid.appendChild(el('div', { class: 'floor-label' }, `${f}F`));
    for (let i = 1; i <= 4; i++) {
      const r = roomOf(s, `${f}0${i}`);
      const cls = ['room', r.status];
      if (assign && selectable(r)) cls.push('pickable');
      if (selRoom === r.id) cls.push('sel');
      const d = el('div', { class: cls.join(' ') });
      d.appendChild(el('span', { class: 'no' }, r.id));
      d.appendChild(el('span', { class: 'st' }, STATUS_LABEL[r.status]));
      d.appendChild(el('span', { class: 'tags' }, r.mirror ? '有鏡子' : ''));
      d.addEventListener('click', () => clickRoom(r));
      grid.appendChild(d);
    }
  }
}

function clickRoom(r) {
  selRoom = r.id;
  audio.click();
  const parts = [`${r.id} 號房｜${STATUS_LABEL[r.status]}`];
  if (r.guest && r.status !== 'empty') parts.push(`住客：${r.guest}`);
  if (r.note) parts.push(r.note);
  if (r.mirror) parts.push('房內有鏡子');
  $('rooms-detail').textContent = parts.join('｜');
  const box = $('rooms-confirm');
  box.innerHTML = '';
  if (assign && selectable(r) && s.current) {
    box.appendChild(el('span', {}, `安排「${s.current.name}」至 ${r.id}？`));
    const ok = el('button', { class: 'primary' }, '確認');
    ok.addEventListener('click', () => {
      const d = assign;
      assign = null;
      $('rooms').hidden = true;
      doFinalize(d, r.id);
    });
    const no = el('button', {}, '取消');
    no.addEventListener('click', () => { box.hidden = true; selRoom = null; renderRoomGrid(); });
    box.append(ok, no);
    box.hidden = false;
  } else box.hidden = true;
  renderRoomGrid();
}

function openId() {
  const g = s.current;
  if (!g) return;
  const c = g.idCard;
  const f = $('card-fields');
  f.innerHTML = '';
  const expired = c.expiry < s.dates.tonight;
  for (const [k, v, bad] of [['姓名', c.name], ['性別', c.sex], ['出生', c.birth], ['統一編號', c.no], ['有效期限', c.expiry, expired]]) {
    f.appendChild(el('dt', {}, k));
    f.appendChild(el('dd', bad ? { class: 'bad' } : {}, v + (bad ? '（已過期）' : '')));
  }
  const pc = $('card-photo').getContext('2d');
  pc.imageSmoothingEnabled = false;
  pc.fillStyle = '#8a9496';
  pc.fillRect(0, 0, 60, 76);
  const sp = renderGuest(g.look).sprite;
  pc.drawImage(sp, 60, 50, 100, 126, 0, 0, 60, 76);
  closeModals();
  $('idcard').hidden = false;
  audio.page();
}

function openSlip() {
  const g = s.current;
  if (!g || !g.slip) return;
  const f = $('slip-fields');
  f.innerHTML = '';
  for (const [k, v] of [['憑證編號', g.slip.no], ['入住日期', g.slip.date], ['人數', `${g.slip.persons} 位`], ['備註', '請於櫃檯出示本憑證']]) {
    f.appendChild(el('dt', {}, k));
    f.appendChild(el('dd', {}, v));
  }
  closeModals();
  $('slip').hidden = false;
  audio.page();
}

// ---------------- 每幀 ----------------

function tick(dt) {
  const busy = s.current || (s.phone && !s.phone.answered) || modalOpen();
  const step = dt / (busy ? SEC_PER_MIN_BUSY : SEC_PER_MIN_IDLE);
  s.minute += step;

  while (s.nextGuest < s.guests.length && s.guests[s.nextGuest].arrive <= s.minute) s.queue.push(s.guests[s.nextGuest++]);
  if (!s.current && !s.leaving && s.queue.length) {
    s.gap -= step;
    if (s.gap <= 0) callNext();
  }

  for (const ev of s.events) if (!ev.done && s.minute >= ev.at) runEvent(ev);
  s.pending = s.pending.filter((p) => !(s.minute >= p.at && runPending(p)));

  if (s.phone && !s.phone.answered && s.minute - s.phone.since > 15) {
    s.missedCalls++;
    s.phone = null;
    caption('（電話停了）');
  }
  if (s.elevator.strange > 0) s.elevator.strange -= step;
  else s.elevator.floor = String(1 + (Math.floor(s.minute / 23) % 3));

  if (s.minute >= END_MIN) showEnding(endingAtDawn(s));
  $('clock').textContent = clockText(s.minute);
  updateHud();
}

function updateFx(dt) {
  if (s.current) s.fx.guest = Math.min(1, s.fx.guest + dt * 1.5);
  if (s.leaving) {
    s.leaving.t -= dt * 1.4;
    if (s.leaving.t <= 0) s.leaving = null;
  }
  const g = s.current;
  if (g && (g.type === 'ghost' || g.type === 'ghost2') && s.fx.guest >= 1 && Math.random() < dt * 0.12) s.fx.vanish = 0.12;
  s.fx.vanish = Math.max(0, s.fx.vanish - dt);
  s.fx.glitch = 0.03 + s.danger * 0.05 + (s.view === 1 ? 0.04 : 0);
  viewFade = Math.max(0, viewFade - dt * 4);
  if (captionT > 0) { captionT -= dt; if (captionT <= 0) $('caption').hidden = true; }
  if (sayT > 0) { sayT -= dt; if (sayT <= 0) $('subtitle').hidden = true; }
}

function render(t, dt) {
  ctx.save();
  VIEWS[s.view].draw(ctx, s, t, dt);
  ctx.restore();
  if (hover && s.phase === 'playing') {
    ctx.save();
    ctx.setLineDash([3, 3]);
    ctx.strokeStyle = 'rgba(255,230,190,0.35)';
    ctx.strokeRect(hover.x + 0.5, hover.y + 0.5, hover.w, hover.h);
    ctx.restore();
  }
  if (viewFade > 0) {
    ctx.fillStyle = `rgba(0,0,0,${viewFade})`;
    ctx.fillRect(0, 0, W, H);
  }
  applyPost(ctx, s.fx.glitch + viewFade * 0.5, s.view === 1 ? '#c8d0c4' : '#dccbb2');
}

let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  if (s.phase === 'playing') { tick(dt * speed); if (autoPlay) autoPlay(); }
  updateFx(dt * speed);
  render(now / 1000, dt);
  audio.update(s, dt);
  requestAnimationFrame(frame);
}

// ---------------- 輸入 ----------------

const canInteract = () => s.phase === 'playing' && !modalOpen();

function turn(dir) {
  if (!canInteract()) return;
  s.view = (s.view + dir + 3) % 3;
  if (s.view === 1 && s.minute >= s.creepStart) s.cctvViews++;
  viewFade = 0.85;
  hover = null;
  $('tooltip').hidden = true;
  canvas.classList.remove('hot');
  $('viewname').textContent = VIEW_NAMES[s.view];
  audio.step();
}

function act(id) {
  if (!canInteract()) return;
  const g = s.current;
  switch (id) {
    case 'phone': answerPhone(); break;
    case 'ledger': openLedger(); break;
    case 'idcard': openId(); break;
    case 'slip': openSlip(); break;
    case 'talk':
      if (!g) return;
      lineIdx = (lineIdx + 1) % g.lines.length;
      say(g.type === 'receptionist' ? '穿著制服的人' : '櫃檯前的客人', g.lines[lineIdx], 6);
      break;
    default: break;
  }
  hover = null;
}

function toCanvas(e) {
  const r = canvas.getBoundingClientRect();
  return { x: ((e.clientX - r.left) / r.width) * W, y: ((e.clientY - r.top) / r.height) * H };
}
function hit(p) {
  return VIEWS[s.view].hotspots(s).find((h) => p.x >= h.x && p.x <= h.x + h.w && p.y >= h.y && p.y <= h.y + h.h) || null;
}

let down = null;
canvas.addEventListener('pointerdown', (e) => { down = { x: e.clientX, y: e.clientY }; });
canvas.addEventListener('pointerup', (e) => {
  if (!down) return;
  const dx = e.clientX - down.x;
  const dy = e.clientY - down.y;
  down = null;
  if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy) * 1.5) { turn(dx < 0 ? 1 : -1); return; }
  if (!canInteract()) return;
  const h = hit(toCanvas(e));
  if (h) act(h.id);
});
canvas.addEventListener('pointermove', (e) => {
  if (!canInteract() || e.pointerType === 'touch') return;
  const h = hit(toCanvas(e));
  hover = h;
  canvas.classList.toggle('hot', !!h);
  const r = $('stage').getBoundingClientRect();
  const tt = $('tooltip');
  if (h) {
    tt.textContent = h.label;
    tt.style.left = `${e.clientX - r.left}px`;
    tt.style.top = `${e.clientY - r.top}px`;
    tt.hidden = false;
  } else tt.hidden = true;
});
canvas.addEventListener('pointerleave', () => { hover = null; $('tooltip').hidden = true; });

window.addEventListener('keydown', (e) => {
  if (e.target.tagName === 'INPUT') return;
  if (e.key === 'Escape') {
    if (!$('phone').hidden) return; // 電話要做選擇
    if (!$('rooms').hidden) assign = null;
    closeModals();
    return;
  }
  if (modalOpen() || s.phase !== 'playing') return;
  const k = e.key.toLowerCase();
  if (k === 'arrowleft' || k === 'a') turn(-1);
  else if (k === 'arrowright' || k === 'd') turn(1);
  else if (k === 'l') openLedger();
  else if (k === 'r') openRooms();
  else if (k === 'm') { $('manual').hidden = false; audio.page(); }
  else if (k === 'p') answerPhone();
});

document.querySelectorAll('.overlay .close').forEach((b) => b.addEventListener('click', () => {
  if (b.closest('#rooms')) assign = null;
  b.closest('.overlay').hidden = true;
}));
document.querySelectorAll('#ledger .tabs button').forEach((b) => b.addEventListener('click', () => openLedger(b.dataset.tab)));
document.querySelectorAll('#decide [data-d]').forEach((b) => b.addEventListener('click', () => decide(b.dataset.d)));
document.querySelectorAll('#decide-staff [data-s]').forEach((b) => b.addEventListener('click', () => staffDecide(b.dataset.s)));
$('btn-left').addEventListener('click', () => turn(-1));
$('btn-right').addEventListener('click', () => turn(1));
$('btn-ledger').addEventListener('click', () => { if (canInteract()) openLedger(); });
$('btn-rooms').addEventListener('click', () => { if (canInteract()) openRooms(); });
$('btn-manual').addEventListener('click', () => { if (canInteract()) { $('manual').hidden = false; audio.page(); } });
$('btn-phone').addEventListener('click', () => answerPhone());

function todaySeed() {
  const d = new Date();
  return d.getFullYear() * 10000 + (d.getMonth() + 1) * 100 + d.getDate();
}
function startWith(seed) {
  audio.init();
  const name = ($('player-name').value || '').trim() || '林夜';
  newGame(seed, name);
  $('title').hidden = true;
  $('intro').hidden = false;
}
$('btn-start').addEventListener('click', () => startWith((Math.random() * 2 ** 31) >>> 0));
$('btn-daily').addEventListener('click', () => startWith(todaySeed()));
$('btn-begin').addEventListener('click', beginShift);
$('btn-restart').addEventListener('click', () => {
  $('ending').hidden = true;
  $('title').hidden = false;
});
$('seed-info').textContent = `每日挑戰 SEED ${todaySeed()}：今天所有人面對同一批房客`;

initPost();
newGame(todaySeed(), '林夜');
requestAnimationFrame(frame);

// 除錯：?debug&seed=1&min=200&view=0&guest=3&type=parasite&open=rooms|ledger|id|manual&end=full
const q = new URLSearchParams(location.search);
if (q.has('debug')) {
  window.__game = { get s() { return s; } };
  window.addEventListener('error', (e) => console.error('ERR', e.message, e.filename, e.lineno));
  if (q.has('seed') || q.has('min') || q.has('guest')) {
    newGame(Number(q.get('seed') || 1), q.get('name') || '林夜');
    $('title').hidden = true;
    $('hud').hidden = false;
    s.phase = 'playing';
    s.minute = Number(q.get('min') || 0);
    s.view = Number(q.get('view') || 0);
    $('viewname').textContent = VIEW_NAMES[s.view];
    s.cctvViews = Number(q.get('cctv') || 0);
    if (q.has('guest')) {
      const g = q.get('type') ? s.guests.find((x) => x.type === q.get('type')) : s.guests[Number(q.get('guest'))];
      s.nextGuest = s.guests.length;
      arrive(s, g);
      s.fx.guest = 1;
      say('櫃檯前的客人', g.lines[0], 60);
    }
    if (q.has('staff')) { arrive(s, makeStaff()); s.fx.guest = 1; }
    for (const ev of s.events) if (ev.at <= s.minute) runEvent(ev);
    const open = q.get('open');
    if (open === 'rooms') openRooms(q.has('assign') ? 'special' : null);
    if (open === 'ledger') openLedger(q.get('tab') || 'tonight');
    if (open === 'id') openId();
    if (open === 'manual') $('manual').hidden = false;
    if (open === 'phone') answerPhone();
    updateHud();
  }
  if (q.has('auto')) {
    speed = Number(q.get('fast') || 20);
    const errs = [];
    window.addEventListener('error', (e) => errs.push(e.message));
    newGame(Number(q.get('seed') || 1), '林夜');
    $('title').hidden = true;
    $('hud').hidden = false;
    s.phase = 'playing';
    autoPlay = () => {
      document.title = `MIN:${Math.floor(s.minute)}|log=${s.log.length}|q=${s.queue.length}|errs=${errs.join(';') || 'none'}`;
      if (s.phone && !s.phone.answered) {
        answerPhone();
        const btns = [...$('phone-choices').querySelectorAll('button')];
        const good = ['恕難照辦', '退房日期', '不回答', '拒絕', '掛斷'];
        const safe = q.has('perfect') ? [btns.find((b) => good.some((w) => b.textContent.includes(w))) || btns[0]] : btns.filter((b) => !b.textContent.includes('房號'));
        safe[Math.floor(Math.random() * safe.length)].click();
        $('phone-choices').querySelector('button').click();
      }
      const g = s.current;
      if (g && s.fx.guest >= 1 && q.has('perfect')) {
        if (g.type === 'receptionist') { staffDecide('stay'); return; }
        const r = s.rules;
        const clean = s.rooms.filter((x) => selectable(x) && x.id !== '204' && x.id !== r.forbidden && !x.ghostKey);
        const pickOk = (f) => { const c = clean.filter(f); return c.length ? c[0].id : null; };
        let d = 'reject';
        let room = null;
        if (g.type === 'normal') { d = 'admit'; room = pickOk((x) => x.id !== r.ghostRoom); }
        if (g.type === 'ghost') { d = 'special'; room = pickOk((x) => x.id === r.ghostRoom); }
        if (g.type === 'timelost') { d = 'special'; room = pickOk((x) => x.id === g.ledgerRoom); }
        if (g.type === 'mimic') {
          const o = roomOf(s, g.copyRoom);
          d = 'special';
          room = pickOk((x) => x.id !== r.ghostRoom && !x.mirror && (r.mimicRule === 'floor' ? x.floor !== o.floor : !(x.floor === o.floor && Math.abs(x.idx - o.idx) === 1)));
        }
        if (d !== 'reject' && !room) { errs.push(`NOROOM:${g.type}@${Math.floor(s.minute)}`); d = 'reject'; }
        doFinalize(d, room);
        return;
      }
      if (g && s.fx.guest >= 1) {
        if (g.type === 'receptionist') { staffDecide('stay'); return; }
        const d = ['admit', 'special', 'reject'][Math.floor(Math.random() * 3)];
        if (d === 'reject') { doFinalize('reject', null); return; }
        const free = s.rooms.filter(selectable);
        if (!free.length) { doFinalize('reject', null); return; }
        doFinalize(d, free[Math.floor(Math.random() * free.length)].id);
      }
    };
    const step = autoPlay;
    autoPlay = null;
    try {
      for (let i = 0; i < 200000 && s.phase === 'playing'; i++) { tick(0.05); updateFx(0.05); step(); }
    } catch (e) { errs.push(`${e.message} @ ${e.stack.split('\n')[1]}`); }
    document.title = `END:${$('ending-title').textContent}|min=${Math.floor(s.minute)}|log=${s.log.length}|ok=${s.log.filter((l) => l.ok).length}|danger=${s.danger}|anom=${s.rooms.filter((r) => r.status === 'anomaly').length}|errs=${errs.join(';') || 'none'}`;
  }
  if (q.has('intro')) { $('title').hidden = true; $('intro').hidden = false; }
  if (q.has('end')) showEnding(q.get('end'));
}

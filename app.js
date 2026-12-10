// World News & Views: committee kick-off page.
// Committee members choose a host month, a day/time and roles before the meeting; everyone sees everyone's answers.
// Data lives in the Realtime Database of the Hakoot project (ge5072-live-quiz) under wnvMeet/<code>. The code comes
// from the link (#k=...), so nothing about the committee is in this repo. Rules: scripts/add-rules.py.
import {initializeApp} from 'https://www.gstatic.com/firebasejs/12.19.0/firebase-app.js';
import {
  connectDatabaseEmulator, getDatabase, onValue, ref, serverTimestamp, set,
} from 'https://www.gstatic.com/firebasejs/12.19.0/firebase-database.js';

const PROD = {
  apiKey: 'AIzaSyByVi2sCLbz9FF8561o9d8bUxaXfpoKi0A',
  authDomain: 'ge5072-live-quiz.firebaseapp.com',
  databaseURL: 'https://ge5072-live-quiz-default-rtdb.asia-southeast1.firebasedatabase.app',
  projectId: 'ge5072-live-quiz',
  appId: '1:706976356168:web:7a3650c8109dacbcb6c57d',
};
// Local testing only: http://localhost:<port>/?emu=1#k=<code> talks to the class wall's emulator (port 9010).
const EMU = new URLSearchParams(location.search).has('emu') && ['localhost', '127.0.0.1'].includes(location.hostname);
const CONFIG = EMU
  ? {apiKey: 'demo-key', projectId: 'demo-classwall', databaseURL: 'http://127.0.0.1:9010/?ns=demo-classwall-default-rtdb'}
  : PROD;

const code = new URLSearchParams(location.hash.slice(1)).get('k') || '';
const CODE_OK = /^[A-Za-z0-9]{24}$/.test(code);

// ── content ──────────────────────────────────────────────────────────────────────────────────────────────
const MONTHS = [
  {key: 'jan', en: 'January', th: 'มกราคม', min: '2027-01-11', max: '2027-01-31',
    noteEn: 'Classes start Mon 11 Jan', noteTh: 'เปิดเรียน จ. 11 ม.ค.'},
  {key: 'feb', en: 'February', th: 'กุมภาพันธ์', min: '2027-02-01', max: '2027-02-28', noteEn: '', noteTh: ''},
  {key: 'mar', en: 'March', th: 'มีนาคม', min: '2027-03-01', max: '2027-03-31',
    noteEn: 'Midterms 1–5 Mar', noteTh: 'สอบกลางภาค 1–5 มี.ค.'},
  {key: 'apr', en: 'April', th: 'เมษายน', min: '2027-04-01', max: '2027-04-30',
    noteEn: 'Chakri Day 6 Apr · Songkran 13–15 Apr', noteTh: 'วันจักรี 6 เม.ย. · สงกรานต์ 13–15 เม.ย.'},
  {key: 'may', en: 'May', th: 'พฤษภาคม', min: '2027-05-01', max: '2027-05-09',
    noteEn: 'First week only (3–7 May) · Coronation Day 4 May', noteTh: 'สัปดาห์แรกเท่านั้น (3–7 พ.ค.) · วันฉัตรมงคล 4 พ.ค.'},
];
const DAYS = [
  {key: 'mon', en: 'Mon', th: 'จันทร์'}, {key: 'tue', en: 'Tue', th: 'อังคาร'}, {key: 'wed', en: 'Wed', th: 'พุธ'},
  {key: 'thu', en: 'Thu', th: 'พฤหัสบดี'}, {key: 'fri', en: 'Fri', th: 'ศุกร์'},
];
const FORMATS = [
  {key: 'onsite', en: 'On-site', th: 'On-site'},
  {key: 'online', en: 'Online', th: 'Online'},
  {key: 'either', en: 'Either', th: 'ได้ทั้งสองแบบ'},
];
// Roles and duties as worded in the 2 Dec 2026 email to the committee.
const ROLES = [
  {key: 'news', en: 'News and data gathering', th: 'การรวบรวมข่าวและข้อมูล',
    dEn: "Finding reliable news sources and collecting each session's stories and vocabulary lists for the vocabulary bank",
    dTh: 'หาแหล่งข่าวที่น่าเชื่อถือ และรวบรวมข่าวกับรายการคำศัพท์ของแต่ละครั้งเข้าคลังคำศัพท์'},
  {key: 'slides', en: 'Presentation slide preparation', th: 'การเตรียมสไลด์นำเสนอ',
    dEn: 'Slide templates for hosts and student presenters', dTh: 'เทมเพลตสไลด์สำหรับผู้ดำเนินกิจกรรมและนักศึกษาที่นำเสนอ'},
  {key: 'eval', en: 'Evaluation', th: 'การประเมินผล',
    dEn: 'The satisfaction survey and the summary report to the department', dTh: 'แบบประเมินความพึงพอใจ และรายงานสรุปส่งสาขา'},
  {key: 'pr', en: 'Publicity and registration', th: 'การประชาสัมพันธ์และการลงทะเบียน',
    dEn: 'Announcements, the registration form, and participant numbers',
    dTh: 'ประกาศกิจกรรม ดูแลแบบฟอร์มลงทะเบียน และติดตามจำนวนผู้เข้าร่วม'},
  {key: 'academic', en: 'Academic and rubric', th: 'วิชาการและเกณฑ์การประเมิน (rubric)',
    dEn: 'The presentation rubric and the pre- and post-participation self-assessment',
    dTh: 'Presentation Rubric และแบบประเมินตนเองก่อน–หลังเข้าร่วม'},
  {key: 'media', en: 'Media literacy', th: 'การรู้เท่าทันสื่อ (media literacy)',
    dEn: 'Source-checking and fact-checking guidelines for discussions',
    dTh: 'แนวทางตรวจสอบแหล่งข้อมูลและ fact-checking สำหรับวงอภิปราย'},
  {key: 'portfolio', en: 'Portfolio', th: 'แฟ้มสะสมผลงาน (portfolio)',
    dEn: "Templates and guidelines for students' portfolios", dTh: 'เทมเพลตและแนวทางการรวบรวมผลงานของนักศึกษา'},
];

const T = {
  en: {
    other: 'ไทย', kicker: 'World News & Views · Committee', title: 'Kick-off meeting',
    when: 'Monday 14 December 2026 · 10:00–11:00 · Microsoft Teams', join: 'Join on Teams',
    lead: "Please fill in your choices before the meeting, by Sunday 13 December. They save to this page and every committee member can see them, so you can check which months are already taken. At the meeting we'll go through the details and confirm. You can change your answers at any time, during the meeting too.",
    agendaTitle: 'On the agenda',
    agenda: [
      ['Host of the month', 'One member hosts each month, January–May 2027. Each of us hosts once.'],
      ['Roles', 'Besides hosting, each member takes at least two roles.'],
      ['Anything else', "Questions or points you'd like to raise."],
    ],
    formatTitle: 'A session at a glance',
    format: [
      'About 1 hour, on-site or online: the host decides',
      'Students present their own news first',
      'The host keeps 2–3 backup stories with vocabulary, in case no student brings news',
      'Then translation and vocabulary, group discussion, and a short fact-check',
    ],
    semester: 'Semester 2/2569: classes 11 Jan – 9 May 2027 · midterms 1–5 Mar · finals 10–19 May',
    yourTitle: 'Your choices',
    whoQ: 'Who are you?', whoHint: 'Choose your name. This device will remember it.',
    chair: 'Chair', answered: 'answered',
    pickFirst: 'Choose your name above to start.',
    hostQ: 'Host of the month', firstQ: 'The month you would like to host', secondQ: 'Second choice',
    takenFirst: '1st choice of', takenSecond: '2nd choice of',
    timeQ: 'Day and time',
    timeHint: 'For your host month: what suits your Semester 2 timetable? The exact date can wait. Hosts tell the chair at least 2 weeks before their session.',
    daysQ: 'Days that usually work', timeLabel: 'Time', timePh: 'e.g. 13:30–14:30',
    dateLabel: 'A specific date, if you already have one (optional)', formatQ: 'Format',
    rolesQ: 'Roles', rolesHint: 'Choose at least two, besides hosting.', alsoRole: 'Also chosen by',
    noteQ: 'Anything to raise at the meeting? (optional)',
    save: 'Save my answers', saving: 'Saving…', saved: (t) => `Saved at ${t}.`,
    slow: 'Still saving… check your internet connection and keep this tab open.',
    failed: 'Could not save. Please try again.',
    unsaved: 'Unsaved changes.',
    missing: 'Still to choose:',
    miss: {first: 'host month', second: 'second choice', time: 'day or time', format: 'format', roles: 'two roles'},
    complete: 'All done, thank you!', ready: 'Everything is chosen. Press Save.',
    switchAway: 'You have unsaved changes. Switch names and lose them?',
    sumTitle: "Everyone's choices", live: 'Live',
    responded: (n, t) => `${n} of ${t} members have answered`,
    hostTable: 'Host of the month', colMonth: 'Month', col1: '1st choice', col2: '2nd choice', colPlan: 'Suggested host',
    open: 'Open', clash: (n) => `${n} people want this month`,
    planNote: 'The suggestion gives as many people as possible their 1st choice, then their 2nd. Where two people want the same month, we agree at the meeting.',
    rolesTable: 'Roles', colRole: 'Role', colWho: 'Chosen by', nobody: 'No one yet',
    notesTitle: 'Points to raise', noNotes: 'None yet.',
    privacy: "Anyone with this page's link can see and change these answers, so please keep the link within the committee.",
    nocode: ['This page needs its full link.', 'Please open it from the committee email or LINE message.'],
    nomeet: ['This link does not match a meeting.', 'Please check that you copied the whole link.'],
    offline: ["Can't reach the database.", 'Check your internet connection, then reload the page.'],
  },
  th: {
    other: 'English', kicker: 'World News & Views · คณะกรรมการ', title: 'ประชุมเริ่มโครงการ',
    when: 'วันจันทร์ที่ 14 ธันวาคม 2569 · 10.00–11.00 น. · Microsoft Teams', join: 'เข้าประชุมผ่าน Teams',
    lead: 'รบกวนกรอกตัวเลือกก่อนการประชุม ภายในวันอาทิตย์ที่ 13 ธันวาคมค่ะ คำตอบจะบันทึกไว้ในหน้านี้และกรรมการทุกท่านเห็นได้ จึงตรวจสอบได้ว่าเดือนใดมีผู้เลือกแล้ว ในที่ประชุมเราจะคุยรายละเอียดและยืนยันกันค่ะ แก้ไขคำตอบได้ตลอดเวลา รวมถึงระหว่างการประชุม',
    agendaTitle: 'วาระการประชุม',
    agenda: [
      ['ผู้ดำเนินกิจกรรมประจำเดือน', 'เดือนละ 1 ท่าน มกราคม–พฤษภาคม 2570 กรรมการแต่ละท่านเป็นผู้ดำเนินกิจกรรม 1 ครั้ง'],
      ['บทบาท', 'นอกจากการเป็นผู้ดำเนินกิจกรรมแล้ว กรรมการแต่ละท่านเลือกอย่างน้อย 2 บทบาท'],
      ['เรื่องอื่น ๆ', 'คำถามหรือประเด็นที่ต้องการหารือ'],
    ],
    formatTitle: 'รูปแบบกิจกรรมโดยย่อ',
    format: [
      'ประมาณ 1 ชั่วโมง แบบ on-site หรือ online ตามที่ผู้ดำเนินกิจกรรมสะดวก',
      'เริ่มจากข่าวที่นักศึกษานำมาเสนอ',
      'ผู้ดำเนินกิจกรรมเตรียมข่าวสำรอง 2–3 ข่าวพร้อมคำศัพท์ ไว้กรณีไม่มีนักศึกษานำข่าวมา',
      'ต่อด้วยการแปลและคำศัพท์ การอภิปรายกลุ่ม และการตรวจสอบข้อเท็จจริงสั้น ๆ',
    ],
    semester: 'ภาคเรียนที่ 2/2569: เปิดเรียน 11 ม.ค. – 9 พ.ค. 2570 · สอบกลางภาค 1–5 มี.ค. · สอบปลายภาค 10–19 พ.ค.',
    yourTitle: 'ตัวเลือกของท่าน',
    whoQ: 'ท่านคือใคร', whoHint: 'เลือกชื่อของท่าน อุปกรณ์นี้จะจำไว้ให้',
    chair: 'ประธาน', answered: 'ตอบแล้ว',
    pickFirst: 'เลือกชื่อของท่านด้านบนเพื่อเริ่มกรอก',
    hostQ: 'ผู้ดำเนินกิจกรรมประจำเดือน', firstQ: 'เดือนที่ต้องการเป็นผู้ดำเนินกิจกรรม', secondQ: 'เดือนสำรอง',
    takenFirst: 'เดือนที่เลือกของ', takenSecond: 'เดือนสำรองของ',
    timeQ: 'วันและเวลา',
    timeHint: 'ในเดือนที่ท่านเป็นผู้ดำเนินกิจกรรม วันและเวลาใดสะดวกตามตารางสอนภาคเรียนที่ 2 วันที่แน่นอนแจ้งภายหลังได้ โดยแจ้งประธานอย่างน้อย 2 สัปดาห์ก่อนจัดกิจกรรม',
    daysQ: 'วันที่มักสะดวก', timeLabel: 'เวลา', timePh: 'เช่น 13.30–14.30 น.',
    dateLabel: 'วันที่ที่ต้องการ หากมีแล้ว (ไม่บังคับ)', formatQ: 'รูปแบบ',
    rolesQ: 'บทบาท', rolesHint: 'เลือกอย่างน้อย 2 บทบาท นอกเหนือจากการเป็นผู้ดำเนินกิจกรรม', alsoRole: 'ผู้เลือกแล้ว',
    noteQ: 'ประเด็นที่ต้องการหารือในที่ประชุม (ไม่บังคับ)',
    save: 'บันทึกคำตอบ', saving: 'กำลังบันทึก…', saved: (t) => `บันทึกแล้ว ${t} น.`,
    slow: 'ยังบันทึกไม่เสร็จ กรุณาตรวจสอบอินเทอร์เน็ตและเปิดหน้านี้ไว้',
    failed: 'บันทึกไม่สำเร็จ กรุณาลองอีกครั้ง',
    unsaved: 'มีการแก้ไขที่ยังไม่ได้บันทึก',
    missing: 'ยังไม่ได้เลือก:',
    miss: {first: 'เดือนที่เลือก', second: 'เดือนสำรอง', time: 'วันหรือเวลา', format: 'รูปแบบ', roles: 'บทบาท 2 บทบาท'},
    complete: 'ครบแล้ว ขอบคุณค่ะ', ready: 'เลือกครบแล้ว กดบันทึกได้เลยค่ะ',
    switchAway: 'มีการแก้ไขที่ยังไม่ได้บันทึก ต้องการเปลี่ยนชื่อและทิ้งการแก้ไขหรือไม่',
    sumTitle: 'ตัวเลือกของกรรมการทุกท่าน', live: 'อัปเดตทันที',
    responded: (n, t) => `ตอบแล้ว ${n} จาก ${t} ท่าน`,
    hostTable: 'ผู้ดำเนินกิจกรรมประจำเดือน', colMonth: 'เดือน', col1: 'เดือนที่เลือก', col2: 'เดือนสำรอง', colPlan: 'ข้อเสนอ',
    open: 'ยังว่าง', clash: (n) => `มีผู้เลือกเดือนนี้ ${n} ท่าน`,
    planNote: 'ข้อเสนอจัดให้กรรมการได้เดือนที่เลือกมากที่สุด รองลงมาคือเดือนสำรอง หากมีผู้เลือกเดือนเดียวกัน จะตกลงกันในที่ประชุมค่ะ',
    rolesTable: 'บทบาท', colRole: 'บทบาท', colWho: 'ผู้เลือก', nobody: 'ยังไม่มีผู้เลือก',
    notesTitle: 'ประเด็นที่ต้องการหารือ', noNotes: 'ยังไม่มี',
    privacy: 'ผู้ที่มีลิงก์ของหน้านี้เห็นและแก้ไขคำตอบได้ทุกช่อง กรุณาใช้ลิงก์นี้เฉพาะภายในคณะกรรมการค่ะ',
    nocode: ['หน้านี้ต้องเปิดจากลิงก์ฉบับเต็ม', 'กรุณาเปิดจากอีเมลหรือข้อความ LINE ของคณะกรรมการค่ะ'],
    nomeet: ['ลิงก์นี้ไม่ตรงกับการประชุมใด', 'กรุณาตรวจสอบว่าคัดลอกลิงก์มาครบค่ะ'],
    offline: ['เชื่อมต่อฐานข้อมูลไม่ได้', 'กรุณาตรวจสอบอินเทอร์เน็ต แล้วโหลดหน้านี้ใหม่ค่ะ'],
  },
};

// ── tiny helpers ─────────────────────────────────────────────────────────────────────────────────────────
function h(tag, attrs, ...kids) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v == null || v === false) continue;
    if (k === 'class') e.className = v;
    else if (k === 'text') e.textContent = v;
    else if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
    else if (k === 'checked' || k === 'disabled' || k === 'value') e[k] = v;
    else e.setAttribute(k, v === true ? '' : v);
  }
  for (const kid of kids.flat()) {
    if (kid == null || kid === false) continue;
    e.append(kid instanceof Node ? kid : document.createTextNode(String(kid)));
  }
  return e;
}
const store = {
  get(k) { try { return localStorage.getItem(k); } catch { return null; } },
  set(k, v) { try { localStorage.setItem(k, v); } catch { /* private mode */ } },
};
const pick = (o, base) => (lang === 'th' ? o[base + 'Th'] ?? o.th : o[base + 'En'] ?? o.en);

// ── state ────────────────────────────────────────────────────────────────────────────────────────────────
let lang = store.get('wnv-lang') || ((navigator.language || '').toLowerCase().startsWith('th') ? 'th' : 'en');
if (lang !== 'th' && lang !== 'en') lang = 'en';
let phase = CODE_OK ? 'loading' : 'nocode'; // loading | ok | nomeet | offline | nocode
let meta = null;
let resp = {};
let me = null;
let form = blank();
let dirty = false;
let edits = 0;
let saveState = ''; // '' | saving | slow | saved | failed
let savedAt = 0;

function blank() {
  return {first: '', second: '', days: {}, time: '', date: '', format: '', roles: {}, note: ''};
}
function fromResp(r) {
  r = r || {};
  return {
    first: r.first || '', second: r.second || '', days: {...(r.days || {})}, time: r.time || '',
    date: r.date || '', format: r.format || '', roles: {...(r.roles || {})}, note: r.note || '',
  };
}
const t = () => T[lang];
const memberIds = () => Object.keys(meta?.members || {}).sort();
const nameOf = (id, short = false) => {
  const m = meta?.members?.[id];
  if (!m) return '?';
  return lang === 'th' ? (short ? m.thShort : m.th) || m.th : (short ? m.enShort : m.en) || m.en;
};
const monthName = (key) => {
  const m = MONTHS.find((x) => x.key === key);
  return m ? (lang === 'th' ? `${m.th} 2570` : `${m.en} 2027`) : '';
};
const chosenRoles = (f) => ROLES.filter((r) => f.roles[r.key]).length;
function missingOf(f) {
  const miss = [];
  if (!f.first) miss.push('first');
  if (!f.second) miss.push('second');
  if (!Object.values(f.days).some(Boolean) && !f.time.trim() && !f.date) miss.push('time');
  if (!f.format) miss.push('format');
  if (chosenRoles(f) < 2) miss.push('roles');
  return miss;
}
const isAnswered = (id) => !!resp[id];
function clock(ms) {
  // Bangkok time whatever the device says: the whole committee is at UTCC.
  const s = new Date(ms).toLocaleTimeString('en-GB', {timeZone: 'Asia/Bangkok', hour: '2-digit', minute: '2-digit', hour12: false});
  return lang === 'th' ? s.replace(':', '.') : s;
}
function dateLabel(iso) {
  const [y, m, d] = iso.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  return dt.toLocaleDateString(lang === 'th' ? 'th-TH' : 'en-GB', {weekday: 'short', day: 'numeric', month: 'short'});
}

// ── Firebase ─────────────────────────────────────────────────────────────────────────────────────────────
let db = null;
if (CODE_OK) {
  db = getDatabase(initializeApp(CONFIG));
  if (EMU) connectDatabaseEmulator(db, '127.0.0.1', 9010);
  const loadTimer = setTimeout(() => { if (phase === 'loading') { phase = 'offline'; render(); } }, 12000);
  onValue(ref(db, `wnvMeet/${code}`), (snap) => {
    clearTimeout(loadTimer);
    const v = snap.val();
    if (!v || !v.meta || !v.meta.members) { phase = 'nomeet'; render(); return; }
    const firstLoad = phase !== 'ok';
    phase = 'ok';
    meta = v.meta;
    resp = v.resp || {};
    if (firstLoad) {
      const saved = store.get(`wnv-me:${code}`);
      if (saved && meta.members[saved]) me = saved;
    }
    if (me && !meta.members[me]) me = null;
    const busy = dirty || document.activeElement?.closest?.('#form');
    if (me && !busy) form = fromResp(resp[me]);
    if (firstLoad) render();
    else {
      renderWho();
      if (busy) updateHints(); else renderForm();
      renderSummary();
    }
  }, () => { clearTimeout(loadTimer); phase = 'offline'; render(); });
}

async function save() {
  if (!me || saveState === 'saving' || saveState === 'slow') return;
  const f = form;
  const r = {at: serverTimestamp()};
  if (f.first) r.first = f.first;
  if (f.second && f.second !== f.first) r.second = f.second;
  const days = Object.fromEntries(DAYS.filter((d) => f.days[d.key]).map((d) => [d.key, true]));
  if (Object.keys(days).length) r.days = days;
  if (f.time.trim()) r.time = f.time.trim().slice(0, 80);
  if (f.date) r.date = f.date;
  if (f.format) r.format = f.format;
  const roles = Object.fromEntries(ROLES.filter((x) => f.roles[x.key]).map((x) => [x.key, true]));
  if (Object.keys(roles).length) r.roles = roles;
  if (f.note.trim()) r.note = f.note.trim().slice(0, 2000);
  const mark = edits;
  const who = me;
  saveState = 'saving';
  updateStatus();
  const slow = setTimeout(() => { if (saveState === 'saving') { saveState = 'slow'; updateStatus(); } }, 8000);
  try {
    await set(ref(db, `wnvMeet/${code}/resp/${who}`), r);
    clearTimeout(slow);
    if (who === me && mark === edits) dirty = false;
    saveState = 'saved';
    savedAt = Date.now();
  } catch (e) {
    clearTimeout(slow);
    console.error(e);
    saveState = 'failed';
  }
  updateStatus();
  renderWho();
  renderSummary();
}

function touched() {
  dirty = true;
  edits++;
  if (saveState !== 'saving' && saveState !== 'slow') saveState = '';
  updateStatus();
}

// ── rendering ────────────────────────────────────────────────────────────────────────────────────────────
const app = document.getElementById('app');

function renderHeader() {
  document.documentElement.lang = lang;
  document.getElementById('kicker').textContent = t().kicker;
  document.getElementById('title').textContent = t().title;
  document.getElementById('when').textContent = t().when;
  const btn = document.getElementById('lang');
  btn.textContent = t().other;
  btn.setAttribute('aria-label', lang === 'th' ? 'Switch to English' : 'เปลี่ยนเป็นภาษาไทย');
  const join = document.getElementById('join');
  join.replaceChildren();
  const url = meta?.teamsUrl;
  if (url && url.startsWith('https://teams.microsoft.com/')) {
    join.append(h('a', {class: 'btn-join', href: url, target: '_blank', rel: 'noopener'}, t().join, ' →'));
  }
  document.getElementById('foot').textContent = phase === 'ok' ? t().privacy : '';
}

function render() {
  renderHeader();
  if (phase !== 'ok') {
    const msg = phase === 'loading' ? null : t()[phase];
    app.replaceChildren(msg
      ? h('div', {class: 'notice'}, h('strong', {text: msg[0]}), msg[1])
      : h('p', {class: 'loading', text: lang === 'th' ? 'กำลังโหลด…' : 'Loading…'}));
    return;
  }
  app.replaceChildren(
    h('section', {class: 'card'},
      h('p', {class: 'lead', text: t().lead}),
      h('div', {class: 'overview'},
        h('div', null,
          h('h3', {text: t().agendaTitle}),
          h('ol', {class: 'agenda'}, t().agenda.map(([a, b]) => h('li', null, h('b', {text: a}), b)))),
        h('div', null,
          h('h3', {text: t().formatTitle}),
          h('ul', {class: 'ticks'}, t().format.map((x) => h('li', {text: x}))))),
      h('div', {class: 'semester', text: t().semester})),
    h('section', {class: 'card', id: 'mine'},
      h('h2', {text: t().yourTitle}),
      h('div', {id: 'who'}),
      h('div', {id: 'form'})),
    h('section', {class: 'card', id: 'summary'}),
  );
  renderWho();
  renderForm();
  renderSummary();
}

function renderWho() {
  const box = document.getElementById('who');
  if (!box) return;
  const ids = memberIds();
  box.replaceChildren(
    h('fieldset', {class: 'step'},
      h('legend', null, h('span', {class: 'num', text: '1'}), t().whoQ),
      h('p', {class: 'hint', text: t().whoHint}),
      h('div', {class: 'choices who', role: 'radiogroup'},
        ids.map((id) => h('label', {class: 'opt'},
          h('input', {type: 'radio', name: 'who', value: id, checked: id === me, onchange: () => chooseMe(id)}),
          h('span', {class: 'box'},
            h('span', {class: 'name'}, nameOf(id),
              meta.members[id].chair ? h('span', {class: 'tag chair', text: t().chair}) : null),
            isAnswered(id) ? h('span', {class: 'desc'}, h('span', {class: 'tag done', text: '✓ ' + t().answered})) : null))))),
  );
}

function chooseMe(id) {
  if (id === me) return;
  if (dirty && !confirm(t().switchAway)) { renderWho(); return; }
  me = id;
  store.set(`wnv-me:${code}`, id);
  form = fromResp(resp[id]);
  dirty = false;
  saveState = '';
  renderForm();
}

// Who else picked a month / role (not counting the person filling in).
function othersFor(kind, key) {
  const out = {first: [], second: [], role: []};
  for (const id of memberIds()) {
    if (id === me) continue;
    const r = resp[id];
    if (!r) continue;
    if (kind === 'month') {
      if (r.first === key) out.first.push(nameOf(id, true));
      if (r.second === key) out.second.push(nameOf(id, true));
    } else if (r.roles?.[key]) out.role.push(nameOf(id, true));
  }
  return out;
}
function monthHint(key) {
  const o = othersFor('month', key);
  const parts = [];
  if (o.first.length) parts.push(`${t().takenFirst} ${o.first.join(', ')}`);
  if (o.second.length) parts.push(`${t().takenSecond} ${o.second.join(', ')}`);
  return parts.join(' · ');
}
function roleHint(key) {
  const o = othersFor('role', key);
  return o.role.length ? `${t().alsoRole}: ${o.role.join(', ')}` : '';
}
function updateHints() {
  document.querySelectorAll('[data-month-hint]').forEach((e) => { e.textContent = monthHint(e.dataset.monthHint); });
  document.querySelectorAll('[data-role-hint]').forEach((e) => { e.textContent = roleHint(e.dataset.roleHint); });
}

function monthGrid(name, value, disabledKey) {
  return h('div', {class: 'choices months', role: 'radiogroup'},
    MONTHS.map((m) => h('label', {class: 'opt'},
      h('input', {
        type: 'radio', name, value: m.key, checked: value === m.key, disabled: m.key === disabledKey,
        onchange: () => {
          form[name] = m.key;
          if (name === 'first') {
            if (form.second === m.key) form.second = '';
            if (form.date && (form.date < m.min || form.date > m.max)) form.date = '';
          }
          touched();
          renderForm(name);
        },
      }),
      h('span', {class: 'box'},
        h('span', {class: 'name', text: lang === 'th' ? m.th : m.en}),
        h('span', {class: 'desc', text: lang === 'th' ? m.noteTh : m.noteEn}),
        h('span', {class: 'others', 'data-month-hint': m.key, text: monthHint(m.key)})))));
}

function renderForm(focusName) {
  const box = document.getElementById('form');
  if (!box) return;
  if (!me) { box.replaceChildren(h('p', {class: 'hint', text: t().pickFirst})); return; }
  const f = form;
  const month = MONTHS.find((m) => m.key === f.first);
  box.replaceChildren(
    h('fieldset', {class: 'step'},
      h('legend', null, h('span', {class: 'num', text: '2'}), t().hostQ),
      h('p', {class: 'sub', text: t().firstQ}),
      monthGrid('first', f.first, ''),
      h('p', {class: 'sub', text: t().secondQ}),
      monthGrid('second', f.second, f.first)),
    h('fieldset', {class: 'step'},
      h('legend', null, h('span', {class: 'num', text: '3'}), t().timeQ),
      h('p', {class: 'hint', text: t().timeHint}),
      h('p', {class: 'sub', text: t().daysQ}),
      h('div', {class: 'chips'},
        DAYS.map((d) => h('label', {class: 'opt chip'},
          h('input', {type: 'checkbox', checked: !!f.days[d.key], onchange: (e) => { f.days[d.key] = e.target.checked; touched(); }}),
          h('span', {class: 'box'}, h('span', {class: 'name', text: lang === 'th' ? d.th : d.en}))))),
      h('div', {class: 'fields', style: 'margin-top:14px'},
        h('div', {class: 'field'},
          h('label', {for: 'f-time', text: t().timeLabel}),
          h('input', {id: 'f-time', class: 'input', type: 'text', maxlength: '80', value: f.time, placeholder: t().timePh,
            autocomplete: 'off', oninput: (e) => { f.time = e.target.value; touched(); }})),
        h('div', {class: 'field'},
          h('label', {for: 'f-date', text: t().dateLabel}),
          h('input', {id: 'f-date', class: 'input', type: 'date', value: f.date,
            min: month ? month.min : '2027-01-11', max: month ? month.max : '2027-05-09',
            onchange: (e) => { f.date = /^2027-0[1-5]-[0-3][0-9]$/.test(e.target.value) ? e.target.value : ''; touched(); }}))),
      h('p', {class: 'sub', text: t().formatQ}),
      h('div', {class: 'chips', role: 'radiogroup'},
        FORMATS.map((x) => h('label', {class: 'opt chip'},
          h('input', {type: 'radio', name: 'format', checked: f.format === x.key, onchange: () => { f.format = x.key; touched(); }}),
          h('span', {class: 'box'}, h('span', {class: 'name', text: lang === 'th' ? x.th : x.en})))))),
    h('fieldset', {class: 'step'},
      h('legend', null, h('span', {class: 'num', text: '4'}), t().rolesQ),
      h('p', {class: 'hint', text: t().rolesHint}),
      h('div', {class: 'choices roles'},
        ROLES.map((r) => h('label', {class: 'opt'},
          h('input', {type: 'checkbox', checked: !!f.roles[r.key], onchange: (e) => { f.roles[r.key] = e.target.checked; touched(); }}),
          h('span', {class: 'box'},
            h('span', {class: 'name', text: lang === 'th' ? r.th : r.en}),
            h('span', {class: 'desc', text: pick(r, 'd')}),
            h('span', {class: 'others', 'data-role-hint': r.key, text: roleHint(r.key)})))))),
    h('div', {class: 'step'},
      h('label', {class: 'step-title', for: 'f-note'}, h('span', {class: 'num', text: '5'}), t().noteQ),
      h('textarea', {id: 'f-note', maxlength: '2000', value: f.note, oninput: (e) => { f.note = e.target.value; touched(); }})),
    h('div', {class: 'savebar'},
      h('div', {class: 'status', id: 'status', 'aria-live': 'polite'}),
      h('button', {class: 'btn', id: 'save', type: 'button', onclick: save, text: t().save})),
  );
  if (focusName) box.querySelector(`input[name="${focusName}"]:checked`)?.focus();
  updateStatus();
}

function updateStatus() {
  const el = document.getElementById('status');
  const btn = document.getElementById('save');
  if (!el || !btn) return;
  const busy = saveState === 'saving' || saveState === 'slow';
  btn.disabled = busy;
  btn.textContent = busy ? t().saving : t().save;
  el.replaceChildren();
  if (saveState === 'slow') { el.append(h('span', {class: 'miss', text: t().slow})); return; }
  if (saveState === 'failed') { el.append(h('span', {class: 'miss', text: t().failed})); return; }
  if (saveState === 'saved' && !dirty) el.append(h('span', {class: 'good', text: t().saved(clock(savedAt)) + ' '}));
  else if (dirty) el.append(h('span', {class: 'unsaved', text: t().unsaved + ' '}));
  const miss = missingOf(form);
  if (miss.length) el.append(h('span', {class: 'miss', text: `${t().missing} ${miss.map((k) => t().miss[k]).join(', ')}`}));
  else el.append(h('span', {class: 'good', text: dirty ? t().ready : t().complete}));
}

// Suggested hosts: an assignment of answered members to distinct months that meets as many 1st choices as possible,
// then 2nd choices. Members who answered earlier are placed first, which only matters to break exact ties.
function suggest() {
  const ids = memberIds().filter((id) => resp[id]?.first)
    .sort((a, b) => (resp[a].at || 0) - (resp[b].at || 0));
  const keys = MONTHS.map((m) => m.key);
  let best = null;
  const assign = {};
  const used = new Set();
  (function walk(i, cost) {
    if (best && cost >= best.cost) return;
    if (i === ids.length) { best = {cost, assign: {...assign}}; return; }
    const r = resp[ids[i]];
    const order = [r.first, r.second, ...keys].filter((m, k, a) => m && keys.includes(m) && a.indexOf(m) === k);
    let placed = false;
    for (const m of order) {
      if (used.has(m)) continue;
      placed = true;
      used.add(m); assign[ids[i]] = m;
      walk(i + 1, cost + (m === r.first ? 0 : m === r.second ? 1 : 3));
      used.delete(m); delete assign[ids[i]];
    }
    if (!placed) walk(i + 1, cost + 5);
  })(0, 0);
  const byMonth = {};
  for (const [id, m] of Object.entries(best?.assign || {})) byMonth[m] = id;
  return byMonth;
}

function prefsLine(r) {
  const bits = [];
  const days = DAYS.filter((d) => r.days?.[d.key]).map((d) => (lang === 'th' ? d.th : d.en));
  if (days.length) bits.push(days.join(', '));
  if (r.time) bits.push(r.time);
  if (r.date) bits.push(dateLabel(r.date));
  const fm = FORMATS.find((x) => x.key === r.format);
  if (fm) bits.push(lang === 'th' ? fm.th : fm.en);
  return bits.join(' · ');
}

function renderSummary() {
  const box = document.getElementById('summary');
  if (!box) return;
  const ids = memberIds();
  const n = ids.filter(isAnswered).length;
  const plan = suggest();
  const namesWith = (pred) => ids.filter((id) => resp[id] && pred(resp[id])).map((id) => nameOf(id, true));

  const hostRows = MONTHS.map((m) => {
    const firsts = namesWith((r) => r.first === m.key);
    const seconds = namesWith((r) => r.second === m.key);
    const host = plan[m.key];
    return h('tr', null,
      h('td', {class: 'mon', 'data-label': t().colMonth, text: monthName(m.key)}),
      h('td', {'data-label': t().col1},
        firsts.length ? firsts.join(', ') : h('span', {class: 'muted', text: '–'}),
        firsts.length > 1 ? h('div', null, h('span', {class: 'flag', text: t().clash(firsts.length)})) : null),
      h('td', {'data-label': t().col2}, seconds.length ? seconds.join(', ') : h('span', {class: 'muted', text: '–'})),
      h('td', {'data-label': t().colPlan},
        host
          ? [h('span', {class: 'plan-name', text: nameOf(host)}), h('span', {class: 'plan-meta', text: prefsLine(resp[host])})]
          : h('span', {class: 'open', text: t().open})));
  });

  const roleRows = ROLES.map((r) => {
    const who = namesWith((x) => x.roles?.[r.key]);
    return h('tr', null,
      h('td', {class: 'mon', 'data-label': t().colRole, text: lang === 'th' ? r.th : r.en}),
      h('td', {'data-label': t().colWho}, who.length ? who.join(', ') : h('span', {class: 'none', text: t().nobody})));
  });

  const notes = ids.filter((id) => resp[id]?.note).map((id) => h('li', null, h('b', {text: nameOf(id, true) + ': '}), resp[id].note));

  box.replaceChildren(
    h('div', {class: 'sum-head'}, h('h2', {text: t().sumTitle}), h('span', {class: 'live', text: t().live})),
    h('p', {class: 'muted', style: 'margin:0', text: t().responded(n, ids.length)}),
    h('div', {class: 'progress'}, ids.map((id) => h('span', {class: 'pill' + (isAnswered(id) ? ' yes' : '')}, (isAnswered(id) ? '✓ ' : '') + nameOf(id, true)))),
    h('h3', {class: 'step-title', style: 'margin-top:22px', text: t().hostTable}),
    h('table', {class: 'table'},
      h('thead', null, h('tr', null, [t().colMonth, t().col1, t().col2, t().colPlan].map((c) => h('th', {text: c})))),
      h('tbody', null, hostRows)),
    h('p', {class: 'fine', text: t().planNote}),
    h('h3', {class: 'step-title', style: 'margin-top:22px', text: t().rolesTable}),
    h('table', {class: 'table'},
      h('thead', null, h('tr', null, [t().colRole, t().colWho].map((c) => h('th', {text: c})))),
      h('tbody', null, roleRows)),
    h('h3', {class: 'step-title', style: 'margin-top:22px', text: t().notesTitle}),
    notes.length ? h('ul', {class: 'note-list'}, notes) : h('p', {class: 'muted', text: t().noNotes}),
  );
}

document.getElementById('lang').addEventListener('click', () => {
  lang = lang === 'th' ? 'en' : 'th';
  store.set('wnv-lang', lang);
  render();
});
window.addEventListener('hashchange', () => location.reload());
window.addEventListener('beforeunload', (e) => { if (dirty) { e.preventDefault(); e.returnValue = ''; } });
render();

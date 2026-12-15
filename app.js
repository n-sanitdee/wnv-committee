// World News & Views: committee kick-off page.
// Committee members mark when they can meet, then choose a host month, a day/time and roles; everyone sees everyone's
// answers. Data lives in the Realtime Database of the Hakoot project (ge5072-live-quiz) under wnvMeet/<code>. The code
// comes from the link (#k=...), so nothing about the committee is in this repo. Rules: scripts/add-rules.py.
// The meeting-date answers live in a second node, wnvMeet/<code derived from the link's code>, as a short string in its
// `time` field, so the date question needed no change to the shared rules (README, "Meeting dates").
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
// Same derivation as tests/seed.mjs.
async function derivedCode(base, label) {
  const abc = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
  const sum = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`${base}:${label}`)));
  return [...sum.slice(0, 24)].map((b) => abc[b % 62]).join('');
}
const datesCode = CODE_OK ? await derivedCode(code, 'dates') : '';

// ── the meeting ──────────────────────────────────────────────────────────────────────────────────────────
// Once the date is agreed: put it in T.en.when / T.th.when and set SHOW_JOIN to true (the link is meta.teamsUrl).
const SHOW_JOIN = false;
const MEET_DAYS = [
  {key: 'd18', iso: '2026-12-18', noteEn: 'Last day of the marking break', noteTh: 'วันสุดท้ายของช่วงหยุดตรวจข้อสอบ'},
  {key: 'd21', iso: '2026-12-21', noteEn: '', noteTh: ''},
  {key: 'j04', iso: '2027-01-04', jan: true}, {key: 'j05', iso: '2027-01-05', jan: true},
  {key: 'j06', iso: '2027-01-06', jan: true}, {key: 'j07', iso: '2027-01-07', jan: true},
  {key: 'j08', iso: '2027-01-08', jan: true},
];
const MEET_TIMES = [
  {key: 'a', en: '10:00–11:00', th: '10.00–11.00 น.'},
  {key: 'b', en: '13:30–14:30', th: '13.30–14.30 น.'},
];
const SLOTS = MEET_DAYS.flatMap((d) => MEET_TIMES.map((x) => d.key + x.key));
const NONE = 'none';
const parseMeet = (str) => Object.fromEntries(String(str || '').split(' ')
  .filter((k) => k === NONE || SLOTS.includes(k)).map((k) => [k, true]));
const packMeet = (o) => (o[NONE] ? NONE : SLOTS.filter((k) => o[k]).join(' '));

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
// Roles and duties: project document section 8.2, with each role's pre-semester tasks from Appendix A. The last two
// (news, slides) are the extra roles from the 2 Dec 2026 email to the committee.
const ROLES = [
  {key: 'pr', en: 'Publicity and registration', th: 'ประชาสัมพันธ์และรับสมัคร',
    dEn: 'Announces the activity, maintains the registration form, and tracks participant numbers',
    dTh: 'ประกาศกิจกรรม ดูแลแบบฟอร์มลงทะเบียน และติดตามจำนวนผู้เข้าร่วม',
    bEn: 'registration form with a consent notice, and the flow that sends responses to Excel',
    bTh: 'แบบฟอร์มลงทะเบียนพร้อมข้อความแจ้งความยินยอม และการส่งคำตอบเข้าไฟล์ Excel'},
  {key: 'academic', en: 'Academic and rubric', th: 'วิชาการและ Rubric',
    dEn: 'Prepares the presentation rubric and the pre- and post-participation self-assessment',
    dTh: 'จัดทำ Presentation Rubric และแบบ Self-assessment ก่อน–หลัง',
    bEn: 'self-assessment form, a rubric practice with the committee, and the vocabulary list template',
    bTh: 'แบบ Self-assessment การซักซ้อมใช้ Rubric ร่วมกัน และแม่แบบรายการคำศัพท์'},
  {key: 'media', en: 'Media Literacy', th: 'Media Literacy',
    dEn: 'Prepares guidelines for source checking and fact-checking for use in discussion',
    dTh: 'จัดทำแนวทางการตรวจสอบแหล่งข้อมูลและ Fact-checking สำหรับใช้ในวงอภิปราย',
    bEn: 'fact-checking guidelines', bTh: 'แนวทาง Fact-checking'},
  {key: 'portfolio', en: 'Portfolio', th: 'Portfolio',
    dEn: 'Prepares templates and guidelines for students to compile their work',
    dTh: 'จัดทำเทมเพลตและแนวทางการรวบรวมผลงานของนักศึกษา',
    bEn: 'Learning Portfolio template', bTh: 'เทมเพลต Learning Portfolio'},
  {key: 'eval', en: 'Evaluation and reporting', th: 'ประเมินผลและรายงาน',
    dEn: 'Satisfaction survey, data collection, and the summary report to the department',
    dTh: 'แบบประเมินความพึงพอใจ การเก็บข้อมูล และรายงานสรุปส่งสาขา',
    bEn: 'satisfaction survey', bTh: 'แบบประเมินความพึงพอใจ'},
  {key: 'news', en: 'News and data gathering', th: 'การรวบรวมข่าวและข้อมูล',
    dEn: "Finds reliable news sources and collects each session's stories and vocabulary lists for the vocabulary bank",
    dTh: 'หาแหล่งข่าวที่น่าเชื่อถือ และรวบรวมข่าวกับรายการคำศัพท์ของแต่ละครั้งเข้าคลังคำศัพท์'},
  {key: 'slides', en: 'Presentation slide preparation', th: 'การเตรียมสไลด์นำเสนอ',
    dEn: 'Prepares slide templates for hosts and student presenters',
    dTh: 'จัดทำเทมเพลตสไลด์สำหรับกรรมการประจำเดือนและนักศึกษาที่นำเสนอ'},
];

// From the project document (Thai and English editions); section numbers in brackets. Each row: [left, right].
const DOC = {
  en: [
    ['Project at a glance (1)', [
      ['Activity', 'An English news circle, student-led and flexible, with a focus on news translation and vocabulary. No set theme, but AI industry news is encouraged.'],
      ['Frequency', 'At least once a month, about 1 hour per session, starting in Semester 2/2026'],
      ['Participants', 'No more than 20 per session; students from any year or programme'],
      ['Presentations', 'Voluntary, solo or as a group. Students are encouraged to bring their own news.'],
      ['Scoring', 'No scores, no homework, and no effect on the grade in any course'],
      ['Budget', 'None, or very low'],
    ]],
    ['What the host of the month does (7.1, 7.4, 7.6)', [
      ['At least 2 weeks before', 'Set the date, time, and mode (on-site or online) and tell the Chair. Registration opens only after that.'],
      ['Before the session', 'Prepare 2–3 backup stories from reliable sources, with key vocabulary, Thai translations, and translation points worth discussing. At least one AI industry story is encouraged.'],
      ['', 'With the Chair, check the registrations and approve the headlines to be shown on the website.'],
      ['On the day', 'Run the session. The host looks after its structure and quality; it is not a lecture.'],
      ['Afterwards', 'Send the Chair the number of participants, the stories used, and the vocabulary list.'],
      ['If you are unavailable', 'Swap months with another member and tell the Chair in advance. The Chair stands in if needed.'],
    ]],
    ['Session running order (7.5)', [
      ['5 min', 'Opening: greetings, new participants, ground rules'],
      ['20 min', 'Student news: about 5–7 minutes each, including questions'],
      ['15 min', 'Translation and vocabulary: headlines and key sentences into Thai'],
      ['15 min', 'Group discussion'],
      ['5 min', "Fact-check and close: sources, vocabulary learned, next month's session"],
    ]],
    ['Expected workload (8.1)', [
      ['Hosting', 'About once each per semester; attending in other months is welcome but optional'],
      ['Meetings', 'Two per semester: this kick-off and a wrap-up at the end of the semester'],
      ['Paperwork', 'Centralised with the Chair: the schedule, the registration form, the monthly records, and the vocabulary bank'],
      ['Project chair', 'Overall coordination, announcing the schedule and opening registration, compiling records and the vocabulary bank, and standing in when the host is unavailable'],
    ]],
    ['What we aim for (9)', [
      ['Sessions', 'At least 1 per month'],
      ['Vocabulary bank', 'A vocabulary list for every session, compiled at the end of the semester'],
      ['Satisfaction', 'Mean of at least 4.00 out of 5.00'],
      ['Skills', 'Students report greater confidence in reading, speaking, and presenting (self-assessment before and after)'],
      ['Rubric', 'For developmental feedback only, never for scores'],
    ]],
  ],
  th: [
    ['ข้อมูลโครงการโดยย่อ (ข้อ 1)', [
      ['ลักษณะกิจกรรม', 'วงคุยข่าวภาษาอังกฤษ ลักษณะ Student-led and Flexible Learning เน้นการแปลข่าวและคำศัพท์ ไม่กำหนด Theme ล่วงหน้า แต่สนับสนุนข่าวเกี่ยวกับอุตสาหกรรม AI'],
      ['ความถี่', 'อย่างน้อยเดือนละ 1 ครั้ง ครั้งละประมาณ 1 ชั่วโมง เริ่มภาคการศึกษาที่ 2/2569'],
      ['ผู้เข้าร่วม', 'ไม่เกิน 20 คนต่อครั้ง นักศึกษาทุกชั้นปีและทุกสาขา'],
      ['การนำเสนอ', 'เป็นความสมัครใจ นำเสนอเดี่ยวหรือเป็นกลุ่มก็ได้ และสนับสนุนให้นักศึกษานำข่าวมาเอง'],
      ['การให้คะแนน', 'ไม่มีคะแนน ไม่มีการบ้าน และไม่มีผลต่อเกรดในรายวิชาใด'],
      ['งบประมาณ', 'ไม่ใช้งบประมาณ หรือใช้ในระดับต่ำมาก'],
    ]],
    ['หน้าที่ของกรรมการประจำเดือน (ข้อ 7.1, 7.4, 7.6)', [
      ['อย่างน้อย 2 สัปดาห์ก่อนวันจัด', 'กำหนดวัน เวลา และรูปแบบการจัด (On-site หรือ Online) และแจ้งประธานโครงการ นักศึกษาลงทะเบียนได้หลังจากประกาศวันเวลาแล้วเท่านั้น'],
      ['ก่อนจัดกิจกรรม', 'เตรียมข่าวสำรอง 2–3 ข่าวจากแหล่งข่าวที่เชื่อถือได้ พร้อมคำศัพท์สำคัญ คำแปลภาษาไทย และประเด็นการแปลที่ชวนคุย สนับสนุนให้มีข่าวเกี่ยวกับอุตสาหกรรม AI อย่างน้อย 1 ข่าว'],
      ['', 'ตรวจสอบคำตอบการลงทะเบียนร่วมกับประธาน และอนุมัติหัวข้อข่าวที่จะแสดงบนเว็บไซต์'],
      ['วันจัดกิจกรรม', 'ดำเนินวงและดูแลกรอบและคุณภาพ ไม่ใช่การสอนบรรยาย'],
      ['หลังจัดกิจกรรม', 'ส่งจำนวนผู้เข้าร่วม ข่าวที่ใช้ และรายการคำศัพท์ให้ประธาน'],
      ['หากติดภารกิจ', 'สลับเดือนกับกรรมการท่านอื่นได้โดยแจ้งประธานล่วงหน้า และประธานเป็นผู้สำรอง'],
    ]],
    ['ลำดับกิจกรรมในแต่ละครั้ง (ข้อ 7.5)', [
      ['5 นาที', 'เปิดวง: ทักทาย แนะนำผู้เข้าร่วมใหม่ และทบทวนข้อตกลงของวง'],
      ['20 นาที', 'ข่าวจากนักศึกษา: ครั้งละประมาณ 5–7 นาที รวมช่วงถาม–ตอบ'],
      ['15 นาที', 'แปลข่าวและคำศัพท์: แปลพาดหัวและประโยคสำคัญเป็นภาษาไทย'],
      ['15 นาที', 'อภิปรายร่วม'],
      ['5 นาที', 'ตรวจสอบข้อมูลและปิดวง: แหล่งที่มา คำศัพท์ที่ได้ และกำหนดการเดือนถัดไป'],
    ]],
    ['ภาระงานโดยประมาณ (ข้อ 8.1)', [
      ['กรรมการประจำเดือน', 'ประมาณท่านละ 1 ครั้งต่อภาคการศึกษา เดือนอื่นเข้าร่วมได้ตามความสะดวก ไม่บังคับ'],
      ['การประชุม', '2 ครั้งต่อภาคการศึกษา คือประชุมเริ่มโครงการครั้งนี้ และประชุมสรุปผลปลายภาคการศึกษา'],
      ['งานเอกสาร', 'รวมศูนย์ที่ประธาน ได้แก่ การประกาศกำหนดการ แบบฟอร์มลงทะเบียน และการรวบรวมข้อมูลและคลังคำศัพท์รายเดือน'],
      ['ประธานโครงการ', 'ประสานงานภาพรวม ประกาศกำหนดการและเปิดลงทะเบียน รวบรวมข้อมูลและคลังคำศัพท์ และเป็นผู้สำรองเมื่อกรรมการประจำเดือนติดภารกิจ'],
    ]],
    ['ตัวชี้วัดความสำเร็จ (ข้อ 9)', [
      ['การจัดกิจกรรม', 'จัดได้อย่างน้อย 1 ครั้งต่อเดือน'],
      ['คลังคำศัพท์', 'มีรายการคำศัพท์ทุกครั้ง และรวมเป็นคลังคำศัพท์เมื่อสิ้นภาคการศึกษา'],
      ['ความพึงพอใจ', 'ค่าเฉลี่ยไม่น้อยกว่า 4.00 จาก 5.00'],
      ['ทักษะ', 'นักศึกษามีความมั่นใจในการอ่าน พูด และนำเสนอเพิ่มขึ้น (Self-assessment ก่อน–หลัง)'],
      ['Rubric', 'ใช้เพื่อให้ข้อมูลป้อนกลับเชิงพัฒนาเท่านั้น ไม่ใช่การให้คะแนน'],
    ]],
  ],
};

const T = {
  en: {
    other: 'ไทย', kicker: 'World News & Views · Committee', title: 'Kick-off meeting',
    when: 'New date to be agreed · Microsoft Teams', join: 'Join on Teams',
    lead: "Our 14 December meeting has been postponed, so we need a new date. Please mark every time that works for you in question 2, by 12:00 on Thursday 17 December. If you have filled in this page before, your month, times, and roles are still saved, so only the date question is new.",
    agendaTitle: 'On the agenda',
    agenda: [
      ['Host of the month', 'One member hosts each month, January–May 2027. Each of us hosts once.'],
      ['Roles and duties', 'Besides hosting, each member takes at least two roles.'],
      ['Anything else', "Questions or points you'd like to raise."],
    ],
    formatTitle: 'A session at a glance',
    format: [
      'About 1 hour, on-site or online: the host decides',
      'Students present their own news first',
      'The host keeps 2–3 backup stories with vocabulary, in case no student brings news',
      'Then translation and vocabulary, group discussion, and a short fact-check',
      'No more than 20 students, no scores, no homework',
    ],
    moreLink: 'More from the project document, at the bottom of this page ↓',
    docTitle: 'From the project document', docHint: 'The points that matter for your choices. Section numbers are in brackets.',
    semester: 'Semester 2/2569: classes 11 Jan – 9 May 2027 · midterms 1–5 Mar · finals 10–19 May',
    yourTitle: 'Your choices',
    whoQ: 'Who are you?', whoHint: 'Choose your name. This device will remember it.',
    chair: 'Chair', answered: 'answered',
    pickFirst: 'Choose your name above to start.',
    meetQ: 'When can you meet?', meetHint: 'About 1 hour, online. Mark every time that works for you, not just the best one.',
    janTitle: 'Fallback: 4–8 January', janHint: 'The week before classes start. We would use it only if neither December day works, but please mark these too.',
    meetOut: 'Not offered: 22–23 December (department outing), 24–25 December (Christmas), and 28 December – 1 January (days off).',
    meetNone: 'None of these work for me', meetNoneHint: 'Please suggest another time in question 6.',
    meetNeeded: 'meeting date needed', choicesNeeded: 'month and roles needed',
    sumMeet: 'Kick-off meeting date', colDay: 'Day', best: 'Best so far', meetCount: (n, k) => `${n} of ${k}`,
    meetAnswered: (n, k) => `${n} of ${k} members have marked their times.`, noneOf: 'None of these work for',
    hostQ: 'Host of the month', firstQ: 'The month you would like to host', secondQ: 'Second choice',
    takenFirst: '1st choice of', takenSecond: '2nd choice of',
    timeQ: 'Day and time',
    timeHint: "For your host month: what suits your Semester 2 timetable? If you don't have the timetable yet, come back and fill this in later. Hosts tell the Chair at least 2 weeks before their session.",
    daysQ: 'Days that usually work', timeLabel: 'Time', timePh: 'e.g. 13:30–14:30',
    dateLabel: 'A specific date, if you already have one (optional)', formatQ: 'Format',
    rolesQ: 'Roles and duties', rolesHint: 'Choose at least two, besides hosting.', before: 'Before the semester', alsoRole: 'Also chosen by',
    noteQ: 'Anything to raise at the meeting? (optional)',
    save: 'Save my answers', saving: 'Saving…', saved: (t) => `Saved at ${t}.`,
    slow: 'Still saving… check your internet connection and keep this tab open.',
    failed: 'Could not save. Please try again.',
    unsaved: 'Unsaved changes.',
    missing: 'Still to choose:',
    miss: {meet: 'meeting date', first: 'host month', second: 'second choice', time: 'day or time', format: 'format', roles: 'two roles'},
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
    when: 'อยู่ระหว่างนัดวันใหม่ · Microsoft Teams', join: 'เข้าประชุมผ่าน Teams',
    lead: 'การประชุมวันที่ 14 ธันวาคมเลื่อนออกไป จึงขอนัดวันใหม่ค่ะ รบกวนเลือกทุกช่วงเวลาที่ท่านสะดวกในข้อ 2 ภายในวันพฤหัสบดีที่ 17 ธันวาคม เวลา 12.00 น. หากเคยกรอกหน้านี้แล้ว เดือน เวลา และบทบาทที่เลือกไว้ยังอยู่ครบ มีเพียงคำถามเรื่องวันประชุมที่เพิ่มเข้ามาค่ะ',
    agendaTitle: 'วาระการประชุม',
    agenda: [
      ['กรรมการประจำเดือน', 'เดือนละ 1 ท่าน มกราคม–พฤษภาคม 2570 ท่านละ 1 ครั้ง'],
      ['บทบาทและหน้าที่', 'นอกจากการเป็นกรรมการประจำเดือนแล้ว แต่ละท่านเลือกอย่างน้อย 2 บทบาท'],
      ['เรื่องอื่น ๆ', 'คำถามหรือประเด็นที่ต้องการหารือ'],
    ],
    formatTitle: 'รูปแบบกิจกรรมโดยย่อ',
    format: [
      'ประมาณ 1 ชั่วโมง แบบ on-site หรือ online ตามที่กรรมการประจำเดือนสะดวก',
      'เริ่มจากข่าวที่นักศึกษานำมาเสนอ',
      'กรรมการประจำเดือนเตรียมข่าวสำรอง 2–3 ข่าวพร้อมคำศัพท์ ไว้กรณีไม่มีนักศึกษานำข่าวมา',
      'ต่อด้วยการแปลและคำศัพท์ การอภิปรายกลุ่ม และการตรวจสอบข้อเท็จจริงสั้น ๆ',
      'นักศึกษาไม่เกิน 20 คน ไม่มีคะแนน ไม่มีการบ้าน',
    ],
    moreLink: 'รายละเอียดเพิ่มเติมจากเอกสารโครงการ อยู่ด้านล่างของหน้านี้ ↓',
    docTitle: 'จากเอกสารโครงการ', docHint: 'ส่วนที่เกี่ยวข้องกับตัวเลือกของท่าน เลขข้ออยู่ในวงเล็บ',
    semester: 'ภาคเรียนที่ 2/2569: เปิดเรียน 11 ม.ค. – 9 พ.ค. 2570 · สอบกลางภาค 1–5 มี.ค. · สอบปลายภาค 10–19 พ.ค.',
    yourTitle: 'ตัวเลือกของท่าน',
    whoQ: 'ท่านคือใคร', whoHint: 'เลือกชื่อของท่าน อุปกรณ์นี้จะจำไว้ให้',
    chair: 'ประธาน', answered: 'ตอบแล้ว',
    pickFirst: 'เลือกชื่อของท่านด้านบนเพื่อเริ่มกรอก',
    meetQ: 'ท่านสะดวกประชุมเมื่อใด', meetHint: 'ประมาณ 1 ชั่วโมง แบบออนไลน์ เลือกทุกช่วงเวลาที่สะดวก ไม่เฉพาะช่วงที่สะดวกที่สุด',
    janTitle: 'สำรอง: 4–8 มกราคม', janHint: 'สัปดาห์ก่อนเปิดเรียน จะใช้เฉพาะกรณีที่วันในเดือนธันวาคมไม่ลงตัว แต่รบกวนเลือกไว้ด้วยค่ะ',
    meetOut: 'วันที่ไม่ได้เสนอ: 22–23 ธ.ค. (กิจกรรมนอกสถานที่ของสาขา) 24–25 ธ.ค. (คริสต์มาส) และ 28 ธ.ค. – 1 ม.ค. (วันหยุด)',
    meetNone: 'ไม่สะดวกทุกช่วงเวลาข้างต้น', meetNoneHint: 'รบกวนเสนอวันและเวลาอื่นในข้อ 6',
    meetNeeded: 'ยังไม่ได้เลือกวันประชุม', choicesNeeded: 'ยังไม่ได้เลือกเดือนและบทบาท',
    sumMeet: 'วันประชุมเริ่มโครงการ', colDay: 'วัน', best: 'ตรงกันมากที่สุดขณะนี้', meetCount: (n, k) => `${n} จาก ${k}`,
    meetAnswered: (n, k) => `เลือกวันประชุมแล้ว ${n} จาก ${k} ท่าน`, noneOf: 'ไม่สะดวกทุกช่วงเวลา',
    hostQ: 'กรรมการประจำเดือน', firstQ: 'เดือนที่ต้องการเป็นกรรมการประจำเดือน', secondQ: 'เดือนสำรอง',
    takenFirst: 'เดือนที่เลือกของ', takenSecond: 'เดือนสำรองของ',
    timeQ: 'วันและเวลา',
    timeHint: 'ในเดือนที่ท่านเป็นกรรมการประจำเดือน วันและเวลาใดสะดวกตามตารางสอนภาคเรียนที่ 2 หากยังไม่ทราบตารางสอน กลับมากรอกภายหลังได้ โดยแจ้งประธานอย่างน้อย 2 สัปดาห์ก่อนวันจัด',
    daysQ: 'วันที่มักสะดวก', timeLabel: 'เวลา', timePh: 'เช่น 13.30–14.30 น.',
    dateLabel: 'วันที่ที่ต้องการ หากมีแล้ว (ไม่บังคับ)', formatQ: 'รูปแบบ',
    rolesQ: 'บทบาทและหน้าที่', before: 'ก่อนเปิดภาคการศึกษา', rolesHint: 'เลือกอย่างน้อย 2 บทบาท นอกเหนือจากการเป็นกรรมการประจำเดือน', alsoRole: 'ผู้เลือกแล้ว',
    noteQ: 'ประเด็นที่ต้องการหารือในที่ประชุม (ไม่บังคับ)',
    save: 'บันทึกคำตอบ', saving: 'กำลังบันทึก…', saved: (t) => `บันทึกแล้ว ${t} น.`,
    slow: 'ยังบันทึกไม่เสร็จ กรุณาตรวจสอบอินเทอร์เน็ตและเปิดหน้านี้ไว้',
    failed: 'บันทึกไม่สำเร็จ กรุณาลองอีกครั้ง',
    unsaved: 'มีการแก้ไขที่ยังไม่ได้บันทึก',
    missing: 'ยังไม่ได้เลือก:',
    miss: {meet: 'วันประชุม', first: 'เดือนที่เลือก', second: 'เดือนสำรอง', time: 'วันหรือเวลา', format: 'รูปแบบ', roles: 'บทบาท 2 บทบาท'},
    complete: 'ครบแล้ว ขอบคุณค่ะ', ready: 'เลือกครบแล้ว กดบันทึกได้เลยค่ะ',
    switchAway: 'มีการแก้ไขที่ยังไม่ได้บันทึก ต้องการเปลี่ยนชื่อและทิ้งการแก้ไขหรือไม่',
    sumTitle: 'ตัวเลือกของกรรมการทุกท่าน', live: 'อัปเดตทันที',
    responded: (n, t) => `ตอบแล้ว ${n} จาก ${t} ท่าน`,
    hostTable: 'กรรมการประจำเดือน', colMonth: 'เดือน', col1: 'เดือนที่เลือก', col2: 'เดือนสำรอง', colPlan: 'ข้อเสนอ',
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
let dates = {};
let me = null;
let form = blank();
let dirty = false;
let edits = 0;
let saveState = ''; // '' | saving | slow | saved | failed
let savedAt = 0;

function blank() {
  return {first: '', second: '', days: {}, time: '', date: '', format: '', roles: {}, note: '', meet: {}};
}
function fromResp(id) {
  const r = resp[id] || {};
  return {
    first: r.first || '', second: r.second || '', days: {...(r.days || {})}, time: r.time || '',
    date: r.date || '', format: r.format || '', roles: {...(r.roles || {})}, note: r.note || '', meet: parseMeet(dates[id]?.time),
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
  if (!packMeet(f.meet)) miss.push('meet');
  if (!f.first) miss.push('first');
  if (!f.second) miss.push('second');
  if (!Object.values(f.days).some(Boolean) && !f.time.trim() && !f.date) miss.push('time');
  if (!f.format) miss.push('format');
  if (chosenRoles(f) < 2) miss.push('roles');
  return miss;
}
const isAnswered = (id) => Object.keys(resp[id] || {}).some((k) => k !== 'at');
const hasDates = (id) => !!packMeet(parseMeet(dates[id]?.time));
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
    refresh(firstLoad);
  }, () => { clearTimeout(loadTimer); phase = 'offline'; render(); });
  onValue(ref(db, `wnvMeet/${datesCode}/resp`), (snap) => {
    dates = snap.val() || {};
    if (phase === 'ok') refresh(false);
  }, (e) => console.error(e));
}
function refresh(firstLoad) {
  const busy = dirty || document.activeElement?.closest?.('#form');
  if (me && !busy) form = fromResp(me);
  if (firstLoad) { render(); return; }
  renderWho();
  if (busy) updateHints(); else renderForm();
  renderSummary();
}
// Same content, whatever the order of the keys (the database returns them sorted).
const canon = (o) => JSON.stringify(Object.entries(o).filter(([k]) => k !== 'at')
  .map(([k, v]) => [k, v && typeof v === 'object' ? Object.keys(v).sort() : v]).sort((x, y) => (x[0] < y[0] ? -1 : 1)));

async function save() {
  if (!me || saveState === 'saving' || saveState === 'slow') return;
  const f = form;
  const r = {};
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
    // Write only what changed: the host suggestion breaks ties by who answered first, so an untouched answer keeps its time.
    const meet = packMeet(f.meet);
    const writes = [];
    if (meet !== packMeet(parseMeet(dates[who]?.time))) {
      writes.push(set(ref(db, `wnvMeet/${datesCode}/resp/${who}`), meet ? {at: serverTimestamp(), time: meet} : null));
    }
    if (canon(r) !== canon(resp[who] || {})) {
      writes.push(set(ref(db, `wnvMeet/${code}/resp/${who}`), {...r, at: serverTimestamp()}));
    }
    await Promise.all(writes);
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
  if (SHOW_JOIN && url && url.startsWith('https://teams.microsoft.com/')) {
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
      h('div', {class: 'semester', text: t().semester}),
      h('p', {class: 'fine'}, h('a', {href: '#', onclick: (e) => {
        e.preventDefault(); // the link's #k=... must stay in the address bar
        document.getElementById('doc').scrollIntoView({behavior: 'smooth'});
      }}, t().moreLink))),
    h('section', {class: 'card', id: 'mine'},
      h('h2', {text: t().yourTitle}),
      h('div', {id: 'who'}),
      h('div', {id: 'form'})),
    h('section', {class: 'card', id: 'summary'}),
    h('section', {class: 'card', id: 'doc'},
      h('h2', {text: t().docTitle}),
      h('p', {class: 'hint', text: t().docHint}),
      DOC[lang].map(([title, rows], i) => h('details', {class: 'doc', open: i === 1},
        h('summary', {text: title}),
        h('dl', null, rows.map(([a, b]) => h('div', null, h('dt', {text: a}), h('dd', {text: b}))))))),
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
            hasDates(id) || isAnswered(id)
              ? h('span', {class: 'desc'}, hasDates(id) && isAnswered(id)
                ? h('span', {class: 'tag done', text: '✓ ' + t().answered})
                : h('span', {class: 'tag todo', text: isAnswered(id) ? t().meetNeeded : t().choicesNeeded}))
              : null))))),
  );
}

function chooseMe(id) {
  if (id === me) return;
  if (dirty && !confirm(t().switchAway)) { renderWho(); return; }
  me = id;
  store.set(`wnv-me:${code}`, id);
  form = fromResp(id);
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

const dayLabel = (d) => new Date(`${d.iso}T12:00:00`).toLocaleDateString(lang === 'th' ? 'th-TH' : 'en-GB',
  {weekday: 'long', day: 'numeric', month: 'long'});
function meetGrid(days) {
  return h('div', {class: 'slots'}, days.map((d) => h('div', {class: 'slot-row', role: 'group', 'aria-label': dayLabel(d)},
    h('div', {class: 'slot-day'}, dayLabel(d), pick(d, 'note') ? h('small', {text: pick(d, 'note')}) : null),
    h('div', {class: 'chips'}, MEET_TIMES.map((x) => h('label', {class: 'opt chip'},
      h('input', {type: 'checkbox', 'data-slot': d.key + x.key, checked: !!form.meet[d.key + x.key], onchange: (e) => {
        form.meet[d.key + x.key] = e.target.checked;
        if (e.target.checked && form.meet[NONE]) {
          form.meet[NONE] = false;
          document.querySelector(`[data-slot="${NONE}"]`).checked = false;
        }
        touched();
      }}),
      h('span', {class: 'box'}, h('span', {class: 'name', text: lang === 'th' ? x.th : x.en}))))))));
}

function renderForm(focusName) {
  const box = document.getElementById('form');
  if (!box) return;
  if (!me) { box.replaceChildren(h('p', {class: 'hint', text: t().pickFirst})); return; }
  const f = form;
  const month = MONTHS.find((m) => m.key === f.first);
  box.replaceChildren(
    h('fieldset', {class: 'step', id: 'meet'},
      h('legend', null, h('span', {class: 'num', text: '2'}), t().meetQ),
      h('p', {class: 'hint', text: t().meetHint}),
      meetGrid(MEET_DAYS.filter((d) => !d.jan)),
      h('p', {class: 'sub', text: t().janTitle}),
      h('p', {class: 'hint', text: t().janHint}),
      meetGrid(MEET_DAYS.filter((d) => d.jan)),
      h('label', {class: 'opt none-opt'},
        h('input', {type: 'checkbox', 'data-slot': NONE, checked: !!f.meet[NONE], onchange: (e) => {
          f.meet = e.target.checked ? {[NONE]: true} : {};
          if (e.target.checked) document.querySelectorAll('#meet .slots input').forEach((x) => { x.checked = false; });
          touched();
        }}),
        h('span', {class: 'box'}, h('span', {class: 'name', text: t().meetNone}), h('span', {class: 'desc', text: t().meetNoneHint}))),
      h('p', {class: 'fine', text: t().meetOut})),
    h('fieldset', {class: 'step'},
      h('legend', null, h('span', {class: 'num', text: '3'}), t().hostQ),
      h('p', {class: 'sub', text: t().firstQ}),
      monthGrid('first', f.first, ''),
      h('p', {class: 'sub', text: t().secondQ}),
      monthGrid('second', f.second, f.first)),
    h('fieldset', {class: 'step'},
      h('legend', null, h('span', {class: 'num', text: '4'}), t().timeQ),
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
      h('legend', null, h('span', {class: 'num', text: '5'}), t().rolesQ),
      h('p', {class: 'hint', text: t().rolesHint}),
      h('div', {class: 'choices roles'},
        ROLES.map((r) => h('label', {class: 'opt'},
          h('input', {type: 'checkbox', checked: !!f.roles[r.key], onchange: (e) => { f.roles[r.key] = e.target.checked; touched(); }}),
          h('span', {class: 'box'},
            h('span', {class: 'name', text: lang === 'th' ? r.th : r.en}),
            h('span', {class: 'desc', text: pick(r, 'd')}),
            r.bEn ? h('span', {class: 'desc'}, h('b', {text: t().before + ': '}), pick(r, 'b')) : null,
            h('span', {class: 'others', 'data-role-hint': r.key, text: roleHint(r.key)})))))),
    h('div', {class: 'step'},
      h('label', {class: 'step-title', for: 'f-note'}, h('span', {class: 'num', text: '6'}), t().noteQ),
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

  const dated = ids.filter(hasDates);
  const can = Object.fromEntries(SLOTS.map((k) => [k, dated.filter((id) => parseMeet(dates[id].time)[k])]));
  const top = Math.max(0, ...SLOTS.map((k) => can[k].length));
  const bestSlot = top ? SLOTS.find((k) => can[k].length === top) : ''; // a tie goes to the earliest date
  const cant = dated.filter((id) => parseMeet(dates[id].time)[NONE]).map((id) => nameOf(id, true));
  // January days nobody has marked are left out, to keep the table short.
  const shownDays = MEET_DAYS.filter((d) => !d.jan || MEET_TIMES.some((x) => can[d.key + x.key].length));
  const meetRows = shownDays.map((d) => h('tr', null,
    h('td', {class: 'mon', 'data-label': t().colDay, text: dateLabel(d.iso)}),
    MEET_TIMES.map((x) => {
      const who = can[d.key + x.key];
      return h('td', {'data-label': lang === 'th' ? x.th : x.en, class: d.key + x.key === bestSlot ? 'best' : ''},
        who.length
          ? [h('span', {class: 'plan-name', text: t().meetCount(who.length, dated.length)}),
            d.key + x.key === bestSlot ? h('span', {class: 'tag done', text: t().best}) : null,
            h('span', {class: 'plan-meta', text: who.map((id) => nameOf(id, true)).join(', ')})]
          : h('span', {class: 'muted', text: '–'}));
    })));

  const notes = ids.filter((id) => resp[id]?.note).map((id) => h('li', null, h('b', {text: nameOf(id, true) + ': '}), resp[id].note));

  box.replaceChildren(...[
    h('div', {class: 'sum-head'}, h('h2', {text: t().sumTitle}), h('span', {class: 'live', text: t().live})),
    h('p', {class: 'muted', style: 'margin:0', text: t().responded(n, ids.length)}),
    h('div', {class: 'progress'}, ids.map((id) => h('span', {class: 'pill' + (isAnswered(id) ? ' yes' : '')}, (isAnswered(id) ? '✓ ' : '') + nameOf(id, true)))),
    h('h3', {class: 'step-title', style: 'margin-top:22px', text: t().sumMeet}),
    h('p', {class: 'hint', style: 'margin:0', text: t().meetAnswered(dated.length, ids.length)}),
    dated.length
      ? h('table', {class: 'table'},
        h('thead', null, h('tr', null, [t().colDay, ...MEET_TIMES.map((x) => (lang === 'th' ? x.th : x.en))].map((c) => h('th', {text: c})))),
        h('tbody', null, meetRows))
      : null,
    cant.length ? h('p', {class: 'fine'}, `${t().noneOf}: ${cant.join(', ')}`) : null,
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
  ].filter(Boolean));
}

document.getElementById('lang').addEventListener('click', () => {
  lang = lang === 'th' ? 'en' : 'th';
  store.set('wnv-lang', lang);
  render();
});
window.addEventListener('hashchange', () => location.reload());
window.addEventListener('beforeunload', (e) => { if (dirty) { e.preventDefault(); e.returnValue = ''; } });
render();

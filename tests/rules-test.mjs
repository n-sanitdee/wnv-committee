// Security-rules checks for wnvMeet/ against the class wall's local emulator (it loads the merged rules file).
//   cd ../ge5072-class-wall && sh scripts/emulators.sh     (another terminal)
//   node tests/rules-test.mjs
import {initializeApp} from 'firebase/app';
import {connectDatabaseEmulator, get, getDatabase, goOffline, ref, remove, serverTimestamp, set, update} from 'firebase/database';

const db = getDatabase(initializeApp({apiKey: 'demo-key', projectId: 'demo-classwall',
  databaseURL: 'http://127.0.0.1:9010/?ns=demo-classwall-default-rtdb'}));
connectDatabaseEmulator(db, '127.0.0.1', 9010);

let pass = 0;
let fail = 0;
const check = (label, ok) => { console.log(`${ok ? 'PASS' : 'FAIL'}  ${label}`); ok ? pass++ : fail++; };
const outcome = async (p) => { try { await p; return 'ok'; } catch (e) { return String(e.code || e.message || e); } };
const allowed = async (label, p) => check(label, (await outcome(p)) === 'ok');
const denied = async (label, p) => { const o = await outcome(p); check(label, o !== 'ok'); };

const code = 'Rt' + Math.random().toString(36).slice(2, 12).padEnd(10, 'x') + 'TESTtest1234';
const base = `wnvMeet/${code}`;
const meta = {title: 'Test', teamsUrl: 'https://teams.microsoft.com/meet/1?p=x',
  members: {m1: {en: 'A', th: 'ก', enShort: 'A', thShort: 'ก', chair: true}, m2: {en: 'B', th: 'ข'}}};
check('test code has the right shape', /^[A-Za-z0-9]{24}$/.test(code));

// meta
await denied('meta under a short code is refused', set(ref(db, 'wnvMeet/short/meta'), meta));
await denied('meta with a non-Teams link is refused', set(ref(db, `${base}/meta`), {...meta, teamsUrl: 'https://evil.example/'}));
await denied('meta with an unknown member field is refused', set(ref(db, `${base}/meta`), {...meta, members: {m1: {en: 'A', th: 'ก', x: 1}}}));
await denied('meta with a bad member key is refused', set(ref(db, `${base}/meta`), {...meta, members: {boss: {en: 'A', th: 'ก'}}}));
await allowed('valid meta is written', set(ref(db, `${base}/meta`), meta));
await denied('unknown top-level node under a meeting is refused', set(ref(db, `${base}/junk`), 1));

// reads
await denied('the list of meetings (wnvMeet/) cannot be read', get(ref(db, 'wnvMeet')));
await allowed('a meeting can be read with its code', get(ref(db, base)));
await denied('Hakoot games root stays closed', get(ref(db, 'games')));

// responses
const good = {at: serverTimestamp(), first: 'jan', second: 'mar', days: {mon: true, wed: true}, time: '13:30–14:30',
  date: '2027-01-20', format: 'onsite', roles: {news: true, media: true}, note: 'Hello\nthere'};
await allowed('a full answer from a listed member is saved', set(ref(db, `${base}/resp/m1`), good));
await allowed('a partial answer (month only) is saved', set(ref(db, `${base}/resp/m2`), {at: serverTimestamp(), first: 'feb'}));
await allowed('a member changes an answer', update(ref(db, `${base}/resp/m2`), {at: serverTimestamp(), first: 'may'}));
await denied('an answer for someone not in the list is refused', set(ref(db, `${base}/resp/m7`), good));
await denied('an answer without a server time is refused', set(ref(db, `${base}/resp/m1`), {...good, at: 5}));
await denied('an unknown month is refused', set(ref(db, `${base}/resp/m1`), {...good, first: 'jun'}));
await denied('second choice equal to the first is refused', set(ref(db, `${base}/resp/m1`), {...good, second: 'jan'}));
await denied('an unknown day is refused', set(ref(db, `${base}/resp/m1`), {...good, days: {sun: true}}));
await denied('an unknown role is refused', set(ref(db, `${base}/resp/m1`), {...good, roles: {boss: true}}));
await denied('a date outside Jan–May 2027 is refused', set(ref(db, `${base}/resp/m1`), {...good, date: '2026-12-20'}));
await denied('an unknown format is refused', set(ref(db, `${base}/resp/m1`), {...good, format: 'hybrid'}));
await denied('a note over 2000 characters is refused', set(ref(db, `${base}/resp/m1`), {...good, note: 'x'.repeat(2001)}));
await denied('an extra field is refused', set(ref(db, `${base}/resp/m1`), {...good, extra: 1}));
const back = (await get(ref(db, `${base}/resp/m1`))).val();
check('the saved answer reads back intact', back?.first === 'jan' && back?.roles?.media === true && back?.note === 'Hello\nthere');
await allowed('an answer can be cleared', remove(ref(db, `${base}/resp/m2`)));

// clean up
await allowed('answers can be removed (cleanup)', remove(ref(db, `${base}/resp/m1`)));
await allowed('meta can be removed (cleanup)', remove(ref(db, `${base}/meta`)));

console.log(`\n${pass} passed, ${fail} failed`);
goOffline(db);
process.exit(fail ? 1 : 0);

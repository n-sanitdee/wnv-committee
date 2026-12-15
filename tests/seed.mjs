// Write the meeting's meta (title, Teams link, member names) from meeting.local.json (not in git), and the meta of the
// meeting-date node, whose code is derived from the meeting's code (same derivation as app.js).
// --dates-only leaves the meeting's own meta alone.
//   node tests/seed.mjs            -> local emulator (class wall's, port 9010), using a throw-away code
//   node tests/seed.mjs --live     -> the real database, using the code in meeting.local.json
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {initializeApp} from 'firebase/app';
import {connectDatabaseEmulator, getDatabase, goOffline, ref, set} from 'firebase/database';

const live = process.argv.includes('--live');
const local = JSON.parse(readFileSync(new URL('../meeting.local.json', import.meta.url), 'utf8'));
const code = live ? local.code : (process.argv.find((a) => /^[A-Za-z0-9]{24}$/.test(a)) || 'EmuTestCode0000000000001');
const config = live
  ? {apiKey: 'AIzaSyByVi2sCLbz9FF8561o9d8bUxaXfpoKi0A', projectId: 'ge5072-live-quiz',
    databaseURL: 'https://ge5072-live-quiz-default-rtdb.asia-southeast1.firebasedatabase.app'}
  : {apiKey: 'demo-key', projectId: 'demo-classwall', databaseURL: 'http://127.0.0.1:9010/?ns=demo-classwall-default-rtdb'};
const db = getDatabase(initializeApp(config));
if (!live) connectDatabaseEmulator(db, '127.0.0.1', 9010);
const abc = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
const datesCode = [...createHash('sha256').update(`${code}:dates`).digest().subarray(0, 24)].map((b) => abc[b % 62]).join('');
if (!process.argv.includes('--dates-only')) await set(ref(db, `wnvMeet/${code}/meta`), local.meta);
await set(ref(db, `wnvMeet/${datesCode}/meta`), {title: 'Kick-off meeting dates', members: local.meta.members});
console.log('meta written', live ? '(live)' : '(emulator)', code.slice(0, 4) + '…');
goOffline(db);
process.exit(0);

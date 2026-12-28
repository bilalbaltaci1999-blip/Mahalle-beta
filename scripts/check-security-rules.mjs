import fs from 'node:fs';

const rules = fs.readFileSync('firestore.rules', 'utf8');
const firebase = fs.readFileSync('src/firebase.ts', 'utf8');
const app = fs.readFileSync('src/App.tsx', 'utf8');
function assert(condition, message) {
  if (!condition) throw new Error(`Security contract failed: ${message}`);
}
const playerBlock = rules.match(/match \/players\/\{playerId\} \{([\s\S]*?)\n    match \/playerGifts/)?.[1] ?? '';
const createBlock = playerBlock.split('allow update:')[0];
const ownerUpdate = playerBlock.match(/resource\.data\.ownerUid == request\.auth\.uid[\s\S]*?affected\(\)\.hasOnly\(\[([\s\S]*?)\]\)/)?.[1] ?? '';
for (const [needle, label] of [
  ['incoming().level == 1', 'level baseline'],
  ['incoming().money == 0', 'money baseline'],
  ['incoming().bankBalance == 0', 'bank baseline'],
  ["incoming().activeBikeId == 'default'", 'bike baseline'],
  ['incoming().ownedBikeCount == 1', 'bike count baseline'],
]) assert(createBlock.includes(needle), `new profile ${label}`);
for (const field of ["'level'", "'money'", "'bankBalance'", "'activeBikeId'", "'ownedBikeCount'"]) {
  assert(!ownerUpdate.includes(field), `owner update must not include ${field}`);
}
const syncFunction = firebase.split('export async function syncPlayerProfileToCloud(')[1]?.split('export async function fetchMyPlayerProfile(')[0] ?? '';
assert(syncFunction.includes('playerName: cleanName'), 'name metadata sync');
assert(!/\b(level|money|bankBalance|activeBikeId|ownedBikeCount)\s*:/.test(syncFunction), 'no economy fields in cloud sync');
assert(!/level: latest\.level|money: latest\.money|bankBalance: latest\.bankBalance/.test(app), 'app must not send economy fields');
console.log('Security contract OK: client profile sync is metadata-only; economy fields are protected.');

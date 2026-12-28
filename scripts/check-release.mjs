import fs from 'node:fs';

const changelog = fs.readFileSync('src/game/changelog.ts', 'utf8');
const manifest = JSON.parse(fs.readFileSync('public/version.json', 'utf8'));
const packageJson = JSON.parse(fs.readFileSync('package.json', 'utf8'));
const appVersion = changelog.match(/APP_VERSION\s*=\s*'([^']+)'/)?.[1];
const releaseSection = changelog.split('export const CHANGELOG_RELEASES: ChangelogRelease[] = [')[1];
if (!appVersion || !releaseSection) throw new Error('APP_VERSION or CHANGELOG_RELEASES is missing.');
const versions = [...releaseSection.matchAll(/version: '([^']+)'/g)].map((m) => m[1]);
const firstBlock = releaseSection.split(/\n  },\n  \{/)[0];
const title = firstBlock.match(/title: '((?:\\'|[^'])*)'/)?.[1]?.replace(/\\'/g, "'");
const summary = firstBlock.match(/summary:\s*\n\s*'([\s\S]*?)',\s*highlights:/)?.[1]?.replace(/\s+/g, ' ').trim();
const semver = /^\d+\.\d+\.\d+$/;
if (!semver.test(appVersion) || !semver.test(manifest.version)) throw new Error('Release versions must use MAJOR.MINOR.PATCH.');
if (appVersion !== manifest.version || appVersion !== versions[0] || appVersion !== packageJson.version) {
  throw new Error(`Version mismatch: APP_VERSION=${appVersion}, first changelog=${versions[0]}, public/version.json=${manifest.version}, package.json=${packageJson.version}`);
}
if (title !== manifest.title) throw new Error(`Release title mismatch: changelog="${title}" manifest="${manifest.title}"`);
if (summary && summary !== String(manifest.summary ?? '').replace(/\s+/g, ' ').trim()) throw new Error('Current release summary differs between changelog and public/version.json.');
if (new Set(versions).size !== versions.length) throw new Error('Duplicate version found in CHANGELOG_RELEASES.');
const numeric = (v) => v.split('.').map(Number);
for (let i = 1; i < versions.length; i += 1) {
  const previous = numeric(versions[i - 1]);
  const next = numeric(versions[i]);
  const cmp = previous[0] - next[0] || previous[1] - next[1] || previous[2] - next[2];
  if (cmp <= 0) throw new Error(`Changelog versions must be strictly descending: ${versions[i - 1]} then ${versions[i]}`);
}
console.log(`Release metadata OK: v${appVersion}; ${versions.length} unique releases.`);

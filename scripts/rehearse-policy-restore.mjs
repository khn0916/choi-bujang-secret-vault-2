import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { appendFile, mkdir, mkdtemp, readFile, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';

const root = resolve(import.meta.dirname, '..');
const version = '8801779a868354107d9510aa06aa82ed8eab232f';
const snapshotPaths = ['src/decider.mjs', 'aleph.config.json',
  'supabase/phase4-ownership.sql', 'supabase/phase5-server-only.sql'];
const sha256 = bytes => createHash('sha256').update(bytes).digest('hex');
const parent = join(root, 'artifacts');
await mkdir(parent, { recursive: true });
const rehearsal = await mkdtemp(join(parent, 'policy-recovery-'));
const audit = join(rehearsal, 'audit.jsonl');
const record = action => appendFile(audit, `${JSON.stringify({ at: new Date().toISOString(), action, version })}\n`);
const manifest = [];

for (const path of snapshotPaths) {
  const source = execFileSync('git', ['-C', root, 'show', `${version}:${path}`]);
  const snapshot = join(rehearsal, 'snapshot', path);
  await mkdir(resolve(snapshot, '..'), { recursive: true });
  await writeFile(snapshot, source, { flag: 'wx' });
  manifest.push({ path, sha256: sha256(source) });
}
const manifestPath = join(rehearsal, 'manifest.json');
await writeFile(manifestPath, JSON.stringify({ version, files: manifest }, null, 2), { flag: 'wx' });
await record('snapshot_created');

const checkpoint = JSON.parse(await readFile(manifestPath, 'utf8'));
if (checkpoint.version !== version) throw new Error('정책 버전이 일치하지 않습니다.');
const verified = new Map();
for (const path of snapshotPaths) {
  const bytes = await readFile(join(rehearsal, 'snapshot', path));
  if (checkpoint.files.find(file => file.path === path)?.sha256 !== sha256(bytes)) {
    throw new Error(`정책 사본 해시가 일치하지 않습니다: ${path}`);
  }
  verified.set(path, bytes);
}
const path = 'aleph.config.json';
const safe = JSON.parse(verified.get(path));
const removedRoute = 'GET /api/notices';
if (!safe.allowedRoutes.includes(removedRoute)) throw new Error('연습 대상 경로가 없습니다.');
const changed = { ...safe, allowedRoutes: safe.allowedRoutes.filter(route => route !== removedRoute) };
const trial = join(rehearsal, 'trial', path);
await mkdir(resolve(trial, '..'), { recursive: true });
await writeFile(trial, JSON.stringify(changed, null, 2));
await record('trial_diff_reviewed');
console.log(`검증한 정책 버전 ${version} · 시험 사본에서 복원할 경로 + ${removedRoute}`);
if (process.argv.includes('--apply')) {
  await writeFile(trial, verified.get(path));
  if (sha256(await readFile(trial)) !== checkpoint.files.find(file => file.path === path).sha256) {
    throw new Error('시험 정책이 검증한 버전으로 돌아오지 않았습니다.');
  }
  await record('trial_restored');
  console.log('시험 정책 해시가 검증한 사본과 일치합니다.');
}
console.log(`감사 기록 ${audit}`);

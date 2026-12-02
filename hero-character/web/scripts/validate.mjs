// Khronos glTF-Validator で VRM（= glTF バイナリ）を検証する。
// VRMC_* / VRM 拡張の「未対応拡張」警告は three-vrm が読むので無視する。エラーが 1 件でもあれば終了コード 1。
import { readFileSync } from 'node:fs';
import validator from 'gltf-validator';

const file = process.argv[2] ?? 'public/models/hero.vrm';
const data = new Uint8Array(readFileSync(file));
const report = await validator.validateBytes(data, { uri: file, maxIssues: 1000 });
const SEVERITY = ['ERROR', 'WARNING', 'INFO', 'HINT'];
const ignorable = (m) => m.code === 'UNSUPPORTED_EXTENSION' && /VRM/.test(m.message);
const messages = report.issues.messages.filter((m) => !ignorable(m));
const errors = messages.filter((m) => m.severity === 0);
const warnings = messages.filter((m) => m.severity === 1);

console.log(`[validate] ${file}`);
console.log(`  generator: ${report.info?.generator ?? '-'}  extensions: ${(report.info?.extensionsUsed ?? []).join(', ')}`);
console.log(`  errors ${errors.length}  warnings ${warnings.length}  (VRM 拡張の未対応警告 ${report.issues.messages.length - messages.length} 件は無視)`);
for (const m of [...errors, ...warnings].slice(0, 20)) {
  console.log(`  [${SEVERITY[m.severity]}] ${m.code} ${m.pointer ?? ''} ${m.message}`);
}
const required = ['VRMC_vrm', 'VRMC_springBone', 'VRMC_materials_mtoon'];
const used = report.info?.extensionsUsed ?? [];
const missing = required.filter((e) => !used.includes(e));
if (missing.length) console.log(`  [WARNING] 次の VRM 拡張が含まれていません: ${missing.join(', ')}`);
process.exit(errors.length || !used.includes('VRMC_vrm') ? 1 : 0);

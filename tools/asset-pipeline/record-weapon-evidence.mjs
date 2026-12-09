import { readFileSync, writeFileSync, mkdirSync, readdirSync, copyFileSync } from 'node:fs';
import { join } from 'node:path';
const directory = 'docs/evidence/ow-2000';
function readReport(path, minimum) {
  const report = JSON.parse(readFileSync(path, 'utf8'));
  const tests = []; const data = {};
  function visit(suite) {
    for (const spec of suite.specs ?? []) for (const test of spec.tests) {
      const result = test.results.at(-1);
      if (result?.status !== 'passed') throw new Error(`Prueba no aprobada: ${spec.title}`);
      tests.push({ name: spec.title, durationMs: result.duration });
      for (const item of result.attachments ?? []) if (item.body && item.name.startsWith('weapon-') && item.name.endsWith('.json')) data[item.name] = JSON.parse(Buffer.from(item.body, 'base64').toString('utf8'));
    }
    for (const child of suite.suites ?? []) visit(child);
  }
  for (const suite of report.suites) visit(suite);
  if (tests.length < minimum || report.errors.length || report.stats.unexpected || report.stats.skipped) throw new Error(`Reporte incompleto: ${path}`);
  return { stats: report.stats, tests, data };
}
const unit = JSON.parse(readFileSync('test-results-unit/report.json', 'utf8'));
if (!unit.success || unit.numPassedTests !== unit.numTotalTests || unit.testResults.length < 8) throw new Error('No está completa la suite de unidad/integración.');
const browser = readReport('test-results/report.json', 7);
const production = readReport('test-results-production/report.json', 2);
const multiplayer = readReport('test-results-multiplayer/report.json', 3);
if (!browser.data['weapon-animations.json']) throw new Error('Falta evidencia de reproducción de clips.');
function find(directory, name) {
  for (const entry of readdirSync(directory, { withFileTypes: true })) {
    const path = join(directory, entry.name);
    if (entry.isFile() && entry.name === name) return path;
    if (entry.isDirectory()) { const found = find(path, name); if (found) return found; }
  }
  return null;
}
const shot = find('test-results', 'ow-2000-first-person.png');
if (!shot) throw new Error('Falta captura del recurso en primera persona.');
mkdirSync(directory, { recursive: true }); copyFileSync(shot, join(directory, 'first-person.png'));
const evidence = { recordedAt: new Date().toISOString(), source: 'Árbol de trabajo; incorporación visual, sin combate',
  inspection: JSON.parse(readFileSync('assets/optimized/weapons/ow-2000/inspection.json', 'utf8')),
  regression: { unit: unit.numPassedTests, unitFiles: unit.testResults.length, browser: browser.stats.expected, production: production.stats.expected, multiplayer: multiplayer.stats.expected },
  importedModel: browser.data, browserTests: browser.tests, allReportsPassed: true };
writeFileSync(join(directory, 'verification.json'), JSON.stringify(evidence, null, 2) + '\n');
console.log(JSON.stringify(evidence.regression));

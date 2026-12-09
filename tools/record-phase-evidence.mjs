import { readFileSync, writeFileSync, mkdirSync, readdirSync, copyFileSync } from 'node:fs';
import { join } from 'node:path';

// Archiva solo resultados aprobados realmente producidos por Playwright.
const phase3 = process.argv.includes('--phase=3');
const building = process.argv.includes('--map=office-tower');
const audio = process.argv.includes('--audio=ow-2000');
const destination = `docs/evidence/${audio ? 'ow-2000-audio' : building ? 'office-tower' : phase3 ? 'phase-3' : 'phase-2'}`;
mkdirSync(destination, { recursive: true });
function readReport(path) {
  const report = JSON.parse(readFileSync(path, 'utf8'));
  const tests = [];
  const measurements = {};
  function visit(suite) {
    for (const spec of suite.specs ?? []) for (const test of spec.tests) {
      const result = test.results.at(-1);
      if (result?.status !== 'passed') throw new Error(`No se puede archivar una prueba no aprobada: ${spec.title}`);
      tests.push({ title: spec.title, status: result.status, durationMs: result.duration });
      for (const attachment of result.attachments ?? []) {
        if (attachment.body && attachment.name.endsWith('.json')) measurements[attachment.name] = JSON.parse(Buffer.from(attachment.body, 'base64').toString('utf8'));
      }
    }
    for (const child of suite.suites ?? []) visit(child);
  }
  for (const suite of report.suites) visit(suite);
  if (report.errors.length || !tests.length || report.stats.unexpected || report.stats.skipped) throw new Error(`Reporte incompleto: ${path}`);
  return { stats: report.stats, tests, measurements };
}
function findFile(directory, name) {
  for (const entry of readdirSync(directory, { withFileTypes: true })) {
    const path = join(directory, entry.name);
    if (entry.isFile() && entry.name === name) return path;
    if (entry.isDirectory()) { const found = findFile(path, name); if (found) return found; }
  }
  return null;
}
const development = readReport('test-results/report.json');
const production = readReport('test-results-production/report.json');
const multiplayer = readReport('test-results-multiplayer/report.json');
const unitReport = JSON.parse(readFileSync('test-results-unit/report.json', 'utf8'));
if (!unitReport.success || !unitReport.numPassedTests || unitReport.numPassedTests !== unitReport.numTotalTests) throw new Error('La suite unitaria/de integración no está completa.');
const unit = { passed: unitReport.numPassedTests, total: unitReport.numTotalTests, suites: unitReport.numPassedTestSuites, startTime: unitReport.startTime };
if (phase3 && (unit.passed < 73 || development.tests.length < 8 || production.tests.length < 2 || multiplayer.tests.length < 4 || !multiplayer.measurements['combat-duel.json'])) throw new Error('Falta evidencia completa de fase 3.');
if (building && (unit.passed < 81 || development.tests.length < 9 || production.tests.length < 3 || multiplayer.tests.length < 5 || !multiplayer.measurements['building-network.json'] || !development.measurements['building-local.json'])) throw new Error('Falta evidencia completa del edificio.');
if (audio && (unit.passed < 83 || development.tests.length < 10 || production.tests.length < 3 || multiplayer.tests.length < 1 || !development.measurements['combat-audio.json'] || !development.measurements['audio-voices.json'] || !multiplayer.measurements['combat-duel.json']?.every(player => player.audio?.shotsStarted === 4))) throw new Error('Falta evidencia completa del audio.');
const captures = audio ? [] : building
  ? [['test-results', 'office-tower-first-person.png'], ['test-results-production', 'office-tower-production.png'], ['test-results-multiplayer', 'office-tower-sixth-floor.png']]
  : phase3
  ? [['test-results', 'weapon-raised-wide.png'], ['test-results', 'weapon-aim-wide.png'], ['test-results-multiplayer', 'combat-duel.png'], ['test-results-multiplayer', 'eight-players.png']]
  : [['test-results', 'menu.png'], ['test-results', 'office.png'], ['test-results-production', 'production-office.png'], ['test-results-production', 'production-shared.png'], ['test-results-multiplayer', 'two-players.png'], ['test-results-multiplayer', 'eight-players.png']];
for (const [directory, name] of captures) {
  const source = findFile(directory, name);
  if (!source) throw new Error(`No se encontró la captura ${name}.`);
  copyFileSync(source, join(destination, name));
}
const evidence = { recordedAt: new Date().toISOString(), source: 'Árbol de trabajo, sin commit inicial',
  ...(audio ? { asset: JSON.parse(readFileSync('assets/source/weapons/ow-2000/audio.json', 'utf8')) } : building ? { asset: JSON.parse(readFileSync('assets/optimized/environments/office-tower/inspection.json', 'utf8')) } : {}), unit, development, production, multiplayer };
writeFileSync(join(destination, 'verification.json'), JSON.stringify(evidence, null, 2) + '\n');
console.log(JSON.stringify({ destination, unit: unit.passed, development: development.tests.length, production: production.tests.length, multiplayer: multiplayer.tests.length }));

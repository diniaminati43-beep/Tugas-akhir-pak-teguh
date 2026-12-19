const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

const ROOT = path.join(__dirname, '..', 'backend-poc', 'src');

function collectJsFiles(dir) {
  const out = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...collectJsFiles(full));
    else if (entry.name.endsWith('.js')) out.push(full);
  }
  return out;
}

function analyzeFile(filePath) {
  // Syntax validation via node --check
  execFileSync(process.execPath, ['--check', filePath], { stdio: 'pipe' });

  const content = fs.readFileSync(filePath, 'utf8');
  const lines = content.split(/\r?\n/);
  const loc = lines.filter((l) => l.trim().length > 0).length;
  const commentLines = lines.filter((l) => /^\s*(\/\/|\/\*|\*)/.test(l)).length;
  const branches = (content.match(/\b(if|else if|for|while|switch|case|catch|\?)\b/g) || []).length;
  const requires = [...content.matchAll(/require\(['"]([^'"]+)['"]\)/g)].map((m) => m[1]);

  return {
    file: path.relative(path.join(__dirname, '..'), filePath).replace(/\\/g, '/'),
    syntaxOk: true,
    loc,
    commentLines,
    cyclomaticProxy: branches + 1,
    requires
  };
}

const files = collectJsFiles(ROOT);
const metrics = files.map(analyzeFile);

// David Parnas Modularity & Coupling Assertions
const billingCode = fs.readFileSync(path.join(ROOT, 'services', 'BillingService.js'), 'utf8');
const invRepoCode = fs.readFileSync(path.join(ROOT, 'repositories', 'InventoryRepository.js'), 'utf8');
const busCode = fs.readFileSync(path.join(ROOT, 'events', 'DomainEventBus.js'), 'utf8');

const parnasChecks = [
  {
    check: 'Information Hiding: InventoryRepository menggunakan field privat #internalStockTable',
    passed: invRepoCode.includes('#internalStockTable')
  },
  {
    check: 'Low Coupling: BillingService tidak mengimpor InventoryRepository atau InventoryService',
    passed: !billingCode.includes('InventoryRepository') && !billingCode.includes('InventoryService')
  },
  {
    check: 'Observer Decoupling: DomainEventBus memiliki 0 ketergantungan ke modul domain',
    passed: !busCode.includes('require(')
  }
];

const totalLoc = metrics.reduce((s, m) => s + m.loc, 0);
const avgComplexity = (metrics.reduce((s, m) => s + m.cyclomaticProxy, 0) / metrics.length).toFixed(2);

const md = `# LAPORAN AUDIT KUALITAS KODE & MODULARITAS PARNAS
## SIMRS & *E-Prescription* PoC (\`backend-poc/\`)

- **Tanggal Audit:** ${new Date().toISOString()}
- **Total File Sumber:** ${metrics.length} file JavaScript (\`node --check\` lulus 100%)
- **Total Baris Kode Efektif (LOC):** ${totalLoc} baris
- **Rata-rata Kompleksitas Siklomatik (Proxy):** ${avgComplexity} *(rendah/sederhana, batas sehat <= 10)*

## 1. Metrik per Berkas
| Berkas | Syntax | LOC | Baris Komentar | Kompleksitas | Ketergantungan (\`require\`) |
| :--- | :---: | :---: | :---: | :---: | :--- |
${metrics.map((m) => `| \`${m.file}\` | PASS | ${m.loc} | ${m.commentLines} | ${m.cyclomaticProxy} | ${m.requires.length ? m.requires.map((r) => `\`${r}\``).join(', ') : '*(Mandiri)*'} |`).join('\n')}

## 2. Verifikasi Pilar David Parnas
${parnasChecks.map((c) => `- [${c.passed ? 'x' : ' '}] **${c.passed ? 'LULUS' : 'GAGAL'}** — ${c.check}`).join('\n')}
`;

fs.writeFileSync(path.join(__dirname, 'AUDIT_KUALITAS_KODE.md'), md, 'utf8');
console.log(md);

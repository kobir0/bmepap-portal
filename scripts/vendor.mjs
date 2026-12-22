// Copies pinned libraries from node_modules into assets/vendor (already done in the shipped folder).
import fs from 'node:fs';
const map = [
  ['node_modules/chart.js/dist/chart.umd.js', 'assets/vendor/chart.umd.js'],
  ['node_modules/xlsx/dist/xlsx.full.min.js', 'assets/vendor/xlsx.full.min.js']
];
fs.mkdirSync('assets/vendor', { recursive: true });
for (const [from, to] of map) { fs.copyFileSync(from, to); console.log('vendored', to); }

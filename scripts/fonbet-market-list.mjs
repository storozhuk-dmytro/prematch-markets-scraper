#!/usr/bin/env node
/**
 * Prints Fonbet market names from scraped JSON (markets.length + sorted names).
 * Usage: node scripts/fonbet-market-list.mjs [path/to/markets-fonbet.json]
 */
import fs from 'node:fs';

const path = process.argv[2] || new URL('../markets-fonbet.json', import.meta.url).pathname;
const data = JSON.parse(fs.readFileSync(path, 'utf8'));
const markets = data.markets ?? [];
const names = markets.map((m) => m.name).filter(Boolean);
const uniq = [...new Set(names)];

console.log(`File: ${path}`);
console.log(`markets.length: ${markets.length}`);
console.log(`unique names: ${uniq.length}`);
if (names.length !== uniq.length) {
  const counts = {};
  for (const n of names) counts[n] = (counts[n] || 0) + 1;
  console.log('Duplicates:', Object.entries(counts).filter(([, c]) => c > 1));
}
console.log('');
uniq.sort((a, b) => a.localeCompare(b, 'en')).forEach((n, i) => console.log(`${String(i + 1).padStart(2, '0')}. ${n}`));

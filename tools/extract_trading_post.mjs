import { readFileSync, writeFileSync } from 'node:fs';

const html = readFileSync(new URL('../pages/core-rules.html', import.meta.url), 'utf8');

function section(id, nextId) {
  const start = html.indexOf(`<section id="${id}">`);
  const end = html.indexOf(`<section id="${nextId}">`);
  return html.slice(start, end);
}

function decode(value) {
  return value
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/g, ' ')
    .replace(/&ndash;|&minus;/g, '–')
    .replace(/&mdash;/g, '—')
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/\s+/g, ' ')
    .trim();
}

function cellsOf(row) {
  return [...row.matchAll(/<td\b([^>]*)>([\s\S]*?)<\/td>/g)].map((match) => ({
    attrs: match[1],
    html: match[2],
    text: decode(match[2]),
  }));
}

function traitsOf(text) {
  if (!text || text === '–' || text === '—') return [];
  return text
    .split(',')
    .map((part) => part.trim())
    .filter(Boolean);
}

function numberOrNull(text) {
  if (!text || text === '–' || text === '—' || text === 'E') return null;
  const match = text.match(/^[+]?\d+/);
  return match ? Number(match[0]) : null;
}

function englishName(cellHtml, fallback) {
  const orig = cellHtml.match(/<span class="orig">([\s\S]*?)<\/span>/);
  return decode(orig ? orig[1] : fallback).replace(/\*$/, '').trim();
}

const items = [];
let category = 'Trading Post';
let last = null;

function pushWeapon(item) {
  items.push(item);
  last = item;
}

function addUpgrade(name, cost, profile) {
  if (!last) return;
  last.upgrades.push({ name, cost: cost ?? 0 });
  last.profiles.push(profile);
}

for (const row of section('oruzhie', 'snaryazhenie').match(/<tr\b[\s\S]*?<\/tr>/g) ?? []) {
  const cells = cellsOf(row);
  if (!cells.length) continue;
  if (/colspan/.test(cells[0].attrs)) {
    const base = cells[0].text.match(/база\s+(\d+)[^\d]*TP\s+(\d+)/i);
    const label = englishName(cells[0].html, cells[0].text).replace(/s$/, '');
    category = decode(cells[0].html.replace(/<span class="orig">[\s\S]*?<\/span>/, '').replace(/\(база[\s\S]*$/, ''));
    if (base) {
      pushWeapon({
        name: label || 'Grenade launcher',
        cost: Number(base[1]),
        tp: Number(base[2]),
        slots: 1,
        category: category || 'Trading Post',
        kind: 'weapon',
        upgrades: [],
        profiles: [],
      });
    }
    continue;
  }
  const melee = cells.length === 8;
  const nameHtml = cells[0].html;
  const rawName = cells[0].text;
  const stats = melee
    ? { sr: cells[1].text, lr: '–', str: cells[2].text, ap: cells[3].text, l: cells[4].text, traits: cells[5].text, cost: cells[6].text, tp: cells[7].text }
    : { sr: cells[1].text, lr: cells[2].text, str: cells[3].text, ap: cells[4].text, l: cells[5].text, traits: cells[6].text, cost: cells[7].text, tp: cells[8].text };
  const upgrade = /^\s*[–—-]/.test(rawName) || stats.cost.startsWith('+');
  const name = (upgrade ? rawName.replace(/^[–—-]\s*/, '') : rawName).replace(/\*$/, '').trim();
  const short = name.includes(' – ') ? name.split(' – ').pop().trim() : name;
  const profile = {
    name: upgrade ? short : name,
    sr: stats.sr,
    lr: stats.lr,
    str: stats.str,
    ap: stats.ap,
    l: stats.l,
    traits: traitsOf(stats.traits),
  };
  if (upgrade) {
    addUpgrade(short, numberOrNull(stats.cost) ?? 0, profile);
    continue;
  }
  pushWeapon({
    name,
    cost: numberOrNull(stats.cost) ?? 0,
    tp: numberOrNull(stats.tp),
    slots: rawName.includes('*') ? 2 : 1,
    category: category || 'Trading Post',
    kind: 'weapon',
    upgrades: [],
    profiles: [profile],
  });
}

category = 'Снаряжение';
for (const chunk of section('snaryazhenie', 'svoystva').split(/<h3>/).slice(1)) {
  const heading = decode(
    chunk.slice(0, chunk.indexOf('</h3>')).replace(/<span class="(?:orig|en)">[\s\S]*?<\/span>/g, ''),
  );
  category = heading || category;
  for (const row of chunk.match(/<tr\b[\s\S]*?<\/tr>/g) ?? []) {
    const cells = cellsOf(row);
    if (cells.length < 3 || /colspan/.test(cells[0].attrs)) continue;
    const price = cells[1].text.match(/(\d+)\s*\/\s*(\d+|E)/);
    const effect = cells[2].html.replace(/<details[\s\S]*<\/details>/, '');
    items.push({
      name: englishName(cells[0].html, cells[0].text),
      cost: price ? Number(price[1]) : 0,
      tp: price && price[2] !== 'E' ? Number(price[2]) : null,
      slots: 0,
      category,
      kind: 'wargear',
      description: decode(effect),
      upgrades: [],
      profiles: [],
    });
  }
}

writeFileSync(new URL('../data/trading-post.json', import.meta.url), `${JSON.stringify(items, null, 2)}\n`);
console.log(`weapons ${items.filter((item) => item.kind === 'weapon').length}, wargear ${items.filter((item) => item.kind === 'wargear').length}`);

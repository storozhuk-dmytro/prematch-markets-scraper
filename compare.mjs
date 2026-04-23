#!/usr/bin/env node
/**
 * Usage: node compare.mjs <file1.json> <file2.json>
 * Compares odds from two bookmaker JSON files (markets-fonbet.json / markets-databet.json format).
 */
import fs from 'node:fs';

// Stem-level aliases (without any set context). Applied to the market "body"
// after the {N}-set prefix/suffix is stripped and normalized.
const ALIASES = {
  // Match result / winner
  'result':                              'winner',
  'match result':                        'winner',
  'winner':                              'winner',
  // Totals — Fonbet: окремо «Total games» та «Asian total games» (чвертьові лінії).
  'total games':                         'total games',
  'asian total games':                   'asian total games',
  'total':                               'total games',
  'total sets':                          'total sets',
  'exact total sets':                    'total sets',
  'player total':                        'player total',
  // Handicap — Fonbet: окремі «Handicap» та «Asian handicap»; Databet «Game handicap» зливається лише з основним гандикапом.
  'handicap':                            'game handicap',
  'asian handicap':                      'asian handicap',
  'asian set handicap':                  'asian set handicap',
  'game handicap':                       'game handicap',
  'set handicap':                        'set handicap',
  // Correct score — unified (mergeCorrectScoreSplits combines split variants first)
  'correct score':                       'correct set score',
  'correct set score':                   'correct set score',
  'correct score (player 1)':            'correct score (player 1)',
  'correct score (player 2)':            'correct score (player 2)',
  // Other Fonbet-UI categories
  'score after 2 sets':                  'score after 2 sets',
  'sets comparison':                     'sets comparison',
  'set - match':                         'set - match',
  'set1/match':                          'set - match',
  // «Set with more games» (Databet: 1st set / Equal / 2nd set) — інший маркет, ніж Set1/Match (1/1…2/2).
  'team 1 total games':                  'player1 total games',
  'team 2 total games':                  'player2 total games',
  'player 1 total games':                'player1 total games',
  'player 2 total games':                'player2 total games',
  'result and total games':              'result and total games',
  'statistics':                          'statistics',
  'exact games':                         'exact games',
  'exact total games':                   'exact games',
  'intermediate state':                  'intermediate state',
  'intermediate result of set':          'intermediate state',
  'total range':                         'total range',
  'score states':                        'score states',
  // Databet player-specific
  'player1 total games':                 'player1 total games',
  'player2 total games':                 'player2 total games',
  'player1 to win + total games':        'player1 to win + total games',
  'player2 to win + total games':        'player2 to win + total games',
  'player1 to win set':                  'player1 to win set',
  'player2 to win set':                  'player2 to win set',
  'odd/even games':                      'odd/even games',
  'odd/even sets':                       'odd/even sets',
};

/**
 * Extract set context (1st/2nd/3rd set etc.) from a market name, returning
 * `{ setIdx, stem }`. Handles both Fonbet ("X in Nth set") and Databet ("Nth set - X" / "Nth set | X")
 * conventions. Returns `{ setIdx: 0, stem: name }` for main-event markets.
 * @param {string} lower
 */
function extractSetContext(lower) {
  // Databet: "Nth set - X" or "Nth Set - X" (also hyphen/pipe separator)
  let m = lower.match(/^(\d+)(?:st|nd|rd|th)?\s+set\s*[-|]\s*(.+)$/);
  if (m) return { setIdx: Number(m[1]), stem: m[2].trim() };
  // Fonbet: "X in Nth set"
  m = lower.match(/^(.+?)\s+in\s+(\d+)(?:st|nd|rd|th)?\s+set$/);
  if (m) return { setIdx: Number(m[2]), stem: m[1].trim() };
  return { setIdx: 0, stem: lower };
}

/**
 * @param {string} name
 * @returns {string}
 */
function canonicalize(name) {
  const lower = name.toLowerCase().trim();
  const { setIdx, stem: rawStem } = extractSetContext(lower);

  // Fonbet: "Correct score (943–946)" etc. — only 943–946 span is confirmed to align
  // with Databet's 2:0/2:1/0:2/1:2 order (see CORRECT_SET_SCORE_BY_FACTOR).
  // Sets comparison grid uses 926x factor ids in API; 1017–1020 are Set ‑ Match — keep raw where needed.
  let stem = rawStem;
  const csMatch = stem.match(/^correct score(?:\s*\((\d+)\s*[–-]\s*(\d+)\))?$/);
  if (csMatch) {
    const lo = csMatch[1] ? Number(csMatch[1]) : null;
    const hi = csMatch[2] ? Number(csMatch[2]) : null;
    const isKnownTennis = lo === null || (lo === 943 && hi === 946);
    if (isKnownTennis) stem = 'correct score';
    else return setIdx === 0 ? stem : `${setIdx} set - ${stem}`;
  }

  const aliasedStem = ALIASES[stem] ?? stem;
  return setIdx === 0 ? aliasedStem : `${setIdx} set - ${aliasedStem}`;
}

/**
 * Normalize a line value for use as a Map key.
 * Strips leading '+', keeps '-', converts to string of the numeric value.
 * @param {string | null} line
 * @returns {string}
 */
function lineKey(line) {
  if (line == null) return '';
  const s = String(line).trim();
  // strip leading +
  const stripped = s.startsWith('+') ? s.slice(1) : s;
  const n = Number(stripped);
  return Number.isFinite(n) ? String(n) : stripped.toLowerCase();
}

/**
 * Handicap markets must be keyed by Player1's handicap from outcomes — not by `line` alone.
 * `canonicalize()` uses `1 set - game handicap`, never `1st set - game handicap`; the old
 * HANDICAP_CANONS set was wrong for per-set handicaps, so those markets fell through to
 * `lineKey(line)` and different P1 rows with the same `line` string were merged → wrong columns.
 * @param {string} canon
 */
function isHandicapMarketCanon(canon) {
  if (
    canon === 'game handicap' ||
    canon === 'asian handicap' ||
    canon === 'set handicap' ||
    canon === 'asian set handicap'
  ) {
    return true;
  }
  return /^\d+\s+set\s+-\s+(game handicap|asian handicap|set handicap|asian set handicap)$/.test(canon);
}

/** Основний матч або «N set - correct set score» — одна лінія JSON з кількома цінами й мітками 2:0 / 2:1 / … */
function isCorrectSetScoreGridCanon(canon) {
  return canon === 'correct set score' || /^\d+\s+set\s+-\s+correct set score$/.test(canon);
}

/** @param {{ outcomeLabels?: string[], outcomes?: { label?: string }[] }} l @param {number} i */
function correctScoreOutcomeKey(l, i) {
  const oc = l.outcomes?.[i];
  if (oc && typeof oc.label === 'string' && oc.label.trim()) return oc.label.trim();
  const ol = l.outcomeLabels?.[i];
  if (typeof ol === 'string' && ol.trim()) return ol.trim();
  return `__${i}`;
}

/** Типовий порядок BO3 у фідах; далі — числове d:d; інакше localeCompare */
const CORRECT_SCORE_SORT_ORDER = [
  '2:0', '2:1', '0:2', '1:2',
  '2:2', '3:0', '3:1', '3:2', '0:3', '1:3', '2:3',
];

/**
 * @param {string} a
 * @param {string} b
 */
function correctScoreKeyCompare(a, b) {
  const ia = CORRECT_SCORE_SORT_ORDER.indexOf(a);
  const ib = CORRECT_SCORE_SORT_ORDER.indexOf(b);
  if (ia !== -1 && ib !== -1) return ia - ib;
  if (ia !== -1) return -1;
  if (ib !== -1) return 1;
  const pa = a.match(/^(\d+):(\d+)$/);
  const pb = b.match(/^(\d+):(\d+)$/);
  if (pa && pb) {
    const d1 = Number(pa[1]) - Number(pb[1]);
    if (d1 !== 0) return d1;
    return Number(pa[2]) - Number(pb[2]);
  }
  return a.localeCompare(b);
}

/** «Set - Match» / Set1/Match; підподія: «1 set - set - match» тощо */
function isSetMatchGridCanon(canon) {
  return canon === 'set - match' || /^\d+\s+set\s+-\s+set\s+-\s+match$/.test(canon);
}

const SET_MATCH_SORT_ORDER = ['1/1', '1/2', '2/1', '2/2'];

/**
 * @param {string} a
 * @param {string} b
 */
function setMatchKeyCompare(a, b) {
  const ia = SET_MATCH_SORT_ORDER.indexOf(a);
  const ib = SET_MATCH_SORT_ORDER.indexOf(b);
  if (ia !== -1 && ib !== -1) return ia - ib;
  if (ia !== -1) return -1;
  if (ib !== -1) return 1;
  return a.localeCompare(b);
}

/**
 * One canonical string per numeric spread so "+1.5" and "1.5" do not split into two keys.
 * @param {string} h
 */
function normalizeHandicapKey(h) {
  const s = String(h).trim();
  if (!s) return '';
  const n = Number(s.replace(/^\+/, ''));
  if (!Number.isFinite(n)) return s.toLowerCase();
  if (Object.is(n, -0) || n === 0) return '0';
  return n > 0 ? `+${n}` : String(n);
}

/**
 * @param {{ line?: string | null, prices: string[], outcomeLabels?: string[], outcomes?: { side?: string, handicap?: string }[] }} l
 */
function handicapP1Key(l) {
  const oc = l.outcomes;
  if (Array.isArray(oc)) {
    const p1 = oc.find((o) => o && String(o.side || '').toLowerCase() === 'player1');
    if (p1?.handicap != null && String(p1.handicap).trim() !== '') {
      return normalizeHandicapKey(String(p1.handicap).trim());
    }
    // Do not use outcomes[0]: some feeds list Player2 first — that mis-keys the row.
  }
  const ol = l.outcomeLabels;
  if (Array.isArray(ol)) {
    const lbl = ol.find((s) => typeof s === 'string' && /^Player1\s*\(/i.test(s.trim()));
    if (lbl) {
      const m = lbl.match(/\(([+\-]?\d+(?:\.\d+)?)\)/);
      if (m) return normalizeHandicapKey(m[1]);
    }
  }
  return normalizeHandicapKey(String(lineKey(l.line ?? null)));
}

/**
 * @param {string[]} keys
 */
function sortLineKeys(keys) {
  return [...keys].sort((a, b) => {
    const na = Number(String(a).replace(/^\+/, ''));
    const nb = Number(String(b).replace(/^\+/, ''));
    if (Number.isFinite(na) && Number.isFinite(nb) && na !== nb) return na - nb;
    return a.localeCompare(b);
  });
}

/**
 * @param {string[]} prices
 * @returns {string}
 */
function fmtPrices(prices) {
  return prices.join(' / ');
}

/**
 * Merge Fonbet's split-by-winner Correct score markets ({P1, P2}) into a single
 * market that matches Databet's 4-/14-outcome layout, preserving outcome order
 * (P1 scores first, then P2 scores). Works for any N-th set, not just 1st.
 * @param {{ name: string, lines: { line?: string | null, prices: string[], outcomeLabels?: string[], outcomes?: unknown[] }[] }[]} markets
 */
function mergeCorrectScoreSplits(markets) {
  // Match both main-event and Nth-set variants.
  // Main: "Correct score (Player 1)" / "Correct score (Player 2)"
  // Sub:  "Correct score (Player 1) in 2nd set" etc.
  const P1_RE = /^Correct score \(Player 1\)(?:\s+in\s+(\d+)(?:st|nd|rd|th)?\s+set)?$/;
  const P2_RE = /^Correct score \(Player 2\)(?:\s+in\s+(\d+)(?:st|nd|rd|th)?\s+set)?$/;

  /** @type {Map<string, { p1Idx: number, p2Idx: number, setNum: string | null }>} */
  const pairsBySet = new Map();
  markets.forEach((m, i) => {
    const mP1 = m.name.match(P1_RE);
    const mP2 = m.name.match(P2_RE);
    if (mP1) {
      const key = mP1[1] || '0';
      if (!pairsBySet.has(key)) pairsBySet.set(key, { p1Idx: -1, p2Idx: -1, setNum: mP1[1] || null });
      /** @type {{ p1Idx: number, p2Idx: number, setNum: string | null }} */ (pairsBySet.get(key)).p1Idx = i;
    } else if (mP2) {
      const key = mP2[1] || '0';
      if (!pairsBySet.has(key)) pairsBySet.set(key, { p1Idx: -1, p2Idx: -1, setNum: mP2[1] || null });
      /** @type {{ p1Idx: number, p2Idx: number, setNum: string | null }} */ (pairsBySet.get(key)).p2Idx = i;
    }
  });

  const out = [...markets];
  // Process in reverse index order so splices don't shift earlier indices.
  const groups = [...pairsBySet.values()].filter((g) => g.p1Idx !== -1 && g.p2Idx !== -1);
  groups.sort((a, b) => Math.max(b.p1Idx, b.p2Idx) - Math.max(a.p1Idx, a.p2Idx));

  for (const g of groups) {
    const p1 = out[g.p1Idx];
    const p2 = out[g.p2Idx];
    if (!p1?.lines.length || !p2?.lines.length) continue;
    const mergedName = g.setNum
      ? `${g.setNum}${ordinalSuffix(g.setNum)} Set - Correct score`
      : 'Correct set score';
    const merged = {
      name: mergedName,
      lines: [{
        line: p1.lines[0].line ?? p2.lines[0].line ?? null,
        prices: [...p1.lines[0].prices, ...p2.lines[0].prices],
        outcomeLabels: [
          ...(p1.lines[0].outcomeLabels ?? []),
          ...(p2.lines[0].outcomeLabels ?? []),
        ],
        outcomes: [
          ...(p1.lines[0].outcomes ?? []),
          ...(p2.lines[0].outcomes ?? []),
        ],
      }],
    };
    const toRemove = new Set([g.p1Idx, g.p2Idx]);
    const insertAt = Math.min(g.p1Idx, g.p2Idx);
    const filtered = out.filter((_, i) => !toRemove.has(i));
    filtered.splice(insertAt, 0, merged);
    out.length = 0;
    out.push(...filtered);
  }
  return out;
}

/**
 * @param {string} n
 */
function ordinalSuffix(n) {
  const num = Number(n);
  const mod100 = num % 100;
  const mod10 = num % 10;
  if (mod100 >= 11 && mod100 <= 13) return 'th';
  if (mod10 === 1) return 'st';
  if (mod10 === 2) return 'nd';
  if (mod10 === 3) return 'rd';
  return 'th';
}

/**
 * Normalize player order in Fonbet markets when team1/team2 are listed in the
 * opposite order versus Databet (e.g. Fonbet="Badosa,Gasanova" but Databet="Gasanova,Badosa").
 * Detects via competitor-name comparison and swaps outcomes[0]↔[1] in each line.
 * @param {{ competitors?: { name: string }[] | null, markets: { name: string, lines: { prices: string[], outcomeLabels?: string[], outcomes?: { side?: string }[] }[] }[] }} data1
 * @param {{ competitors?: { name: string }[] | null, markets: { name: string, lines: { prices: string[], outcomeLabels?: string[], outcomes?: { side?: string }[] }[] }[] }} data2
 */
function alignPlayerOrder(data1, data2) {
  const c1 = data1.competitors || [];
  const c2 = data2.competitors || [];
  if (c1.length !== 2 || c2.length !== 2) return { markets1: data1.markets, markets2: data2.markets, swapped: false };
  const norm = (s) => s.toLowerCase().replace(/[^a-z0-9]/g, '');
  const a1 = norm(c1[0].name); const b1 = norm(c1[1].name);
  const a2 = norm(c2[0].name); const b2 = norm(c2[1].name);
  // Accept partial match (e.g. "siegemundl" vs "laurasiegemund"): either includes the other.
  const match = (x, y) => x === y || x.includes(y) || y.includes(x);
  const sameOrder = match(a1, a2) && match(b1, b2);
  const reversed = match(a1, b2) && match(b1, a2);
  if (sameOrder || !reversed) return { markets1: data1.markets, markets2: data2.markets, swapped: false };

  // Swap positional roles: "Player1" ↔ "Player2" in side/labels/display/market-name.
  // The `handicap` value in each outcome stays put (it's tied to the player, not
  // to their positional index). After renaming, we reverse outcomes/prices arrays
  // so the new Player1 comes first. The handicap `line` is regenerated from the
  // new outcomes[0] (= old Player2) whose pt is the negative of the old line.
  /** @param {string} s */
  const swapSideStr = (s) => {
    if (!s) return s;
    let t = s
      .replace(/\bTeam 1\b/g, 'Player 1')
      .replace(/\bTeam 2\b/g, 'Player 2');
    t = t
      .replace(/\bPlayer 1\b/g, '\x03')
      .replace(/\bPlayer 2\b/g, 'Player 1')
      .replace(/\x03/g, 'Player 2');
    return t
      .replace(/\bPlayer1\b/g, '\x01')
      .replace(/\bPlayer2\b/g, 'Player1')
      .replace(/\x01/g, 'Player2');
  };
  /** @param {string} s */
  const flipSign = (s) => {
    if (!s) return s;
    if (s.startsWith('+')) return '-' + s.slice(1);
    if (s.startsWith('-')) return '+' + s.slice(1);
    return s;
  };
  /** @param {import('./format.mjs').OutcomeEntry} o */
  const swapOutcome = (o) => {
    if (!o || typeof o !== 'object') return o;
    const out = { ...o };
    if (out.side === 'Player1') out.side = 'Player2';
    else if (out.side === 'Player2') out.side = 'Player1';
    if (typeof out.label === 'string') out.label = swapSideStr(out.label);
    // Note: out.handicap is preserved as-is (handicap is tied to the player, not position).
    return out;
  };
  /** @param {import('./format.mjs').LineBlock} lb */
  const swapLine = (lb) => {
    const newLb = { ...lb };
    if (Array.isArray(lb.prices) && lb.prices.length === 2) newLb.prices = [lb.prices[1], lb.prices[0]];
    else if (Array.isArray(lb.prices)) newLb.prices = [...lb.prices].reverse();
    if (lb.outcomeLabels) newLb.outcomeLabels = [...lb.outcomeLabels].reverse().map(swapSideStr);
    if (lb.outcomes) newLb.outcomes = [...lb.outcomes].reverse().map(swapOutcome);
    // Handicap line: if present, it encoded old Player1's pt. New Player1 = old Player2,
    // whose pt is the complement (sign-flipped). Flip the line sign.
    if (typeof lb.line === 'string' && /^[+\-]?\d+(\.\d+)?$/.test(lb.line)) {
      const withSign = /^[+\-]/.test(lb.line) ? lb.line : `+${lb.line}`;
      newLb.line = flipSign(withSign);
    }
    if (typeof lb.display === 'string') newLb.display = swapSideStr(lb.display);
    return newLb;
  };
  const markets1 = data1.markets.map((m) => ({
    ...m,
    name: swapSideStr(m.name),
    lines: m.lines.map(swapLine),
  }));
  return { markets1, markets2: data2.markets, swapped: true };
}

/**
 * @param {{ name: string, lines: { line?: string | null, prices: string[], outcomes?: { handicap?: string }[] }[] }[]} markets
 * @returns {Map<string, Map<string, string[][]>>}  canonical → lineKey → list of price rows (handicap: same P1 key, many rows)
 */
function indexMarkets(markets) {
  /** @type {Map<string, Map<string, string[][]>>} */
  const idx = new Map();
  for (const m of markets) {
    const canon = canonicalize(m.name);
    if (!idx.has(canon)) idx.set(canon, new Map());
    const byLine = idx.get(canon);
    for (const l of m.lines) {
      if (isCorrectSetScoreGridCanon(canon) && l.prices.length > 1) {
        for (let i = 0; i < l.prices.length; i++) {
          const subKey = correctScoreOutcomeKey(l, i);
          if (!byLine.has(subKey)) byLine.set(subKey, []);
          byLine.get(subKey).push([String(l.prices[i])]);
        }
        continue;
      }
      if (isSetMatchGridCanon(canon) && l.prices.length > 1) {
        for (let i = 0; i < l.prices.length; i++) {
          const subKey = correctScoreOutcomeKey(l, i);
          if (!byLine.has(subKey)) byLine.set(subKey, []);
          byLine.get(subKey).push([String(l.prices[i])]);
        }
        continue;
      }
      const key = isHandicapMarketCanon(canon) ? handicapP1Key(l) : lineKey(l.line ?? null);
      if (!byLine.has(key)) byLine.set(key, []);
      byLine.get(key).push([...l.prices]);
    }
  }
  return idx;
}

const [,, f1, f2] = process.argv;
if (!f1 || !f2) {
  console.error('Usage: node compare.mjs <file1.json> <file2.json>');
  process.exit(1);
}

const data1 = JSON.parse(fs.readFileSync(f1, 'utf8'));
const data2 = JSON.parse(fs.readFileSync(f2, 'utf8'));

/**
 * Extract a short brand name from a URL (e.g. "fonbet" from "fonbet.com.cy")
 * @param {string} urlStr
 * @param {string} fallback
 */
function shortLabel(urlStr, fallback) {
  try {
    const host = new URL(urlStr).hostname;
    const m = host.match(/([a-z0-9](?:[a-z0-9-]*[a-z0-9])?)\.\w{2,6}(?:\.\w{2})?$/i);
    return m ? m[1] : host;
  } catch { return fallback; }
}

const label1 = data1.url ? shortLabel(data1.url, f1) : f1;
const label2 = data2.url ? shortLabel(data2.url, f2) : f2;

const { markets1: raw1, markets2: raw2, swapped } = alignPlayerOrder(
  { competitors: data1.competitors, markets: data1.markets ?? [] },
  { competitors: data2.competitors, markets: data2.markets ?? [] },
);
if (swapped) {
  console.error(`(Swapped ${label1} player order to match ${label2})`);
}
const markets1 = mergeCorrectScoreSplits(raw1);
const markets2 = mergeCorrectScoreSplits(raw2);
const idx1 = indexMarkets(markets1);
const idx2 = indexMarkets(markets2);

// Union of all canonical market names, in order of appearance
const allCanonicals = [...new Set([
  ...markets1.map((m) => canonicalize(m.name)),
  ...markets2.map((m) => canonicalize(m.name)),
])];

const COL_LINE = 12;
const COL_BK   = 20;

/** @param {string} s @param {number} w */
function pad(s, w) { return s.length >= w ? s : s + ' '.repeat(w - s.length); }

for (const canon of allCanonicals) {
  const lines1 = idx1.get(canon);
  const lines2 = idx2.get(canon);
  if (!lines1 && !lines2) continue;

  const rawKeys = [...new Set([...(lines1 ? lines1.keys() : []), ...(lines2 ? lines2.keys() : [])])];
  const allKeys = isCorrectSetScoreGridCanon(canon)
    ? [...rawKeys].sort(correctScoreKeyCompare)
    : isSetMatchGridCanon(canon)
      ? [...rawKeys].sort(setMatchKeyCompare)
      : sortLineKeys(rawKeys);

  // heading
  const name1 = markets1.find((m) => canonicalize(m.name) === canon)?.name ?? '';
  const name2 = markets2.find((m) => canonicalize(m.name) === canon)?.name ?? '';
  const heading = name1 === name2 ? canon : `${canon}  [${name1 || '—'} / ${name2 || '—'}]`;
  console.log(`\n── ${heading} `+ '─'.repeat(Math.max(0, 60 - heading.length - 4)));

  const hdr = pad('Line', COL_LINE) + pad(label1, COL_BK) + pad(label2, COL_BK) + 'Diff';
  console.log(hdr);
  console.log('─'.repeat(hdr.length));

  /**
   * @param {string[]} p1
   * @param {string[]} p2
   */
  function priceDiff(p1, p2) {
    if (!p1 || !p2) return '';
    const minLen = Math.min(p1.length, p2.length);
    if (minLen <= 0) return '';
    return p1
      .slice(0, minLen)
      .map((v, j) => {
        const d = Number(p2[j]) - Number(v);
        if (!Number.isFinite(d)) return '?';
        const sign = d >= 0 ? '+' : '';
        return `${sign}${d.toFixed(2)}`;
      })
      .join(' / ');
  }

  for (const key of allKeys) {
    const rows1 = lines1?.get(key) ?? [];
    const rows2 = lines2?.get(key) ?? [];
    const r1 = [...rows1].sort((a, b) => Number(a[0]) - Number(b[0]));
    const r2 = [...rows2].sort((a, b) => Number(a[0]) - Number(b[0]));

    const lineDisplay = isHandicapMarketCanon(canon)
      ? `P1 ${key}`
      : key === ''
        ? '—'
        : key;

    // One side has a single line, the other a grid: compare every grid row to that line (Fonbet-style).
    if (isHandicapMarketCanon(canon) && r1.length > 1 && r2.length === 1) {
      const p2 = r2[0];
      for (const p1 of r1) {
        console.log(
          pad(lineDisplay, COL_LINE) +
            pad(fmtPrices(p1), COL_BK) +
            pad(fmtPrices(p2), COL_BK) +
            priceDiff(p1, p2)
        );
      }
      continue;
    }
    if (isHandicapMarketCanon(canon) && r2.length > 1 && r1.length === 1) {
      const p1 = r1[0];
      for (const p2 of r2) {
        console.log(
          pad(lineDisplay, COL_LINE) +
            pad(fmtPrices(p1), COL_BK) +
            pad(fmtPrices(p2), COL_BK) +
            priceDiff(p1, p2)
        );
      }
      continue;
    }

    const n = Math.max(r1.length, r2.length);
    for (let i = 0; i < n; i++) {
      const p1 = r1[i];
      const p2 = r2[i];
      const s1 = p1 ? fmtPrices(p1) : '—';
      const s2 = p2 ? fmtPrices(p2) : '—';
      console.log(pad(lineDisplay, COL_LINE) + pad(s1, COL_BK) + pad(s2, COL_BK) + priceDiff(p1, p2));
    }
  }
}

// Markets whose canonical name exists only on one side (add ALIASES or fix extractors to pair them).
const canonSet1 = new Set(markets1.map((m) => canonicalize(m.name)));
const canonSet2 = new Set(markets2.map((m) => canonicalize(m.name)));
const onlyCanon1 = [...canonSet1].filter((c) => !canonSet2.has(c)).sort();
const onlyCanon2 = [...canonSet2].filter((c) => !canonSet1.has(c)).sort();
if (onlyCanon1.length || onlyCanon2.length) {
  console.log(`\n── Unmapped (canonical name on one book only) ${'─'.repeat(28)}`);
  /**
   * @param {string[]} canons
   * @param {{ name: string }[]} markets
   * @param {string} lab
   */
  const printSide = (canons, markets, lab) => {
    for (const c of canons) {
      const names = [...new Set(markets.filter((m) => canonicalize(m.name) === c).map((m) => m.name))];
      console.log(`  ${lab}  ${c}`);
      for (const n of names) console.log(`         ${n}`);
    }
  };
  if (onlyCanon1.length) printSide(onlyCanon1, markets1, label1.padEnd(10));
  if (onlyCanon2.length) printSide(onlyCanon2, markets2, label2.padEnd(10));
}

console.log('');

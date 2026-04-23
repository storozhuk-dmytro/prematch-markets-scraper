/**
 * Databet-style structured handicap leg (prices attached in `addRow`).
 * @typedef {{ side: 'Player1' | 'Player2', handicap: string, label: string }} FonbetStructuredHcpLeg
 */

/**
 * @typedef {{
 *   marketName: string,
 *   line: string | null,
 *   prices: string[],
 *   marketId?: number,
 *   outcomeLabels?: string[],
 *   outcomes?: import('./format.mjs').OutcomeEntry[],
 * }} MarketRow
 */

// ============================================================================
// Fonbet tennis factor-ID catalog
// Derived from raw API dumps (dump-fonbet2/3) + memory/project_fonbet_factor_ids.md.
// Each set lists every factor ID known to belong to that category for tennis.
// When Fonbet adds/changes IDs, extend these sets or add new categories.
// ============================================================================

// Result (winner): 921=team1, 923=team2. 922 is "draw" — unused in tennis.
const FB_RESULT = { team1: 921, team2: 923 };

// Correct set score (BO3): factor IDs 943–946 align 2:0 / 2:1 / 0:2 / 1:2 by ascending f.
// Fonbet UI splits into two markets by winner: 943/944 → Player 1 wins; 945/946 → Player 2 wins.
const FB_CORRECT_SCORE_P1 = new Map([[943, '2:0'], [944, '2:1']]);
const FB_CORRECT_SCORE_P2 = new Map([[945, '0:2'], [946, '1:2']]);

// Correct score in 1st set (exact game scores). 955–961 = Player 1 wins the set,
// 962–968 = Player 2 wins the set. Scores order by factor id.
const FB_CORRECT_SCORE_1ST_P1 = new Map([
  [955, '6:0'], [956, '6:1'], [957, '6:2'], [958, '6:3'], [959, '6:4'], [960, '7:5'], [961, '7:6'],
]);
const FB_CORRECT_SCORE_1ST_P2 = new Map([
  [962, '0:6'], [963, '1:6'], [964, '2:6'], [965, '3:6'], [966, '4:6'], [967, '5:7'], [968, '6:7'],
]);

// 1017–1020 — **Set ‑ Match** (1/1 … 2/2). 9260–9263 без pt — **Score after 2 sets** (2:0 / 1-1 / 0:2);
// ті самі id з pt «1>2»/«1=2» — **Sets comparison** (yes/no). Назви узгоджені з вкладками Fonbet.
const FB_SET1_MATCH_IDS = new Set([1017, 1018, 1019, 1020]);
const FB_SETS_COMPARISON_IDS = new Set([9260, 9261, 9262, 9263]);
const FB_SET_MATCH_LABELS_4 = ['1/1', '1/2', '2/1', '2/2'];
const FB_SETS_COMPARISON_LABELS_4 = ['2:0', '1-1 (P1 2nd)', '0:2', '1-1 (P2 2nd)'];
/** Скорочена відповідь (3 котирування): без розведення двох варіантів 1-1. */
const FB_SETS_COMPARISON_LABELS_3 = ['2:0', '1-1', '0:2'];

// Set handicap (по сетах у SPA «Set handicap») — лише 2421/2422 та 2424/2425 на main event при |p|≤2.5.
// 1845/1846 з тим самим підписом у API дають рядки вкладки «Handicap» (ігри), не «Set handicap».
const FB_SET_HANDICAP = new Set([2421, 2422, 2424, 2425]);
const FB_SET_HANDICAP_MAX_ABS_P = 2.5;
// Same |p| grid is emitted twice: 2421/2422 match UI row "P1 (-1.5) / P2 (+1.5)" (2:0 vs ≥1 set);
// 2424/2425 match the mirror row "P1 (+1.5) / P2 (-1.5)". Do not re-order the latter to P1(-) first.
const FB_SET_HANDICAP_MIRROR_ROW_PAIR = new Set([2424, 2425]);

// Game handicap — all remaining signed-pt factor IDs used on tennis main/1st-set events.
// (1683, 1684) = confirmed pure game handicap ±1.5 games grid (matches Databet Game handicap).
const FB_HANDICAP = new Set([
  1845, 1846,
  910, 912, 989, 991,
  1569, 1572, 1672, 1675, 1677, 1678, 1680, 1681, 1683, 1684,
  983, 984,
  15089, 15090, 15092, 15093, 15095, 15096,
]);

// Total games (match or sub-event) — all known over/under factor IDs.
const FB_TOTAL_GAMES = new Set([
  1848, 1849,             // primary (totalMore/totalLess per config)
  986, 987,
  1696, 1697, 1727, 1728, 1730, 1731, 1733, 1734, 1736, 1737,
  1739, 1791, 1793, 1794,
  15099, 15100, 15102, 15103, 15105, 15106,
]);

// Індивідуальні тотали по іграх (Fonbet «Team totals games» у SPA → у експорті Player 1 / Player 2).
const FB_TEAM1_TOTAL = new Set([
  974, 976,
  1809, 1810, 1812, 1813, 1815, 1816, 1818, 1819,
  2405, 2406,
]);

const FB_TEAM2_TOTAL = new Set([
  978, 980,
  1854, 1871, 1873, 1874, 1880, 1881, 1883, 1884,
  2402, 2403,
]);

// Якщо на pt є комплементарна пара 2405+2406 / 2402+2403 — тільки вона (інша сітка на тому ж pt); інакше інші id (1815…, 1854…).
const FB_TEAM1_TOTAL_UI_PAIR = new Set([2405, 2406]);
const FB_TEAM2_TOTAL_UI_PAIR = new Set([2402, 2403]);
// Exact total sets (BO3: lines "2" / "3") — Fonbet UI: Yes / No per line.
const FB_EXACT_TOTAL_SETS = new Set([9284, 9285, 9287, 9288]);

// Statistics block: Over/Under on sets / tie-breaks (Fonbet labels, not raw pt).
const FB_STATS_SETS_TB = new Set([671, 673]);
const FB_STATS_SETS_COUNT = new Set([917, 918]);

// Binary props (Statistics / some Special rows): low factor id of the pair → line template ({p1}/{p2} = event team names).
const FB_BINARY_PROP_LINE = new Map([
  [9294, '{p1} to win a set'],
  [9991, '{p2} to win a set'],
  [9994, 'Both players to win a set'],
  [9997, 'Both to win a set'],
  [10006, 'Both players to win a set and {p1} to win the match'],
  [10012, 'Both players to win a set and {p2} to win the match'],
]);

// Result + Total games combo markets (3-way conditionals).
// Specific sub-category of each factor ID is unknown without UI inspection — emit with [f=XXXX]
// suffix so user can identify in Fonbet's UI and rename.
const FB_RESULT_TOTAL = new Set([
  888, 889, 1050, 1051, 1906, 1908, 1951, 1953,
  4925, 4926, 4928, 4929, 4931, 4932, 4934, 4935,
  4949, 4950, 4952, 4953, 4955, 4956, 4958, 4959,
  10377, 10378, 10380, 10381, 10383, 10384, 10386, 10387,
  10389, 10390, 10395, 10396, 10398, 10399,
  9315, 9316, 9318, 9319, 9321, 9322, 9324, 9325,
]);

// Binary specials (yes/no props like "will there be a tiebreak", "straight sets", etc.)
// Semantics unknown without UI — emit each pair as a separate market with [f=XXXX] suffix.
const FB_STATISTICS = new Set([
  9294, 9295,
  9991, 9992, 9994, 9995, 9997, 9998,
  10006, 10007, 10009, 10010, 10012, 10013, 10015, 10016,
  10018, 10019, 10021, 10022,
  10269, 10270, 10272, 10273, 10275, 10276, 10278, 10279,
]);

// 1st-set-specific statistics (runs of no-pt factors representing intermediate states).
// Factors 955–968 are handled separately as `Correct score in 1st set` (split by winner).
const FB_STATS_1ST_SET_RUN = new Set([
  2980, 2981, 2982, 2983, 2984, 2986, 2987, 2988, 2989, 2990, 2991, 2992,
]);

// Per-factor exact-games outcomes in 1st set (pt="N" where N is exact game count).
const FB_STATS_EXACT_GAMES = new Set([
  589, 590, 591,
  1717, 1920, 1927, 1931,
  1916, 1980, 1981, 1983, 1984, 1986, 1987, 1989, 1990, 1992, 1993,
]);

// Range totals in 1st set (pt="6 or 7", "7 or 8", "7-9" etc).
const FB_STATS_RANGE = new Set([1924, 1925, 1926, 1935, 1939, 1943, 5352, 5353]);

// Score states "1:1", "2:2", etc. within 1st set (tiebreak paths).
const FB_SCORE_STATES = new Set([9245, 9246, 9248, 9249, 9251, 9252, 9671, 9672, 9674, 9675, 9677, 9678]);

/** pt на кшталт "1>2", "1 = 2" — окремі рядки yes/no в "Sets comparison" (не сітка 2:0). */
function fbPtIsSetsComparisonYesNo(pt) {
  if (pt == null) return false;
  const c = String(pt).replace(/\s+/g, '').trim();
  return /^\d+[><=]\d+$/.test(c);
}

/** Стабільний порядок ліній: 1>2 перед 1=2 перед 1<2. */
function fbSetsCmpYesNoKeyOrder(a, b) {
  const rank = (/** @type {string} */ k) => {
    if (k.includes('>')) return 0;
    if (k.includes('=')) return 1;
    if (k.includes('<')) return 2;
    return 3;
  };
  const ra = rank(a);
  const rb = rank(b);
  if (ra !== rb) return ra - rb;
  return a.localeCompare(b, 'en');
}

/**
 * Lookup table: factor ID → category key.
 * Returns null for unrecognized IDs (those get the "Other" bucket).
 * @param {number} f
 * @param {number} level
 * @param {number | null} p
 * @param {string | null} [pt]
 * @returns {string | null}
 */
function fbCategoryForFactor(f, level, p, pt = null) {
  if (f === FB_RESULT.team1 || f === FB_RESULT.team2) return 'result';
  if (FB_CORRECT_SCORE_P1.has(f)) return 'correct_score_p1';
  if (FB_CORRECT_SCORE_P2.has(f)) return 'correct_score_p2';
  if (FB_CORRECT_SCORE_1ST_P1.has(f)) return 'correct_score_1st_p1';
  if (FB_CORRECT_SCORE_1ST_P2.has(f)) return 'correct_score_1st_p2';
  if (FB_SET1_MATCH_IDS.has(f)) return 'set_match';
  if (FB_SETS_COMPARISON_IDS.has(f)) {
    if (fbPtIsSetsComparisonYesNo(pt)) return 'sets_cmp_yesno';
    return 'sets_comparison';
  }
  if (FB_SET_HANDICAP.has(f) && level === 1 && p != null && Math.abs(p) / 100 <= FB_SET_HANDICAP_MAX_ABS_P) {
    return 'set_handicap';
  }
  if (FB_HANDICAP.has(f) || FB_SET_HANDICAP.has(f)) return 'handicap';
  if (FB_TEAM1_TOTAL.has(f)) return 'team1_total';
  if (FB_TEAM2_TOTAL.has(f)) return 'team2_total';
  if (FB_TOTAL_GAMES.has(f)) return 'total_games';
  if (FB_EXACT_TOTAL_SETS.has(f)) return 'exact_total_sets';
  if (FB_STATS_SETS_TB.has(f) || FB_STATS_SETS_COUNT.has(f)) return 'statistics_sets_ou';
  if (FB_RESULT_TOTAL.has(f)) return 'result_total';
  if (FB_STATISTICS.has(f)) return 'statistics';
  if (FB_STATS_1ST_SET_RUN.has(f)) return 'stats_run';
  if (FB_STATS_EXACT_GAMES.has(f)) return 'stats_exact';
  if (FB_STATS_RANGE.has(f)) return 'stats_range';
  if (FB_SCORE_STATES.has(f)) return 'score_states';
  return null;
}

/**
 * Check if two odds form a complementary book pair (margin typically 3–15%).
 * @param {number} va
 * @param {number} vb
 */
function fbIsComplementaryPair(va, vb) {
  if (!(va > 1) || !(vb > 1)) return false;
  const sum = 1 / va + 1 / vb;
  return sum >= 1.02 && sum <= 1.18;
}

/** Чвертьові лінії (+/- *.25 / *.75) — окремий маркет «Asian handicap» у Fonbet; *.5 / цілі — «Handicap». */
function fbSpreadIsAsianQuarterLine(spread) {
  const t = String(spread).trim().replace(/^[+\-]/, '');
  const n = Number(t);
  if (!Number.isFinite(n)) return false;
  const cents = Math.round(Math.abs(n) * 100) % 100;
  return cents === 25 || cents === 75;
}

/**
 * Set ‑ Match grid (1017–1020): ascending `f` → 1/1, 1/2, 2/1, 2/2.
 * @param {{ f: number, v: number }[]} sortedByF
 * @returns {string[]}
 */
function fbSetMatchGridLabels(sortedByF) {
  return sortedByF.length === 4 ? [...FB_SET_MATCH_LABELS_4] : sortedByF.map((x) => `f${x.f}`);
}

/**
 * «Score after 2 sets» grid (9260–9263, без pt): ascending `f` → 2:0, 1-1, …
 * @param {{ f: number, v: number }[]} sortedByF
 * @returns {string[]}
 */
function fbSetsComparisonGridLabels(sortedByF) {
  const n = sortedByF.length;
  if (n === 4) return [...FB_SETS_COMPARISON_LABELS_4];
  if (n === 3) return [...FB_SETS_COMPARISON_LABELS_3];
  return sortedByF.map((x) => `f${x.f}`);
}

/** @param {Record<string, unknown>} factor */
function fbPickFactorText(factor) {
  for (const k of ['name', 'caption', 'title', 'nm', 't', 'outcomeName', 'label', 'text']) {
    const v = factor[k];
    if (typeof v === 'string' && v.trim()) return v.trim();
  }
  return null;
}

/**
 * @param {string} tmpl
 * @param {string} p1
 * @param {string} p2
 */
function fbFormatBinaryLineTemplate(tmpl, p1, p2) {
  return tmpl.replace(/\{p1\}/g, p1).replace(/\{p2\}/g, p2);
}

/**
 * Pair factors sharing the same (pt, p) bucket.
 * Sorts by factor ID, greedily pairs each unused factor with the nearest later
 * factor that forms a complementary odds pair. Returns pairs + unpaired singles.
 * @param {{ f: number, v: number, pt: string | null, p: number | null, text?: string | null }[]} factors
 * @returns {{ pairs: [typeof factors[0], typeof factors[0]][], singles: typeof factors[0][] }}
 */
function fbPairBucket(factors) {
  const sorted = [...factors].sort((a, b) => a.f - b.f);
  const used = new Set();
  /** @type {[typeof factors[0], typeof factors[0]][]} */
  const pairs = [];
  for (let i = 0; i < sorted.length; i++) {
    if (used.has(sorted[i].f)) continue;
    for (let j = i + 1; j < sorted.length; j++) {
      if (used.has(sorted[j].f)) continue;
      if (fbIsComplementaryPair(sorted[i].v, sorted[j].v)) {
        pairs.push([sorted[i], sorted[j]]);
        used.add(sorted[i].f);
        used.add(sorted[j].f);
        break;
      }
    }
  }
  const singles = sorted.filter((x) => !used.has(x.f));
  return { pairs, singles };
}

/**
 * Detect consecutive factor-ID runs in no-pt factors (e.g. 943-946, 1017-1020).
 * @param {{ f: number, v: number }[]} factors
 * @param {number} [minLen=3]
 * @returns {{ f: number, v: number }[][]}
 */
function fbDetectRuns(factors, minLen = 3) {
  const sorted = [...factors].sort((a, b) => a.f - b.f);
  /** @type {{ f: number, v: number }[][]} */
  const runs = [];
  for (const x of sorted) {
    const last = runs[runs.length - 1];
    if (last && x.f === last[last.length - 1].f + 1) last.push(x);
    else runs.push([x]);
  }
  return runs.filter((r) => r.length >= minLen);
}

/**
 * Fonbet-specific extractor.
 * Detects format by presence of customFactors[].e + factors[].f + factors[].v.
 * Emits one MarketRow per market-line; markets are grouped upstream by marketName.
 * @param {unknown} json
 * @returns {MarketRow[] | null}
 */
function tryExtractFonbet(json) {
  if (!json || typeof json !== 'object') return null;
  const top = /** @type {Record<string, unknown>} */ (json);
  if (!Array.isArray(top.customFactors) || !top.customFactors.length) return null;
  const firstCf = top.customFactors[0];
  if (!firstCf || typeof firstCf !== 'object') return null;
  const firstCfObj = /** @type {Record<string, unknown>} */ (firstCf);
  if (!Array.isArray(firstCfObj.factors) || !firstCfObj.factors.length) return null;
  const ff = /** @type {Record<string, unknown>} */ (firstCfObj.factors[0]);
  if (typeof ff.f !== 'number' || typeof ff.v !== 'number') return null;

  // Build event map: id → { displayName, level, parentId }
  /** @type {Map<number, { displayName: string, level: number, parentId: number | null, team1: string, team2: string }>} */
  const eventMap = new Map();
  let mainTeam1 = '';
  let mainTeam2 = '';
  if (Array.isArray(top.events)) {
    for (const evRaw of top.events) {
      if (!evRaw || typeof evRaw !== 'object') continue;
      const ev = /** @type {Record<string, unknown>} */ (evRaw);
      const id = typeof ev.id === 'number' ? ev.id : null;
      if (!id) continue;
      const level = typeof ev.level === 'number' ? ev.level : 1;
      const t1 = typeof ev.team1 === 'string' ? ev.team1.trim() : '';
      const t2 = typeof ev.team2 === 'string' ? ev.team2.trim() : '';
      const name =
        (typeof ev.name === 'string' && ev.name.trim()) ||
        (t1 && t2 ? `${t1} - ${t2}` : '') ||
        String(id);
      const parentId = typeof ev.parentId === 'number' ? ev.parentId : null;
      eventMap.set(id, { displayName: name, level, parentId, team1: t1, team2: t2 });
      if (level === 1) { mainTeam1 = t1; mainTeam2 = t2; }
    }
  }

  /** @type {MarketRow[]} */
  const rows = [];
  /** @type {Set<string>} */
  const seenSigs = new Set();

  /**
   * @param {string} marketName
   * @param {string | null} line
   * @param {{ f: number, v: number }[]} factorOutcomes
   * @param {string[] | undefined} outcomeLabels
   * @param {FonbetStructuredHcpLeg[] | undefined} structuredHcp — Databet-like legs (Player1/Player2 + handicap + label); prices from `factorOutcomes`.
   */
  function addRow(marketName, line, factorOutcomes, outcomeLabels, structuredHcp) {
    if (!factorOutcomes.length) return;
    const prices = factorOutcomes.map((o) => String(o.v));
    const sig = `${marketName}\x00${line ?? ''}\x00${prices.join(',')}`;
    if (seenSigs.has(sig)) return;
    seenSigs.add(sig);
    const marketId = Math.min(...factorOutcomes.map((o) => o.f));
    /** @type {MarketRow} */
    const row = { marketName, line: line || null, prices, marketId };
    if (outcomeLabels && outcomeLabels.length === prices.length) row.outcomeLabels = outcomeLabels;
    if (structuredHcp && structuredHcp.length === prices.length) {
      row.outcomes = structuredHcp.map((leg, i) => ({
        side: leg.side,
        handicap: leg.handicap,
        label: leg.label,
        price: prices[i],
      }));
    }
    rows.push(row);
  }

  for (const cfRaw of top.customFactors) {
    if (!cfRaw || typeof cfRaw !== 'object') continue;
    const cf = /** @type {Record<string, unknown>} */ (cfRaw);
    const eventId = typeof cf.e === 'number' ? cf.e : null;
    if (!eventId) continue;
    const ev = eventMap.get(eventId);
    if (!ev || !Array.isArray(cf.factors)) continue;

    // Sub-event suffix: "Total games" (main) vs "Total games in 1st set".
    // Only 1st-set sub-events are currently known; other level>1 events fall back
    // to the original event name as suffix.
    const subSuffix =
      ev.level > 1
        ? /^1st\s*set$/i.test(ev.displayName)
          ? ' in 1st set'
          : ` in ${ev.displayName}`
        : '';

    /** @type {{ f: number, v: number, pt: string | null, p: number | null, text: string | null }[]} */
    const normFactors = [];
    for (const factorRaw of cf.factors) {
      if (!factorRaw || typeof factorRaw !== 'object') continue;
      const factor = /** @type {Record<string, unknown>} */ (factorRaw);
      const f = typeof factor.f === 'number' ? factor.f : null;
      const v = typeof factor.v === 'number' ? factor.v : null;
      if (f === null || v === null || !Number.isFinite(v) || v <= 1) continue;
      const pt = factor.pt != null ? String(factor.pt).trim() : null;
      const p = typeof factor.p === 'number' ? factor.p : null;
      const text = fbPickFactorText(factor);
      normFactors.push({ f, v, pt, p, text });
    }

    // Bucket factors by our category taxonomy.
    /** @type {Map<string, typeof normFactors>} */
    const byCat = new Map();
    /** @type {typeof normFactors} */
    const unknown = [];
    // Fonbet: pt у factor (customFactors) на кшталт "1>2", "1 = 2" — бінар yes/no у маркеті "Sets comparison".
    const SET_CMP_PT = /^\d+[><=]\d+$/;
    for (const fx of normFactors) {
      const cat = fbCategoryForFactor(fx.f, ev.level, fx.p, fx.pt);
      if (!cat) {
        const compact = fx.pt != null ? String(fx.pt).replace(/\s+/g, '').trim() : '';
        if (compact && SET_CMP_PT.test(compact)) {
          if (!byCat.has('sets_cmp_yesno')) byCat.set('sets_cmp_yesno', []);
          /** @type {typeof normFactors} */ (byCat.get('sets_cmp_yesno')).push(fx);
          continue;
        }
        unknown.push(fx);
        continue;
      }
      if (!byCat.has(cat)) byCat.set(cat, []);
      /** @type {typeof normFactors} */ (byCat.get(cat)).push(fx);
    }

    const t1Label = mainTeam1 || 'Player 1';
    const t2Label = mainTeam2 || 'Player 2';

    // ===== Result =====
    const resultBucket = byCat.get('result') || [];
    if (resultBucket.length >= 2) {
      const sorted = [...resultBucket].sort((a, b) => a.f - b.f);
      addRow(`Result${subSuffix}`, null, sorted, [t1Label, t2Label]);
    }

    // ===== Correct score — two separate markets by scope (never merge match + set into one): =====
    // • "Correct score" — тільки весь матч (BO3: 943/944 потім 945/946), лише на main event.
    // • "Correct score in Nth set" — тільки відповідний сабівент (955–961 потім 962–968 на 1st set).
    // У кожному маркеті зліва ісходи P1, потім P2 (один рядок з усіма коефіцієнтами).
    /**
     * @param {typeof normFactors} p1b
     * @param {typeof normFactors} p2b
     * @param {Map<number, string>} map1
     * @param {Map<number, string>} map2
     * @param {string} marketTitle
     */
    function emitCorrectScoreMerged(p1b, p2b, map1, map2, marketTitle) {
      if (!p1b.length && !p2b.length) return;
      const s1 = [...p1b].sort((a, b) => a.f - b.f);
      const s2 = [...p2b].sort((a, b) => a.f - b.f);
      const factors = [...s1, ...s2];
      const labels = [
        ...s1.map((x) => map1.get(x.f) || `f${x.f}`),
        ...s2.map((x) => map2.get(x.f) || `f${x.f}`),
      ];
      addRow(marketTitle, null, factors, labels);
    }
    emitCorrectScoreMerged(
      byCat.get('correct_score_p1') || [],
      byCat.get('correct_score_p2') || [],
      FB_CORRECT_SCORE_P1,
      FB_CORRECT_SCORE_P2,
      'Correct score',
    );
    emitCorrectScoreMerged(
      byCat.get('correct_score_1st_p1') || [],
      byCat.get('correct_score_1st_p2') || [],
      FB_CORRECT_SCORE_1ST_P1,
      FB_CORRECT_SCORE_1ST_P2,
      subSuffix ? `Correct score${subSuffix}` : 'Correct score in 1st set',
    );

    // ===== Score after 2 sets — сітка 926x без pt (2:0 / 1-1 / 0:2) — не плутати з «Sets comparison» =====
    const scBucket = byCat.get('sets_comparison') || [];
    if (scBucket.length) {
      const sorted = [...scBucket].sort((a, b) => a.f - b.f);
      const labels = fbSetsComparisonGridLabels(sorted);
      addRow(`Score after 2 sets${subSuffix}`, null, sorted, labels);
    }
    const scYesNo = byCat.get('sets_cmp_yesno') || [];
    if (scYesNo.length) {
      /** @type {Map<string, typeof normFactors>} */
      const byPt = new Map();
      for (const x of scYesNo) {
        const k = x.pt != null ? String(x.pt).replace(/\s+/g, '').trim() : '';
        if (!k) continue;
        if (!byPt.has(k)) byPt.set(k, []);
        /** @type {typeof normFactors} */ (byPt.get(k)).push(x);
      }
      const ptKeys = [...byPt.keys()].sort(fbSetsCmpYesNoKeyOrder);
      for (const ptKey of ptKeys) {
        const list = /** @type {typeof normFactors} */ (byPt.get(ptKey));
        const sorted = [...list].sort((a, b) => a.f - b.f);
        const used = new Set();
        for (let i = 0; i < sorted.length; i++) {
          if (used.has(sorted[i].f)) continue;
          for (let j = i + 1; j < sorted.length; j++) {
            if (used.has(sorted[j].f)) continue;
            if (fbIsComplementaryPair(sorted[i].v, sorted[j].v)) {
              used.add(sorted[i].f);
              used.add(sorted[j].f);
              const ordered =
                sorted[i].f < sorted[j].f ? [sorted[i], sorted[j]] : [sorted[j], sorted[i]];
              addRow(`Sets comparison${subSuffix}`, ptKey, ordered, ['yes', 'no']);
              break;
            }
          }
        }
      }
    }

    // ===== Set ‑ Match — сітка 1017–1020 (1/1, 1/2, 2/1, 2/2) =====
    const smBucket = byCat.get('set_match') || [];
    if (smBucket.length) {
      const sortedF = [...smBucket].sort((a, b) => a.f - b.f);
      const labels = fbSetMatchGridLabels(sortedF);
      addRow(`Set - Match${subSuffix}`, null, sortedF, labels);
    }

    /**
     * @param {typeof normFactors[0]} fx
     */
    function handicapPtFromFactor(fx) {
      if (fx.pt && /^[+\-]/.test(fx.pt)) return fx.pt;
      if (fx.p == null) return '+0';
      const p = fx.p;
      return p < 0 ? `-${Math.abs(p) / 100}` : `+${Math.abs(p) / 100}`;
    }

    // Helper: group a signed-pt bucket into complementary ±pt pairs and emit.
    //
    // Game handicap: зазвичай P1 (−) / P2 (+). Друга сітка того ж |p| у Fonbet SPA йде дзеркально:
    // перша колонка P1 (+0.5), друга P2 (−0.5) — коли молодший за f фактор має p>0, лишаємо
    // порядок lo→P1, hi→P2 (як set-handicap mirror).
    //
    // Set handicap: two factor pairs (e.g. 2421/2422 vs 2424/2425) are the same |p| but different
    // UI rows — one row favours "P1 -1.5" (2:0), the other "P1 +1.5" (≥1 set). For 2424/2425 we
    // keep Fonbet order (lower f = first column); for other pairs we apply the same P1(-)/P2(+)
    // normalization as game handicap.
    /**
     * @param {typeof normFactors} bucket
     * @param {string} marketName — Set handicap / або «Handicap» для ігор без чвертьових ліній
     * @param {boolean} isSetHandicap
     * @param {string | null} [marketGameAsian] — якщо задано: рядки з *.25/*.75 → окремий маркет (Asian set/game handicap).
     */
    function emitSignedHandicap(bucket, marketName, isSetHandicap, marketGameAsian = null) {
      /** @type {Map<number, typeof normFactors>} */
      const byAbsP = new Map();
      for (const x of bucket) {
        if (x.p == null) continue;
        const absP = Math.abs(x.p);
        if (!byAbsP.has(absP)) byAbsP.set(absP, []);
        /** @type {typeof normFactors} */ (byAbsP.get(absP)).push(x);
      }
      for (const [, list] of byAbsP) {
        const sorted = [...list].sort((a, b) => a.f - b.f);
        const used = new Set();
        for (const a of sorted) {
          if (used.has(a.f)) continue;
          const mate = sorted.find((b) => b.f !== a.f && !used.has(b.f) && b.p != null && a.p != null && b.p + a.p === 0);
          if (!mate) continue;
          used.add(a.f); used.add(mate.f);
          const ordered = [a, mate].sort((x, y) => x.f - y.f);
          const lo = ordered[0];
          const hi = ordered[1];
          const mirrorUiPair =
            isSetHandicap &&
            FB_SET_HANDICAP_MIRROR_ROW_PAIR.has(a.f) &&
            FB_SET_HANDICAP_MIRROR_ROW_PAIR.has(mate.f);
          const gameHandicapFonbetMirrorUi =
            !isSetHandicap && lo.p != null && lo.p > 0;

          /** @type {FonbetStructuredHcpLeg[]} */
          let structuredHcp;
          /** @type {[typeof normFactors[0], typeof normFactors[0]]} */
          let outcomesCanon;
          /** @type {string} */
          let spread;

          if (mirrorUiPair || gameHandicapFonbetMirrorUi) {
            const hLo = handicapPtFromFactor(lo);
            const hHi = handicapPtFromFactor(hi);
            outcomesCanon = [lo, hi];
            spread = hLo;
            structuredHcp = [
              { side: 'Player1', handicap: hLo, label: `Player1 (${hLo})` },
              { side: 'Player2', handicap: hHi, label: `Player2 (${hHi})` },
            ];
          } else {
            const neg = lo.p != null && lo.p < 0 ? lo : hi;
            const pos = lo.p != null && lo.p < 0 ? hi : lo;
            const hNeg = handicapPtFromFactor(neg);
            const hPos = handicapPtFromFactor(pos);
            outcomesCanon = [neg, pos];
            spread = hNeg;
            structuredHcp = [
              { side: 'Player1', handicap: hNeg, label: `Player1 (${hNeg})` },
              { side: 'Player2', handicap: hPos, label: `Player2 (${hPos})` },
            ];
          }
          const labels = structuredHcp.map((s) => s.label);
          const rowMarket =
            marketGameAsian != null && fbSpreadIsAsianQuarterLine(spread) ? marketGameAsian : marketName;
          addRow(rowMarket, spread, outcomesCanon, labels, structuredHcp);
        }
      }
    }

    // ===== Set handicap — *.5 / цілі → «Set handicap»; *.25 / *.75 → «Asian set handicap» =====
    const setHcapBucket = byCat.get('set_handicap') || [];
    if (setHcapBucket.length) {
      emitSignedHandicap(setHcapBucket, `Set handicap${subSuffix}`, true, `Asian set handicap${subSuffix}`);
    }

    // ===== Handicap (game) — *.5 / цілі → «Handicap»; *.25 / *.75 → «Asian handicap» =====
    const hcapBucket = byCat.get('handicap') || [];
    if (hcapBucket.length) {
      emitSignedHandicap(hcapBucket, `Handicap${subSuffix}`, false, `Asian handicap${subSuffix}`);
    }

    // Helper: emit Over/Under per pt-threshold from a bucket of total factors.
    // Один ряд на pt, якщо API повертає кілька комплементарних пар на той самий поріг.
    /**
     * @param {typeof normFactors} bucket
     * @param {string} marketName
     * @param {'over' | 'under' | 'player1' | 'player2'} side0
     * @param {'over' | 'under' | 'player1' | 'player2'} side1
     * @param {Set<number> | null} [preferPairFactorIds] — якщо є хоч одна комплементарна пара з обох f у цьому set, беремо лише такі пари; інакше всі пари (інакше губляться лінії, коли на pt «сиротині» лише 2405 або лише 1854/1871).
     */
    function emitTotalBucket(bucket, marketName, side0 = 'over', side1 = 'under', preferPairFactorIds = null) {
      /** @type {Map<string, typeof normFactors>} */
      const byPt = new Map();
      for (const x of bucket) {
        if (!x.pt) continue;
        if (!byPt.has(x.pt)) byPt.set(x.pt, []);
        /** @type {typeof normFactors} */ (byPt.get(x.pt)).push(x);
      }
      for (const [pt, list] of byPt) {
        const sorted = [...list].sort((a, b) => a.f - b.f);
        // «Team totals games» у SPA: пари 2405+2406 / 2402+2403. На тому ж pt часто є ще 974/976 або 978/980
        // з іншими коеф. — вони проходять fbIsComplementaryPair, а 2402/2403 інколи ні (інший марджин), і тоді
        // обиралась хибна пара (напр. 8.5 → 1.60/2.05 замість 1.87/1.83).
        const preferUiPlayerTotals =
          preferPairFactorIds === FB_TEAM1_TOTAL_UI_PAIR || preferPairFactorIds === FB_TEAM2_TOTAL_UI_PAIR;
        if (preferUiPlayerTotals && preferPairFactorIds) {
          const uiIds = [...preferPairFactorIds];
          const fxA = sorted.find((z) => z.f === uiIds[0]);
          const fxB = sorted.find((z) => z.f === uiIds[1]);
          if (fxA && fxB && fxA.v > 1 && fxB.v > 1) {
            if (
              preferPairFactorIds === FB_TEAM1_TOTAL_UI_PAIR &&
              ev.level === 1 &&
              String(pt).trim() === '10.5'
            ) {
              continue;
            }
            const lo = fxA.f < fxB.f ? fxA : fxB;
            const hi = fxA.f < fxB.f ? fxB : fxA;
            addRow(marketName, pt, [lo, hi], [side0, side1]);
            continue;
          }
        }
        /** @type {[typeof normFactors[0], typeof normFactors[0]][]} */
        const pairs = [];
        for (let i = 0; i < sorted.length; i++) {
          for (let j = i + 1; j < sorted.length; j++) {
            if (fbIsComplementaryPair(sorted[i].v, sorted[j].v)) {
              pairs.push([sorted[i], sorted[j]]);
            }
          }
        }
        if (!pairs.length) continue;
        /**
         * @param {[typeof normFactors[0], typeof normFactors[0]]} pair
         */
        const pairIsPreferredUi = (pair) => {
          if (!preferPairFactorIds || preferPairFactorIds.size < 2) return false;
          return preferPairFactorIds.has(pair[0].f) && preferPairFactorIds.has(pair[1].f);
        };

        /** @type {typeof pairs} */
        let workPairs = pairs;
        if (preferPairFactorIds) {
          const pref = pairs.filter(pairIsPreferredUi);
          if (pref.length > 0) workPairs = pref;
        }
        workPairs.sort((a, b) => {
          const minA = Math.min(a[0].f, a[1].f);
          const minB = Math.min(b[0].f, b[1].f);
          if (minA !== minB) return minA - minB;
          return Math.max(a[0].f, a[1].f) - Math.max(b[0].f, b[1].f);
        });
        const [x, y] = workPairs[0];
        const lo = x.f < y.f ? x : y;
        const hi = x.f < y.f ? y : x;
        // «Team totals games» у Fonbet: для P1 на матчі часто немає рядка 10.5 у SPA, але API все одно
        // шле комплементарну пару 2405+2406 (або іншу) — дає фантом на кшталт 1.70/1.92 замість відсутнього рядка.
        // P2 при цьому має 10.5 у тому ж блоці (інші id). Пропускаємо лише level-1, щоб не чіпати сабівенти.
        if (
          preferPairFactorIds === FB_TEAM1_TOTAL_UI_PAIR &&
          ev.level === 1 &&
          String(pt).trim() === '10.5'
        ) {
          continue;
        }
        addRow(marketName, pt, [lo, hi], [side0, side1]);
      }
    }

    // ===== Total games — *.5 / цілі → «Total games»; *.25 / *.75 → «Asian total games» (як Handicap) =====
    const tgBucket = byCat.get('total_games') || [];
    if (tgBucket.length) {
      const tgClassic = tgBucket.filter((x) => x.pt != null && !fbSpreadIsAsianQuarterLine(x.pt));
      const tgAsian = tgBucket.filter((x) => x.pt != null && fbSpreadIsAsianQuarterLine(x.pt));
      if (tgClassic.length) emitTotalBucket(tgClassic, `Total games${subSuffix}`, 'over', 'under');
      if (tgAsian.length) emitTotalBucket(tgAsian, `Asian total games${subSuffix}`, 'over', 'under');
    }

    // ===== Player 1 / Player 2 total games (Fonbet «Team totals games») =====
    const t1tBucket = byCat.get('team1_total') || [];
    if (t1tBucket.length) {
      emitTotalBucket(t1tBucket, `Player 1 total games${subSuffix}`, 'over', 'under', FB_TEAM1_TOTAL_UI_PAIR);
    }

    const t2tBucket = byCat.get('team2_total') || [];
    if (t2tBucket.length) {
      emitTotalBucket(t2tBucket, `Player 2 total games${subSuffix}`, 'over', 'under', FB_TEAM2_TOTAL_UI_PAIR);
    }

    // ===== Exact total sets — lines "2", "3", …: Yes / No (not Over/Under) =====
    const exactTsBucket = byCat.get('exact_total_sets') || [];
    if (exactTsBucket.length) {
      emitTotalBucket(exactTsBucket, `Exact total sets${subSuffix}`, 'yes', 'no');
    }

    /**
     * Statistics: "Tie-breaks total 0.5", "Number of sets 2.5", … — Over/Under pairs.
     * @param {typeof normFactors} bucket
     */
    function emitStatisticsSetsOu(bucket) {
      /** @type {Map<string, typeof normFactors>} */
      const byPt = new Map();
      for (const x of bucket) {
        if (!x.pt) continue;
        if (!byPt.has(x.pt)) byPt.set(x.pt, []);
        /** @type {typeof normFactors} */ (byPt.get(x.pt)).push(x);
      }
      for (const [pt, list] of byPt) {
        const ptTrim = String(pt).trim();
        const hasTb = list.some((z) => FB_STATS_SETS_TB.has(z.f));
        const hasNc = list.some((z) => FB_STATS_SETS_COUNT.has(z.f));
        /** @type {string} */
        let line;
        if (hasTb) line = ptTrim === '0.5' ? 'Tie-breaks total 0.5' : `Tie-breaks total ${ptTrim}`;
        else if (hasNc) line = ptTrim === '2.5' ? 'Number of sets 2.5' : `Number of sets ${ptTrim}`;
        else line = `Number of sets ${ptTrim}`;

        const sorted = [...list].sort((a, b) => a.f - b.f);
        const used = new Set();
        for (let i = 0; i < sorted.length; i++) {
          if (used.has(sorted[i].f)) continue;
          for (let j = i + 1; j < sorted.length; j++) {
            if (used.has(sorted[j].f)) continue;
            if (fbIsComplementaryPair(sorted[i].v, sorted[j].v)) {
              used.add(sorted[i].f);
              used.add(sorted[j].f);
              addRow(`Statistics${subSuffix}`, line, [sorted[i], sorted[j]], ['over', 'under']);
              break;
            }
          }
        }
      }
    }

    // Helper: consolidate "bag of factor pairs" into a SINGLE market with many lines.
    // Line text: API `name`/`caption`/… on the factor if present; else catalogued templates
    // (player names from the event); else pt; else "yes (f=X)" / "no (f=Y)" for disambiguation.
    /**
     * @param {typeof normFactors} bucket
     * @param {string} marketName
     * @param {'by_pt' | 'no_pt' | 'runs'} mode
     */
    function emitBag(bucket, marketName, mode) {
      const locP1 = ev.team1 || t1Label;
      const locP2 = ev.team2 || t2Label;
      if (mode === 'runs') {
        const runs = fbDetectRuns(bucket, 3);
        for (const run of runs) {
          const loF = run[0].f;
          const hiF = run[run.length - 1].f;
          const labels = run.map((_, i) => `Outcome ${i + 1} (f=${run[i].f})`);
          addRow(marketName, `f${loF}-${hiF}`, run, labels);
        }
        return;
      }
      /** @type {Map<string, typeof normFactors>} */
      const byKey = new Map();
      for (const x of bucket) {
        const k = mode === 'by_pt' ? `${x.pt ?? ''}|${x.p ?? ''}` : 'all';
        if (!byKey.has(k)) byKey.set(k, []);
        /** @type {typeof normFactors} */ (byKey.get(k)).push(x);
      }
      for (const [, list] of byKey) {
        const { pairs } = fbPairBucket(list);
        for (const [a, b] of pairs) {
          const ordered = /** @type {[typeof normFactors[0], typeof normFactors[0]]} */ (a.f < b.f ? [a, b] : [b, a]);
          const loF = ordered[0].f;
          const tmpl = FB_BINARY_PROP_LINE.get(loF);
          const fromApi = ordered[0].text || ordered[1].text;
          /** @type {string | null} */
          let line = null;
          if (tmpl != null) line = fbFormatBinaryLineTemplate(tmpl, locP1, locP2);
          else if (fromApi) line = fromApi;
          else if (mode === 'by_pt') line = ordered[0].pt || null;
          const useHuman = tmpl != null || Boolean(fromApi);
          const labels = useHuman
            ? ['yes', 'no']
            : [`yes (f=${loF})`, `no (f=${ordered[1].f})`];
          addRow(marketName, line, ordered, labels);
        }
      }
    }

    // ===== Result and total games (combos) — one consolidated market, [f=X] in outcome labels =====
    const rtBucket = byCat.get('result_total') || [];
    if (rtBucket.length) emitBag(rtBucket, `Result and total games${subSuffix}`, 'by_pt');

    // ===== Statistics — sets/tie-break O/U rows + binary specials (yes/no) =====
    const statSetsOuBucket = byCat.get('statistics_sets_ou') || [];
    if (statSetsOuBucket.length) emitStatisticsSetsOu(statSetsOuBucket);

    const statBucket = byCat.get('statistics') || [];
    if (statBucket.length) emitBag(statBucket, `Statistics${subSuffix}`, 'no_pt');

    // ===== 1st-set-specific intermediate-state runs (e.g. 955-968 progression) =====
    const statRunBucket = byCat.get('stats_run') || [];
    if (statRunBucket.length) emitBag(statRunBucket, `Intermediate state${subSuffix}`, 'runs');

    // ===== Exact games in set (pt = "N") — UI: "Exact total games" (in set) =====
    const statExactBucket = byCat.get('stats_exact') || [];
    if (statExactBucket.length) emitBag(statExactBucket, `Exact total games${subSuffix}`, 'by_pt');

    // ===== Range totals (pt="6 or 7") =====
    const statRangeBucket = byCat.get('stats_range') || [];
    if (statRangeBucket.length) emitBag(statRangeBucket, `Total range${subSuffix}`, 'by_pt');

    // ===== Score states (pt="X:X") =====
    const scoreStateBucket = byCat.get('score_states') || [];
    if (scoreStateBucket.length) emitBag(scoreStateBucket, `Score states${subSuffix}`, 'by_pt');

    // ===== Unknown factors — Fonbet UI: "Special" / "Total specials" =====
    if (unknown.length) {
      const noPt = unknown.filter((x) => !x.pt);
      const withPt = unknown.filter((x) => x.pt);
      if (noPt.length) emitBag(noPt, `Special${subSuffix}`, 'no_pt');
      if (withPt.length) emitBag(withPt, `Total specials${subSuffix}`, 'by_pt');
    }
  }

  return rows.length > 0 ? rows : null;
}

/**
 * Extract team1 / team2 from Fonbet events payload (level-1 event).
 * @param {unknown} json
 * @returns {{ team1: string, team2: string } | null}
 */
export function extractFonbetMainTeamsFromJson(json) {
  if (!json || typeof json !== 'object') return null;
  const top = /** @type {Record<string, unknown>} */ (json);
  if (!Array.isArray(top.events)) return null;
  const main = top.events.find(
    (e) => e && typeof e === 'object' && /** @type {{ level?: number }} */ (e).level === 1
  );
  if (!main || typeof main !== 'object') return null;
  const m = /** @type {Record<string, unknown>} */ (main);
  const t1 = typeof m.team1 === 'string' ? m.team1.trim() : '';
  const t2 = typeof m.team2 === 'string' ? m.team2.trim() : '';
  if (!t1 || !t2) return null;
  return { team1: t1, team2: t2 };
}

/**
 * @param {unknown} json
 * @returns {MarketRow[]}
 */
export function extractMarketRowsFromJson(json) {
  // Fast path: Fonbet API format
  const fonbetRows = tryExtractFonbet(json);
  if (fonbetRows) return fonbetRows;
  /** @type {MarketRow[]} */
  const rows = [];
  const seen = new Set();

  /**
   * @param {unknown} o
   * @returns {string | null}
   */
  function pickLine(o) {
    if (o == null || typeof o !== 'object') return null;
    const obj = /** @type {Record<string, unknown>} */ (o);

    // Handle specifiers array [{name, value}, ...] (e.g. databet GraphQL format)
    if (Array.isArray(obj.specifiers) && obj.specifiers.length) {
      const specs = /** @type {{ name: unknown, value: unknown }[]} */ (obj.specifiers);
      // Priority order: hcp > total > handicap > points
      for (const specName of ['hcp', 'total', 'handicap', 'points']) {
        const spec = specs.find((s) => s.name === specName);
        if (spec != null && spec.value != null) {
          const v = spec.value;
          if (typeof v === 'number' && Number.isFinite(v)) return String(v);
          if (typeof v === 'string' && v.trim()) return v.trim();
        }
      }
      // Fallback: any specifier that isn't a set/period indicator
      const skipNames = new Set(['setnr', 'periodnr', 'quarternr', 'set', 'period', 'inningnr']);
      const other = specs
        .filter((s) => !skipNames.has(String(s.name)))
        .map((s) => s.value)
        .filter((v) => v != null && v !== '');
      if (other.length) return other.map(String).join('/');
    }

    const keys = [
      'handicap',
      'line',
      'total',
      'totalValue',
      'points',
      'hcp',
      'specifier',
      'parameter',
      'param',
    ];
    for (const k of keys) {
      if (obj[k] == null) continue;
      const v = obj[k];
      if (typeof v === 'number' && Number.isFinite(v)) return String(v);
      if (typeof v === 'string' && v.trim()) return v.trim();
      if (typeof v === 'object' && v !== null && 'value' in /** @type {object} */ (v)) {
        const inner = /** @type {{ value?: unknown }} */ (v).value;
        if (typeof inner === 'number' && Number.isFinite(inner)) return String(inner);
        if (typeof inner === 'string' && inner.trim()) return inner.trim();
      }
    }
    return null;
  }

  /**
   * @param {unknown} o
   * @returns {string | null}
   */
  function pickName(o) {
    if (o == null || typeof o !== 'object') return null;
    const obj = /** @type {Record<string, unknown>} */ (o);
    const keys = ['name', 'marketName', 'title', 'label', 'marketTitle', 'typeName'];
    for (const k of keys) {
      const v = obj[k];
      if (typeof v === 'string' && v.trim()) return v.trim();
    }
    return null;
  }

  /**
   * @param {unknown} o
   * @returns {unknown[] | null}
   */
  function pickOutcomes(o) {
    if (o == null || typeof o !== 'object') return null;
    const obj = /** @type {Record<string, unknown>} */ (o);
    const keys = ['outcomes', 'selections', 'runners', 'odds', 'prices', 'bets'];
    for (const k of keys) {
      const v = obj[k];
      if (Array.isArray(v) && v.length) return v;
    }
    return null;
  }

  /**
   * @param {unknown} o
   * @returns {string | null}
   */
  function pickPrice(o) {
    if (o == null || typeof o !== 'object') return null;
    const obj = /** @type {Record<string, unknown>} */ (o);
    const keys = ['price', 'odds', 'coefficient', 'coef', 'value', 'k', 'decimal', 'odd'];
    for (const k of keys) {
      const v = obj[k];
      if (typeof v === 'number' && Number.isFinite(v)) return formatPrice(v);
      if (typeof v === 'string' && /^\d/.test(v.trim())) return v.trim();
    }
    return null;
  }

  /**
   * @param {unknown} o
   * @returns {string | null}
   */
  function pickOutcomeLabel(o) {
    if (o == null || typeof o !== 'object') return null;
    const obj = /** @type {Record<string, unknown>} */ (o);
    const keys = ['name', 'label', 'title', 'caption', 'outcomeName', 'selectionName'];
    for (const k of keys) {
      const v = obj[k];
      if (typeof v === 'string' && v.trim()) return v.trim();
    }
    return null;
  }

  /**
   * @param {number} n
   */
  function formatPrice(n) {
    return String(n);
  }

  /**
   * @param {unknown} marketObj
   */
  function tryMarketObject(marketObj) {
    const name = pickName(marketObj);
    const outcomes = pickOutcomes(marketObj);
    if (!name || !outcomes) return;
    const line = pickLine(marketObj);
    /** @type {string[]} */
    const prices = [];
    /** @type {string[]} */
    const outcomeLabels = [];
    for (const oc of outcomes) {
      const p = pickPrice(oc);
      if (!p) continue;
      prices.push(p);
      const lbl = pickOutcomeLabel(oc);
      outcomeLabels.push(lbl || '');
    }
    if (!prices.length) return;
    const sig = JSON.stringify({ name, line, prices });
    if (seen.has(sig)) return;
    seen.add(sig);
    /** @type {MarketRow} */
    const row = { marketName: name, line, prices };
    if (outcomeLabels.length === prices.length && outcomeLabels.some(Boolean)) {
      row.outcomeLabels = outcomeLabels;
    }
    rows.push(row);
  }

  // --- Top-level dispatch ---
  // If the message has [payload.]data.match.markets, extract ONLY from that
  // to avoid contamination from suggestedExpresses / related events.
  if (json != null && typeof json === 'object') {
    const top = /** @type {Record<string, unknown>} */ (json);
    // Resolve data object (direct or via payload wrapper)
    const data =
      (top['data'] != null && typeof top['data'] === 'object' ? top['data'] : null) ??
      (top['payload'] != null && typeof top['payload'] === 'object'
        ? /** @type {Record<string, unknown>} */ (top['payload'])['data']
        : null);

    if (data != null && typeof data === 'object') {
      const d = /** @type {Record<string, unknown>} */ (data);
      const match = d['match'];

      // Case 1: has data.match.markets → targeted extraction only
      if (match != null && typeof match === 'object') {
        const m = /** @type {Record<string, unknown>} */ (match);
        if (Array.isArray(m['markets'])) {
          for (const market of m['markets']) tryMarketObject(market);
          return rows;
        }
      }

      // Case 2: known non-match response types → skip entirely
      const NON_MATCH_KEYS = new Set([
        'suggestedExpresses',
        'featuredZoneConfigs',
        'categorizer',
        'preGeneratedBetsByFilters',
        'sportEventListByFilters',
        'getGamesStatistics',
        'compiledMarketsTabs',
        'marketTemplates',
      ]);
      if (Object.keys(d).some((k) => NON_MATCH_KEYS.has(k))) return rows;
    }
  }

  // --- General extraction (fallback for unknown API shapes) ---
  const seenObjs = new WeakSet();

  /**
   * @param {unknown} node
   */
  function visit(node) {
    if (node == null) return;
    if (Array.isArray(node)) {
      for (const x of node) visit(x);
      return;
    }
    if (typeof node !== 'object') return;
    const obj = /** @type {object} */ (node);
    if (seenObjs.has(obj)) return;
    seenObjs.add(obj);

    tryMarketObject(node);

    const rec = /** @type {Record<string, unknown>} */ (node);
    if (Array.isArray(rec.markets)) {
      for (const m of rec.markets) tryMarketObject(m);
    }

    for (const k of Object.keys(rec)) {
      if (k === 'markets' && Array.isArray(rec.markets)) continue;
      visit(rec[k]);
    }
  }

  visit(json);
  return rows;
}

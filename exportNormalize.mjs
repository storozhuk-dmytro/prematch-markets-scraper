/**
 * Post-process grouped markets: resolve Player1/Player2 from Winner/Match Result,
 * substitute real names → Player1/Player2, add structured outcomes + display strings.
 */

/**
 * @typedef {{ key: string, name: string }} Competitor
 * @typedef {import('./format.mjs').GroupedMarket} GroupedMarket
 * @typedef {import('./format.mjs').LineBlock} LineBlock
 */

/**
 * @param {string} s
 */
function escapeRe(s) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * Databet-style slug: .../match/foo-vs-bar-20-04
 * @param {string} url
 * @returns {[string, string] | null}
 */
export function parsePlayersFromMatchUrl(url) {
  try {
    const u = new URL(url);
    const path = u.pathname;
    const mMatch = path.match(/\/(?:match|prematch\/match)\/([^/]+)/i);
    if (!mMatch) return null;
    let slug = mMatch[1];
    slug = slug.replace(/-\d{2}-\d{2}(?=\/|$)/, '').replace(/-\d{4}-\d{2}-\d{2}(?=\/|$)/, '');
    const vs = slug.match(/^(.+)-vs-(.+)$/i);
    if (!vs) return null;
    return [titleCaseSlug(vs[1]), titleCaseSlug(vs[2])];
  } catch {
    return null;
  }
}

/**
 * @param {string} slugPart
 */
function titleCaseSlug(slugPart) {
  return slugPart
    .split('-')
    .filter(Boolean)
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase())
    .join(' ');
}

/**
 * First outcome = Player1, second = Player2 (align with Winner / Match Result).
 * @param {GroupedMarket[]} grouped
 * @param {string} url
 * @returns {Competitor[] | null}
 */
export function resolveCompetitors(grouped, url) {
  const winner =
    grouped.find((m) => m.name === 'Winner') ??
    grouped.find((m) => m.name === 'Match Result') ??
    grouped.find((m) => m.name === 'Result');
  const labels = winner?.lines?.[0]?.outcomeLabels;
  if (labels && labels.length >= 2 && labels[0] && labels[1]) {
    return [
      { key: 'Player1', name: labels[0].trim() },
      { key: 'Player2', name: labels[1].trim() },
    ];
  }
  const slug = parsePlayersFromMatchUrl(url);
  if (slug) {
    return [
      { key: 'Player1', name: slug[0] },
      { key: 'Player2', name: slug[1] },
    ];
  }
  return null;
}

/**
 * @param {string} text
 * @param {Competitor[]} comps
 */
function applyPlayerAliases(text, comps) {
  if (!comps.length) return text;
  const pairs = comps
    .map((c) => ({ re: new RegExp(escapeRe(c.name), 'gi'), key: c.key }))
    .sort((a, b) => b.re.source.length - a.re.source.length);
  let out = text;
  for (const { re, key } of pairs) {
    out = out.replace(re, key);
  }
  // Collapse runs of whitespace — Databet feeds sometimes ship strings like
  // "{competitor}  Will be behind..." with extra spaces around the placeholder.
  out = out.replace(/\s+/g, ' ').trim();
  return out;
}

/**
 * @param {GroupedMarket[]} grouped
 * @param {Competitor[] | null} comps
 * @returns {GroupedMarket[]}
 */
export function normalizePlayerNamesInMarkets(grouped, comps) {
  if (!comps || !comps.length) {
    return grouped.map((m) => ({
      ...m,
      lines: m.lines.map((lb) => ({ ...lb })),
    }));
  }
  return grouped.map((m) => ({
    ...m,
    name: applyPlayerAliases(m.name, comps),
    lines: m.lines.map((lb) => ({
      ...lb,
      outcomeLabels: lb.outcomeLabels?.map((t) => applyPlayerAliases(t, comps)),
      outcomes: lb.outcomes?.map((o) =>
        o && typeof o === 'object' && 'label' in o
          ? { ...o, label: applyPlayerAliases(String(/** @type {{ label: string }} */ (o).label), comps) }
          : o
      ),
    })),
  }));
}

/**
 * @param {string} nameLower
 */
function detectKind(nameLower) {
  if (nameLower.includes('sets comparison')) return 'sets_comparison';
  if (nameLower.includes('handicap')) return 'handicap';
  if (nameLower.includes('exact total sets')) return 'other';
  if (nameLower.includes('to win') && nameLower.includes('total')) return 'other';
  if (nameLower.includes('result and total')) return 'other';
  if (
    nameLower.includes('total') ||
    nameLower.includes('over/under') ||
    /(^|[-–—])\s*total\b/.test(nameLower)
  ) {
    if (/\bspecial/i.test(nameLower)) return 'other';
    return 'total';
  }
  if (
    nameLower === 'winner' ||
    nameLower === 'match result' ||
    /\bwinner\b/.test(nameLower) ||
    nameLower === 'result' ||
    /^result(?:\s+in\s+.+)?$/.test(nameLower)
  ) {
    return 'winner';
  }
  return 'other';
}

/**
 * @param {string} raw
 */
function stripLineParen(raw) {
  const s = String(raw).trim();
  const m = s.match(/^\((.*)\)$/);
  return (m ? m[1] : s).trim();
}

/**
 * Spread inside parentheses, e.g. "Player1 (-1.5)" → "-1.5"
 * @param {string} lbl
 * @returns {string | null}
 */
function handicapSpreadFromLabel(lbl) {
  const m = String(lbl).match(/\(([+\-]?\d+(?:\.\d+)?)\)/);
  return m ? m[1] : null;
}

/**
 * @param {string} lbl
 * @returns {'Player1' | 'Player2' | null}
 */
function playerSideFromLabel(lbl) {
  const t = String(lbl).trim();
  if (/^Player1\b/i.test(t)) return 'Player1';
  if (/^Player2\b/i.test(t)) return 'Player2';
  return null;
}

/**
 * @param {LineBlock} lb
 * @param {string} marketNameNorm
 */
function enrichLineBlock(lb, marketNameNorm) {
  const prices = lb.prices;
  if (!prices.length) return { ...lb };

  const nameLower = marketNameNorm.toLowerCase();
  const kind = detectKind(nameLower);
  const L = lb.line != null && lb.line !== '' ? stripLineParen(lb.line) : '';
  const ol = lb.outcomeLabels;

  // Sets comparison (Fonbet): binary yes/no per line (e.g. "1>2", "1=2" з поля pt).
  if (kind === 'sets_comparison' && prices.length === 2 && ol?.length === 2) {
    const y0 = String(ol[0]).trim().toLowerCase();
    const y1 = String(ol[1]).trim().toLowerCase();
    if ((y0 === 'yes' && y1 === 'no') || (y0 === 'no' && y1 === 'yes')) {
      /** @type {import('./format.mjs').OutcomeEntry[]} */
      const outcomes = [
        { side: y0 === 'yes' ? 'yes' : 'no', label: String(ol[0]).trim(), price: prices[0] },
        { side: y1 === 'yes' ? 'yes' : 'no', label: String(ol[1]).trim(), price: prices[1] },
      ];
      const lTrim = L.trim();
      const display = lTrim
        ? `(${lTrim}) ${String(ol[0]).trim()} ${prices[0]} / ${String(ol[1]).trim()} ${prices[1]}`
        : `${String(ol[0]).trim()} ${prices[0]} / ${String(ol[1]).trim()} ${prices[1]}`;
      return { ...lb, outcomes, display };
    }
  }

  if (kind === 'winner' && prices.length === 2) {
    const isGameWinner = /game\s*winner/.test(nameLower);
    const lTrim = L.trim();
    const hasIntLine = lTrim !== '' && /^\d+$/.test(lTrim);
    const lbl0 = ol?.[0]?.trim() || 'Player1';
    const lbl1 = ol?.[1]?.trim() || 'Player2';

    /** @type {import('./format.mjs').OutcomeEntry[]} */
    const outcomes = [
      { side: 'Player1', label: lbl0, price: prices[0] },
      { side: 'Player2', label: lbl1, price: prices[1] },
    ];

    let display;
    if (isGameWinner && hasIntLine) {
      display = `Game ${lTrim}: Player1 ${prices[0]} / Player2 ${prices[1]}`;
    } else if (hasIntLine) {
      display = `(${lTrim}) ${lbl0} ${prices[0]} / ${lbl1} ${prices[1]}`;
    } else {
      display = `${lbl0} ${prices[0]} / ${lbl1} ${prices[1]}`;
    }
    return { ...lb, outcomes, display };
  }

  if (kind === 'total' && prices.length === 2 && L) {
    let low0 = 'over';
    let low1 = 'under';
    if (ol?.[0] && ol[1]) {
      if (/under/i.test(ol[0]) && /over/i.test(ol[1])) {
        low0 = 'under';
        low1 = 'over';
      } else if (/over/i.test(ol[0]) && /under/i.test(ol[1])) {
        low0 = 'over';
        low1 = 'under';
      } else if (/under/i.test(ol[0])) {
        low0 = 'under';
        low1 = 'over';
      }
    }
    /** @type {import('./format.mjs').OutcomeEntry[]} */
    const outcomes = [
      { side: low0 === 'over' ? 'over' : 'under', label: low0, price: prices[0] },
      { side: low1 === 'over' ? 'over' : 'under', label: low1, price: prices[1] },
    ];
    const display = `Total: (${L}) ${low0} ${prices[0]} / ${low1} ${prices[1]}`;
    return { ...lb, outcomes, display };
  }

  if (kind === 'handicap' && prices.length === 2) {
    // Fonbet names the match-level games grid "Handicap"; Databet uses "Game handicap".
    const prefix = nameLower.includes('set handicap')
      ? 'Set handicap'
      : /1st\s*set/i.test(marketNameNorm) && nameLower.includes('handicap')
        ? '1st set - Game handicap'
        : nameLower.includes('asian') && nameLower.includes('handicap')
          ? 'Asian handicap'
          : nameLower === 'handicap'
            ? 'Handicap'
            : 'Game handicap';

    // Pre-built Databet-style outcomes (e.g. Fonbet extract with Player1/Player2 + handicap).
    const pre = lb.outcomes;
    if (
      pre?.length === 2 &&
      pre[0]?.side &&
      pre[1]?.side &&
      pre[0].handicap != null &&
      String(pre[0].handicap).trim() !== '' &&
      pre[1].handicap != null &&
      String(pre[1].handicap).trim() !== '' &&
      pre[0].label &&
      pre[1].label
    ) {
      /** @type {import('./format.mjs').OutcomeEntry[]} */
      const outcomes = [
        { ...pre[0], price: prices[0] },
        { ...pre[1], price: prices[1] },
      ];
      const display = `${prefix} ${pre[0].label} ${prices[0]} / ${pre[1].label} ${prices[1]}`;
      return { ...lb, outcomes, display };
    }

    // Databet (and any source) may list "Player1 (-1.5)" / "Player2 (+1.5)" — do not mirror from |line|.
    const h0 = ol?.[0] != null ? handicapSpreadFromLabel(ol[0]) : null;
    const h1 = ol?.[1] != null ? handicapSpreadFromLabel(ol[1]) : null;
    const s0 = ol?.[0] != null ? playerSideFromLabel(ol[0]) : null;
    const s1 = ol?.[1] != null ? playerSideFromLabel(ol[1]) : null;
    if (ol?.length === 2 && h0 != null && h1 != null && s0 && s1) {
      /** @type {import('./format.mjs').OutcomeEntry[]} */
      const outcomes = [
        { side: s0, handicap: h0, label: ol[0], price: prices[0] },
        { side: s1, handicap: h1, label: ol[1], price: prices[1] },
      ];
      const display = `${prefix} ${ol[0]} ${prices[0]} / ${ol[1]} ${prices[1]}`;
      return { ...lb, outcomes, display };
    }

    const abs = L.replace(/^[+\-]/, '') || L;
    /** @type {import('./format.mjs').OutcomeEntry[]} */
    const outcomes = [
      {
        side: 'Player1',
        handicap: `+${abs}`,
        label: `Player1 (+${abs})`,
        price: prices[0],
      },
      {
        side: 'Player2',
        handicap: `-${abs}`,
        label: `Player2 (-${abs})`,
        price: prices[1],
      },
    ];
    const display = `${prefix} Player1 (+${abs}) ${prices[0]} / Player2 (-${abs}) ${prices[1]}`;
    return { ...lb, outcomes, display };
  }

  // Statistics (Fonbet): Over/Under rows with full line text (e.g. "Tie-breaks total 0.5").
  if (
    kind === 'other' &&
    /statistics/i.test(nameLower) &&
    prices.length === 2 &&
    ol?.length === 2 &&
    L
  ) {
    const o0 = String(ol[0]).toLowerCase();
    const o1 = String(ol[1]).toLowerCase();
    const isOu =
      (o0.includes('over') || o1.includes('over')) && (o0.includes('under') || o1.includes('under'));
    if (isOu) {
      let low0 = 'over';
      let low1 = 'under';
      if (ol[0] && ol[1]) {
        if (/under/i.test(ol[0]) && /over/i.test(ol[1])) {
          low0 = 'under';
          low1 = 'over';
        } else if (/over/i.test(ol[0]) && /under/i.test(ol[1])) {
          low0 = 'over';
          low1 = 'under';
        } else if (/under/i.test(ol[0])) {
          low0 = 'under';
          low1 = 'over';
        }
      }
      /** @type {import('./format.mjs').OutcomeEntry[]} */
      const outcomes = [
        { side: low0 === 'over' ? 'over' : 'under', label: low0, price: prices[0] },
        { side: low1 === 'over' ? 'over' : 'under', label: low1, price: prices[1] },
      ];
      const display = `(${L}) ${low0} ${prices[0]} / ${low1} ${prices[1]}`;
      return { ...lb, outcomes, display };
    }
  }

  // Binary yes/no with a proposition in `line` (Fonbet Statistics / Special / similar).
  if (prices.length === 2 && ol?.length === 2 && L) {
    const y0 = String(ol[0]).trim().toLowerCase();
    const y1 = String(ol[1]).trim().toLowerCase();
    if ((y0 === 'yes' && y1 === 'no') || (y0 === 'no' && y1 === 'yes')) {
      /** @type {import('./format.mjs').OutcomeEntry[]} */
      const outcomes = [
        { side: y0 === 'yes' ? 'yes' : 'no', label: String(ol[0]).trim(), price: prices[0] },
        { side: y1 === 'yes' ? 'yes' : 'no', label: String(ol[1]).trim(), price: prices[1] },
      ];
      const display = `(${L}) ${String(ol[0]).trim()} ${prices[0]} / ${String(ol[1]).trim()} ${prices[1]}`;
      return { ...lb, outcomes, display };
    }
  }

  if (ol && ol.length === prices.length && ol.some(Boolean)) {
    /** @type {import('./format.mjs').OutcomeEntry[]} */
    const outcomes = prices.map((p, i) => ({
      side: null,
      label: ol[i] || `Outcome ${i + 1}`,
      price: p,
    }));
    const display = prices.map((p, i) => `${ol[i] || `o${i + 1}`} ${p}`).join(' / ');
    return { ...lb, outcomes, display };
  }

  if (prices.length === 2) {
    /** @type {import('./format.mjs').OutcomeEntry[]} */
    const outcomes = [
      { side: null, label: 'Outcome 1', price: prices[0] },
      { side: null, label: 'Outcome 2', price: prices[1] },
    ];
    const display = `${prices[0]} / ${prices[1]}`;
    return { ...lb, outcomes, display };
  }

  /** @type {import('./format.mjs').OutcomeEntry[]} */
  const outcomes = prices.map((p, i) => ({
    side: null,
    label: `Outcome ${i + 1}`,
    price: p,
  }));
  const display = prices.map((p, i) => `${outcomes[i].label} ${p}`).join(' / ');
  return { ...lb, outcomes, display };
}

/**
 * @param {GroupedMarket[]} grouped
 * @returns {GroupedMarket[]}
 */
export function enrichMarketLines(grouped) {
  return grouped.map((m) => ({
    ...m,
    lines: m.lines.map((lb) => enrichLineBlock(lb, m.name)),
  }));
}

/**
 * @param {GroupedMarket[]} grouped
 * @param {string} url
 * @returns {{ competitors: Competitor[] | null, markets: GroupedMarket[] }}
 */
export function finalizeMarketsExport(grouped, url) {
  const competitors = resolveCompetitors(grouped, url);
  const renamed = normalizePlayerNamesInMarkets(grouped, competitors);
  const markets = enrichMarketLines(renamed);
  return { competitors, markets };
}

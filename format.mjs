/**
 * @typedef {{ side?: 'Player1' | 'Player2' | 'over' | 'under' | 'yes' | 'no' | null, handicap?: string, label: string, price: string }} OutcomeEntry
 * @typedef {{ line: string | null, prices: string[], outcomeLabels?: string[], outcomes?: OutcomeEntry[], display?: string }} LineBlock
 * @typedef {{ name: string, id?: number, lines: LineBlock[] }} GroupedMarket
 */

/**
 * @param {GroupedMarket[]} grouped
 * @returns {string[]}
 */
export function formatMarketsForDisplay(grouped) {
  const out = [];
  for (const m of grouped) {
    const parts = m.lines.map(({ line, prices, display }) => {
      if (display) return display;
      const odds = prices.join('/');
      if (line == null || line === '') return odds;
      const lineDisplay = String(line).trim().startsWith('(') ? String(line).trim() : `(${String(line).trim()})`;
      return `${lineDisplay} - ${odds}`;
    });
    const joined = parts.join(', ');
    const mn = m.name.trim();
    const j = joined.trim();
    const jLow = j.toLowerCase();
    const mnLow = mn.toLowerCase();
    // Skip "Set handicap - Set handicap …" / same leading title as in display
    if (jLow.startsWith(mnLow + ' ') || jLow === mnLow) {
      out.push(j);
    } else {
      out.push(`${mn} - ${joined}`);
    }
  }
  return out;
}

/**
 * @param {{ marketName: string, line: string | null, prices: string[], marketId?: number, outcomeLabels?: string[], outcomes?: OutcomeEntry[] }[]} rows
 * @returns {GroupedMarket[]}
 */
export function groupMarketRows(rows) {
  /** @type {Map<string, { id: number, lines: Map<string, LineBlock> }>} */
  const map = new Map();
  for (const r of rows) {
    if (!map.has(r.marketName)) {
      map.set(r.marketName, { id: r.marketId ?? Infinity, lines: new Map() });
    }
    const entry = map.get(r.marketName);
    if (r.marketId != null && r.marketId < entry.id) entry.id = r.marketId;
    /** @type {LineBlock} */
    const block = { line: r.line, prices: r.prices };
    if (r.outcomeLabels && r.outcomeLabels.length === r.prices.length) {
      block.outcomeLabels = r.outcomeLabels;
    }
    if (r.outcomes && r.outcomes.length === r.prices.length) {
      block.outcomes = r.outcomes;
    }
    // Same display `line` can repeat with different odds (e.g. Fonbet Handicap grid: −1.5/+1.5 and +1.5/−1.5 rows).
    const lineKey = `${r.line ?? ''}\x00${r.prices.join(',')}`;
    entry.lines.set(lineKey, block);
  }
  return [...map.entries()].map(([name, { id, lines }]) => {
    /** @type {GroupedMarket} */
    const g = { name, lines: [...lines.values()] };
    if (Number.isFinite(id)) g.id = id;
    return g;
  });
}

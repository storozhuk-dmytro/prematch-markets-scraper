#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import { chromium } from 'playwright-extra';
import StealthPlugin from 'puppeteer-extra-plugin-stealth';
import { extractMarketRowsFromJson } from './jsonExtract.mjs';
import { formatMarketsForDisplay, groupMarketRows } from './format.mjs';
import { finalizeMarketsExport } from './exportNormalize.mjs';

function printHelp() {
  console.log(`Usage: node scrape.mjs <matchUrl> [moreUrls...] [options]

Options:
  --profile-dir <dir>  Persistent Chrome profile (survives between runs; use --headed first to solve Cloudflare)
  --storage <file>     Playwright storage state (saved cookies/session)
  --headed             Show browser window
  --timeout <ms>       Navigation timeout (default 60000)
  --dump-network <dir> Raw JSON from HTTP responses only (recon). Not the parsed markets list.
  --url-filter <sub>   Only parse responses whose URL contains <sub> (repeatable)
  --json-out <file>    Parsed markets JSON (use this to get markets on disk). Same as --out.
  --out <file>         Alias for --json-out
  --prefer-dom         Merge DOM scrape with API rows
  --no-api             Skip JSON response / WebSocket parsing
  --wait-ms <n>        Extra wait after All tab (default 1500)

Recon (find API URLs locally):
  Run with --dump-network ./dump --headed, open a match, click All; inspect saved *.json
  Then narrow with --url-filter <substring from Network tab>.
`);
}

/**
 * @param {string[]} argv
 */
function parseArgs(argv) {
  const urls = [];
  /** @type {string[]} */
  const urlFilters = [];
  let storage;
  let headed = false;
  let timeout = 60_000;
  let dumpNetwork;
  let jsonOut;
  let preferDom = false;
  let noApi = false;
  let waitMs = 1500;
  let cdpUrl;
  let profileDir;
  let waitForClose = false;

  for (let i = 2; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--help' || a === '-h') return { help: true };
    if (a === '--headed') {
      headed = true;
      continue;
    }
    if (a === '--wait-for-close') {
      waitForClose = true;
      headed = true;
      continue;
    }
    if (a === '--profile-dir') {
      profileDir = argv[++i];
      continue;
    }
    if (a === '--prefer-dom') {
      preferDom = true;
      continue;
    }
    if (a === '--no-api') {
      noApi = true;
      continue;
    }
    if (a === '--storage') {
      storage = argv[++i];
      continue;
    }
    if (a === '--timeout') {
      const v = Number(argv[++i]);
      if (!Number.isFinite(v) || v <= 0) throw new Error(`--timeout must be a positive number`);
      timeout = v;
      continue;
    }
    if (a === '--dump-network') {
      dumpNetwork = argv[++i];
      continue;
    }
    if (a === '--url-filter') {
      urlFilters.push(argv[++i]);
      continue;
    }
    if (a === '--json-out' || a === '--out') {
      jsonOut = argv[++i];
      continue;
    }
    if (a === '--wait-ms') {
      const v = Number(argv[++i]);
      if (!Number.isFinite(v) || v < 0) throw new Error(`--wait-ms must be a non-negative number`);
      waitMs = v;
      continue;
    }
    if (a === '--cdp-url') {
      cdpUrl = argv[++i];
      continue;
    }
    if (a.startsWith('-')) {
      throw new Error(`Unknown option: ${a}`);
    }
    urls.push(a);
  }
  return { urls, storage, headed, timeout, dumpNetwork, urlFilters, jsonOut, preferDom, noApi, waitMs, cdpUrl, profileDir, waitForClose };
}

/**
 * @param {import('./format.mjs').GroupedMarket[][]} list
 * @returns {import('./format.mjs').GroupedMarket[]}
 */
function mergeGrouped(list) {
  /** @type {Map<string, import('./format.mjs').LineBlock[]>} */
  const map = new Map();
  const lineKey = (/** @type {import('./format.mjs').LineBlock} */ lb) =>
    `${lb.line ?? ''}|${lb.prices.join('/')}`;

  for (const groups of list) {
    for (const g of groups) {
      if (!map.has(g.name)) map.set(g.name, []);
      const acc = map.get(g.name);
      const existing = new Set(acc.map(lineKey));
      for (const lb of g.lines) {
        const k = lineKey(lb);
        if (!existing.has(k)) {
          existing.add(k);
          acc.push(lb);
        }
      }
    }
  }
  return [...map.entries()].map(([name, lines]) => ({ name, lines }));
}

/**
 * @param {import('playwright').Page} page
 * @param {{ dumpDir?: string, urlFilters: string[], noApi: boolean }} opts
 */
function attachNetworkCollector(page, opts) {
  /** @type {{ marketName: string, line: string | null, prices: string[], marketId?: number, outcomeLabels?: string[] }[]} */
  let rows = [];
  let seen = new Set();
  let dumpIndex = 0;

  /**
   * @param {{ marketName: string, line: string | null, prices: string[], marketId?: number, outcomeLabels?: string[], outcomes?: unknown[] }[]} newRows
   */
  function addRows(newRows) {
    for (const r of newRows) {
      const sig = JSON.stringify({
        name: r.marketName,
        line: r.line,
        prices: r.prices,
        ol: r.outcomeLabels,
        oc: r.outcomes,
      });
      if (seen.has(sig)) continue;
      seen.add(sig);
      rows.push(r);
    }
  }

  if (opts.dumpDir) {
    fs.mkdirSync(opts.dumpDir, { recursive: true });
  }

  page.on('response', async (response) => {
    const url = response.url();
    if (opts.urlFilters.length && !opts.urlFilters.some((s) => url.includes(s))) return;
    try {
      const ct = (response.headers()['content-type'] || '').toLowerCase();
      if (!ct.includes('json') && !url.endsWith('.json')) return;
      const text = await response.text();
      if (opts.dumpDir) {
        const safe = `${String(++dumpIndex).padStart(4, '0')}_${url.replace(/[^a-z0-9]+/gi, '_').slice(0, 120)}.json`;
        fs.writeFileSync(path.join(opts.dumpDir, safe), text, 'utf8');
      }
      if (opts.noApi) return;
      let json;
      try {
        json = JSON.parse(text);
      } catch {
        return;
      }
      addRows(extractMarketRowsFromJson(json));
    } catch {
      // ignore
    }
  });

  page.on('websocket', (ws) => {
    const u = ws.url();
    if (opts.urlFilters.length && !opts.urlFilters.some((s) => u.includes(s))) return;
    let wsFrameIndex = 0;
    ws.on('framereceived', (event) => {
      try {
        const payload = typeof event.payload === 'string' ? event.payload : '';
        if (!payload.trim().startsWith('{') && !payload.trim().startsWith('[')) return;
        if (opts.dumpDir) {
          const safe = `ws_${String(++wsFrameIndex).padStart(4, '0')}_${u.replace(/[^a-z0-9]+/gi, '_').slice(0, 80)}.json`;
          fs.writeFileSync(path.join(opts.dumpDir, safe), payload, 'utf8');
        }
        if (opts.noApi) return;
        const json = JSON.parse(payload);
        addRows(extractMarketRowsFromJson(json));
      } catch {
        // ignore
      }
    });
  });

  return {
    reset() {
      rows = [];
      seen = new Set();
    },
    snapshotGrouped() {
      return groupMarketRows(rows);
    },
    // Snapshot current rows WITHOUT resetting — used when iterating tabs
    peekGrouped() {
      return groupMarketRows(rows);
    },
  };
}

/**
 * @param {import('playwright').Page} page
 */
async function clickAllTab(page) {
  const candidates = [
    page.getByRole('tab', { name: /^all$/i }),
    page.getByRole('button', { name: /^all$/i }),
    page.locator('text=/^all$/i').first(),
  ];
  for (const loc of candidates) {
    try {
      if ((await loc.count()) > 0 && (await loc.first().isVisible())) {
        await loc.first().click({ timeout: 3000 });
        return true;
      }
    } catch {
      // try next
    }
  }
  return false;
}

/**
 * Find all market tabs (e.g. Match, 1st set, Player props, Special) and click each one.
 * Returns true if at least one tab was found.
 * @param {import('playwright').Page} page
 * @param {number} waitMs - ms to wait after each tab click
 * @param {() => void} onTabLoaded - called after each tab settles (to snapshot network data)
 */
async function clickAllMarketTabs(page, waitMs, onTabLoaded) {
  // Try role=tab first (semantic) — excludes header/nav/footer automatically
  let tabs = page.getByRole('tab');
  let count = await tabs.count().catch(() => 0);

  // Fonbet fallback: tabs inside match/event content area only (not site-wide nav)
  if (count === 0) {
    tabs = page.locator('main [class*="tab" i], main [class*="Tab" i], [class*="event" i] [class*="tab" i]').filter({ hasText: /\w/ });
    count = await tabs.count().catch(() => 0);
  }

  if (count === 0) return false;

  const originUrl = page.url();

  for (let i = 0; i < count; i++) {
    try {
      const tab = tabs.nth(i);
      if (!(await tab.isVisible().catch(() => false))) continue;
      await tab.click({ timeout: 3000 });
      await page.waitForTimeout(waitMs);
      // If click navigated away from the match page, go back
      if (!page.url().startsWith(originUrl.split('?')[0])) {
        await page.goBack({ timeout: 5000 }).catch(() => {});
        continue;
      }
      onTabLoaded();
    } catch {
      // skip unclickable tabs
    }
  }
  return true;
}

/**
 * @param {import('playwright').Page} page
 */
async function extractFromDom(page) {
  return page.evaluate(() => {
    /**
     * @param {string} s
     */
    function isOddToken(s) {
      const t = s.trim();
      if (!/^\d+(\.\d+)?$/.test(t)) return false;
      const n = Number(t);
      return n > 1 && n < 1000;
    }

    const root = document.querySelector('main') ?? document.querySelector('#root') ?? document.body;
    if (!root) return [];

    /** @type {{ title: string, odds: string[] }[]} */
    const blocks = [];
    const headings = root.querySelectorAll('h1,h2,h3,h4,h5,h6,[class*="market" i],[data-testid*="market" i]');

    headings.forEach((h) => {
      const title = (h.textContent || '').split('\n')[0]?.replace(/\s+/g, ' ').trim();
      if (!title || title.length > 200) return;

      let el = h.nextElementSibling;
      let depth = 0;
      const odds = [];
      while (el && depth < 6) {
        const text = (el.textContent || '').trim();
        const tokens = text.split(/[\s\n,|]+/).filter(Boolean);
        for (const tok of tokens) {
          if (isOddToken(tok)) odds.push(tok);
        }
        if (odds.length >= 2) break;
        el = el.nextElementSibling;
        depth++;
      }
      if (title && odds.length >= 2) {
        blocks.push({ title, odds: odds.slice(0, 12) });
      }
    });

    if (blocks.length) return blocks;

    const lines = (root.innerText || '').split('\n').map((l) => l.replace(/\s+/g, ' ').trim()).filter(Boolean);
    /** @type {{ title: string, odds: string[] }[]} */
    const fallback = [];
    for (let i = 0; i < lines.length - 1; i++) {
      const line = lines[i];
      if (line.length > 120) continue;
      const next = lines[i + 1];
      const nums = next.split(/\s+/).filter((t) => isOddToken(t));
      if (nums.length >= 2) {
        fallback.push({ title: line, odds: nums.slice(0, 12) });
        i++;
      }
    }
    return fallback;
  });
}

/**
 * @param {{ title: string, odds: string[] }[]} domBlocks
 */
function domBlocksToGrouped(domBlocks) {
  const rows = domBlocks.map((b) => ({
    marketName: b.title,
    line: null,
    prices: b.odds,
  }));
  return groupMarketRows(rows);
}

/**
 * @param {import('playwright').Page} page
 * @param {{ reset: () => void, snapshotGrouped: () => import('./format.mjs').GroupedMarket[] }} collector
 * @param {string} url
 * @param {ReturnType<typeof parseArgs> & { help?: boolean }} opts
 */
async function scrapeOne(page, collector, url, opts) {
  collector.reset();

  await page.goto(url, { waitUntil: 'domcontentloaded', timeout: opts.timeout });

  // Wait for Cloudflare / bot-check to clear
  const challengeDeadline = Date.now() + 60_000;
  while (Date.now() < challengeDeadline) {
    const title = await page.title().catch(() => '');
    if (!title.toLowerCase().includes('just a moment') && !title.toLowerCase().includes('checking')) break;
    console.error('Waiting for security verification...');
    await page.waitForTimeout(2000);
  }

  await page.waitForTimeout(500);

  if (opts.waitForClose) {
    // Keep browser open until user closes it — useful for solving Cloudflare manually
    // and letting the full SPA load before we snapshot network data.
    console.error('Browser is open. Browse the page, solve any challenge, then CLOSE the browser window to capture data.');
    await page.waitForEvent('close', { timeout: 0 }).catch(() => {});
    // Page is now closed — return whatever was collected via network listener
    return collector.snapshotGrouped();
  }

  // Try "All" tab first (Databet style); if absent, iterate all market tabs (Fonbet style)
  const hadAll = await clickAllTab(page);
  if (hadAll) {
    await page.waitForTimeout(opts.waitMs);
  } else {
    // Always wait --wait-ms even if no tabs found, so network requests can complete
    /** @type {import('./format.mjs').GroupedMarket[][]} */
    const perTabGrouped = [];
    const hadTabs = await clickAllMarketTabs(page, opts.waitMs, () => {
      perTabGrouped.push(collector.peekGrouped());
    });
    if (!hadTabs) await page.waitForTimeout(opts.waitMs);
    // Final snapshot after all tabs
    perTabGrouped.push(collector.peekGrouped());

    const apiGrouped = mergeGrouped(perTabGrouped);
    const domGrouped = domBlocksToGrouped(await extractFromDom(page));

    if (opts.preferDom) return mergeGrouped([apiGrouped, domGrouped]);
    if (apiGrouped.length) return apiGrouped;
    return domGrouped;
  }

  const apiGrouped = collector.snapshotGrouped();
  const domGrouped = domBlocksToGrouped(await extractFromDom(page));

  if (opts.preferDom) {
    return mergeGrouped([apiGrouped, domGrouped]);
  }
  if (apiGrouped.length) {
    return apiGrouped;
  }
  return domGrouped;
}

async function main() {
  let opts;
  try {
    opts = parseArgs(process.argv);
  } catch (e) {
    console.error((e && e.message) || e);
    printHelp();
    process.exit(1);
    return;
  }
  if (opts.help || !opts.urls.length) {
    printHelp();
    process.exit(opts.help ? 0 : 1);
    return;
  }

  chromium.use(StealthPlugin());
  let browser;
  let context;
  let page;
  let cdpConnected = false;

  if (opts.cdpUrl) {
    // Connect to an already-running Chrome instance (bypasses all bot detection)
    browser = await chromium.connectOverCDP(opts.cdpUrl);
    const contexts = browser.contexts();
    context = contexts[0] ?? await browser.newContext();
    const pages = context.pages();
    page = pages[0] ?? await context.newPage();
    cdpConnected = true;
    console.error(`Connected to Chrome via CDP: ${opts.cdpUrl}`);
  } else if (opts.profileDir) {
    // Persistent profile: cookies/localStorage survive between runs.
    // First run with --headed to solve Cloudflare challenge manually; subsequent runs can be headless.
    fs.mkdirSync(opts.profileDir, { recursive: true });
    context = await chromium.launchPersistentContext(opts.profileDir, {
      headless: !opts.headed,
      channel: 'chrome',
      args: ['--disable-blink-features=AutomationControlled'],
    });
    const pages = context.pages();
    page = pages[0] ?? await context.newPage();
  } else {
    browser = await chromium.launch({ headless: !opts.headed, channel: 'chrome' });
    context = await browser.newContext(
      opts.storage ? { storageState: opts.storage } : {}
    );
    page = await context.newPage();
  }

  const collector = attachNetworkCollector(page, {
    dumpDir: opts.dumpNetwork,
    urlFilters: opts.urlFilters,
    noApi: opts.noApi,
  });

  try {
    /** @type {object[]} */
    const results = [];
    for (const url of opts.urls) {
      console.error(`\n--- ${url}`);
      const grouped = await scrapeOne(page, collector, url, opts);
      const { competitors, markets } = finalizeMarketsExport(grouped, url);
      const lines = formatMarketsForDisplay(markets);
      for (const line of lines) console.log(line);
      if (opts.jsonOut) {
        const marketsOut = markets.map((m) => {
          const entry = { name: m.name, ...(m.id != null ? { id: m.id } : {}) };
          return {
            ...entry,
            lines: m.lines.map((lb) => {
              /** @type {Record<string, unknown>} */
              const o = { prices: lb.prices };
              if (lb.line != null && lb.line !== '') o.line = lb.line;
              if (lb.outcomeLabels?.length) o.outcomeLabels = lb.outcomeLabels;
              if (lb.outcomes?.length) o.outcomes = lb.outcomes;
              if (lb.display) o.display = lb.display;
              return /** @type {{ line?: string, prices: string[], outcomeLabels?: string[], outcomes?: unknown[], display?: string }} */ (o);
            }),
          };
        });
        results.push({
          url,
          scrapedAt: new Date().toISOString(),
          ...(competitors ? { competitors } : {}),
          markets: marketsOut,
        });
      }
    }
    if (opts.jsonOut) {
      const output = results.length === 1 ? results[0] : results;
      fs.writeFileSync(opts.jsonOut, JSON.stringify(output, null, 2) + '\n', 'utf8');
      console.error(`Wrote markets JSON to: ${path.resolve(opts.jsonOut)}`);
    } else {
      console.error(
        'Tip: add --out ./markets.json (or --json-out) to save parsed markets to a file. --dump-network only saves raw API responses.'
      );
    }
  } finally {
    if (opts.profileDir) {
      await context.close().catch(() => {});
    } else if (!cdpConnected) {
      await browser.close().catch(() => {});
    }
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});

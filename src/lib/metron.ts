import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const API_BASE = 'https://metron.cloud/api';
const CACHE_DIR = join(process.cwd(), '.cache');

// In-memory cache — persists across HMR reloads within the same dev server process
const _mem = new Map<string, MetronIssue[]>();
const _memComplete = new Set<string>(); // dates where _mem contains the full paginated set

interface CacheFile { complete: true; issues: MetronIssue[] }

function readFileCache(date: string): MetronIssue[] | null {
  const file = join(CACHE_DIR, `metron-${date}.json`);
  if (!existsSync(file)) return null;
  try {
    const parsed = JSON.parse(readFileSync(file, 'utf-8'));
    // Old format was a plain array (possibly incomplete) — discard so we refetch the full set
    if (Array.isArray(parsed)) return null;
    if (parsed?.complete && Array.isArray(parsed.issues) && parsed.issues.length > 0) return parsed.issues;
    return null;
  } catch {
    return null;
  }
}

function writeFileCache(date: string, issues: MetronIssue[]) {
  try {
    if (!existsSync(CACHE_DIR)) mkdirSync(CACHE_DIR, { recursive: true });
    const payload: CacheFile = { complete: true, issues };
    writeFileSync(join(CACHE_DIR, `metron-${date}.json`), JSON.stringify(payload));
  } catch (e) {
    console.warn('[metron] cache write failed:', e);
  }
}

// ── Types ──────────────────────────────────────────────────────────────────

export interface MetronCredit {
  id: number;
  creator: string;
  role: Array<{ id: number; name: string }>;
}

// Returned by the list endpoint — no credits/variants/publisher
interface BaseIssue {
  id: number;
  number: string;
  cover_date: string;
  store_date: string | null;
  image: string | null;
  series: { id: number; name: string; volume: number; year_began: number };
}

// Returned by the detail endpoint — full data
export interface MetronIssue {
  id: number;
  publisher: { id: number; name: string };
  series: { id: number; name: string; sort_name: string; volume: number };
  number: string;
  store_date: string | null;
  cover_date: string;
  image: string | null;
  upc: string;
  credits: MetronCredit[];
  variants: Array<{ name: string; image: string | null; sku: string }>;
}

interface MetronListPage {
  count: number;
  next: string | null;
  previous: string | null;
  results: BaseIssue[];
}

// ── Rate-limit state (module-level; shared across calls within a build) ────

let _burstRemaining = Infinity;
let _burstResetMs = 0;

function readRateLimitHeaders(headers: Headers) {
  const remaining = headers.get('X-RateLimit-Burst-Remaining');
  const reset = headers.get('X-RateLimit-Burst-Reset');
  if (remaining !== null) _burstRemaining = parseInt(remaining, 10);
  if (reset !== null) _burstResetMs = parseInt(reset, 10) * 1000;
}

async function waitForBurstReset() {
  const delay = _burstResetMs - Date.now();
  if (delay > 0) await new Promise(r => setTimeout(r, delay + 200));
}

// ── Fetch wrapper ──────────────────────────────────────────────────────────

async function apiFetch(url: string): Promise<Response> {
  const token = import.meta.env.METRON_API_TOKEN;
  if (!token) throw new Error('METRON_API_TOKEN is not set. Copy .env.example to .env and add your token.');

  if (_burstRemaining <= 1) await waitForBurstReset();

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 8000);
  let res: Response;
  try {
    res = await fetch(url, {
      headers: { Authorization: `Bearer ${token}` },
      signal: controller.signal,
    });
  } finally {
    clearTimeout(timer);
  }

  readRateLimitHeaders(res.headers);

  if (res.status === 429) {
    const retryAfter = Number(res.headers.get('Retry-After') ?? 60) * 1000;
    await new Promise(r => setTimeout(r, retryAfter));
    return apiFetch(url);
  }

  if (!res.ok) throw new Error(`Metron API ${res.status} — ${url}`);
  return res;
}

// ── Public API ─────────────────────────────────────────────────────────────

async function paginateBaseIssues(param: string, limit?: number): Promise<BaseIssue[]> {
  const all: BaseIssue[] = [];
  let url: string | null = `${API_BASE}/issue/?${param}&format=json`;
  while (url) {
    const res = await apiFetch(url);
    const page: MetronListPage = await res.json();
    all.push(...page.results);
    if (limit && all.length >= limit) break;
    url = page.next;
  }
  return all;
}

/**
 * Fetch full issue details for all releases on a given date.
 * Queries both store_date and cover_date, merges deduplicated results,
 * then fetches each detail endpoint sequentially to respect rate limits.
 * Results are cached to disk. Pass `limit` only for lightweight previews.
 */
export async function getIssuesByDate(date: string, limit?: number): Promise<MetronIssue[]> {
  // 1. In-memory — fastest, survives HMR reloads
  if (_memComplete.has(date)) {
    const mem = _mem.get(date)!;
    return limit ? mem.slice(0, limit) : mem;
  }

  // 2. File cache — survives server restarts
  const file = readFileCache(date);
  if (file) {
    _mem.set(date, file);
    _memComplete.add(date);
    return limit ? file.slice(0, limit) : file;
  }

  // 3. Live fetch — query store_date then cover_date, merge deduplicated
  const byStore = await paginateBaseIssues(`store_date=${date}`, limit);
  const byCover = await paginateBaseIssues(`cover_date=${date}`, limit);

  const seen = new Set<number>();
  const allBase: BaseIssue[] = [];
  for (const issue of [...byStore, ...byCover]) {
    if (!seen.has(issue.id)) {
      seen.add(issue.id);
      allBase.push(issue);
    }
  }

  const subset = limit ? allBase.slice(0, limit) : allBase;
  const issues: MetronIssue[] = new Array(subset.length);
  let next = 0;
  const worker = async () => {
    while (true) {
      const i = next++;
      if (i >= subset.length) break;
      const res = await apiFetch(`${API_BASE}/issue/${subset[i].id}/?format=json`);
      issues[i] = await res.json() as MetronIssue;
    }
  };
  const CONCURRENCY = 15;
  await Promise.all(Array.from({ length: Math.min(CONCURRENCY, subset.length) }, worker));

  _mem.set(date, issues);
  if (!limit) _memComplete.add(date);
  writeFileCache(date, issues);
  return issues;
}

// ── Mapping helpers ────────────────────────────────────────────────────────

function formatReleaseDate(isoDate: string): string {
  const [y, m, d] = isoDate.split('-').map(Number);
  return new Date(y, m - 1, d)
    .toLocaleDateString('en-US', { month: 'short', day: '2-digit', year: 'numeric' })
    .toUpperCase();
}

const WRITER_ROLES = new Set(['Writer', 'Script']);
const ARTIST_ROLES = new Set(['Penciller', 'Artist', 'Cover Artist', 'Illustrator']);

export function toComicCardProps(issue: MetronIssue) {
  const isoDate = issue.store_date ?? issue.cover_date;
  const credits = issue.credits ?? [];
  const writer = credits.find(c => c.role?.some(r => WRITER_ROLES.has(r.name)));
  const artist = credits.find(c => c.role?.some(r => ARTIST_ROLES.has(r.name)));
  const fallbackCover = `https://placehold.co/400x600/131C30/FFCC00?text=${encodeURIComponent(issue.series.name)}`;

  return {
    title: issue.series.name,
    issueNumber: `#${issue.number.padStart(2, '0')}`,
    releaseDate: formatReleaseDate(isoDate),
    isoDate,
    author: writer?.creator ?? '—',
    artist: artist?.creator ?? '—',
    edition: issue.variants?.[0]?.name ?? 'Cover A',
    publisher: issue.publisher.name,
    coverUrl: issue.image ?? fallbackCover,
    upc: issue.upc || '—',
  };
}

/**
 * Like toComicCardProps but also returns one extra entry per variant cover.
 * The main cover comes first; each variant appended after.
 */
export function toComicCardPropsAll(issue: MetronIssue): Array<ReturnType<typeof toComicCardProps>> {
  const main = toComicCardProps(issue);
  const all = [{ ...main, edition: 'Cover A' }];
  const fallback = `https://placehold.co/400x600/131C30/FFCC00?text=${encodeURIComponent(issue.series.name)}`;
  for (const variant of issue.variants ?? []) {
    all.push({ ...main, edition: variant.name || 'Variant', coverUrl: variant.image ?? fallback });
  }
  return all;
}

/** Returns the most recent Wednesday as YYYY-MM-DD (new comic day in the US). */
export function mostRecentWednesday(): string {
  const today = new Date();
  const day = today.getDay(); // 0=Sun … 6=Sat
  const daysBack = day >= 3 ? day - 3 : day + 4;
  const wed = new Date(today);
  wed.setDate(today.getDate() - daysBack);
  return wed.toISOString().split('T')[0];
}

/** Returns the next Wednesday after today as YYYY-MM-DD. */
export function nextWednesday(): string {
  const today = new Date();
  const day = today.getDay();
  const daysUntil = day === 3 ? 7 : (3 - day + 7) % 7 || 7;
  const wed = new Date(today);
  wed.setDate(today.getDate() + daysUntil);
  return wed.toISOString().split('T')[0];
}

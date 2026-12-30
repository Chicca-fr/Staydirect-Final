/**
 * Tolerant free-text destination search (v9).
 *
 * One query string can name a country, region (state/province), district, city or a property:
 *   "yeo"            → Yaoundé (prefix)                      → city
 *   "marrakesh"      → Marrakech / Marrakesh (alias)         → city
 *   "npm"            → Nairobi/Mombasa/Kampala? no → fuzzy   → city
 *   "nai"            → Nairobi                               → city
 *   "nairboi"        → Nairobi (transposition, Damerau-Lev)  → city
 *   "kenya"          → Kenya                                 → country
 *   "kigali"         → Kigali City (region) + Kigali         → city or region
 *   "villa olive"    → Riad Olive Grove Villa                → property name
 *
 * All matching is accent- and case-insensitive (search_key columns are built with searchKey()),
 * and the result is an ordered list of suggestions, each carrying the filters it maps to plus a
 * confidence score. Nothing here mutates data: it only reads geo tables and approved properties.
 */
import { cleanText, foldAscii, searchKey } from '../geo/normalize.js';

/** Levenshtein distance with adjacent transpositions (optimal string alignment), bounded. */
export function editDistance(a, b, max = 3) {
  const s = String(a || '');
  const t = String(b || '');
  if (s === t) return 0;
  if (Math.abs(s.length - t.length) > max) return max + 1;
  const m = s.length;
  const n = t.length;
  const d = Array.from({ length: m + 1 }, () => new Array(n + 1).fill(0));
  for (let i = 0; i <= m; i += 1) d[i][0] = i;
  for (let j = 0; j <= n; j += 1) d[0][j] = j;
  for (let i = 1; i <= m; i += 1) {
    for (let j = 1; j <= n; j += 1) {
      const cost = s[i - 1] === t[j - 1] ? 0 : 1;
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + cost);
      if (i > 1 && j > 1 && s[i - 1] === t[j - 2] && s[i - 2] === t[j - 1]) {
        d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
      }
    }
  }
  return d[m][n];
}

/** How close is `query` to `candidate` (both already search keys)? 1 = exact, 0 = no match. */
export function similarity(query, candidate) {
  const q = searchKey(query);
  const c = searchKey(candidate);
  if (!q || !c) return 0;
  if (q === c) return 1;
  if (c.startsWith(q)) return 0.9;
  // Word-prefix match: "nair" matches "Nairobi County" and "Kigali City" matches "Kigali".
  const cw = c.split(' ');
  const qw = q.split(' ');
  if (q.length >= 3 && cw.some((w) => w.startsWith(q))) return 0.8;
  if (qw.length > 1 && qw.every((w) => cw.some((x) => x.startsWith(w)))) return 0.78;
  const max = q.length <= 4 ? 1 : q.length <= 7 ? 2 : 3;
  const dist = editDistance(q, c, max);
  if (dist <= max) return Math.max(0.35, 0.85 - 0.15 * dist);
  // Word-level containment ("olive villa" vs "riad olive grove villa")
  const words = q.split(' ').filter(Boolean);
  if (words.length > 1 && words.every((w) => c.includes(w))) return 0.6;
  return 0;
}

const likeEscape = (value) => String(value).replace(/[\\%_]/g, (m) => `\\${m}`);

/**
 * Suggests destinations (country / region / district / city) and approved properties for a
 * free-text query. Returns `{ query, suggestions }`, where each suggestion is one of:
 *   { kind: 'country'|'region'|'district'|'city'|'property', label, subtitle, filter, score }
 * `filter` contains the exact query parameters for GET /api/properties.
 */
export function suggestDestinations(db, rawQuery, { limit = 8 } = {}) {
  const query = cleanText(rawQuery).slice(0, 80);
  const key = searchKey(query);
  if (key.length < 2) return { query, suggestions: [] };
  const max = Math.min(Math.max(Number(limit) || 8, 1), 20);
  const candidateLimit = Math.max(max * 4, 32);
  const prefixLike = `${likeEscape(key)}%`;
  const containsLike = `%${likeEscape(key)}%`;
  const results = [];

  /* ---- Countries (by name or ISO code) ---- */
  const countries = db
    .prepare(
      `SELECT code, name, region, search_name FROM countries
       WHERE search_name LIKE @contains ESCAPE '\\' OR lower(code) = @key
       ORDER BY CASE WHEN lower(code) = @key THEN 0 WHEN search_name LIKE @prefix ESCAPE '\\' THEN 1 ELSE 2 END,
                search_name COLLATE NOCASE
       LIMIT @lim`
    )
    .all({ contains: containsLike, prefix: prefixLike, key, lim: candidateLimit });
  for (const c of countries) {
    const score = similarity(key, c.name) + (String(c.code).toLowerCase() === key ? 0.2 : 0);
    results.push({
      kind: 'country',
      id: c.code,
      label: c.name,
      subtitle: [c.region, c.code].filter(Boolean).join(' · '),
      filter: { country: c.code },
      score: score * 1.02,
    });
  }

  /* ---- Regions (admin1: states / provinces / regions) ---- */
  const regions = db
    .prepare(
      `SELECT a.id, a.name, a.country_code, co.name AS country_name, a.search_name
       FROM admin1 a JOIN countries co ON co.code = a.country_code
       WHERE a.search_name LIKE @contains ESCAPE '\\'
       ORDER BY CASE WHEN a.search_name LIKE @prefix ESCAPE '\\' THEN 0 ELSE 1 END, a.search_name COLLATE NOCASE
       LIMIT @lim`
    )
    .all({ contains: containsLike, prefix: prefixLike, lim: candidateLimit });
  for (const r of regions) {
    results.push({
      kind: 'region',
      id: r.id,
      label: r.name,
      subtitle: `${r.country_name} · region`,
      filter: { region: r.id, country: r.country_code },
      score: similarity(key, r.name) * 0.97,
    });
  }

  /* ---- Districts (admin2) ---- */
  const districts = db
    .prepare(
      `SELECT a.id, a.name, a.country_code, co.name AS country_name, a1.name AS region_name, a1.id AS region_id, a.search_name
       FROM admin2 a JOIN countries co ON co.code = a.country_code
       JOIN admin1 a1 ON a1.id = a.admin1_id
       WHERE a.search_name LIKE @contains ESCAPE '\\'
       ORDER BY CASE WHEN a.search_name LIKE @prefix ESCAPE '\\' THEN 0 ELSE 1 END, a.search_name COLLATE NOCASE
       LIMIT @lim`
    )
    .all({ contains: containsLike, prefix: prefixLike, lim: candidateLimit });
  for (const d of districts) {
    results.push({
      kind: 'district',
      id: d.id,
      label: d.name,
      subtitle: `${d.region_name}, ${d.country_name} · district`,
      filter: { district: d.id, region: d.region_id, country: d.country_code },
      score: similarity(key, d.name) * 0.95,
    });
  }

  /* ---- Cities (by population, prefix first, then contains) ---- */
  const citySql = `SELECT ci.id, ci.name, ci.country_code, ci.admin1_id, ci.admin2_id, ci.population, ci.search_name,
                          co.name AS country_name, a1.name AS region_name, a2.name AS district_name
                   FROM cities ci
                   JOIN countries co ON co.code = ci.country_code
                   LEFT JOIN admin1 a1 ON a1.id = ci.admin1_id
                   LEFT JOIN admin2 a2 ON a2.id = ci.admin2_id`;
  const cities = db
    .prepare(
      `${citySql}
       WHERE ci.search_name LIKE @contains ESCAPE '\\'
       ORDER BY CASE WHEN ci.search_name LIKE @prefix ESCAPE '\\' THEN 0 ELSE 1 END, ci.population DESC, ci.name COLLATE NOCASE
       LIMIT @lim`
    )
    .all({ contains: containsLike, prefix: prefixLike, lim: candidateLimit });
  for (const c of cities) {
    results.push({
      kind: 'city',
      id: c.id,
      label: c.name,
      subtitle: [c.region_name, c.country_name].filter(Boolean).join(', ') + ' · city',
      filter: { cityId: c.id, country: c.country_code, ...(c.admin1_id ? { region: c.admin1_id } : {}) },
      score: similarity(key, c.name) * 1.03 + Math.min(Math.log10(Math.max(1, c.population || 1)) / 1000, 0.02),
    });
  }

  /* ---- Approved properties by name (and city name) ---- */
  const props = db
    .prepare(
      `SELECT p.id, p.name, p.type, p.city, p.country_code, p.price_per_night, co.name AS country_name
       FROM properties p LEFT JOIN countries co ON co.code = p.country_code
       WHERE p.status = 'approved' AND (lower(p.name) LIKE @contains ESCAPE '\\' OR lower(p.name) LIKE @prefix ESCAPE '\\')
       ORDER BY CASE WHEN lower(p.name) LIKE @prefix ESCAPE '\\' THEN 0 ELSE 1 END, p.grade DESC, p.id ASC
       LIMIT @lim`
    )
    .all({ contains: containsLike, prefix: prefixLike, lim: candidateLimit });
  for (const p of props) {
    results.push({
      kind: 'property',
      id: p.id,
      label: p.name,
      subtitle: [p.city, p.country_name].filter(Boolean).join(', ') + ` · ${p.type}`,
      filter: { propertyId: p.id },
      score: similarity(key, p.name) + 0.1,
    });
  }

  /* ---- Typo tolerance: fuzzy match when the literal search found nothing ---- */
  let fuzzy = false;
  const bestLiteralPlace = Math.max(0, ...results.filter((r) => r.kind !== 'property').map((r) => r.score));
  if (bestLiteralPlace < 0.85 && key.length >= 4) {
    fuzzy = true;
    const allCities = db
      .prepare(
        `${citySql} WHERE ci.population > 0 ORDER BY ci.population DESC LIMIT 4000`
      )
      .all();
    for (const c of allCities) {
      const dist = editDistance(key, c.search_name || searchKey(c.name), key.length <= 4 ? 1 : 2);
      if (dist <= (key.length <= 4 ? 1 : 2)) {
        results.push({
          kind: 'city',
          id: c.id,
          label: c.name,
          subtitle: [c.region_name, c.country_name].filter(Boolean).join(', ') + ' · city (did you mean?)',
          filter: { cityId: c.id, country: c.country_code, ...(c.admin1_id ? { region: c.admin1_id } : {}) },
          score: 0.5 - dist * 0.1,
        });
        if (results.length >= max) break;
      }
    }
    for (const c of db.prepare('SELECT code, name, region FROM countries').all()) {
      const dist = editDistance(key, searchKey(c.name), 2);
      if (dist <= 2) {
        results.push({
          kind: 'country',
          id: c.code,
          label: c.name,
          subtitle: [c.region, c.code].filter(Boolean).join(' · ') + ' · country (did you mean?)',
          filter: { country: c.code },
          score: 0.5 - dist * 0.1,
        });
      }
    }
  }

  // Deduplicate (same kind + id), keep best score, sort by score then kind priority.
  const priority = { city: 4, country: 3, region: 2, district: 1, property: 5 };
  const best = new Map();
  for (const r of results) {
    const k = `${r.kind}:${r.id}`;
    if (!best.has(k) || best.get(k).score < r.score) best.set(k, r);
  }
  const suggestions = [...best.values()]
    .map((r) => ({ ...r, score: Math.round(r.score * 1000) / 1000 }))
    .filter((r) => r.score >= 0.3)
    .sort((a, b) => b.score - a.score || priority[b.kind] - priority[a.kind] || a.label.localeCompare(b.label))
    .slice(0, max);

  return { query, fuzzy, suggestions };
}

function minFuzzyDistance(query, candidate, max) {
  const q = searchKey(query);
  const c = searchKey(candidate);
  if (!q || !c) return max + 1;
  return editDistance(q, c, max);
}

/**
 * Resolves a free-text query to property filters for GET /api/properties.
 * Returns null when nothing plausible was found (the caller may then answer with an empty list
 * plus a suggestion). `matched` describes what the text was understood as.
 */
export function resolveDestinations(db, rawQuery, { limit = 8 } = {}) {
  const { query, fuzzy, suggestions } = suggestDestinations(db, rawQuery, { limit });
  const places = suggestions.filter((s) => s.kind !== 'property');
  const props = suggestions.filter((s) => s.kind === 'property');
  // If the best place is exact/prefix, use every place suggestion (they share the typed text).
  const placeFilters = places.map((p) => ({
    ...p.filter,
    _kind: p.kind,
    _label: p.label,
    _subtitle: p.subtitle,
    _score: p.score,
  }));
  return { query, fuzzy, suggestions, places: placeFilters, properties: props.map((p) => p.id) };
}

export { foldAscii };

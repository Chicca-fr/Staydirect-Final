import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';
import { CITY_INFO } from '../currencies.js';
import { canonicalCityName, cleanText, searchKey } from './normalize.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const GEO_DATA_DIR = path.resolve(__dirname, '..', '..', 'data', 'geo');

/** Reads a TSV file (optionally gzipped) into an array of plain objects keyed by the header row. */
export function readTsv(file, { gzip = false } = {}) {
  const full = path.join(GEO_DATA_DIR, file);
  if (!fs.existsSync(full)) {
    throw new Error(`Geo dataset file missing: ${full}. Run "npm run geo:update" (or copy server/data/geo) first.`);
  }
  const raw = fs.readFileSync(full);
  const text = (gzip ? zlib.gunzipSync(raw) : raw).toString('utf8');
  const lines = text.split(/\r?\n/);
  const header = lines[0].split('\t');
  const rows = [];
  for (let i = 1; i < lines.length; i++) {
    const line = lines[i];
    if (!line) continue;
    const cells = line.split('\t');
    const row = {};
    for (let j = 0; j < header.length; j++) row[header[j]] = cells[j] ?? '';
    rows.push(row);
  }
  return rows;
}

const num = (v) => (v === '' || v === undefined || v === null || Number.isNaN(Number(v)) ? null : Number(v));
const int = (v) => (v === '' || v === undefined || v === null || Number.isNaN(Number(v)) ? null : Math.trunc(Number(v)));

/** Counts of every geo table, used by the API, admin dashboard and import logs. */
export function geoCounts(db) {
  const one = (sql) => db.prepare(sql).get().n;
  return {
    countries: one('SELECT COUNT(*) AS n FROM countries'),
    nationalities: one('SELECT COUNT(*) AS n FROM nationalities'),
    regions: one('SELECT COUNT(*) AS n FROM admin1'),
    districts: one('SELECT COUNT(*) AS n FROM admin2'),
    cities: one('SELECT COUNT(*) AS n FROM cities'),
    userCities: one("SELECT COUNT(*) AS n FROM cities WHERE source = 'user'"),
  };
}

/**
 * Imports the bundled dataset (server/data/geo) into SQLite.
 * Idempotent: rows are upserted on their natural keys so ids stay stable and existing
 * properties/users keep their foreign keys. Safe to re-run after `npm run geo:update`.
 */
export function importBundledGeo(db, { force = false } = {}) {
  const before = geoCounts(db);
  if (before.countries > 0 && !force) {
    return { skipped: true, ...before };
  }

  const meta = JSON.parse(fs.readFileSync(path.join(GEO_DATA_DIR, 'meta.json'), 'utf8'));
  const countries = readTsv('countries.tsv');
  const nationalities = readTsv('nationalities.tsv');
  const admin1 = readTsv('admin1.tsv');
  const admin2 = readTsv('admin2.tsv');
  const cities = readTsv('cities.tsv.gz', { gzip: true });

  const run = db.transaction(() => {
    /* Countries */
    const upsertCountry = db.prepare(`
      INSERT INTO countries
        (code, iso3, numeric_code, name, official_name, region, subregion, currency_code, currency_name,
         phone_code, capital, latitude, longitude, geoname_id, is_iso, search_name)
      VALUES (@code, @iso3, @numeric_code, @name, @official_name, @region, @subregion, @currency_code, @currency_name,
              @phone_code, @capital, @latitude, @longitude, @geoname_id, @is_iso, @search_name)
      ON CONFLICT(code) DO UPDATE SET
        iso3 = excluded.iso3, numeric_code = excluded.numeric_code, name = excluded.name,
        official_name = excluded.official_name, region = excluded.region, subregion = excluded.subregion,
        currency_code = excluded.currency_code, currency_name = excluded.currency_name,
        phone_code = excluded.phone_code, capital = excluded.capital, latitude = excluded.latitude,
        longitude = excluded.longitude, geoname_id = excluded.geoname_id, is_iso = excluded.is_iso,
        search_name = excluded.search_name
    `);
    for (const r of countries) {
      upsertCountry.run({
        code: r.code,
        iso3: r.iso3,
        numeric_code: r.numeric_code || null,
        name: r.name,
        official_name: r.official_name || null,
        region: r.region || null,
        subregion: r.subregion || null,
        currency_code: r.currency_code || null,
        currency_name: r.currency_name || null,
        phone_code: r.phone_code || null,
        capital: r.capital || null,
        latitude: num(r.latitude),
        longitude: num(r.longitude),
        geoname_id: int(r.geoname_id),
        is_iso: r.is_iso === '0' ? 0 : 1,
        search_name: r.search_name || searchKey(r.name),
      });
    }

    /* Nationalities */
    const upsertNationality = db.prepare(`
      INSERT INTO nationalities (code, name, female_form, country_code, kind, search_name)
      VALUES (@code, @name, @female_form, @country_code, @kind, @search_name)
      ON CONFLICT(code) DO UPDATE SET
        name = excluded.name, female_form = excluded.female_form, country_code = excluded.country_code,
        kind = excluded.kind, search_name = excluded.search_name
    `);
    for (const r of nationalities) {
      upsertNationality.run({
        code: r.code,
        name: r.name,
        female_form: r.female_form || null,
        country_code: r.country_code || null,
        kind: r.kind || 'national',
        search_name: r.search_name || searchKey(r.name),
      });
    }

    /* Regions (admin1) */
    const upsertAdmin1 = db.prepare(`
      INSERT INTO admin1 (country_code, code, name, geoname_id, search_name)
      VALUES (@country_code, @code, @name, @geoname_id, @search_name)
      ON CONFLICT(country_code, code) DO UPDATE SET
        name = excluded.name, geoname_id = excluded.geoname_id, search_name = excluded.search_name
    `);
    for (const r of admin1) {
      upsertAdmin1.run({
        country_code: r.country_code,
        code: r.code,
        name: r.name,
        geoname_id: int(r.geoname_id),
        search_name: r.search_name || searchKey(r.name),
      });
    }
    const admin1Map = new Map();
    for (const row of db.prepare('SELECT id, country_code, code FROM admin1').all()) {
      admin1Map.set(`${row.country_code}.${row.code}`, row.id);
    }

    /* Districts (admin2) */
    const upsertAdmin2 = db.prepare(`
      INSERT INTO admin2 (country_code, admin1_id, code, name, geoname_id, search_name)
      VALUES (@country_code, @admin1_id, @code, @name, @geoname_id, @search_name)
      ON CONFLICT(admin1_id, code) DO UPDATE SET
        name = excluded.name, geoname_id = excluded.geoname_id, search_name = excluded.search_name
    `);
    for (const r of admin2) {
      const admin1Id = admin1Map.get(`${r.country_code}.${r.admin1_code}`);
      if (!admin1Id) continue;
      upsertAdmin2.run({
        country_code: r.country_code,
        admin1_id: admin1Id,
        code: r.code,
        name: r.name,
        geoname_id: int(r.geoname_id),
        search_name: r.search_name || searchKey(r.name),
      });
    }
    const admin2Map = new Map();
    for (const row of db
      .prepare(
        `SELECT a2.id, a2.country_code, a1.code AS admin1_code, a2.code
         FROM admin2 a2 JOIN admin1 a1 ON a1.id = a2.admin1_id`
      )
      .all()) {
      admin2Map.set(`${row.country_code}.${row.admin1_code}.${row.code}`, row.id);
    }

    /* Cities */
    const upsertCity = db.prepare(`
      INSERT INTO cities
        (country_code, admin1_id, admin2_id, name, ascii_name, search_name, geoname_id, latitude, longitude, population, timezone, source)
      VALUES (@country_code, @admin1_id, @admin2_id, @name, @ascii_name, @search_name, @geoname_id, @latitude, @longitude, @population, @timezone, 'geonames')
      ON CONFLICT(geoname_id) DO UPDATE SET
        country_code = excluded.country_code, admin1_id = excluded.admin1_id, admin2_id = excluded.admin2_id,
        name = excluded.name, ascii_name = excluded.ascii_name, search_name = excluded.search_name,
        latitude = excluded.latitude, longitude = excluded.longitude, population = excluded.population,
        timezone = excluded.timezone
    `);
    for (const r of cities) {
      const admin1Id = r.admin1_code ? admin1Map.get(`${r.country_code}.${r.admin1_code}`) ?? null : null;
      const admin2Id =
        admin1Id && r.admin2_code ? admin2Map.get(`${r.country_code}.${r.admin1_code}.${r.admin2_code}`) ?? null : null;
      upsertCity.run({
        country_code: r.country_code,
        admin1_id: admin1Id,
        admin2_id: admin2Id,
        name: r.name,
        ascii_name: r.ascii_name || r.name,
        search_name: r.search_name || searchKey(r.ascii_name || r.name),
        geoname_id: int(r.geoname_id),
        latitude: num(r.latitude) ?? 0,
        longitude: num(r.longitude) ?? 0,
        population: int(r.population) ?? 0,
        timezone: r.timezone || null,
      });
    }

    /* Provenance */
    db.prepare("DELETE FROM geo_imports WHERE dataset = 'bundled'").run();
    const insertImport = db.prepare(`
      INSERT INTO geo_imports (dataset, name, version, source_url, licence, attribution, record_count, details)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `);
    const counts = geoCounts(db);
    for (const ds of meta.datasets || []) {
      insertImport.run(ds.key, ds.name, ds.retrievedAt || meta.generatedAt || null, ds.url, ds.licence, ds.attribution, null, JSON.stringify({ files: ds.files }));
    }
    insertImport.run(
      'bundled',
      'Bundled StayDirect geo dataset',
      meta.generatedAt || null,
      'server/data/geo',
      'CC BY 4.0 (GeoNames) + ODbL 1.0 (mledoze/countries)',
      'See docs/GEO_DATA.md',
      counts.cities,
      JSON.stringify({ counts, notes: meta.notes || [] })
    );
    return counts;
  });

  const counts = run();
  return { skipped: false, ...counts };
}

/**
 * Fills the structured location columns of listings created before the geo upgrade.
 * Matches the legacy `city` text against the imported cities (using CITY_INFO for the country
 * when known) and only ever updates rows whose country_code is still NULL.
 */
export function backfillLegacyGeo(db) {
  const pending = db.prepare('SELECT id, city FROM properties WHERE country_code IS NULL').all();
  if (!pending.length) return 0;

  const countriesByName = new Map();
  for (const c of db.prepare('SELECT code, name FROM countries').all()) {
    countriesByName.set(searchKey(c.name), c.code);
  }
  const countryCodeForName = (name) => {
    if (!name) return null;
    const key = searchKey(name);
    if (countriesByName.has(key)) return countriesByName.get(key);
    const withoutChina = key.replace(/,\s*china$/, '');
    if (countriesByName.has(withoutChina)) return countriesByName.get(withoutChina);
    return null;
  };

  const findInCountry = db.prepare(`
    SELECT id, admin1_id, admin2_id, name, latitude, longitude FROM cities
    WHERE country_code = ? AND (name = ? COLLATE NOCASE OR ascii_name = ? COLLATE NOCASE)
    ORDER BY population DESC LIMIT 1
  `);
  const findAnywhere = db.prepare(`
    SELECT id, admin1_id, admin2_id, name, latitude, longitude, country_code FROM cities
    WHERE name = ? COLLATE NOCASE OR ascii_name = ? COLLATE NOCASE
    ORDER BY population DESC LIMIT 1
  `);
  const update = db.prepare(`
    UPDATE properties
    SET country_code = ?, region_id = ?, district_id = ?, city_id = ?, latitude = ?, longitude = ?
    WHERE id = ? AND country_code IS NULL
  `);

  let updated = 0;
  const run = db.transaction(() => {
    for (const p of pending) {
      const cityText = canonicalCityName(p.city);
      if (!cityText) continue;
      const info = CITY_INFO[cityText];
      const hintedCountry = info ? countryCodeForName(info.country) : null;
      let city = hintedCountry ? findInCountry.get(hintedCountry, cityText, cityText) : null;
      if (!city && !hintedCountry) city = findAnywhere.get(cityText, cityText);
      if (city) {
        update.run(city.country_code ?? hintedCountry, city.admin1_id ?? null, city.admin2_id ?? null, city.id, city.latitude, city.longitude, p.id);
        updated += 1;
      } else if (hintedCountry) {
        update.run(hintedCountry, null, null, null, null, null, p.id);
        updated += 1;
      }
    }
  });
  run();
  return updated;
}

/**
 * Called on every database open: loads the bundled geo dataset the first time (empty countries
 * table) and backfills legacy rows that are missing their structured location.
 */
export function ensureGeoData(db) {
  let imported = null;
  const hasCountries = db.prepare('SELECT COUNT(*) AS n FROM countries').get().n > 0;
  if (!hasCountries) imported = importBundledGeo(db);
  const backfilled = backfillLegacyGeo(db);
  return { imported, backfilled };
}

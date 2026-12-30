#!/usr/bin/env node
/**
 * Rebuilds the bundled geographical dataset in server/data/geo/ from the upstream sources.
 *
 *   npm run geo:update        (from server/)
 *
 * Sources
 *  - GeoNames (https://www.geonames.org) — CC BY 4.0
 *      countryInfo.txt, admin1CodesASCII.txt, admin2Codes.txt, cities5000.zip
 *  - mledoze/countries (https://github.com/mledoze/countries) — ODbL 1.0
 *      countries.json: ISO 3166-1 codes, official names, regions, currencies, demonyms
 *
 * The script downloads the raw files into a temporary folder, normalises them into compact
 * TSV files and writes meta.json (sources, licences, counts, retrieval date).
 * `npm run geo:import` then loads the TSVs into SQLite. The app itself never needs the network.
 *
 * Requires `unzip` on PATH (macOS/Linux have it) to read GeoNames' cities5000.zip.
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import zlib from 'node:zlib';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { cleanText, searchKey } from '../src/geo/normalize.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const OUT_DIR = path.resolve(__dirname, '..', 'data', 'geo');

const SOURCES = {
  geonames: {
    name: 'GeoNames',
    url: 'https://www.geonames.org',
    licence: 'CC BY 4.0',
    licenceUrl: 'https://creativecommons.org/licenses/by/4.0/',
    attribution: 'This product uses data from GeoNames (https://www.geonames.org), licensed under CC BY 4.0.',
    files: [
      'https://download.geonames.org/export/dump/countryInfo.txt',
      'https://download.geonames.org/export/dump/admin1CodesASCII.txt',
      'https://download.geonames.org/export/dump/admin2Codes.txt',
      'https://download.geonames.org/export/dump/cities5000.zip',
    ],
  },
  mledoze: {
    name: 'mledoze/countries',
    url: 'https://github.com/mledoze/countries',
    licence: 'ODbL 1.0',
    licenceUrl: 'https://opendatacommons.org/licenses/odbl/1-0/',
    attribution: 'Country, currency and nationality data derived from mledoze/countries (https://github.com/mledoze/countries), licensed under ODbL 1.0.',
    files: ['https://raw.githubusercontent.com/mledoze/countries/master/countries.json'],
  },
};

/** Friendly short names that differ from mledoze's common name (ISO/UN usage in this app). */
const COUNTRY_NAME_OVERRIDES = {
  CI: "Côte d'Ivoire",
  CV: 'Cabo Verde',
  MO: 'Macao',
  FM: 'Micronesia',
  SH: 'Saint Helena',
  XK: 'Kosovo',
};

/** Extra search aliases so "Ivory Coast" finds Côte d'Ivoire and "Cape Verde" finds Cabo Verde. */
const COUNTRY_SEARCH_ALIASES = {
  CI: ['ivory coast'],
  CV: ['cape verde'],
  MO: ['macau'],
  SZ: ['swaziland'],
  TR: ['turkey'],
  TL: ['east timor'],
  CD: ['congo kinshasa', 'drc'],
  CG: ['congo brazzaville'],
  MK: ['macedonia'],
  CZ: ['czech republic'],
  FM: ['micronesia'],
  SH: ['saint helena'],
  VA: ['holy see'],
  XK: ['kosovo'],
};

const NATIONALITY_OVERRIDES = {
  CV: 'Cabo Verdean',
};

/** Non-country nationality statuses (stateless persons, refugees, asylum seekers, undisclosed). */
const NATIONALITY_STATUSES = [
  { code: 'STATELESS', name: 'Stateless', note: 'Person with no recognised nationality' },
  { code: 'REFUGEE', name: 'Refugee', note: 'Person recognised as a refugee' },
  { code: 'ASYLUM_SEEKER', name: 'Asylum seeker', note: 'Person seeking international protection' },
  { code: 'PREFER_NOT_TO_SAY', name: 'Prefer not to say', note: 'Nationality not disclosed' },
];

const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'staydirect-geo-'));
console.log(`Working directory: ${tmpDir}`);

async function download(url, file) {
  const dest = path.join(tmpDir, file);
  process.stdout.write(`↓ ${url} … `);
  const res = await fetch(url, { redirect: 'follow' });
  if (!res.ok) throw new Error(`Download failed (${res.status}) for ${url}`);
  const buf = Buffer.from(await res.arrayBuffer());
  fs.writeFileSync(dest, buf);
  console.log(`${(buf.length / 1024).toFixed(0)} kB`);
  return dest;
}

const readLines = (file) => fs.readFileSync(file, 'utf8').split(/\r?\n/).filter(Boolean);

function writeTsv(file, header, rows, { gzip = false } = {}) {
  const body = [header.join('\t'), ...rows.map((r) => r.join('\t'))].join('\n') + '\n';
  const dest = path.join(OUT_DIR, file);
  if (gzip) fs.writeFileSync(dest, zlib.gzipSync(Buffer.from(body, 'utf8'), { level: 9 }));
  else fs.writeFileSync(dest, body);
  const size = fs.statSync(dest).size;
  console.log(`✓ ${file}: ${rows.length} rows, ${(size / 1024).toFixed(0)} kB${gzip ? ' (gzip)' : ''}`);
}

async function main() {
  fs.mkdirSync(OUT_DIR, { recursive: true });

  /* ---------------------------- Download ---------------------------- */
  const files = {};
  for (const source of Object.values(SOURCES)) {
    for (const url of source.files) files[url] = await download(url, path.basename(url));
  }

  const countryInfoPath = files[SOURCES.geonames.files[0]];
  const admin1Path = files[SOURCES.geonames.files[1]];
  const admin2Path = files[SOURCES.geonames.files[2]];
  const citiesZip = files[SOURCES.geonames.files[3]];
  const mledozePath = files[SOURCES.mledoze.files[0]];

  const citiesTxt = execFileSync('unzip', ['-p', citiesZip, 'cities5000.txt'], {
    maxBuffer: 64 * 1024 * 1024,
    encoding: 'utf8',
  });
  fs.writeFileSync(path.join(tmpDir, 'cities5000.txt'), citiesTxt);

  /* ---------------------------- Countries ---------------------------- */
  const geoNamesByCode = new Map();
  for (const line of readLines(countryInfoPath)) {
    if (line.startsWith('#')) continue;
    const c = line.split('\t');
    // 0 ISO, 1 ISO3, 2 numeric, 4 name, 5 capital, 10 currency code, 11 currency name,
    // 12 phone, 16 geoname id
    geoNamesByCode.set(c[0], {
      iso3: c[1],
      numeric: c[2],
      name: c[4],
      capital: c[5] || '',
      currencyCode: c[10] || '',
      currencyName: c[11] || '',
      phone: c[12] || '',
      geonameId: Number(c[16]) || null,
    });
  }

  const mledoze = JSON.parse(fs.readFileSync(mledozePath, 'utf8'));
  const countries = [];
  for (const c of mledoze) {
    const code = c.cca2;
    if (!code || code.length !== 2) continue;
    const g = geoNamesByCode.get(code) || {};
    const currencyCode = Object.keys(c.currencies || {})[0] || g.currencyCode || '';
    const currencyName = c.currencies?.[currencyCode]?.name || g.currencyName || '';
    const idd = c.idd?.root && c.idd?.suffixes?.length ? `${c.idd.root}${c.idd.suffixes[0]}` : '';
    const name = COUNTRY_NAME_OVERRIDES[code] || cleanText(c.name?.common || g.name);
    const aliases = [c.name?.official, c.name?.common, g.name, ...(COUNTRY_SEARCH_ALIASES[code] || [])]
      .filter(Boolean)
      .map(searchKey);
    countries.push({
      code,
      iso3: c.cca3 || g.iso3 || '',
      numeric: c.ccn3 && c.ccn3 !== '0' ? c.ccn3 : g.numeric || '',
      name,
      officialName: cleanText(c.name?.official || name),
      region: c.region || '',
      subregion: c.subregion || '',
      currencyCode,
      currencyName,
      phoneCode: idd || (g.phone ? `+${g.phone}` : ''),
      capital: c.capital?.[0] || g.capital || '',
      latitude: Array.isArray(c.latlng) ? Number(c.latlng[0]) : null,
      longitude: Array.isArray(c.latlng) ? Number(c.latlng[1]) : null,
      geonameId: g.geonameId || null,
      // 249 officially assigned ISO 3166-1 codes; Kosovo (XK) is a widely used user-assigned code.
      isIso: code === 'XK' ? 0 : 1,
      searchName: [...new Set([searchKey(name), ...aliases])].join(' '),
    });
  }
  countries.sort((a, b) => a.name.localeCompare(b.name, 'en'));

  /* --------------------------- Nationalities --------------------------- */
  // One nationality per country/territory from the English demonym. When several countries share a
  // demonym, a UN member keeps the plain name and the others are qualified with their country
  // ("French" / "French (French Southern and Antarctic Lands)"); if none or several are UN
  // members, every duplicate is qualified ("Congolese (DR Congo)" / "Congolese (Congo)").
  const byDemonym = new Map();
  for (const c of mledoze) {
    const d = cleanText(c.demonyms?.eng?.m || c.demonyms?.eng?.f || '');
    if (!d) continue;
    if (!byDemonym.has(d)) byDemonym.set(d, []);
    byDemonym.get(d).push(c);
  }
  const nationalities = [];
  for (const c of mledoze) {
    const code = c.cca2;
    const base = NATIONALITY_OVERRIDES[code] || cleanText(c.demonyms?.eng?.m || c.demonyms?.eng?.f || c.name?.common || code);
    let name = base;
    const group = byDemonym.get(cleanText(c.demonyms?.eng?.m || c.demonyms?.eng?.f || '')) || [];
    if (group.length > 1) {
      const members = group.filter((x) => x.unMember);
      const plainWinner = members.length === 1 ? members[0].cca2 : null;
      if (plainWinner !== code) name = `${base} (${COUNTRY_NAME_OVERRIDES[code] || cleanText(c.name?.common)})`;
    }
    const female = cleanText(c.demonyms?.eng?.f || '');
    nationalities.push({
      code,
      name,
      femaleForm: female && female !== base ? female : '',
      countryCode: code,
      kind: 'national',
      searchName: [searchKey(name), searchKey(base), searchKey(c.name?.common || '')].filter(Boolean).join(' '),
    });
  }
  for (const s of NATIONALITY_STATUSES) {
    nationalities.push({
      code: s.code,
      name: s.name,
      femaleForm: '',
      countryCode: '',
      kind: 'status',
      searchName: searchKey(s.name),
    });
  }

  /* ----------------------------- Admin 1 ----------------------------- */
  const countryCodes = new Set(countries.map((c) => c.code));
  const admin1 = [];
  const admin1Keys = new Set();
  for (const line of readLines(admin1Path)) {
    const [fullCode, name, asciiName, geonameId] = line.split('\t');
    const [cc, code] = fullCode.split('.');
    if (!countryCodes.has(cc) || !code) continue;
    admin1.push({
      countryCode: cc,
      code,
      name: cleanText(name),
      geonameId: Number(geonameId) || null,
      searchName: searchKey(asciiName || name),
    });
    admin1Keys.add(fullCode);
  }

  /* ----------------------------- Admin 2 ----------------------------- */
  const admin2 = [];
  const admin2Keys = new Set();
  for (const line of readLines(admin2Path)) {
    const [fullCode, name, asciiName, geonameId] = line.split('\t');
    const parts = fullCode.split('.');
    if (parts.length !== 3) continue;
    const [cc, a1, a2] = parts;
    if (!countryCodes.has(cc) || !a1 || !a2) continue;
    if (!admin1Keys.has(`${cc}.${a1}`)) continue; // district without a known region
    admin2.push({
      countryCode: cc,
      admin1Code: a1,
      code: a2,
      name: cleanText(name),
      geonameId: Number(geonameId) || null,
      searchName: searchKey(asciiName || name),
    });
    admin2Keys.add(fullCode);
  }

  /* ------------------------------ Cities ------------------------------ */
  // GeoNames cities5000.txt columns:
  // 0 geonameid, 1 name, 2 asciiname, 3 alternatenames, 4 lat, 5 lng, 6 feature class,
  // 7 feature code, 8 country code, 9 cc2, 10 admin1, 11 admin2, 12 admin3, 13 admin4,
  // 14 population, 15 elevation, 16 dem, 17 timezone, 18 modification date
  const cities = [];
  for (const line of readLines(path.join(tmpDir, 'cities5000.txt'))) {
    const c = line.split('\t');
    const cc = c[8];
    if (!countryCodes.has(cc)) continue;
    const name = cleanText(c[1]);
    if (!name) continue;
    let a1 = c[10] && c[10] !== '00' ? c[10] : '';
    let a2 = c[11] && c[11] !== '00' ? c[11] : '';
    // Only keep codes that exist in the admin tables (GeoNames has a few obsolete/mismatched codes).
    if (a1 && !admin1Keys.has(`${cc}.${a1}`)) a1 = '';
    if (!a1 || (a2 && !admin2Keys.has(`${cc}.${a1}.${a2}`))) a2 = '';
    const ascii = cleanText(c[2] || name);
    cities.push({
      geonameId: Number(c[0]),
      name,
      asciiName: ascii,
      searchName: searchKey(ascii || name),
      countryCode: cc,
      admin1Code: a1,
      admin2Code: a2,
      latitude: Number(c[4]),
      longitude: Number(c[5]),
      population: Number(c[14]) || 0,
      timezone: c[17] || '',
    });
  }
  // Biggest cities first so pagination is deterministic and useful before any search term is typed.
  cities.sort((a, b) => b.population - a.population || a.geonameId - b.geonameId);

  /* ------------------------------ Write ------------------------------ */
  writeTsv(
    'countries.tsv',
    ['code', 'iso3', 'numeric_code', 'name', 'official_name', 'region', 'subregion', 'currency_code', 'currency_name', 'phone_code', 'capital', 'latitude', 'longitude', 'geoname_id', 'is_iso', 'search_name'],
    countries.map((c) => [c.code, c.iso3, c.numeric, c.name, c.officialName, c.region, c.subregion, c.currencyCode, c.currencyName, c.phoneCode, c.capital, c.latitude ?? '', c.longitude ?? '', c.geonameId ?? '', c.isIso, c.searchName])
  );
  writeTsv(
    'nationalities.tsv',
    ['code', 'name', 'female_form', 'country_code', 'kind', 'search_name'],
    nationalities.map((n) => [n.code, n.name, n.femaleForm, n.countryCode, n.kind, n.searchName])
  );
  writeTsv(
    'admin1.tsv',
    ['country_code', 'code', 'name', 'geoname_id', 'search_name'],
    admin1.map((r) => [r.countryCode, r.code, r.name, r.geonameId ?? '', r.searchName])
  );
  writeTsv(
    'admin2.tsv',
    ['country_code', 'admin1_code', 'code', 'name', 'geoname_id', 'search_name'],
    admin2.map((r) => [r.countryCode, r.admin1Code, r.code, r.name, r.geonameId ?? '', r.searchName])
  );
  writeTsv(
    'cities.tsv.gz',
    ['geoname_id', 'name', 'ascii_name', 'country_code', 'admin1_code', 'admin2_code', 'latitude', 'longitude', 'population', 'timezone', 'search_name'],
    cities.map((c) => [c.geonameId, c.name, c.asciiName, c.countryCode, c.admin1Code, c.admin2Code, c.latitude, c.longitude, c.population, c.timezone, c.searchName]),
    { gzip: true }
  );

  const retrievedAt = new Date().toISOString();
  const meta = {
    generatedAt: retrievedAt,
    counts: {
      countries: countries.length,
      isoCountries: countries.filter((c) => c.isIso === 1).length,
      nationalities: nationalities.length,
      nationalityStatuses: NATIONALITY_STATUSES.length,
      admin1: admin1.length,
      admin2: admin2.length,
      cities: cities.length,
    },
    datasets: [
      {
        key: 'geonames',
        name: SOURCES.geonames.name,
        url: SOURCES.geonames.url,
        licence: SOURCES.geonames.licence,
        licenceUrl: SOURCES.geonames.licenceUrl,
        attribution: SOURCES.geonames.attribution,
        retrievedAt,
        files: ['countryInfo.txt', 'admin1CodesASCII.txt', 'admin2Codes.txt', 'cities5000.txt (from cities5000.zip)'],
      },
      {
        key: 'mledoze',
        name: SOURCES.mledoze.name,
        url: SOURCES.mledoze.url,
        licence: SOURCES.mledoze.licence,
        licenceUrl: SOURCES.mledoze.licenceUrl,
        attribution: SOURCES.mledoze.attribution,
        retrievedAt,
        files: ['countries.json'],
      },
    ],
    notes: [
      'Countries: 249 officially assigned ISO 3166-1 alpha-2 codes plus Kosovo (XK, user-assigned).',
      'Nationalities: English demonyms for every country/territory, disambiguated when shared, plus stateless/refugee/asylum-seeker/prefer-not-to-say statuses.',
      'Cities: GeoNames cities with population > 5000; districts (admin2) and regions (admin1) follow GeoNames codes.',
      'Countries without admin1 in GeoNames (e.g. Singapore, Monaco, Vatican City) have no region level; their cities are listed directly under the country.',
    ],
  };
  fs.writeFileSync(path.join(OUT_DIR, 'meta.json'), JSON.stringify(meta, null, 2) + '\n');
  console.log('✓ meta.json');
  console.log(`Done: ${countries.length} countries, ${nationalities.length} nationalities, ${admin1.length} regions, ${admin2.length} districts, ${cities.length} cities.`);
  fs.rmSync(tmpDir, { recursive: true, force: true });
}

main().catch((err) => {
  console.error('\nGeo data update failed:', err.message);
  process.exitCode = 1;
});

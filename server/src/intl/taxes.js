/**
 * Country-specific taxes and accommodation regulations.
 *
 * Every booking can carry a tax breakdown (VAT/GST, city or tourist tax, levies) that is shown
 * to the guest before paying, added on top of the host's subtotal and stored on the booking.
 * The flat 3% platform commission is still calculated on the host's subtotal only — taxes are
 * passed through, never commissioned.
 *
 * The rules below are INDICATIVE defaults for the demo (rates change and many taxes are
 * regional or municipal). They live in the `tax_rules` table so they can be edited without a
 * release, and each row carries a note explaining what the amount represents. Always confirm
 * the current rules with the local authority before operating commercially.
 */

const rule = (countryCode, code, name, kind, { rateBp = 0, perGuestNightCents = 0, perNightCents = 0, note = '' } = {}) => ({
  countryCode,
  code,
  name,
  kind, // vat | gst | occupancy | city_tax | levy | service
  rateBp, // basis points of the subtotal (1600 = 16%)
  perGuestNightCents, // fixed CNY cents per guest per night
  perNightCents, // fixed CNY cents per night
  note,
});

export const TAX_RULES = [
  // --- Africa ---
  rule('KE', 'KE_VAT', 'VAT', 'vat', { rateBp: 1600, note: 'VAT on accommodation and restaurant services (16%).' }),
  rule('KE', 'KE_TOURISM_LEVY', 'Tourism levy', 'levy', { rateBp: 200, note: 'Tourism levy on accommodation turnover (2%).' }),
  rule('MA', 'MA_VAT', 'VAT (TVA)', 'vat', { rateBp: 1000, note: 'Reduced VAT rate for hotel accommodation (10%).' }),
  rule('MA', 'MA_CITY_TAX', 'City tax (taxe de séjour)', 'city_tax', { perGuestNightCents: 250, note: 'Indicative tourist city tax per guest per night (about MAD 3–4).' }),
  rule('ZA', 'ZA_VAT', 'VAT', 'vat', { rateBp: 1500, note: 'Standard VAT on accommodation (15%).' }),
  rule('EG', 'EG_VAT', 'VAT', 'vat', { rateBp: 1400, note: 'VAT on hotel accommodation (14%).' }),
  rule('EG', 'EG_MUNICIPALITY', 'Municipality fee', 'levy', { rateBp: 200, note: 'Indicative municipal fee on hotel stays (2%).' }),
  rule('NG', 'NG_VAT', 'VAT', 'vat', { rateBp: 750, note: 'VAT on hospitality services (7.5%).' }),
  rule('GH', 'GH_VAT', 'VAT', 'vat', { rateBp: 1500, note: 'VAT on accommodation (15%; NHIL/GETFund levies may add 2.5%).' }),
  rule('RW', 'RW_VAT', 'VAT', 'vat', { rateBp: 1800, note: 'VAT on hotel accommodation (18%).' }),
  rule('TZ', 'TZ_VAT', 'VAT', 'vat', { rateBp: 1800, note: 'VAT on accommodation (18%).' }),
  rule('UG', 'UG_VAT', 'VAT', 'vat', { rateBp: 1800, note: 'VAT on accommodation (18%).' }),
  rule('ET', 'ET_VAT', 'VAT', 'vat', { rateBp: 1500, note: 'VAT on accommodation (15%).' }),
  rule('ZM', 'ZM_VAT', 'VAT', 'vat', { rateBp: 1600, note: 'VAT on accommodation (16%).' }),
  rule('BW', 'BW_VAT', 'VAT', 'vat', { rateBp: 1400, note: 'VAT on accommodation (14%).' }),
  rule('NA', 'NA_VAT', 'VAT', 'vat', { rateBp: 1500, note: 'VAT on accommodation (15%).' }),
  rule('MZ', 'MZ_VAT', 'IVA', 'vat', { rateBp: 1600, note: 'VAT on accommodation (16%).' }),
  rule('SN', 'SN_VAT', 'VAT (TVA)', 'vat', { rateBp: 1800, note: 'VAT on accommodation (18%).' }),
  rule('CI', 'CI_VAT', 'VAT (TVA)', 'vat', { rateBp: 1800, note: 'VAT on accommodation (18%).' }),
  rule('CM', 'CM_VAT', 'VAT (TVA)', 'vat', { rateBp: 1925, note: 'VAT on accommodation (19.25%).' }),

  // --- Asia & Middle East ---
  rule('CN', 'CN_VAT', 'VAT', 'vat', { rateBp: 600, note: 'VAT on modern services (6%); hotels usually include it in the room rate.' }),
  rule('JP', 'JP_CONSUMPTION', 'Consumption tax', 'vat', { rateBp: 1000, note: 'Consumption tax (10%); some cities add a separate accommodation tax.' }),
  rule('SG', 'SG_GST', 'GST', 'vat', { rateBp: 900, note: 'Goods and services tax (9%).' }),
  rule('KR', 'KR_VAT', 'VAT', 'vat', { rateBp: 1000, note: 'VAT on accommodation (10%).' }),
  rule('IN', 'IN_GST', 'GST', 'vat', { rateBp: 1200, note: 'GST for rooms up to ₹7,500 per night (12%); higher slabs apply above that.' }),
  rule('TH', 'TH_VAT', 'VAT', 'vat', { rateBp: 700, note: 'VAT on accommodation (7%).' }),
  rule('MY', 'MY_SST', 'SST', 'vat', { rateBp: 800, note: 'Sales and service tax on accommodation (8%).' }),
  rule('ID', 'ID_VAT', 'PPN', 'vat', { rateBp: 1100, note: 'VAT on accommodation (11%).' }),
  rule('PH', 'PH_VAT', 'VAT', 'vat', { rateBp: 1200, note: 'VAT on accommodation (12%).' }),
  rule('VN', 'VN_VAT', 'VAT', 'vat', { rateBp: 1000, note: 'VAT on accommodation (10%; temporary reductions may apply).' }),
  rule('AE', 'AE_VAT', 'VAT', 'vat', { rateBp: 500, note: 'VAT on accommodation (5%).' }),
  rule('AE', 'AE_MUNICIPALITY', 'Municipality fee', 'levy', { rateBp: 700, note: 'Municipality fee on hotel stays (7%).' }),
  rule('SA', 'SA_VAT', 'VAT', 'vat', { rateBp: 1500, note: 'VAT on accommodation (15%).' }),
  rule('TR', 'TR_VAT', 'VAT (KDV)', 'vat', { rateBp: 1000, note: 'VAT on accommodation (10%).' }),

  // --- Europe ---
  rule('FR', 'FR_VAT', 'VAT (TVA)', 'vat', { rateBp: 1000, note: 'Reduced VAT rate for hotel accommodation (10%).' }),
  rule('FR', 'FR_CITY_TAX', 'City tax (taxe de séjour)', 'city_tax', { perGuestNightCents: 220, note: 'Indicative city tax per guest per night (about €2–3); minors are usually exempt.' }),
  rule('DE', 'DE_VAT', 'VAT (MwSt)', 'vat', { rateBp: 700, note: 'Reduced VAT rate for short-term accommodation (7%).' }),
  rule('GB', 'GB_VAT', 'VAT', 'vat', { rateBp: 2000, note: 'Standard VAT on accommodation (20%).' }),
  rule('ES', 'ES_VAT', 'VAT (IVA)', 'vat', { rateBp: 1000, note: 'Reduced VAT rate for accommodation (10%).' }),
  rule('IT', 'IT_VAT', 'VAT (IVA)', 'vat', { rateBp: 1000, note: 'Reduced VAT rate for accommodation (10%).' }),
  rule('IT', 'IT_CITY_TAX', 'City tax (imposta di soggiorno)', 'city_tax', { perGuestNightCents: 200, note: 'Indicative city tax per guest per night (about €2), varies by city.' }),
  rule('PT', 'PT_VAT', 'VAT (IVA)', 'vat', { rateBp: 600, note: 'Reduced VAT rate for accommodation (6%).' }),
  rule('GR', 'GR_VAT', 'VAT (ΦΠΑ)', 'vat', { rateBp: 1300, note: 'Reduced VAT rate for accommodation (13%).' }),
  rule('NL', 'NL_VAT', 'VAT (BTW)', 'vat', { rateBp: 900, note: 'Reduced VAT rate for hotel accommodation (9%).' }),
  rule('CH', 'CH_VAT', 'VAT (MWST)', 'vat', { rateBp: 380, note: 'Special VAT rate for accommodation (3.8%).' }),
  rule('AU', 'AU_GST', 'GST', 'vat', { rateBp: 1000, note: 'Goods and services tax (10%).' }),
  rule('NZ', 'NZ_GST', 'GST', 'vat', { rateBp: 1500, note: 'Goods and services tax (15%).' }),

  // --- Americas ---
  rule('US', 'US_OCCUPANCY', 'Occupancy tax', 'occupancy', { rateBp: 1250, note: 'Indicative state + local lodging tax (about 12.5%); varies by city.' }),
  rule('CA', 'CA_HST', 'HST', 'vat', { rateBp: 1300, note: 'Indicative harmonised sales tax (13%, Ontario); varies by province.' }),
  rule('MX', 'MX_VAT', 'VAT (IVA)', 'vat', { rateBp: 1600, note: 'VAT on accommodation (16%).' }),
  rule('BR', 'BR_ISS', 'ISS', 'service', { rateBp: 500, note: 'Service tax on accommodation (indicative 5%).' }),
  rule('AR', 'AR_VAT', 'VAT (IVA)', 'vat', { rateBp: 2100, note: 'VAT on accommodation (21%).' }),
  rule('CL', 'CL_VAT', 'VAT (IVA)', 'vat', { rateBp: 1900, note: 'VAT on accommodation (19%).' }),
  rule('CO', 'CO_VAT', 'VAT (IVA)', 'vat', { rateBp: 1900, note: 'VAT on accommodation (19%).' }),
];

export const DEFAULT_REGULATIONS = {
  summary: 'Local accommodation rules apply. Hosts must be able to show their registration or licence on request.',
  idRequirement: 'Valid photo ID or passport for all guests.',
  touristTaxNote: '',
  checkInNote: 'Standard check-in is in the afternoon and check-out in the morning (local time of the stay).',
};

export const REGULATIONS = [
  {
    countryCode: 'KE',
    summary: 'Tourist accommodation is regulated under the Tourism Act; licensed establishments must display their registration.',
    idRequirement: 'Kenyan ID, passport or alien card for every guest.',
    touristTaxNote: 'Tourism levy (2%) and VAT (16%) are added to the bill; a separate county levy may apply at the property.',
    checkInNote: 'Check-in from 14:00 EAT; most properties ask for ID details on arrival.',
  },
  {
    countryCode: 'MA',
    summary: 'Riads and hotels must register guests with the local authorities (fiche de police).',
    idRequirement: 'Passport for foreign guests; CIN for Moroccan residents.',
    touristTaxNote: 'Tourist city tax is charged per guest per night and collected by the host.',
    checkInNote: 'Check-in from 15:00; alcohol is not served in many traditional riads.',
  },
  {
    countryCode: 'ZA',
    summary: 'Tourism levy applies to accommodation and establishments must keep a guest register.',
    idRequirement: 'Valid ID or passport for all guests.',
    touristTaxNote: 'VAT (15%) is included in the price shown at checkout.',
    checkInNote: 'Check-in from 14:00 SAST.',
  },
  {
    countryCode: 'EG',
    summary: 'Hotels collect a municipality fee and must register foreign guests with the tourist police.',
    idRequirement: 'Passport for foreign guests; Egyptian ID for residents.',
    touristTaxNote: 'VAT (14%) and municipality fee (2%) are shown in the price breakdown.',
    checkInNote: 'Check-in from 14:00 EET.',
  },
  {
    countryCode: 'FR',
    summary: 'Taxe de séjour is collected per guest per night (minors are usually exempt) and hosts must declare guests.',
    idRequirement: 'Passport or national ID; some stays ask for proof of address for foreign guests.',
    touristTaxNote: 'City tax is shown as a separate line at checkout.',
    checkInNote: 'Check-in from 15:00 CET; check-out by 11:00.',
  },
  {
    countryCode: 'IT',
    summary: 'Imposta di soggiorno is collected in most cities and hosts must report guest details to the police.',
    idRequirement: 'Passport or ID card for every guest (required for the police report).',
    touristTaxNote: 'City tax is per guest per night and varies by municipality.',
    checkInNote: 'Check-in from 15:00 CET.',
  },
  {
    countryCode: 'DE',
    summary: 'Some municipalities charge a Kurtaxe (guest tax) and hosts must report guests (Meldeschein).',
    idRequirement: 'Passport or national ID.',
    touristTaxNote: 'Kurtaxe, where it applies, is payable locally.',
    checkInNote: 'Check-in from 15:00 CET; quiet hours usually apply after 22:00.',
  },
  {
    countryCode: 'ES',
    summary: 'Tourist tax applies in some regions (e.g. Catalonia, the Balearics) and all guests must be registered.',
    idRequirement: 'Passport or national ID; all guests are registered with the authorities.',
    touristTaxNote: 'Regional tourist tax, where it applies, is payable at the property.',
    checkInNote: 'Check-in from 15:00 CET.',
  },
  {
    countryCode: 'US',
    summary: 'Lodging taxes vary by state and city; operators must collect them and may ask for government ID at check-in.',
    idRequirement: 'Government-issued photo ID; international guests should bring a passport.',
    touristTaxNote: 'Occupancy tax is an indicative blended state + local rate.',
    checkInNote: 'Check-in from 16:00 local time; check-out by 11:00.',
  },
  {
    countryCode: 'GB',
    summary: 'No city tourist tax; operators must keep a guest register and check right-to-rent for longer stays in some areas.',
    idRequirement: 'Passport or national ID.',
    touristTaxNote: 'VAT (20%) is included in the price breakdown.',
    checkInNote: 'Check-in from 15:00 GMT/BST.',
  },
  {
    countryCode: 'JP',
    summary: 'Foreign guests are registered under the Hotel Business Act and some cities levy an accommodation tax.',
    idRequirement: 'Passport for foreign guests; residence card for residents.',
    touristTaxNote: 'City accommodation tax, where it applies, is payable locally.',
    checkInNote: 'Check-in from 15:00 JST; check-out by 10:00.',
  },
  {
    countryCode: 'CN',
    summary: 'Hotels register foreign guests with the local police and must record passport details.',
    idRequirement: 'Passport for foreign guests; Chinese ID card for residents.',
    touristTaxNote: 'VAT (6%) is usually already included in the room rate.',
    checkInNote: 'Check-in from 14:00 CST; international guests must present a passport.',
  },
  {
    countryCode: 'SG',
    summary: 'Hotels are licensed under the Hotels Act and must register guests.',
    idRequirement: 'Passport, NRIC or work pass.',
    touristTaxNote: 'GST (9%) is shown in the price breakdown.',
    checkInNote: 'Check-in from 15:00 SGT.',
  },
  {
    countryCode: 'AE',
    summary: 'Hotels add a municipality fee and service charge; guests must present a passport and visa or residency where applicable.',
    idRequirement: 'Passport for all guests; Emirates ID for residents.',
    touristTaxNote: 'VAT (5%) and municipality fee (7%) are shown in the breakdown.',
    checkInNote: 'Check-in from 15:00 GST.',
  },
  {
    countryCode: 'TH',
    summary: 'Hotels must report foreign guests (TM.30) and are licensed by the Ministry of Tourism.',
    idRequirement: 'Passport for foreign guests; Thai ID card for residents.',
    touristTaxNote: 'VAT (7%) is shown in the price breakdown.',
    checkInNote: 'Check-in from 14:00 ICT.',
  },
  {
    countryCode: 'IN',
    summary: 'Foreign guests must present a passport and valid visa; hotels file Form C with the police.',
    idRequirement: 'Passport and visa for foreign guests; Aadhaar or ID for residents.',
    touristTaxNote: 'GST depends on the nightly room rate (12% up to ₹7,500).',
    checkInNote: 'Check-in from 14:00 IST.',
  },
  {
    countryCode: 'GR',
    summary: 'A climate resilience fee applies per night (seasonal) and all guests must present ID.',
    idRequirement: 'Passport or national ID.',
    touristTaxNote: 'Climate resilience fee is payable at the property.',
    checkInNote: 'Check-in from 15:00 EET.',
  },
  {
    countryCode: 'TR',
    summary: 'Hotels must register guests and collect accommodation tax.',
    idRequirement: 'Passport for foreign guests; Turkish ID for residents.',
    touristTaxNote: 'VAT (10%) is shown in the price breakdown.',
    checkInNote: 'Check-in from 14:00 TRT.',
  },
  {
    countryCode: 'BR',
    summary: 'Establishments register guests with the local tourism authority; ISS is a municipal service tax.',
    idRequirement: 'Passport or Brazilian ID (RG/CPF).',
    touristTaxNote: 'ISS (indicative 5%) is shown in the price breakdown.',
    checkInNote: 'Check-in from 14:00 BRT.',
  },
  {
    countryCode: 'AU',
    summary: 'Operators must keep a guest register; some states levy a short-stay levy.',
    idRequirement: 'Photo ID or passport.',
    touristTaxNote: 'GST (10%) is shown in the price breakdown.',
    checkInNote: 'Check-in from 14:00 AEST/AEDT.',
  },
];

/* ------------------------------------------------------------------ */
/* Seeding + queries                                                    */
/* ------------------------------------------------------------------ */

export function ensureTaxData(db, { force = false } = {}) {
  const existing = db.prepare('SELECT COUNT(*) AS n FROM tax_rules').get().n;
  if (existing > 0 && !force) return { rules: 0, regulations: 0 };
  const upsertRule = db.prepare(
    `INSERT INTO tax_rules (country_code, code, name, kind, rate_bp, per_guest_night_cents, per_night_cents, note, active)
     VALUES (@country_code, @code, @name, @kind, @rate_bp, @per_guest_night_cents, @per_night_cents, @note, 1)
     ON CONFLICT(country_code, code) DO UPDATE SET
       name = excluded.name, kind = excluded.kind, rate_bp = excluded.rate_bp,
       per_guest_night_cents = excluded.per_guest_night_cents, per_night_cents = excluded.per_night_cents,
       note = excluded.note, active = 1`
  );
  const upsertReg = db.prepare(
    `INSERT INTO country_regulations (country_code, summary, id_requirement, tourist_tax_note, check_in_note, source)
     VALUES (@country_code, @summary, @id_requirement, @tourist_tax_note, @check_in_note, 'StayDirect regulations table')
     ON CONFLICT(country_code) DO UPDATE SET
       summary = excluded.summary, id_requirement = excluded.id_requirement,
       tourist_tax_note = excluded.tourist_tax_note, check_in_note = excluded.check_in_note`
  );
  const run = db.transaction(() => {
    for (const r of TAX_RULES) {
      upsertRule.run({
        country_code: r.countryCode,
        code: r.code,
        name: r.name,
        kind: r.kind,
        rate_bp: r.rateBp,
        per_guest_night_cents: r.perGuestNightCents,
        per_night_cents: r.perNightCents,
        note: r.note,
      });
    }
    for (const r of REGULATIONS) {
      upsertReg.run({
        country_code: r.countryCode,
        summary: r.summary,
        id_requirement: r.idRequirement,
        tourist_tax_note: r.touristTaxNote,
        check_in_note: r.checkInNote,
      });
    }
  });
  run();
  return { rules: TAX_RULES.length, regulations: REGULATIONS.length };
}

function serializeRule(row) {
  return {
    countryCode: row.country_code,
    code: row.code,
    name: row.name,
    kind: row.kind,
    rateBp: row.rate_bp,
    ratePercent: row.rate_bp ? Math.round(row.rate_bp) / 100 : 0,
    perGuestNightCents: row.per_guest_night_cents,
    perNightCents: row.per_night_cents,
    note: row.note || '',
  };
}

export function serializeRegulations(row) {
  if (!row) return { ...DEFAULT_REGULATIONS, countryCode: null };
  return {
    countryCode: row.country_code,
    summary: row.summary || DEFAULT_REGULATIONS.summary,
    idRequirement: row.id_requirement || DEFAULT_REGULATIONS.idRequirement,
    touristTaxNote: row.tourist_tax_note || '',
    checkInNote: row.check_in_note || DEFAULT_REGULATIONS.checkInNote,
  };
}

/** Active tax rules + regulations for a country. */
export function getCountryTaxes(db, countryCode) {
  const code = typeof countryCode === 'string' ? countryCode.trim().toUpperCase() : '';
  const rules = code
    ? db.prepare('SELECT * FROM tax_rules WHERE country_code = ? AND active = 1 ORDER BY id').all(code).map(serializeRule)
    : [];
  const regRow = code ? db.prepare('SELECT * FROM country_regulations WHERE country_code = ?').get(code) : null;
  return { countryCode: code || null, rules, regulations: serializeRegulations(regRow) };
}

/**
 * Computes the taxes of a booking.
 *  - percentage rules: round(subtotal × rateBp / 10000)
 *  - per-guest-per-night rules: perGuestNightCents × guests × nights
 *  - per-night rules: perNightCents × nights
 * Returns { lines: [{ code, name, kind, amountCents, ... }], totalCents }.
 */
export function computeTaxes(db, countryCode, { subtotalCents = 0, nights = 0, guests = 0 } = {}) {
  const { rules } = getCountryTaxes(db, countryCode);
  const lines = [];
  let totalCents = 0;
  for (const r of rules) {
    const amountCents =
      Math.round((subtotalCents * r.rateBp) / 10000) +
      r.perGuestNightCents * guests * nights +
      r.perNightCents * nights;
    if (amountCents <= 0) continue;
    totalCents += amountCents;
    lines.push({
      code: r.code,
      name: r.name,
      kind: r.kind,
      rateBp: r.rateBp,
      ratePercent: r.ratePercent,
      perGuestNightCents: r.perGuestNightCents,
      perNightCents: r.perNightCents,
      amountCents,
      note: r.note,
    });
  }
  return { lines, totalCents };
}

/** Admin overview: number of rules/regulations and the countries covered. */
export function taxDataCounts(db) {
  return {
    rules: db.prepare('SELECT COUNT(*) AS n FROM tax_rules WHERE active = 1').get().n,
    regulations: db.prepare('SELECT COUNT(*) AS n FROM country_regulations').get().n,
    countries: db.prepare('SELECT COUNT(DISTINCT country_code) AS n FROM tax_rules WHERE active = 1').get().n,
  };
}

/**
 * Public tax catalogue for every country (used by the home-page booking preview):
 * { [countryCode]: [{ code, name, kind, rateBp, perGuestNightCents, perNightCents }] }
 */
export function allTaxRules(db) {
  const rows = db
    .prepare(
      `SELECT country_code, code, name, kind, rate_bp, per_guest_night_cents, per_night_cents
       FROM tax_rules WHERE active = 1 ORDER BY country_code, id`
    )
    .all();
  const byCountry = {};
  for (const r of rows) {
    const cc = r.country_code;
    if (!byCountry[cc]) byCountry[cc] = [];
    byCountry[cc].push({
      code: r.code,
      name: r.name,
      kind: r.kind,
      rateBp: r.rate_bp,
      perGuestNightCents: r.per_guest_night_cents,
      perNightCents: r.per_night_cents,
    });
  }
  return byCountry;
}

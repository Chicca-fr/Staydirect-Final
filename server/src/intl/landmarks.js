import { haversineKm } from '../geo/normalize.js';

/**
 * Landmarks around each destination: the city centre, the airports serving it and the main
 * tourist attractions. Distances from a listing to these points are computed on the fly with
 * the great-circle formula (no stored per-listing distances to go stale).
 *
 * Coordinates are approximate public reference points (airport terminals, central squares,
 * well-known sights) collected for the demo — accurate to a few hundred metres, which is
 * plenty for "3 km from the airport" style guidance. The `landmarks` table can be extended
 * or edited freely; the importer upserts by (city, name, kind).
 */

const L = (city, country, kind, name, lat, lng, iata = '') => ({ city, country, kind, name, iata, lat, lng });

export const LANDMARKS = [
  // --- Nairobi ---
  L('Nairobi', 'KE', 'centre', 'Nairobi City Centre', -1.2864, 36.8172),
  L('Nairobi', 'KE', 'airport', 'Jomo Kenyatta International Airport', -1.3192, 36.9278, 'NBO'),
  L('Nairobi', 'KE', 'airport', 'Wilson Airport', -1.3217, 36.8148, 'WIL'),
  L('Nairobi', 'KE', 'attraction', 'Nairobi National Park', -1.3733, 36.8587),
  L('Nairobi', 'KE', 'attraction', 'Nairobi National Museum', -1.2733, 36.8147),
  L('Nairobi', 'KE', 'attraction', 'Maasai Market', -1.2921, 36.8219),
  L('Nairobi', 'KE', 'attraction', 'Karen Blixen Museum', -1.3516, 36.7105),

  // --- Marrakesh ---
  L('Marrakesh', 'MA', 'centre', 'Jemaa el-Fnaa (Medina)', 31.6258, -7.9891),
  L('Marrakesh', 'MA', 'airport', 'Marrakesh Menara Airport', 31.6069, -8.0363, 'RAK'),
  L('Marrakesh', 'MA', 'attraction', 'Koutoubia Mosque', 31.6238, -7.9934),
  L('Marrakesh', 'MA', 'attraction', 'Jardin Majorelle', 31.6415, -8.0031),
  L('Marrakesh', 'MA', 'attraction', 'Bahia Palace', 31.6218, -7.9832),
  L('Marrakesh', 'MA', 'attraction', 'Saadian Tombs', 31.6172, -7.9886),

  // --- Cape Town ---
  L('Cape Town', 'ZA', 'centre', 'Cape Town City Centre', -33.9249, 18.4241),
  L('Cape Town', 'ZA', 'airport', 'Cape Town International Airport', -33.9715, 18.6021, 'CPT'),
  L('Cape Town', 'ZA', 'attraction', 'V&A Waterfront', -33.9069, 18.4207),
  L('Cape Town', 'ZA', 'attraction', 'Table Mountain Cableway', -33.9628, 18.4098),
  L('Cape Town', 'ZA', 'attraction', 'Bo-Kaap', -33.9205, 18.4147),
  L('Cape Town', 'ZA', 'attraction', 'Kirstenbosch Botanical Garden', -33.988, 18.4327),

  // --- Lagos ---
  L('Lagos', 'NG', 'centre', 'Lagos Island (Marina)', 6.4541, 3.3947),
  L('Lagos', 'NG', 'airport', 'Murtala Muhammed International Airport', 6.5774, 3.3212, 'LOS'),
  L('Lagos', 'NG', 'attraction', 'National Museum Lagos', 6.4489, 3.3973),
  L('Lagos', 'NG', 'attraction', 'Lekki Conservation Centre', 6.4416, 3.5371),
  L('Lagos', 'NG', 'attraction', 'Nike Art Gallery', 6.4317, 3.457),

  // --- Cairo ---
  L('Cairo', 'EG', 'centre', 'Tahrir Square (Downtown)', 30.0444, 31.2357),
  L('Cairo', 'EG', 'airport', 'Cairo International Airport', 30.1219, 31.4056, 'CAI'),
  L('Cairo', 'EG', 'attraction', 'Pyramids of Giza', 29.9792, 31.1342),
  L('Cairo', 'EG', 'attraction', 'Egyptian Museum', 30.0478, 31.2336),
  L('Cairo', 'EG', 'attraction', 'Khan el-Khalili', 30.0477, 31.2622),
  L('Cairo', 'EG', 'attraction', 'Cairo Tower', 30.0459, 31.2243),

  // --- Hangzhou ---
  L('Hangzhou', 'CN', 'centre', 'Wulin Square', 30.2741, 120.1551),
  L('Hangzhou', 'CN', 'airport', 'Hangzhou Xiaoshan International Airport', 30.2295, 120.4345, 'HGH'),
  L('Hangzhou', 'CN', 'attraction', 'West Lake', 30.2431, 120.1502),
  L('Hangzhou', 'CN', 'attraction', 'Lingyin Temple', 30.2408, 120.1013),
  L('Hangzhou', 'CN', 'attraction', 'Hefang Street', 30.24, 120.169),
  L('Hangzhou', 'CN', 'attraction', 'Leifeng Pagoda', 30.2312, 120.1489),

  // --- Shanghai ---
  L('Shanghai', 'CN', 'centre', "People's Square", 31.2304, 121.4737),
  L('Shanghai', 'CN', 'airport', 'Shanghai Pudong International Airport', 31.1443, 121.8083, 'PVG'),
  L('Shanghai', 'CN', 'airport', 'Shanghai Hongqiao International Airport', 31.1979, 121.3363, 'SHA'),
  L('Shanghai', 'CN', 'attraction', 'The Bund', 31.24, 121.49),
  L('Shanghai', 'CN', 'attraction', 'Yu Garden', 31.2272, 121.4921),
  L('Shanghai', 'CN', 'attraction', 'Oriental Pearl Tower', 31.2397, 121.4998),
  L('Shanghai', 'CN', 'attraction', 'Nanjing Road', 31.235, 121.48),

  // --- Beijing ---
  L('Beijing', 'CN', 'centre', 'Tiananmen Square', 39.9055, 116.3976),
  L('Beijing', 'CN', 'airport', 'Beijing Capital International Airport', 40.0799, 116.6031, 'PEK'),
  L('Beijing', 'CN', 'airport', 'Beijing Daxing International Airport', 39.5098, 116.4105, 'PKX'),
  L('Beijing', 'CN', 'attraction', 'Forbidden City', 39.9163, 116.3972),
  L('Beijing', 'CN', 'attraction', 'Temple of Heaven', 39.8822, 116.4066),
  L('Beijing', 'CN', 'attraction', 'Great Wall at Badaling', 40.3597, 116.02),

  // --- Mombasa ---
  L('Mombasa', 'KE', 'centre', 'Mombasa Old Town', -4.0639, 39.6762),
  L('Mombasa', 'KE', 'airport', 'Moi International Airport', -4.0348, 39.5942, 'MBA'),
  L('Mombasa', 'KE', 'attraction', 'Fort Jesus', -4.0633, 39.6787),
  L('Mombasa', 'KE', 'attraction', 'Haller Park', -4.0244, 39.7256),
  L('Mombasa', 'KE', 'attraction', 'Nyali Beach', -4.05, 39.7),

  // --- Kigali ---
  L('Kigali', 'RW', 'centre', 'Kigali City Centre (Nyarugenge)', -1.9536, 30.0606),
  L('Kigali', 'RW', 'airport', 'Kigali International Airport', -1.9686, 30.1395, 'KGL'),
  L('Kigali', 'RW', 'attraction', 'Kigali Genocide Memorial', -1.931, 30.0607),
  L('Kigali', 'RW', 'attraction', 'Kimironko Market', -1.936, 30.126),
  L('Kigali', 'RW', 'attraction', 'Inema Arts Centre', -1.928, 30.112),

  // --- Zanzibar ---
  L('Zanzibar', 'TZ', 'centre', 'Stone Town', -6.1622, 39.1921),
  L('Zanzibar', 'TZ', 'airport', 'Abeid Amani Karume International Airport', -6.222, 39.2249, 'ZNZ'),
  L('Zanzibar', 'TZ', 'attraction', 'Forodhani Gardens', -6.1612, 39.1888),
  L('Zanzibar', 'TZ', 'attraction', 'Old Fort', -6.1618, 39.189),
  L('Zanzibar', 'TZ', 'attraction', 'Jozani Chwaka Bay National Park', -6.273, 39.41),

  // --- Arusha ---
  L('Arusha', 'TZ', 'centre', 'Arusha Clock Tower', -3.3731, 36.6822),
  L('Arusha', 'TZ', 'airport', 'Arusha Airport', -3.3678, 36.6333, 'ARK'),
  L('Arusha', 'TZ', 'airport', 'Kilimanjaro International Airport', -3.4294, 37.0745, 'JRO'),
  L('Arusha', 'TZ', 'attraction', 'Arusha National Park', -3.25, 36.85),
  L('Arusha', 'TZ', 'attraction', 'Maasai Market Arusha', -3.371, 36.685),

  // --- Kampala ---
  L('Kampala', 'UG', 'centre', 'Kampala Road', -0.3136, 32.5811),
  L('Kampala', 'UG', 'airport', 'Entebbe International Airport', 0.0424, 32.4435, 'EBB'),
  L('Kampala', 'UG', 'attraction', 'Kasubi Tombs', 0.3286, 32.5533),
  L('Kampala', 'UG', 'attraction', 'Uganda Museum', 0.336, 32.587),
  L('Kampala', 'UG', 'attraction', 'Owino Market', 0.3129, 32.568),

  // --- Accra ---
  L('Accra', 'GH', 'centre', 'Accra City Centre (Ridge)', 5.556, -0.1969),
  L('Accra', 'GH', 'airport', 'Kotoka International Airport', 5.6052, -0.1668, 'ACC'),
  L('Accra', 'GH', 'attraction', 'Independence Square', 5.5471, -0.1919),
  L('Accra', 'GH', 'attraction', 'Makola Market', 5.5465, -0.2066),
  L('Accra', 'GH', 'attraction', 'Jamestown Lighthouse', 5.535, -0.213),

  // --- Addis Ababa ---
  L('Addis Ababa', 'ET', 'centre', 'Meskel Square', 9.0108, 38.7613),
  L('Addis Ababa', 'ET', 'airport', 'Bole International Airport', 8.9779, 38.7993, 'ADD'),
  L('Addis Ababa', 'ET', 'attraction', 'National Museum of Ethiopia', 9.0116, 38.7625),
  L('Addis Ababa', 'ET', 'attraction', 'Holy Trinity Cathedral', 9.0156, 38.766),
  L('Addis Ababa', 'ET', 'attraction', 'Merkato', 9.034, 38.742),

  // --- Dubai ---
  L('Dubai', 'AE', 'centre', 'Downtown Dubai', 25.1972, 55.2744),
  L('Dubai', 'AE', 'airport', 'Dubai International Airport', 25.2532, 55.3657, 'DXB'),
  L('Dubai', 'AE', 'airport', 'Al Maktoum International Airport', 24.8964, 55.1614, 'DWC'),
  L('Dubai', 'AE', 'attraction', 'Burj Khalifa', 25.1972, 55.2744),
  L('Dubai', 'AE', 'attraction', 'Dubai Mall', 25.1985, 55.2796),
  L('Dubai', 'AE', 'attraction', 'Jumeirah Beach Residence', 25.0786, 55.1345),

  // --- London ---
  L('London', 'GB', 'centre', 'Trafalgar Square', 51.508, -0.1281),
  L('London', 'GB', 'airport', 'Heathrow Airport', 51.47, -0.4543, 'LHR'),
  L('London', 'GB', 'airport', 'Gatwick Airport', 51.1537, -0.1821, 'LGW'),
  L('London', 'GB', 'attraction', 'Big Ben & Parliament', 51.5007, -0.1246),
  L('London', 'GB', 'attraction', 'Tower Bridge', 51.5055, -0.0754),
  L('London', 'GB', 'attraction', 'British Museum', 51.5194, -0.127),

  // --- Paris ---
  L('Paris', 'FR', 'centre', 'Hôtel de Ville', 48.8566, 2.3522),
  L('Paris', 'FR', 'airport', 'Charles de Gaulle Airport', 49.0097, 2.5479, 'CDG'),
  L('Paris', 'FR', 'airport', 'Orly Airport', 48.7262, 2.3652, 'ORY'),
  L('Paris', 'FR', 'attraction', 'Eiffel Tower', 48.8584, 2.2945),
  L('Paris', 'FR', 'attraction', 'Louvre Museum', 48.8606, 2.3376),
  L('Paris', 'FR', 'attraction', 'Notre-Dame Cathedral', 48.853, 2.3499),

  // --- Singapore ---
  L('Singapore', 'SG', 'centre', 'Raffles Place', 1.2841, 103.8513),
  L('Singapore', 'SG', 'airport', 'Changi Airport', 1.3644, 103.9915, 'SIN'),
  L('Singapore', 'SG', 'attraction', 'Marina Bay Sands', 1.2834, 103.8607),
  L('Singapore', 'SG', 'attraction', 'Gardens by the Bay', 1.2816, 103.8636),
  L('Singapore', 'SG', 'attraction', 'Merlion Park', 1.2868, 103.8545),

  // --- Johannesburg ---
  L('Johannesburg', 'ZA', 'centre', 'Johannesburg CBD', -26.2041, 28.0473),
  L('Johannesburg', 'ZA', 'airport', 'O. R. Tambo International Airport', -26.1392, 28.246, 'JNB'),
  L('Johannesburg', 'ZA', 'airport', 'Lanseria International Airport', -25.9385, 27.9261, 'HLA'),
  L('Johannesburg', 'ZA', 'attraction', 'Apartheid Museum', -26.2376, 28.009),
  L('Johannesburg', 'ZA', 'attraction', 'Maboneng Precinct', -26.2048, 28.0608),
];

/** Upserts the bundled landmarks into the `landmarks` table (resolves city ids by name). */
export function ensureLandmarkData(db, { force = false } = {}) {
  const existing = db.prepare('SELECT COUNT(*) AS n FROM landmarks').get().n;
  if (existing > 0 && !force) return { landmarks: 0 };
  const findCity = db.prepare(
    `SELECT id, admin1_id FROM cities
     WHERE country_code = ? AND (name = ? COLLATE NOCASE OR ascii_name = ? COLLATE NOCASE)
     ORDER BY population DESC LIMIT 1`
  );
  const upsert = db.prepare(
    `INSERT INTO landmarks (city_id, country_code, region_id, name, kind, iata, latitude, longitude, source)
     VALUES (@city_id, @country_code, @region_id, @name, @kind, @iata, @latitude, @longitude, 'bundled')
     ON CONFLICT(city_id, name, kind) DO UPDATE SET
       iata = excluded.iata, latitude = excluded.latitude, longitude = excluded.longitude`
  );
  const run = db.transaction(() => {
    let n = 0;
    for (const l of LANDMARKS) {
      const city = findCity.get(l.country, l.city, l.city);
      if (!city) continue;
      upsert.run({
        city_id: city.id,
        country_code: l.country,
        region_id: city.admin1_id ?? null,
        name: l.name,
        kind: l.kind,
        iata: l.iata || null,
        latitude: l.lat,
        longitude: l.lng,
      });
      n += 1;
    }
    return n;
  });
  return { landmarks: run() };
}

export function listLandmarks(db, { cityId = null, kind = '', limit = 50 } = {}) {
  const where = [];
  const params = { limit: Math.min(Math.max(Number(limit) || 50, 1), 200) };
  if (cityId) {
    where.push('l.city_id = @cityId');
    params.cityId = Number(cityId);
  }
  if (kind) {
    where.push('l.kind = @kind');
    params.kind = kind;
  }
  const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';
  return db
    .prepare(
      `SELECT l.*, c.name AS city_name FROM landmarks l
       LEFT JOIN cities c ON c.id = l.city_id
       ${whereSql}
       ORDER BY l.kind, l.name COLLATE NOCASE LIMIT @limit`
    )
    .all(params)
    .map((r) => ({
      id: r.id,
      cityId: r.city_id,
      cityName: r.city_name || null,
      countryCode: r.country_code,
      name: r.name,
      kind: r.kind,
      iata: r.iata || null,
      latitude: r.latitude,
      longitude: r.longitude,
    }));
}

const round1 = (n) => Math.round(n * 10) / 10;

/** Rough travel time for a distance: walk under 1.2 km, otherwise drive at ~30 km/h city speed. */
export function travelEstimate(km) {
  if (km <= 1.2) return { mode: 'walk', minutes: Math.max(1, Math.round((km / 5) * 60)) };
  return { mode: 'drive', minutes: Math.max(3, Math.round((km / 30) * 60)) };
}

/**
 * Distances from a listing to the city centre, the nearest airports and the top attractions.
 * Uses the property's city landmarks when available and falls back to a lat/lng bounding box
 * (±2°) so listings in cities without seeded landmarks still get useful results.
 */
export function distancesForProperty(db, property) {
  if (!property || property.latitude == null || property.longitude == null) return null;
  const lat = Number(property.latitude);
  const lng = Number(property.longitude);
  const rows = property.city_id
    ? db
        .prepare(
          `SELECT * FROM landmarks
           WHERE city_id = @cityId OR (latitude BETWEEN @minLat AND @maxLat AND longitude BETWEEN @minLng AND @maxLng)`
        )
        .all({ cityId: property.city_id, minLat: lat - 2, maxLat: lat + 2, minLng: lng - 2, maxLng: lng + 2 })
    : db
        .prepare('SELECT * FROM landmarks WHERE latitude BETWEEN @minLat AND @maxLat AND longitude BETWEEN @minLng AND @maxLng')
        .all({ minLat: lat - 2, maxLat: lat + 2, minLng: lng - 2, maxLng: lng + 2 });

  const withKm = rows
    .map((r) => ({ ...r, km: haversineKm(lat, lng, r.latitude, r.longitude) }))
    .sort((a, b) => a.km - b.km);
  const fmt = (r) => {
    const est = travelEstimate(r.km);
    return {
      name: r.name,
      km: round1(r.km),
      mode: est.mode,
      minutes: est.minutes,
      ...(est.mode === 'walk' ? { walkMinutes: est.minutes } : { driveMinutes: est.minutes }),
      ...(r.iata ? { iata: r.iata } : {}),
    };
  };

  const sameCity = withKm.filter((r) => r.city_id && r.city_id === property.city_id);
  const pool = sameCity.length ? sameCity : withKm;

  const centreRow = pool.find((r) => r.kind === 'centre');
  let centre = centreRow ? fmt(centreRow) : null;
  if (!centre && property.city_id) {
    const city = db.prepare('SELECT name, latitude, longitude FROM cities WHERE id = ?').get(property.city_id);
    if (city) {
      centre = fmt({ name: `${city.name} city centre`, latitude: city.latitude, longitude: city.longitude });
    }
  }
  const airports = pool.filter((r) => r.kind === 'airport' && r.km <= 200).slice(0, 2).map(fmt);
  const attractions = pool.filter((r) => r.kind === 'attraction' && r.km <= 100).slice(0, 4).map(fmt);
  const nearestAirport = airports[0] || null;

  return {
    reference: { latitude: lat, longitude: lng },
    centre,
    airports,
    nearestAirport,
    attractions,
    landmarkCount: pool.length,
  };
}

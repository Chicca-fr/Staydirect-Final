#!/usr/bin/env node
/**
 * Imports the bundled geographical dataset (server/data/geo) into the SQLite database.
 *
 *   npm run geo:import          # first run only: skips when countries already exist
 *   npm run geo:import -- --force   # re-sync after `npm run geo:update` (upsert, ids preserved)
 *
 * The server also does this automatically on first start; this script is for explicit runs,
 * CI and after refreshing the dataset. Existing properties/users keep their ids and foreign keys;
 * listings created before the geo upgrade get their structured location backfilled.
 */
import { getDb, closeDb } from '../src/db.js';
import { importBundledGeo, geoCounts } from '../src/geo/import.js';
import { migrationStatus } from '../src/migrate.js';

const force = process.argv.includes('--force');
const db = getDb();
const result = importBundledGeo(db, { force });
const counts = geoCounts(db);

console.log(result.skipped ? 'Geo data already present — nothing imported (use --force to re-sync).' : 'Geo data imported.');
console.log('Counts:', counts);
console.log('Migrations:', migrationStatus(db).map((m) => `${m.id}${m.applied ? ' ✓' : ' (pending)'}`).join(', '));
closeDb();

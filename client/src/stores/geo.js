import { defineStore } from 'pinia';
import { api } from '../api.js';

/**
 * Client cache for the geographical reference data (countries, regions, districts, cities,
 * nationalities). Every lookup is server-side filtered and paginated, so the browser only ever
 * holds the pages a picker actually shows. Responses are cached per query key so repeated
 * opens of a dropdown are instant and don't hit the API again.
 */

const norm = (value) => String(value ?? '').trim().toLowerCase();

/** In-flight request de-duplication (not reactive on purpose). */
const inflight = new Map();

async function cached(map, key, loader) {
  if (map[key]) return map[key];
  if (inflight.has(key)) return inflight.get(key);
  const promise = loader()
    .then((data) => {
      map[key] = data;
      return data;
    })
    .finally(() => inflight.delete(key));
  inflight.set(key, promise);
  return promise;
}

export const useGeoStore = defineStore('geo', {
  state: () => ({
    countries: {}, // key: q -> { items, total, page, pages, hasMore }
    countryDetails: {}, // key: code -> country (with hasRegions)
    regions: {}, // key: `${code}|${q}` -> { items, total, page, pages, hasMore, hasRegions }
    districts: {}, // key: `${regionId}|${q}` -> { items, total, page, pages, hasMore }
    cities: {}, // key: `${country}|${region}|${district}|${q}` -> { items, total, page, pages, hasMore }
    nationalities: {}, // key: `${kind}|${q}` -> { items, total, page, pages, hasMore }
    described: {}, // key: describe params -> { country, region, city }
    loading: {}, // key -> boolean
  }),
  actions: {
    async _paged(bucket, key, path, query, { page = 1, append = false } = {}) {
      const existing = this[bucket][key];
      if (existing && page === 1 && !append) return existing;
      if (existing && append && page <= existing.page) return existing;
      this.loading[key] = true;
      try {
        const data = await api(path, { query: { ...query, page } });
        if (append && existing) {
          const merged = {
            ...data,
            items: [...existing.items, ...data.items.filter((it) => !existing.items.some((e) => e.id === it.id))],
          };
          this[bucket][key] = merged;
          return merged;
        }
        this[bucket][key] = data;
        return data;
      } finally {
        delete this.loading[key];
      }
    },

    /** GET /api/geo/countries — searchable list of all ISO 3166 countries and territories. */
    searchCountries(q = '', opts = {}) {
      const key = norm(q);
      return this._paged('countries', key, '/geo/countries', { q: q.trim(), limit: 30 }, opts);
    },

    async loadCountry(code) {
      if (!code) return null;
      const key = String(code).toUpperCase();
      if (this.countryDetails[key]) return this.countryDetails[key];
      const country = await cached(this.countryDetails, key, () =>
        api(`/geo/countries/${key}`).then((data) => data.country)
      );
      return country;
    },

    /** Regions / states / provinces of one country (empty when the country has none). */
    searchRegions(countryCode, q = '', opts = {}) {
      const key = `${String(countryCode).toUpperCase()}|${norm(q)}`;
      return this._paged('regions', key, `/geo/countries/${String(countryCode).toUpperCase()}/regions`, {
        q: q.trim(),
        limit: 50,
      }, opts);
    },

    /** Districts / counties of one region. */
    searchDistricts(regionId, q = '', opts = {}) {
      const key = `${regionId}|${norm(q)}`;
      return this._paged('districts', key, `/geo/regions/${regionId}/districts`, { q: q.trim(), limit: 50 }, opts);
    },

    /** Cities filtered by country (and optionally region / district), most populous first. */
    searchCities({ country, region = '', district = '', q = '' } = {}, opts = {}) {
      if (!country) return Promise.resolve({ items: [], total: 0, page: 1, pages: 1, hasMore: false });
      const key = `${String(country).toUpperCase()}|${region || ''}|${district || ''}|${norm(q)}`;
      return this._paged('cities', key, '/geo/cities', {
        country: String(country).toUpperCase(),
        region: region || '',
        district: district || '',
        q: q.trim(),
        limit: 20,
      }, opts);
    },

    /** Nationalities (countries' demonyms) plus statuses such as Stateless / Refugee. */
    searchNationalities(q = '', { kind = '' } = {}, opts = {}) {
      const key = `${kind}|${norm(q)}`;
      return this._paged('nationalities', key, '/geo/nationalities', { q: q.trim(), kind, limit: 30 }, opts);
    },

    /** Restores picker labels (country / region / city) from URL params or legacy city text. */
    async describe(params = {}) {
      const clean = {};
      for (const k of ['country', 'region', 'cityId', 'city']) {
        if (params[k] !== undefined && params[k] !== null && params[k] !== '') clean[k] = String(params[k]);
      }
      if (!Object.keys(clean).length) return { country: null, region: null, city: null };
      const key = JSON.stringify(clean);
      if (this.described[key]) return this.described[key];
      const data = await cached(this.described, key, () => api('/geo/describe', { query: clean }));
      return data;
    },

    /** Public suggestion for a missing city/region; reviewed by an administrator. */
    submitLocationRequest(payload) {
      return api('/geo/location-requests', { method: 'POST', body: payload });
    },

    isLoading(key) {
      return Boolean(this.loading[key]);
    },
  },
});

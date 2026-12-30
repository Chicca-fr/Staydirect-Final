<script setup>
import { computed, onMounted, reactive, ref, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { usePropertiesStore } from '../stores/properties.js';
import { useGeoStore } from '../stores/geo.js';
import PropertyCard from '../components/PropertyCard.vue';
import StayRail from '../components/StayRail.vue';
import GeoPicker from '../components/GeoPicker.vue';
import { PROPERTY_TYPES } from '../constants.js';
import { todayISO, prettyRange, addDaysISO } from '../format.js';
import { api } from '../api.js';
import { t } from '../i18n/index.js';

const route = useRoute();
const router = useRouter();
const store = usePropertiesStore();
const geo = useGeoStore();
const today = todayISO();

const emptyGeo = () => ({
  countryCode: null,
  countryName: '',
  regionId: null,
  regionName: '',
  districtId: null,
  districtName: '',
  cityId: null,
  cityName: '',
  latitude: null,
  longitude: null,
});

const filters = reactive({
  geo: emptyGeo(),
  type: '',
  guests: '',
  checkIn: '',
  checkOut: '',
  sort: 'recommended',
  near: '',
  radius: '',
  q: '', // free-text destination, region, city or property name
});
const filterError = ref('');
const nearError = ref('');
const locating = ref(false);
const geoReady = ref(false);
/** 'grid' = cards in a grid, 'scroll' = one horizontal rail you can scroll without opening a stay. */
const viewMode = ref('grid');
const RADIUS_OPTIONS = [5, 10, 25, 50, 100, 250];

let syncToken = 0;

/* ---------------- Free-text destination search (autocomplete + tolerant matching) ---------------- */
const suggestions = ref([]);
const suggestOpen = ref(false);
const suggestLoading = ref(false);
const suggestMessage = ref('');
const activeSuggestion = ref(-1);
let suggestTimer = null;
let suggestSeq = 0;

async function loadSuggestions() {
  const text = filters.q.trim();
  const seq = ++suggestSeq;
  if (text.length < 2) {
    suggestions.value = [];
    suggestMessage.value = '';
    suggestOpen.value = false;
    return;
  }
  suggestLoading.value = true;
  try {
    const data = await api('/geo/destinations', { query: { q: text, limit: 8 } });
    if (seq !== suggestSeq) return;
    suggestions.value = data.suggestions || [];
    suggestMessage.value = data.message || '';
    suggestOpen.value = true;
    activeSuggestion.value = -1;
  } catch {
    if (seq !== suggestSeq) return;
    suggestions.value = [];
    suggestMessage.value = '';
  } finally {
    if (seq === suggestSeq) suggestLoading.value = false;
  }
}
function onSearchInput() {
  clearTimeout(suggestTimer);
  suggestTimer = setTimeout(loadSuggestions, 180);
}
function onSearchKeydown(e) {
  if (!suggestOpen.value || !suggestions.value.length) return;
  if (e.key === 'ArrowDown') {
    e.preventDefault();
    activeSuggestion.value = (activeSuggestion.value + 1) % suggestions.value.length;
  } else if (e.key === 'ArrowUp') {
    e.preventDefault();
    activeSuggestion.value = (activeSuggestion.value - 1 + suggestions.value.length) % suggestions.value.length;
  } else if (e.key === 'Enter' && activeSuggestion.value >= 0) {
    e.preventDefault();
    chooseSuggestion(suggestions.value[activeSuggestion.value]);
  } else if (e.key === 'Escape') {
    suggestOpen.value = false;
  }
}
function chooseSuggestion(item) {
  suggestOpen.value = false;
  activeSuggestion.value = -1;
  const f = item.filter || {};
  if (item.kind === 'property') {
    // A property suggestion opens the stay directly, keeping the dates and guests.
    router.push({
      name: 'property',
      params: { id: item.id },
      query: { checkIn: filters.checkIn || undefined, checkOut: filters.checkOut || undefined, guests: filters.guests || undefined },
    });
    return;
  }
  filters.q = item.label;
  if (f.country) {
    filters.geo.countryCode = f.country;
    filters.geo.countryName = '';
    filters.geo.regionId = null;
    filters.geo.regionName = '';
    filters.geo.districtId = null;
    filters.geo.districtName = '';
    filters.geo.cityId = null;
    filters.geo.cityName = '';
  }
  if (f.region) {
    filters.geo.regionId = f.region;
    filters.geo.regionName = '';
  }
  if (f.cityId) {
    filters.geo.cityId = f.cityId;
    filters.geo.cityName = item.label;
  }
  apply({ q: item.label, clearGeo: true });
}

function onSearchBlur() {
  // Let a click on a suggestion register before closing the list.
  setTimeout(() => { suggestOpen.value = false; }, 160);
}
function clearSearch() {
  filters.q = '';
  suggestions.value = [];
  suggestOpen.value = false;
  apply();
}

function syncFromRoute() {
  const token = ++syncToken;
  const q = route.query;
  const str = (v) => (typeof v === 'string' ? v : '');
  filters.type = str(q.type);
  filters.guests = str(q.guests);
  filters.checkIn = str(q.checkIn);
  filters.checkOut = str(q.checkOut);
  filters.sort = str(q.sort) || 'recommended';
  filters.near = str(q.near);
  filters.radius = str(q.radius);
  filters.q = str(q.q);
  nearError.value = '';
  geoReady.value = false;

  const geoParams = { country: str(q.country), region: str(q.region), cityId: str(q.cityId), city: str(q.city) };
  const hasGeo = Object.values(geoParams).some(Boolean);
  if (!hasGeo) {
    filters.geo = emptyGeo();
    geoReady.value = true;
    load();
    return;
  }
  // Restore the cascade labels (and the legacy ?city=Name link) from the server.
  geo
    .describe(geoParams)
    .then((d) => {
      if (token !== syncToken) return;
      filters.geo = {
        countryCode: d.country?.value || null,
        countryName: d.country?.label || '',
        regionId: d.region?.value || null,
        regionName: d.region?.label || '',
        districtId: d.city?.districtId || null,
        districtName: d.city?.districtName || '',
        cityId: d.city?.value || null,
        cityName: d.city?.label || '',
        latitude: d.city?.latitude ?? null,
        longitude: d.city?.longitude ?? null,
      };
    })
    .catch(() => {
      if (token !== syncToken) return;
      filters.geo = emptyGeo();
    })
    .finally(() => {
      if (token !== syncToken) return;
      geoReady.value = true;
      load();
    });
}

function load() {
  filterError.value = '';
  if (filters.checkIn && filters.checkOut && filters.checkOut <= filters.checkIn) {
    filterError.value = 'Check-out must be after check-in.';
    return;
  }
  const g = filters.geo;
  store.search({
    country: g.countryCode || '',
    region: g.regionId || '',
    cityId: g.cityId || '',
    type: filters.type,
    guests: filters.guests,
    checkIn: filters.checkIn,
    checkOut: filters.checkOut,
    sort: filters.sort,
    near: filters.near,
    radius: filters.near ? filters.radius || '50' : '',
    q: filters.q.trim(),
  });
}

function apply(opts = {}) {
  filterError.value = '';
  // A date range always stays valid: when check-out is not later than check-in, move it forward.
  if (filters.checkIn && filters.checkOut && filters.checkOut <= filters.checkIn) {
    filters.checkOut = addDaysISO(filters.checkIn, 1);
  }
  const query = {};
  const g = filters.geo;
  if (g.countryCode) query.country = String(g.countryCode);
  if (g.regionId) query.region = String(g.regionId);
  if (g.cityId) query.cityId = String(g.cityId);
  for (const key of ['type', 'guests', 'checkIn', 'checkOut']) {
    if (filters[key]) query[key] = String(filters[key]);
  }
  if (filters.q.trim()) query.q = filters.q.trim();
  if (filters.sort && filters.sort !== 'recommended') query.sort = filters.sort;
  if (filters.near) {
    query.near = filters.near;
    query.radius = filters.radius || '50';
  }
  router.push({ name: 'explore', query });
  void opts;
}

function clearFilters() {
  filters.q = '';
  filters.checkIn = '';
  filters.checkOut = '';
  filters.guests = '';
  filters.type = '';
  filters.near = '';
  filters.radius = '';
  suggestions.value = [];
  router.push({ name: 'explore' });
}

function toggleType(type) {
  filters.type = filters.type === type ? '' : type;
  apply();
}

/* ---------------- Proximity search ---------------- */
const cityPoint = computed(() => {
  const g = filters.geo;
  if (g.latitude == null || g.longitude == null) return null;
  return { lat: Number(g.latitude), lng: Number(g.longitude), label: g.cityName || 'the selected city' };
});

/** True when `near` is the coordinates of the selected city (set by the radius dropdown). */
const nearIsCity = computed(() => {
  if (!filters.near || !cityPoint.value) return false;
  const [lat, lng] = filters.near.split(',').map(Number);
  return Math.abs(lat - cityPoint.value.lat) < 0.02 && Math.abs(lng - cityPoint.value.lng) < 0.02;
});

const proximityText = computed(() => {
  if (!filters.near) return '';
  const r = filters.radius || '50';
  if (nearIsCity.value) return `within ${r} km of ${cityPoint.value.label}`;
  return `within ${r} km of your location`;
});

function onRadiusChange() {
  if (!filters.radius) {
    filters.near = '';
    if (filters.sort === 'distance') filters.sort = 'recommended';
    apply();
    return;
  }
  if (!cityPoint.value) return;
  filters.near = `${cityPoint.value.lat},${cityPoint.value.lng}`;
  if (filters.sort === 'recommended') filters.sort = 'distance';
  apply();
}

function useMyLocation() {
  nearError.value = '';
  if (!('geolocation' in navigator)) {
    nearError.value = 'This browser does not support location access. Pick a city and choose “Within … km” instead.';
    return;
  }
  locating.value = true;
  navigator.geolocation.getCurrentPosition(
    (pos) => {
      locating.value = false;
      filters.near = `${pos.coords.latitude.toFixed(4)},${pos.coords.longitude.toFixed(4)}`;
      if (!filters.radius) filters.radius = '50';
      if (filters.sort === 'recommended') filters.sort = 'distance';
      apply();
    },
    () => {
      locating.value = false;
      nearError.value = 'We could not read your location. Pick a city and choose “Within … km” instead.';
    },
    { timeout: 8000, maximumAge: 60000 }
  );
}

function clearProximity() {
  filters.near = '';
  filters.radius = '';
  if (filters.sort === 'distance') filters.sort = 'recommended';
  apply();
}

/* ---------------- Results text ---------------- */
const locationText = computed(() => {
  const g = filters.geo;
  if (filters.q.trim() && !g.cityId && !g.regionId && !g.countryCode) return filters.q.trim();
  return [g.cityName, !g.cityId ? g.regionName : '', g.countryName].filter(Boolean).join(', ');
});
const suggestionTypeLabel = (kind) =>
  ({ country: t('search.kindCountry'), region: t('search.kindRegion'), district: t('search.kindDistrict'), city: t('search.kindCity'), property: t('search.kindProperty') }[kind] || kind);

watch(
  () => route.query,
  () => syncFromRoute()
);
onMounted(() => syncFromRoute());
</script>

<template>
  <div class="page">
    <div class="container">
      <div class="page-head">
        <div>
          <h1 class="page-title">Find your next stay</h1>
          <p class="page-sub">
            Abodes, villas, casas and inns listed directly by their hosts. Search by country, region, city or
            distance — prices are shown in the local currency of each stay's country, and hosts pay a flat 3% fee.
          </p>
        </div>
      </div>

      <!-- Search & filters -->
      <form class="filters" @submit.prevent="apply">
        <!-- One search box: country, region, district, city or property name, with suggestions -->
        <div class="search-dest">
          <label for="f-q" class="search-dest-label">{{ t('search.destinationLabel') }}</label>
          <div class="search-dest-box">
            <svg class="search-dest-icon" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" /></svg>
            <input
              id="f-q"
              v-model="filters.q"
              type="search"
              class="input search-dest-input"
              :placeholder="t('search.destinationPlaceholder')"
              autocomplete="off"
              role="combobox"
              aria-autocomplete="list"
              :aria-expanded="suggestOpen && suggestions.length > 0"
              aria-controls="f-q-list"
              data-testid="destination-search"
              @input="onSearchInput"
              @keydown="onSearchKeydown"
              @focus="suggestions.length && (suggestOpen = true)"
              @blur="onSearchBlur"
            />
            <button v-if="filters.q" type="button" class="search-dest-clear" :aria-label="t('search.clear')" @click="clearSearch">×</button>
          </div>
          <ul v-if="suggestOpen && suggestions.length" id="f-q-list" class="search-dest-list" role="listbox" data-testid="destination-suggestions">
            <li
              v-for="(s, i) in suggestions"
              :key="s.kind + '-' + s.id"
              role="option"
              :aria-selected="i === activeSuggestion"
              class="search-dest-item"
              :class="{ active: i === activeSuggestion }"
              @mousedown.prevent="chooseSuggestion(s)"
            >
              <span class="search-dest-kind" :class="'kind-' + s.kind">{{ suggestionTypeLabel(s.kind) }}</span>
              <span class="search-dest-text">
                <strong>{{ s.label }}</strong>
                <span class="small muted">{{ s.subtitle }}</span>
              </span>
            </li>
          </ul>
          <span v-else-if="suggestOpen && suggestMessage" class="small muted search-dest-empty">{{ suggestMessage }}</span>
        </div>

        <div class="filters-row filters-row-geo">
          <GeoPicker
            id-prefix="f-geo"
            v-model="filters.geo"
            :levels="['country', 'region', 'city']"
            :allow-request="true"
            inline
          />
          <div class="field">
            <label for="f-in">Check-in</label>
            <input id="f-in" v-model="filters.checkIn" type="date" class="input" :min="today" />
          </div>
          <div class="field">
            <label for="f-out">Check-out</label>
            <input id="f-out" v-model="filters.checkOut" type="date" class="input" :min="filters.checkIn || today" />
          </div>
          <div class="field">
            <label for="f-guests">Guests</label>
            <select id="f-guests" v-model="filters.guests" class="select">
              <option value="">Any</option>
              <option v-for="n in 12" :key="n" :value="String(n)">{{ n }}</option>
            </select>
          </div>
          <div class="field">
            <label for="f-radius">Distance</label>
            <select id="f-radius" v-model="filters.radius" class="select" :disabled="!cityPoint && !filters.near" @change="onRadiusChange">
              <option value="">Any distance</option>
              <option v-for="r in RADIUS_OPTIONS" :key="r" :value="String(r)">Within {{ r }} km</option>
            </select>
          </div>
          <div class="field">
            <label for="f-sort">Sort by</label>
            <select id="f-sort" v-model="filters.sort" class="select">
              <option value="recommended">Recommended</option>
              <option v-if="filters.near" value="distance">Nearest first</option>
              <option value="grade_desc">Grade: high to low</option>
              <option value="price_asc">Price: low to high</option>
              <option value="price_desc">Price: high to low</option>
            </select>
          </div>
          <button class="btn btn-primary" type="submit">Search</button>
        </div>

        <div class="proximity-row">
          <button type="button" class="btn btn-outline btn-sm" :disabled="locating" @click="useMyLocation">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="3" /><path d="M12 2v3M12 19v3M2 12h3M19 12h3" /></svg>
            {{ locating ? 'Locating…' : 'Use my location' }}
          </button>
          <span v-if="!cityPoint && !filters.near" class="small muted">Pick a city to search within a radius, or use your current location.</span>
          <span v-else-if="filters.near" class="chip chip-active">
            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 21s7-6.1 7-11a7 7 0 1 0-14 0c0 4.9 7 11 7 11Z" /><circle cx="12" cy="10" r="2.4" /></svg>
            Proximity: {{ proximityText }}
            <button type="button" class="chip-remove" aria-label="Remove proximity filter" @click="clearProximity">×</button>
          </span>
          <span v-if="nearError" class="field-error">{{ nearError }}</span>
        </div>

        <p v-if="filterError" class="field-error" style="margin-top: 10px">{{ filterError }}</p>

        <div class="type-chips">
          <button type="button" class="chip chip-btn" :class="{ active: !filters.type }" @click="toggleType(filters.type)">
            All stays
          </button>
          <button
            v-for="t in PROPERTY_TYPES"
            :key="t.value"
            type="button"
            class="chip chip-btn"
            :class="{ active: filters.type === t.value }"
            @click="toggleType(t.value)"
          >
            {{ t.plural }}
          </button>
          <button type="button" class="btn btn-ghost btn-sm" style="margin-left: auto" @click="clearFilters">Clear filters</button>
        </div>
      </form>

      <!-- Results header -->
      <div class="results-meta">
        <span>
          <strong>{{ store.total }}</strong> {{ store.total === 1 ? 'stay' : 'stays' }} found
          <template v-if="locationText"> in {{ locationText }}</template>
          <template v-if="filters.checkIn && filters.checkOut">
            · available {{ prettyRange(filters.checkIn, filters.checkOut) }}
          </template>
          <template v-if="filters.guests"> · {{ filters.guests }} {{ filters.guests === '1' ? 'guest' : 'guests' }}</template>
          <template v-if="filters.near"> · {{ proximityText }}</template>
        </span>
        <div v-if="store.items.length > 1" class="view-toggle" role="group" aria-label="Results layout">
          <button
            type="button"
            class="view-toggle-btn"
            :class="{ active: viewMode === 'grid' }"
            :aria-pressed="viewMode === 'grid'"
            @click="viewMode = 'grid'"
          >▦ Grid</button>
          <button
            type="button"
            class="view-toggle-btn"
            :class="{ active: viewMode === 'scroll' }"
            :aria-pressed="viewMode === 'scroll'"
            @click="viewMode = 'scroll'"
          >↔ Scroll view</button>
        </div>
      </div>

      <div v-if="store.loading || !geoReady" class="loading-block">
        <div class="spinner" />
        <span>Searching stays…</span>
      </div>
      <div v-else-if="store.error" class="alert alert-error">{{ store.error }}</div>
      <div v-else-if="!store.items.length" class="empty">
        <div class="empty-icon">
          <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" /></svg>
        </div>
        <h3>{{ t('search.noResults') }}</h3>
        <p v-if="filters.q">No stay matched “{{ filters.q }}”. Check the spelling, try a nearby city or region, or clear the search.</p>
        <p v-else>Try a different city or region, widen the distance, remove the date filter or allow more guests.</p>
        <button type="button" class="btn btn-primary" @click="clearFilters">Clear filters</button>
      </div>
      <template v-else>
        <StayRail
          v-if="viewMode === 'scroll'"
          :items="store.items"
          label="Search results — scroll view"
          hint="↔ Swipe, drag or use the arrows to compare all results sideways — click a card only when you want to open that stay."
        />
        <div v-else class="property-grid">
          <PropertyCard v-for="p in store.items" :key="p.id" :property="p" />
        </div>

        <!-- Pagination -->
        <div v-if="store.total > store.items.length || store.hasMore" class="load-more" role="status">
          <span class="small muted">
            Showing {{ store.items.length }} of {{ store.total }} {{ store.total === 1 ? 'stay' : 'stays' }}
            <template v-if="store.pages > 1"> · page {{ store.page }} of {{ store.pages }}</template>
          </span>
          <button
            v-if="store.hasMore"
            type="button"
            class="btn btn-outline"
            :disabled="store.loadingMore"
            @click="store.loadMore()"
          >{{ store.loadingMore ? 'Loading more…' : 'Load more stays' }}</button>
          <span v-else class="small muted">That’s every match.</span>
        </div>
      </template>
    </div>
  </div>
</template>

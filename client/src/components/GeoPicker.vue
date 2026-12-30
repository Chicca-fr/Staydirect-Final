<script setup>
/**
 * Cascading location picker: Country → State/Province/Region → (District/County) → City.
 *
 * - Regions and cities are always filtered by the selected country on the server.
 * - Countries without a region level (e.g. Singapore) hide the region step automatically.
 * - Regions without districts hide the district step automatically.
 * - Changing a parent level clears the levels below it.
 * - Can be dropped inside an existing CSS grid (`inline`) or rendered as its own 2-column block.
 */
import { computed, onMounted, ref, watch } from 'vue';
import { useGeoStore } from '../stores/geo.js';
import { t } from '../i18n/index.js';
import GeoSearchSelect from './GeoSearchSelect.vue';
import LocationRequestModal from './LocationRequestModal.vue';

const props = defineProps({
  modelValue: { type: Object, default: () => ({}) },
  idPrefix: { type: String, default: 'geo' },
  levels: { type: Array, default: () => ['country', 'region', 'district', 'city'] },
  required: { type: Boolean, default: false },
  optionalLabels: { type: Boolean, default: false },
  errors: { type: Object, default: () => ({}) },
  disabled: { type: Boolean, default: false },
  inline: { type: Boolean, default: false },
  allowRequest: { type: Boolean, default: true },
  cityHint: { type: String, default: '' },
});
const emit = defineEmits(['update:modelValue', 'city-change']);

const geo = useGeoStore();

const hasLevel = (name) => props.levels.includes(name);
const value = computed(() => props.modelValue || {});

/* ------------------------------ Country ------------------------------ */
const countryQ = ref('');
const countryLoading = ref(false);
const countryState = ref({ items: [], hasMore: false, page: 1 });
const countryOptions = computed(() =>
  countryState.value.items.map((c) => ({
    value: c.code,
    label: c.name,
    sublabel: [c.code, c.subregion || c.region].filter(Boolean).join(' · '),
  }))
);

async function loadCountries(q = countryQ.value, page = 1, append = false) {
  countryLoading.value = true;
  try {
    const data = await geo.searchCountries(q, { page, append });
    countryState.value = { items: data.items, hasMore: data.hasMore, page: data.page, q };
  } finally {
    countryLoading.value = false;
  }
}

function onCountrySearch(q) {
  countryQ.value = q;
  loadCountries(q, 1, false);
}

/* ------------------------------ Regions ------------------------------ */
const regionQ = ref('');
const regionLoading = ref(false);
const regionState = ref({ code: '', q: '', items: [], hasMore: false, page: 1 });
const regionOptions = computed(() =>
  regionState.value.items.map((r) => ({ value: r.id, label: r.name, sublabel: `${r.cityCount ?? 0} cities` }))
);

async function loadRegions(code, q = regionQ.value, page = 1, append = false) {
  if (!code) return;
  regionLoading.value = true;
  try {
    const data = await geo.searchRegions(code, q, { page, append });
    regionState.value = {
      code,
      q,
      items: data.items,
      hasMore: data.hasMore,
      page: data.page,
      hasRegions: data.hasRegions,
    };
  } finally {
    regionLoading.value = false;
  }
}

function onRegionSearch(q) {
  regionQ.value = q;
  loadRegions(value.value.countryCode, q, 1, false);
}

/* ------------------------------ Districts ------------------------------ */
const districtQ = ref('');
const districtLoading = ref(false);
const districtState = ref({ regionId: '', q: '', items: [], hasMore: false, page: 1 });
const districtOptions = computed(() =>
  districtState.value.items.map((d) => ({ value: d.id, label: d.name }))
);

async function loadDistricts(regionId, q = districtQ.value, page = 1, append = false) {
  if (!regionId) return;
  districtLoading.value = true;
  try {
    const data = await geo.searchDistricts(regionId, q, { page, append });
    districtState.value = { regionId, q, items: data.items, hasMore: data.hasMore, page: data.page };
  } finally {
    districtLoading.value = false;
  }
}

function onDistrictSearch(q) {
  districtQ.value = q;
  loadDistricts(value.value.regionId, q, 1, false);
}

/* ------------------------------- Cities ------------------------------- */
const cityQ = ref('');
const cityLoading = ref(false);
const cityState = ref({ key: '', q: '', items: [], hasMore: false, page: 1 });
const cityKey = computed(() => {
  const v = value.value;
  return `${v.countryCode || ''}|${v.regionId || ''}|${v.districtId || ''}`;
});
const keyOf = (sel) => `${sel.countryCode || ''}|${sel.regionId || ''}|${sel.districtId || ''}`;
const cityOptions = computed(() =>
  cityState.value.items.map((c) => ({
    value: c.id,
    label: c.name,
    sublabel:
      c.source === 'user'
        ? 'Added from a member suggestion'
        : [c.regionName, c.districtName].filter(Boolean).join(' · ') || c.countryName || '',
  }))
);

async function loadCities(q = cityQ.value, page = 1, append = false, sel = null) {
  const s = sel || {
    countryCode: value.value.countryCode,
    regionId: value.value.regionId || null,
    districtId: value.value.districtId || null,
  };
  if (!s.countryCode) return;
  const key = keyOf(s);
  cityLoading.value = true;
  try {
    const data = await geo.searchCities(
      { country: s.countryCode, region: s.regionId || '', district: s.districtId || '', q },
      { page, append }
    );
    cityState.value = { key, q, items: data.items, hasMore: data.hasMore, page: data.page };
  } finally {
    cityLoading.value = false;
  }
}

function onCitySearch(q) {
  cityQ.value = q;
  loadCities(q, 1, false);
}

/* --------------------------- Visibility rules --------------------------- */
const countryDetail = computed(() =>
  value.value.countryCode ? geo.countryDetails[String(value.value.countryCode).toUpperCase()] : null
);
const showRegion = computed(() => {
  if (!hasLevel('region') || !value.value.countryCode) return false;
  if (countryDetail.value) return countryDetail.value.hasRegions !== false;
  return Boolean(value.value.regionId) || regionState.value.items.length > 0;
});
const showDistrict = computed(() => {
  if (!hasLevel('district') || !value.value.regionId || !showRegion.value) return false;
  return districtState.value.regionId === value.value.regionId && districtState.value.items.length > 0;
});
const showCity = computed(() => hasLevel('city') && Boolean(value.value.countryCode));

const countryPlaceholder = computed(() => (value.value.countryCode ? t('geo.changeCountry') : t('geo.searchCountries')));
const regionPlaceholder = computed(() => {
  if (value.value.regionId) return t('geo.changeRegion');
  if (!regionState.value.items.length && !regionLoading.value && value.value.countryCode) return t('geo.typeRegions');
  return t('geo.searchRegions');
});
const cityPlaceholder = computed(() => {
  if (value.value.cityId) return t('geo.changeCity');
  if (value.value.countryCode && !cityState.value.items.length && !cityLoading.value) return t('geo.typeCities');
  return t('geo.searchCities');
});

/* ------------------------------ Mutations ------------------------------ */
function update(patch) {
  emit('update:modelValue', {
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
    ...value.value,
    ...patch,
  });
}

async function onCountrySelect(option) {
  if (!option) {
    update({ countryCode: null, countryName: '', regionId: null, regionName: '', districtId: null, districtName: '', cityId: null, cityName: '', latitude: null, longitude: null });
    return;
  }
  const code = String(option.value).toUpperCase();
  update({
    countryCode: code,
    countryName: option.label,
    regionId: null,
    regionName: '',
    districtId: null,
    districtName: '',
    cityId: null,
    cityName: '',
    latitude: null,
    longitude: null,
  });
  emit('city-change', null);
  regionQ.value = '';
  districtQ.value = '';
  cityQ.value = '';
  regionState.value = { code, q: '', items: [], hasMore: false, page: 1 };
  districtState.value = { regionId: '', q: '', items: [], hasMore: false, page: 1 };
  cityState.value = { key: `${code}||`, q: '', items: [], hasMore: false, page: 1 };
  await geo.loadCountry(code).catch(() => null);
  const detail = geo.countryDetails[code];
  if (detail && detail.hasRegions !== false) await loadRegions(code, '', 1, false);
  await loadCities('', 1, false, { countryCode: code, regionId: null, districtId: null });
}

async function onRegionSelect(option) {
  if (!option) {
    update({ regionId: null, regionName: '', districtId: null, districtName: '', cityId: null, cityName: '', latitude: null, longitude: null });
    districtState.value = { regionId: '', q: '', items: [], hasMore: false, page: 1 };
    await loadCities('', 1, false, { countryCode: value.value.countryCode, regionId: null, districtId: null });
    return;
  }
  const code = value.value.countryCode;
  update({
    regionId: option.value,
    regionName: option.label,
    districtId: null,
    districtName: '',
    cityId: null,
    cityName: '',
    latitude: null,
    longitude: null,
  });
  emit('city-change', null);
  districtQ.value = '';
  cityQ.value = '';
  districtState.value = { regionId: option.value, q: '', items: [], hasMore: false, page: 1 };
  cityState.value = { key: `${code}|${option.value}|`, q: '', items: [], hasMore: false, page: 1 };
  await Promise.all([
    loadDistricts(option.value, '', 1, false),
    loadCities('', 1, false, { countryCode: code, regionId: option.value, districtId: null }),
  ]);
}

async function onDistrictSelect(option) {
  const sel = {
    countryCode: value.value.countryCode,
    regionId: value.value.regionId,
    districtId: option ? option.value : null,
  };
  update({
    districtId: option ? option.value : null,
    districtName: option ? option.label : '',
    cityId: null,
    cityName: '',
    latitude: null,
    longitude: null,
  });
  emit('city-change', null);
  cityQ.value = '';
  cityState.value = { key: keyOf(sel), q: '', items: [], hasMore: false, page: 1 };
  await loadCities('', 1, false, sel);
}

function onCitySelect(option) {
  if (!option) {
    update({ cityId: null, cityName: '', latitude: null, longitude: null });
    emit('city-change', null);
    return;
  }
  const city = cityState.value.items.find((c) => String(c.id) === String(option.value)) || null;
  update({
    cityId: option.value,
    cityName: option.label,
    latitude: city?.latitude ?? null,
    longitude: city?.longitude ?? null,
  });
  emit('city-change', city);
}

/* --------------------------- Missing location --------------------------- */
const requestOpen = ref(false);
const requestPrefill = computed(() => ({
  countryCode: value.value.countryCode || '',
  regionId: value.value.regionId || '',
  regionName: value.value.regionName || '',
  cityName: cityQ.value || '',
}));

/* ------------------------------- Sync ------------------------------- */
async function syncFromModel() {
  try {
    const v = value.value;
    if (!v.countryCode) return;
    const code = String(v.countryCode).toUpperCase();
    await geo.loadCountry(code).catch(() => null);
    if (!regionState.value.code || regionState.value.code !== code) {
      regionState.value = { code, q: '', items: [], hasMore: false, page: 1 };
      if (hasLevel('region') && countryDetail.value?.hasRegions !== false) await loadRegions(code, '', 1, false);
    }
    if (v.regionId && districtState.value.regionId !== v.regionId) {
      districtState.value = { regionId: v.regionId, q: '', items: [], hasMore: false, page: 1 };
      if (hasLevel('district')) await loadDistricts(v.regionId, '', 1, false);
    }
    if (hasLevel('city') && (cityState.value.key !== cityKey.value || (v.cityId && !cityState.value.items.length))) {
      await loadCities('', 1, false, {
        countryCode: code,
        regionId: v.regionId || null,
        districtId: v.districtId || null,
      });
    }
  } catch {
    /* a failed prefill must never break the surrounding form */
  }
}

onMounted(async () => {
  loadCountries('', 1, false);
  await syncFromModel();
});

// React to selections made outside the picker (URL restore, "Clear filters", switching listing…).
watch(
  () => [value.value.countryCode, value.value.regionId, value.value.districtId, value.value.cityId].map((x) => x || '').join('|'),
  () => {
    syncFromModel();
  }
);
</script>

<template>
  <div class="geo-picker" :class="inline ? 'geo-fields-inline' : 'geo-fields'">
    <GeoSearchSelect
      :id="`${idPrefix}-country`"
      :model-value="value.countryCode || null"
      :options="countryOptions"
      :label="'Country'"
      :placeholder="countryPlaceholder"
      :selected-label="value.countryName || ''"
      :loading="countryLoading"
      :has-more="countryState.hasMore"
      :error="errors.countryCode || errors.country || ''"
      :required="required"
      :optional="optionalLabels && !required"
      :disabled="disabled"
      empty-text="No country matches that search."
      @search="onCountrySearch"
      @more="loadCountries(countryQ, countryState.page + 1, true)"
      @select="onCountrySelect"
    />

    <GeoSearchSelect
      v-if="showRegion"
      :id="`${idPrefix}-region`"
      :model-value="value.regionId || null"
      :options="regionOptions"
      label="State / province / region"
      :placeholder="regionPlaceholder"
      :selected-label="value.regionName || ''"
      :loading="regionLoading"
      :has-more="regionState.hasMore"
      :error="errors.regionId || errors.region || ''"
      :required="required"
      :optional="optionalLabels && !required"
      :disabled="disabled"
      empty-text="No region matches that search."
      @search="onRegionSearch"
      @more="loadRegions(value.countryCode, regionQ, regionState.page + 1, true)"
      @select="onRegionSelect"
    />

    <GeoSearchSelect
      v-if="showDistrict"
      :id="`${idPrefix}-district`"
      :model-value="value.districtId || null"
      :options="districtOptions"
      label="District / county"
      :placeholder="value.districtId ? 'Change district…' : 'Search districts…'"
      :selected-label="value.districtName || ''"
      :loading="districtLoading"
      :has-more="districtState.hasMore"
      :error="errors.districtId || errors.district || ''"
      :optional="true"
      :disabled="disabled"
      empty-text="No district matches that search."
      @search="onDistrictSearch"
      @more="loadDistricts(value.regionId, districtQ, districtState.page + 1, true)"
      @select="onDistrictSelect"
    />

    <GeoSearchSelect
      v-if="showCity"
      :id="`${idPrefix}-city`"
      :model-value="value.cityId || null"
      :options="cityOptions"
      label="City"
      :placeholder="cityPlaceholder"
      :selected-label="value.cityName || ''"
      :loading="cityLoading"
      :has-more="cityState.hasMore"
      :error="errors.cityId || errors.city || ''"
      :hint="cityHint"
      :required="required"
      :optional="optionalLabels && !required"
      :disabled="disabled"
      empty-text="No city matches that search — you can suggest it."
      @search="onCitySearch"
      @more="loadCities(cityQ, cityState.page + 1, true)"
      @select="onCitySelect"
    />

    <div v-if="allowRequest" class="geo-request-line" :class="{ 'span-all': !inline }">
      <button type="button" class="link-btn" @click="requestOpen = true">
        {{ t('geo.suggestLocation', { what: t(hasLevel('city') ? 'geo.city' : 'geo.location') }) }}
      </button>
    </div>

    <LocationRequestModal
      v-if="requestOpen"
      :prefill="requestPrefill"
      @close="requestOpen = false"
    />
  </div>
</template>

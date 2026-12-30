<script setup>
/**
 * "Suggest a missing location" dialog. Anyone — signed in or not — can tell the StayDirect team
 * about a city or region that is missing from the dataset. An administrator reviews every
 * suggestion in the admin dashboard; approving it adds the city to the database so it becomes
 * selectable everywhere immediately.
 */
import { computed, onMounted, reactive, ref, watch } from 'vue';
import { useGeoStore } from '../stores/geo.js';
import { ApiError } from '../api.js';
import GeoSearchSelect from './GeoSearchSelect.vue';

const props = defineProps({
  prefill: { type: Object, default: () => ({}) },
});
const emit = defineEmits(['close', 'submitted']);

const geo = useGeoStore();
const form = reactive({
  countryCode: props.prefill.countryCode || null,
  countryName: '',
  regionId: props.prefill.regionId || null,
  regionName: props.prefill.regionName || '',
  districtName: '',
  cityName: props.prefill.cityName || '',
  latitude: '',
  longitude: '',
  note: '',
});
const errors = ref({});
const formError = ref('');
const saving = ref(false);
const done = ref(null);

/* Country */
const countryQ = ref('');
const countryLoading = ref(false);
const countries = ref([]);
const countryHasMore = ref(false);
const countryPage = ref(1);
const countryOptions = computed(() =>
  countries.value.map((c) => ({ value: c.code, label: c.name, sublabel: [c.code, c.subregion || c.region].filter(Boolean).join(' · ') }))
);

async function loadCountries(q = countryQ.value, page = 1, append = false) {
  countryLoading.value = true;
  try {
    const data = await geo.searchCountries(q, { page, append });
    countries.value = data.items;
    countryHasMore.value = data.hasMore;
    countryPage.value = data.page;
  } finally {
    countryLoading.value = false;
  }
}

/* Regions of the selected country (optional) */
const regionQ = ref('');
const regionLoading = ref(false);
const regions = ref([]);
const regionHasMore = ref(false);
const regionPage = ref(1);
const regionOptions = computed(() => regions.value.map((r) => ({ value: r.id, label: r.name })));
const hasRegions = ref(false);

async function loadRegions(code, q = regionQ.value, page = 1, append = false) {
  if (!code) return;
  regionLoading.value = true;
  try {
    const data = await geo.searchRegions(code, q, { page, append });
    regions.value = data.items;
    regionHasMore.value = data.hasMore;
    regionPage.value = data.page;
    hasRegions.value = data.hasRegions;
  } finally {
    regionLoading.value = false;
  }
}

function onCountrySelect(option) {
  errors.value = { ...errors.value, countryCode: '' };
  form.countryCode = option ? String(option.value).toUpperCase() : null;
  form.countryName = option ? option.label : '';
  form.regionId = null;
  form.regionName = '';
  regions.value = [];
  hasRegions.value = false;
  if (form.countryCode) loadRegions(form.countryCode, '', 1, false);
}

function onRegionSelect(option) {
  form.regionId = option ? option.value : null;
  form.regionName = option ? option.label : '';
}

async function prefillCountry() {
  if (!form.countryCode) return;
  await geo.loadCountry(form.countryCode).catch(() => null);
  const detail = geo.countryDetails[form.countryCode];
  if (detail) {
    form.countryName = detail.name;
    hasRegions.value = detail.hasRegions !== false;
    if (detail.hasRegions !== false) await loadRegions(form.countryCode, '', 1, false);
  }
}

onMounted(() => {
  loadCountries('', 1, false);
  prefillCountry();
});

watch(
  () => props.prefill,
  (p) => {
    if (p.countryCode && p.countryCode !== form.countryCode) {
      form.countryCode = p.countryCode;
      prefillCountry();
    }
    if (p.cityName && !form.cityName) form.cityName = p.cityName;
  }
);

async function submit() {
  errors.value = {};
  formError.value = '';
  saving.value = true;
  try {
    const payload = {
      countryCode: form.countryCode || '',
      regionId: form.regionId || undefined,
      regionName: form.regionName || undefined,
      districtName: form.districtName || undefined,
      cityName: form.cityName,
      latitude: form.latitude === '' ? undefined : Number(form.latitude),
      longitude: form.longitude === '' ? undefined : Number(form.longitude),
      note: form.note || undefined,
    };
    const data = await geo.submitLocationRequest(payload);
    done.value = data.request;
    emit('submitted', data.request);
  } catch (err) {
    if (err instanceof ApiError) {
      errors.value = err.fields || {};
      formError.value = err.message;
    } else {
      formError.value = 'Could not send your suggestion. Please try again.';
    }
  } finally {
    saving.value = false;
  }
}
</script>

<template>
  <div class="modal-backdrop" @click.self="emit('close')">
    <div class="modal modal-sm" role="dialog" aria-modal="true" aria-labelledby="lr-title">
      <div class="modal-head">
        <h3 id="lr-title">Suggest a missing location</h3>
        <button class="icon-btn" type="button" aria-label="Close" @click="emit('close')">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M6 6l12 12M18 6 6 18" /></svg>
        </button>
      </div>

      <div class="modal-body">
        <template v-if="done">
          <div class="alert alert-success" role="status">
            Thank you — “{{ done.cityName }}” was sent to the StayDirect team. Once an administrator approves it, the
            city becomes selectable for everyone.
          </div>
          <p class="small muted" style="margin-top: 12px">
            Reference #{{ done.id }} · status: {{ done.status }}
          </p>
          <div class="actions-row" style="margin-top: 16px">
            <button type="button" class="btn btn-primary btn-sm" @click="emit('close')">Close</button>
          </div>
        </template>

        <form v-else @submit.prevent="submit" novalidate>
          <div v-if="formError" class="alert alert-error" style="margin-bottom: 14px" role="alert">{{ formError }}</div>
          <p class="small muted" style="margin-bottom: 14px">
            Can’t find a city or region? Tell us where it is and we’ll review it. No account is needed.
          </p>

          <div class="form-grid">
            <div class="span-2">
              <GeoSearchSelect
                id="lr-country"
                :model-value="form.countryCode"
                :options="countryOptions"
                label="Country"
                placeholder="Search countries…"
                :selected-label="form.countryName"
                :loading="countryLoading"
                :has-more="countryHasMore"
                :error="errors.countryCode || ''"
                :required="true"
                :clearable="false"
                empty-text="No country matches that search."
                @search="(q) => { countryQ = q; loadCountries(q, 1, false); }"
                @more="loadCountries(countryQ, countryPage + 1, true)"
                @select="onCountrySelect"
              />
            </div>

            <div v-if="form.countryCode && hasRegions" class="span-2">
              <GeoSearchSelect
                id="lr-region"
                :model-value="form.regionId"
                :options="regionOptions"
                label="State / province / region"
                placeholder="Search regions…"
                :selected-label="form.regionName"
                :loading="regionLoading"
                :has-more="regionHasMore"
                :error="errors.regionId || ''"
                :optional="true"
                empty-text="No region matches that search — leave it empty and we’ll check."
                @search="(q) => { regionQ = q; loadRegions(form.countryCode, q, 1, false); }"
                @more="loadRegions(form.countryCode, regionQ, regionPage + 1, true)"
                @select="onRegionSelect"
              />
            </div>

            <div class="field">
              <label for="lr-district">District / county <span class="combobox-optional">(optional)</span></label>
              <input id="lr-district" v-model="form.districtName" class="input" :class="{ invalid: errors.districtName }" maxlength="80" placeholder="e.g. Kiambu" />
              <span v-if="errors.districtName" class="field-error">{{ errors.districtName }}</span>
            </div>

            <div class="field">
              <label for="lr-city">City / town name</label>
              <input id="lr-city" v-model="form.cityName" class="input" :class="{ invalid: errors.cityName }" maxlength="80" placeholder="e.g. Muchatha" />
              <span v-if="errors.cityName" class="field-error">{{ errors.cityName }}</span>
            </div>

            <div class="field">
              <label for="lr-lat">Latitude <span class="combobox-optional">(optional)</span></label>
              <input id="lr-lat" v-model="form.latitude" class="input" :class="{ invalid: errors.latitude }" type="number" step="any" min="-90" max="90" placeholder="-1.1833" />
              <span v-if="errors.latitude" class="field-error">{{ errors.latitude }}</span>
            </div>

            <div class="field">
              <label for="lr-lng">Longitude <span class="combobox-optional">(optional)</span></label>
              <input id="lr-lng" v-model="form.longitude" class="input" :class="{ invalid: errors.longitude }" type="number" step="any" min="-180" max="180" placeholder="36.7667" />
              <span v-if="errors.longitude" class="field-error">{{ errors.longitude }}</span>
            </div>

            <div class="field span-2">
              <label for="lr-note">Note for the reviewer <span class="combobox-optional">(optional)</span></label>
              <textarea id="lr-note" v-model="form.note" class="textarea" :class="{ invalid: errors.note }" maxlength="300" placeholder="How do you know this place? Any landmark nearby?"></textarea>
              <span v-if="errors.note" class="field-error">{{ errors.note }}</span>
            </div>
          </div>

          <div class="actions-row" style="margin-top: 16px; justify-content: flex-end">
            <button type="button" class="btn btn-ghost btn-sm" @click="emit('close')">Cancel</button>
            <button type="submit" class="btn btn-primary btn-sm" :disabled="saving">
              {{ saving ? 'Sending…' : 'Send suggestion' }}
            </button>
          </div>
        </form>
      </div>
    </div>
  </div>
</template>

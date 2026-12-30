<script setup>
import { computed, onMounted, reactive, ref, watch } from 'vue';
import { usePartnerStore } from '../stores/partner.js';
import { useIntlStore } from '../stores/intl.js';
import { ApiError } from '../api.js';
import {
  PROPERTY_TYPES,
  PARTNER_TYPE_TYPES,
  PARTNER_TYPES,
  GRADES,
  gradeLabel,
} from '../constants.js';
import GeoPicker from './GeoPicker.vue';

const props = defineProps({
  property: { type: Object, default: null },
  partnerType: { type: String, required: true },
});
const emit = defineEmits(['close', 'saved']);

const store = usePartnerStore();
const intl = useIntlStore();
onMounted(() => intl.ensure());
const isEdit = computed(() => Boolean(props.property));

/** Country-specific address format: labels, required postal code and postal pattern. */
const addrFormat = computed(() => intl.addressFormatFor(geo.value.countryCode));
const postalError = computed(() => {
  if (!geo.value.countryCode) return '';
  return intl.validatePostal(geo.value.countryCode, form.postalCode);
});

const partner = computed(() => PARTNER_TYPES.find((p) => p.value === props.partnerType) || PARTNER_TYPES[0]);
const allowedTypes = computed(() => PARTNER_TYPE_TYPES[props.partnerType] || PARTNER_TYPE_TYPES.abode);
const typeOptions = computed(() =>
  PROPERTY_TYPES.filter((t) => allowedTypes.value.includes(t.value)).map((t) => ({
    ...t,
    icon: { abode: '🏡', villa: '🏝️', casa: '🏠', inn: '🏨' }[t.value] || '🏠',
  }))
);

const form = reactive({
  name: props.property?.name || '',
  type: allowedTypes.value.includes(props.property?.type) ? props.property.type : allowedTypes.value[0],
  address: props.property?.address || '',
  postalCode: props.property?.postalCode || '',
  latitude: props.property?.latitude != null ? String(props.property.latitude) : '',
  longitude: props.property?.longitude != null ? String(props.property.longitude) : '',
  description: props.property?.description || '',
  pricePerNight: props.property?.pricePerNight ?? '',
  cleaningFee: props.property?.cleaningFee ?? 0,
  maxGuests: props.property?.maxGuests ?? 2,
  bedrooms: props.property?.bedrooms ?? 1,
  suggestedGrade: props.property?.suggestedGrade ?? '',
});

/** Structured location: country → region → (district) → city, with coordinates. */
const geo = ref({
  countryCode: props.property?.countryCode || null,
  countryName: props.property?.country || '',
  regionId: props.property?.regionId || null,
  regionName: props.property?.regionName || '',
  districtId: props.property?.districtId || null,
  districtName: props.property?.districtName || '',
  cityId: props.property?.cityId || null,
  cityName: props.property?.cityName || props.property?.city || '',
  latitude: props.property?.latitude ?? null,
  longitude: props.property?.longitude ?? null,
});

// Picking a city pre-fills the coordinates with the city centre unless the host typed their own.
function onCityChange(city) {
  if (city) {
    if (form.latitude === '' && form.longitude === '') {
      form.latitude = city.latitude != null ? String(city.latitude) : '';
      form.longitude = city.longitude != null ? String(city.longitude) : '';
    }
  }
}

watch(
  () => props.property,
  (p) => {
    if (!p) return;
    geo.value = {
      countryCode: p.countryCode || null,
      countryName: p.country || '',
      regionId: p.regionId || null,
      regionName: p.regionName || '',
      districtId: p.districtId || null,
      districtName: p.districtName || '',
      cityId: p.cityId || null,
      cityName: p.cityName || p.city || '',
      latitude: p.latitude ?? null,
      longitude: p.longitude ?? null,
    };
    form.postalCode = p.postalCode || '';
    form.latitude = p.latitude != null ? String(p.latitude) : '';
    form.longitude = p.longitude != null ? String(p.longitude) : '';
  }
);

const AMENITY_SUGGESTIONS = {
  abode: ['Wi-Fi', 'Kitchen', 'Washer', 'Air conditioning', 'Balcony', 'Pet friendly', 'Free parking', 'TV'],
  villa: ['Wi-Fi', 'Private pool', 'Kitchen', 'Air conditioning', 'Garden', 'Free parking', 'Breakfast included', 'Balcony'],
  casa: ['Wi-Fi', 'Kitchen', 'Courtyard', 'Air conditioning', 'Terrace', 'Washer', 'Pet friendly', 'Free parking'],
  inn: ['Wi-Fi', 'Breakfast included', 'Pool', 'Gym', 'Parking', 'Air conditioning', 'Meeting room', '24h front desk'],
};
const suggestions = computed(() => AMENITY_SUGGESTIONS[form.type] || AMENITY_SUGGESTIONS.abode);
const amenities = ref([...(props.property?.amenities || [])]);
const allAmenities = computed(() => [...new Set([...suggestions.value, ...amenities.value])]);

const errors = ref({});
const formError = ref('');
const saving = ref(false);

/* ---------------- Photos ---------------- */
// Built-in sample photos per stay type — a host can pick these or paste any image URL.
const SAMPLE_PHOTOS = {
  abode: ['/stays/fallback-abode.jpg', '/stays/riverside-loft-abode-1.jpg', '/stays/riverside-loft-abode-2.jpg', '/stays/kilimani-garden-abode-1.jpg', '/stays/kilimani-garden-abode-2.jpg'],
  villa: ['/stays/fallback-villa.jpg', '/stays/riad-olive-grove-villa-1.jpg', '/stays/riad-olive-grove-villa-2.jpg', '/stays/riad-olive-grove-villa-3.jpg'],
  casa: ['/stays/fallback-casa.jpg', '/stays/bo-kaap-courtyard-casa-1.jpg', '/stays/bo-kaap-courtyard-casa-2.jpg', '/stays/bo-kaap-courtyard-casa-3.jpg', '/stays/lagos-island-palm-casa-1.jpg'],
  inn: ['/stays/fallback-inn.jpg', '/stays/lakeside-boutique-inn-1.jpg', '/stays/lakeside-boutique-inn-3.jpg', '/stays/lakeside-inn-family-suite-2.jpg', '/stays/harbor-view-business-inn-1.jpg'],
};
const samplePhotos = computed(() => SAMPLE_PHOTOS[form.type] || SAMPLE_PHOTOS.abode);

const photos = ref([...(props.property?.photos || [])]);
const photoInput = ref('');
const photoError = ref('');
const PHOTO_URL_RE = /^(\/|https?:\/\/)/;
const MAX_PHOTOS = 6;

function addPhoto() {
  photoError.value = '';
  const url = photoInput.value.trim();
  if (!url) return;
  if (!PHOTO_URL_RE.test(url) || url.length > 300) {
    photoError.value = 'Enter an image URL that starts with /stays/… or http(s)://.';
    return;
  }
  if (photos.value.includes(url)) {
    photoError.value = 'That photo is already in the gallery.';
    return;
  }
  if (photos.value.length >= MAX_PHOTOS) {
    photoError.value = `You can add up to ${MAX_PHOTOS} photos.`;
    return;
  }
  photos.value = [...photos.value, url];
  photoInput.value = '';
}

function removePhoto(index) {
  photos.value = photos.value.filter((_, i) => i !== index);
  photoError.value = '';
}

function togglePhoto(url) {
  photoError.value = '';
  if (photos.value.includes(url)) {
    photos.value = photos.value.filter((p) => p !== url);
  } else if (photos.value.length >= MAX_PHOTOS) {
    photoError.value = `You can add up to ${MAX_PHOTOS} photos.`;
  } else {
    photos.value = [...photos.value, url];
  }
}

function toggleAmenity(name) {
  if (amenities.value.includes(name)) amenities.value = amenities.value.filter((a) => a !== name);
  else amenities.value = [...amenities.value, name];
}

async function submit() {
  errors.value = {};
  formError.value = '';
  // A URL typed but not yet added is added automatically.
  if (photoInput.value.trim()) {
    addPhoto();
    if (photoError.value) return;
  }
  saving.value = true;
  // Validate the postal code against the country's address format before sending.
  if (postalError.value) {
    errors.value = { postalCode: postalError.value };
    formError.value = 'Please check the address details for the selected country.';
    saving.value = false;
    return;
  }
  const payload = {
    name: form.name,
    type: form.type,
    countryCode: geo.value.countryCode || '',
    regionId: geo.value.regionId || '',
    districtId: geo.value.districtId || '',
    cityId: geo.value.cityId || '',
    city: geo.value.cityName || '',
    address: form.address,
    postalCode: form.postalCode,
    latitude: form.latitude === '' ? null : Number(form.latitude),
    longitude: form.longitude === '' ? null : Number(form.longitude),
    description: form.description,
    pricePerNight: form.pricePerNight === '' ? null : Number(form.pricePerNight),
    cleaningFee: form.cleaningFee === '' ? 0 : Number(form.cleaningFee),
    maxGuests: Number(form.maxGuests),
    bedrooms: Number(form.bedrooms),
    amenities: amenities.value,
    photos: photos.value,
    // Only a suggestion — the official grade is never sent by hosts and is assigned by admins.
    suggestedGrade: form.suggestedGrade === '' ? null : Number(form.suggestedGrade),
  };
  try {
    const saved = isEdit.value
      ? await store.updateProperty(props.property.id, payload)
      : await store.createProperty(payload);
    emit('saved', { property: saved, isNew: !isEdit.value });
  } catch (err) {
    if (err instanceof ApiError) {
      errors.value = err.fields || {};
      formError.value = err.message;
    } else {
      formError.value = 'Could not save the listing. Please try again.';
    }
  } finally {
    saving.value = false;
  }
}
</script>

<template>
  <div class="modal-backdrop" @click.self="emit('close')">
    <div class="modal" role="dialog" aria-modal="true" :aria-label="isEdit ? 'Edit listing' : 'New listing'">
      <div class="modal-head">
        <h3>{{ isEdit ? 'Edit listing' : 'New listing' }}</h3>
        <button class="icon-btn" type="button" aria-label="Close" @click="emit('close')">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M6 6l12 12M18 6 6 18" /></svg>
        </button>
      </div>

      <div class="modal-body">
        <div v-if="formError" class="alert alert-error" style="margin-bottom: 14px" role="alert">{{ formError }}</div>
        <div v-if="!isEdit" class="alert alert-info" style="margin-bottom: 14px">
          Your listing is reviewed and graded by the StayDirect team before it goes live. You only pay the flat 3% fee when a booking is made.
        </div>

        <div class="form-grid">
          <div class="field span-2">
            <label for="pf-name">Listing name</label>
            <input id="pf-name" v-model="form.name" class="input" :class="{ invalid: errors.name }" maxlength="80" placeholder="e.g. Riverside Loft Abode" />
            <span v-if="errors.name" class="field-error">{{ errors.name }}</span>
          </div>

          <div class="field span-2">
            <label>Stay type</label>
            <div v-if="typeOptions.length > 1" class="role-picker">
              <button
                v-for="t in typeOptions"
                :key="t.value"
                type="button"
                class="role-option"
                :class="{ active: form.type === t.value }"
                @click="form.type = t.value"
              >
                <div class="role-icon">{{ t.icon }}</div>
                <div class="role-name">{{ t.label }}</div>
                <div class="role-desc">{{ t.blurb }}</div>
              </button>
            </div>
            <div v-else class="chip">
              <span class="badge" :class="typeOptions[0].badge">{{ typeOptions[0].label }}</span>
              <span class="small muted">{{ typeOptions[0].blurb }} — set by your {{ partner.label }} account</span>
            </div>
            <span class="field-hint">
              <template v-if="partnerType === 'abode'">Abode host accounts can list an Abode (home), a Villa (luxurious home) or a Casa (a distinct home-style stay).</template>
              <template v-else>Inn partner accounts list Inns (hotels and guesthouses).</template>
            </span>
            <span v-if="errors.type" class="field-error">{{ errors.type }}</span>
          </div>

          <div class="field span-2">
            <label>Location</label>
            <span class="field-hint" style="margin-top: -2px">
              Choose the country, region and city from the global database — regions and cities are filtered by the
              country you pick. Countries without regions (e.g. Singapore) skip that step automatically.
            </span>
          </div>
          <GeoPicker
            id-prefix="pf-geo"
            v-model="geo"
            :levels="['country', 'region', 'district', 'city']"
            :required="true"
            :errors="errors"
            :allow-request="true"
            class="span-2"
            @city-change="onCityChange"
          />

          <div class="field span-2">
            <label for="pf-address">Street address</label>
            <input id="pf-address" v-model="form.address" class="input" :class="{ invalid: errors.address }" maxlength="120" :placeholder="addrFormat.countryCode !== '*' ? `Street, building and number (${addrFormat.countryCode} format)` : 'Street, building and house number'" autocomplete="street-address" />
            <span v-if="addrFormat.note" class="field-hint">{{ addrFormat.note }}</span>
            <span v-if="errors.address" class="field-error">{{ errors.address }}</span>
          </div>
          <div class="field">
            <label for="pf-postal">
              {{ addrFormat.postalLabel }}
              <span v-if="!addrFormat.postalRequired" class="combobox-optional">(optional)</span>
              <span v-else class="combobox-optional">(required in {{ addrFormat.countryCode }})</span>
            </label>
            <input id="pf-postal" v-model="form.postalCode" class="input" :class="{ invalid: errors.postalCode || postalError }" maxlength="20" :placeholder="addrFormat.countryCode === '*' ? 'Postal code' : `${addrFormat.postalLabel} (${addrFormat.countryCode})`" autocomplete="postal-code" />
            <span v-if="errors.postalCode || postalError" class="field-error">{{ errors.postalCode || postalError }}</span>
          </div>
          <div class="field">
            <label>Coordinates <span class="combobox-optional">(optional)</span></label>
            <div class="coords-row">
              <input id="pf-lat" v-model="form.latitude" class="input" :class="{ invalid: errors.latitude }" type="number" step="any" min="-90" max="90" placeholder="Latitude" aria-label="Latitude" />
              <input id="pf-lng" v-model="form.longitude" class="input" :class="{ invalid: errors.longitude }" type="number" step="any" min="-180" max="180" placeholder="Longitude" aria-label="Longitude" />
            </div>
            <span v-if="errors.latitude || errors.longitude" class="field-error">{{ errors.latitude || errors.longitude }}</span>
            <span v-else class="field-hint">Pre-filled with the city centre — adjust to the exact spot so guests can search by distance.</span>
          </div>

          <div class="field span-2">
            <label for="pf-desc">Description</label>
            <textarea id="pf-desc" v-model="form.description" class="textarea" :class="{ invalid: errors.description }" maxlength="2000" placeholder="Describe the space, the neighbourhood and what makes it special (at least 20 characters)."></textarea>
            <span class="field-hint">{{ form.description.length }} / 2000 characters</span>
            <span v-if="errors.description" class="field-error">{{ errors.description }}</span>
          </div>

          <div class="field">
            <label for="pf-price">Price per night (¥)</label>
            <input id="pf-price" v-model="form.pricePerNight" class="input" :class="{ invalid: errors.pricePerNight }" type="number" min="1" step="0.01" placeholder="680" />
            <span v-if="errors.pricePerNight" class="field-error">{{ errors.pricePerNight }}</span>
          </div>
          <div class="field">
            <label for="pf-clean">Cleaning fee (¥, optional)</label>
            <input id="pf-clean" v-model="form.cleaningFee" class="input" :class="{ invalid: errors.cleaningFee }" type="number" min="0" step="0.01" />
            <span v-if="errors.cleaningFee" class="field-error">{{ errors.cleaningFee }}</span>
          </div>

          <div class="field">
            <label for="pf-guests">Max guests</label>
            <select id="pf-guests" v-model.number="form.maxGuests" class="select" :class="{ invalid: errors.maxGuests }">
              <option v-for="n in 12" :key="n" :value="n">{{ n }}</option>
            </select>
            <span v-if="errors.maxGuests" class="field-error">{{ errors.maxGuests }}</span>
          </div>
          <div class="field">
            <label for="pf-beds">Bedrooms</label>
            <input id="pf-beds" v-model="form.bedrooms" class="input" :class="{ invalid: errors.bedrooms }" type="number" min="0" max="20" step="1" />
            <span v-if="errors.bedrooms" class="field-error">{{ errors.bedrooms }}</span>
          </div>

          <div class="field span-2">
            <label for="pf-grade">Suggested grade (optional)</label>
            <select id="pf-grade" v-model="form.suggestedGrade" class="select" :class="{ invalid: errors.suggestedGrade || errors.grade }">
              <option value="">No suggestion</option>
              <option v-for="g in GRADES" :key="g.value" :value="g.value">Grade {{ g.value }} · {{ g.name }}</option>
            </select>
            <span class="field-hint">
              Grading is not up to hosts: the official grade is assigned only by the StayDirect grading team after
              review. Your suggestion is passed to the reviewer as a note and is not binding.
            </span>
            <span v-if="isEdit && property.grade" class="field-hint">
              <strong>Official grade:</strong> {{ gradeLabel(property.grade) }} — assigned by StayDirect.
            </span>
            <span v-if="errors.suggestedGrade" class="field-error">{{ errors.suggestedGrade }}</span>
            <span v-if="errors.grade" class="field-error">{{ errors.grade }}</span>
          </div>

          <div class="field span-2">
            <label>Amenities</label>
            <div class="amenity-chips">
              <button
                v-for="a in allAmenities"
                :key="a"
                type="button"
                class="chip chip-btn"
                :class="{ active: amenities.includes(a) }"
                @click="toggleAmenity(a)"
              >{{ a }}</button>
            </div>
            <span v-if="errors.amenities" class="field-error">{{ errors.amenities }}</span>
          </div>

          <!-- Photos -->
          <div class="field span-2">
            <label>Photos <span class="small muted">(up to {{ MAX_PHOTOS }} · the first photo is the cover)</span></label>
            <div v-if="photos.length" class="photo-editor">
              <div v-for="(p, i) in photos" :key="p" class="photo-item">
                <img :src="p" alt="" />
                <span v-if="i === 0" class="photo-cover-tag">Cover</span>
                <button type="button" class="photo-remove" :aria-label="`Remove photo ${i + 1}`" @click="removePhoto(i)">✕</button>
              </div>
            </div>
            <p v-else class="small muted" style="margin: 0">
              No photos yet — your listing will use the built-in {{ form.type }} photo until you add your own.
            </p>

            <div v-if="photos.length < MAX_PHOTOS" class="photo-add">
              <input
                id="pf-photo-url"
                v-model="photoInput"
                class="input"
                :class="{ invalid: photoError }"
                maxlength="300"
                placeholder="/stays/my-place.jpg or https://… image URL"
                @keydown.enter.prevent="addPhoto"
              />
              <button type="button" class="btn btn-outline btn-sm" @click="addPhoto">Add photo</button>
            </div>

            <span class="field-hint">Paste an image URL, or tap a sample photo below to add or remove it.</span>
            <div class="photo-samples">
              <button
                v-for="s in samplePhotos"
                :key="s"
                type="button"
                class="photo-sample"
                :class="{ active: photos.includes(s) }"
                :aria-pressed="photos.includes(s)"
                :aria-label="`Sample photo ${s.split('/').pop()}`"
                @click="togglePhoto(s)"
              >
                <img :src="s" alt="" loading="lazy" />
              </button>
            </div>
            <span v-if="photoError || errors.photos" class="field-error">{{ photoError || errors.photos }}</span>
          </div>
        </div>
      </div>

      <div class="modal-foot">
        <button type="button" class="btn btn-ghost" @click="emit('close')">Cancel</button>
        <button type="button" class="btn btn-primary" :disabled="saving" @click="submit">
          {{ saving ? 'Saving…' : isEdit ? 'Save changes' : 'Submit for review' }}
        </button>
      </div>
    </div>
  </div>
</template>

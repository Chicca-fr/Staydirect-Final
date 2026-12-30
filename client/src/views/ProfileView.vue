<script setup>
import { computed, onMounted, reactive, ref } from 'vue';
import { useAuthStore } from '../stores/auth.js';
import { useIntlStore } from '../stores/intl.js';
import { api, ApiError } from '../api.js';
import GeoPicker from '../components/GeoPicker.vue';
import NationalityPicker from '../components/NationalityPicker.vue';
import PhoneInput from '../components/PhoneInput.vue';
import { LOCALES, locale as activeLocale, setLocale, t } from '../i18n/index.js';
import { prettyDate } from '../format.js';

const auth = useAuthStore();
const intl = useIntlStore();
const form = reactive({ name: auth.user?.name || '' });
const residence = ref({
  countryCode: auth.user?.residence?.countryCode || null,
  countryName: auth.user?.residence?.countryName || '',
  regionId: auth.user?.residence?.regionId || null,
  regionName: auth.user?.residence?.regionName || '',
  districtId: null,
  districtName: '',
  cityId: auth.user?.residence?.cityId || null,
  cityName: auth.user?.residence?.cityName || '',
});
const nationalityIds = ref((auth.user?.nationalities || []).map((n) => n.id));
const initialNationalities = ref([...(auth.user?.nationalities || [])]);
// International phone, interface language and display currency.
const phone = ref({
  countryCode: auth.user?.phone?.countryCode || '',
  national: auth.user?.phone?.national || '',
  e164: auth.user?.phone?.e164 || '',
});
const localeChoice = ref(auth.user?.locale || activeLocale.value);
const currencyChoice = ref(auth.user?.displayCurrency || intl.displayCurrency || '');

const errors = ref({});
const formError = ref('');
const toast = ref('');
const saving = ref(false);

const residenceErrors = computed(() => ({
  countryCode: errors.value.residenceCountry || '',
  regionId: errors.value.residenceRegionId || '',
  cityId: errors.value.residenceCityId || '',
}));

const roleText = computed(() => {
  const u = auth.user;
  if (!u) return '';
  if (u.role === 'admin') return 'Administrator';
  if (u.role === 'partner') return u.partnerType === 'inn' ? 'Inn partner' : 'Abode host';
  return 'Traveler';
});

const privacySummary = computed(() => {
  const parts = [];
  if (residence.value.countryName) parts.push(residence.value.countryName);
  if (residence.value.regionName) parts.push(residence.value.regionName);
  if (residence.value.cityName) parts.push(residence.value.cityName);
  return parts.join(', ');
});

onMounted(() => {
  intl.ensure();
  // Refresh from the API so the form always reflects what is stored.
  api('/auth/me')
    .then(({ user }) => {
      auth.user = user;
      form.name = user.name;
      const r = user.residence || {};
      residence.value = {
        countryCode: r.countryCode || null,
        countryName: r.countryName || '',
        regionId: r.regionId || null,
        regionName: r.regionName || '',
        districtId: null,
        districtName: '',
        cityId: r.cityId || null,
        cityName: r.cityName || '',
      };
      nationalityIds.value = (user.nationalities || []).map((n) => n.id);
      initialNationalities.value = [...(user.nationalities || [])];
      phone.value = {
        countryCode: user.phone?.countryCode || '',
        national: user.phone?.national || '',
        e164: user.phone?.e164 || '',
      };
      localeChoice.value = user.locale || activeLocale.value;
      currencyChoice.value = user.displayCurrency || '';
    })
    .catch(() => {});
});

async function save() {
  errors.value = {};
  formError.value = '';
  toast.value = '';
  saving.value = true;
  try {
    const { user } = await api('/auth/profile', {
      method: 'PUT',
      body: {
        name: form.name,
        residenceCountry: residence.value.countryCode || '',
        residenceRegionId: residence.value.regionId || '',
        residenceCityId: residence.value.cityId || '',
        residenceCity: residence.value.cityId ? '' : residence.value.cityName || '',
        nationalities: nationalityIds.value,
        phoneCountryCode: phone.value.countryCode || '',
        phone: phone.value.national || '',
        locale: localeChoice.value || undefined,
        displayCurrency: currencyChoice.value || null,
      },
    });
    auth.user = user;
    const r = user.residence || {};
    residence.value = {
      countryCode: r.countryCode || null,
      countryName: r.countryName || '',
      regionId: r.regionId || null,
      regionName: r.regionName || '',
      districtId: null,
      districtName: '',
      cityId: r.cityId || null,
      cityName: r.cityName || '',
    };
    nationalityIds.value = (user.nationalities || []).map((n) => n.id);
    initialNationalities.value = [...(user.nationalities || [])];
    phone.value = {
      countryCode: user.phone?.countryCode || '',
      national: user.phone?.national || '',
      e164: user.phone?.e164 || '',
    };
    // Apply the saved language and display currency immediately.
    if (user.locale) setLocale(user.locale);
    intl.displayCurrency = user.displayCurrency || '';
    try {
      if (user.displayCurrency) localStorage.setItem('staydirect_display_currency', user.displayCurrency);
      else localStorage.removeItem('staydirect_display_currency');
    } catch {
      /* ignore */
    }
    toast.value = 'Your profile was saved.';
  } catch (err) {
    if (err instanceof ApiError) {
      errors.value = err.fields || {};
      formError.value = err.message;
    } else {
      formError.value = 'Could not save your profile. Please try again.';
    }
  } finally {
    saving.value = false;
  }
}
</script>

<template>
  <div class="page">
    <div class="container">
      <div class="page-head">
        <div>
          <span class="eyebrow">Account</span>
          <h1 class="page-title" style="margin-top: 6px">My profile</h1>
          <p class="page-sub">
            Manage your name, where you live and your nationality. Residence and nationality are optional and
            private — only you can see them.
          </p>
        </div>
      </div>

      <div class="profile-grid">
        <form class="card profile-card" @submit.prevent="save" novalidate>
          <div v-if="toast" class="alert alert-success" style="margin-bottom: 16px" role="status">{{ toast }}</div>
          <div v-if="formError" class="alert alert-error" style="margin-bottom: 16px" role="alert">{{ formError }}</div>

          <h2 class="profile-section-title">Account</h2>
          <div class="form-grid">
            <div class="field">
              <label for="pr-name">Full name</label>
              <input id="pr-name" v-model="form.name" class="input" :class="{ invalid: errors.name }" maxlength="60" autocomplete="name" />
              <span v-if="errors.name" class="field-error">{{ errors.name }}</span>
            </div>
            <div class="field">
              <label for="pr-email">Email</label>
              <input id="pr-email" :value="auth.user?.email || ''" class="input" type="email" disabled />
              <span class="field-hint">Email is used to sign in and cannot be changed here.</span>
            </div>
          </div>

          <h2 class="profile-section-title" style="margin-top: 24px">International preferences</h2>
          <p class="small muted" style="margin-bottom: 12px">
            Your mobile number in international format, the language of the interface and the currency prices are
            shown in. All three are optional.
          </p>
          <PhoneInput
            id="pr-phone"
            v-model="phone"
            label="Mobile phone"
            :optional="true"
            :error="errors.phone || ''"
            :error-code="errors.phoneCountryCode || ''"
            :default-country="residence.countryCode || ''"
            hint="Pick the country dial code, then type your national number."
          />
          <div class="form-grid" style="margin-top: 12px">
            <div class="field">
              <label for="pr-locale">{{ t('nav.language') }}</label>
              <select id="pr-locale" v-model="localeChoice" class="select" :class="{ invalid: errors.locale }">
                <option v-for="l in LOCALES" :key="l.code" :value="l.code">{{ l.nativeName }} ({{ l.name }})</option>
              </select>
              <span class="field-hint">{{ t('nav.languageNote') }}</span>
              <span v-if="errors.locale" class="field-error">{{ errors.locale }}</span>
            </div>
            <div class="field">
              <label for="pr-currency">{{ t('nav.currency') }}</label>
              <select id="pr-currency" v-model="currencyChoice" class="select" :class="{ invalid: errors.displayCurrency }">
                <option value="">Local currency of each stay</option>
                <option v-for="c in intl.currencies" :key="c.code" :value="c.code">{{ c.code }} — {{ c.name }}</option>
              </select>
              <span class="field-hint">Prices are converted from the stay’s local currency at the live exchange rate.</span>
              <span v-if="errors.displayCurrency" class="field-error">{{ errors.displayCurrency }}</span>
            </div>
          </div>

          <h2 class="profile-section-title" style="margin-top: 24px">Country of residence</h2>
          <p class="small muted" style="margin-bottom: 12px">
            Where you live now — this is separate from your nationality. Leave it empty if you’d rather not say.
          </p>
          <GeoPicker
            id-prefix="pr-residence"
            v-model="residence"
            :levels="['country', 'region', 'city']"
            :errors="residenceErrors"
            :optional-labels="true"
            :allow-request="true"
          />

          <h2 class="profile-section-title" style="margin-top: 24px">Nationality</h2>
          <p class="small muted" style="margin-bottom: 12px">
            Select every nationality you hold (dual and multiple citizenship are supported) or a status such as
            Stateless, Refugee or Asylum seeker. This is never shown on listings, reviews or to hosts.
          </p>
          <NationalityPicker
            id="pr-nationality"
            v-model="nationalityIds"
            :initial-selected="initialNationalities"
            label="Nationality / nationalities"
            :error="errors.nationalities || ''"
            :optional-labels="true"
            hint="You can choose up to 8. Search by name, e.g. “Kenyan”, “Indian” or “Stateless”."
          />

          <div class="actions-row" style="margin-top: 22px">
            <button type="submit" class="btn btn-primary" :disabled="saving">{{ saving ? 'Saving…' : 'Save profile' }}</button>
            <span v-if="privacySummary" class="small muted">Residence on file: {{ privacySummary }}</span>
          </div>
        </form>

        <aside class="stack">
          <div class="card profile-side-card">
            <h3 class="profile-section-title" style="margin-top: 0">Who can see this?</h3>
            <ul class="privacy-list">
              <li><strong>Only you</strong> can see your country of residence and nationalities. They are returned only when you sign in to your own account.</li>
              <li>Hosts and other guests <strong>never</strong> see your nationality or residence — not on listings, bookings or reviews.</li>
              <li>Administrators only see <strong>anonymous totals</strong> (for example “12 members hold Kenyan nationality”) — never who they are.</li>
              <li>We only ask for nationality where it is useful (your profile and account setup) and you can leave it empty.</li>
            </ul>
          </div>
          <div class="card profile-side-card">
            <h3 class="profile-section-title" style="margin-top: 0">Account details</h3>
            <div class="mini-stat"><div class="k">Role</div><div class="v">{{ roleText }}</div></div>
            <div class="mini-stat" style="margin-top: 10px"><div class="k">Member since</div><div class="v">{{ prettyDate(auth.user?.createdAt) }}</div></div>
            <div class="mini-stat" style="margin-top: 10px"><div class="k">Email</div><div class="v" style="word-break: break-all">{{ auth.user?.email }}</div></div>
          </div>
        </aside>
      </div>
    </div>
  </div>
</template>

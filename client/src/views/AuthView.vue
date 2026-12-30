<script setup>
import { computed, reactive, ref, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { useAuthStore } from '../stores/auth.js';
import { homeForRole } from '../router.js';
import { ApiError } from '../api.js';
import GeoPicker from '../components/GeoPicker.vue';
import NationalityPicker from '../components/NationalityPicker.vue';
import PhoneInput from '../components/PhoneInput.vue';
import { useIntlStore } from '../stores/intl.js';
import { LOCALES, locale, t } from '../i18n/index.js';

const route = useRoute();
const router = useRouter();
const auth = useAuthStore();
const intl = useIntlStore();

const mode = ref(route.query.mode === 'register' ? 'register' : 'signin');

// 'guest' | 'abode' | 'inn'  ('home'/'hotel' are accepted as legacy links)
function normalizeAccountType(value) {
  if (value === 'home') return 'abode';
  if (value === 'hotel') return 'inn';
  return ['abode', 'inn'].includes(value) ? value : 'guest';
}
const accountType = ref(normalizeAccountType(route.query.role));

const form = reactive({ name: '', email: '', password: '' });
// Optional personal details — never required to create an account.
const residence = ref({ countryCode: null, countryName: '', regionId: null, regionName: '', districtId: null, districtName: '', cityId: null, cityName: '' });
const nationalityIds = ref([]);
// International phone (dial code + national number), interface language and display currency.
const phone = ref({ countryCode: '', national: '', e164: '' });
const localeChoice = ref(locale.value);
const currencyChoice = ref(intl.displayCurrency || '');
const errors = ref({});
const formError = ref('');
const submitting = ref(false);
const geoOpen = ref(false);

const residenceErrors = computed(() => ({
  countryCode: errors.value.residenceCountry || '',
  regionId: errors.value.residenceRegionId || '',
  cityId: errors.value.residenceCityId || '',
}));

watch(
  () => route.query,
  (q) => {
    mode.value = q.mode === 'register' ? 'register' : 'signin';
    if (q.role !== undefined) accountType.value = normalizeAccountType(q.role);
    errors.value = {};
    formError.value = '';
  }
);

function switchMode(next) {
  mode.value = next;
  errors.value = {};
  formError.value = '';
  router.replace({ name: 'auth', query: { ...route.query, mode: next } });
}

function afterAuth(user) {
  const redirect = typeof route.query.redirect === 'string' ? route.query.redirect : '';
  if (redirect && redirect.startsWith('/')) router.push(redirect);
  else router.push(homeForRole(user));
}

async function submit() {
  errors.value = {};
  formError.value = '';
  submitting.value = true;
  try {
    let user;
    if (mode.value === 'signin') {
      user = await auth.login(form.email, form.password);
    } else {
      user = await auth.register({
        name: form.name,
        email: form.email,
        password: form.password,
        role: accountType.value === 'guest' ? 'guest' : 'partner',
        partnerType: accountType.value === 'guest' ? null : accountType.value,
        residenceCountry: residence.value.countryCode || '',
        residenceRegionId: residence.value.regionId || '',
        residenceCityId: residence.value.cityId || '',
        residenceCity: residence.value.cityId ? '' : residence.value.cityName || '',
        nationalities: nationalityIds.value,
        phoneCountryCode: phone.value.countryCode || '',
        phone: phone.value.national || '',
        locale: localeChoice.value || undefined,
        displayCurrency: currencyChoice.value || null,
      });
    }
    afterAuth(user);
  } catch (err) {
    if (err instanceof ApiError) {
      errors.value = err.fields || {};
      formError.value = err.message;
      if (Object.keys(errors.value).some((k) => k.startsWith('residence') || k === 'nationalities')) geoOpen.value = true;
    } else {
      formError.value = 'Something went wrong. Please try again.';
    }
  } finally {
    submitting.value = false;
  }
}

const DEMO_ACCOUNTS = [
  { label: 'Traveler', email: 'alex@guest.test', password: 'Guest123!' },
  { label: 'Abode host (Abode · Villa · Casa)', email: 'maria@homes.test', password: 'Partner123!' },
  { label: 'Inn partner (Inn)', email: 'hotel@staydirect.test', password: 'Partner123!' },
  { label: 'Admin', email: 'admin@staydirect.local', password: 'Admin123!' },
];

async function useDemo(account) {
  mode.value = 'signin';
  form.email = account.email;
  form.password = account.password;
  errors.value = {};
  formError.value = '';
  submitting.value = true;
  try {
    const user = await auth.login(account.email, account.password);
    afterAuth(user);
  } catch (err) {
    formError.value = err.message;
  } finally {
    submitting.value = false;
  }
}
</script>

<template>
  <div class="page">
    <div class="container">
      <div class="auth-wrap">
        <div class="card auth-card">
          <div class="auth-tabs" role="tablist">
            <button type="button" class="auth-tab" :class="{ active: mode === 'signin' }" @click="switchMode('signin')">Sign in</button>
            <button type="button" class="auth-tab" :class="{ active: mode === 'register' }" @click="switchMode('register')">Create account</button>
          </div>

          <h1 class="page-title" style="font-size: 28px; margin-bottom: 6px">
            {{ mode === 'signin' ? 'Welcome back' : 'Join StayDirect' }}
          </h1>
          <p class="muted" style="margin-bottom: 20px; font-size: 14.5px">
            <template v-if="mode === 'signin'">Sign in to book stays or manage your listings.</template>
            <template v-else>Book stays as a traveler, or register your abode, villa, casa or inn to start earning.</template>
          </p>

          <div v-if="formError" class="alert alert-error" style="margin-bottom: 16px" role="alert">{{ formError }}</div>

          <form @submit.prevent="submit" novalidate>
            <div v-if="mode === 'register'" class="field" style="margin-bottom: 16px">
              <label>I am signing up as</label>
              <div class="role-picker">
                <button type="button" class="role-option" :class="{ active: accountType === 'guest' }" @click="accountType = 'guest'">
                  <div class="role-icon">🧳</div>
                  <div class="role-name">Traveler</div>
                  <div class="role-desc">Book abodes, villas, casas &amp; inns</div>
                </button>
                <button type="button" class="role-option" :class="{ active: accountType === 'abode' }" @click="accountType = 'abode'">
                  <div class="role-icon">🏡</div>
                  <div class="role-name">Abode host</div>
                  <div class="role-desc">List an Abode, Villa or Casa</div>
                </button>
                <button type="button" class="role-option" :class="{ active: accountType === 'inn' }" @click="accountType = 'inn'">
                  <div class="role-icon">🏨</div>
                  <div class="role-name">Inn partner</div>
                  <div class="role-desc">List your inn rooms</div>
                </button>
              </div>
              <span v-if="errors.partnerType" class="field-error">{{ errors.partnerType }}</span>
            </div>

            <div v-if="mode === 'register'" class="field" style="margin-bottom: 14px">
              <label for="au-name">{{ accountType === 'inn' ? 'Inn or company name' : 'Full name' }}</label>
              <input id="au-name" v-model="form.name" class="input" :class="{ invalid: errors.name }" autocomplete="name" maxlength="60" placeholder="e.g. Alex Wang" />
              <span v-if="errors.name" class="field-error">{{ errors.name }}</span>
            </div>

            <div class="field" style="margin-bottom: 14px">
              <label for="au-email">Email</label>
              <input id="au-email" v-model="form.email" class="input" :class="{ invalid: errors.email }" type="email" autocomplete="email" placeholder="you@example.com" />
              <span v-if="errors.email" class="field-error">{{ errors.email }}</span>
            </div>

            <div class="field" style="margin-bottom: 18px">
              <label for="au-pass">Password</label>
              <input id="au-pass" v-model="form.password" class="input" :class="{ invalid: errors.password }" type="password" :autocomplete="mode === 'signin' ? 'current-password' : 'new-password'" placeholder="At least 8 characters" />
              <span v-if="mode === 'register'" class="field-hint">Use at least 8 characters with a letter and a number.</span>
              <span v-if="errors.password" class="field-error">{{ errors.password }}</span>
            </div>

            <details v-if="mode === 'register'" class="geo-optional" open>
              <summary>
                International preferences <span class="small muted">(optional)</span>
              </summary>
              <div style="margin-top: 12px">
                <PhoneInput
                  id="au-phone"
                  v-model="phone"
                  label="Mobile phone"
                  :optional="true"
                  :error="errors.phone || ''"
                  :error-code="errors.phoneCountryCode || ''"
                  :default-country="residence.countryCode || ''"
                  hint="Pick your country’s dial code — we store the number in international format (+254…)."
                />
              </div>
              <div class="form-grid" style="margin-top: 12px">
                <div class="field">
                  <label for="au-locale">{{ t('nav.language') }}</label>
                  <select id="au-locale" v-model="localeChoice" class="select">
                    <option v-for="l in LOCALES" :key="l.code" :value="l.code">{{ l.nativeName }} ({{ l.name }})</option>
                  </select>
                  <span class="field-hint">{{ t('nav.languageNote') }}</span>
                </div>
                <div class="field">
                  <label for="au-currency">{{ t('nav.currency') }}</label>
                  <select id="au-currency" v-model="currencyChoice" class="select">
                    <option value="">Local currency of each stay</option>
                    <option v-for="c in intl.currencies" :key="c.code" :value="c.code">{{ c.code }} — {{ c.name }}</option>
                  </select>
                  <span class="field-hint">Prices are converted from the stay’s currency at the live exchange rate.</span>
                </div>
              </div>
            </details>

            <details v-if="mode === 'register'" class="geo-optional" :open="geoOpen" @toggle="geoOpen = $event.target.open">
              <summary>
                Residence &amp; nationality <span class="small muted">(optional · private)</span>
              </summary>
              <p class="small muted" style="margin: 8px 0 12px">
                Where you live and your nationality are kept separate. Only you can see them — they are never shown
                on listings or to hosts, and you can change or clear them any time from My profile.
              </p>
              <GeoPicker
                id-prefix="au-residence"
                v-model="residence"
                :levels="['country', 'region', 'city']"
                :errors="residenceErrors"
                :optional-labels="true"
                :allow-request="true"
              />
              <div style="margin-top: 12px">
                <NationalityPicker
                  id="au-nationality"
                  v-model="nationalityIds"
                  label="Nationality / nationalities"
                  :error="errors.nationalities || ''"
                  :optional-labels="true"
                  hint="Multiple citizenships and statuses such as Stateless are supported."
                />
              </div>
            </details>

            <button class="btn btn-primary btn-lg btn-block" type="submit" :disabled="submitting">
              <template v-if="submitting">Please wait…</template>
              <template v-else-if="mode === 'signin'">Sign in</template>
              <template v-else-if="accountType === 'guest'">Create traveler account</template>
              <template v-else>Register as {{ accountType === 'inn' ? 'an inn partner' : 'an abode host' }}</template>
            </button>
          </form>

          <p v-if="mode === 'register' && accountType !== 'guest'" class="small muted" style="margin-top: 12px; text-align: center">
            Listing is free. StayDirect only takes a flat 3% when a booking is made.
          </p>
          <p v-else-if="mode === 'register'" class="small muted" style="margin-top: 12px; text-align: center">
            Travelers get a welcome coupon (10% off, max ¥100) by email, coins on every booking and 100 coins for
            each piece of stay feedback.
          </p>

          <details class="demo-box">
            <summary>Demo accounts (seeded for testing)</summary>
            <div v-for="acc in DEMO_ACCOUNTS" :key="acc.email" class="demo-row">
              <div>
                <div class="strong" style="font-size: 13px">{{ acc.label }}</div>
                <code>{{ acc.email }} / {{ acc.password }}</code>
              </div>
              <button type="button" class="btn btn-outline btn-sm" :disabled="submitting" @click="useDemo(acc)">Use</button>
            </div>
          </details>
        </div>
      </div>
    </div>
  </div>
</template>

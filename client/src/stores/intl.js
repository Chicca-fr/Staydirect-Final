import { defineStore } from 'pinia';
import { api } from '../api.js';
import { setCurrencies, CURRENCIES, currencyMeta } from '../data/currencies.js';
import { setLocale } from '../i18n/index.js';

const DISPLAY_KEY = 'staydirect_display_currency';

function storedDisplay() {
  try {
    const code = localStorage.getItem(DISPLAY_KEY);
    return code && /^[A-Z]{3}$/.test(code) ? code : '';
  } catch {
    return '';
  }
}

/**
 * International reference data for the whole SPA:
 *  - currencies (166) with their rates per 1 CNY + the guest's display currency
 *  - languages, phone dial codes, country address formats, payment methods, tax/regulation rules
 * Everything is fetched once from /api/intl/* and cached; components read from this store.
 */
export const useIntlStore = defineStore('intl', {
  state: () => ({
    loaded: false,
    loading: false,
    error: null,
    currencies: [],
    fx: { base: 'CNY', updatedAt: null, source: null, note: '' },
    locales: [],
    phoneCodes: [],
    addressFormats: [],
    paymentMethods: [],
    idealBanks: {},
    summary: null,
    displayCurrency: storedDisplay(),
  }),
  getters: {
    /** The currency prices should be converted into (null = show the stay's own local currency). */
    display: (s) => (s.displayCurrency && s.currencies.some((c) => c.code === s.displayCurrency) ? s.displayCurrency : s.displayCurrency || null),
    displayMeta: (s) => (s.displayCurrency ? currencyMeta(s.displayCurrency) : null),
    defaultAddressFormat: (s) => s.addressFormats.find((f) => f.countryCode === '*') || null,
  },
  actions: {
    /** Loads the reference data once (safe to call from many components). */
    async ensure() {
      if (this.loaded || this.loading) return;
      this.loading = true;
      this.error = null;
      try {
        const [cur, loc, phone, addr, pay, summary] = await Promise.all([
          api('/intl/currencies'),
          api('/intl/locales'),
          api('/intl/phone-codes'),
          api('/intl/address-formats'),
          api('/intl/payment-methods'),
          api('/intl/summary').catch(() => null),
        ]);
        this.currencies = cur.items || [];
        this.fx = { base: cur.base, updatedAt: cur.updatedAt, source: cur.source, note: cur.note };
        // Make every currency (and its live rate) available to money() / currencyMeta().
        setCurrencies(this.currencies);
        this.locales = loc.items || [];
        this.phoneCodes = phone.items || [];
        this.addressFormats = addr.items || [];
        this.paymentMethods = pay.items || [];
        this.idealBanks = pay.idealBanks || {};
        this.summary = summary;
        this.loaded = true;
      } catch (err) {
        this.error = err.message || 'Could not load international settings.';
      } finally {
        this.loading = false;
      }
    },
    /** Changes the guest's display currency ('' = show each stay in its own local currency). */
    setDisplayCurrency(code, { persistProfile = true } = {}) {
      const next = code && CURRENCIES[code] ? code : '';
      this.displayCurrency = next;
      try {
        if (next) localStorage.setItem(DISPLAY_KEY, next);
        else localStorage.removeItem(DISPLAY_KEY);
      } catch {
        /* storage may be unavailable */
      }
      if (persistProfile) {
        // Best-effort: remember the choice on the profile when signed in (ignored when logged out).
        api('/auth/profile', { method: 'PUT', body: { displayCurrency: next || null } }).catch(() => {});
      }
    },
    /** Applies the language stored on the profile after sign-in. */
    applyUserPreferences(user) {
      if (!user) return;
      if (user.locale) setLocale(user.locale);
      if (user.displayCurrency && CURRENCIES[user.displayCurrency]) {
        this.displayCurrency = user.displayCurrency;
        try {
          localStorage.setItem(DISPLAY_KEY, user.displayCurrency);
        } catch {
          /* ignore */
        }
      }
    },
    /** Address format of a country (falls back to the '*' default). */
    addressFormatFor(countryCode) {
      const code = String(countryCode || '').toUpperCase();
      return (
        this.addressFormats.find((f) => f.countryCode === code) ||
        this.addressFormats.find((f) => f.countryCode === '*') || {
          countryCode: '*',
          regionLabel: 'State / province / region',
          localityLabel: 'City',
          postalLabel: 'Postal code',
          postalRequired: false,
          postalRegex: null,
          order: ['street', 'district', 'locality', 'region', 'postal'],
          note: '',
        }
      );
    },
    /** Validates a postal code against a country's format; returns '' when valid. */
    validatePostal(countryCode, postalCode) {
      const f = this.addressFormatFor(countryCode);
      const value = String(postalCode || '').trim();
      if (!value) return f.postalRequired ? `${f.postalLabel} is required for this country.` : '';
      if (f.postalRegex) {
        try {
          if (!new RegExp(f.postalRegex).test(value)) {
            return `${f.postalLabel} does not match the ${f.countryCode === '*' ? 'local' : f.countryCode} format.`;
          }
        } catch {
          /* invalid regex in data — skip */
        }
      }
      return '';
    },
    /** Dial code of a country ("+254") or ''. */
    dialCodeFor(countryCode) {
      const hit = this.phoneCodes.find((p) => p.code === countryCode);
      return hit ? hit.dialCode : '';
    },
    /** Payment methods offered in a country (global + local). */
    methodsForCountry(countryCode) {
      const code = String(countryCode || '').toUpperCase();
      const all = this.paymentMethods.length ? this.paymentMethods : [];
      return all.filter((g) => g.countries === 'global' || (code && Array.isArray(g.countries) && g.countries.includes(code)));
    },
    /** 1 CNY = rate units of `code`. */
    rate(code) {
      const row = this.currencies.find((c) => c.code === code);
      return row ? row.rate : currencyMeta(code).rate;
    },
  },
});

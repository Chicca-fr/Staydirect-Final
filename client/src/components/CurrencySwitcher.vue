<script setup>
/**
 * Header display-currency switcher: converts every price into the guest's chosen currency
 * (e.g. a Kenyan guest browsing a Moroccan villa can see KES). The first option keeps each
 * stay in its own local currency. The choice is saved locally and on the profile when signed in.
 */
import { computed, onMounted, watch } from 'vue';
import { useIntlStore } from '../stores/intl.js';
import { currencyList } from '../data/currencies.js';
import { t } from '../i18n/index.js';

const intl = useIntlStore();

onMounted(() => intl.ensure());

// The full list comes from /api/intl/currencies; the bundled table is the offline fallback.
const options = computed(() => (intl.currencies.length ? intl.currencies : currencyList()));

// A stored display currency that the server does not know about is dropped.
watch(
  () => intl.currencies,
  (list) => {
    if (list.length && intl.displayCurrency && !list.some((c) => c.code === intl.displayCurrency)) {
      intl.displayCurrency = '';
    }
  }
);

function onChange(event) {
  intl.setDisplayCurrency(event.target.value);
}
</script>

<template>
  <label class="intl-switch" :title="t('nav.currency')">
    <span class="intl-switch-icon" aria-hidden="true">
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
        <circle cx="12" cy="12" r="9" />
        <path d="M12 7v10M9.5 9.2c0-1 1-1.7 2.5-1.7s2.5.7 2.5 1.7c0 2.6-5 1.4-5 4 0 1 1 1.7 2.5 1.7s2.5-.7 2.5-1.7" />
      </svg>
    </span>
    <span class="sr-only">{{ t('nav.currency') }}</span>
    <select
      class="intl-select"
      :value="intl.displayCurrency || ''"
      :aria-label="t('nav.currency')"
      data-testid="currency-switcher"
      @change="onChange"
    >
      <option value="">{{ t('bk.localOption') }}</option>
      <option v-for="c in options" :key="c.code" :value="c.code">{{ c.code }} — {{ c.name }}</option>
    </select>
  </label>
</template>

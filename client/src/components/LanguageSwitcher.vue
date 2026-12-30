<script setup>
/**
 * Header language switcher: English · Français · Kiswahili · العربية.
 * Arabic switches the document to right-to-left.
 */
import { LOCALES, locale, setLocale, t } from '../i18n/index.js';
</script>

<template>
  <label class="intl-switch" :title="t('nav.languageNote')">
    <span class="intl-switch-icon" aria-hidden="true">
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
        <circle cx="12" cy="12" r="9" />
        <path d="M3 12h18M12 3c2.5 2.6 3.8 5.6 3.8 9s-1.3 6.4-3.8 9c-2.5-2.6-3.8-5.6-3.8-9S9.5 5.6 12 3Z" />
      </svg>
    </span>
    <span class="sr-only">{{ t('nav.language') }}</span>
    <select
      class="intl-select"
      :value="locale"
      :aria-label="t('nav.language')"
      data-testid="language-switcher"
      @change="setLocale($event.target.value)"
    >
      <option v-for="l in LOCALES" :key="l.code" :value="l.code">{{ l.nativeName }}</option>
    </select>
  </label>
</template>

<script setup>
/**
 * StayDirect brand logo: a terracotta squircle with a roof, an arched doorway
 * and a small gold sparkle, followed by a serif "StayDirect" wordmark.
 * Used in the navbar and footer.
 */
defineProps({
  size: { type: String, default: 'md' }, // 'md' | 'lg'
  tagline: { type: Boolean, default: false },
});

const gradId = `sd-logo-grad-${Math.random().toString(36).slice(2, 9)}`;
</script>

<template>
  <RouterLink to="/" class="brand" :class="`brand-${size}`" aria-label="StayDirect home">
    <span class="brand-mark">
      <svg viewBox="0 0 48 48" aria-hidden="true">
        <defs>
          <linearGradient :id="gradId" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stop-color="#f08a54" />
            <stop offset="0.55" stop-color="#dd5a31" />
            <stop offset="1" stop-color="#b93c17" />
          </linearGradient>
        </defs>
        <rect x="2" y="2" width="44" height="44" rx="14" :fill="`url(#${gradId})`" />
        <circle cx="13" cy="12.5" r="10" fill="#ffffff" opacity="0.10" />
        <!-- roof -->
        <path d="M8.5 24 24 10.5 39.5 24" fill="none" stroke="#ffffff" stroke-width="3.4" stroke-linecap="round" stroke-linejoin="round" />
        <!-- arched doorway -->
        <path d="M14.5 39.5V27.5a9.5 9.5 0 0 1 19 0v12Z" fill="#ffffff" />
        <path d="M21 39.5V30.5a3 3 0 0 1 6 0v9Z" :fill="`url(#${gradId})`" />
        <!-- gold sparkle -->
        <path d="M37.2 10.2l1.35 3.05 3.05 1.35-3.05 1.35-1.35 3.05-1.35-3.05-3.05-1.35 3.05-1.35z" fill="#ffd166" />
      </svg>
    </span>
    <span class="brand-text">
      <span class="brand-word">Stay<em>Direct</em></span>
      <span v-if="tagline" class="brand-tag">Abodes · Villas · Casas · Inns</span>
    </span>
  </RouterLink>
</template>

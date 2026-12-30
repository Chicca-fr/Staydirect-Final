<script setup>
import { computed } from 'vue';
import PropertyCover from './PropertyCover.vue';
import GradeBadge from './GradeBadge.vue';
import { money, moneyDisplay } from '../format.js';
import { t } from '../i18n/index.js';
import { useIntlStore } from '../stores/intl.js';
import { locale } from '../i18n/index.js';

const props = defineProps({
  property: { type: Object, required: true },
});

const intl = useIntlStore();

/** Converted price in the guest's display currency (null when they prefer local prices). */
const converted = computed(() =>
  moneyDisplay(props.property.pricePerNight, intl.displayCurrency, {
    fromCurrency: props.property.currency || 'CNY',
    locale: locale.value,
  })
);
const localPrice = computed(() => money(props.property.pricePerNight, props.property.currency));
</script>

<template>
  <RouterLink :to="{ name: 'property', params: { id: property.id } }" class="property-card">
    <PropertyCover :property="property" :show-count="true" />
    <div class="property-body">
      <div>
        <div class="property-name">{{ property.name }}</div>
        <div class="property-meta">
          {{ property.cityName || property.city }}<template v-if="property.regionName">, {{ property.regionName }}</template><template v-if="property.country">, {{ property.country }}</template> · Up to {{ property.maxGuests }} guests · {{ property.bedrooms }}
          {{ property.bedrooms === 1 ? 'bedroom' : 'bedrooms' }}
        </div>
        <div v-if="property.distanceKm != null" class="distance-chip" :title="`Great-circle distance from the point you searched near`">
          <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 21s7-6.1 7-11a7 7 0 1 0-14 0c0 4.9 7 11 7 11Z" /><circle cx="12" cy="10" r="2.4" /></svg>
          {{ property.distanceKm }} km away
        </div>
        <div v-if="property.reason" class="reco-reason" :title="property.reason">★ {{ property.reason }}</div>
        <div style="margin-top: 6px">
          <GradeBadge :grade="property.grade" size="sm" :show-pending="false" />
        </div>
      </div>

      <div class="amenity-chips">
        <span v-for="a in property.amenities.slice(0, 3)" :key="a" class="chip">{{ a }}</span>
        <span v-if="property.amenities.length > 3" class="chip">+{{ property.amenities.length - 3 }}</span>
      </div>

      <div class="property-foot">
        <div class="price" :title="`Prices in ${property.currency} — ${property.currencyName || 'local currency'}`">
          <template v-if="converted">
            {{ converted }} <span>/ night</span>
            <div class="price-local">
              {{ localPrice }} {{ property.currency }} · {{ t('price.local') }} · {{ t('price.indicative') }}
            </div>
          </template>
          <template v-else>
            {{ localPrice }} <span>/ night</span>
          </template>
        </div>
        <div class="fee-hint" title="StayDirect charges a flat 3% commission on each booking, paid by the host.">
          Flat 3% fee · {{ property.currency }}
        </div>
      </div>
    </div>
  </RouterLink>
</template>

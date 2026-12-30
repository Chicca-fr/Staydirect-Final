<script setup>
import NavBar from './components/NavBar.vue';
import BrandLogo from './components/BrandLogo.vue';
import { t } from './i18n/index.js';
</script>

<template>
  <div class="app-shell">
    <NavBar />
    <main id="main">
      <RouterView />
    </main>

    <footer class="footer">
      <div class="container">
        <div class="footer-grid">
          <div>
            <BrandLogo :tagline="true" />
            <p>{{ t('footer.tagline') }}</p>
          </div>
          <div class="footer-links">
            <RouterLink to="/explore">{{ t('footer.explore') }}</RouterLink>
            <RouterLink to="/hosts">{{ t('footer.host') }}</RouterLink>
            <RouterLink :to="{ name: 'auth', query: { mode: 'register', role: 'abode' } }">{{ t('footer.listAbode') }}</RouterLink>
            <RouterLink :to="{ name: 'auth', query: { mode: 'register', role: 'inn' } }">{{ t('footer.listInn') }}</RouterLink>
            <RouterLink to="/trips">{{ t('footer.trips') }}</RouterLink>
            <RouterLink to="/rewards">{{ t('footer.rewards') }}</RouterLink>
          </div>
        </div>
        <div class="footer-bottom">
          <span>{{ t('footer.copy') }}</span>
          <span>{{ t('footer.features') }}</span>
        </div>
        <p class="footer-attribution">
          Geographical data: <a href="https://www.geonames.org/" target="_blank" rel="noopener">GeoNames</a> (CC BY 4.0) ·
          country &amp; nationality reference: <a href="https://github.com/mledoze/countries" target="_blank" rel="noopener">mledoze/countries</a> (ODbL 1.0) ·
          exchange rates: <a href="https://open.er-api.com/" target="_blank" rel="noopener">open.er-api.com</a>
        </p>
      </div>
    </footer>
  </div>
</template>

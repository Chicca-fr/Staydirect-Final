import { defineStore } from 'pinia';
import { api } from '../api.js';

export const usePropertiesStore = defineStore('properties', {
  state: () => ({
    items: [],
    total: 0,
    page: 1,
    pages: 1,
    hasMore: false,
    loading: false,
    loadingMore: false,
    error: null,
    commissionRate: 0.03,
    lastFilters: {},
    searchInfo: null, // { query, fuzzy, suggestions } when a free-text search (q=) was used
    // Detail page
    current: null,
    unavailable: { bookedRanges: [], blockedRanges: [] },
    currentLoading: false,
    currentError: null,
  }),
  actions: {
    /**
     * Public search: only approved listings. Supports type, guests, dates, country, region,
     * district, cityId (or legacy city text), proximity (near=lat,lng & radius km), sort and
     * pagination (page / limit).
     */
    async search(filters = {}) {
      this.loading = true;
      this.error = null;
      this.lastFilters = { ...filters };
      try {
        const data = await api('/properties', { query: { ...filters, page: filters.page || 1 } });
        this.items = data.items;
        this.total = data.total;
        this.page = data.page ?? 1;
        this.pages = data.pages ?? 1;
        this.hasMore = Boolean(data.hasMore);
        this.commissionRate = data.commissionRate;
        this.searchInfo = data.search || null;
      } catch (err) {
        this.error = err.message;
        this.items = [];
        this.total = 0;
        this.page = 1;
        this.pages = 1;
        this.hasMore = false;
        this.searchInfo = null;
      } finally {
        this.loading = false;
      }
    },
    /** Appends the next page of results (used by the "Load more" button on Explore). */
    async loadMore() {
      if (!this.hasMore || this.loadingMore || this.loading) return;
      this.loadingMore = true;
      try {
        const data = await api('/properties', { query: { ...this.lastFilters, page: this.page + 1 } });
        const seen = new Set(this.items.map((p) => p.id));
        this.items = [...this.items, ...data.items.filter((p) => !seen.has(p.id))];
        this.total = data.total;
        this.page = data.page ?? this.page + 1;
        this.pages = data.pages ?? this.pages;
        this.hasMore = Boolean(data.hasMore);
      } catch (err) {
        this.error = err.message;
      } finally {
        this.loadingMore = false;
      }
    },
    /** Refreshes only the occupied ranges (after a booking) without clearing the page. */
    async refreshUnavailable(id) {
      try {
        const data = await api(`/properties/${id}`);
        this.unavailable = data.unavailable;
      } catch {
        /* non-critical */
      }
    },
    async fetchOne(id) {
      this.currentLoading = true;
      this.currentError = null;
      this.current = null;
      try {
        const data = await api(`/properties/${id}`);
        this.current = {
          ...data.property,
          reviews: data.reviews || [],
          rating: data.rating || { count: 0, average: null },
          // International context returned by the detail endpoint
          timezone: data.timezone || null,
          addressFormat: data.addressFormat || null,
          formattedAddress: data.formattedAddress || '',
          taxes: data.taxes || { rules: [], regulations: null },
          paymentMethods: data.paymentMethods || [],
          distances: data.distances || null,
        };
        this.unavailable = data.unavailable;
        this.commissionRate = data.commissionRate;
      } catch (err) {
        this.currentError = err.message;
      } finally {
        this.currentLoading = false;
      }
    },
  },
});

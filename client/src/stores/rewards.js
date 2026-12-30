import { defineStore } from 'pinia';
import { api } from '../api.js';

export const useRewardsStore = defineStore('rewards', {
  state: () => ({
    summary: null,
    loading: false,
    error: null,
  }),
  getters: {
    coins: (s) => s.summary?.coins ?? 0,
    activeCoupons: (s) => (s.summary?.coupons || []).filter((c) => c.status === 'active'),
  },
  actions: {
    async fetch() {
      this.loading = true;
      this.error = null;
      try {
        this.summary = await api('/rewards/summary');
      } catch (err) {
        this.error = err.message;
      } finally {
        this.loading = false;
      }
    },
    reset() {
      this.summary = null;
      this.error = null;
    },
    async redeem(tierId) {
      const data = await api('/rewards/redeem', { method: 'POST', body: { tierId } });
      await this.fetch();
      return data;
    },
  },
});

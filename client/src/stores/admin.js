import { defineStore } from 'pinia';
import { api } from '../api.js';

export const useAdminStore = defineStore('admin', {
  state: () => ({
    stats: null,
    analytics: null,
    analyticsRange: { from: '', to: '' },
    properties: [],
    statusFilter: '',
    locationRequests: [],
    locationStatus: 'pending',
    locationMeta: { total: 0, page: 1, pages: 1, hasMore: false },
    loading: false,
    error: null,
  }),
  actions: {
    async fetchStats() {
      this.stats = await api('/admin/stats');
    },
    /** Business intelligence KPIs computed from live SQLite data (optional YYYY-MM-DD range). */
    async fetchAnalytics(range = null) {
      const r = range || this.analyticsRange;
      const query = {};
      if (r.from) query.from = r.from;
      if (r.to) query.to = r.to;
      this.analytics = await api('/admin/analytics', { query });
    },
    async fetchProperties(status = '') {
      const data = await api('/admin/properties', { query: { status } });
      this.properties = data.items;
      this.statusFilter = status;
    },
    /** Missing-location suggestions submitted by members and visitors. */
    async fetchLocationRequests(status = this.locationStatus) {
      const data = await api('/admin/location-requests', { query: { status, limit: 50 } });
      this.locationRequests = data.items;
      this.locationStatus = status;
      this.locationMeta = { total: data.total, page: data.page, pages: data.pages, hasMore: data.hasMore };
    },
    async fetchAll(status = '') {
      this.loading = true;
      this.error = null;
      try {
        await Promise.all([
          this.fetchStats(),
          this.fetchAnalytics(),
          this.fetchProperties(status),
          this.fetchLocationRequests(this.locationStatus),
        ]);
      } catch (err) {
        this.error = err.message;
      } finally {
        this.loading = false;
      }
    },
    /** Approves a listing; the admin may assign the official grade (1-5) at the same time. */
    async approve(id, grade = null) {
      await api(`/admin/properties/${id}/approve`, { method: 'POST', body: { grade } });
      await this.fetchAll(this.statusFilter);
    },
    /** Sets or clears the official grade (admin only). */
    async setGrade(id, grade) {
      await api(`/admin/properties/${id}/grade`, { method: 'POST', body: { grade } });
      await this.fetchAll(this.statusFilter);
    },
    async reject(id, reason) {
      await api(`/admin/properties/${id}/reject`, { method: 'POST', body: { reason } });
      await this.fetchAll(this.statusFilter);
    },
    /** Approves a missing-location request: adds (or links) the city so it becomes selectable. */
    async approveLocationRequest(id, payload) {
      const data = await api(`/admin/location-requests/${id}/approve`, { method: 'POST', body: payload });
      await Promise.all([this.fetchStats(), this.fetchLocationRequests(this.locationStatus)]);
      return data;
    },
    async rejectLocationRequest(id, reason) {
      const data = await api(`/admin/location-requests/${id}/reject`, { method: 'POST', body: { reason } });
      await Promise.all([this.fetchStats(), this.fetchLocationRequests(this.locationStatus)]);
      return data;
    },
  },
});

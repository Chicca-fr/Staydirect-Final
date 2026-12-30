import { defineStore } from 'pinia';
import { api } from '../api.js';

export const usePartnerStore = defineStore('partner', {
  state: () => ({
    summary: null,
    listings: [],
    bookings: [],
    commissionRate: 0.03,
    loading: false,
    error: null,
  }),
  actions: {
    async fetchAll() {
      this.loading = true;
      this.error = null;
      try {
        const [summary, listings, bookings] = await Promise.all([
          api('/partner/summary'),
          api('/partner/properties'),
          api('/partner/bookings'),
        ]);
        this.summary = summary;
        this.listings = listings.items;
        this.commissionRate = listings.commissionRate;
        this.bookings = bookings.items;
      } catch (err) {
        this.error = err.message;
      } finally {
        this.loading = false;
      }
    },
    async refreshListings() {
      const [summary, listings] = await Promise.all([api('/partner/summary'), api('/partner/properties')]);
      this.summary = summary;
      this.listings = listings.items;
    },
    async refreshBookings() {
      const [summary, bookings] = await Promise.all([api('/partner/summary'), api('/partner/bookings')]);
      this.summary = summary;
      this.bookings = bookings.items;
    },
    async createProperty(payload) {
      const data = await api('/partner/properties', { method: 'POST', body: payload });
      await this.refreshListings();
      return data.property;
    },
    async updateProperty(id, payload) {
      const data = await api(`/partner/properties/${id}`, { method: 'PUT', body: payload });
      await this.refreshListings();
      return data.property;
    },
    async archiveProperty(id) {
      await api(`/partner/properties/${id}`, { method: 'DELETE' });
      await this.refreshListings();
    },
    async fetchBlocks(propertyId) {
      return api(`/partner/properties/${propertyId}/blocked-dates`);
    },
    async addBlock(propertyId, payload) {
      const data = await api(`/partner/properties/${propertyId}/blocked-dates`, { method: 'POST', body: payload });
      return data.blockedDate;
    },
    async removeBlock(propertyId, blockId) {
      await api(`/partner/properties/${propertyId}/blocked-dates/${blockId}`, { method: 'DELETE' });
    },
    async cancelBooking(id, reason) {
      const data = await api(`/partner/bookings/${id}/cancel`, { method: 'POST', body: { reason } });
      await this.refreshBookings();
      return data.booking;
    },
    /** Host side of the two-sided check-in handshake. */
    async checkInBooking(id) {
      const data = await api(`/partner/bookings/${id}/check-in`, { method: 'POST' });
      await this.refreshBookings();
      return data.booking;
    },
    /** Host side of the two-sided check-out handshake. */
    async checkOutBooking(id) {
      const data = await api(`/partner/bookings/${id}/check-out`, { method: 'POST' });
      await this.refreshBookings();
      return data.booking;
    },
  },
});

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import cors from 'cors';
import { config } from './config.js';
import { ApiError, todayStr } from './utils.js';
import authRoutes from './routes/auth.routes.js';
import propertiesRoutes from './routes/properties.routes.js';
import bookingsRoutes from './routes/bookings.routes.js';
import partnerRoutes from './routes/partner.routes.js';
import adminRoutes from './routes/admin.routes.js';
import rewardsRoutes from './routes/rewards.routes.js';
import emailsRoutes from './routes/emails.routes.js';
import geoRoutes from './routes/geo.routes.js';
import intlRoutes from './routes/intl.routes.js';
import recommendationsRoutes from './routes/recommendations.routes.js';
import { publicGateways } from './payments.js';
import { BASE_CURRENCY } from './currencies.js';
import { LOCALES, DEFAULT_LOCALE } from './intl/locales.js';
import { COIN_VALUE_CNY, REDEEM_TIERS, AWARDS } from './rewards.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

export function createApp() {
  const app = express();
  app.disable('x-powered-by');
  app.use(cors());
  app.use(express.json({ limit: '100kb' }));

  // Public platform settings (commission rate is intentionally visible everywhere).
  app.get('/api/config', (_req, res) => {
    res.json({
      commissionRate: config.commissionRate,
      currency: config.currency,
      baseCurrency: BASE_CURRENCY,
      maxNightsPerBooking: config.maxNightsPerBooking,
      maxGuestsPerBooking: config.maxGuestsPerBooking,
      today: todayStr(),
      paymentGateways: publicGateways(),
      locales: LOCALES,
      defaultLocale: DEFAULT_LOCALE,
      coinValueCny: COIN_VALUE_CNY,
      redeemTiers: REDEEM_TIERS,
      awards: AWARDS,
      geoAttribution: [
        { name: 'GeoNames', url: 'https://www.geonames.org', licence: 'CC BY 4.0' },
        { name: 'mledoze/countries', url: 'https://github.com/mledoze/countries', licence: 'ODbL 1.0' },
      ],
    });
  });

  app.get('/api/health', (_req, res) => res.json({ ok: true }));

  app.use('/api/auth', authRoutes);
  app.use('/api/properties', propertiesRoutes);
  app.use('/api/bookings', bookingsRoutes);
  app.use('/api/partner', partnerRoutes);
  app.use('/api/admin', adminRoutes);
  app.use('/api/rewards', rewardsRoutes);
  app.use('/api/emails', emailsRoutes);
  app.use('/api/geo', geoRoutes);
  app.use('/api/intl', intlRoutes);
  app.use('/api/recommendations', recommendationsRoutes);

  // Unknown API routes return JSON, never HTML.
  app.use('/api', (_req, _res, next) => next(new ApiError(404, 'NOT_FOUND', 'API endpoint not found.')));

  // In production the built Vue SPA (client/dist) is served by this same server.
  const clientDist = path.resolve(__dirname, '..', '..', 'client', 'dist');
  if (fs.existsSync(path.join(clientDist, 'index.html'))) {
    app.use(express.static(clientDist));
    app.get('*', (_req, res) => res.sendFile(path.join(clientDist, 'index.html')));
  }

  // Central error handler: every error reaches the client as { error: { code, message, fields? } }.
  // eslint-disable-next-line no-unused-vars
  app.use((err, _req, res, _next) => {
    if (err instanceof ApiError) {
      return res.status(err.status).json({
        error: { code: err.code, message: err.message, ...(err.fields ? { fields: err.fields } : {}) },
      });
    }
    if (err?.type === 'entity.parse.failed') {
      return res.status(400).json({ error: { code: 'INVALID_JSON', message: 'Request body must be valid JSON.' } });
    }
    console.error('[server error]', err);
    return res.status(500).json({ error: { code: 'INTERNAL_ERROR', message: 'Something went wrong on the server. Please try again.' } });
  });

  return app;
}

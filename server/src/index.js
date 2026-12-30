import { config } from './config.js';
import { getDb } from './db.js';
import { createApp } from './app.js';

// Open the database (creates schema if needed) before accepting requests.
getDb();

const app = createApp();
app.listen(config.port, () => {
  console.log(`StayDirect API listening on http://localhost:${config.port}`);
  console.log(`Flat platform commission: ${(config.commissionRate * 100).toFixed(2)}% of each booking`);
});

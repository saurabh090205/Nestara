import 'dotenv/config';
import app from './app.js';
import { initDb } from './config/db.js';

const port = Number(process.env.PORT || 5000);

try {
  await initDb();
  app.listen(port, () => {
    console.log(`NESTARA API running on http://localhost:${port}`);
  });
} catch (error) {
  console.error('Failed to start NESTARA API');
  console.error(error);
  process.exit(1);
}

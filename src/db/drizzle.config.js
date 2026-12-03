import { config } from 'dotenv';
import { defineConfig } from 'drizzle-kit';

// neon link writes .env.local, or .env if that file exists
config({ path: ['.env.local', '.env', 'src/.env'], quiet: true });

export default defineConfig({
  schema: './src/db/schema.js',
  out: './drizzle',
  dialect: 'postgresql',
  dbCredentials: {
    url: process.env.DATABASE_URL_UNPOOLED ?? process.env.DATABASE_URL,
  },
});

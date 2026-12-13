/**
 * Ensures Prisma CLI / seed can find DATABASE_URL without asking developers to
 * maintain two copies of the same file. Runs on `pnpm install`; never overwrites
 * an existing apps/api/.env (which may hold API-specific overrides).
 */
import { copyFileSync, existsSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const rootEnv = resolve(repoRoot, '.env');
const apiEnv = resolve(repoRoot, 'apps/api/.env');

if (existsSync(rootEnv) && !existsSync(apiEnv)) {
  copyFileSync(rootEnv, apiEnv);
  console.log('[shifobook] Created apps/api/.env from root .env for Prisma.');
}

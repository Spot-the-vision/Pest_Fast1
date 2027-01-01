import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import pg from 'pg';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const migrationsDir = path.resolve(__dirname, '../migrations');

const connectionString = process.env.DATABASE_URL || 'postgresql://postgres:postgres@localhost:5432/pest_free';

async function runMigrations() {
  const client = new pg.Client({ connectionString });
  console.log(`[DB Migrate] Connecting to database...`);
  
  try {
    await client.connect();
    console.log(`[DB Migrate] Connected successfully.`);

    // 1. Ensure schema_migrations table exists
    await client.query(`
      CREATE TABLE IF NOT EXISTS schema_migrations (
        version VARCHAR(255) PRIMARY KEY,
        applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
    `);

    // 2. Fetch applied migrations
    const res = await client.query('SELECT version FROM schema_migrations ORDER BY version ASC');
    const applied = new Set(res.rows.map(r => r.version));

    // 3. Find migration files
    const files = fs.readdirSync(migrationsDir)
      .filter(f => f.endsWith('.sql'))
      .sort();

    let appliedCount = 0;
    for (const file of files) {
      if (!applied.has(file)) {
        console.log(`[DB Migrate] Applying ${file}...`);
        const sql = fs.readFileSync(path.join(migrationsDir, file), 'utf8');
        await client.query('BEGIN');
        try {
          await client.query(sql);
          await client.query('INSERT INTO schema_migrations (version) VALUES ($1)', [file]);
          await client.query('COMMIT');
          console.log(`[DB Migrate] ✓ Successfully applied ${file}`);
          appliedCount++;
        } catch (err) {
          await client.query('ROLLBACK');
          console.error(`[DB Migrate] ✗ Error applying ${file}:`, err);
          throw err;
        }
      }
    }

    if (appliedCount === 0) {
      console.log(`[DB Migrate] Database is already up to date. (0 pending migrations)`);
    } else {
      console.log(`[DB Migrate] Done! Applied ${appliedCount} migration(s).`);
    }
  } catch (err) {
    console.error(`[DB Migrate] Migration failed:`, err);
    process.exit(1);
  } finally {
    await client.end();
  }
}

runMigrations();


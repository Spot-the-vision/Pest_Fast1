import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import pg from 'pg';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const seedsDir = path.resolve(__dirname, '../seeds');

const connectionString = process.env.DATABASE_URL || 'postgresql://postgres:postgres@localhost:5432/pest_free';

async function runSeeds() {
  const client = new pg.Client({ connectionString });
  console.log(`[DB Seed] Connecting to database...`);

  try {
    await client.connect();
    console.log(`[DB Seed] Connected successfully.`);

    const files = fs.readdirSync(seedsDir)
      .filter(f => f.endsWith('.sql'))
      .sort();

    for (const file of files) {
      console.log(`[DB Seed] Executing ${file}...`);
      const sql = fs.readFileSync(path.join(seedsDir, file), 'utf8');
      await client.query('BEGIN');
      try {
        await client.query(sql);
        await client.query('COMMIT');
        console.log(`[DB Seed] ✓ Successfully executed ${file}`);
      } catch (err) {
        await client.query('ROLLBACK');
        console.error(`[DB Seed] ✗ Error executing ${file}:`, err);
        throw err;
      }
    }

    console.log(`[DB Seed] All seeds executed successfully.`);
  } catch (err) {
    console.error(`[DB Seed] Seed failed:`, err);
    process.exit(1);
  } finally {
    await client.end();
  }
}

runSeeds();


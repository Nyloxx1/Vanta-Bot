import { loadStore } from '../src/lib/store.js';
import { closeDatabase } from '../src/infrastructure/database/connection.js';

try {
  const report = await loadStore();
  const label = report.source === 'json-imported'
    ? 'Imported the existing JSON store into SQLite.'
    : report.source === 'fresh'
      ? 'Created a fresh SQLite database; no legacy JSON store was found.'
      : 'SQLite already contains VANTA data; no JSON re-import was performed.';
  console.log(label);
  console.log('Migration details:', JSON.stringify(report, null, 2));
  console.log('The original JSON file has been left untouched.');
} finally {
  closeDatabase();
}

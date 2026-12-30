/**
 * Demo Data Seed Script
 *
 * Usage:
 *   npm run seed            - Add demo data (skips existing)
 *   npm run seed:reset      - Remove and re-create demo data
 */

import path from 'path';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';
import mongoose from 'mongoose';
import { seedDemoData } from '../server/src/services/demoDataService.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.join(__dirname, '../.env') });

const MONGO_URI = process.env.MONGODB_URI;
const RESET = process.argv.includes('--reset');

async function run() {
  console.log('\n🌱 PriceWatch Demo Data Seeder');
  console.log('================================');

  if (!MONGO_URI) {
    console.error('❌ MONGODB_URI not set in .env file.');
    console.error('   Note: When running with USE_IN_MEMORY_DB=true, the server auto-seeds demo data on startup.');
    process.exit(1);
  }

  try {
    await mongoose.connect(MONGO_URI);
    console.log('✅ Connected to MongoDB');

    const result = await seedDemoData({ reset: RESET });

    console.log('\n═══════════════════════════════════════');
    console.log('✅ Demo data seeding complete!');
    console.log(`   Products: ${result.products}`);
    console.log(`   Price history records added: ${result.historyRecords}`);
    console.log('\n📝 Demo login credentials:');
    console.log(`   Email: ${result.demoEmail}`);
    console.log('   Password: Demo@12345');
    console.log('═══════════════════════════════════════\n');
  } catch (err) {
    console.error('\n❌ Seeding failed:', err.message);
    process.exit(1);
  } finally {
    await mongoose.disconnect();
  }
}

run();

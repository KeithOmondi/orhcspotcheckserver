import { pool } from "./config/db";


interface Station {
  name: string;
  code: string;
}

const stations: Station[] = [
  { name: 'KISUMU LAW COURTS', code: 'KSM' },
  { name: 'VIHIGA LAW COURTS', code: 'VHG' },
  { name: 'KAKAMEGA LAW COURTS', code: 'KKM' }
];

export async function seedStations() {
  for (const station of stations) {
    const exists = await pool.query(
      'SELECT id FROM stations WHERE name = $1 OR code = $2',
      [station.name, station.code]
    );

    if (exists.rows.length === 0) {
      await pool.query(
        `INSERT INTO stations (name, code)
         VALUES ($1, $2)`,
        [station.name, station.code]
      );
      console.log(`✅ Inserted station: ${station.name} (${station.code})`);
    } else {
      console.log(`⏩ Station already exists: ${station.name}`);
    }
  }
  console.log('🎉 Stations seeded successfully!');
}

// Run directly if needed
if (require.main === module) {
  seedStations().catch(console.error).finally(() => pool.end());
}
const { Pool } = require('pg');

const pool = new Pool({
  connectionString: 'postgresql://postgres.gazmudflyntrlvmemkrc:WFvnlMV1D9WerSPa@aws-0-ap-northeast-1.pooler.supabase.com:6543/postgres?pgbouncer=true'
});

pool.query('SELECT id, username FROM public.profiles ORDER BY username', (err, res) => {
  if (err) {
    console.error('Error:', err.message);
    process.exit(1);
  }
  console.log('Usernames in the database:');
  res.rows.forEach(row => {
    console.log('- ' + row.username);
  });
  console.log('Total:', res.rows.length);
  pool.end();
});
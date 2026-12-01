const { query } = require('./backend/db');

query('SELECT id, username FROM public.profiles ORDER BY username').then(res => {
  console.log('Usernames in the database:');
  res.rows.forEach(row => {
    console.log('- ' + row.username);
  });
  console.log('Total:', res.rows.length);
}).catch(err => {
  console.error('Error:', err.message);
});
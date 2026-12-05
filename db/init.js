require('dotenv').config();
const fs = require('fs');
const path = require('path');
const bcrypt = require('bcrypt');
const { Pool } = require('pg');

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: process.env.DB_SSL === 'true' ? { rejectUnauthorized: false } : false,
});

async function main() {
  const sql = fs.readFileSync(path.join(__dirname, 'schema.sql'), 'utf8');
  await pool.query(sql);

  const email = (process.env.ADMIN_EMAIL || '').trim().toLowerCase();
  const password = process.env.ADMIN_PASSWORD || '';

  if (email && password.length >= 12) {
    const { rows } = await pool.query("SELECT 1 FROM users WHERE role = 'admin' LIMIT 1");
    if (rows.length === 0) {
      const hash = await bcrypt.hash(password, 12);
      await pool.query(
        "INSERT INTO users (name, email, password_hash, role) VALUES ($1, $2, $3, 'admin')",
        [process.env.ADMIN_NAME || 'مشرف المنصة', email, hash]
      );
      console.log('أُنشئ حساب المشرف الأول.');
    }
  } else if (email) {
    console.warn('ADMIN_PASSWORD أقصر من 12 حرفا. لم يُنشأ حساب المشرف.');
  }

  console.log('قاعدة البيانات جاهزة.');
}

main()
  .catch((err) => {
    console.error('فشل تجهيز قاعدة البيانات:', err.message);
    process.exitCode = 1;
  })
  .finally(() => pool.end());

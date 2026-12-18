/* نسخة احتياطية من الداتابيز والصور:  npm run backup
   بتتحفظ في فولدر backups/ (أو BACKUP_DIR) وبيتمسح أي نسخة أقدم من 14 يوم.
   شغّلها كل يوم بـ cron (شوف DEPLOY.md).                          */
const fs = require('fs');
const path = require('path');
try { process.loadEnvFile(path.join(__dirname, '..', '.env')); } catch (e) { /* مفيش .env */ }
const { db } = require('../server/db');

const ROOT = path.join(__dirname, '..');
const OUT = process.env.BACKUP_DIR || path.join(ROOT, 'backups');
const UPLOADS = process.env.UPLOADS_DIR || path.join(ROOT, 'public', 'uploads');
const stamp = new Date().toISOString().slice(0, 16).replace(/[:T]/g, '-');
const dir = path.join(OUT, stamp);
fs.mkdirSync(dir, { recursive: true });

db.backup(path.join(dir, 'plaza.db')).then(() => {
  if (fs.existsSync(UPLOADS)) fs.cpSync(UPLOADS, path.join(dir, 'uploads'), { recursive: true });
  const old = Date.now() - 14 * 864e5;
  for (const d of fs.readdirSync(OUT)) {
    const p = path.join(OUT, d);
    if (fs.statSync(p).mtimeMs < old) fs.rmSync(p, { recursive: true, force: true });
  }
  console.log('اتعملت نسخة احتياطية في ' + dir);
}).catch(e => { console.error('النسخة الاحتياطية فشلت:', e.message); process.exit(1); });

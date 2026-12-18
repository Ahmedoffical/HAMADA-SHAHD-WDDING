/* تغيير كلمة سر الأدمن من الترمينال (لو نسيتها):
   npm run admin-password -- كلمة-السر-الجديدة            */
const path = require('path');
try { process.loadEnvFile(path.join(__dirname, '..', '.env')); } catch (e) { /* مفيش .env */ }
const { db, hash, putSetting } = require('../server/db');
const pass = process.argv[2];
if (!pass || pass.length < 10) {
  console.error('اكتب كلمة سر 10 حروف على الأقل:  npm run admin-password -- كلمة-السر-الجديدة');
  process.exit(1);
}
putSetting('adminHash', hash(pass));
db.prepare("DELETE FROM sessions WHERE role = 'admin'").run();
console.log('اتغيرت كلمة سر الأدمن ✓');

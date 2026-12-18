/* =========================================================
   Plaza — قاعدة البيانات (SQLite)
   الملف بيتعمل لوحده في data/plaza.db أول ما السيرفر يشتغل.
   - التشغيل العادي: داتابيز فاضية + كلمة سر أدمن من ADMIN_PASSWORD
   - DEMO=1: بيانات تجريبية للعرض
   ========================================================= */
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
// SQLite اللي جوه Node نفسه: مش محتاج أي برامج تانية تتسطب (زي Visual Studio على ويندوز)
const emitWarning = process.emitWarning;
process.emitWarning = (w, ...a) => (String(w && w.message || w).includes('SQLite') ? undefined : emitWarning.call(process, w, ...a));
const { DatabaseSync, backup: sqliteBackup } = require('node:sqlite');
const bcrypt = require('bcryptjs');

const DATA_DIR = process.env.DATA_DIR || path.join(__dirname, '..', 'data');
fs.mkdirSync(DATA_DIR, { recursive: true });
const DB_FILE = path.join(DATA_DIR, 'plaza.db');
const db = new DatabaseSync(DB_FILE);
db.exec('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 5000;');

// db.transaction(fn): يا العملية تتسجل كلها يا متتسجلش خالص (ولو جوه transaction تانية بتمشي معاها)
let txDepth = 0;
db.transaction = fn => (...args) => {
  if (txDepth) return fn(...args);
  db.exec('BEGIN IMMEDIATE');
  txDepth++;
  try { const r = fn(...args); txDepth--; db.exec('COMMIT'); return r; }
  catch (e) { txDepth--; db.exec('ROLLBACK'); throw e; }
};
db.backup = dest => sqliteBackup(db, dest);

const CATS = ['clothes', 'shoes', 'bags'];
const STATUSES = ['new', 'prep', 'shipped', 'done', 'cancel'];

db.exec(`
CREATE TABLE IF NOT EXISTS brands (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  owner TEXT NOT NULL DEFAULT '',
  email TEXT NOT NULL UNIQUE COLLATE NOCASE,
  pass_hash TEXT NOT NULL,
  color TEXT NOT NULL DEFAULT '#1f6feb',
  descr TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('active','pending','suspended')),
  created INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS products (
  id TEXT PRIMARY KEY,
  brand_id TEXT NOT NULL REFERENCES brands(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  price REAL NOT NULL CHECK (price > 0),
  old REAL NOT NULL DEFAULT 0,
  cat TEXT NOT NULL,
  stock INTEGER NOT NULL DEFAULT 0 CHECK (stock >= 0),
  descr TEXT NOT NULL DEFAULT '',
  img TEXT NOT NULL DEFAULT '',
  hidden INTEGER NOT NULL DEFAULT 0,
  created INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS products_brand ON products(brand_id);
-- كل منتج ليه نسخة أو أكتر (مقاس × لون) ولكل نسخة مخزون لوحدها
-- products.stock = مجموع مخزون النسخ (بيتحدث لوحده)
CREATE TABLE IF NOT EXISTS product_variants (
  id TEXT PRIMARY KEY,
  product_id TEXT NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  size TEXT NOT NULL DEFAULT '',
  color TEXT NOT NULL DEFAULT '',
  stock INTEGER NOT NULL DEFAULT 0 CHECK (stock >= 0),
  UNIQUE (product_id, size, color)
);
CREATE INDEX IF NOT EXISTS variants_product ON product_variants(product_id);
CREATE TABLE IF NOT EXISTS orders (
  id TEXT PRIMARY KEY,
  date INTEGER NOT NULL,
  customer TEXT NOT NULL,
  promo TEXT NOT NULL DEFAULT '',
  disc REAL NOT NULL DEFAULT 0,
  sub REAL NOT NULL,
  total REAL NOT NULL,
  token TEXT NOT NULL
);
-- كل طلب متقسم على البراندات: كل براند ليه حالة وشحن لوحده
CREATE TABLE IF NOT EXISTS order_brands (
  order_id TEXT NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  brand_id TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'new',
  ship REAL NOT NULL DEFAULT 0,
  PRIMARY KEY (order_id, brand_id)
);
CREATE INDEX IF NOT EXISTS order_brands_brand ON order_brands(brand_id);
CREATE TABLE IF NOT EXISTS order_items (
  order_id TEXT NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  product_id TEXT NOT NULL,
  brand_id TEXT NOT NULL,
  name TEXT NOT NULL,
  price REAL NOT NULL,
  qty INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS order_items_order ON order_items(order_id);
CREATE TABLE IF NOT EXISTS promos (code TEXT PRIMARY KEY, pct INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS sessions (
  token TEXT PRIMARY KEY,
  role TEXT NOT NULL,
  brand_id TEXT,
  expires INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS password_resets (
  token_hash TEXT PRIMARY KEY,
  brand_id TEXT NOT NULL REFERENCES brands(id) ON DELETE CASCADE,
  expires INTEGER NOT NULL
);
`);

/* ---------- ترقية داتابيز قديمة (من غير ما تضيع بياناتها) ---------- */
const cols = t => db.prepare(`PRAGMA table_info(${t})`).all().map(c => c.name);
for (const c of ['variant_id', 'size', 'color']) {
  if (!cols('order_items').includes(c)) db.exec(`ALTER TABLE order_items ADD COLUMN ${c} TEXT NOT NULL DEFAULT ''`);
}
db.prepare(`INSERT INTO product_variants (id, product_id, size, color, stock)
  SELECT 'v-' || lower(hex(randomblob(5))), p.id, '', '', p.stock FROM products p
  WHERE NOT EXISTS (SELECT 1 FROM product_variants v WHERE v.product_id = p.id)`).run();

/* ---------- أدوات ---------- */
const uid = p => p + '-' + crypto.randomBytes(5).toString('hex');
const hash = pass => bcrypt.hashSync(pass, 10);
const sha = s => crypto.createHash('sha256').update(s).digest('hex');

function getSettings() {
  const s = {};
  for (const r of db.prepare('SELECT key, value FROM settings').all()) s[r.key] = JSON.parse(r.value);
  return s;
}
const setSetting = db.prepare('INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value');
const putSetting = (k, v) => setSetting.run(k, JSON.stringify(v));

// ترتيب المقاسات: XS S M L XL ... وبعدين الأرقام من الصغير للكبير
const SIZE_ORDER = ['XXS', 'XS', 'S', 'M', 'L', 'XL', 'XXL', '2XL', 'XXXL', '3XL', '4XL', '5XL'];
function sizeRank(s) {
  const i = SIZE_ORDER.indexOf(String(s).toUpperCase());
  if (i >= 0) return i;
  const n = parseFloat(s);
  return Number.isFinite(n) ? 100 + n : 10000;
}

// الشحن لكل براند، ومجاني لو إجمالي الطلب عدّى الحد
function totals(items, s, pct = 0) {
  const per = {};
  for (const it of items) per[it.brandId] = (per[it.brandId] || 0) + it.price * it.qty;
  const sub = Object.values(per).reduce((a, b) => a + b, 0);
  const ship = {};
  for (const b of Object.keys(per)) ship[b] = sub >= s.freeOver ? 0 : s.shipping;
  const shipT = Object.values(ship).reduce((a, b) => a + b, 0);
  const disc = Math.round(sub * pct / 100);
  return { per, sub, ship, disc, total: sub - disc + shipT };
}

/* ---------- النسخ (مقاس × لون) ---------- */
const variantsOf = pid => db.prepare('SELECT * FROM product_variants WHERE product_id = ? ORDER BY rowid').all(pid);
const syncStock = pid => db.prepare('UPDATE products SET stock = (SELECT COALESCE(SUM(stock), 0) FROM product_variants WHERE product_id = ?) WHERE id = ?').run(pid, pid);

// بيحفظ النسخ: اللي موجود بيتحدّث (عشان السلال القديمة متبوظش)، والجديد بيتضاف، واللي اتشال بيتمسح
const setVariants = db.transaction((pid, list) => {
  const cur = variantsOf(pid), keep = new Set();
  for (const v of list) {
    const old = cur.find(c => c.size === v.size && c.color === v.color);
    if (old) { db.prepare('UPDATE product_variants SET stock = ? WHERE id = ?').run(v.stock, old.id); keep.add(old.id); }
    else { const id = uid('v'); db.prepare('INSERT INTO product_variants (id, product_id, size, color, stock) VALUES (?,?,?,?,?)').run(id, pid, v.size, v.color, v.stock); keep.add(id); }
  }
  for (const c of cur) if (!keep.has(c.id)) db.prepare('DELETE FROM product_variants WHERE id = ?').run(c.id);
  syncStock(pid);
});

/* ---------- الصفوف → شكل الواجهة ---------- */
const brandOut = (b, withEmail) => b && ({
  id: b.id, name: b.name, owner: b.owner, desc: b.descr, color: b.color, status: b.status, created: b.created,
  ...(withEmail ? { email: b.email } : {})
});
function productOut(p) {
  const variants = variantsOf(p.id).map(v => ({ id: v.id, size: v.size, color: v.color, stock: v.stock }));
  const sizes = [...new Set(variants.map(v => v.size).filter(Boolean))].sort((a, b) => sizeRank(a) - sizeRank(b));
  const colors = [...new Set(variants.map(v => v.color).filter(Boolean))];
  return {
    id: p.id, brandId: p.brand_id, name: p.name, price: p.price, old: p.old, cat: p.cat, stock: p.stock,
    desc: p.descr, img: p.img, hidden: !!p.hidden, created: p.created, variants, sizes, colors
  };
}
function orderOut(o, onlyBrand) {
  const bq = onlyBrand
    ? db.prepare('SELECT * FROM order_brands WHERE order_id = ? AND brand_id = ?').all(o.id, onlyBrand)
    : db.prepare('SELECT * FROM order_brands WHERE order_id = ?').all(o.id);
  const iq = db.prepare('SELECT * FROM order_items WHERE order_id = ?').all(o.id)
    .filter(i => !onlyBrand || i.brand_id === onlyBrand);
  const status = {}, ship = {};
  for (const r of bq) { status[r.brand_id] = r.status; ship[r.brand_id] = r.ship; }
  const out = {
    id: o.id, date: o.date, customer: JSON.parse(o.customer), status, ship,
    items: iq.map(i => ({ pid: i.product_id, vid: i.variant_id, brandId: i.brand_id, name: i.name, size: i.size, color: i.color, price: i.price, qty: i.qty }))
  };
  if (!onlyBrand) Object.assign(out, { promo: o.promo, disc: o.disc, sub: o.sub, total: o.total });
  return out;
}

/* ---------- إنشاء طلب (كله في transaction: يا يتسجل كله يا ميتسجلش) ---------- */
const createOrder = db.transaction((reqItems, customer, code, date) => {
  const s = getSettings();
  const merged = {};
  for (const it of reqItems) { const k = it.pid + '|' + it.vid; merged[k] = (merged[k] || 0) + it.qty; }
  const items = [];
  for (const [k, qty] of Object.entries(merged)) {
    const [pid, vid] = k.split('|');
    const p = db.prepare(`SELECT p.*, b.status AS bstatus FROM products p JOIN brands b ON b.id = p.brand_id WHERE p.id = ?`).get(pid);
    const v = db.prepare('SELECT * FROM product_variants WHERE id = ? AND product_id = ?').get(vid, pid);
    if (!p || !v || p.hidden || p.bstatus !== 'active' || !CATS.includes(p.cat)) throw httpError(409, 'في منتج في السلة مبقاش متاح، شيله وجرب تاني');
    const label = [v.size && 'مقاس ' + v.size, v.color].filter(Boolean).join(' · ');
    if (qty > v.stock) throw httpError(409, `الكمية المتاحة من "${p.name}"${label ? ' (' + label + ')' : ''} ${v.stock} بس`);
    items.push({ pid, vid, brandId: p.brand_id, name: p.name, size: v.size, color: v.color, price: p.price, qty });
  }
  if (!items.length) throw httpError(400, 'السلة فاضية');
  const promo = code ? db.prepare('SELECT * FROM promos WHERE code = ?').get(String(code).toUpperCase()) : null;
  const t = totals(items, s, promo ? promo.pct : 0);
  const seq = s.seq + 1;
  putSetting('seq', seq);
  const id = 'PZ-' + seq, token = crypto.randomBytes(16).toString('hex');
  db.prepare('INSERT INTO orders (id, date, customer, promo, disc, sub, total, token) VALUES (?,?,?,?,?,?,?,?)')
    .run(id, date || Date.now(), JSON.stringify(customer), promo ? promo.code : '', t.disc, t.sub, t.total, token);
  const ib = db.prepare('INSERT INTO order_brands (order_id, brand_id, status, ship) VALUES (?,?,?,?)');
  for (const b of Object.keys(t.per)) ib.run(id, b, 'new', t.ship[b]);
  const ii = db.prepare('INSERT INTO order_items (order_id, product_id, variant_id, brand_id, name, size, color, price, qty) VALUES (?,?,?,?,?,?,?,?,?)');
  const dec = db.prepare('UPDATE product_variants SET stock = stock - ? WHERE id = ?');
  for (const it of items) { ii.run(id, it.pid, it.vid, it.brandId, it.name, it.size, it.color, it.price, it.qty); dec.run(it.qty, it.vid); syncStock(it.pid); }
  return { id, token };
});

/* ---------- تغيير حالة جزء البراند في الطلب (الإلغاء بيرجّع المخزون) ---------- */
const setOrderStatus = db.transaction((orderId, brandId, status) => {
  if (!STATUSES.includes(status)) throw httpError(400, 'حالة مش معروفة');
  const row = db.prepare('SELECT status FROM order_brands WHERE order_id = ? AND brand_id = ?').get(orderId, brandId);
  if (!row) throw httpError(404, 'الطلب مش موجود');
  if (row.status === status) return false;
  const items = db.prepare('SELECT product_id, variant_id, qty, name FROM order_items WHERE order_id = ? AND brand_id = ?').all(orderId, brandId);
  if (status === 'cancel') {
    for (const i of items) {
      db.prepare('UPDATE product_variants SET stock = stock + ? WHERE id = ?').run(i.qty, i.variant_id);
      syncStock(i.product_id);
    }
  } else if (row.status === 'cancel') {
    for (const i of items) {
      const v = db.prepare('SELECT stock FROM product_variants WHERE id = ?').get(i.variant_id);
      if (v && v.stock < i.qty) throw httpError(409, `مفيش مخزون كفاية من "${i.name}" عشان ترجّع الطلب`);
      if (v) { db.prepare('UPDATE product_variants SET stock = stock - ? WHERE id = ?').run(i.qty, i.variant_id); syncStock(i.product_id); }
    }
  }
  db.prepare('UPDATE order_brands SET status = ? WHERE order_id = ? AND brand_id = ?').run(status, orderId, brandId);
  return true;
});

function httpError(status, message) { const e = new Error(message); e.status = status; return e; }

/* ---------- البداية: إعدادات أساسية ---------- */
const STORE_DEFAULT = { name: 'Plaza', email: '', phone: '', address: '', returnDays: 14 };
function baseSettings(adminPass, demo) {
  putSetting('commission', 10);
  putSetting('shipping', 40);
  putSetting('freeOver', 1500);
  putSetting('seq', 1000);
  putSetting('demo', demo);
  putSetting('store', STORE_DEFAULT);
  putSetting('adminHash', hash(adminPass));
}
const wipe = () => db.exec(`DELETE FROM order_items; DELETE FROM order_brands; DELETE FROM orders; DELETE FROM product_variants;
  DELETE FROM products; DELETE FROM password_resets; DELETE FROM brands; DELETE FROM promos; DELETE FROM settings; DELETE FROM sessions WHERE role = 'brand';`);

// داتابيز فاضية للإطلاق الحقيقي
const initEmpty = db.transaction(() => {
  wipe();
  let pass = process.env.ADMIN_PASSWORD;
  if (!pass) {
    pass = crypto.randomBytes(9).toString('base64url');
    console.log('\n==============================================');
    console.log('  كلمة سر الأدمن (احفظها، مش هتظهر تاني):  ' + pass);
    console.log('  غيّرها من لوحة الأدمن ← الإعدادات');
    console.log('==============================================\n');
  }
  baseSettings(pass, false);
});

/* ---------- البيانات التجريبية (DEMO=1) ---------- */
const seed = db.transaction(() => {
  wipe();
  const now = Date.now(), day = 864e5;
  baseSettings(process.env.ADMIN_PASSWORD || 'admin123', true);
  putSetting('store', { ...STORE_DEFAULT, email: 'support@plaza.eg', phone: '01000000000', address: 'القاهرة، مصر' });
  db.prepare('INSERT INTO promos (code, pct) VALUES (?, ?), (?, ?)').run('PLAZA10', 10, 'WELCOME', 15);

  const demoHash = hash('1234');
  const ib = db.prepare('INSERT INTO brands (id, name, owner, email, pass_hash, color, descr, status, created) VALUES (?,?,?,?,?,?,?,?,?)');
  [
    ['b-nile', 'نيل', 'ملابس قطن مصري 100% بتصميمات عصرية', '#1f6feb', 'nile@plaza.eg'],
    ['b-khatwa', 'خطوة', 'أحذية مريحة لكل يوم وكل مشوار', '#ff5a36', 'khatwa@plaza.eg'],
    ['b-lam3a', 'لمعة', 'شنط جلد وقماش بلمسة مختلفة', '#7a4cc2', 'lam3a@plaza.eg']
  ].forEach(([id, name, desc, color, email], i) => ib.run(id, name, 'صاحب ' + name, email, demoHash, color, desc, 'active', now - (40 - i) * day));
  ib.run('b-wardy', 'وردي', 'سارة', 'wardy@plaza.eg', demoHash, '#d14d72', 'فساتين وملابس حريمي', 'pending', now - day);

  const TOPS = ['S', 'M', 'L', 'XL'], PANTS = ['30', '32', '34', '36'], FEET = ['40', '41', '42', '43', '44'];
  // [براند، اسم، سعر، قبل الخصم، قسم، مقاسات، ألوان، وصف]
  const rows = [
    ['b-nile', 'تيشيرت قطن بيزك', 349, 449, 'clothes', TOPS, ['أبيض', 'أسود', 'كحلي'], 'تيشيرت قطن مصري ناعم، قصة مريحة ومناسب لكل يوم.'],
    ['b-nile', 'قميص كتان صيفي', 649, 0, 'clothes', TOPS, ['بيج', 'أبيض'], 'قميص كتان خفيف بيتنفس، مثالي للصيف.'],
    ['b-nile', 'هودي شتوي مبطن', 899, 1099, 'clothes', TOPS, ['رمادي', 'أسود'], 'هودي تقيل مبطن من جوه بفروة ناعمة.'],
    ['b-nile', 'بنطلون شينو', 749, 0, 'clothes', PANTS, ['بيج', 'كحلي'], 'بنطلون شينو قطن بقصة سليم فيت.'],
    ['b-nile', 'جاكيت جينز', 1199, 1399, 'clothes', TOPS, ['أزرق'], 'جاكيت جينز تقيل بغسلة فاتحة.'],
    ['b-khatwa', 'سنيكرز أبيض كلاسيك', 1299, 1599, 'shoes', FEET, ['أبيض'], 'سنيكرز جلد أبيض بنعل طبي مريح.'],
    ['b-khatwa', 'صندل جلد طبيعي', 549, 0, 'shoes', FEET, ['بني', 'أسود'], 'صندل جلد طبيعي متين وخفيف.'],
    ['b-khatwa', 'بوت شتوي', 1899, 0, 'shoes', FEET, ['بني'], 'بوت شتوي ضد المية بنعل مانع للانزلاق.'],
    ['b-khatwa', 'شبشب ميموري فوم', 249, 0, 'shoes', FEET, ['رمادي', 'كحلي'], 'شبشب بيتي بإسفنج ميموري فوم.'],
    ['b-khatwa', 'حذاء رياضي للجري', 1499, 1799, 'shoes', FEET, ['أسود', 'أحمر'], 'حذاء جري خفيف بنعل بيمتص الصدمات.'],
    ['b-lam3a', 'شنطة كروس جلد', 1150, 0, 'bags', [], ['بني', 'أسود'], 'شنطة كروس جلد طبيعي بحزام قابل للتعديل.'],
    ['b-lam3a', 'محفظة جلد', 390, 0, 'bags', [], ['أسود', 'بني'], 'محفظة جلد سليم بجيوب كروت.'],
    ['b-lam3a', 'توت باج قماش', 320, 0, 'bags', [], ['بيج'], 'شنطة قماش واسعة للشغل والبحر.'],
    ['b-lam3a', 'شنطة ظهر للابتوب', 890, 1050, 'bags', [], ['أسود', 'رمادي'], 'شنطة ظهر بجيب مبطن للابتوب 15 بوصة.'],
    ['b-lam3a', 'شنطة سفر صغيرة', 1650, 0, 'bags', [], [], 'شنطة سفر بعجل مقاس الكابينة.']
  ];
  const ip = db.prepare('INSERT INTO products (id, brand_id, name, price, old, cat, stock, descr, created) VALUES (?,?,?,?,?,?,?,?,?)');
  rows.forEach(([b, name, price, old, cat, sizes, colors, desc], i) => {
    const id = 'p-' + (i + 1);
    ip.run(id, b, name, price, old, cat, 0, desc, now - (30 - i) * day);
    const list = [];
    for (const size of sizes.length ? sizes : ['']) for (const color of colors.length ? colors : ['']) {
      list.push({ size, color, stock: (i * 7 + list.length * 3) % 9 + (i === 3 ? 0 : 2) });
    }
    setVariants(id, list);
  });

  // طلبات تجريبية عشان اللوحات متبقاش فاضية
  const people = [['أحمد علي', 'القاهرة'], ['منى حسن', 'الإسكندرية'], ['كريم سامي', 'الجيزة'], ['نور محمد', 'المنصورة'], ['يوسف عادل', 'طنطا'], ['هبة خالد', 'أسيوط'], ['عمر طارق', 'القاهرة']];
  const picks = [[1, 6, 11], [2, 12], [3, 7, 13], [5, 14], [10, 8, 15], [9], [6, 11]];
  const stats = ['done', 'shipped', 'prep', 'new'];
  picks.forEach((ids, i) => {
    const items = ids.map(n => {
      const v = variantsOf('p-' + n).find(x => x.stock > 0);
      return { pid: 'p-' + n, vid: v.id, qty: 1 };
    });
    const { id } = createOrder(items, { name: people[i][0], phone: '01000000' + (100 + i), email: '', city: people[i][1], area: '', address: 'عنوان تجريبي', pay: 'cod' }, '', now - (7 - i) * day + i * 3600e3);
    db.prepare('SELECT brand_id FROM order_brands WHERE order_id = ?').all(id)
      .forEach((r, j) => db.prepare('UPDATE order_brands SET status = ? WHERE order_id = ? AND brand_id = ?').run(stats[(i + j) % (i < 4 ? 4 : 2)], id, r.brand_id));
  });
});

if (!db.prepare("SELECT 1 FROM settings WHERE key = 'seq'").get()) {
  if (process.env.DEMO === '1' || process.argv.includes('--demo')) seed(); else initEmpty();
}

module.exports = {
  db, CATS, STATUSES, uid, hash, sha, bcrypt, getSettings, putSetting, totals, sizeRank, brandOut, productOut, orderOut,
  variantsOf, setVariants, createOrder, setOrderStatus, httpError, seed, initEmpty, STORE_DEFAULT
};

/* =========================================================
   Plaza — السيرفر (Express)
   تشغيل:  npm install  ثم  npm start
   الإعدادات في ملف .env (شوف .env.example)
   ========================================================= */
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
try { process.loadEnvFile(path.join(__dirname, '..', '.env')); } catch (e) { /* مفيش .env */ }

const express = require('express');
const {
  db, CATS, uid, hash, sha, bcrypt, getSettings, putSetting, brandOut, productOut, orderOut,
  setVariants, createOrder, setOrderStatus, httpError, seed, STORE_DEFAULT
} = require('./db');
const mail = require('./mail');

const PORT = process.env.PORT || 3000;
const PUBLIC = path.join(__dirname, '..', 'public');
const UPLOADS = process.env.UPLOADS_DIR || path.join(PUBLIC, 'uploads');
fs.mkdirSync(UPLOADS, { recursive: true });

const app = express();
app.disable('x-powered-by');
// لو السيرفر ورا Caddy أو Nginx على نفس الجهاز، عشان نعرف IP العميل الحقيقي
app.set('trust proxy', process.env.TRUST_PROXY || 'loopback');
app.use(express.json({ limit: '6mb' }));
app.use((req, res, next) => {
  res.set({ 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'same-origin', 'X-Frame-Options': 'SAMEORIGIN' });
  next();
});

/* ---------- أدوات ---------- */
// بيلف أي route عشان أي خطأ يرجع JSON برسالة عربي
const h = fn => (req, res) => {
  try {
    const out = fn(req, res);
    if (out !== undefined) res.json(out);
  } catch (e) {
    if (!e.status) console.error(e);
    res.status(e.status || 500).json({ error: e.status ? e.message : 'حصلت مشكلة في السيرفر، جرّب تاني' });
  }
};
const str = (v, min, max, msg) => {
  const s = String(v ?? '').trim();
  if (s.length < min || s.length > max) throw httpError(400, msg);
  return s;
};
const num = (v, min, max, msg) => {
  const n = Number(v);
  if (!Number.isFinite(n) || n < min || n > max) throw httpError(400, msg);
  return n;
};
const color = v => /^#[0-9a-f]{6}$/i.test(v || '') ? v : '#1f6feb';
const isEmail = e => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e);
const store = () => ({ ...STORE_DEFAULT, ...(getSettings().store || {}) });
const later = fn => setImmediate(() => { try { fn(); } catch (e) { console.error(e); } }); // الإيميلات متأخرش الرد

/* ---------- تسجيل الدخول (Token في الهيدر) ---------- */
const DAYS30 = 30 * 864e5;
function newSession(role, brandId) {
  const token = crypto.randomBytes(32).toString('hex');
  db.prepare('DELETE FROM sessions WHERE expires < ?').run(Date.now());
  db.prepare('INSERT INTO sessions (token, role, brand_id, expires) VALUES (?,?,?,?)').run(token, role, brandId || null, Date.now() + DAYS30);
  return token;
}
const tokenOf = req => (req.get('authorization') || '').replace(/^Bearer\s+/i, '');
function auth(role) {
  return (req, res, next) => {
    const s = db.prepare('SELECT * FROM sessions WHERE token = ? AND expires > ?').get(tokenOf(req), Date.now());
    if (!s || s.role !== role) return res.status(401).json({ error: 'لازم تسجل دخول تاني' });
    if (role === 'brand') {
      req.brand = db.prepare('SELECT * FROM brands WHERE id = ?').get(s.brand_id);
      if (!req.brand) return res.status(401).json({ error: 'البراند ده اتحذف' });
    }
    next();
  };
}
// حماية بسيطة من تكرار المحاولات (لكل IP ولكل نوع)
const tries = new Map();
function limit(max, minutes) {
  return (req, res, next) => {
    const k = req.ip + req.path, now = Date.now(), t = tries.get(k) || { n: 0, at: now };
    if (now - t.at > minutes * 60e3) { t.n = 0; t.at = now; }
    if (++t.n > max) return res.status(429).json({ error: 'محاولات كتير، استنى شوية وجرب تاني' });
    tries.set(k, t);
    next();
  };
}

/* ---------- الصور: بتوصل Data URL وبتتحفظ ملف في uploads ---------- */
function saveImage(dataUrl, pid) {
  const m = /^data:image\/(jpeg|png|webp);base64,([A-Za-z0-9+/=]+)$/.exec(dataUrl || '');
  if (!m) throw httpError(400, 'الصورة لازم تكون JPG أو PNG أو WEBP');
  const buf = Buffer.from(m[2], 'base64');
  if (buf.length > 3 * 1024 * 1024) throw httpError(400, 'الصورة أكبر من 3 ميجا');
  const name = `${pid}-${Date.now().toString(36)}.${m[1] === 'jpeg' ? 'jpg' : m[1]}`;
  fs.writeFileSync(path.join(UPLOADS, name), buf);
  return 'uploads/' + name;
}
function removeImage(img) {
  if (img && img.startsWith('uploads/')) fs.rm(path.join(UPLOADS, path.basename(img)), { force: true }, () => {});
}

/* =================== للعملاء (من غير تسجيل) =================== */
const publicSettings = () => {
  const s = getSettings();
  return { commission: s.commission, shipping: s.shipping, freeOver: s.freeOver, demo: !!s.demo, store: store() };
};

app.get('/api/public', h(() => ({
  brands: db.prepare("SELECT * FROM brands WHERE status = 'active' ORDER BY created").all().map(b => brandOut(b)),
  products: db.prepare(`SELECT p.* FROM products p JOIN brands b ON b.id = p.brand_id
    WHERE b.status = 'active' AND p.hidden = 0 AND p.cat IN (${CATS.map(() => '?').join(',')}) ORDER BY p.created DESC`).all(...CATS).map(productOut),
  settings: publicSettings()
})));

app.post('/api/promo', limit(30, 10), h(req => {
  const p = db.prepare('SELECT * FROM promos WHERE code = ?').get(String(req.body.code || '').trim().toUpperCase());
  if (!p) throw httpError(404, 'الكود ده مش شغال');
  return { code: p.code, pct: p.pct };
}));

app.post('/api/orders', limit(20, 10), h(req => {
  const b = req.body || {}, c = b.customer || {};
  if (!Array.isArray(b.items) || !b.items.length || b.items.length > 50) throw httpError(400, 'السلة فاضية');
  const items = b.items.map(i => ({ pid: String(i.pid), vid: String(i.vid), qty: Math.floor(num(i.qty, 1, 99, 'الكمية مش صحيحة')) }));
  const phone = String(c.phone || '').replace(/\s/g, '');
  if (!/^01[0125]\d{8}$/.test(phone)) throw httpError(400, 'رقم الموبايل لازم يكون 11 رقم ويبدأ بـ 01');
  const email = String(c.email || '').trim().toLowerCase();
  if (email && (!isEmail(email) || email.length > 120)) throw httpError(400, 'الإيميل مش صحيح');
  const customer = {
    name: str(c.name, 3, 60, 'اكتب اسمك بالكامل'),
    phone, email,
    city: str(c.city, 2, 40, 'اختار المحافظة'),
    area: str(c.area, 0, 60, 'اسم المنطقة طويل'),
    address: str(c.address, 5, 300, 'اكتب العنوان بالتفصيل'),
    pay: 'cod' // الدفع كاش عند الاستلام لحد ما تتربط بوابة دفع
  };
  const { id, token } = createOrder(items, customer, b.promo);
  const order = orderOut(db.prepare('SELECT * FROM orders WHERE id = ?').get(id));
  later(() => {
    const brands = Object.keys(order.status).map(bid => db.prepare('SELECT * FROM brands WHERE id = ?').get(bid)).filter(Boolean);
    brands.forEach(br => mail.newOrderBrand(br, order));
    mail.orderConfirm(order, brands.map(br => br.name));
  });
  return { order: { ...order, token } };
}));

// العميل بيتابع طلباته بالرقم + الكود السري اللي رجعله وقت الطلب
app.post('/api/orders/track', h(req => {
  const list = Array.isArray(req.body.orders) ? req.body.orders.slice(0, 50) : [];
  const brandInfo = db.prepare('SELECT id, name, color FROM brands WHERE id = ?');
  return {
    orders: list.map(x => db.prepare('SELECT * FROM orders WHERE id = ? AND token = ?').get(String(x.id), String(x.token)))
      .filter(Boolean)
      .map(o => {
        const out = orderOut(o), brands = {};
        for (const bid of Object.keys(out.status)) { const b = brandInfo.get(bid); if (b) brands[bid] = { name: b.name, color: b.color }; }
        return { ...out, brands };
      })
  };
}));

/* =================== أصحاب البراندات =================== */
app.post('/api/brand/register', limit(10, 60), h(req => {
  const b = req.body || {};
  const email = str(b.email, 5, 120, 'الإيميل مش صحيح').toLowerCase();
  if (!isEmail(email)) throw httpError(400, 'الإيميل مش صحيح');
  const name = str(b.name, 2, 30, 'اكتب اسم البراند');
  const pass = str(b.pass, 8, 100, 'كلمة السر 8 حروف على الأقل');
  if (db.prepare('SELECT 1 FROM brands WHERE email = ?').get(email)) throw httpError(409, 'الإيميل ده متسجل قبل كده');
  if (db.prepare('SELECT 1 FROM brands WHERE lower(name) = lower(?)').get(name)) throw httpError(409, 'في براند بنفس الاسم');
  const id = uid('b');
  db.prepare('INSERT INTO brands (id, name, owner, email, pass_hash, color, descr, status, created) VALUES (?,?,?,?,?,?,?,?,?)')
    .run(id, name, str(b.owner, 0, 60, 'الاسم طويل') || name, email, hash(pass), color(b.color), str(b.desc, 0, 80, 'النبذة طويلة') || 'براند جديد في Plaza', 'pending', Date.now());
  later(() => mail.newBrand(process.env.ADMIN_EMAIL || store().email, db.prepare('SELECT * FROM brands WHERE id = ?').get(id)));
  return { token: newSession('brand', id) };
}));

app.post('/api/brand/login', limit(10, 15), h(req => {
  const b = db.prepare('SELECT * FROM brands WHERE email = ?').get(String(req.body.email || '').trim());
  if (!b || !bcrypt.compareSync(String(req.body.pass || ''), b.pass_hash)) throw httpError(401, 'الإيميل أو كلمة السر غلط');
  return { token: newSession('brand', b.id) };
}));

// نسيت كلمة السر: بنبعت رابط على الإيميل (والرد واحد دايماً عشان محدش يعرف مين متسجل)
app.post('/api/brand/forgot', limit(5, 60), h(req => {
  const b = db.prepare('SELECT * FROM brands WHERE email = ?').get(String(req.body.email || '').trim());
  if (b) {
    const token = crypto.randomBytes(32).toString('hex');
    db.prepare('DELETE FROM password_resets WHERE brand_id = ? OR expires < ?').run(b.id, Date.now());
    db.prepare('INSERT INTO password_resets (token_hash, brand_id, expires) VALUES (?,?,?)').run(sha(token), b.id, Date.now() + 3600e3);
    later(() => mail.resetPassword(b, token));
  }
  return { ok: true };
}));

app.post('/api/brand/reset', limit(10, 60), h(req => {
  const r = db.prepare('SELECT * FROM password_resets WHERE token_hash = ? AND expires > ?').get(sha(String(req.body.token || '')), Date.now());
  if (!r) throw httpError(400, 'الرابط ده انتهى أو اتستخدم قبل كده، اطلب رابط جديد');
  const pass = str(req.body.pass, 8, 100, 'كلمة السر 8 حروف على الأقل');
  db.prepare('UPDATE brands SET pass_hash = ? WHERE id = ?').run(hash(pass), r.brand_id);
  db.prepare('DELETE FROM password_resets WHERE brand_id = ?').run(r.brand_id);
  db.prepare("DELETE FROM sessions WHERE role = 'brand' AND brand_id = ?").run(r.brand_id);
  return { token: newSession('brand', r.brand_id) };
}));

app.get('/api/brand/me', auth('brand'), h(req => {
  const b = req.brand;
  return {
    brand: brandOut(b, true),
    products: db.prepare('SELECT * FROM products WHERE brand_id = ? ORDER BY created DESC').all(b.id).map(productOut),
    orders: db.prepare('SELECT o.* FROM orders o JOIN order_brands ob ON ob.order_id = o.id WHERE ob.brand_id = ? ORDER BY o.date DESC').all(b.id).map(o => orderOut(o, b.id)),
    settings: publicSettings()
  };
}));

app.put('/api/brand/me', auth('brand'), h(req => {
  const b = req.body || {}, me = req.brand;
  const name = str(b.name ?? me.name, 2, 30, 'اكتب اسم البراند');
  if (db.prepare('SELECT 1 FROM brands WHERE lower(name) = lower(?) AND id != ?').get(name, me.id)) throw httpError(409, 'في براند بنفس الاسم');
  db.prepare('UPDATE brands SET name = ?, owner = ?, descr = ?, color = ? WHERE id = ?')
    .run(name, str(b.owner ?? me.owner, 0, 60, 'الاسم طويل'), str(b.desc ?? me.descr, 0, 80, 'النبذة طويلة'), color(b.color || me.color), me.id);
  if (b.pass) db.prepare('UPDATE brands SET pass_hash = ? WHERE id = ?').run(hash(str(b.pass, 8, 100, 'كلمة السر 8 حروف على الأقل')), me.id);
  return { ok: true };
}));

function productFields(b, cur = {}) {
  const price = num(b.price ?? cur.price, 0.01, 1e7, 'السعر لازم يكون أكبر من صفر');
  const old = num(b.old ?? cur.old ?? 0, 0, 1e7, 'السعر قبل الخصم مش صحيح');
  if (old && old <= price) throw httpError(400, 'السعر قبل الخصم لازم يكون أكبر من السعر الحالي');
  const cat = b.cat ?? cur.cat;
  if (!CATS.includes(cat)) throw httpError(400, 'اختار القسم');
  return {
    name: str(b.name ?? cur.name, 2, 60, 'اكتب اسم المنتج'), price, old, cat,
    descr: str(b.desc ?? cur.descr ?? '', 0, 600, 'الوصف طويل'),
    hidden: (b.hidden ?? !!cur.hidden) ? 1 : 0
  };
}
// المقاسات والألوان: [{size, color, stock}] — ولو مفيش، نسخة واحدة بالكمية
function parseVariants(b) {
  const list = Array.isArray(b.variants) ? b.variants : [];
  if (list.length > 200) throw httpError(400, 'عدد المقاسات والألوان كبير أوي');
  const out = [], seen = new Set();
  for (const v of list) {
    const size = str(v.size, 0, 12, 'اسم المقاس طويل'), col = str(v.color, 0, 20, 'اسم اللون طويل');
    const k = size + '|' + col;
    if (seen.has(k)) continue;
    seen.add(k);
    out.push({ size, color: col, stock: Math.floor(num(v.stock ?? 0, 0, 1e6, 'الكمية مش صحيحة')) });
  }
  if (!out.length) out.push({ size: '', color: '', stock: Math.floor(num(b.stock ?? 0, 0, 1e6, 'الكمية مش صحيحة')) });
  return out;
}

app.post('/api/brand/products', auth('brand'), h(req => {
  const f = productFields(req.body || {}), variants = parseVariants(req.body || {}), id = uid('p');
  const img = req.body.img && req.body.img.startsWith('data:') ? saveImage(req.body.img, id) : '';
  db.transaction(() => {
    db.prepare('INSERT INTO products (id, brand_id, name, price, old, cat, stock, descr, img, hidden, created) VALUES (?,?,?,?,?,?,?,?,?,?,?)')
      .run(id, req.brand.id, f.name, f.price, f.old, f.cat, 0, f.descr, img, f.hidden, Date.now());
    setVariants(id, variants);
  })();
  return { product: productOut(db.prepare('SELECT * FROM products WHERE id = ?').get(id)) };
}));

app.put('/api/brand/products/:id', auth('brand'), h(req => {
  const cur = db.prepare('SELECT * FROM products WHERE id = ? AND brand_id = ?').get(req.params.id, req.brand.id);
  if (!cur) throw httpError(404, 'المنتج مش موجود');
  const body = req.body || {}, f = productFields(body, cur);
  const variants = body.variants !== undefined || body.stock !== undefined ? parseVariants(body) : null;
  let img = cur.img;
  if (typeof body.img === 'string' && body.img !== cur.img) img = body.img.startsWith('data:') ? saveImage(body.img, cur.id) : '';
  db.transaction(() => {
    db.prepare('UPDATE products SET name = ?, price = ?, old = ?, cat = ?, descr = ?, img = ?, hidden = ? WHERE id = ?')
      .run(f.name, f.price, f.old, f.cat, f.descr, img, f.hidden, cur.id);
    if (variants) setVariants(cur.id, variants);
  })();
  if (img !== cur.img) removeImage(cur.img);
  return { product: productOut(db.prepare('SELECT * FROM products WHERE id = ?').get(cur.id)) };
}));

app.delete('/api/brand/products/:id', auth('brand'), h(req => {
  const cur = db.prepare('SELECT * FROM products WHERE id = ? AND brand_id = ?').get(req.params.id, req.brand.id);
  if (!cur) throw httpError(404, 'المنتج مش موجود');
  db.prepare('DELETE FROM products WHERE id = ?').run(cur.id);
  removeImage(cur.img);
  return { ok: true };
}));

const notifyStatus = (orderId, brand, status) => later(() =>
  mail.statusChanged(orderOut(db.prepare('SELECT * FROM orders WHERE id = ?').get(orderId)), brand, status));

app.put('/api/brand/orders/:id/status', auth('brand'), h(req => {
  const status = String(req.body.status);
  if (setOrderStatus(req.params.id, req.brand.id, status)) notifyStatus(req.params.id, req.brand, status);
  return { ok: true };
}));

/* =================== الأدمن =================== */
app.post('/api/admin/login', limit(10, 15), h(req => {
  if (!bcrypt.compareSync(String(req.body.pass || ''), getSettings().adminHash)) throw httpError(401, 'كلمة السر غلط');
  return { token: newSession('admin') };
}));

app.get('/api/admin/all', auth('admin'), h(() => {
  const s = getSettings();
  return {
    brands: db.prepare('SELECT * FROM brands ORDER BY created').all().map(b => brandOut(b, true)),
    products: db.prepare('SELECT * FROM products ORDER BY created DESC').all().map(productOut),
    orders: db.prepare('SELECT * FROM orders ORDER BY date DESC').all().map(o => orderOut(o)),
    settings: {
      ...publicSettings(),
      mail: mail.configured,
      promos: Object.fromEntries(db.prepare('SELECT code, pct FROM promos').all().map(p => [p.code, p.pct]))
    }
  };
}));

app.put('/api/admin/brands/:id', auth('admin'), h(req => {
  const st = String(req.body.status);
  if (!['active', 'pending', 'suspended'].includes(st)) throw httpError(400, 'حالة مش معروفة');
  const b = db.prepare('SELECT * FROM brands WHERE id = ?').get(req.params.id);
  if (!b) throw httpError(404, 'البراند مش موجود');
  db.prepare('UPDATE brands SET status = ? WHERE id = ?').run(st, b.id);
  if (st !== b.status) later(() => mail.brandStatus(b, st));
  return { ok: true };
}));

app.delete('/api/admin/brands/:id', auth('admin'), h(req => {
  const imgs = db.prepare('SELECT img FROM products WHERE brand_id = ?').all(req.params.id);
  if (!db.prepare('DELETE FROM brands WHERE id = ?').run(req.params.id).changes) throw httpError(404, 'البراند مش موجود');
  db.prepare('DELETE FROM sessions WHERE brand_id = ?').run(req.params.id);
  imgs.forEach(r => removeImage(r.img));
  return { ok: true };
}));

app.put('/api/admin/products/:id', auth('admin'), h(req => {
  if (!db.prepare('UPDATE products SET hidden = ? WHERE id = ?').run(req.body.hidden ? 1 : 0, req.params.id).changes) throw httpError(404, 'المنتج مش موجود');
  return { ok: true };
}));

app.delete('/api/admin/products/:id', auth('admin'), h(req => {
  const cur = db.prepare('SELECT img FROM products WHERE id = ?').get(req.params.id);
  if (!cur) throw httpError(404, 'المنتج مش موجود');
  db.prepare('DELETE FROM products WHERE id = ?').run(req.params.id);
  removeImage(cur.img);
  return { ok: true };
}));

app.post('/api/admin/orders/:id/cancel', auth('admin'), h(req => {
  const rows = db.prepare('SELECT brand_id FROM order_brands WHERE order_id = ?').all(req.params.id);
  if (!rows.length) throw httpError(404, 'الطلب مش موجود');
  const changed = db.transaction(() => rows.filter(r => setOrderStatus(req.params.id, r.brand_id, 'cancel')))();
  for (const r of changed) {
    const b = db.prepare('SELECT * FROM brands WHERE id = ?').get(r.brand_id);
    if (b) notifyStatus(req.params.id, b, 'cancel');
  }
  return { ok: true };
}));

app.put('/api/admin/settings', auth('admin'), h(req => {
  const b = req.body || {}, st = b.store || {};
  const email = str(st.email, 0, 120, 'الإيميل طويل');
  if (email && !isEmail(email)) throw httpError(400, 'إيميل الدعم مش صحيح');
  putSetting('commission', num(b.commission, 0, 100, 'العمولة من 0 لـ 100'));
  putSetting('shipping', num(b.shipping, 0, 1e5, 'مصاريف الشحن مش صحيحة'));
  putSetting('freeOver', num(b.freeOver, 0, 1e7, 'حد الشحن المجاني مش صحيح'));
  putSetting('store', {
    name: str(st.name, 1, 40, 'اكتب اسم المول') || 'Plaza',
    email, phone: str(st.phone, 0, 30, 'الرقم طويل'), address: str(st.address, 0, 150, 'العنوان طويل'),
    returnDays: Math.floor(num(st.returnDays ?? 14, 0, 90, 'أيام الاسترجاع من 0 لـ 90'))
  });
  if (b.adminPass) putSetting('adminHash', hash(str(b.adminPass, 10, 100, 'كلمة سر الأدمن 10 حروف على الأقل')));
  return { ok: true };
}));

app.post('/api/admin/promos', auth('admin'), h(req => {
  const code = String(req.body.code || '').trim().toUpperCase().replace(/\s/g, '');
  if (!/^[A-Z0-9_-]{2,20}$/.test(code)) throw httpError(400, 'الكود حروف إنجليزي وأرقام بس');
  const pct = Math.round(num(req.body.pct, 1, 90, 'نسبة الخصم من 1 لـ 90'));
  db.prepare('INSERT INTO promos (code, pct) VALUES (?, ?) ON CONFLICT(code) DO UPDATE SET pct = excluded.pct').run(code, pct);
  return { ok: true };
}));

app.delete('/api/admin/promos/:code', auth('admin'), h(req => {
  db.prepare('DELETE FROM promos WHERE code = ?').run(req.params.code);
  return { ok: true };
}));

// إعادة البيانات التجريبية: شغالة في وضع التجربة بس (DEMO=1)، عشان محدش يمسح المول الحقيقي بالغلط
app.post('/api/admin/reset', auth('admin'), h(() => {
  if (!getSettings().demo) throw httpError(403, 'الزرار ده شغال في وضع التجربة بس');
  seed();
  for (const f of fs.readdirSync(UPLOADS)) fs.rmSync(path.join(UPLOADS, f), { force: true });
  return { ok: true };
}));

app.post('/api/logout', h(req => { db.prepare('DELETE FROM sessions WHERE token = ?').run(tokenOf(req)); return { ok: true }; }));

app.use('/api', (req, res) => res.status(404).json({ error: 'الرابط ده مش موجود' }));
if (process.env.UPLOADS_DIR) app.use('/uploads', express.static(UPLOADS));
app.use(express.static(PUBLIC));

// أخطاء قراءة الطلب نفسه (JSON بايظ أو حجم كبير)
app.use((err, req, res, next) => res.status(err.status || 500).json({ error: err.type === 'entity.too.large' ? 'البيانات كبيرة أوي — جرّب صورة أصغر' : 'الطلب مش صحيح' }));

app.listen(PORT, () => {
  console.log(`Plaza شغال على http://localhost:${PORT}`);
  if (!mail.configured) console.log('الإيميلات مش متظبطة (SMTP_HOST فاضي) — هتظهر هنا في الكونسول بس');
});

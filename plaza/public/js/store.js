/* =========================================================
   Plaza — طبقة البيانات في المتصفح
   كل حاجة بتتقري وتتحفظ في السيرفر (server/index.js) عن طريق /api.
   السلة والمفضلة بس اللي فاضلين في المتصفح.
   ========================================================= */
(function () {
  const CART = 'plaza_cart_v1';
  const FAV = 'plaza_fav_v1';
  const MINE = 'plaza_my_orders_v2';
  // السلة القديمة (من غير مقاسات) مبقتش تنفع
  try { if (JSON.parse(localStorage.getItem('plaza_cart_v1') || '[]').some(i => !i.vid)) localStorage.removeItem('plaza_cart_v1'); } catch (e) { /* مفيش */ }
  const mem = {};
  const ls = {
    get(k) { try { return localStorage.getItem(k); } catch (e) { return k in mem ? mem[k] : null; } },
    set(k, v) { try { localStorage.setItem(k, v); } catch (e) { mem[k] = v; } },
    del(k) { try { localStorage.removeItem(k); } catch (e) { delete mem[k]; } }
  };
  const read = (k, d) => { try { return JSON.parse(ls.get(k)) ?? d; } catch (e) { return d; } };
  const write = (k, v) => ls.set(k, JSON.stringify(v));

  const CATS = [
    { id: 'clothes', name: 'ملابس' }, { id: 'shoes', name: 'أحذية' }, { id: 'bags', name: 'شنط' }
  ];
  const STATUS = { new: 'جديد', prep: 'قيد التجهيز', shipped: 'تم الشحن', done: 'تم التسليم', cancel: 'ملغي' };

  /* ---------- الاتصال بالسيرفر ---------- */
  let mode = 'shop';                       // shop | brand | admin
  const TOKEN = () => 'plaza_token_' + mode;
  let db = { brands: [], products: [], orders: [], settings: { shipping: 0, freeOver: 0, commission: 0, promos: {} }, me: null };

  async function api(method, url, body) {
    let r;
    try {
      r = await fetch('api' + url, {
        method,
        headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + (ls.get(TOKEN()) || '') },
        body: body === undefined ? undefined : JSON.stringify(body)
      });
    } catch (e) { throw new Error('مش قادرين نوصل للسيرفر — اتأكد إنه شغال'); }
    const data = await r.json().catch(() => ({}));
    if (r.status === 401 && mode !== 'shop' && !/login|register/.test(url)) { ls.del(TOKEN()); db.me = null; }
    if (!r.ok) { const e = new Error(data.error || 'حصلت مشكلة، جرّب تاني'); e.status = r.status; throw e; }
    return data;
  }

  async function refresh() {
    if (mode === 'shop' || !ls.get(TOKEN())) {
      const d = await api('GET', '/public');
      db = { ...d, orders: [], me: null };
      return;
    }
    if (mode === 'brand') {
      try {
        const d = await api('GET', '/brand/me');
        db = { brands: [d.brand], products: d.products, orders: d.orders, settings: d.settings, me: d.brand };
      } catch (e) { if (e.status === 401) return refresh(); throw e; }
    } else {
      try {
        const d = await api('GET', '/admin/all');
        db = { ...d, me: { admin: true } };
      } catch (e) { if (e.status === 401) return refresh(); throw e; }
    }
  }
  const after = async res => { await refresh(); return res; };

  // الشحن لكل براند، ومجاني لو إجمالي الطلب عدّى الحد (السيرفر بيحسبها تاني وقت الطلب)
  function totals(items, pct = 0) {
    const s = db.settings, per = {};
    items.forEach(it => { per[it.brandId] = (per[it.brandId] || 0) + it.price * it.qty; });
    const sub = Object.values(per).reduce((a, b) => a + b, 0);
    const ship = {};
    Object.keys(per).forEach(b => { ship[b] = sub >= s.freeOver ? 0 : s.shipping; });
    const shipT = Object.values(ship).reduce((a, b) => a + b, 0);
    const disc = Math.round(sub * pct / 100);
    return { per, sub, ship, shipT, disc, pct, total: sub - disc + shipT };
  }
  const brand = id => db.brands.find(b => b.id === id);

  // ألوان معروفة عشان نرسم دايرة اللون جنب اسمه
  const COLORS = { 'أسود': '#111111', 'أبيض': '#ffffff', 'رمادي': '#9aa0a6', 'كحلي': '#1d2b53', 'أزرق': '#2f6fd6', 'سماوي': '#7cc4f0',
    'أحمر': '#d62f2f', 'نبيتي': '#7b1e32', 'وردي': '#f08cb3', 'بنفسجي': '#7a4cc2', 'أخضر': '#2e8b57', 'زيتي': '#6b6b2e',
    'أصفر': '#f2c230', 'برتقالي': '#f28a30', 'بيج': '#d9c4a3', 'بني': '#7a4b2a', 'جملي': '#c19a6b', 'ذهبي': '#d4af37', 'فضي': '#c0c0c0' };
  const colorHex = name => COLORS[String(name).trim()] || '';
  const SIZE_ORDER = ['XXS', 'XS', 'S', 'M', 'L', 'XL', 'XXL', '2XL', 'XXXL', '3XL', '4XL', '5XL'];
  const sizeRank = s => { const i = SIZE_ORDER.indexOf(String(s).toUpperCase()); if (i >= 0) return i; const n = parseFloat(s); return Number.isFinite(n) ? 100 + n : 1e4; };

  /* ---------- صور المنتجات (لو مفيش صورة مرفوعة) ---------- */
  const ART = {
    clothes: 'M20.38 3.46 16 2a4 4 0 0 1-8 0L3.62 3.46a2 2 0 0 0-1.34 2.23l.58 3.47a1 1 0 0 0 .99.84H6v10c0 1.1.9 2 2 2h8a2 2 0 0 0 2-2V10h2.15a1 1 0 0 0 .99-.84l.58-3.47a2 2 0 0 0-1.34-2.23z',
    shoes: 'M2 17h15.5c2 0 4.5.6 4.5 2.5V20H2z M2 17V8.5l3.5 1 2 3 5 1.2c1.5.4 3.3 1.3 4.5 3.3 M9.5 13l1-2 M12 13.6l1-2',
    bags: 'M6 2 3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4z M3 6h18 M16 10a4 4 0 0 1-8 0',
    beauty: 'M9 2h6v4H9z M7 6h10v14a2 2 0 0 1-2 2H9a2 2 0 0 1-2-2z M10 12h4 M10 15h4',
    tech: 'M3 14h3a2 2 0 0 1 2 2v3a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-7a9 9 0 0 1 18 0v7a2 2 0 0 1-2 2h-1a2 2 0 0 1-2-2v-3a2 2 0 0 1 2-2h3',
    home: 'M20 9V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v3 M2 11v5a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-5a2 2 0 0 0-4 0v2H6v-2a2 2 0 0 0-4 0Z M4 18v2 M20 18v2',
    acc: 'M2 13a4 4 0 1 0 8 0a4 4 0 1 0-8 0 M14 13a4 4 0 1 0 8 0a4 4 0 1 0-8 0 M10 13c.7-1 3.3-1 4 0 M2 13 4 6 M22 13l-2-7'
  };
  const artCache = {};
  function art(p) {
    if (p.img) return p.img;
    const b = brand(p.brandId) || { color: '#888' };
    const k = p.id + b.color + p.cat;
    if (artCache[k]) return artCache[k];
    const n = [...p.id].reduce((a, c) => a + c.charCodeAt(0), 0);
    const ang = (n * 37) % 360, cx = 80 + (n % 5) * 60, cy = 80 + (n % 3) * 70;
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 400"><defs><linearGradient id="g" gradientTransform="rotate(${ang} .5 .5)"><stop offset="0" stop-color="${b.color}"/><stop offset="1" stop-color="${b.color}" stop-opacity=".55"/></linearGradient></defs><rect width="400" height="400" fill="#fff"/><rect width="400" height="400" fill="url(#g)"/><circle cx="${cx}" cy="${cy}" r="120" fill="#fff" opacity=".14"/><circle cx="${400 - cx}" cy="${400 - cy}" r="70" fill="#000" opacity=".07"/><g transform="translate(104 104) scale(8)" fill="none" stroke="#fff" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"><path d="${ART[p.cat] || ART.bags}"/></g></svg>`;
    return artCache[k] = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
  }

  /* ---------- أيقونات الواجهة ---------- */
  const IC = {
    search: '<circle cx="11" cy="11" r="7"/><path d="m21 21-4.3-4.3"/>',
    bag: '<path d="M6 7h12l1 13a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1z"/><path d="M9 7a3 3 0 0 1 6 0"/>',
    heart: '<path d="M19 14c1.5-1.5 3-3.2 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.8 0-3 .5-4.5 2-1.5-1.5-2.7-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4 3 5.5l7 7z"/>',
    box: '<path d="M21 8 12 3 3 8v8l9 5 9-5z"/><path d="m3 8 9 5 9-5M12 13v8"/>',
    x: '<path d="M18 6 6 18M6 6l12 12"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    minus: '<path d="M5 12h14"/>',
    trash: '<path d="M3 6h18M8 6V4h8v2M6 6l1 14h10l1-14"/>',
    filter: '<path d="M3 5h18M6 12h12M10 19h4"/>',
    store: '<path d="M3 9 5 4h14l2 5"/><path d="M3 9a3 3 0 0 0 6 0 3 3 0 0 0 6 0 3 3 0 0 0 6 0"/><path d="M5 12v8h14v-8M10 20v-5h4v5"/>',
    edit: '<path d="M12 20h9M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z"/>',
    check: '<path d="m5 12 5 5L20 7"/>',
    out: '<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9"/>',
    eye: '<path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
    tag: '<path d="M20.6 13.4 13.4 20.6a2 2 0 0 1-2.8 0L3 13V3h10l7.6 7.6a2 2 0 0 1 0 2.8z"/><circle cx="7.5" cy="7.5" r="1.5"/>'
  };
  const icon = (n, cls = '') => `<svg class="i ${cls}" viewBox="0 0 24 24" aria-hidden="true">${IC[n] || ''}</svg>`;

  /* ---------- أدوات ---------- */
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const fmt = n => Math.round(n).toLocaleString('ar-EG') + ' ج.م';
  const date = t => new Date(t).toLocaleDateString('ar-EG', { day: 'numeric', month: 'short', year: 'numeric' });
  const norm = s => String(s || '').toLowerCase().replace(/[\u064B-\u0652\u0640]/g, '').replace(/[أإآ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي');
  function toast(msg, kind = '') {
    let t = document.getElementById('toast');
    if (!t) { t = document.createElement('div'); t.id = 'toast'; t.setAttribute('role', 'status'); document.body.append(t); }
    const el = document.createElement('div');
    el.className = 'toast ' + kind; el.textContent = msg;
    t.append(el);
    setTimeout(() => el.classList.add('out'), 2400);
    setTimeout(() => el.remove(), 2800);
  }
  function resizeImage(file, max = 640) {
    return new Promise((res, rej) => {
      const r = new FileReader();
      r.onerror = rej;
      r.onload = () => {
        const im = new Image();
        im.onerror = rej;
        im.onload = () => {
          const s = Math.min(1, max / Math.max(im.width, im.height));
          const c = document.createElement('canvas');
          c.width = Math.round(im.width * s); c.height = Math.round(im.height * s);
          c.getContext('2d').drawImage(im, 0, 0, c.width, c.height);
          res(c.toDataURL('image/jpeg', 0.82));
        };
        im.src = r.result;
      };
      r.readAsDataURL(file);
    });
  }


  /* ---------- الواجهة العامة ---------- */
  window.Plaza = {
    COLORS, CATS, STATUS, esc, fmt, date, norm, toast, icon, art, resizeImage, ls,
    get db() { return db; },
    get me() { return db.me; },
    // لازم تتنادي مرة في أول الصفحة قبل أي رسم
    async init(m) { mode = m; await refresh(); },
    refresh,
    catName: id => (CATS.find(c => c.id === id) || {}).name || id,
    brand,
    product: id => db.products.find(p => p.id === id),
    visibleProducts: () => db.products.filter(p => !p.hidden && CATS.some(c => c.id === p.cat) && (brand(p.brandId) || {}).status === 'active'),
    activeBrands: () => db.brands.filter(b => b.status === 'active'),

    /* تسجيل الدخول */
    async login(data) {
      const d = await api('POST', mode === 'admin' ? '/admin/login' : '/brand/login', data);
      ls.set(TOKEN(), d.token); return after(d);
    },
    async register(data) {
      const d = await api('POST', '/brand/register', data);
      ls.set(TOKEN(), d.token); return after(d);
    },
    async forgot(email) { return api('POST', '/brand/forgot', { email }); },
    async resetPass(token, pass) {
      const d = await api('POST', '/brand/reset', { token, pass });
      ls.set(TOKEN(), d.token); return after(d);
    },
    async logout() {
      try { await api('POST', '/logout'); } catch (e) { /* مش مهم */ }
      ls.del(TOKEN()); return after();
    },

    /* البراند */
    async updateBrand(id, data) {
      return after(await (mode === 'admin' ? api('PUT', '/admin/brands/' + encodeURIComponent(id), data) : api('PUT', '/brand/me', data)));
    },
    async saveProduct(data) {
      const id = data.id && encodeURIComponent(data.id);
      if (mode === 'admin') return after(await api('PUT', '/admin/products/' + id, { hidden: data.hidden }));
      return after(await (id ? api('PUT', '/brand/products/' + id, data) : api('POST', '/brand/products', data)));
    },
    async deleteProduct(id) {
      return after(await api('DELETE', (mode === 'admin' ? '/admin/products/' : '/brand/products/') + encodeURIComponent(id)));
    },
    async setOrderStatus(oid, status) { return after(await api('PUT', '/brand/orders/' + encodeURIComponent(oid) + '/status', { status })); },

    /* الأدمن */
    async deleteBrand(id) { return after(await api('DELETE', '/admin/brands/' + encodeURIComponent(id))); },
    async cancelOrder(oid) { return after(await api('POST', '/admin/orders/' + encodeURIComponent(oid) + '/cancel')); },
    async saveSettings(data) { return after(await api('PUT', '/admin/settings', data)); },
    async addPromo(code, pct) { return after(await api('POST', '/admin/promos', { code, pct })); },
    async delPromo(code) { return after(await api('DELETE', '/admin/promos/' + encodeURIComponent(code))); },
    async reset() { const r = await api('POST', '/admin/reset'); ls.del(CART); return after(r); },

    /* المقاسات والألوان */
    variant: (p, vid) => (p.variants || []).find(v => v.id === vid),
    // المنتج محتاج اختيار مقاس أو لون قبل ما يتضاف؟
    needsChoice: p => (p.sizes || []).length > 0 || (p.colors || []).length > 0,
    defaultVariant: p => (p.variants || [])[0],
    variantLabel: v => v ? [v.size && 'مقاس ' + v.size, v.color].filter(Boolean).join(' · ') : '',
    colorHex,
    sizeRank,

    /* السلة (في المتصفح): كل سطر = منتج + نسخة (مقاس/لون) */
    cart: () => read(CART, []).filter(it => { const p = db.products.find(x => x.id === it.pid); return p && it.vid && p.variants.some(v => v.id === it.vid); }),
    setCart: c => write(CART, c),
    addToCart(pid, vid, qty = 1) {
      const p = this.product(pid), v = p && this.variant(p, vid); if (!v) return false;
      const c = this.cart(), it = c.find(x => x.pid === pid && x.vid === vid);
      const cur = it ? it.qty : 0;
      if (cur + qty > v.stock) { toast(v.stock ? 'الكمية المتاحة ' + v.stock + ' بس' : 'المقاس ده خلص', 'bad'); return false; }
      if (it) it.qty += qty; else c.push({ pid, vid, qty });
      this.setCart(c); return true;
    },
    setQty(key, qty) {
      const [pid, vid] = key.split('|');
      const v = this.variant(this.product(pid), vid);
      let c = this.cart();
      if (qty <= 0) c = c.filter(x => !(x.pid === pid && x.vid === vid));
      else { const it = c.find(x => x.pid === pid && x.vid === vid); if (it) it.qty = Math.min(qty, v.stock); }
      this.setCart(c);
    },
    cartItems() {
      return this.cart().map(it => {
        const p = this.product(it.pid), v = this.variant(p, it.vid);
        return { key: p.id + '|' + v.id, pid: p.id, vid: v.id, brandId: p.brandId, name: p.name, size: v.size, color: v.color, stock: v.stock, price: p.price, qty: it.qty, p };
      });
    },
    totals,
    async checkPromo(code) { return api('POST', '/promo', { code }); },
    async placeOrder(customer, promo) {
      const items = this.cart().map(({ pid, vid, qty }) => ({ pid, vid, qty }));
      const { order } = await api('POST', '/orders', { items, customer, promo });
      this.setCart([]);
      write(MINE, [{ id: order.id, token: order.token }, ...read(MINE, [])].slice(0, 50));
      await refresh();
      return order;
    },
    async myOrders() {
      const mine = read(MINE, []);
      if (!mine.length) return [];
      return (await api('POST', '/orders/track', { orders: mine })).orders;
    },
    orderStatus(o) {
      const v = Object.values(o.status);
      if (v.every(s => s === 'cancel')) return 'cancel';
      const live = v.filter(s => s !== 'cancel');
      if (live.every(s => s === 'done')) return 'done';
      if (live.every(s => s === 'shipped' || s === 'done')) return 'shipped';
      if (live.some(s => s !== 'new')) return 'prep';
      return 'new';
    },
    brandSales(bid) {
      let rev = 0, orders = 0, units = 0; const byP = {};
      db.orders.forEach(o => {
        if (!(bid in o.status) || o.status[bid] === 'cancel') return;
        orders++;
        o.items.filter(i => i.brandId === bid).forEach(i => { rev += i.price * i.qty; units += i.qty; byP[i.name] = (byP[i.name] || 0) + i.price * i.qty; });
      });
      return { rev, orders, units, byP };
    },

    /* المفضلة (في المتصفح) */
    favs: () => new Set(read(FAV, [])),
    toggleFav(id) { const f = this.favs(); f.has(id) ? f.delete(id) : f.add(id); write(FAV, [...f]); return f.has(id); },

    // بيحدّث البيانات من السيرفر لما ترجع للتاب وكل دقيقة
    live(cb) {
      let busy = false;
      const go = async () => {
        if (busy || document.hidden) return;
        busy = true;
        try { await refresh(); cb(); } catch (e) { /* هنجرب المرة الجاية */ } finally { busy = false; }
      };
      addEventListener('focus', go);
      document.addEventListener('visibilitychange', go);
      setInterval(go, 60e3);
    },
    // رسالة لو السيرفر مش شغال
    fail(e) {
      document.body.insertAdjacentHTML('afterbegin', `<div class="banner bad" style="border-radius:0;justify-content:center">${esc(e.message)}</div>`);
    }
  };
})();

/* يكتب عنوان العمود جوه كل خانة عشان الجداول تتقري على الموبايل */
new MutationObserver(() => {
  for (const c of document.querySelectorAll('.stack td:not([data-l])')) {
    let i = 0, p = c; while ((p = p.previousElementSibling)) i += p.colSpan;
    c.dataset.l = c.closest('table').rows[0].cells[i]?.textContent || '';
  }
}).observe(document, { childList: true, subtree: true });


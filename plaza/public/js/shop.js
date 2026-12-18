/* ============ Plaza — صفحة العميل ============ */
{
  const P = Plaza, esc = P.esc, I = P.icon, $ = s => document.querySelector(s);
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const DRAFT = 'plaza_checkout_draft';
  const st = { q: '', brand: 'all', cat: 'all', size: '', lo: 0, hi: 0, inStock: false, sale: false, fav: false, sort: 'new' };
  let PMAX = 1000, cartStep = 'cart', promo = '', promoPct = 0, lastOrder = null;

  /* ---------- أيقونات ثابتة ---------- */
  $('#favBtn').innerHTML = I('heart') + '<span class="badge" id="favCount" hidden></span>';
  $('#ordersBtn').innerHTML = I('box');
  $('#cartBtn').innerHTML = I('bag') + '<span>السلة</span><span class="badge" id="cartCount">0</span>';
  $('#filtersOpen').innerHTML = I('filter') + 'فلترة';
  $('#filtersClose').innerHTML = I('x');
  document.querySelectorAll('[data-close]').forEach(b => b.innerHTML = I('x'));

  /* ---------- البانر: مول مرسوم بدورين ---------- */
  function renderHero() {
    const bs = P.activeBrands(), ps = P.visibleProducts(), N = n => n.toLocaleString('ar-EG');
    $('#kicker').textContent = bs.length ? N(bs.length) + ' براند فاتحين دلوقتي' : 'المول بيستقبل أول البراندات';
    $('#stats').innerHTML = `<div><b>${N(bs.length)}</b><span>براند</span></div><div><b>${N(ps.length)}</b><span>منتج</span></div><div><b>سلة واحدة</b><span>لكل البراندات</span></div>`;
    const cats = P.CATS.map(c => [c, ps.filter(p => p.cat === c.id).length]).filter(x => x[1]).sort((a, b) => b[1] - a[1]).slice(0, 5);
    $('#quick').innerHTML = cats.map(([c, n]) => `<button data-hcat="${c.id}">${c.name} <small style="opacity:.6">${N(n)}</small></button>`).join('');

    const off = p => p.old > p.price ? Math.round((1 - p.price / p.old) * 100) : 0;
    const deal = ps.filter(p => p.stock > 0).sort((a, b) => off(b) - off(a))[0];
    const maxOff = deal ? off(deal) : 0;

    // نجوم وأنوار
    let svg = `<svg viewBox="0 0 640 420" role="img" aria-label="مول Plaza بواجهات محلات البراندات">
      <defs><filter id="bl" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="12"/></filter>
      <linearGradient id="gl" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff3c4"/><stop offset="1" stop-color="#ffc861"/></linearGradient></defs>`;
    for (let i = 0; i < 16; i++) svg += `<circle class="tw" style="animation-delay:${(i * .37) % 2}s" cx="${(i * 97 + 23) % 620 + 10}" cy="${(i * 53) % 80 + 10}" r="${i % 3 ? 1.4 : 2.2}" fill="#fff"/>`;
    // اللافتة
    svg += `<rect class="glow" x="222" y="34" width="196" height="62" rx="16" fill="#ff5a36" filter="url(#bl)"/>
      <path d="M290 90v22M350 90v22" stroke="#5a6690" stroke-width="4"/>
      <rect x="232" y="40" width="176" height="50" rx="12" fill="#ff5a36"/>
      <text x="320" y="75" text-anchor="middle" fill="#fff" font-size="28" font-weight="800" font-family="Cairo,sans-serif" letter-spacing="3">PLAZA</text>`;
    // المبنى
    svg += `<rect x="40" y="122" width="560" height="270" fill="#1f2945"/><rect x="30" y="108" width="580" height="16" rx="4" fill="#2e3a63"/>
      <rect x="40" y="246" width="560" height="10" fill="#2e3a63"/>`;
    const lc = ['#ffd84a', '#ff5a36', '#ffffff'];
    for (let x = 44, i = 0; x <= 596; x += 23, i++) svg += `<circle class="tw" style="animation-delay:${(i % 6) * .25}s" cx="${x}" cy="104" r="3.5" fill="${lc[i % 3]}"/>`;
    // النص: بانر الخصومات + المدخل
    svg += `<rect x="272" y="136" width="96" height="100" rx="8" fill="#ff5a36"/>
      <text x="320" y="176" text-anchor="middle" fill="#fff" font-size="17" font-weight="800" font-family="Cairo,sans-serif">${maxOff ? 'خصومات' : 'أهلاً بيك'}</text>
      <text x="320" y="204" text-anchor="middle" fill="#ffd84a" font-size="15" font-weight="800" font-family="Cairo,sans-serif">${maxOff ? 'لحد ' + N(maxOff) + '٪' : 'في Plaza'}</text>
      <rect x="258" y="266" width="124" height="12" rx="3" fill="#ff5a36"/>
      <rect x="272" y="280" width="96" height="112" fill="url(#gl)" opacity=".92"/>
      <path d="M320 280v112" stroke="#c98a2a" stroke-width="3"/><path d="M284 300l20-14M332 300l20-14" stroke="#fff" stroke-width="3" opacity=".6"/>`;

    // المحلات: 8 أماكن (4 فوق و4 تحت)، الفاضي بيعزم أصحاب البراندات
    const slots = [[52, 134, 104], [156, 134, 104], [390, 134, 104], [494, 134, 104], [52, 266, 126], [156, 266, 126], [390, 266, 126], [494, 266, 126]];
    slots.forEach(([x, y, h], i) => {
      const b = bs[i], w = 94;
      if (!b) {
        svg += `<a href="brand.html" class="empty-shop"><rect x="${x}" y="${y}" width="${w}" height="${h}" rx="4" fill="#151c33" stroke="rgb(255 255 255/.25)" stroke-dasharray="5 4"/>
          <text x="${x + w / 2}" y="${y + h / 2 - 4}" text-anchor="middle" fill="#fff" opacity=".6" font-size="12" font-family="Cairo,sans-serif">محل فاضي</text>
          <text x="${x + w / 2}" y="${y + h / 2 + 16}" text-anchor="middle" fill="#ff7a5c" font-size="12" font-weight="700" font-family="Cairo,sans-serif">افتح محلك</text></a>`;
        return;
      }
      const c = esc(b.color), fs = Math.min(14, (w - 18) / (b.name.length * .58));
      let aw = '';
      for (let k = 0; k < 6; k++) aw += `<rect x="${x + k * w / 6}" y="${y}" width="${w / 12}" height="14" fill="#fff" opacity=".85"/><path d="M${x + k * w / 6} ${y + 14}h${w / 6}l-${w / 12} 7z" fill="${k % 2 ? '#fff' : c}"/>`;
      svg += `<g><rect x="${x}" y="${y}" width="${w}" height="${h}" rx="4" fill="#f6f5f2"/>
        <rect x="${x}" y="${y}" width="${w}" height="14" fill="${c}"/>${aw}
        <rect x="${x + 6}" y="${y + 25}" width="${w - 12}" height="22" rx="5" fill="#fff" stroke="${c}" stroke-width="1.5"/>
        <text x="${x + w / 2}" y="${y + 41}" text-anchor="middle" fill="${c}" font-size="${fs.toFixed(1)}" font-weight="800" font-family="Cairo,sans-serif">${esc(b.name)}</text>
        <rect x="${x + 7}" y="${y + 53}" width="${w - 14}" height="${h - 59}" rx="4" fill="${c}" opacity=".22"/>
        <rect x="${x + 7}" y="${y + 53}" width="${w - 14}" height="${h - 59}" rx="4" fill="#fff3c4" opacity=".25"/>
        <rect x="${x + 16}" y="${y + h - 30}" width="16" height="22" rx="3" fill="${c}"/>
        <circle cx="${x + w / 2}" cy="${y + h - 20}" r="11" fill="${c}" opacity=".7"/>
        <rect x="${x + w - 34}" y="${y + h - 38}" width="16" height="30" rx="3" fill="${c}" opacity=".85"/></g>`;
    });
    // الأرض وأعمدة النور والشنط الطايرة
    svg += `<rect x="0" y="392" width="640" height="28" fill="#121a30"/>
      ${[0, 1, 2, 3, 4, 5, 6, 7].map(i => `<path d="M${i * 86 + 10} 420l26-28" stroke="#1f2945" stroke-width="2"/>`).join('')}
      ${[14, 626].map(x => `<rect x="${x - 2}" y="300" width="4" height="92" fill="#5a6690"/><circle class="glow" cx="${x}" cy="296" r="14" fill="#ffd84a" opacity=".35" filter="url(#bl)"/><circle cx="${x}" cy="296" r="6" fill="#ffe9a8"/>`).join('')}`;
    const bc = bs.length ? bs.map(b => b.color) : ['#ff5a36', '#ffd84a'];
    [[290, 0], [338, 2.3], [312, 4.6], [250, 1.2], [372, 3.5]].forEach(([x, dl], i) => {
      svg += `<g class="bagf" style="animation-delay:${dl}s"><path d="M${x} 372h22l-2 22h-18z" fill="${esc(bc[i % bc.length])}"/><path d="M${x + 6} 372a5 5 0 0 1 10 0" fill="none" stroke="#fff" stroke-width="2"/></g>`;
    });
    svg += '</svg>';

    // كروت طايرة فوق الرسمة
    const logos = bs.slice(0, 4).map(b => `<span style="background:${esc(b.color)}">${esc(b.name.slice(0, 1))}</span>`).join('');
    svg += `<button class="float-card cartc" id="heroCart">${logos ? `<span class="stackl">${logos}</span>` : `<span class="bagi">${I('bag')}</span>`}<span><b>كل البراندات</b><small>في سلة واحدة ودفع مرة واحدة</small></span></button>`;
    if (deal) svg += `<button class="float-card deal" data-open="${esc(deal.id)}"><img src="${esc(P.art(deal))}" alt=""><span><small>${maxOff ? 'أقوى عرض النهارده' : 'منتج مميز'}</small><b>${esc(deal.name)}</b><b style="color:var(--acc-ink)">${P.fmt(deal.price)} ${maxOff ? `<span class="off">-${N(maxOff)}٪</span>` : ''}</b></span></button>`;
    $('#mall').innerHTML = svg;
    $('#heroCart').onclick = () => $('#cartBtn').click();
  }

  /* ---------- البراندات ---------- */
  function renderBrands() {
    const bs = P.activeBrands(), ps = P.visibleProducts();
    $('#brandsNote').textContent = 'اضغط على براند تشوف منتجاته بس';
    $('#brands').innerHTML = `<button class="bcard all ${st.brand === 'all' ? 'on' : ''}" data-brand="all"><span class="blogo">${I('store')}</span><span><b>كل البراندات</b><small>${ps.length.toLocaleString('ar-EG')} منتج</small></span></button>` +
      bs.map(b => `<button class="bcard ${st.brand === b.id ? 'on' : ''}" data-brand="${esc(b.id)}"><span class="blogo" style="--c:${esc(b.color)}">${esc(b.name.slice(0, 1))}</span><span><b>${esc(b.name)}</b><small>${ps.filter(p => p.brandId === b.id).length.toLocaleString('ar-EG')} منتج</small></span></button>`).join('');
  }

  /* ---------- الأقسام والسعر ---------- */
  function renderSizes() {
    const ps = P.visibleProducts().filter(p => st.cat === 'all' || p.cat === st.cat);
    const all = [...new Set(ps.flatMap(p => p.variants.filter(v => v.stock > 0 && v.size).map(v => v.size)))].sort((a, b) => P.sizeRank(a) - P.sizeRank(b));
    if (st.size && !all.includes(st.size)) st.size = '';
    $('#sizeBox').hidden = !all.length;
    $('#sizes').innerHTML = all.map(z => `<button class="chip ${st.size === z ? 'on' : ''}" data-size="${esc(z)}">${esc(z)}</button>`).join('');
  }
  function renderCats() {
    $('#cats').innerHTML = [{ id: 'all', name: 'الكل' }, ...P.CATS].map(c => `<button class="chip ${st.cat === c.id ? 'on' : ''}" data-cat="${c.id}">${c.name}</button>`).join('');
  }
  function setupPrice(keep) {
    const ps = P.visibleProducts();
    PMAX = Math.max(100, Math.ceil(Math.max(0, ...ps.map(p => p.price)) / 100) * 100);
    if (!keep) { st.lo = 0; st.hi = PMAX; }
    st.hi = Math.min(st.hi || PMAX, PMAX);
    for (const id of ['#pmin', '#pmax']) Object.assign($(id), { min: 0, max: PMAX, step: 10 });
    const steps = [[0, 500], [500, 1000], [1000, 2000], [2000, PMAX]].filter(([a]) => a < PMAX);
    $('#presets').innerHTML = steps.map(([a, b]) => `<button class="chip" data-pre="${a},${b}">${a ? (b >= PMAX ? 'أكتر من ' + a.toLocaleString('ar-EG') : a.toLocaleString('ar-EG') + '–' + b.toLocaleString('ar-EG')) : 'أقل من ' + b.toLocaleString('ar-EG')}</button>`).join('');
    syncPrice();
  }
  function syncPrice() {
    $('#pmin').value = st.lo; $('#pmax').value = st.hi;
    $('#pminN').value = st.lo; $('#pmaxN').value = st.hi;
    const a = st.lo / PMAX * 100, b = st.hi / PMAX * 100;
    Object.assign($('#pfill').style, { insetInlineStart: a + '%', width: (b - a) + '%' });
    $('#priceLbl').textContent = P.fmt(st.lo) + ' – ' + P.fmt(st.hi);
    document.querySelectorAll('[data-pre]').forEach(c => c.classList.toggle('on', c.dataset.pre === st.lo + ',' + st.hi));
  }

  /* ---------- المنتجات ---------- */
  function list() {
    const q = P.norm(st.q).trim(), favs = P.favs();
    const ps = P.visibleProducts().filter(p => {
      const b = P.brand(p.brandId);
      if (st.brand !== 'all' && p.brandId !== st.brand) return false;
      if (st.cat !== 'all' && p.cat !== st.cat) return false;
      if (p.price < st.lo || p.price > st.hi) return false;
      if (st.inStock && p.stock <= 0) return false;
      if (st.size && !p.variants.some(v => v.size === st.size && v.stock > 0)) return false;
      if (st.sale && !(p.old > p.price)) return false;
      if (st.fav && !favs.has(p.id)) return false;
      if (q && !q.split(/\s+/).every(w => P.norm([p.name, b.name, P.catName(p.cat), p.desc].join(' ')).includes(w))) return false;
      return true;
    });
    const off = p => p.old > p.price ? (p.old - p.price) / p.old : 0;
    const by = { new: (a, b) => b.created - a.created, low: (a, b) => a.price - b.price, high: (a, b) => b.price - a.price, sale: (a, b) => off(b) - off(a), name: (a, b) => a.name.localeCompare(b.name, 'ar') };
    return ps.sort(by[st.sort]);
  }
  // الألوان كدواير صغيرة + المقاسات المتاحة
  function meta(p) {
    const sizes = p.sizes.filter(sz => p.variants.some(v => v.size === sz && v.stock > 0));
    if (!p.colors.length && !sizes.length) return '';
    return `<div class="pmeta">${p.colors.slice(0, 5).map(c => `<i class="sw" style="--c:${esc(P.colorHex(c) || '#ccc')}" title="${esc(c)}"></i>`).join('')}${p.colors.length > 5 ? `<small>+${(p.colors.length - 5).toLocaleString('ar-EG')}</small>` : ''}
      ${sizes.length ? `<small>${esc(sizes.length > 4 ? sizes[0] + ' – ' + sizes[sizes.length - 1] : sizes.join(' · '))}</small>` : ''}</div>`;
  }
  function card(p, favs) {
    const b = P.brand(p.brandId), out = p.stock <= 0;
    const pct = p.old > p.price ? Math.round((1 - p.price / p.old) * 100) : 0;
    return `<article class="card">
      <button class="fav ${favs.has(p.id) ? 'on' : ''}" data-fav="${esc(p.id)}" aria-label="أضف للمفضلة">${I('heart')}</button>
      ${pct ? `<span class="sale">-${pct.toLocaleString('ar-EG')}٪</span>` : ''}
      <button class="thumb" data-open="${esc(p.id)}" aria-label="${esc(p.name)}"><img src="${esc(P.art(p))}" alt="" loading="lazy"></button>
      <div class="body">
        <button class="bname" style="--c:${esc(b.color)}" data-brand="${esc(b.id)}">${esc(b.name)}</button>
        <h3>${esc(p.name)}</h3>
        ${meta(p)}
        <div class="price"><b>${P.fmt(p.price)}</b>${pct ? `<s>${P.fmt(p.old)}</s>` : ''}</div>
        ${out ? '<span class="stock out">نفدت الكمية</span>' : p.stock <= 5 ? `<span class="stock">باقي ${p.stock.toLocaleString('ar-EG')} بس</span>` : ''}
        ${out ? '<button class="btn sm add" disabled>غير متاح</button>'
          : P.needsChoice(p) ? `<button class="btn sm add" data-open="${esc(p.id)}">${p.sizes.length ? 'اختار المقاس' : 'اختار اللون'}</button>`
          : `<button class="btn sm add" data-add="${esc(p.id)}">${I('plus')}أضف للسلة</button>`}
      </div></article>`;
  }
  function renderGrid() {
    const ps = list(), favs = P.favs();
    $('#resultInfo').textContent = ps.length.toLocaleString('ar-EG') + ' منتج';
    $('#grid').innerHTML = ps.length ? ps.map(p => card(p, favs)).join('') :
      `<div class="empty-state">${I('search')}<p><b>مفيش منتجات بالمواصفات دي</b></p><p>جرّب توسّع نطاق السعر أو تمسح الفلاتر.</p><br><button class="btn" data-reset>مسح الفلاتر</button></div>`;
    // الفلاتر المفعّلة
    const ch = [];
    if (st.q) ch.push(['q', '«' + st.q + '»']);
    if (st.brand !== 'all') ch.push(['brand', P.brand(st.brand)?.name]);
    if (st.cat !== 'all') ch.push(['cat', P.catName(st.cat)]);
    if (st.size) ch.push(['size', 'مقاس ' + st.size]);
    if (st.lo > 0 || st.hi < PMAX) ch.push(['price', P.fmt(st.lo) + ' – ' + P.fmt(st.hi)]);
    if (st.inStock) ch.push(['inStock', 'المتاح']);
    if (st.sale) ch.push(['sale', 'عليه خصم']);
    if (st.fav) ch.push(['fav', 'المفضلة']);
    $('#activeChips').innerHTML = ch.map(([k, t]) => `<button class="chip on" data-clear="${k}">${esc(t)}<span class="x">✕</span></button>`).join('');
  }
  function renderCounts() {
    const n = P.cart().reduce((a, b) => a + b.qty, 0), f = P.favs().size;
    $('#cartCount').textContent = n.toLocaleString('ar-EG');
    const fc = $('#favCount'); fc.hidden = !f; fc.textContent = f.toLocaleString('ar-EG');
  }
  function renderAll(keepPrice = true) {
    renderHero(); renderBrands(); renderCats(); renderSizes(); setupPrice(keepPrice); renderGrid(); renderCounts();
    if ($('#cart').classList.contains('open')) renderCart();
    if ($('#orders').classList.contains('open')) renderOrders();
  }

  /* ---------- البحث + الاقتراحات ---------- */
  let sIdx = -1;
  function renderSuggest() {
    const box = $('#suggest'), q = P.norm(st.q).trim();
    if (!q) { box.hidden = true; return; }
    const bs = P.activeBrands().filter(b => P.norm(b.name + ' ' + b.desc).includes(q)).slice(0, 4);
    const ps = P.visibleProducts().filter(p => P.norm(p.name + ' ' + P.brand(p.brandId).name).includes(q)).slice(0, 5);
    box.innerHTML = (bs.length ? '<h4>براندات</h4>' + bs.map(b => `<button data-sb="${esc(b.id)}"><span class="blogo" style="--c:${esc(b.color)}">${esc(b.name.slice(0, 1))}</span><span><b>${esc(b.name)}</b><br><small class="muted">${esc(b.desc)}</small></span></button>`).join('') : '') +
      (ps.length ? '<h4>منتجات</h4>' + ps.map(p => `<button data-sp="${esc(p.id)}"><img src="${esc(P.art(p))}" alt=""><span><b>${esc(p.name)}</b><br><small class="muted">${esc(P.brand(p.brandId).name)} · ${P.fmt(p.price)}</small></span></button>`).join('') : '') ||
      '<div class="empty">مفيش نتايج لـ «' + esc(st.q) + '»</div>';
    box.hidden = false; sIdx = -1;
  }
  let qT;
  $('#q').addEventListener('input', e => {
    st.q = e.target.value; renderSuggest();
    clearTimeout(qT); qT = setTimeout(renderGrid, 150);
  });
  $('#q').addEventListener('keydown', e => {
    const items = [...document.querySelectorAll('#suggest button')];
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault(); if (!items.length) return;
      sIdx = (sIdx + (e.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length;
      items.forEach((b, i) => b.classList.toggle('on', i === sIdx));
    } else if (e.key === 'Enter') {
      if (sIdx >= 0) items[sIdx].click(); else { $('#suggest').hidden = true; $('#shop').scrollIntoView({ behavior: 'smooth' }); }
    } else if (e.key === 'Escape') $('#suggest').hidden = true;
  });
  $('#q').addEventListener('focus', renderSuggest);
  document.addEventListener('click', e => { if (!e.target.closest('.search')) $('#suggest').hidden = true; });
  $('#suggest').addEventListener('click', e => {
    const b = e.target.closest('[data-sb]'), p = e.target.closest('[data-sp]');
    if (b) { st.q = ''; $('#q').value = ''; setBrand(b.dataset.sb); }
    if (p) openProduct(p.dataset.sp);
    $('#suggest').hidden = true;
  });

  function setBrand(id) { st.brand = id; renderBrands(); renderGrid(); $('#shop').scrollIntoView({ behavior: reduce ? 'auto' : 'smooth' }); }

  /* ---------- أنيميشن "طيران" المنتج للسلة ---------- */
  function bumpCart() {
    const c = $('#cartBtn'), n = $('#cartCount');
    c.classList.remove('bump'); n.classList.remove('pop'); void c.offsetWidth;
    c.classList.add('bump'); n.classList.add('pop');
  }
  function fly(img) {
    renderCounts();
    if (!img || reduce) { bumpCart(); return; }
    const a = img.getBoundingClientRect(), t = $('#cartBtn').getBoundingClientRect();
    const c = img.cloneNode();
    c.className = 'fly';
    Object.assign(c.style, { left: a.left + 'px', top: a.top + 'px', width: a.width + 'px', height: a.height + 'px' });
    document.body.append(c);
    const dx = t.left + t.width / 2 - (a.left + a.width / 2), dy = t.top + t.height / 2 - (a.top + a.height / 2);
    c.animate([
      { transform: 'translate(0,0) scale(1)', opacity: 1 },
      { transform: `translate(${dx * .5}px,${dy * .5 - 80}px) scale(.55) rotate(-12deg)`, opacity: 1, offset: .45 },
      { transform: `translate(${dx}px,${dy}px) scale(.1) rotate(10deg)`, opacity: .3 }
    ], { duration: 800, easing: 'cubic-bezier(.45,0,.55,1)' }).onfinish = () => { c.remove(); bumpCart(); };
  }
  function add(pid, vid, qty, img, btn) {
    if (!P.addToCart(pid, vid, qty)) return;
    fly(img);
    if (btn) { const h = btn.innerHTML; btn.classList.add('done'); btn.innerHTML = I('check') + 'اتضاف'; setTimeout(() => { btn.classList.remove('done'); btn.innerHTML = h; }, 1200); }
    if ($('#cart').classList.contains('open')) renderCart();
  }

  /* ---------- نافذة المنتج ---------- */
  let sel = null; // اختيارات نافذة المنتج: {pid, size, color, qty}
  const fits = (p, size, color) => p.variants.some(v => (size == null || v.size === size) && (color == null || v.color === color) && v.stock > 0);
  const chosen = p => p.variants.find(v => v.size === sel.size && v.color === sel.color);
  function openProduct(id) {
    const p = P.product(id); if (!p) return;
    sel = { pid: id, size: '', color: '', qty: 1 };
    if (p.colors.length === 1) sel.color = p.colors[0];
    if (p.sizes.length === 1) sel.size = p.sizes[0];
    drawProduct();
    $('#modal').classList.add('on'); $('#scrim').classList.add('on');
    $('#modalBox').querySelector('.opt:not(.na),[data-madd]')?.focus();
  }
  function drawProduct() {
    const p = P.product(sel.pid); if (!p) return closeAll();
    const b = P.brand(p.brandId), pct = p.old > p.price ? Math.round((1 - p.price / p.old) * 100) : 0;
    const v = chosen(p), need = [p.sizes.length && !sel.size && 'المقاس', p.colors.length && !sel.color && 'اللون'].filter(Boolean);
    if (v) sel.qty = Math.max(1, Math.min(sel.qty, v.stock || 1));
    const stockLine = p.stock <= 0 ? '<p class="stock out">نفدت الكمية</p>'
      : need.length ? `<p class="muted">اختار ${need.join(' و')}</p>`
      : v && v.stock > 0 ? `<p class="${v.stock <= 5 ? 'stock' : 'muted'}">${v.stock <= 5 ? 'باقي ' + v.stock.toLocaleString('ar-EG') + ' بس' : 'متاح'}</p>`
      : '<p class="stock out">الاختيار ده خلص، جرّب مقاس أو لون تاني</p>';
    $('#modalBox').innerHTML = `<button class="icon-btn close" data-mclose aria-label="قفل">${I('x')}</button>
      <div class="pview"><img src="${esc(P.art(p))}" alt="${esc(p.name)}" id="mImg">
      <div class="info">
        <button class="bname" style="--c:${esc(b.color)};font-size:15px" data-brand="${esc(b.id)}">${esc(b.name)} ←</button>
        <h2>${esc(p.name)}</h2>
        <span class="muted">${esc(P.catName(p.cat))}</span>
        <div class="price"><b>${P.fmt(p.price)}</b>${pct ? `<s>${P.fmt(p.old)}</s><span class="pill new">وفّر ${pct.toLocaleString('ar-EG')}٪</span>` : ''}</div>
        <p>${esc(p.desc || '')}</p>
        ${p.colors.length ? `<div><b class="olbl">اللون${sel.color ? ': <span>' + esc(sel.color) + '</span>' : ''}</b><div class="opts">${p.colors.map(c =>
          `<button class="opt ${sel.color === c ? 'on' : ''} ${fits(p, sel.size || null, c) ? '' : 'na'}" data-pc="${esc(c)}" aria-pressed="${sel.color === c}"><i class="sw" style="--c:${esc(P.colorHex(c) || '#ccc')}"></i>${esc(c)}</button>`).join('')}</div></div>` : ''}
        ${p.sizes.length ? `<div><b class="olbl">المقاس${sel.size ? ': <span>' + esc(sel.size) + '</span>' : ''}</b><div class="opts">${p.sizes.map(sz =>
          `<button class="opt ${sel.size === sz ? 'on' : ''} ${fits(p, sz, sel.color || null) ? '' : 'na'}" data-ps="${esc(sz)}" aria-pressed="${sel.size === sz}">${esc(sz)}</button>`).join('')}</div></div>` : ''}
        ${stockLine}
        <div style="display:flex;gap:10px;align-items:center;flex-wrap:wrap;margin-top:auto">
          <span class="qty"><button data-mq="-1" aria-label="أقل">${I('minus')}</button><span id="mQty">${sel.qty.toLocaleString('ar-EG')}</span><button data-mq="1" aria-label="أكتر">${I('plus')}</button></span>
          <button class="btn" style="flex:1" data-madd="${esc(p.id)}" ${v && v.stock > 0 ? '' : 'disabled'}>${I('bag')}${need.length ? 'اختار ' + need[0] : 'أضف للسلة'}</button>
          <button class="icon-btn fav ${P.favs().has(p.id) ? 'on' : ''}" style="position:static;background:var(--soft)" data-fav="${esc(p.id)}" aria-label="مفضلة">${I('heart')}</button>
        </div>
      </div></div>`;
  }
  function closeAll() {
    $('#modal').classList.remove('on'); $('#scrim').classList.remove('on');
    document.querySelectorAll('.drawer.open,.filters.open').forEach(d => d.classList.remove('open'));
  }

  /* ---------- السلة ---------- */
  function openDrawer(id) { closeAll(); $('#' + id).classList.add('open'); $('#scrim').classList.add('on'); }
  function renderCart() {
    const items = P.cartItems(), body = $('#cartBody'), foot = $('#cartFoot'), s = P.db.settings;
    $('#cartTitle').innerHTML = I('bag') + (cartStep === 'checkout' ? 'إتمام الطلب' : cartStep === 'done' ? 'تم الطلب' : 'السلة');
    if (cartStep === 'done' && lastOrder) {
      body.innerHTML = `<div class="done-box"><div class="ring">${I('check')}</div><h2>طلبك وصل!</h2><p class="muted" style="margin:8px 0 16px">رقم الطلب <b>${esc(lastOrder.id)}</b> — كل براند هيجهّز الجزء بتاعه ويشحنه.</p>
        ${Object.keys(lastOrder.status).map(bid => { const b = P.brand(bid); return `<div class="bgroup" style="--c:${esc(b?.color || '#888')};text-align:start"><h4><span class="blogo" style="--c:${esc(b?.color)}">${esc(b?.name.slice(0, 1))}</span>${esc(b?.name)}</h4><span class="pill new">${P.STATUS.new}</span></div>`; }).join('')}
        <div class="sum"><div class="tot"><span>الإجمالي</span><span>${P.fmt(lastOrder.total)}</span></div></div></div>`;
      foot.innerHTML = `<button class="btn block" data-cont>كمّل تسوق</button><button class="btn ghost block" data-myorders>تابع طلباتي</button>`;
      return;
    }
    if (!items.length) {
      cartStep = 'cart';
      body.innerHTML = `<div class="cart-empty">${I('bag')}<h3>السلة فاضية</h3><p>ابدأ اختار من البراندات وهتلاقي حاجتك هنا.</p></div>`;
      foot.innerHTML = `<button class="btn block" data-cont>تسوق دلوقتي</button>`;
      return;
    }
    const t = P.totals(items, promoPct);
    const groups = {};
    items.forEach(it => (groups[it.brandId] ||= []).push(it));
    const sumHtml = `<div class="sum">
      <div><span>المنتجات (${items.reduce((a, b) => a + b.qty, 0).toLocaleString('ar-EG')})</span><span>${P.fmt(t.sub)}</span></div>
      ${t.disc ? `<div class="ok"><span>خصم ${esc(promo.toUpperCase())} (${t.pct}٪)</span><span>- ${P.fmt(t.disc)}</span></div>` : ''}
      <div><span>الشحن (${Object.keys(groups).length.toLocaleString('ar-EG')} براند)</span><span class="${t.shipT ? '' : 'ok'}">${t.shipT ? P.fmt(t.shipT) : 'مجاني'}</span></div>
      <div class="tot"><span>الإجمالي</span><span>${P.fmt(t.total)}</span></div></div>`;

    if (cartStep === 'checkout') {
      const d = (() => { try { return JSON.parse(P.ls.get(DRAFT)) || {}; } catch (e) { return {}; } })();
      body.innerHTML = `<form class="form" id="coForm" novalidate>
        <label>الاسم بالكامل<input id="coName" required value="${esc(d.coName || '')}" autocomplete="name"></label>
        <label>رقم الموبايل<input id="coPhone" required inputmode="tel" value="${esc(d.coPhone || '')}" autocomplete="tel" placeholder="01xxxxxxxxx" dir="ltr" style="text-align:right"></label>
        <div class="two">
          <label>المحافظة<select id="coCity">${['القاهرة', 'الجيزة', 'الإسكندرية', 'المنصورة', 'طنطا', 'أسيوط', 'الأقصر', 'أسوان', 'بورسعيد', 'السويس', 'الزقازيق', 'محافظة تانية'].map(c => `<option ${d.coCity === c ? 'selected' : ''}>${c}</option>`).join('')}</select></label>
          <label>المنطقة<input id="coArea" value="${esc(d.coArea || '')}"></label>
        </div>
        <label>العنوان بالتفصيل<textarea id="coAddr" required placeholder="الشارع، رقم العمارة، الدور، الشقة">${esc(d.coAddr || '')}</textarea></label>
        <label>الإيميل (اختياري — عشان يوصلك تأكيد الطلب وحالة الشحن)<input id="coEmail" type="email" value="${esc(d.coEmail || '')}" autocomplete="email" dir="ltr" style="text-align:right"></label>
        <div class="paynote">${I('check')}<span><b>الدفع كاش عند الاستلام</b><br><small>بتدفع لكل براند وقت ما شحنته توصلك.</small></span></div>
        <p class="muted" id="coErr" style="color:var(--bad)"></p>
      </form>${sumHtml}`;
      foot.innerHTML = `<button class="btn block" data-place>${I('check')}أكّد الطلب · ${P.fmt(t.total)}</button><button class="btn ghost block" data-back>رجوع للسلة</button>`;
      body.querySelector('#coForm').addEventListener('input', () => {
        const f = body.querySelector('#coForm');
        P.ls.set(DRAFT, JSON.stringify({ coName: f.coName.value, coPhone: f.coPhone.value, coCity: f.coCity.value, coArea: f.coArea.value, coAddr: f.coAddr.value, coEmail: f.coEmail.value }));
      });
      return;
    }

    const left = s.freeOver - t.sub;
    body.innerHTML = `<div class="ship-meter">${left > 0 ? `فاضلك <b>${P.fmt(left)}</b> وتاخد شحن مجاني على كل البراندات` : '🎉 مبروك! الشحن مجاني على كل البراندات'}<div class="bar"><i style="width:${Math.min(100, t.sub / s.freeOver * 100)}%"></i></div></div><br>` +
      Object.entries(groups).map(([bid, its]) => {
        const b = P.brand(bid);
        return `<div class="bgroup" style="--c:${esc(b.color)}"><h4><span class="blogo" style="--c:${esc(b.color)}">${esc(b.name.slice(0, 1))}</span>${esc(b.name)}</h4>
          ${its.map(it => `<div class="line"><img src="${esc(P.art(it.p))}" alt=""><div><b>${esc(it.name)}</b>${it.size || it.color ? `<span class="vlbl">${esc(P.variantLabel(it))}</span>` : ''}<span class="muted">${P.fmt(it.price)}</span><br><button class="rm" data-rm="${esc(it.key)}">${I('trash')}شيل</button></div>
            <div style="text-align:end"><span class="qty"><button data-q="${esc(it.key)}" data-d="-1" aria-label="أقل">${I('minus')}</button><span>${it.qty.toLocaleString('ar-EG')}</span><button data-q="${esc(it.key)}" data-d="1" aria-label="أكتر">${I('plus')}</button></span><br><b style="font-size:14px">${P.fmt(it.price * it.qty)}</b></div></div>`).join('')}
          <div class="gsub"><span>شحن ${esc(b.name)}: ${t.ship[bid] ? P.fmt(t.ship[bid]) : 'مجاني'}</span><span>${P.fmt(t.per[bid])}</span></div></div>`;
      }).join('');
    foot.innerHTML = `<div class="promo"><input id="promo" placeholder="كود خصم${P.db.settings.demo ? ' (جرّب PLAZA10)' : ''}" value="${esc(promo)}" dir="ltr"><button class="btn soft sm" data-promo>تطبيق</button></div>${sumHtml}
      <button class="btn block" data-checkout>كمّل الطلب ←</button>`;
  }
  async function placeOrder() {
    const f = $('#coForm'), err = $('#coErr');
    const name = f.coName.value.trim(), phone = f.coPhone.value.replace(/\s/g, ''), addr = f.coAddr.value.trim();
    if (name.length < 3) return err.textContent = 'اكتب اسمك بالكامل';
    if (!/^01[0125]\d{8}$/.test(phone)) return err.textContent = 'رقم الموبايل لازم يكون 11 رقم ويبدأ بـ 01';
    if (addr.length < 5) return err.textContent = 'اكتب العنوان بالتفصيل';
    if (f.coEmail.value.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(f.coEmail.value.trim())) return err.textContent = 'الإيميل مش صحيح';
    const btn = $('[data-place]');
    btn.disabled = true;
    try {
      lastOrder = await P.placeOrder({ name, phone, city: f.coCity.value, area: f.coArea.value.trim(), address: addr, email: f.coEmail.value.trim(), pay: 'cod' }, promo);
      P.ls.del(DRAFT); promo = ''; promoPct = 0; cartStep = 'done';
      P.toast('تم تسجيل طلبك ' + lastOrder.id, 'ok');
      renderAll(); renderCart();
    } catch (e) { err.textContent = e.message; btn.disabled = false; if (e.status === 409) { await P.refresh().catch(() => {}); renderAll(); } }
  }

  /* ---------- طلباتي ---------- */
  async function renderOrders() {
    const order = ['new', 'prep', 'shipped', 'done'];
    $('#ordersBody').innerHTML = '<p class="muted" style="padding:20px;text-align:center">جاري التحميل…</p>';
    let os;
    try { os = await P.myOrders(); } catch (e) { $('#ordersBody').innerHTML = `<p class="muted" style="padding:20px">${esc(e.message)}</p>`; return; }
    $('#ordersBody').innerHTML = os.length ? os.map(o => `<div class="order"><header><b>${esc(o.id)}</b><span class="muted">${P.date(o.date)}</span><span class="pill ${P.orderStatus(o)}">${P.STATUS[P.orderStatus(o)]}</span></header>
      ${Object.entries(o.status).map(([bid, s]) => {
        const b = (o.brands || {})[bid] || P.brand(bid), k = order.indexOf(s);
        return `<div class="bgroup" style="--c:${esc(b?.color || '#888')};box-shadow:none;background:var(--bg)"><h4>${esc(b?.name || 'براند محذوف')} <span class="pill ${s}" style="margin-inline-start:auto">${P.STATUS[s]}</span></h4>
          <ul class="order-items">${o.items.filter(i => i.brandId === bid).map(i => `<li><span>${esc(i.name)}${i.size || i.color ? ` <small class="muted">(${esc(P.variantLabel(i))})</small>` : ''} × ${i.qty.toLocaleString('ar-EG')}</span><span>${P.fmt(i.price * i.qty)}</span></li>`).join('')}</ul>
          ${s === 'cancel' ? '' : `<div class="steps">${order.map((_, j) => `<i class="${j <= k ? 'on' : ''}"></i>`).join('')}</div><div class="steps-l">${order.map(x => `<span>${P.STATUS[x]}</span>`).join('')}</div>`}</div>`;
      }).join('')}
      <div class="sum"><div class="tot"><span>الإجمالي</span><span>${P.fmt(o.total)}</span></div></div></div>`).join('')
      : `<div class="cart-empty">${I('box')}<h3>لسه معملتش طلبات</h3><p>أول ما تطلب هتقدر تتابع حالة كل براند من هنا.</p></div>`;
  }

  /* ---------- الأحداث ---------- */
  document.addEventListener('click', async e => {
    const t = e.target.closest('button,[data-mclose]');
    if (!t) { if (e.target.id === 'scrim' || e.target.id === 'modal') closeAll(); return; }
    const d = t.dataset;
    if (d.brand) { closeAll(); setBrand(d.brand); }
    else if (d.hcat) { st.cat = d.hcat; renderCats(); renderSizes(); renderGrid(); $('#shop').scrollIntoView({ behavior: reduce ? 'auto' : 'smooth' }); }
    else if (d.cat) { st.cat = d.cat; renderCats(); renderSizes(); renderGrid(); }
    else if (d.size) { st.size = st.size === d.size ? '' : d.size; renderSizes(); renderGrid(); }
    else if (d.pre) { [st.lo, st.hi] = d.pre.split(',').map(Number); syncPrice(); renderGrid(); }
    else if (d.add) add(d.add, P.defaultVariant(P.product(d.add)).id, 1, t.closest('.card').querySelector('.thumb img'), t);
    else if (d.pc !== undefined || d.ps !== undefined) {
      const p = P.product(sel.pid);
      if (d.pc !== undefined) { sel.color = sel.color === d.pc && p.colors.length > 1 ? '' : d.pc; if (sel.size && !fits(p, sel.size, sel.color || null)) sel.size = p.sizes.length === 1 ? sel.size : ''; }
      else { sel.size = sel.size === d.ps && p.sizes.length > 1 ? '' : d.ps; if (sel.color && !fits(p, sel.size || null, sel.color)) sel.color = p.colors.length === 1 ? sel.color : ''; }
      drawProduct();
      $(`[data-${d.pc !== undefined ? 'pc' : 'ps'}="${CSS.escape(d.pc ?? d.ps)}"]`)?.focus();
    }
    else if (d.open) openProduct(d.open);
    else if (d.fav) {
      const on = P.toggleFav(d.fav);
      document.querySelectorAll(`[data-fav="${CSS.escape(d.fav)}"]`).forEach(x => x.classList.toggle('on', on));
      P.toast(on ? 'اتضاف للمفضلة' : 'اتشال من المفضلة'); renderCounts();
      if (st.fav) renderGrid();
    }
    else if (d.mq) {
      const v = chosen(P.product(sel.pid));
      if (+d.mq > 0 && v && sel.qty >= v.stock) P.toast('دي آخر كمية متاحة', 'bad');
      sel.qty = Math.max(1, Math.min(v ? v.stock : 99, sel.qty + +d.mq)); $('#mQty').textContent = sel.qty.toLocaleString('ar-EG');
    }
    else if (d.madd) { const v = chosen(P.product(d.madd)); if (!v) return; const q = sel.qty, img = $('#mImg'); closeAll(); setTimeout(() => add(d.madd, v.id, q, img), 50); }
    else if ('mclose' in d || 'close' in d || 'cont' in d) { closeAll(); if ('cont' in d) cartStep = 'cart'; }
    else if (d.q) { const it = P.cartItems().find(x => x.key === d.q); if (!it) return; if (+d.d > 0 && it.qty >= it.stock) P.toast('دي آخر كمية متاحة', 'bad'); P.setQty(d.q, it.qty + +d.d); renderCart(); renderCounts(); }
    else if (d.rm) { P.setQty(d.rm, 0); renderCart(); renderCounts(); P.toast('اتشال من السلة'); }
    else if ('promo' in d) {
      const v = $('#promo').value.trim();
      if (!v) { promo = ''; promoPct = 0; }
      else try { const r = await P.checkPromo(v); promo = r.code; promoPct = r.pct; P.toast('تم تطبيق الكود ✓', 'ok'); } catch (err) { promo = ''; promoPct = 0; P.toast(err.message, 'bad'); }
      renderCart();
    }
    else if ('checkout' in d) { cartStep = 'checkout'; renderCart(); }
    else if ('back' in d) { cartStep = 'cart'; renderCart(); }
    else if ('place' in d) placeOrder();
    else if ('myorders' in d) { cartStep = 'cart'; openDrawer('orders'); renderOrders(); }
    else if ('reset' in d) resetFilters();
    else if (d.clear) {
      const k = d.clear;
      if (k === 'q') { st.q = ''; $('#q').value = ''; }
      else if (k === 'price') { st.lo = 0; st.hi = PMAX; syncPrice(); }
      else if (k === 'brand') { st.brand = 'all'; renderBrands(); }
      else if (k === 'cat') { st.cat = 'all'; renderCats(); renderSizes(); }
      else if (k === 'size') { st.size = ''; renderSizes(); }
      else { st[k] = false; $({ inStock: '#inStock', sale: '#onSale', fav: '#favOnly' }[k]).checked = false; }
      renderGrid();
    }
  });
  $('#scrim').addEventListener('click', closeAll);
  $('#modal').addEventListener('click', e => { if (e.target.id === 'modal') closeAll(); });
  addEventListener('keydown', e => { if (e.key === 'Escape') closeAll(); });
  $('#cartBtn').addEventListener('click', () => { if (cartStep === 'done') cartStep = 'cart'; openDrawer('cart'); renderCart(); });
  $('#ordersBtn').addEventListener('click', () => { openDrawer('orders'); renderOrders(); });
  $('#favBtn').addEventListener('click', () => { st.fav = !st.fav; $('#favOnly').checked = st.fav; renderGrid(); $('#shop').scrollIntoView({ behavior: 'smooth' }); });
  $('#filtersOpen').addEventListener('click', () => { $('#filters').classList.add('open'); $('#scrim').classList.add('on'); });
  $('#filtersClose').addEventListener('click', closeAll);

  function onRange(e) {
    let lo = +$('#pmin').value, hi = +$('#pmax').value;
    if (lo > hi) { if (e.target.id === 'pmin') lo = hi; else hi = lo; }
    st.lo = lo; st.hi = hi; syncPrice(); renderGrid();
  }
  $('#pmin').addEventListener('input', onRange);
  $('#pmax').addEventListener('input', onRange);
  function onNum() {
    let lo = Math.max(0, +$('#pminN').value || 0), hi = Math.min(PMAX, +$('#pmaxN').value || PMAX);
    if (lo > hi) [lo, hi] = [hi, lo];
    st.lo = lo; st.hi = hi; syncPrice(); renderGrid();
  }
  $('#pminN').addEventListener('change', onNum);
  $('#pmaxN').addEventListener('change', onNum);
  $('#inStock').addEventListener('change', e => { st.inStock = e.target.checked; renderGrid(); });
  $('#onSale').addEventListener('change', e => { st.sale = e.target.checked; renderGrid(); });
  $('#favOnly').addEventListener('change', e => { st.fav = e.target.checked; renderGrid(); });
  $('#sort').addEventListener('change', e => { st.sort = e.target.value; renderGrid(); });
  function resetFilters() {
    Object.assign(st, { q: '', brand: 'all', cat: 'all', size: '', lo: 0, hi: PMAX, inStock: false, sale: false, fav: false });
    $('#q').value = ''; ['#inStock', '#onSale', '#favOnly'].forEach(s => $(s).checked = false);
    renderBrands(); renderCats(); renderSizes(); syncPrice(); renderGrid();
  }
  $('#resetF').addEventListener('click', resetFilters);

  // لو البراند ضاف منتج أو الأدمن غيّر حاجة في تاب تاني، الصفحة تتحدث لوحدها
  // البيانات بتيجي من السيرفر، وبتتحدّث لوحدها لما ترجع للصفحة
  P.live(() => { if (!(cartStep === 'checkout' && $('#cart').classList.contains('open'))) renderAll(true); });
  P.init('shop').then(() => {
    renderAll(false);
    const s = P.db.settings.store || {};
    $('#footInfo').innerHTML = [s.phone && `<span dir="ltr">${esc(s.phone)}</span>`, s.email && `<a href="mailto:${esc(s.email)}">${esc(s.email)}</a>`, s.address && esc(s.address)].filter(Boolean).join(' · ');
    if (location.hash === '#orders') { openDrawer('orders'); renderOrders(); }
  }).catch(P.fail);
}

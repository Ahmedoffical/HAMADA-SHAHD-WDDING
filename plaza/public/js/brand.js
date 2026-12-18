/* ============ Plaza — لوحة صاحب البراند ============ */
{
  const P = Plaza, esc = P.esc, I = P.icon, $ = s => document.querySelector(s);
  const resetToken = new URLSearchParams(location.search).get('reset');
  let tab = 'overview', authTab = resetToken ? 'reset' : 'login', pq = '', oFilter = 'all', editImg = '';
  const me = () => P.me;

  /* ---------- الدخول والتسجيل ---------- */
  function renderAuth() {
    $('#who').innerHTML = `<a class="btn ghost sm" href="index.html" style="border-color:rgb(255 255 255/.3);color:#fff">${I('store')}للمول</a>`;
    $('#app').innerHTML = `<section class="auth">
      <div class="side">
        <h1>افتح محلك جوه Plaza</h1>
        <p>اعرض منتجاتك قدام كل زوار المول، واستلم طلباتك وتابعها من مكان واحد.</p>
        <ul>${['ضيف منتجاتك بالصور والأسعار والخصومات', 'تابع الطلبات وغيّر حالة الشحن', 'شوف مبيعاتك وأكتر منتجاتك بيعاً', 'عمولة ثابتة ' + P.db.settings.commission.toLocaleString('ar-EG') + '٪ بس على اللي بيتباع'].map(t => `<li>${I('check')}${t}</li>`).join('')}</ul>
      </div>
      <div class="panel"><div>
        ${authTab === 'forgot' ? `
        <form class="form" id="forgotF">
          <h2>نسيت كلمة السر؟</h2>
          <p class="muted">اكتب إيميل البراند وهنبعتلك رابط تغيّر بيه كلمة السر.</p>
          <label>الإيميل<input id="fgEmail" type="email" required dir="ltr" autocomplete="username"></label>
          <p id="fgMsg"></p>
          <button class="btn block">ابعت الرابط</button>
          <button type="button" class="btn ghost block" data-at="login">رجوع لتسجيل الدخول</button>
        </form>` : authTab === 'reset' ? `
        <form class="form" id="resetF">
          <h2>كلمة سر جديدة</h2>
          <label>كلمة السر الجديدة<input id="rsPass" type="password" required minlength="8" autocomplete="new-password"></label>
          <label>اكتبها تاني<input id="rsPass2" type="password" required minlength="8" autocomplete="new-password"></label>
          <p id="rsErr" style="color:var(--bad)"></p>
          <button class="btn block">احفظ وادخل</button>
        </form>` : `
        <div class="tabs"><button data-at="login" class="${authTab === 'login' ? 'on' : ''}">تسجيل دخول</button><button data-at="reg" class="${authTab === 'reg' ? 'on' : ''}">براند جديد</button></div>
        ${authTab === 'login' ? `
        <form class="form" id="loginF">
          <h2>أهلاً بيك تاني</h2>
          <label>الإيميل<input id="lEmail" type="email" required dir="ltr" autocomplete="username"></label>
          <label>كلمة السر<input id="lPass" type="password" required autocomplete="current-password"></label>
          <p id="lErr" style="color:var(--bad)"></p>
          <button class="btn block">دخول</button>
          <button type="button" class="linkbtn" data-at="forgot">نسيت كلمة السر؟</button>
        </form>
        ${P.db.settings.demo ? `<div class="hint">للتجربة: ادخل بأي براند من دول، كلمة السر <code>1234</code><br>${['nile@plaza.eg', 'khatwa@plaza.eg', 'lam3a@plaza.eg'].map(m => `<button class="chip" style="margin:6px 0 0 4px" data-demo="${m}" dir="ltr">${m}</button>`).join('')}</div>` : ''}` : `
        <form class="form" id="regF">
          <h2>سجّل براندك</h2>
          <label>اسم البراند<input id="rName" required maxlength="30"></label>
          <label>اسم صاحب البراند<input id="rOwner" required></label>
          <label>الإيميل<input id="rEmail" type="email" required dir="ltr"></label>
          <label>كلمة السر (8 حروف على الأقل)<input id="rPass" type="password" required minlength="8" autocomplete="new-password"></label>
          <div class="two"><label>لون البراند<input id="rColor" type="color" value="#1f6feb"></label><label>نبذة قصيرة<input id="rDesc" maxlength="80"></label></div>
          <label class="check"><input type="checkbox" id="rTerms" required> موافق على <a href="policies.html#sellers" target="_blank">شروط البيع على Plaza</a></label>
          <p id="rErr" style="color:var(--bad)"></p>
          <button class="btn block">ابعت طلب الانضمام</button>
          <p class="muted" style="font-size:14px">الإدارة بتراجع الطلب وبعد الموافقة منتجاتك بتظهر للعملاء.</p>
        </form>`}`}
      </div></div></section>`;
  }

  /* ---------- اللوحة ---------- */
  function render() {
    const b = me();
    if (!b) return renderAuth();
    const myOrders = P.db.orders.filter(o => b.id in o.status);
    const newCount = myOrders.filter(o => o.status[b.id] === 'new').length;
    $('#who').innerHTML = `<span class="blogo" style="--c:${esc(b.color)};width:36px;height:36px">${esc(b.name.slice(0, 1))}</span><b style="margin-inline:4px 8px">${esc(b.name)}</b>
      <a class="icon-btn" href="index.html" title="شوف المول" aria-label="شوف المول">${I('eye')}</a><button class="icon-btn" id="logout" title="خروج" aria-label="خروج">${I('out')}</button>`;
    const tabs = [['overview', 'نظرة عامة'], ['products', 'منتجاتي'], ['orders', 'الطلبات'], ['settings', 'إعدادات البراند']];
    let html = `<nav class="dash-nav"><div class="wrap scroll">${tabs.map(([k, t]) => `<button data-tab="${k}" class="${tab === k ? 'on' : ''}">${t}${k === 'orders' && newCount ? `<span class="badge">${newCount.toLocaleString('ar-EG')}</span>` : ''}</button>`).join('')}</div></nav><main class="wrap dash">`;
    if (b.status === 'pending') html += `<div class="banner warn">${I('eye')}حسابك لسه تحت المراجعة من الإدارة — تقدر تضيف منتجاتك من دلوقتي، وهتظهر للعملاء أول ما يتوافق عليك.</div>`;
    if (b.status === 'suspended') html += `<div class="banner bad">${I('x')}الإدارة وقفت البراند مؤقتاً، ومنتجاتك مش ظاهرة للعملاء. تواصل مع الإدارة.</div>`;
    html += ({ overview, products, orders, settings })[tab](b, myOrders);
    $('#app').innerHTML = html + '</main>';
  }

  function overview(b) {
    const s = P.brandSales(b.id), mine = P.db.products.filter(p => p.brandId === b.id);
    const low = mine.filter(p => p.stock <= 5), comm = s.rev * P.db.settings.commission / 100;
    const top = Object.entries(s.byP).sort((a, c) => c[1] - a[1]).slice(0, 6), max = top[0]?.[1] || 1;
    return `<h2>أهلاً ${esc(b.owner)} 👋</h2>
      <div class="kpis">
        <div class="kpi hl"><span>إجمالي المبيعات</span><b>${P.fmt(s.rev)}</b></div>
        <div class="kpi"><span>صافي ليك بعد العمولة</span><b>${P.fmt(s.rev - comm)}</b></div>
        <div class="kpi"><span>عدد الطلبات</span><b>${s.orders.toLocaleString('ar-EG')}</b></div>
        <div class="kpi"><span>قطع اتباعت</span><b>${s.units.toLocaleString('ar-EG')}</b></div>
      </div>
      <div class="two-col">
        <div class="panel-card"><h3>أكتر منتجاتك مبيعاً</h3>
          ${top.length ? `<div class="bars">${top.map(([n, v]) => `<div class="bar-row" style="--c:${esc(b.color)}"><span>${esc(n)}</span><span class="b"><i style="width:${v / max * 100}%"></i></span><b>${P.fmt(v)}</b></div>`).join('')}</div>` : '<p class="muted">لسه مفيش مبيعات. أول طلب هيظهر هنا.</p>'}</div>
        <div class="panel-card"><h3>مخزون قرب يخلص <span class="pill ${low.length ? 'prep' : 'done'}">${low.length.toLocaleString('ar-EG')}</span></h3>
          ${low.length ? low.map(p => `<div class="prod-cell" style="margin-bottom:10px"><img src="${esc(P.art(p))}" alt="" style="width:44px;height:44px;border-radius:10px"><div style="flex:1"><b>${esc(p.name)}</b><span class="${p.stock ? 'stock' : 'stock out'}">${p.stock ? 'باقي ' + p.stock.toLocaleString('ar-EG') : 'خلص'}</span></div><button class="btn soft sm" data-edit="${esc(p.id)}">تعديل</button></div>`).join('') : '<p class="muted">كل منتجاتك مخزونها كويس ✓</p>'}</div>
      </div>`;
  }

  function products(b) {
    const q = P.norm(pq);
    const mine = P.db.products.filter(p => p.brandId === b.id && (!q || P.norm(p.name).includes(q)));
    return `<div class="panel-card"><h3>منتجاتي (${mine.length.toLocaleString('ar-EG')}) <button class="btn" data-new>${I('plus')}منتج جديد</button></h3>
      <div class="toolbar2" style="margin-bottom:12px"><input id="pq" type="search" placeholder="دوّر في منتجاتك…" value="${esc(pq)}"></div>
      ${mine.length ? `<div class="scroll"><table class="stack"><thead><tr><th>المنتج</th><th>القسم</th><th>السعر</th><th>المخزون</th><th>الحالة</th><th></th></tr></thead><tbody>
      ${mine.map(p => `<tr><td><div class="prod-cell"><img src="${esc(P.art(p))}" alt=""><b>${esc(p.name)}</b></div></td><td>${esc(P.catName(p.cat))}</td>
        <td><b>${P.fmt(p.price)}</b>${p.old > p.price ? `<br><s class="muted">${P.fmt(p.old)}</s>` : ''}</td>
        <td><span class="${p.stock <= 0 ? 'stock out' : p.stock <= 5 ? 'stock' : ''}">${p.stock.toLocaleString('ar-EG')}</span></td>
        <td>${p.hidden ? '<span class="pill cancel">مخفي</span>' : '<span class="pill done">معروض</span>'}</td>
        <td><div class="row"><button class="btn soft sm" data-edit="${esc(p.id)}">${I('edit')}تعديل</button><button class="btn soft sm" data-hide="${esc(p.id)}">${p.hidden ? 'إظهار' : 'إخفاء'}</button><button class="btn danger sm" data-del="${esc(p.id)}" aria-label="حذف">${I('trash')}</button></div></td></tr>`).join('')}
      </tbody></table></div>` : `<div class="empty-state">${I('box')}<p><b>${pq ? 'مفيش نتايج' : 'لسه مضفتش منتجات'}</b></p><br><button class="btn" data-new>${I('plus')}ضيف أول منتج</button></div>`}</div>`;
  }

  function orders(b, myOrders) {
    const list = myOrders.filter(o => oFilter === 'all' || o.status[b.id] === oFilter).sort((a, c) => c.date - a.date);
    return `<div class="panel-card"><h3>الطلبات</h3>
      <div class="chips" style="margin-bottom:14px">${[['all', 'الكل'], ...Object.entries(P.STATUS)].map(([k, t]) => `<button class="chip ${oFilter === k ? 'on' : ''}" data-of="${k}">${t} (${(k === 'all' ? myOrders.length : myOrders.filter(o => o.status[b.id] === k).length).toLocaleString('ar-EG')})</button>`).join('')}</div>
      ${list.length ? list.map(o => {
        const its = o.items.filter(i => i.brandId === b.id), sub = its.reduce((a, i) => a + i.price * i.qty, 0);
        return `<div class="order" style="box-shadow:none;border:1px solid var(--line)"><header><b>${esc(o.id)}</b><span class="muted">${P.date(o.date)}</span>
          <select data-ost="${esc(o.id)}" aria-label="حالة الطلب">${Object.entries(P.STATUS).map(([k, t]) => `<option value="${k}" ${o.status[b.id] === k ? 'selected' : ''}>${t}</option>`).join('')}</select></header>
          <ul class="order-items">${its.map(i => `<li><span>${esc(i.name)}${i.size || i.color ? ` <b class="vtag">${esc(P.variantLabel(i))}</b>` : ''} × ${i.qty.toLocaleString('ar-EG')}</span><span>${P.fmt(i.price * i.qty)}</span></li>`).join('')}</ul>
          <div class="muted" style="font-size:14px;border-top:1px dashed var(--line);padding-top:8px">${esc(o.customer.name)} · <span dir="ltr">${esc(o.customer.phone)}</span>${o.customer.email ? ' · <span dir="ltr">' + esc(o.customer.email) + '</span>' : ''} · ${esc(o.customer.city)}${o.customer.area ? '، ' + esc(o.customer.area) : ''} — ${esc(o.customer.address)} · ${o.customer.pay === 'card' ? 'مدفوع أونلاين' : 'كاش عند الاستلام'}</div>
          <div style="display:flex;justify-content:space-between;margin-top:6px"><span>نصيبك من الطلب</span><b>${P.fmt(sub)}</b></div></div>`;
      }).join('') : '<p class="muted">مفيش طلبات هنا.</p>'}</div>`;
  }

  function settings(b) {
    return `<div class="panel-card"><h3>بيانات البراند</h3>
      <form class="form" id="setF" style="max-width:560px">
        <label>اسم البراند<input id="sName" value="${esc(b.name)}" required maxlength="30"></label>
        <label>اسم صاحب البراند<input id="sOwner" value="${esc(b.owner)}"></label>
        <label>نبذة<input id="sDesc" value="${esc(b.desc)}" maxlength="80"></label>
        <div class="two"><label>لون البراند<input id="sColor" type="color" value="${esc(b.color)}"></label><label>كلمة سر جديدة<input id="sPass" type="password" placeholder="سيبها فاضية لو مش هتغيّر" autocomplete="new-password"></label></div>
        <button class="btn">${I('check')}حفظ</button>
      </form></div>`;
  }

  /* ---------- نافذة إضافة / تعديل منتج ---------- */
  // مقاسات جاهزة حسب القسم
  const PRESET = { clothes: ['XS', 'S', 'M', 'L', 'XL', 'XXL', '3XL'], shoes: ['36', '37', '38', '39', '40', '41', '42', '43', '44', '45', '46'], bags: [] };
  let fv = null; // {sizes, colors, stock: {'مقاس|لون': كمية}}
  function openForm(id) {
    const p = id ? P.product(id) : { name: '', price: '', old: '', cat: 'clothes', desc: '', img: '', variants: [{ size: '', color: '', stock: 10 }], sizes: [], colors: [] };
    editImg = p.img || '';
    fv = { sizes: [...p.sizes], colors: [...p.colors], stock: {} };
    p.variants.forEach(v => { fv.stock[v.size + '|' + v.color] = v.stock; });
    $('#modalBox').innerHTML = `<button class="icon-btn close" data-mclose aria-label="قفل">${I('x')}</button>
      <form class="form" id="pF" style="padding:24px">
        <h2>${id ? 'تعديل منتج' : 'منتج جديد'}</h2>
        <input type="hidden" id="fId" value="${esc(id || '')}">
        <label class="img-drop" for="fImg"><img id="fPrev" src="${esc(id ? P.art(p) : P.art({ id: 'new', brandId: me().id, cat: p.cat }))}" alt=""><span><b>صورة المنتج</b><br><span class="muted">اضغط واختار صورة (اختياري)</span></span><input id="fImg" type="file" accept="image/*"></label>
        <label>اسم المنتج<input id="fName" required maxlength="60" value="${esc(p.name)}"></label>
        <div class="two"><label>السعر (ج.م)<input id="fPrice" type="number" min="1" required value="${esc(p.price)}"></label><label>السعر قبل الخصم (اختياري)<input id="fOld" type="number" min="0" value="${esc(p.old || '')}"></label></div>
        <label>القسم<select id="fCat">${P.CATS.map(c => `<option value="${c.id}" ${p.cat === c.id ? 'selected' : ''}>${c.name}</option>`).join('')}</select></label>
        <div id="fVar"></div>
        <label>الوصف<textarea id="fDesc" maxlength="600">${esc(p.desc)}</textarea></label>
        <p id="fErr" style="color:var(--bad)"></p>
        <div style="display:flex;gap:10px"><button type="submit" id="fSave" class="btn" style="flex:1">${I('check')}${id ? 'حفظ التعديلات' : 'ضيف المنتج'}</button><button type="button" class="btn ghost" data-mclose>إلغاء</button></div>
      </form>`;
    drawVariants();
    $('#modal').classList.add('on'); $('#scrim').classList.add('on');
    $('#fName').focus();
  }
  function drawVariants() {
    const cat = $('#fCat').value, sizes = [...new Set([...PRESET[cat] || [], ...fv.sizes])].sort((a, b) => P.sizeRank(a) - P.sizeRank(b));
    const colors = [...new Set([...Object.keys(P.COLORS), ...fv.colors])];
    fv.sizes.sort((a, b) => P.sizeRank(a) - P.sizeRank(b));
    const rows = fv.colors.length ? fv.colors : [''], cols = fv.sizes.length ? fv.sizes : [''];
    const total = rows.reduce((t, c) => t + cols.reduce((u, z) => u + (+fv.stock[z + '|' + c] || 0), 0), 0);
    $('#fVar').innerHTML = `<div class="var-box">
      <b>المقاسات <small class="muted">(اختياري)</small></b>
      <div class="opts">${sizes.map(z => `<button type="button" class="opt ${fv.sizes.includes(z) ? 'on' : ''}" data-vs="${esc(z)}" aria-pressed="${fv.sizes.includes(z)}">${esc(z)}</button>`).join('')}
        <span class="addv"><input id="vsNew" placeholder="مقاس تاني" maxlength="12" aria-label="مقاس تاني"><button type="button" class="btn soft sm" data-vadd="s">${I('plus')}</button></span></div>
      <b>الألوان <small class="muted">(اختياري)</small></b>
      <div class="opts">${colors.map(c => `<button type="button" class="opt ${fv.colors.includes(c) ? 'on' : ''}" data-vc="${esc(c)}" aria-pressed="${fv.colors.includes(c)}"><i class="sw" style="--c:${esc(P.colorHex(c) || '#ccc')}"></i>${esc(c)}</button>`).join('')}
        <span class="addv"><input id="vcNew" placeholder="لون تاني" maxlength="20" aria-label="لون تاني"><button type="button" class="btn soft sm" data-vadd="c">${I('plus')}</button></span></div>
      <b>الكمية في المخزن <small class="muted">— الإجمالي ${total.toLocaleString('ar-EG')}</small></b>
      ${rows.length === 1 && cols.length === 1 && !rows[0] && !cols[0]
        ? `<input type="number" min="0" class="vq" data-k="|" value="${+fv.stock['|'] || 0}" aria-label="الكمية" style="max-width:160px">`
        : `<div class="scroll"><table class="vgrid"><thead><tr><th></th>${cols.map(z => `<th>${esc(z || 'الكمية')}</th>`).join('')}</tr></thead><tbody>
          ${rows.map(c => `<tr><th>${c ? `<i class="sw" style="--c:${esc(P.colorHex(c) || '#ccc')}"></i> ${esc(c)}` : ''}</th>${cols.map(z => `<td><input type="number" min="0" class="vq" data-k="${esc(z + '|' + c)}" value="${+fv.stock[z + '|' + c] || 0}" aria-label="${esc([z && 'مقاس ' + z, c].filter(Boolean).join(' '))}"></td>`).join('')}</tr>`).join('')}
          </tbody></table></div><button type="button" class="linkbtn" data-vfill>نفس الكمية لكله</button>`}
    </div>`;
  }
  function variantsOut() {
    const rows = fv.colors.length ? fv.colors : [''], cols = fv.sizes.length ? fv.sizes : [''];
    return rows.flatMap(c => cols.map(z => ({ size: z, color: c, stock: Math.max(0, Math.floor(+fv.stock[z + '|' + c] || 0)) })));
  }
  const closeModal = () => { $('#modal').classList.remove('on'); $('#scrim').classList.remove('on'); };

  /* ---------- الأحداث ---------- */
  document.addEventListener('click', async e => {
    const t = e.target.closest('button'); if (!t) return;
    const d = t.dataset;
    try {
    if (d.at) { authTab = d.at; renderAuth(); }
    else if (d.demo) { $('#lEmail').value = d.demo; $('#lPass').value = '1234'; }
    else if (d.tab) { tab = d.tab; render(); scrollTo(0, 0); }
    else if (t.id === 'logout') { await P.logout(); tab = 'overview'; render(); }
    else if ('new' in d) openForm();
    else if (d.edit) { if (tab !== 'products') { tab = 'products'; render(); } openForm(d.edit); }
    else if (d.hide) { const p = P.product(d.hide); await P.saveProduct({ id: p.id, hidden: !p.hidden }); P.toast(!p.hidden ? 'المنتج اتخفى من المول' : 'المنتج ظاهر في المول'); render(); }
    else if (d.del) {
      if (t.dataset.sure) { await P.deleteProduct(d.del); P.toast('اتحذف المنتج'); render(); }
      else { t.dataset.sure = 1; t.innerHTML = 'متأكد؟'; setTimeout(() => { if (t.isConnected) { delete t.dataset.sure; t.innerHTML = I('trash'); } }, 3000); }
    }
    else if (d.of) { oFilter = d.of; render(); }
    else if ('mclose' in d) closeModal();
    else if (d.vs !== undefined) { fv.sizes = fv.sizes.includes(d.vs) ? fv.sizes.filter(x => x !== d.vs) : [...fv.sizes, d.vs]; drawVariants(); }
    else if (d.vc !== undefined) { fv.colors = fv.colors.includes(d.vc) ? fv.colors.filter(x => x !== d.vc) : [...fv.colors, d.vc]; drawVariants(); }
    else if (d.vadd) {
      const inp = $(d.vadd === 's' ? '#vsNew' : '#vcNew'), v = inp.value.trim();
      const list = d.vadd === 's' ? fv.sizes : fv.colors;
      if (v && !list.includes(v)) list.push(d.vadd === 's' ? v.toUpperCase() : v);
      drawVariants(); $(d.vadd === 's' ? '#vsNew' : '#vcNew').focus();
    }
    else if ('vfill' in d) {
      const first = document.querySelector('.vq'), n = first ? +first.value || 0 : 0;
      variantsOut().forEach(v => { fv.stock[v.size + '|' + v.color] = n; }); drawVariants();
    }
    } catch (err) { P.toast(err.message, 'bad'); render(); }
  });
  $('#scrim').addEventListener('click', closeModal);
  $('#modal').addEventListener('click', e => { if (e.target.id === 'modal') closeModal(); });
  addEventListener('keydown', e => { if (e.key === 'Escape') closeModal(); });

  document.addEventListener('change', async e => {
    const t = e.target;
    if (t.dataset.ost) {
      try { await P.setOrderStatus(t.dataset.ost, t.value); P.toast('الحالة بقت: ' + P.STATUS[t.value], 'ok'); }
      catch (err) { P.toast(err.message, 'bad'); }
      render();
    }
    if (t.id === 'fImg' && t.files[0]) {
      try { editImg = await P.resizeImage(t.files[0]); $('#fPrev').src = editImg; } catch (err) { P.toast('مقدرناش نقرا الصورة', 'bad'); }
    }
    if (t.id === 'fCat') { if (!editImg) $('#fPrev').src = P.art({ id: $('#fId').value || 'new', brandId: me().id, cat: t.value }); drawVariants(); }
  });
  document.addEventListener('input', e => {
    if (e.target.classList.contains('vq')) {
      fv.stock[e.target.dataset.k] = e.target.value;
      const t = variantsOut().reduce((a, v) => a + v.stock, 0), lbl = $('#fVar b:nth-of-type(3) small');
      if (lbl) lbl.textContent = '— الإجمالي ' + t.toLocaleString('ar-EG');
    }
    if (e.target.id === 'pq') { pq = e.target.value; const pos = e.target.selectionStart; render(); const n = $('#pq'); n.focus(); n.setSelectionRange(pos, pos); }
  });

  document.addEventListener('keydown', e => {
    if (e.key === 'Enter' && (e.target.id === 'vsNew' || e.target.id === 'vcNew')) { e.preventDefault(); e.target.nextElementSibling.click(); }
  });
  document.addEventListener('submit', async e => {
    e.preventDefault();
    const f = e.target, btn = f.querySelector('button:not([type=button])');
    if (btn) btn.disabled = true;
    try { await onSubmit(f); } finally { if (btn && btn.isConnected) btn.disabled = false; }
  });
  async function onSubmit(f) {
    if (f.id === 'loginF') {
      try { await P.login({ email: $('#lEmail').value.trim(), pass: $('#lPass').value }); }
      catch (err) { $('#lErr').textContent = err.message; return; }
      tab = 'overview'; render(); P.toast('أهلاً ' + me().name, 'ok');
    }
    if (f.id === 'forgotF') {
      try { await P.forgot($('#fgEmail').value.trim()); $('#fgMsg').textContent = 'لو الإيميل ده متسجل عندنا، هيوصلك رابط خلال دقايق. بص في الـ Spam كمان.'; }
      catch (err) { $('#fgMsg').textContent = err.message; }
    }
    if (f.id === 'resetF') {
      const pass = $('#rsPass').value;
      if (pass.length < 8) return $('#rsErr').textContent = 'كلمة السر 8 حروف على الأقل';
      if (pass !== $('#rsPass2').value) return $('#rsErr').textContent = 'كلمتين السر مش زي بعض';
      try { await P.resetPass(resetToken, pass); } catch (err) { return $('#rsErr').textContent = err.message; }
      history.replaceState(null, '', location.pathname);
      tab = 'overview'; render(); P.toast('اتغيرت كلمة السر ✓', 'ok');
    }
    if (f.id === 'regF') {
      const email = $('#rEmail').value.trim(), name = $('#rName').value.trim();
      if (name.length < 2) return $('#rErr').textContent = 'اكتب اسم البراند';
      if (!/^\S+@\S+\.\S+$/.test(email)) return $('#rErr').textContent = 'الإيميل مش صحيح';
      if ($('#rPass').value.length < 8) return $('#rErr').textContent = 'كلمة السر 8 حروف على الأقل';
      if (!$('#rTerms').checked) return $('#rErr').textContent = 'لازم توافق على شروط البيع';
      try { await P.register({ name, owner: $('#rOwner').value.trim() || name, email, pass: $('#rPass').value, color: $('#rColor').value, desc: $('#rDesc').value.trim() }); }
      catch (err) { return $('#rErr').textContent = err.message; }
      tab = 'products'; render(); P.toast('تم إرسال طلبك للإدارة ✓', 'ok');
    }
    if (f.id === 'pF') {
      const price = +$('#fPrice').value, old = +$('#fOld').value || 0, variants = variantsOut();
      if ($('#fName').value.trim().length < 2) return $('#fErr').textContent = 'اكتب اسم المنتج';
      if (!(price > 0)) return $('#fErr').textContent = 'السعر لازم يكون أكبر من صفر';
      if (old && old <= price) return $('#fErr').textContent = 'السعر قبل الخصم لازم يكون أكبر من السعر الحالي';
      if (variants.length > 200) return $('#fErr').textContent = 'عدد المقاسات × الألوان كبير أوي';
      const data = { name: $('#fName').value.trim(), price, old, cat: $('#fCat').value, variants, desc: $('#fDesc').value.trim(), img: editImg, brandId: me().id };
      if ($('#fId').value) data.id = $('#fId').value;
      try { await P.saveProduct(data); } catch (err) { return $('#fErr').textContent = err.message; }
      closeModal(); P.toast(data.id ? 'اتحفظت التعديلات' : 'المنتج اتضاف للمول 🎉', 'ok'); render();
    }
    if (f.id === 'setF') {
      const b = me(), name = $('#sName').value.trim();
      if (name.length < 2) return P.toast('اكتب اسم البراند', 'bad');
      const upd = { name, owner: $('#sOwner').value.trim(), desc: $('#sDesc').value.trim(), color: $('#sColor').value };
      if ($('#sPass').value) { if ($('#sPass').value.length < 8) return P.toast('كلمة السر 8 حروف على الأقل', 'bad'); upd.pass = $('#sPass').value; }
      try { await P.updateBrand(b.id, upd); P.toast('اتحفظ ✓', 'ok'); } catch (err) { P.toast(err.message, 'bad'); }
      render();
    }
  }

  // بيتحدّث من السيرفر لما ترجع للصفحة (مش وانت بتكتب في فورم)
  P.live(() => { if (!$('#modal').classList.contains('on') && !document.activeElement?.closest('form')) render(); });
  P.init('brand').then(render).catch(P.fail);
}

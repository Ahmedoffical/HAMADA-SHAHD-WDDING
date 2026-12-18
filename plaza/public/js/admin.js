/* ============ Plaza — لوحة الأدمن ============ */
{
  const P = Plaza, esc = P.esc, I = P.icon, $ = s => document.querySelector(s);
  let tab = 'overview', bFilter = 'all', pBrand = 'all', pq = '', oq = '';
  const logged = () => !!P.me;
  const live = o => Object.entries(o.status).filter(([, s]) => s !== 'cancel').map(([b]) => b);
  const gmvOf = o => o.items.filter(i => live(o).includes(i.brandId)).reduce((a, i) => a + i.price * i.qty, 0);

  function renderLogin() {
    $('#who').innerHTML = `<a class="btn ghost sm" href="index.html" style="border-color:rgb(255 255 255/.3);color:#fff">${I('store')}للمول</a>`;
    $('#app').innerHTML = `<section class="auth"><div class="side"><h1>لوحة إدارة Plaza</h1><p>وافق على البراندات الجديدة، راقب الطلبات والمبيعات، وتحكم في العمولة والشحن وأكواد الخصم.</p></div>
      <div class="panel"><div><form class="form" id="aF"><h2>دخول الأدمن</h2>
        <label>كلمة السر<input id="aPass" type="password" required autocomplete="current-password"></label>
        <p id="aErr" style="color:var(--bad)"></p><button class="btn block">دخول</button></form>
        ${P.db.settings.demo ? '<div class="hint">وضع التجربة: كلمة السر <code>admin123</code></div>' : '<div class="hint">كلمة السر بتظهر في الكونسول أول مرة السيرفر يشتغل (أو اللي حطيتها في <code>ADMIN_PASSWORD</code>). لو نسيتها: <code>npm run admin-password</code></div>'}</div></div></section>`;
  }

  function render() {
    if (!logged()) return renderLogin();
    const pending = P.db.brands.filter(b => b.status === 'pending').length;
    $('#who').innerHTML = `<a class="icon-btn" href="index.html" title="شوف المول" aria-label="شوف المول">${I('eye')}</a><button class="icon-btn" id="logout" title="خروج" aria-label="خروج">${I('out')}</button>`;
    const tabs = [['overview', 'نظرة عامة'], ['brands', 'البراندات'], ['products', 'المنتجات'], ['orders', 'الطلبات'], ['settings', 'الإعدادات']];
    $('#app').innerHTML = `<nav class="dash-nav"><div class="wrap scroll">${tabs.map(([k, t]) => `<button data-tab="${k}" class="${tab === k ? 'on' : ''}">${t}${k === 'brands' && pending ? `<span class="badge">${pending.toLocaleString('ar-EG')}</span>` : ''}</button>`).join('')}</div></nav>
      <main class="wrap dash">${({ overview, brands, products, orders, settings })[tab]()}</main>`;
  }

  function overview() {
    const db = P.db, s = db.settings;
    const gmv = db.orders.reduce((a, o) => a + gmvOf(o), 0), comm = gmv * s.commission / 100;
    const pending = db.brands.filter(b => b.status === 'pending');
    const per = db.brands.map(b => ({ b, rev: P.brandSales(b.id).rev })).filter(x => x.rev).sort((a, c) => c.rev - a.rev), max = per[0]?.rev || 1;
    const openO = db.orders.filter(o => !['done', 'cancel'].includes(P.orderStatus(o))).length;
    return `<h2>نظرة عامة على المول</h2>
      <div class="kpis">
        <div class="kpi hl"><span>إجمالي المبيعات</span><b>${P.fmt(gmv)}</b></div>
        <div class="kpi"><span>أرباح المنصة (${s.commission.toLocaleString('ar-EG')}٪)</span><b>${P.fmt(comm)}</b></div>
        <div class="kpi"><span>الطلبات / المفتوحة</span><b>${db.orders.length.toLocaleString('ar-EG')} / ${openO.toLocaleString('ar-EG')}</b></div>
        <div class="kpi"><span>براندات نشطة</span><b>${P.activeBrands().length.toLocaleString('ar-EG')}</b></div>
        <div class="kpi"><span>منتجات معروضة</span><b>${P.visibleProducts().length.toLocaleString('ar-EG')}</b></div>
      </div>
      <div class="two-col">
        <div class="panel-card"><h3>المبيعات حسب البراند</h3>${per.length ? `<div class="bars">${per.map(x => `<div class="bar-row" style="--c:${esc(x.b.color)}"><span>${esc(x.b.name)}</span><span class="b"><i style="width:${x.rev / max * 100}%"></i></span><b>${P.fmt(x.rev)}</b></div>`).join('')}</div>` : '<p class="muted">مفيش مبيعات لسه.</p>'}</div>
        <div class="panel-card"><h3>طلبات انضمام <span class="pill ${pending.length ? 'pending' : 'done'}">${pending.length.toLocaleString('ar-EG')}</span></h3>
          ${pending.length ? pending.map(b => `<div class="prod-cell" style="margin-bottom:12px"><span class="blogo" style="--c:${esc(b.color)}">${esc(b.name.slice(0, 1))}</span><div style="flex:1"><b>${esc(b.name)}</b><span class="muted" style="font-size:13px">${esc(b.desc)}</span></div><button class="btn sm" data-bs="${esc(b.id)}" data-v="active">${I('check')}موافقة</button><button class="btn danger sm" data-bdel="${esc(b.id)}">رفض</button></div>`).join('') : '<p class="muted">مفيش طلبات جديدة ✓</p>'}</div>
      </div>`;
  }

  function brands() {
    const list = P.db.brands.filter(b => bFilter === 'all' || b.status === bFilter);
    const lbl = { active: 'نشط', pending: 'قيد المراجعة', suspended: 'موقوف' };
    return `<div class="panel-card"><h3>البراندات (${P.db.brands.length.toLocaleString('ar-EG')})</h3>
      <div class="chips" style="margin-bottom:12px">${[['all', 'الكل'], ...Object.entries(lbl)].map(([k, t]) => `<button class="chip ${bFilter === k ? 'on' : ''}" data-bf="${k}">${t}</button>`).join('')}</div>
      <div class="scroll"><table class="stack"><thead><tr><th>البراند</th><th>الإيميل</th><th>المنتجات</th><th>المبيعات</th><th>الحالة</th><th></th></tr></thead><tbody>
      ${list.map(b => {
        const s = P.brandSales(b.id), n = P.db.products.filter(p => p.brandId === b.id).length;
        return `<tr><td><div class="prod-cell"><span class="blogo" style="--c:${esc(b.color)}">${esc(b.name.slice(0, 1))}</span><div><b>${esc(b.name)}</b><span class="muted" style="font-size:13px">${esc(b.owner)} · من ${P.date(b.created)}</span></div></div></td>
          <td dir="ltr" style="text-align:right">${esc(b.email)}</td><td>${n.toLocaleString('ar-EG')}</td><td>${P.fmt(s.rev)}</td>
          <td><span class="pill ${b.status}">${lbl[b.status]}</span></td>
          <td><div class="row">${b.status !== 'active' ? `<button class="btn sm" data-bs="${esc(b.id)}" data-v="active">${b.status === 'pending' ? 'موافقة' : 'تفعيل'}</button>` : `<button class="btn soft sm" data-bs="${esc(b.id)}" data-v="suspended">إيقاف</button>`}
            <button class="btn soft sm" data-pb="${esc(b.id)}">المنتجات</button><button class="btn danger sm" data-bdel="${esc(b.id)}" aria-label="حذف">${I('trash')}</button></div></td></tr>`;
      }).join('') || '<tr><td colspan="6" class="muted">مفيش براندات هنا</td></tr>'}</tbody></table></div></div>`;
  }

  function products() {
    const q = P.norm(pq);
    const list = P.db.products.filter(p => (pBrand === 'all' || p.brandId === pBrand) && (!q || P.norm(p.name).includes(q)));
    return `<div class="panel-card"><h3>كل المنتجات (${list.length.toLocaleString('ar-EG')})</h3>
      <div class="toolbar2" style="margin-bottom:12px"><input id="pq" type="search" placeholder="دوّر على منتج…" value="${esc(pq)}">
        <select id="pBrand"><option value="all">كل البراندات</option>${P.db.brands.map(b => `<option value="${esc(b.id)}" ${pBrand === b.id ? 'selected' : ''}>${esc(b.name)}</option>`).join('')}</select></div>
      <div class="scroll"><table class="stack"><thead><tr><th>المنتج</th><th>البراند</th><th>السعر</th><th>المخزون</th><th>الحالة</th><th></th></tr></thead><tbody>
      ${list.map(p => { const b = P.brand(p.brandId); return `<tr><td><div class="prod-cell"><img src="${esc(P.art(p))}" alt=""><b>${esc(p.name)}</b></div></td><td>${esc(b?.name)}</td><td>${P.fmt(p.price)}</td><td>${p.stock.toLocaleString('ar-EG')}</td>
        <td>${p.hidden ? '<span class="pill cancel">مخفي</span>' : b?.status === 'active' ? '<span class="pill done">معروض</span>' : '<span class="pill pending">البراند مش نشط</span>'}</td>
        <td><div class="row"><button class="btn soft sm" data-ph="${esc(p.id)}">${p.hidden ? 'إظهار' : 'إخفاء'}</button><button class="btn danger sm" data-pdel="${esc(p.id)}" aria-label="حذف">${I('trash')}</button></div></td></tr>`; }).join('') || '<tr><td colspan="6" class="muted">مفيش منتجات</td></tr>'}
      </tbody></table></div></div>`;
  }

  function orders() {
    const q = P.norm(oq);
    const list = P.db.orders.filter(o => !q || P.norm(o.id + ' ' + o.customer.name + ' ' + o.customer.phone).includes(q)).sort((a, c) => c.date - a.date);
    return `<div class="panel-card"><h3>كل الطلبات (${P.db.orders.length.toLocaleString('ar-EG')})</h3>
      <div class="toolbar2" style="margin-bottom:12px"><input id="oq" type="search" placeholder="رقم الطلب أو اسم العميل أو الموبايل…" value="${esc(oq)}"></div>
      ${list.map(o => `<details class="order" style="box-shadow:none;border:1px solid var(--line)"><summary style="cursor:pointer;list-style:none"><header style="margin:0"><b>${esc(o.id)}</b><span>${esc(o.customer.name)}</span><span class="muted">${P.date(o.date)}</span><b>${P.fmt(o.total)}</b><span class="pill ${P.orderStatus(o)}">${P.STATUS[P.orderStatus(o)]}</span></header></summary>
        <div style="margin-top:10px">${Object.entries(o.status).map(([bid, s]) => { const b = P.brand(bid); return `<div class="bgroup" style="--c:${esc(b?.color || '#888')};box-shadow:none;background:var(--bg)"><h4>${esc(b?.name || 'براند محذوف')}<span class="pill ${s}" style="margin-inline-start:auto">${P.STATUS[s]}</span></h4><ul class="order-items">${o.items.filter(i => i.brandId === bid).map(i => `<li><span>${esc(i.name)}${i.size || i.color ? ` <b class="vtag">${esc(P.variantLabel(i))}</b>` : ''} × ${i.qty.toLocaleString('ar-EG')}</span><span>${P.fmt(i.price * i.qty)}</span></li>`).join('')}</ul></div>`; }).join('')}
        <p class="muted" style="font-size:14px"><span dir="ltr">${esc(o.customer.phone)}</span>${o.customer.email ? ' · <span dir="ltr">' + esc(o.customer.email) + '</span>' : ''} · ${esc(o.customer.city)} — ${esc(o.customer.address)} · ${o.customer.pay === 'card' ? 'أونلاين' : 'كاش'}${o.promo ? ' · كود ' + esc(o.promo) + ' (- ' + P.fmt(o.disc) + ')' : ''}</p>
        <button class="btn danger sm" data-ocancel="${esc(o.id)}" style="margin-top:8px">إلغاء الطلب كله</button></div></details>`).join('') || '<p class="muted">مفيش طلبات.</p>'}</div>`;
  }

  function settings() {
    const s = P.db.settings, st = s.store || {};
    return `<form class="form" id="sF" style="gap:22px">
      <div class="panel-card"><h3>الفلوس والشحن</h3><div class="set-grid">
        <label>عمولة المنصة (٪)<input id="sComm" type="number" min="0" max="100" value="${s.commission}"></label>
        <label>مصاريف الشحن لكل براند (ج.م)<input id="sShip" type="number" min="0" value="${s.shipping}"></label>
        <label>شحن مجاني لو الطلب أكتر من (ج.م)<input id="sFree" type="number" min="0" value="${s.freeOver}"></label>
      </div></div>
      <div class="panel-card"><h3>بيانات المول <small class="muted">بتظهر في الفوتر وفي صفحة السياسات</small></h3><div class="set-grid">
        <label>اسم المول<input id="stName" maxlength="40" value="${esc(st.name || 'Plaza')}"></label>
        <label>إيميل الدعم<input id="stEmail" type="email" dir="ltr" maxlength="120" value="${esc(st.email || '')}"></label>
        <label>رقم التليفون / واتساب<input id="stPhone" dir="ltr" maxlength="30" value="${esc(st.phone || '')}"></label>
        <label>العنوان<input id="stAddr" maxlength="150" value="${esc(st.address || '')}"></label>
        <label>مدة الاسترجاع (يوم)<input id="stDays" type="number" min="0" max="90" value="${esc(st.returnDays ?? 14)}"></label>
      </div><p class="muted" style="margin-top:10px;font-size:14px">${I('eye')} راجع <a href="policies.html" target="_blank">صفحة السياسات</a> بعد ما تحفظ.</p></div>
      <div class="panel-card"><h3>الأمان</h3><div class="set-grid">
        <label>كلمة سر الأدمن الجديدة (10 حروف على الأقل)<input id="sPass" type="password" minlength="10" placeholder="سيبها فاضية لو مش هتغيّر" autocomplete="new-password"></label>
      </div>
      <p class="muted" style="margin-top:10px;font-size:14px">الإيميلات: ${s.mail ? '<span class="pill done">متظبطة وبتتبعت</span>' : '<span class="pill pending">مش متظبطة</span> — حط إعدادات SMTP في ملف <code>.env</code> (شوف DEPLOY.md)'}</p></div>
      <button class="btn" style="justify-self:start">${I('check')}حفظ الإعدادات</button></form>
      <div class="panel-card"><h3>أكواد الخصم</h3>
        <div class="chips" style="margin-bottom:12px">${Object.entries(s.promos).map(([k, v]) => `<span class="chip" dir="ltr">${esc(k)} — ${v}% <button class="rm" data-prdel="${esc(k)}" aria-label="حذف">${I('x')}</button></span>`).join('') || '<span class="muted">مفيش أكواد</span>'}</div>
        <form class="toolbar2" id="prF"><input id="prCode" placeholder="الكود (مثلاً SUMMER20)" dir="ltr" required><input id="prPct" type="number" min="1" max="90" placeholder="نسبة الخصم ٪" required><button class="btn">${I('plus')}إضافة</button></form></div>
      ${s.demo ? `<div class="panel-card"><h3>البيانات التجريبية</h3><p class="muted" style="margin-bottom:12px">يرجّع المول للبيانات الأولى ويمسح أي براندات أو منتجات أو طلبات اتضافت.</p><button class="btn danger" data-resetdb>إعادة ضبط البيانات</button></div>` : ''}`;
  }

  const confirmBtn = async (t, fn) => {
    if (t.dataset.sure) return fn();
    const h = t.innerHTML; t.dataset.sure = 1; t.textContent = 'متأكد؟';
    setTimeout(() => { if (t.isConnected) { delete t.dataset.sure; t.innerHTML = h; } }, 3000);
  };

  document.addEventListener('click', async e => {
    const t = e.target.closest('button'); if (!t) return;
    const d = t.dataset;
    try {
    if (d.tab) { tab = d.tab; render(); scrollTo(0, 0); }
    else if (t.id === 'logout') { await P.logout(); render(); }
    else if (d.bs) { await P.updateBrand(d.bs, { status: d.v }); P.toast(d.v === 'active' ? 'البراند بقى نشط ✓' : 'البراند اتوقف', d.v === 'active' ? 'ok' : ''); render(); }
    else if (d.bdel) await confirmBtn(t, async () => { await P.deleteBrand(d.bdel); P.toast('اتحذف البراند ومنتجاته'); render(); });
    else if (d.bf) { bFilter = d.bf; render(); }
    else if (d.pb) { pBrand = d.pb; tab = 'products'; render(); }
    else if (d.ph) { const p = P.product(d.ph); await P.saveProduct({ id: p.id, hidden: !p.hidden }); render(); }
    else if (d.pdel) await confirmBtn(t, async () => { await P.deleteProduct(d.pdel); P.toast('اتحذف المنتج'); render(); });
    else if (d.ocancel) await confirmBtn(t, async () => { await P.cancelOrder(d.ocancel); P.toast('اتلغى الطلب ورجع المخزون'); render(); });
    else if (d.prdel) { await P.delPromo(d.prdel); render(); }
    else if ('resetdb' in d) await confirmBtn(t, async () => { await P.reset(); P.toast('رجعنا للبيانات التجريبية', 'ok'); render(); });
    } catch (err) { P.toast(err.message, 'bad'); render(); }
  });
  document.addEventListener('input', e => {
    const id = e.target.id;
    if (id === 'pq' || id === 'oq') {
      if (id === 'pq') pq = e.target.value; else oq = e.target.value;
      const pos = e.target.selectionStart; render(); const n = $('#' + id); n.focus(); n.setSelectionRange(pos, pos);
    }
  });
  document.addEventListener('change', e => { if (e.target.id === 'pBrand') { pBrand = e.target.value; render(); } });
  document.addEventListener('submit', async e => {
    e.preventDefault();
    const btn = e.target.querySelector('button');
    if (btn) btn.disabled = true;
    try { await onSubmit(e.target.id); } catch (err) { P.toast(err.message, 'bad'); }
    finally { if (btn && btn.isConnected) btn.disabled = false; }
  });
  async function onSubmit(id) {
    if (id === 'aF') {
      try { await P.login({ pass: $('#aPass').value }); } catch (err) { $('#aErr').textContent = err.message; return; }
      render();
    }
    if (id === 'sF') {
      const data = { commission: +$('#sComm').value || 0, shipping: +$('#sShip').value || 0, freeOver: +$('#sFree').value || 0,
        store: { name: $('#stName').value.trim(), email: $('#stEmail').value.trim(), phone: $('#stPhone').value.trim(), address: $('#stAddr').value.trim(), returnDays: +$('#stDays').value || 0 } };
      if ($('#sPass').value && $('#sPass').value.length < 10) return P.toast('كلمة سر الأدمن 10 حروف على الأقل', 'bad');
      if ($('#sPass').value) data.adminPass = $('#sPass').value;
      await P.saveSettings(data); P.toast('اتحفظت الإعدادات ✓', 'ok'); render();
    }
    if (id === 'prF') {
      const code = $('#prCode').value.trim().toUpperCase().replace(/\s/g, ''), pct = Math.round(+$('#prPct').value);
      if (!code || !(pct > 0 && pct <= 90)) return P.toast('اكتب كود ونسبة من 1 لـ 90', 'bad');
      await P.addPromo(code, pct); P.toast('اتضاف الكود ' + code, 'ok'); render();
    }
  }

  // بيتحدّث من السيرفر لما ترجع للصفحة (مش وانت بتكتب في فورم)
  P.live(() => { if (!document.activeElement?.closest('form')) render(); });
  P.init('admin').then(render).catch(P.fail);
}

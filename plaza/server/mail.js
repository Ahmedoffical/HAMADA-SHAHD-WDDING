/* =========================================================
   Plaza — الإيميلات
   لو SMTP_HOST متظبط في .env الإيميلات بتتبعت بجد،
   لو لأ بتتكتب في الكونسول بس (مفيد وانت بتجرب).
   ========================================================= */
const nodemailer = require('nodemailer');

const configured = !!process.env.SMTP_HOST;
const transport = configured
  ? nodemailer.createTransport({
    host: process.env.SMTP_HOST,
    port: Number(process.env.SMTP_PORT || 587),
    secure: Number(process.env.SMTP_PORT) === 465,
    auth: process.env.SMTP_USER ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS } : undefined
  })
  : nodemailer.createTransport({ jsonTransport: true });

const FROM = process.env.MAIL_FROM || 'Plaza <no-reply@localhost>';
const BASE = (process.env.BASE_URL || 'http://localhost:' + (process.env.PORT || 3000)).replace(/\/$/, '');
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const money = n => Math.round(n).toLocaleString('ar-EG') + ' ج.م';
const STATUS = { new: 'جديد', prep: 'قيد التجهيز', shipped: 'تم الشحن', done: 'تم التسليم', cancel: 'ملغي' };

// قالب بسيط بيتقري كويس في Gmail والموبايل
function layout(title, body, cta) {
  return `<!DOCTYPE html><html lang="ar" dir="rtl"><body style="margin:0;background:#f6f5f2;font-family:Tahoma,Arial,sans-serif;color:#151826">
  <div style="max-width:560px;margin:0 auto;padding:24px 16px">
    <div style="background:#172036;color:#fff;border-radius:14px 14px 0 0;padding:18px 22px;font-size:22px;font-weight:bold">
      <span style="background:#ff5a36;border-radius:8px;padding:2px 10px;margin-left:8px">P</span>Plaza</div>
    <div style="background:#fff;border-radius:0 0 14px 14px;padding:22px;line-height:1.8;font-size:15px">
      <h2 style="margin:0 0 12px;font-size:20px">${esc(title)}</h2>${body}
      ${cta ? `<p style="margin:22px 0 4px"><a href="${esc(cta.url)}" style="background:#ff5a36;color:#fff;text-decoration:none;padding:12px 22px;border-radius:999px;font-weight:bold;display:inline-block">${esc(cta.text)}</a></p>` : ''}
    </div>
    <p style="color:#888;font-size:12px;text-align:center;margin-top:14px">الإيميل ده اتبعت أوتوماتيك من Plaza</p>
  </div></body></html>`;
}
const itemsTable = items => `<table style="width:100%;border-collapse:collapse;font-size:14px;margin:10px 0">${items.map(i =>
  `<tr><td style="padding:6px 0;border-bottom:1px solid #eee">${esc(i.name)}${i.size || i.color ? `<br><small style="color:#666">${esc([i.size && 'مقاس ' + i.size, i.color].filter(Boolean).join(' · '))}</small>` : ''} × ${i.qty}</td>
   <td style="padding:6px 0;border-bottom:1px solid #eee;text-align:left">${money(i.price * i.qty)}</td></tr>`).join('')}</table>`;

async function send(to, subject, html) {
  if (!to) return;
  try {
    const info = await transport.sendMail({ from: FROM, to, subject, html });
    if (!configured) console.log(`[إيميل تجريبي] إلى: ${to} — ${subject}`);
    return info;
  } catch (e) {
    console.error('[الإيميل فشل]', to, subject, e.message);
  }
}

module.exports = {
  configured, BASE,

  // للبراند: طلب جديد فيه منتجاته، ومعاه عنوان التوصيل
  newOrderBrand(brand, order) {
    const items = order.items.filter(i => i.brandId === brand.id), c = order.customer;
    return send(brand.email, `طلب جديد ${order.id} — ${items.length} منتج`, layout(`عندك طلب جديد ${order.id}`,
      `<p>أهلاً ${esc(brand.owner || brand.name)}، في عميل طلب من ${esc(brand.name)}:</p>${itemsTable(items)}
       <p><b>نصيبك:</b> ${money(items.reduce((a, i) => a + i.price * i.qty, 0))}<br>
       <b>العميل:</b> ${esc(c.name)} — <span dir="ltr">${esc(c.phone)}</span><br>
       <b>العنوان:</b> ${esc(c.city)}${c.area ? '، ' + esc(c.area) : ''} — ${esc(c.address)}<br>
       <b>الدفع:</b> كاش عند الاستلام</p>`, { url: BASE + '/brand.html', text: 'افتح لوحة البراند' }));
  },

  // للعميل: تأكيد الطلب
  orderConfirm(order, brandNames) {
    const c = order.customer;
    return send(c.email, `طلبك ${order.id} اتسجل`, layout(`شكراً ${c.name}، طلبك اتسجل`,
      `<p>رقم الطلب: <b>${esc(order.id)}</b></p>${itemsTable(order.items)}
       <p>الإجمالي: <b>${money(order.total)}</b> (كاش عند الاستلام)</p>
       <p>طلبك من ${esc(brandNames.join('، '))}، وكل براند هيجهّز الجزء بتاعه ويشحنه، فممكن يوصلك في أكتر من شحنة.</p>`,
      { url: BASE + '/#orders', text: 'تابع طلبك' }));
  },

  // للعميل: البراند غيّر حالة الجزء بتاعه
  statusChanged(order, brand, status) {
    if (!['shipped', 'done', 'cancel'].includes(status)) return;
    const c = order.customer;
    const msg = { shipped: 'اتشحن وفي الطريق ليك', done: 'اتسلّم', cancel: 'اتلغى' }[status];
    return send(c.email, `طلبك ${order.id}: ${STATUS[status]} من ${brand.name}`, layout(`الجزء بتاع ${brand.name} ${msg}`,
      `<p>أهلاً ${esc(c.name)}، المنتجات دي من طلب <b>${esc(order.id)}</b> ${msg}:</p>${itemsTable(order.items.filter(i => i.brandId === brand.id))}`,
      { url: BASE + '/#orders', text: 'تابع طلبك' }));
  },

  // للأدمن: براند جديد مستني الموافقة
  newBrand(adminEmail, brand) {
    return send(adminEmail, `براند جديد مستني موافقتك: ${brand.name}`, layout('براند جديد عايز ينضم',
      `<p><b>${esc(brand.name)}</b> — ${esc(brand.owner)}<br><span dir="ltr">${esc(brand.email)}</span><br>${esc(brand.descr)}</p>`,
      { url: BASE + '/admin.html', text: 'راجع الطلب' }));
  },

  // للبراند: الإدارة وافقت أو وقفت الحساب
  brandStatus(brand, status) {
    if (status === 'active') return send(brand.email, `مبروك! ${brand.name} بقى في Plaza`, layout('اتوافق على البراند بتاعك',
      `<p>أهلاً ${esc(brand.owner)}، منتجات <b>${esc(brand.name)}</b> بقت ظاهرة للعملاء دلوقتي.</p>`,
      { url: BASE + '/brand.html', text: 'ضيف منتجاتك' }));
    if (status === 'suspended') return send(brand.email, `تم إيقاف ${brand.name} مؤقتاً`, layout('البراند اتوقف مؤقتاً',
      `<p>أهلاً ${esc(brand.owner)}، الإدارة وقفت <b>${esc(brand.name)}</b> مؤقتاً، ومنتجاتك مش ظاهرة للعملاء. تواصل مع الإدارة لو محتاج تفاصيل.</p>`));
  },

  // للبراند: رابط تغيير كلمة السر
  resetPassword(brand, token) {
    const url = BASE + '/brand.html?reset=' + encodeURIComponent(token);
    if (!configured) console.log('[رابط تغيير كلمة السر] ' + url);
    return send(brand.email, 'تغيير كلمة السر — Plaza', layout('تغيير كلمة السر',
      `<p>حد طلب تغيير كلمة السر لحساب <b>${esc(brand.name)}</b>. الرابط شغال لمدة ساعة.</p>
       <p style="color:#666;font-size:13px">لو مش انت اللي طلبت، تجاهل الإيميل ده وكلمة السر هتفضل زي ما هي.</p>`,
      { url, text: 'غيّر كلمة السر' }));
  }
};

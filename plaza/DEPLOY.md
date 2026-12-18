# رفع Plaza على النت (سيرفر VPS)

الطريقة دي على سيرفر Ubuntu 24.04 (من DigitalOcean أو Hetzner أو Contabo، أي واحد بـ 1GB رام يكفي في الأول)، ومعاك دومين.

## 1) جهّز السيرفر
ادخل على السيرفر بـ SSH، وبعدين:

    sudo apt update && sudo apt upgrade -y
    curl -fsSL https://deb.nodesource.com/setup_22.x | sudo -E bash -
    sudo apt install -y nodejs build-essential
    sudo adduser --system --group --home /opt/plaza plaza

## 2) ارفع الكود
من جهازك (من غير `node_modules` و `data`):

    scp -r plaza/* plaza/.env.example root@IP-السيرفر:/opt/plaza/

وعلى السيرفر:

    cd /opt/plaza
    sudo npm ci --omit=dev
    sudo cp .env.example .env
    sudo nano .env

## 3) ظبط ملف .env
- `BASE_URL=https://الدومين-بتاعك`
- `ADMIN_PASSWORD=` كلمة سر قوية (10 حروف على الأقل). أو سيبها فاضية وخد اللي هتظهر في اللوج أول مرة.
- `ADMIN_EMAIL=` إيميلك، عشان يوصلك لما براند يسجل.
- **SMTP** (عشان الإيميلات تتبعت فعلاً):
  - **Gmail**: `SMTP_HOST=smtp.gmail.com` و `SMTP_PORT=587` و `SMTP_USER=` الإيميل و `SMTP_PASS=` "App Password". اعمله من إعدادات حساب جوجل ← Security ← 2-Step Verification ← App passwords. مناسب للبداية بس، وليه حد يومي.
  - **Brevo** (أحسن للمتجر، وفيه مجاني 300 إيميل في اليوم): `SMTP_HOST=smtp-relay.brevo.com` و `SMTP_PORT=587`، واليوزر والباسورد من لوحة Brevo ← SMTP & API.
  - `MAIL_FROM=Plaza <no-reply@الدومين-بتاعك>`

**متشغّلش `--demo` ولا `DEMO=1` على السيرفر.**

    sudo chown -R plaza:plaza /opt/plaza
    sudo chmod 600 /opt/plaza/.env

## 4) خلّيه يشتغل على طول (systemd)
اعمل الملف `/etc/systemd/system/plaza.service`:

    [Unit]
    Description=Plaza
    After=network.target

    [Service]
    User=plaza
    WorkingDirectory=/opt/plaza
    ExecStart=/usr/bin/node server/index.js
    Restart=always
    Environment=NODE_ENV=production

    [Install]
    WantedBy=multi-user.target

وبعدين:

    sudo systemctl daemon-reload
    sudo systemctl enable --now plaza
    sudo journalctl -u plaza -n 30

في اللوج هتلاقي كلمة سر الأدمن (لو مكتبتهاش في `.env`). **احفظها.**

## 5) HTTPS بـ Caddy
1. من لوحة الدومين، خلّي الـ A record يشاور على IP السيرفر.
2. نزّل Caddy:

        sudo apt install -y caddy

3. اكتب في `/etc/caddy/Caddyfile`:

        الدومين-بتاعك.com, www.الدومين-بتاعك.com {
            encode gzip
            reverse_proxy 127.0.0.1:3000
        }

4. شغّله:

        sudo systemctl reload caddy

Caddy بيعمل شهادة SSL لوحده ويجددها.

5. اقفل كل البورتات إلا SSH والويب:

        sudo ufw allow OpenSSH
        sudo ufw allow 80
        sudo ufw allow 443
        sudo ufw enable

## 6) نسخة احتياطية كل يوم
1. افتح crontab:

        sudo crontab -u plaza -e

2. وضيف السطر ده:

        30 3 * * * cd /opt/plaza && /usr/bin/node scripts/backup.js >> /opt/plaza/backup.log 2>&1

3. كل يوم الساعة 3:30 الفجر بتتعمل نسخة في `/opt/plaza/backups/`. **وكمان نزّل نسخة على جهازك أو Google Drive كل أسبوع:** لو السيرفر نفسه باظ، النسخة اللي عليه هتروح معاه.

## 7) لما تعدّل الكود
1. ارفع الملفات اللي اتغيرت.
2. لو `package.json` اتغير: `sudo -u plaza npm ci --omit=dev`
3. `sudo systemctl restart plaza`

الداتابيز والصور مش بيتأثروا.

## لو نسيت كلمة سر الأدمن

    cd /opt/plaza && sudo -u plaza npm run admin-password -- كلمة-سر-جديدة-قوية

## قبل ما تفتح للناس (Checklist)
- [ ] الموقع شغال على https والقفل ظاهر.
- [ ] دخلت الأدمن وغيّرت كلمة السر لحاجة قوية.
- [ ] من الأدمن ← الإعدادات: حطيت تليفون وإيميل وعنوان المتجر، وأيام الاسترجاع، والعمولة، والشحن.
- [ ] جرّبت "نسيت كلمة السر" من صفحة البراند، والإيميل وصل فعلاً (مش في الـ Spam).
- [ ] سجّلت براند تجربة، ووافقت عليه، وضفت منتج بمقاسات، وعملت طلب، والإيميلات وصلت. بعدين امسحه.
- [ ] قريت `policies.html` وعدّلت اللي محتاج، وراجعتها مع محامي.
- [ ] النسخة الاحتياطية اشتغلت (بص في `backups/`).
- [ ] شلت أي كود خصم تجريبي.

## بدائل أسهل من VPS
- **Railway** أو **Render**: بيرفعوا من GitHub على طول. بس لازم تضيف "Volume / Persistent Disk" وتخلي `DATA_DIR` و `UPLOADS_DIR` عليه، وإلا الداتابيز والصور هيتمسحوا مع كل تحديث.

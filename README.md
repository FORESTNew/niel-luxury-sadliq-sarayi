# Niel Luxury — şadlıq sarayı üçün sayt konsepti

Bakıda, Ceyhun Səlimov küçəsi 18A-da (3-cü mikrorayon dairəsinin yanı) yerləşən **Niel Luxury şadlıq sarayı** üçün hazırlanmış sayt və admin panel.

**Saytı açın:** https://forestnew.github.io/niel-luxury-sadliq-sarayi/

> Bu, saray üçün təklif olunan dizayndır. Sahibkar razılaşana qədər saytda “Konsept sayt” yazısı görünür və sayt axtarış sistemlərindən gizlidir.

## Dizayn

Sarayın öz üslubunda: gecə səhnəsi kimi tünd bənövşəyi fon, işıq şüaları, qızılı “NIEL / LUXURY” yazısı və loqodakı kimi tac. Başlıq ekranında qızılı tac, büllur çilçıraq, retro mikrofon və şampan bakalı üzür — siçan və sürüşdürmə ilə hərəkət edir.

## Saytda nə var

- **Məclislər** — toy, nişan, ad günü və yubiley, korporativ tədbir kartları (karusel)
- **Videolar** — saraydan Instagram videoları öz örtük şəkilləri ilə; kliklə saytın içində açılır
- **İki zal** — toy zalı və banket zalı
- **Bron qaydası** — 3 addımda tarixi necə bron etmək olar
- **Sorğu forması** — doldurulan sorğu hazır mətn kimi WhatsApp-da açılır
- **Əlaqə** — telefon, WhatsApp, ünvan, xəritə, marşrut
- **Reytinq** — Google-dakı qiymət və rəy sayı
- **3 dil** — azərbaycanca, rusca, ingiliscə
- **Telefon üçün** — mobil görünüş, aşağıda “WhatsApp” və “Zəng et” düymələri

## Admin panel

`/admin/` ünvanında. Kod bilmədən dəyişmək olur:

- telefon və WhatsApp nömrələri, ünvan, iş saatları (boş qalsa, saytda göstərilmir), Instagram
- reytinq, ulduzlar və rəy sayı
- məclis kartları — əlavə et, sil, mətni və şəkli dəyiş
- zal şəkilləri, qalereya
- videolar — öz MP4 videolarınız və ya Instagram linkləri, örtük şəkilləri
- giriş adı və şifrə

Admin panel üçün server lazımdır (aşağıya baxın). GitHub Pages-də yalnız sayt görünür, panel işləmir.

## Kompüterdə işə salmaq

Lazım olan yeganə proqram: [Node.js](https://nodejs.org) 18 və ya daha yeni.

```
node server.js 8081
```

və ya Windows-da `start.cmd` faylını iki dəfə klikləyin.

- Sayt: http://localhost:8081/
- Admin panel: http://localhost:8081/admin/ — ilk giriş: **admin / admin**

**Vacib:** sayt internetə çıxmazdan əvvəl paneldə “Şifrə” bölməsindən giriş məlumatlarını dəyişin. Serverdə `ADMIN_USER` və `ADMIN_PASSWORD` dəyişənləri ilə də vermək olar.

## Texniki məlumat

- Heç bir əlavə paket tələb etmir: server yalnız Node.js-in öz modulları ilə işləyir
- Məzmun `data.json` faylında saxlanılır, yüklənən fayllar `uploads/` qovluğunda
- Qorunma: şifrə hash ilə saxlanılır, giriş cəhdləri məhdudlaşdırılır, yalnız şəkil və video fayl qəbul olunur, şəkillər yükləmədən əvvəl kiçildilir və yer məlumatı silinir
- Açıq mənbəli kitabxanalar: [GSAP](https://github.com/greensock/GSAP), [Lenis](https://github.com/darkroomengineering/lenis), [Swiper](https://github.com/nolimits4web/swiper), [GLightbox](https://github.com/biati-digital/glightbox); obyekt şəkilləri [rembg](https://github.com/danielgatis/rembg) ilə fondan ayrılıb
- Şriftlər: Cinzel, Playfair Display, Onest (Google Fonts)

Dekorativ şəkillər (tac, çilçıraq, mikrofon, buket, üzüklər, tort, masa) süni intellektlə yaradılıb və zalın özünü göstərmir. Zalın real şəkilləri admin paneldən əlavə olunur.

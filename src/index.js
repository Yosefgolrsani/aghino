const json = (data, status = 200) =>
  new Response(JSON.stringify(data), {
    status,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "cache-control": "no-store",
      "x-content-type-options": "nosniff",
    },
  });

function boundedInt(value, fallback, min, max) {
  const n = Number.parseInt(value ?? "", 10);
  return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : fallback;
}

function cleanText(value, max) {
  return typeof value === "string" ? value.trim().slice(0, max) : "";
}


function htmlEscape(value) {
  return String(value ?? "").replace(/[&<>"']/g, ch => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  }[ch]));
}
function xmlEscape(value) {
  return htmlEscape(value);
}
function newsDate(value) {
  if (!value) return "تاریخ انتشار نامشخص";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "تاریخ انتشار نامشخص" :
    new Intl.DateTimeFormat("fa-IR", { dateStyle: "long", timeZone: "Asia/Tehran" }).format(date);
}
function newsBodyHtml(value) {
  return String(value || "").split(/\r?\n/).map(line => line.trim()).filter(Boolean)
    .map(line => "<p>" + htmlEscape(line) + "</p>").join("\n");
}
function newsShell(title, description, canonical, body, extraHead = "") {
  return `<!doctype html><html lang="fa" dir="rtl"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1"><meta name="theme-color" content="#142d42">
<title>${htmlEscape(title)}</title><meta name="description" content="${htmlEscape(description)}">
<link rel="canonical" href="https://aghino24.ir${canonical}">
<meta property="og:site_name" content="آگهینو"><meta property="og:type" content="website">
<meta property="og:title" content="${htmlEscape(title)}"><meta property="og:description" content="${htmlEscape(description)}">
<meta property="og:url" content="https://aghino24.ir${canonical}">
<link href="https://fonts.googleapis.com/css2?family=Vazirmatn:wght@400;500;600;700;800&display=swap" rel="stylesheet">
<style>
*{box-sizing:border-box}body{margin:0;background:#f3f5f7;color:#172b3b;font-family:Vazirmatn,Tahoma,sans-serif;line-height:2}
.wrap{width:min(960px,calc(100% - 28px));margin:24px auto}.head{background:linear-gradient(120deg,#142d42,#254b63);color:#fff;padding:20px 24px;border-radius:18px;display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap}
.logo{font-size:23px;font-weight:800}.logo span{color:#efb84f}.head a,.back{color:#f2c56b;text-decoration:none;font-size:13px}
.intro{padding:25px 4px 12px}.eyebrow{color:#9b6c1c;font-weight:800;font-size:12px}.intro h1{font-size:clamp(25px,4vw,36px);line-height:1.6;margin:5px 0}.muted{color:#667787;font-size:14px}
.list{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:14px}.item,.article{background:#fff;border:1px solid #e3e9ee;border-radius:16px;padding:20px;box-shadow:0 6px 22px #152b3c08}
.item h2{font-size:18px;line-height:1.8;margin:0 0 8px}.item h2 a{color:#172b3b;text-decoration:none}.item p{color:#5d6e7c;font-size:14px;margin:0 0 12px}.date{font-size:12px;color:#8a98a4}.read{display:inline-block;color:#956516;text-decoration:none;font-weight:800;font-size:13px;margin-top:10px}
.article{padding:clamp(20px,5vw,42px);margin-top:18px}.article h1{font-size:clamp(25px,4vw,38px);line-height:1.7;margin:10px 0}.article .summary{font-size:17px;color:#536777;border-right:3px solid #efb84f;padding-right:14px;margin:18px 0}.article-content{font-size:16px;line-height:2.35;color:#283b4a}.article-content p{margin:0 0 18px}.meta{display:flex;gap:14px;flex-wrap:wrap;color:#778794;font-size:12px;border-bottom:1px solid #e8edf1;padding-bottom:14px}
.empty{background:#fff;border:1px dashed #cbd5dd;border-radius:16px;padding:25px;text-align:center;color:#647585}.foot{text-align:center;color:#81909c;font-size:12px;padding:28px 0}
@media(max-width:650px){.list{grid-template-columns:1fr}.head{padding:16px}.item,.article{padding:18px}}
</style>${extraHead}</head><body><main class="wrap"><header class="head"><div class="logo">آگهی<span>نو</span> <small style="font-size:12px;font-weight:500">| رسانه اقتصادی</small></div><nav><a href="/">شبکه بازار</a>　<a href="/news">اخبار بازار</a></nav></header>${body}<footer class="foot">آگهینو · رسانه اخبار و تحلیل بازار ایران · <a class="back" href="/">بازگشت به شبکه بازار</a></footer></main></body></html>`;
}
async function ensureNewsTable(db) {
  await db.prepare("CREATE TABLE IF NOT EXISTS news_posts (id TEXT PRIMARY KEY, title TEXT NOT NULL, slug TEXT NOT NULL UNIQUE, summary TEXT NOT NULL, body TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'draft', author_email TEXT, created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')), updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')), published_at TEXT)").run();
  const seeds = [
    {
      id: "aghino-seo-dollar-guide-20261203",
      title: "قیمت دلار چگونه تعیین می‌شود؟ عوامل اثرگذار بر نرخ ارز در ایران",
      slug: "how-dollar-price-is-determined",
      summary: "با مهم‌ترین عوامل اثرگذار بر نرخ ارز، تفاوت نرخ‌های اعلامی و روش درست بررسی خبرهای دلار آشنا شوید.",
      body: `قیمت دلار یکی از شاخص‌هایی است که بسیاری از خانواده‌ها، صاحبان کسب‌وکار و فعالان بازار آن را دنبال می‌کنند. با این حال، نرخ ارز فقط یک عدد روی تابلو نیست؛ مجموعه‌ای از عوامل اقتصادی، سیاستی و انتظارات بازار بر آن اثر می‌گذارند. برای خواندن درست خبرهای ارزی، بهتر است این عوامل را از هم تفکیک کنیم.

عرضه و تقاضا: هرگاه تقاضا برای ارز افزایش پیدا کند یا دسترسی به منابع عرضه محدودتر شود، بازار می‌تواند با فشار افزایشی روبه‌رو شود. در مقابل، افزایش عرضه یا کاهش تقاضا ممکن است از فشار بازار کم کند. این رابطه ساده است، اما در عمل تحت تأثیر مقررات، تجارت خارجی و شرایط انتقال پول قرار دارد.

تورم و قدرت خرید: تفاوت نرخ تورم داخل کشور با شرکای تجاری، در بلندمدت می‌تواند بر ارزش نسبی پول‌ها اثر بگذارد. تورم به‌تنهایی نرخ روزانه دلار را تعیین نمی‌کند، اما یکی از متغیرهایی است که تحلیل‌گران برای بررسی روندهای بلندمدت در نظر می‌گیرند.

سیاست‌های پولی و ارزی: تصمیم‌های بانک مرکزی، مقررات معاملات ارزی، شیوه تخصیص ارز و سیاست‌های مربوط به واردات و صادرات می‌توانند بر انتظارات و جریان عرضه و تقاضا اثر بگذارند. هنگام انتشار هر خبر سیاستی باید متن و تاریخ اجرای آن بررسی شود؛ تیترهای کوتاه شبکه‌های اجتماعی همیشه تمام جزئیات تصمیم را نشان نمی‌دهند.

انتظارات و ریسک‌های سیاسی و تجاری: فعالان اقتصادی فقط به داده‌های امروز نگاه نمی‌کنند؛ آن‌ها درباره آینده تجارت، درآمدهای ارزی و ریسک‌های پیش رو نیز برداشت‌هایی دارند. تغییر انتظارات ممکن است حتی پیش از تغییر واقعی جریان ارز، رفتار خریداران و فروشندگان را عوض کند.

چرا نرخ‌های مختلف دیده می‌شود؟ نرخ بازار آزاد، نرخ‌های تجاری یا سامانه‌ای و نرخ‌های اعلام‌شده در منابع مختلف الزاماً یکسان نیستند. زمان ثبت، نوع معامله، محل اعلام و تعریف هر منبع می‌تواند تفاوت ایجاد کند. بنابراین هنگام مقایسه، نام نرخ و زمان به‌روزرسانی را کنار عدد بخوانید.

چطور خبر دلار را بررسی کنیم؟ تاریخ و ساعت انتشار را کنترل کنید، منبع اولیه را پیدا کنید، خبر را با دست‌کم یک منبع معتبر دیگر بسنجید و تغییر یک روز را با روند چند هفته‌ای اشتباه نگیرید. اگر خبری عددی اعلام می‌کند، روشن باشد که عدد مربوط به خرید است یا فروش و واحد آن ریال است یا تومان.

جمع‌بندی: نرخ ارز حاصل تعامل عوامل متعدد است و هیچ عامل واحدی به‌تنهایی همه تغییرات را توضیح نمی‌دهد. این مطلب آموزشی است و پیش‌بینی قیمت یا توصیه خریدوفروش محسوب نمی‌شود. آگهینو در گزارش‌های بازار، تاریخ داده و منبع اعلام نرخ را تا حد امکان کنار اطلاعات نمایش می‌دهد.`
    },
    {
      id: "aghino-seo-gold-guide-20261203",
      title: "طلای ۱۸ عیار و اونس جهانی چه تفاوتی دارند؟ راهنمای خواندن قیمت طلا",
      slug: "18k-gold-vs-global-ounce",
      summary: "تفاوت عیار، مظنه، گرم طلای ۱۸ عیار و اونس جهانی را ساده و کاربردی بشناسید.",
      body: `در خبرهای بازار طلا معمولاً چند عدد کنار هم دیده می‌شود: قیمت هر گرم طلای ۱۸ عیار، مظنه، سکه و اونس جهانی. این اعداد به یک چیز اشاره نمی‌کنند و مقایسه مستقیم آن‌ها بدون توجه به واحد و خلوص می‌تواند گمراه‌کننده باشد.

عیار طلا چیست؟ عیار میزان خلوص طلا را نشان می‌دهد. طلای ۲۴ عیار به طلای تقریباً خالص نزدیک است و طلای ۱۸ عیار از ۲۴ بخش، ۱۸ بخش طلای خالص دارد؛ یعنی خلوص اسمی آن ۷۵ درصد است. به همین دلیل قیمت هر گرم طلای ۱۸ عیار با هر گرم طلای ۲۴ عیار یکسان نیست.

اونس جهانی چیست؟ در بازارهای بین‌المللی، قیمت طلا معمولاً بر اساس اونس تروا اعلام می‌شود. هر اونس تروا حدود ۳۱٫۱۰۳۵ گرم است. این واحد با اونس معمولی که در برخی کاربردهای روزمره دیده می‌شود تفاوت دارد. قیمت اونس جهانی معمولاً با دلار بیان می‌شود و برای مقایسه با قیمت داخلی باید وزن، عیار و نرخ تبدیل ارز را در نظر گرفت.

قیمت هر گرم طلای ۱۸ عیار چه چیزی را نشان می‌دهد؟ این شاخص ارزش تقریبی یک گرم طلای با خلوص ۱۸ عیار را نشان می‌دهد. قیمت نهایی زیورآلات در فروشگاه می‌تواند علاوه بر ارزش طلای خام، اجرت ساخت، سود فروشنده و مالیات‌های مربوط را نیز در بر بگیرد. بنابراین قیمت تابلو لزوماً همان مبلغ پرداختی برای یک قطعه طلا نیست.

مظنه چیست؟ مظنه در عرف بازار ایران به قیمت مقدار مشخصی طلا با تعریف رایج بازار اشاره دارد و واحد آن با قیمت هر گرم متفاوت است. هنگام خواندن گزارش‌ها، حتماً واحد و مبنای محاسبه را بررسی کنید و مظنه را با قیمت یک گرم اشتباه نگیرید.

چه عواملی قیمت طلا را تغییر می‌دهند؟ قیمت جهانی طلا، نرخ ارز، میزان عرضه و تقاضا، انتظارات تورمی، نرخ‌های بهره و رویدادهای اقتصادی و سیاسی از عوامل اثرگذار هستند. اثر هر عامل در بازه‌های زمانی مختلف یکسان نیست؛ به همین دلیل توضیح تغییرات روزانه باید با داده‌های همان روز همراه باشد.

برای مقایسه درست چه کنیم؟ ابتدا مشخص کنید عدد مربوط به اونس، گرم ۱۸ عیار، گرم ۲۴ عیار یا سکه است. سپس واحد پول، زمان به‌روزرسانی و تفاوت قیمت خرید و فروش را بررسی کنید. اگر قصد خرید زیورآلات دارید، اجرت و هزینه‌های درج‌شده در فاکتور را جداگانه ببینید.

این راهنما برای آشنایی با واحدهای رایج بازار طلا تهیه شده و توصیه سرمایه‌گذاری یا پیش‌بینی قیمت نیست. ارقام بازار ممکن است در طول روز تغییر کنند؛ برای تصمیم مالی، اطلاعات به‌روز و شرایط معامله را از فروشنده و منابع معتبر بررسی کنید.`
    },
    {
      id: "aghino-seo-housing-guide-20261203",
      title: "قیمت مسکن چگونه محاسبه می‌شود؟ عوامل مؤثر بر ارزش یک ملک",
      slug: "how-housing-price-is-calculated",
      summary: "متراژ، موقعیت، سن بنا، امکانات و شرایط معامله چگونه بر ارزش یک خانه اثر می‌گذارند؟",
      body: `قیمت یک خانه فقط از ضرب متراژ در یک عدد ثابت به دست نمی‌آید. دو واحد با متراژ مشابه ممکن است به دلیل محله، سن ساختمان، کیفیت ساخت یا وضعیت سند اختلاف قیمت قابل توجهی داشته باشند. برای ارزیابی منطقی‌تر، بهتر است چند عامل اصلی را هم‌زمان بررسی کنیم.

موقعیت و محله: دسترسی به حمل‌ونقل عمومی، مراکز درمانی و آموزشی، خیابان‌های اصلی، کیفیت محیط و امکانات محله بر تقاضا اثر می‌گذارد. حتی در یک شهر، تفاوت میان دو خیابان یا دو بخش یک محله ممکن است مهم باشد؛ بنابراین مقایسه باید تا حد امکان با فایل‌های همان محدوده انجام شود.

متراژ و نقشه: متراژ مفید، تعداد اتاق‌ها، نورگیری، شکل نقشه، تعداد واحدها در هر طبقه و امکان استفاده از فضاها بر جذابیت ملک اثر دارند. دو آپارتمان هم‌متراژ الزاماً کاربری و کیفیت فضایی یکسانی ندارند.

سن بنا و کیفیت ساخت: عمر ساختمان، وضعیت تأسیسات، آسانسور، نما، عایق‌کاری، کیفیت مصالح و هزینه تعمیرات احتمالی باید بررسی شوند. گاهی واحدی با قیمت پیشنهادی پایین‌تر، به دلیل نیاز به بازسازی یا تعمیرات اساسی در نهایت هزینه بیشتری ایجاد می‌کند.

امکانات و مشاعات: پارکینگ، انباری، آسانسور، بالکن، سیستم گرمایش و سرمایش، وضعیت راه‌پله و مدیریت ساختمان می‌توانند بر ارزش و قابلیت فروش ملک اثر بگذارند. در آگهی‌ها باید روشن باشد که پارکینگ یا انباری اختصاصی است یا مشاع و آیا در سند درج شده است.

وضعیت حقوقی و مدارک: تطبیق مشخصات ملک با سند، پایان‌کار، صورت‌مجلس تفکیکی و وضعیت بدهی‌ها اهمیت زیادی دارد. هرگونه ابهام در مالکیت، کاربری یا مجوزها باید پیش از پرداخت وجه و امضای قرارداد بررسی شود. در موارد پیچیده از متخصص حقوقی یا کارشناس رسمی کمک بگیرید.

چگونه فایل‌های مشابه را مقایسه کنیم؟ چند ملک نزدیک از نظر محله، سن بنا، متراژ، طبقه و امکانات انتخاب کنید. قیمت پیشنهادی آگهی را از قیمت معامله قطعی جدا بدانید؛ قیمت درج‌شده در آگهی لزوماً مبلغ نهایی معامله نیست. تاریخ انتشار آگهی را نیز بررسی کنید، چون فایل قدیمی ممکن است دیگر معتبر نباشد.

چک‌لیست بازدید: مدارک و مشخصات سند، وضعیت نم و ترک‌ها، فشار آب، برق و گاز، آسانسور، پارکینگ، نورگیری، شارژ ساختمان و هزینه‌های احتمالی تعمیر را بررسی کنید. پاسخ پرسش‌ها را تا حد امکان مکتوب و مستند نگه دارید.

جمع‌بندی: ارزیابی ملک با مقایسه نمونه‌های واقعاً مشابه و بررسی مدارک و وضعیت فنی دقیق‌تر می‌شود. این مطلب یک راهنمای عمومی است و جایگزین ارزیابی کارشناس رسمی یا مشاوره حقوقی نیست. آگهینو در گزارش‌های مسکن باید محدوده جغرافیایی، تاریخ داده و تفاوت قیمت پیشنهادی با قیمت معامله‌شده را شفاف بیان کند.`
    }
  ];
  for (const item of seeds) {
    await db.prepare("INSERT OR IGNORE INTO news_posts (id,title,slug,summary,body,status,author_email,published_at) VALUES (?,?,?,?,?,'published',?,strftime('%Y-%m-%dT%H:%M:%fZ','now'))")
      .bind(item.id,item.title,item.slug,item.summary,item.body,"تحریریه آگهینو").run();
  }
}
async function serveNews(request, env, url) {
  if (!env.DB) return new Response("News database is unavailable", { status: 503 });
  await ensureNewsTable(env.DB);
  const path = url.pathname.replace(/\/$/, "") || "/";
  if (path === "/news" || path === "/news.html") {
    const rows = await env.DB.prepare("SELECT title,slug,summary,published_at FROM news_posts WHERE status='published' ORDER BY published_at DESC LIMIT 60").all();
    const items = rows.results || [];
    const cards = items.length ? items.map(item => `<article class="item"><div class="date">${htmlEscape(newsDate(item.published_at))} · اخبار بازار</div><h2><a href="/news/${encodeURIComponent(item.slug)}">${htmlEscape(item.title)}</a></h2><p>${htmlEscape(item.summary)}</p><a class="read" href="/news/${encodeURIComponent(item.slug)}">مطالعه گزارش ←</a></article>`).join("") : '<div class="empty">هنوز خبری منتشر نشده است. خبرها پس از تأیید تحریریه در این بخش نمایش داده می‌شوند.</div>';
    const body = `<section class="intro"><div class="eyebrow">AGHINO NEWSROOM</div><h1>اخبار و تحلیل بازار ایران</h1><p class="muted">آخرین گزارش‌ها و تحلیل‌های آگهینو درباره ارز، طلا و سکه، مسکن، خودرو و اقتصاد ایران.</p></section><section class="list">${cards}</section>`;
    const html = newsShell("اخبار بازار ایران | اتاق خبر آگهینو","آخرین اخبار و تحلیل‌های بازار ارز، طلا، سکه، مسکن، خودرو و اقتصاد ایران در آگهینو.","/news",body);
    return new Response(html,{headers:{"content-type":"text/html; charset=utf-8","cache-control":"public, max-age=60, s-maxage=120","x-content-type-options":"nosniff"}});
  }
  const match = path.match(/^\/news\/([a-z0-9]+(?:-[a-z0-9]+)*)$/i);
  if (match) {
    const item = await env.DB.prepare("SELECT title,slug,summary,body,created_at,updated_at,published_at FROM news_posts WHERE slug=? AND status='published' LIMIT 1").bind(match[1]).first();
    if (!item) return new Response("خبر پیدا نشد", {status:404,headers:{"content-type":"text/plain; charset=utf-8"}});
    const published = item.published_at || item.created_at;
    const modified = item.updated_at || published;
    const canonical = "/news/" + encodeURIComponent(item.slug);
    const articleSchema = {"@context":"https://schema.org","@type":"NewsArticle","mainEntityOfPage":{"@type":"WebPage","@id":"https://aghino24.ir"+canonical},"headline":item.title,"description":item.summary,"datePublished":published,"dateModified":modified,"author":{"@type":"Organization","name":"تحریریه آگهینو"},"publisher":{"@type":"Organization","name":"آگهینو","url":"https://aghino24.ir"},"inLanguage":"fa-IR"};
    const schemaTag = '<script type="application/ld+json">'+JSON.stringify(articleSchema).replace(/</g,"\\u003c")+'</script>';
    const body = `<article class="article"><a class="back" href="/news">← بازگشت به اخبار بازار</a><div class="eyebrow">گزارش و تحلیل آگهینو</div><h1>${htmlEscape(item.title)}</h1><div class="meta"><span>تحریریه آگهینو</span><span>انتشار: ${htmlEscape(newsDate(published))}</span><span>به‌روزرسانی: ${htmlEscape(newsDate(modified))}</span></div><p class="summary">${htmlEscape(item.summary)}</p><div class="article-content">${newsBodyHtml(item.body)}</div><p class="muted">این گزارش برای اطلاع‌رسانی تهیه شده است. در موضوعات مالی، پیش از تصمیم‌گیری قیمت‌ها و اطلاعات را از منابع معتبر بررسی کنید.</p></article>`;
    const html = newsShell(item.title+" | آگهینو",item.summary,canonical,body,schemaTag);
    return new Response(html,{headers:{"content-type":"text/html; charset=utf-8","cache-control":"public, max-age=60, s-maxage=120","x-content-type-options":"nosniff"}});
  }
  return new Response("Not Found",{status:404});
}
async function serveSitemap(env, newsOnly = false) {
  if (!env.DB) return new Response("Sitemap database is unavailable",{status:503});
  await ensureNewsTable(env.DB);
  const rows = newsOnly
    ? await env.DB.prepare("SELECT title,slug,published_at FROM news_posts WHERE status='published' AND published_at >= datetime('now','-2 days') ORDER BY published_at DESC").all()
    : await env.DB.prepare("SELECT slug,published_at,updated_at FROM news_posts WHERE status='published' ORDER BY published_at DESC").all();
  const items = rows.results || [];
  const urls = newsOnly ? items.map(item => {
    const date = item.published_at || new Date().toISOString();
    return `<url><loc>https://aghino24.ir/news/${encodeURIComponent(item.slug)}</loc><news:news><news:publication><news:name>آگهینو</news:name><news:language>fa</news:language></news:publication><news:publication_date>${xmlEscape(date)}</news:publication_date><news:title>${xmlEscape(item.title)}</news:title></news:news></url>`;
  }).join("") : [
    '<url><loc>https://aghino24.ir/</loc></url>',
    '<url><loc>https://aghino24.ir/news</loc></url>',
    ...items.map(item => `<url><loc>https://aghino24.ir/news/${encodeURIComponent(item.slug)}</loc><lastmod>${xmlEscape(item.updated_at || item.published_at || new Date().toISOString())}</lastmod></url>`)
  ].join("");
  const xml = newsOnly
    ? '<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:news="http://www.google.com/schemas/sitemap-news/0.9">'+urls+'</urlset>'
    : '<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">'+urls+'</urlset>';
  return new Response(xml,{headers:{"content-type":"application/xml; charset=utf-8","cache-control":"public, max-age=300"}});
}

async function readJson(request, maxBytes = 12000) {
  const contentType = request.headers.get("Content-Type") || "";
  if (!contentType.toLowerCase().includes("application/json")) {
    return { error: "json_required", status: 415 };
  }
  const raw = await request.text();
  if (raw.length > maxBytes) return { error: "request_too_large", status: 413 };
  try {
    const value = JSON.parse(raw);
    if (!value || typeof value !== "object" || Array.isArray(value)) {
      return { error: "invalid_json", status: 400 };
    }
    return { value };
  } catch {
    return { error: "invalid_json", status: 400 };
  }
}

async function verifiedUser(request, env) {
  const authorization = request.headers.get("Authorization") || "";
  const match = authorization.match(/^Bearer\s+(.+)$/i);
  if (!match) return { error: "unauthorized", status: 401 };
  if (!env.SUPABASE_URL || !env.SUPABASE_PUBLISHABLE_KEY) {
    return { error: "auth_configuration_missing", status: 503 };
  }

  const response = await fetch(env.SUPABASE_URL.replace(/\/$/, "") + "/auth/v1/user", {
    headers: {
      apikey: env.SUPABASE_PUBLISHABLE_KEY,
      Authorization: "Bearer " + match[1],
    },
  });
  if (!response.ok) return { error: "invalid_session", status: 401 };

  const user = await response.json();
  const emailConfirmed = Boolean(user.email && (user.email_confirmed_at || user.confirmed_at));
  const phoneConfirmed = Boolean(user.phone && user.phone_confirmed_at);
  if (!user.id || (!emailConfirmed && !phoneConfirmed)) {
    return { error: "identity_not_confirmed", status: 403 };
  }
  return { user };
}

async function ensureProfile(db, authUser) {
  const email = cleanText(authUser.email, 254).toLowerCase() || null;
  const phone = cleanText(authUser.phone, 20) || null;
  const metaName = authUser.user_metadata && (
    authUser.user_metadata.full_name || authUser.user_metadata.name
  );
  const fallbackName = email ? email.split("@")[0] : (phone || "کاربر آگهینو");
  const displayName = cleanText(metaName, 80) || fallbackName.slice(0, 80);

  await db.prepare(
    `INSERT OR IGNORE INTO users (id, email, phone, display_name)
     VALUES (?, ?, ?, ?)`
  ).bind(authUser.id, email, phone, displayName).run();

  if (phone) {
    await db.prepare(
      "UPDATE users SET phone = ? WHERE id = ? AND (phone IS NULL OR phone = '')"
    ).bind(phone, authUser.id).run();
  }

  const profile = await db.prepare(
    "SELECT id, email, phone, display_name, avatar_url, role, status, created_at FROM users WHERE id = ?"
  ).bind(authUser.id).first();

  if (!profile) throw new Error("profile_create_failed");
  if (profile.status !== "active") return { suspended: true };
  return profile;
}

async function verifiedAdmin(request, env) {
  const auth = await verifiedUser(request, env);
  if (auth.error) return auth;
  const allowed = (env.ADMIN_EMAILS || '').split(',').map(x => x.trim().toLowerCase()).filter(Boolean);
  const email = cleanText(auth.user.email, 254).toLowerCase();
  if (!allowed.length || !allowed.includes(email)) return { error: 'admin_forbidden', status: 403 };
  return { user: auth.user };
}

async function authenticatedProfile(request, env) {
  const auth = await verifiedUser(request, env);
  if (auth.error) return auth;
  const profile = await ensureProfile(env.DB, auth.user);
  if (profile.suspended) return { error: "account_suspended", status: 403 };
  return { profile };
}

function validPrice(body, allowedPriceTypes) {
  const priceType = cleanText(body.price_type, 20) || "fixed";
  let price = body.price === "" || body.price === null || body.price === undefined
    ? null : Number(body.price);
  if (!allowedPriceTypes.includes(priceType)) return { error: "price_type_invalid" };
  if (price !== null && (!Number.isSafeInteger(price) || price < 0 || price > 9000000000000000)) {
    return { error: "price_invalid" };
  }
  if (priceType === "fixed" && price === null) {
    return { error: "price_required" };
  }
  if (["free", "contact"].includes(priceType)) price = null;
  return { priceType, price };
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);


    if (url.pathname === "/news" || url.pathname === "/news/" || url.pathname === "/news.html" || /^\/news\/[a-z0-9]+(?:-[a-z0-9]+)*$/i.test(url.pathname)) {
      try { return await serveNews(request, env, url); }
      catch (error) { return new Response("امکان دریافت اخبار وجود ندارد",{status:503,headers:{"content-type":"text/plain; charset=utf-8"}}); }
    }
    if (url.pathname === "/sitemap.xml") {
      try { return await serveSitemap(env, false); }
      catch (error) { return new Response("Sitemap unavailable",{status:503}); }
    }
    if (url.pathname === "/news-sitemap.xml") {
      try { return await serveSitemap(env, true); }
      catch (error) { return new Response("News sitemap unavailable",{status:503}); }
    }
    if (url.pathname === "/robots.txt" && request.method === "GET") {
      return new Response("User-agent: *\nAllow: /\nDisallow: /api/\nDisallow: /admin-content.html\nSitemap: https://aghino24.ir/sitemap.xml\nSitemap: https://aghino24.ir/news-sitemap.xml\n",{headers:{"content-type":"text/plain; charset=utf-8","cache-control":"public, max-age=3600"}});
    }

    // The Market TV page is the permanent public homepage.
    // Keep other pages (news, admin, and legacy HTML routes) available at their own URLs.
    if (url.pathname === "/" && env.ASSETS) {
      const marketTvUrl = new URL("/market-tv.html", url);
      const marketTvPage = await env.ASSETS.fetch(new Request(marketTvUrl.toString(), request));
      // Keep the site reachable if the optional Market TV asset has not been published yet.
      if (marketTvPage.status === 404) {
        const homeUrl = new URL("/index.html", url);
        return env.ASSETS.fetch(new Request(homeUrl.toString(), request));
      }
      return marketTvPage;
    }

    // Same-origin proxy for the public Nemuda real-estate API (avoids browser CORS failures).
    if (url.pathname.startsWith("/api/nemuda/") && request.method === "GET") {
      const upstreamPath = url.pathname.slice("/api/nemuda".length);
      const allowedPath =
        upstreamPath === "/meta" ||
        upstreamPath === "/real-estate/summary" ||
        /^\/real-estate\/places\/[A-Za-z0-9_-]+(?:\/children)?$/.test(upstreamPath);
      const propertyKind = url.searchParams.get("propertyKind") || "apartment";
      const dealType = url.searchParams.get("dealType") || "sell";
      const validKinds = ["apartment", "house", "land", "shop", "office"];
      const validDeals = ["sell", "rent", "stay"];
      if (!allowedPath || !validKinds.includes(propertyKind) || !validDeals.includes(dealType)) {
        return json({ ok: false, error: "nemuda_path_or_parameters_invalid" }, 400);
      }
      try {
        const upstreamUrl = new URL("https://api.nemuda.com/api/market" + upstreamPath);
        if (upstreamPath !== "/meta") {
          upstreamUrl.searchParams.set("propertyKind", propertyKind);
          upstreamUrl.searchParams.set("dealType", dealType);
        }
        const upstream = await fetch(upstreamUrl.toString(), {
          headers: { "accept": "application/json" },
          cf: { cacheTtl: 300, cacheEverything: true }
        });
        return new Response(upstream.body, {
          status: upstream.status,
          headers: {
            "content-type": upstream.headers.get("content-type") || "application/json; charset=utf-8",
            "cache-control": "public, max-age=60, s-maxage=300",
            "x-content-type-options": "nosniff"
          }
        });
      } catch (error) {
        return json({ ok: false, error: "nemuda_upstream_connection_failed" }, 502);
      }
    }

    // Public market feed must not depend on the D1 database binding.
    if (url.pathname === "/api/market-prices" && request.method === "GET") {
      try {
        const upstream = await fetch("https://nerkhara.com/api/v1/latest.json", {
          headers: { "accept": "application/json", "user-agent": "AghinoMarketTV/1.0" },
          cf: { cacheTtl: 60, cacheEverything: true }
        });
        if (!upstream.ok) {
          return json({ ok: false, error: "market_source_unavailable", status: upstream.status }, 502);
        }
        const data = await upstream.json();
        const items = Array.isArray(data?.items) ? data.items : [];
        if (!items.length) {
          return json({ ok: false, error: "market_source_format_invalid" }, 502);
        }
        return json({ ok: true, items, source: "NerkhAra", fetched_at: new Date().toISOString() });
      } catch (error) {
        return json({ ok: false, error: "market_source_connection_failed" }, 502);
      }
    }

    // Supabase Auth Send SMS Hook -> Arianet. Verify Supabase's signed webhook before sending OTP.
    if (url.pathname === "/api/auth/send-sms") {
      if (request.method !== "POST") {
        return new Response("Method Not Allowed", { status: 405, headers: { "Allow": "POST" } });
      }
      try {
        const hookSecret = env.SUPABASE_SEND_SMS_HOOK_SECRET || "";
        const arianetToken = env.ARIANET_API_TOKEN || "";
        if (!hookSecret.startsWith("v1,whsec_") || !arianetToken) {
          return json({ ok: false, error: "sms_hook_not_configured" }, 503);
        }
        const rawBody = await request.text();
        if (rawBody.length > 12000) return json({ ok: false, error: "request_too_large" }, 413);
        const webhookId = request.headers.get("webhook-id") || "";
        const webhookTimestamp = request.headers.get("webhook-timestamp") || "";
        const webhookSignature = request.headers.get("webhook-signature") || "";
        const timestampNumber = Number(webhookTimestamp);
        if (!webhookId || !webhookSignature || !Number.isFinite(timestampNumber) ||
            Math.abs(Date.now() / 1000 - timestampNumber) > 300) {
          return json({ ok: false, error: "invalid_webhook" }, 401);
        }

        let secretBytes;
        try {
          secretBytes = Uint8Array.from(
            atob(hookSecret.slice("v1,whsec_".length)),
            (char) => char.charCodeAt(0)
          );
        } catch {
          return json({ ok: false, error: "invalid_hook_secret" }, 500);
        }
        const signingKey = await crypto.subtle.importKey(
          "raw", secretBytes, { name: "HMAC", hash: "SHA-256" }, false, ["sign"]
        );
        const signedContent = new TextEncoder().encode(
          webhookId + "." + webhookTimestamp + "." + rawBody
        );
        const signatureBytes = new Uint8Array(
          await crypto.subtle.sign("HMAC", signingKey, signedContent)
        );
        let binarySignature = "";
        for (const byte of signatureBytes) binarySignature += String.fromCharCode(byte);
        const expectedSignature = btoa(binarySignature);
        const signatures = webhookSignature.split(" ").map((part) => part.split(","));
        const validSignature = signatures.some(([version, value]) => {
          if (version !== "v1" || !value || value.length !== expectedSignature.length) return false;
          let mismatch = 0;
          for (let i = 0; i < value.length; i++) mismatch |= value.charCodeAt(i) ^ expectedSignature.charCodeAt(i);
          return mismatch === 0;
        });
        if (!validSignature) return json({ ok: false, error: "invalid_webhook_signature" }, 401);

        let event;
        try { event = JSON.parse(rawBody); }
        catch { return json({ ok: false, error: "invalid_event" }, 400); }
        const phone = String(event?.user?.phone || "");
        const otp = String(event?.sms?.otp || "");
        let receptor = phone;
        if (/^\+989\d{9}$/.test(phone)) receptor = "0" + phone.slice(3);
        else if (/^989\d{9}$/.test(phone)) receptor = "0" + phone.slice(2);
        if (!/^09\d{9}$/.test(receptor) || !/^\d{4,10}$/.test(otp)) {
          return json({ ok: false, error: "invalid_sms_event" }, 400);
        }

        const smsResponse = await fetch("https://api.ariaservice.net/sms/v1/verify/lookup", {
          method: "POST",
          headers: {
            "Authorization": "Bearer " + arianetToken,
            "Content-Type": "application/json",
            "Idempotency-Key": webhookId
          },
          body: JSON.stringify({
            receptor,
            template: env.ARIANET_SMS_TEMPLATE || "AGHINO_LOGIN_OTP",
            tokens: { code: otp }
          })
        });
        if (!smsResponse.ok) {
          console.error("AGHINO_SMS", "provider_rejected", { status: smsResponse.status });
          return json({ ok: false, error: "sms_provider_rejected" }, 502);
        }
        return json({ ok: true }, 200);
      } catch (error) {
        console.error("AGHINO_SMS", "hook_failed", {
          name: error instanceof Error ? error.name : "UnknownError"
        });
        return json({ ok: false, error: "sms_hook_failed" }, 500);
      }
    }

    if (url.pathname.startsWith("/api/")) {
      if (!env.DB) {
        return json({ ok: false, error: "database_binding_missing" }, 503);
      }

      try {
        if (url.pathname === "/api/health" && request.method === "GET") {
          await env.DB.prepare("SELECT 1 AS ok").first();
          return json({ ok: true, app: "Aghino", database: "connected" });
        }

        await env.DB.prepare("CREATE TABLE IF NOT EXISTS conversations (id TEXT PRIMARY KEY, listing_id TEXT REFERENCES listings(id), domain_listing_id TEXT, buyer_id TEXT NOT NULL REFERENCES users(id), seller_id TEXT NOT NULL REFERENCES users(id), created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP)").run();
        await env.DB.prepare("CREATE TABLE IF NOT EXISTS messages (id TEXT PRIMARY KEY, conversation_id TEXT NOT NULL REFERENCES conversations(id) ON DELETE CASCADE, sender_id TEXT NOT NULL REFERENCES users(id), body TEXT NOT NULL, read_at TEXT, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP)").run();
        await env.DB.prepare("CREATE TABLE IF NOT EXISTS listing_contacts (listing_id TEXT PRIMARY KEY REFERENCES listings(id) ON DELETE CASCADE, phone_number TEXT NOT NULL, phone_public INTEGER NOT NULL DEFAULT 0)").run();
        await env.DB.prepare("CREATE TABLE IF NOT EXISTS lawyer_profiles (id TEXT PRIMARY KEY, owner_user_id TEXT NOT NULL REFERENCES users(id), full_name TEXT NOT NULL, office_name TEXT, license_number TEXT NOT NULL, phone TEXT NOT NULL, province TEXT, city TEXT, address TEXT, specialties TEXT NOT NULL, description TEXT, status TEXT NOT NULL DEFAULT 'pending', license_verified INTEGER NOT NULL DEFAULT 0, created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')), updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')))").run();
        await env.DB.prepare("CREATE INDEX IF NOT EXISTS idx_lawyer_profiles_public ON lawyer_profiles(status, city, full_name)").run();
        if (url.pathname === "/api/lawyers" && request.method === "GET") {
          const q = cleanText(url.searchParams.get("q"), 100);
          const city = cleanText(url.searchParams.get("city"), 80);
          const specialty = cleanText(url.searchParams.get("specialty"), 80);
          const where = ["status = 'approved'"];
          const binds = [];
          if (q) { where.push("(full_name LIKE ? OR office_name LIKE ? OR specialties LIKE ?)"); const term = "%" + q + "%"; binds.push(term, term, term); }
          if (city) { where.push("city LIKE ?"); binds.push("%" + city + "%"); }
          if (specialty) { where.push("specialties LIKE ?"); binds.push("%" + specialty + "%"); }
          binds.push(50);
          const rows = await env.DB.prepare("SELECT id,full_name,office_name,phone,province,city,address,specialties,description,license_verified,created_at FROM lawyer_profiles WHERE " + where.join(" AND ") + " ORDER BY license_verified DESC, full_name COLLATE NOCASE LIMIT ?").bind(...binds).all();
          return json({ok:true,items:rows.results||[]});
        }
        if (url.pathname === "/api/lawyers" && request.method === "POST") {
          const auth = await authenticatedProfile(request, env);
          if (auth.error) return json({ok:false,error:auth.error},auth.status);
          const parsed = await readJson(request, 8000);
          if (parsed.error) return json({ok:false,error:parsed.error},parsed.status);
          const body = parsed.value;
          const fullName = cleanText(body.full_name,100);
          const officeName = cleanText(body.office_name,120);
          const licenseNumber = cleanText(body.license_number,60);
          const phone = cleanText(body.phone,20).replace(/[\\s-]/g,"");
          const province = cleanText(body.province,80);
          const city = cleanText(body.city,80);
          const address = cleanText(body.address,300);
          const specialties = cleanText(body.specialties,500);
          const description = cleanText(body.description,1500);
          if (fullName.length < 3 || licenseNumber.length < 3 || !/^09[0-9]{9}$/.test(phone) || city.length < 2 || specialties.length < 2) return json({ok:false,error:"lawyer_fields_invalid"},400);
          const id = crypto.randomUUID();
          await env.DB.prepare("INSERT INTO lawyer_profiles (id,owner_user_id,full_name,office_name,license_number,phone,province,city,address,specialties,description,status,license_verified) VALUES (?,?,?,?,?,?,?,?,?,?,?,'pending',0)").bind(id,auth.profile.id,fullName,officeName||null,licenseNumber,phone,province||null,city,address||null,specialties,description||null).run();
          return json({ok:true,id,status:"pending",message:"اطلاعات برای بررسی مدیران ارسال شد."},201);
        }
        if (url.pathname === "/api/admin/lawyers" && request.method === "GET") {
          const admin = await verifiedAdmin(request,env);
          if (admin.error) return json({ok:false,error:admin.error},admin.status);
          const rows = await env.DB.prepare("SELECT id,full_name,office_name,license_number,phone,province,city,address,specialties,description,created_at FROM lawyer_profiles WHERE status='pending' ORDER BY created_at ASC LIMIT 100").all();
          return json({ok:true,items:rows.results||[]});
        }
        if (url.pathname === "/api/admin/lawyers/review" && request.method === "POST") {
          const admin = await verifiedAdmin(request,env);
          if (admin.error) return json({ok:false,error:admin.error},admin.status);
          const parsed = await readJson(request,2000);
          if (parsed.error) return json({ok:false,error:parsed.error},parsed.status);
          const id = cleanText(parsed.value.id,80);
          const status = cleanText(parsed.value.status,20);
          if (!id || !["approved","rejected"].includes(status)) return json({ok:false,error:"lawyer_review_invalid"},400);
          const result = await env.DB.prepare("UPDATE lawyer_profiles SET status=?,license_verified=?,updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id=? AND status='pending'").bind(status,status==="approved"?1:0,id).run();
          if (!result.meta || !result.meta.changes) return json({ok:false,error:"lawyer_not_pending"},404);
          return json({ok:true,status});
        }
        if (url.pathname === "/api/conversations" && request.method === "POST") {
          const auth = await authenticatedProfile(request, env); if (auth.error) return json({ok:false,error:auth.error},auth.status);
          const parsed = await readJson(request); if (parsed.error) return json({ok:false,error:parsed.error},parsed.status);
          const listingId = cleanText(parsed.value.listing_id,80);
          const listing = await env.DB.prepare("SELECT id,seller_id,title FROM listings WHERE id=? AND status='published'").bind(listingId).first();
          if (!listing) return json({ok:false,error:"listing_not_found"},404);
          if (listing.seller_id === auth.profile.id) return json({ok:false,error:"cannot_message_self"},400);
          let conv = await env.DB.prepare("SELECT id FROM conversations WHERE listing_id=? AND buyer_id=? AND seller_id=? ORDER BY created_at DESC LIMIT 1").bind(listingId,auth.profile.id,listing.seller_id).first();
          if (!conv) { const id=crypto.randomUUID(); await env.DB.prepare("INSERT INTO conversations (id,listing_id,buyer_id,seller_id) VALUES (?,?,?,?)").bind(id,listingId,auth.profile.id,listing.seller_id).run(); conv={id}; }
          return json({ok:true,conversation_id:conv.id,listing_title:listing.title});
        }
        if (url.pathname === "/api/conversations" && request.method === "GET") {
          const auth=await authenticatedProfile(request,env); if(auth.error)return json({ok:false,error:auth.error},auth.status);
          const rows=await env.DB.prepare("SELECT c.id,c.listing_id,l.title AS listing_title,(SELECT body FROM messages m WHERE m.conversation_id=c.id ORDER BY m.created_at DESC LIMIT 1) AS last_message FROM conversations c LEFT JOIN listings l ON l.id=c.listing_id WHERE c.buyer_id=? OR c.seller_id=? ORDER BY c.updated_at DESC LIMIT 50").bind(auth.profile.id,auth.profile.id).all();
          return json({ok:true,items:rows.results||[]});
        }
        const chatMatch=url.pathname.match(/^\/api\/conversations\/([a-f0-9-]+)\/messages$/i);
        if(chatMatch && (request.method==="GET" || request.method==="POST")) {
          const auth=await authenticatedProfile(request,env); if(auth.error)return json({ok:false,error:auth.error},auth.status);
          const conv=await env.DB.prepare("SELECT id FROM conversations WHERE id=? AND (buyer_id=? OR seller_id=?)").bind(chatMatch[1],auth.profile.id,auth.profile.id).first();
          if(!conv)return json({ok:false,error:"conversation_not_found"},404);
          if(request.method==="GET"){const rows=await env.DB.prepare("SELECT id,sender_id,body,created_at FROM messages WHERE conversation_id=? ORDER BY created_at ASC LIMIT 200").bind(chatMatch[1]).all();return json({ok:true,items:rows.results||[]});}
          const parsed=await readJson(request,5000);if(parsed.error)return json({ok:false,error:parsed.error},parsed.status);
          const body=cleanText(parsed.value.body,2000);if(!body)return json({ok:false,error:"message_required"},400);
          const id=crypto.randomUUID();await env.DB.prepare("INSERT INTO messages (id,conversation_id,sender_id,body) VALUES (?,?,?,?)").bind(id,chatMatch[1],auth.profile.id,body).run();
          await env.DB.prepare("UPDATE conversations SET updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id=?").bind(chatMatch[1]).run();return json({ok:true,id},201);
        }
        if (url.pathname === "/api/listings" && request.method === "GET") {
          const limit = boundedInt(url.searchParams.get("limit"), 24, 1, 60);
          const offset = boundedInt(url.searchParams.get("offset"), 0, 0, 10000);
          const category = cleanText(url.searchParams.get("category"), 60);
          const city = cleanText(url.searchParams.get("city"), 80);
          const where = ["status = 'published'"];
          const binds = [];
          if (category) { where.push("category = ?"); binds.push(category); }
          if (city) { where.push("city = ?"); binds.push(city); }
          binds.push(limit, offset);
          const rows = await env.DB.prepare(
            `SELECT l.id, l.category, l.title, l.description, l.price, l.price_type,
                    l.province, l.city, l.images_json, l.view_count, l.created_at,
                    CASE WHEN c.phone_public=1 THEN c.phone_number ELSE NULL END AS contact_phone
             FROM listings l LEFT JOIN listing_contacts c ON c.listing_id=l.id
             WHERE ${where.map(x => x.replace("status","l.status").replace("category","l.category").replace("city","l.city")).join(" AND ")}
             ORDER BY l.created_at DESC LIMIT ? OFFSET ?`
          ).bind(...binds).all();
          return json({ ok: true, items: rows.results || [], limit, offset });
        }

        if (url.pathname === "/api/domains" && request.method === "GET") {
          const limit = boundedInt(url.searchParams.get("limit"), 24, 1, 60);
          const offset = boundedInt(url.searchParams.get("offset"), 0, 0, 10000);
          const extension = cleanText(url.searchParams.get("extension"), 20).toLowerCase();
          const where = ["status = 'published'"];
          const binds = [];
          if (extension) { where.push("extension = ?"); binds.push(extension); }
          binds.push(limit, offset);
          const rows = await env.DB.prepare(
            `SELECT id, domain_name, extension, price, price_type, description, created_at
             FROM domain_listings WHERE ${where.join(" AND ")}
             ORDER BY created_at DESC LIMIT ? OFFSET ?`
          ).bind(...binds).all();
          return json({ ok: true, items: rows.results || [], limit, offset });
        }

        if (url.pathname === "/api/admin/agencies" && request.method === "GET") {
          const admin = await verifiedAdmin(request, env);
          if (admin.error) return json({ ok: false, error: admin.error }, admin.status);
          const rows = await env.DB.prepare(
            "SELECT a.id, a.office_name, a.license_number, a.phone, a.province, a.city, a.address, a.description, a.status, a.created_at, u.email AS owner_email FROM real_estate_agencies a LEFT JOIN users u ON u.id = a.owner_user_id WHERE a.status = 'pending' ORDER BY a.created_at ASC LIMIT 100"
          ).all();
          return json({ ok: true, items: rows.results || [] });
        }

        if (url.pathname === "/api/admin/agencies/review" && request.method === "POST") {
          const admin = await verifiedAdmin(request, env);
          if (admin.error) return json({ ok: false, error: admin.error }, admin.status);
          const parsed = await readJson(request, 3000);
          if (parsed.error) return json({ ok: false, error: parsed.error }, parsed.status);
          const id = cleanText(parsed.value.id, 80);
          const status = cleanText(parsed.value.status, 20);
          if (!id || !["approved", "rejected"].includes(status)) return json({ ok: false, error: "agency_review_invalid" }, 400);
          const result = await env.DB.prepare(
            "UPDATE real_estate_agencies SET status = ?, updated_at = strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id = ? AND status = 'pending'"
          ).bind(status, id).run();
          if (!result.meta || !result.meta.changes) return json({ ok: false, error: "agency_not_pending" }, 404);
          return json({ ok: true, status });
        }

        if (url.pathname === "/api/me/agency" && request.method === "GET") {
          const auth = await authenticatedProfile(request, env);
          if (auth.error) return json({ ok: false, error: auth.error }, auth.status);
          try {
            const agency = await env.DB.prepare(
              "SELECT id, office_name, license_number, phone, province, city, address, description, status, created_at, updated_at FROM real_estate_agencies WHERE owner_user_id = ? ORDER BY created_at DESC LIMIT 1"
            ).bind(auth.profile.id).first();
            return json({ ok: true, agency: agency || null });
          } catch (error) {
            return json({ ok: false, error: "agency_schema_not_ready", message: "ساختار پنل دفاتر املاک هنوز روی پایگاه داده فعال نشده است." }, 503);
          }
        }

        if (url.pathname === "/api/agencies" && request.method === "POST") {
          const auth = await authenticatedProfile(request, env);
          if (auth.error) return json({ ok: false, error: auth.error }, auth.status);
          const parsed = await readJson(request, 10000);
          if (parsed.error) return json({ ok: false, error: parsed.error }, parsed.status);
          const body = parsed.value;
          const officeName = cleanText(body.office_name, 120);
          const licenseNumber = cleanText(body.license_number, 80);
          const phone = cleanText(body.phone, 20).replace(/[\s-]/g, "");
          const province = cleanText(body.province, 80);
          const city = cleanText(body.city, 80);
          const address = cleanText(body.address, 500);
          const description = cleanText(body.description, 1000);
          if (officeName.length < 3 || !/^09[0-9]{9}$/.test(phone) || !province || !city || address.length < 5) {
            return json({ ok: false, error: "agency_fields_invalid" }, 400);
          }
          try {
            const existing = await env.DB.prepare(
              "SELECT id, office_name, status FROM real_estate_agencies WHERE owner_user_id = ? ORDER BY created_at DESC LIMIT 1"
            ).bind(auth.profile.id).first();
            if (existing) {
              if (existing.status !== "rejected") {
                return json({ ok: false, error: "agency_already_exists", agency: existing }, 409);
              }
              await env.DB.prepare(
                "UPDATE real_estate_agencies SET office_name = ?, license_number = ?, phone = ?, province = ?, city = ?, address = ?, description = ?, status = 'pending', updated_at = strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id = ? AND owner_user_id = ? AND status = 'rejected'"
              ).bind(officeName, licenseNumber || null, phone, province, city, address, description || null, existing.id, auth.profile.id).run();
              const agency = await env.DB.prepare(
                "SELECT id, office_name, license_number, phone, province, city, address, description, status, created_at, updated_at FROM real_estate_agencies WHERE id = ?"
              ).bind(existing.id).first();
              return json({ ok: true, agency, message: "agency_resubmitted_for_review" }, 200);
            }
            const id = crypto.randomUUID();
            await env.DB.prepare(
              "INSERT INTO real_estate_agencies (id, owner_user_id, office_name, license_number, phone, province, city, address, description, status) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending')"
            ).bind(id, auth.profile.id, officeName, licenseNumber || null, phone, province, city, address, description || null).run();
            await env.DB.prepare(
              "INSERT INTO real_estate_agency_members (agency_id, user_id, member_role, status) VALUES (?, ?, 'owner', 'active')"
            ).bind(id, auth.profile.id).run();
            const agency = await env.DB.prepare(
              "SELECT id, office_name, license_number, phone, province, city, address, description, status, created_at, updated_at FROM real_estate_agencies WHERE id = ?"
            ).bind(id).first();
            return json({ ok: true, agency, message: "agency_submitted_for_review" }, 201);
          } catch (error) {
            return json({ ok: false, error: "agency_schema_not_ready", message: "ساختار پنل دفاتر املاک هنوز روی پایگاه داده فعال نشده است." }, 503);
          }
        }

        if (url.pathname === "/api/me" && request.method === "GET") {
          const auth = await authenticatedProfile(request, env);
          if (auth.error) return json({ ok: false, error: auth.error }, auth.status);
          const counts = await env.DB.prepare(
            "SELECT COUNT(*) AS total FROM listings WHERE seller_id = ?"
          ).bind(auth.profile.id).first();
          return json({ ok: true, user: auth.profile, listing_count: counts?.total || 0 });
        }

        if (url.pathname === "/api/me/listings" && request.method === "GET") {
          const auth = await authenticatedProfile(request, env);
          if (auth.error) return json({ ok: false, error: auth.error }, auth.status);
          const rows = await env.DB.prepare(
            `SELECT id, category, title, description, price, price_type, province, city,
                    status, created_at, updated_at
             FROM listings WHERE seller_id = ?
             ORDER BY created_at DESC LIMIT 100`
          ).bind(auth.profile.id).all();
          return json({ ok: true, items: rows.results || [] });
        }

        const editListingMatch = url.pathname.match(/^\/api\/me\/listings\/([^/]+)$/);
        if (editListingMatch && request.method === "PATCH") {
          const auth = await authenticatedProfile(request, env);
          if (auth.error) return json({ ok: false, error: auth.error }, auth.status);
          const parsed = await readJson(request);
          if (parsed.error) return json({ ok: false, error: parsed.error }, parsed.status);
          const body = parsed.value;
          const category = cleanText(body.category, 60);
          const title = cleanText(body.title, 100);
          const description = cleanText(body.description, 3000);
          const province = cleanText(body.province, 80);
          const city = cleanText(body.city, 80);
          const contactPhone = cleanText(body.contact_phone, 20).replace(/[\s-]/g, "");
          const phonePublic = body.phone_public === true;
          if (contactPhone && !/^09[0-9]{9}$/.test(contactPhone)) {
            return json({ ok: false, error: "contact_phone_invalid" }, 400);
          }
          if (phonePublic && !contactPhone) {
            return json({ ok: false, error: "contact_phone_required" }, 400);
          }
          const pricing = validPrice(body, ["fixed", "negotiable", "free", "contact"]);
          if (!category || title.length < 4 || description.length < 10) {
            return json({ ok: false, error: "required_fields_invalid" }, 400);
          }
          if (pricing.error) return json({ ok: false, error: pricing.error }, 400);
          const result = await env.DB.prepare(
            `UPDATE listings
             SET category = ?, title = ?, description = ?, price = ?, price_type = ?,
                 province = ?, city = ?, status = 'pending',
                 updated_at = strftime('%Y-%m-%dT%H:%M:%fZ','now')
             WHERE id = ? AND seller_id = ?`
          ).bind(category, title, description, pricing.price, pricing.priceType,
            province || null, city || null, editListingMatch[1], auth.profile.id).run();
          if (!result.meta?.changes) return json({ ok: false, error: "listing_not_found" }, 404);
          if (contactPhone) {
            await env.DB.prepare(
              "INSERT INTO listing_contacts (listing_id, phone_number, phone_public) VALUES (?, ?, ?) ON CONFLICT(listing_id) DO UPDATE SET phone_number = excluded.phone_number, phone_public = excluded.phone_public"
            ).bind(editListingMatch[1], contactPhone, phonePublic ? 1 : 0).run();
          } else {
            await env.DB.prepare("DELETE FROM listing_contacts WHERE listing_id = ?").bind(editListingMatch[1]).run();
          }
          const item = await env.DB.prepare(
            "SELECT id, category, title, status, updated_at FROM listings WHERE id = ? AND seller_id = ?"
          ).bind(editListingMatch[1], auth.profile.id).first();
          return json({ ok: true, item, message: "listing_updated_for_review" });
        }

        if (url.pathname === "/api/me/domain-listings" && request.method === "GET") {
          const auth = await authenticatedProfile(request, env);
          if (auth.error) return json({ ok: false, error: auth.error }, auth.status);
          const rows = await env.DB.prepare(
            `SELECT id, domain_name, extension, price, price_type, description,
                    status, created_at, updated_at
             FROM domain_listings WHERE seller_id = ?
             ORDER BY created_at DESC LIMIT 100`
          ).bind(auth.profile.id).all();
          return json({ ok: true, items: rows.results || [] });
        }

        if (url.pathname === "/api/listings" && request.method === "POST") {
          const auth = await authenticatedProfile(request, env);
          if (auth.error) return json({ ok: false, error: auth.error }, auth.status);
          const parsed = await readJson(request);
          if (parsed.error) return json({ ok: false, error: parsed.error }, parsed.status);
          const body = parsed.value;
          const category = cleanText(body.category, 60);
          const title = cleanText(body.title, 100);
          const description = cleanText(body.description, 3000);
          const province = cleanText(body.province, 80);
          const city = cleanText(body.city, 80);
          const contactPhone = cleanText(body.contact_phone, 20).replace(/[\s-]/g, "");
          const phonePublic = body.phone_public === true;
          if (contactPhone && !/^09[0-9]{9}$/.test(contactPhone)) return json({ok:false,error:"contact_phone_invalid"},400);
          if (phonePublic && !contactPhone) return json({ok:false,error:"contact_phone_required"},400);
          const pricing = validPrice(body, ["fixed", "negotiable", "free", "contact"]);

          if (!category || title.length < 4 || description.length < 10) {
            return json({ ok: false, error: "required_fields_invalid" }, 400);
          }
          if (pricing.error) return json({ ok: false, error: pricing.error }, 400);

          const id = crypto.randomUUID();
          await env.DB.prepare(
            `INSERT INTO listings
              (id, seller_id, category, title, description, price, price_type, province, city, status)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending')`
          ).bind(
            id, auth.profile.id, category, title, description, pricing.price,
            pricing.priceType, province || null, city || null
          ).run();

          if (contactPhone) await env.DB.prepare("INSERT INTO listing_contacts (listing_id,phone_number,phone_public) VALUES (?,?,?)").bind(id,contactPhone,phonePublic?1:0).run();
          const item = await env.DB.prepare(
            "SELECT id, category, title, status, created_at FROM listings WHERE id = ? AND seller_id = ?"
          ).bind(id, auth.profile.id).first();
          return json({ ok: true, item, message: "listing_submitted_for_review" }, 201);
        }

        if (url.pathname.startsWith("/api/sim-listings") || url.pathname === "/api/me/sim-listings") {
          await env.DB.prepare("CREATE TABLE IF NOT EXISTS sim_listings (id TEXT PRIMARY KEY, seller_id TEXT NOT NULL REFERENCES users(id), phone_number TEXT NOT NULL UNIQUE, operator TEXT NOT NULL, sim_type TEXT NOT NULL, price INTEGER, price_type TEXT NOT NULL DEFAULT 'negotiable', description TEXT, status TEXT NOT NULL DEFAULT 'pending', created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')), updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')))").run();
          if (url.pathname === "/api/sim-listings" && request.method === "GET") {
            const rows = await env.DB.prepare("SELECT id, operator, sim_type, substr(phone_number, 1, 4) || '***' || substr(phone_number, -2) AS phone_masked, price, price_type, description, created_at FROM sim_listings WHERE status = 'published' ORDER BY created_at DESC LIMIT 60").all();
            return json({ ok: true, items: rows.results || [] });
          }
          if (url.pathname === "/api/me/sim-listings" && request.method === "GET") {
            const auth = await authenticatedProfile(request, env);
            if (auth.error) return json({ ok: false, error: auth.error }, auth.status);
            const rows = await env.DB.prepare("SELECT id, phone_number, operator, sim_type, price, price_type, description, status, created_at, updated_at FROM sim_listings WHERE seller_id = ? ORDER BY created_at DESC LIMIT 100").bind(auth.profile.id).all();
            return json({ ok: true, items: rows.results || [] });
          }
          if (url.pathname === "/api/sim-listings" && request.method === "POST") {
            const auth = await authenticatedProfile(request, env);
            if (auth.error) return json({ ok: false, error: auth.error }, auth.status);
            const parsed = await readJson(request);
            if (parsed.error) return json({ ok: false, error: parsed.error }, parsed.status);
            const body = parsed.value;
            const phone = cleanText(body.phone_number, 11);
            const operator = cleanText(body.operator, 30);
            const simType = cleanText(body.sim_type, 20);
            const description = cleanText(body.description, 1500);
            const pricing = validPrice(body, ["fixed", "negotiable", "contact"]);
            if (!/^09[0-9]{9}$/.test(phone)) return json({ ok: false, error: "sim_number_invalid" }, 400);
            if (!["همراه اول", "ایرانسل", "رایتل"].includes(operator) || !["دائمی", "اعتباری"].includes(simType)) return json({ ok: false, error: "sim_fields_invalid" }, 400);
            if (pricing.error) return json({ ok: false, error: pricing.error }, 400);
            const id = crypto.randomUUID();
            try {
              await env.DB.prepare("INSERT INTO sim_listings (id, seller_id, phone_number, operator, sim_type, price, price_type, description, status) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'pending')").bind(id, auth.profile.id, phone, operator, simType, pricing.price, pricing.priceType, description || null).run();
            } catch (error) {
              if (String(error && error.message || "").toLowerCase().includes("unique")) return json({ ok: false, error: "sim_duplicate" }, 409);
              throw error;
            }
            const item = await env.DB.prepare("SELECT id, operator, sim_type, status, created_at FROM sim_listings WHERE id = ? AND seller_id = ?").bind(id, auth.profile.id).first();
            return json({ ok: true, item, message: "sim_submitted_for_review" }, 201);
          }
        }
        if (url.pathname === "/api/domain-listings" && request.method === "POST") {
          const auth = await authenticatedProfile(request, env);
          if (auth.error) return json({ ok: false, error: auth.error }, auth.status);
          const parsed = await readJson(request);
          if (parsed.error) return json({ ok: false, error: parsed.error }, parsed.status);
          const body = parsed.value;
          const domainName = cleanText(body.domain_name, 253).toLowerCase();
          const extension = cleanText(body.extension, 20).toLowerCase();
          const description = cleanText(body.description, 2000);
          const pricing = validPrice(body, ["fixed", "negotiable", "contact"]);

          if (!/^(?=.{1,253}$)([a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/.test(domainName)) {
            return json({ ok: false, error: "domain_name_invalid" }, 400);
          }
          if (!extension || !domainName.endsWith(extension) || !/^\.[a-z]{2,63}$/.test(extension)) {
            return json({ ok: false, error: "domain_extension_invalid" }, 400);
          }
          if (pricing.error) return json({ ok: false, error: pricing.error }, 400);

          const id = crypto.randomUUID();
          await env.DB.prepare(
            `INSERT INTO domain_listings
              (id, seller_id, domain_name, extension, price, price_type, description, status)
             VALUES (?, ?, ?, ?, ?, ?, ?, 'pending')`
          ).bind(
            id, auth.profile.id, domainName, extension, pricing.price,
            pricing.priceType, description || null
          ).run();

          const item = await env.DB.prepare(
            "SELECT id, domain_name, extension, status, created_at FROM domain_listings WHERE id = ? AND seller_id = ?"
          ).bind(id, auth.profile.id).first();
          return json({ ok: true, item, message: "domain_submitted_for_review" }, 201);
        }


        if (url.pathname.startsWith('/api/aghino-tv')) {
          await env.DB.prepare("CREATE TABLE IF NOT EXISTS aghino_tv_programs (id TEXT PRIMARY KEY, title TEXT NOT NULL, channel TEXT NOT NULL, video_url TEXT NOT NULL, embed_url TEXT NOT NULL, description TEXT, status TEXT NOT NULL DEFAULT 'draft', sort_order INTEGER NOT NULL DEFAULT 0, created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')), updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')))").run();
          if (url.pathname === '/api/aghino-tv' && request.method === 'GET') {
            const rows = await env.DB.prepare("SELECT id,title,channel,video_url,embed_url,description,sort_order,created_at FROM aghino_tv_programs WHERE status='published' ORDER BY sort_order ASC,created_at DESC LIMIT 200").all();
            return json({ok:true,items:rows.results||[]});
          }
          if (url.pathname === '/api/aghino-tv/admin' && request.method === 'GET') {
            const admin = await verifiedAdmin(request, env);
            if (admin.error) return json({ok:false,error:admin.error},admin.status);
            const rows = await env.DB.prepare("SELECT id,title,channel,video_url,description,status,sort_order,created_at FROM aghino_tv_programs ORDER BY sort_order ASC,created_at DESC LIMIT 300").all();
            return json({ok:true,items:rows.results||[]});
          }
          if (url.pathname === '/api/aghino-tv/admin' && request.method === 'POST') {
            const admin = await verifiedAdmin(request, env);
            if (admin.error) return json({ok:false,error:admin.error},admin.status);
            const parsed = await readJson(request);
            if (parsed.error) return json({ok:false,error:parsed.error},parsed.status);
            const body = parsed.value;
            const title = cleanText(body.title,120);
            const description = cleanText(body.description,500);
            const channel = cleanText(body.channel,24);
            const videoUrl = cleanText(body.video_url,1000);
            const sortOrder = boundedInt(body.sort_order,0,0,10000);
            const status = body.status === 'published' ? 'published' : 'draft';
            if (title.length < 2 || !['movie','series','documentary'].includes(channel) || !videoUrl) return json({ok:false,error:'required_fields_invalid'},400);
            let parsedUrl;
            try { parsedUrl = new URL(videoUrl); } catch { return json({ok:false,error:'video_url_invalid'},400); }
            if (parsedUrl.protocol !== 'https:') return json({ok:false,error:'video_url_invalid'},400);
            const host = parsedUrl.hostname.toLowerCase();
            let embedUrl = '';
            if (host === 'youtu.be' || host === 'youtube.com' || host.endsWith('.youtube.com')) {
              const videoId = host === 'youtu.be' ? parsedUrl.pathname.split('/').filter(Boolean)[0] : (parsedUrl.searchParams.get('v') || parsedUrl.pathname.match(/\/(?:embed|shorts)\/([A-Za-z0-9_-]+)/)?.[1]);
              if (!videoId || !/^[A-Za-z0-9_-]{6,20}$/.test(videoId)) return json({ok:false,error:'video_url_invalid'},400);
              embedUrl = 'https://www.youtube-nocookie.com/embed/' + videoId;
            } else if (host === 'aparat.com' || host.endsWith('.aparat.com')) {
              const match = parsedUrl.pathname.match(/\/v\/([A-Za-z0-9_-]+)/);
              if (!match) return json({ok:false,error:'video_url_invalid'},400);
              embedUrl = 'https://www.aparat.com/video/video/embed/videohash/' + match[1] + '/vt/frame';
            } else if (/\.(mp4|webm)(\?|#|$)/i.test(parsedUrl.pathname+parsedUrl.search)) {
              embedUrl = videoUrl;
            } else return json({ok:false,error:'video_provider_not_supported'},400);
            const id = cleanText(body.id,80) || crypto.randomUUID();
            await env.DB.prepare("INSERT INTO aghino_tv_programs (id,title,channel,video_url,embed_url,description,status,sort_order) VALUES (?,?,?,?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET title=excluded.title,channel=excluded.channel,video_url=excluded.video_url,embed_url=excluded.embed_url,description=excluded.description,status=excluded.status,sort_order=excluded.sort_order,updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now')").bind(id,title,channel,videoUrl,embedUrl,description,status,sortOrder).run();
            return json({ok:true,id,message:'aghino_tv_program_saved'},201);
          }
          if (url.pathname === '/api/aghino-tv/admin' && request.method === 'DELETE') {
            const admin = await verifiedAdmin(request, env);
            if (admin.error) return json({ok:false,error:admin.error},admin.status);
            const id = cleanText(url.searchParams.get('id'),80);
            if (!id) return json({ok:false,error:'program_id_required'},400);
            await env.DB.prepare("DELETE FROM aghino_tv_programs WHERE id=?").bind(id).run();
            return json({ok:true});
          }
        }

        if (url.pathname.startsWith('/api/market-tv')) {
          await env.DB.prepare("CREATE TABLE IF NOT EXISTS market_tv_videos (id TEXT PRIMARY KEY, title TEXT NOT NULL, description TEXT NOT NULL, category TEXT NOT NULL, video_url TEXT NOT NULL, embed_url TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'draft', created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')), updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')))").run();
          if (url.pathname === '/api/market-tv' && request.method === 'GET') {
            const rows = await env.DB.prepare("SELECT id,title,description,category,video_url,embed_url,created_at FROM market_tv_videos WHERE status='published' ORDER BY created_at DESC LIMIT 100").all();
            return json({ok:true,items:rows.results||[]});
          }
          if (url.pathname === '/api/market-tv/admin' && request.method === 'GET') {
            const admin = await verifiedAdmin(request, env);
            if (admin.error) return json({ok:false,error:admin.error},admin.status);
            const rows = await env.DB.prepare("SELECT id,title,description,category,video_url,status,created_at FROM market_tv_videos ORDER BY created_at DESC LIMIT 200").all();
            return json({ok:true,items:rows.results||[]});
          }
          if (url.pathname === '/api/market-tv/admin' && request.method === 'POST') {
            const admin = await verifiedAdmin(request, env);
            if (admin.error) return json({ok:false,error:admin.error},admin.status);
            const parsed = await readJson(request);
            if (parsed.error) return json({ok:false,error:parsed.error},parsed.status);
            const body = parsed.value;
            const title = cleanText(body.title,120);
            const description = cleanText(body.description,1200);
            const category = cleanText(body.category,60);
            const videoUrl = cleanText(body.video_url,500);
            const status = body.status === 'published' ? 'published' : 'draft';
            if (title.length < 4 || description.length < 8 || !category || !videoUrl) return json({ok:false,error:'required_fields_invalid'},400);
            let parsedUrl;
            try { parsedUrl = new URL(videoUrl); } catch { return json({ok:false,error:'video_url_invalid'},400); }
            if (parsedUrl.protocol !== 'https:') return json({ok:false,error:'video_url_invalid'},400);
            const host = parsedUrl.hostname.toLowerCase();
            let embedUrl = '';
            if (host === 'youtu.be' || host === 'youtube.com' || host.endsWith('.youtube.com')) {
              const videoId = host === 'youtu.be' ? parsedUrl.pathname.split('/').filter(Boolean)[0] : (parsedUrl.searchParams.get('v') || parsedUrl.pathname.match(/\/(?:embed|shorts)\/([A-Za-z0-9_-]+)/)?.[1]);
              if (!videoId || !/^[A-Za-z0-9_-]{6,20}$/.test(videoId)) return json({ok:false,error:'video_url_invalid'},400);
              embedUrl = 'https://www.youtube-nocookie.com/embed/' + videoId;
            } else if (host === 'aparat.com' || host.endsWith('.aparat.com')) {
              const match = parsedUrl.pathname.match(/\/v\/([A-Za-z0-9_-]+)/);
              if (!match) return json({ok:false,error:'video_url_invalid'},400);
              embedUrl = 'https://www.aparat.com/video/video/embed/videohash/' + match[1] + '/vt/frame';
            } else return json({ok:false,error:'video_provider_not_supported'},400);
            const id = cleanText(body.id,80) || crypto.randomUUID();
            await env.DB.prepare("INSERT INTO market_tv_videos (id,title,description,category,video_url,embed_url,status) VALUES (?,?,?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET title=excluded.title,description=excluded.description,category=excluded.category,video_url=excluded.video_url,embed_url=excluded.embed_url,status=excluded.status,updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now')").bind(id,title,description,category,videoUrl,embedUrl,status).run();
            return json({ok:true,id,message:'video_published'},201);
          }
          if (url.pathname === '/api/market-tv/admin' && request.method === 'DELETE') {
            const admin = await verifiedAdmin(request, env);
            if (admin.error) return json({ok:false,error:admin.error},admin.status);
            const id = cleanText(url.searchParams.get('id'),80);
            if (!id) return json({ok:false,error:'video_id_required'},400);
            await env.DB.prepare("DELETE FROM market_tv_videos WHERE id=?").bind(id).run();
            return json({ok:true});
          }
        }

        if (url.pathname.startsWith('/api/playlist')) {
          await env.DB.prepare("CREATE TABLE IF NOT EXISTS playlist_tracks (id TEXT PRIMARY KEY, title TEXT NOT NULL, artist TEXT NOT NULL, audio_url TEXT NOT NULL, sort_order INTEGER NOT NULL DEFAULT 0, status TEXT NOT NULL DEFAULT 'published', created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')))").run();
          if (url.pathname === '/api/playlist' && request.method === 'GET') {
            const rows = await env.DB.prepare("SELECT id,title,artist,audio_url,sort_order FROM playlist_tracks WHERE status='published' ORDER BY sort_order ASC, created_at ASC LIMIT 200").all();
            return json({ok:true,items:rows.results||[]});
          }
          if (url.pathname === '/api/playlist/admin' && request.method === 'GET') {
            const admin = await verifiedAdmin(request, env);
            if (admin.error) return json({ok:false,error:admin.error},admin.status);
            const rows = await env.DB.prepare("SELECT id,title,artist,audio_url,sort_order,status,created_at FROM playlist_tracks ORDER BY sort_order ASC,created_at ASC LIMIT 300").all();
            return json({ok:true,items:rows.results||[]});
          }
          if (url.pathname === '/api/playlist/admin' && request.method === 'POST') {
            const admin = await verifiedAdmin(request, env);
            if (admin.error) return json({ok:false,error:admin.error},admin.status);
            const parsed = await readJson(request);
            if (parsed.error) return json({ok:false,error:parsed.error},parsed.status);
            const body = parsed.value;
            const title = cleanText(body.title,120);
            const artist = cleanText(body.artist,100);
            const audioUrl = cleanText(body.audio_url,1000);
            const sortOrder = boundedInt(body.sort_order,0,0,10000);
            if (title.length < 2 || artist.length < 2 || !audioUrl) return json({ok:false,error:'required_fields_invalid'},400);
            let audioPath = '';
            if (audioUrl.startsWith('/media/')) {
              audioPath = audioUrl;
            } else {
              let parsedAudio;
              try { parsedAudio = new URL(audioUrl); } catch { return json({ok:false,error:'audio_url_invalid'},400); }
              if (parsedAudio.protocol !== 'https:' || !/\.(mp3|m4a|aac|ogg|wav|mp4)$/i.test(parsedAudio.pathname)) return json({ok:false,error:'audio_url_must_be_direct_media'},400);
              audioPath = parsedAudio.toString();
            }
            if (audioPath.startsWith('/media/') && !/\.(mp3|m4a|aac|ogg|wav|mp4)(\?.*)?$/i.test(audioPath)) return json({ok:false,error:'audio_url_must_be_direct_media'},400);
            const id = cleanText(body.id,80) || crypto.randomUUID();
            await env.DB.prepare("INSERT INTO playlist_tracks (id,title,artist,audio_url,sort_order,status) VALUES (?,?,?,?,?,'published') ON CONFLICT(id) DO UPDATE SET title=excluded.title,artist=excluded.artist,audio_url=excluded.audio_url,sort_order=excluded.sort_order,status='published'").bind(id,title,artist,audioPath,sortOrder).run();
            return json({ok:true,id,message:'playlist_track_saved'},201);
          }
          if (url.pathname === '/api/playlist/admin' && request.method === 'DELETE') {
            const admin = await verifiedAdmin(request, env);
            if (admin.error) return json({ok:false,error:admin.error},admin.status);
            const id = cleanText(url.searchParams.get('id'),80);
            if (!id) return json({ok:false,error:'track_id_required'},400);
            await env.DB.prepare("DELETE FROM playlist_tracks WHERE id=?").bind(id).run();
            return json({ok:true});
          }
        }

        if (url.pathname === '/api/news' || url.pathname === '/api/admin/news') {
          await env.DB.prepare("CREATE TABLE IF NOT EXISTS news_posts (id TEXT PRIMARY KEY, title TEXT NOT NULL, slug TEXT NOT NULL UNIQUE, summary TEXT NOT NULL, body TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'draft', author_email TEXT, created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')), updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')), published_at TEXT)").run();
          if (url.pathname === '/api/news' && request.method === 'GET') {
            const rows = await env.DB.prepare("SELECT id, title, slug, summary, body, published_at FROM news_posts WHERE status = 'published' ORDER BY published_at DESC LIMIT 30").all();
            return json({ ok: true, items: rows.results || [] });
          }
          if (url.pathname === '/api/admin/news' && request.method === 'GET') {
            const admin = await verifiedAdmin(request, env);
            if (admin.error) return json({ ok: false, error: admin.error }, admin.status);
            const rows = await env.DB.prepare("SELECT id, title, slug, summary, body, status, created_at, published_at FROM news_posts ORDER BY created_at DESC LIMIT 100").all();
            return json({ ok: true, items: rows.results || [] });
          }
          if (url.pathname === '/api/admin/news' && request.method === 'DELETE') {
            const admin = await verifiedAdmin(request, env);
            if (admin.error) return json({ ok: false, error: admin.error }, admin.status);
            const id = cleanText(url.searchParams.get('id'), 80);
            if (!id) return json({ ok: false, error: 'news_id_required' }, 400);
            const result = await env.DB.prepare("DELETE FROM news_posts WHERE id = ?").bind(id).run();
            if (!result.meta || result.meta.changes !== 1) return json({ ok: false, error: 'news_not_found' }, 404);
            return json({ ok: true, id, deleted: true });
          }
          if (url.pathname === '/api/admin/news' && request.method === 'POST') {
            const admin = await verifiedAdmin(request, env);
            if (admin.error) return json({ ok: false, error: admin.error }, admin.status);
            const parsed = await readJson(request, 30000);
            if (parsed.error) return json({ ok: false, error: parsed.error }, parsed.status);
            const status = cleanText(parsed.value.status, 20) || 'draft';
            if (!['draft','published'].includes(status)) return json({ ok: false, error: 'news_fields_invalid' }, 400);
            const now = new Date().toISOString();
            const existingId = cleanText(parsed.value.id, 80);
            if (existingId) {
              const existing = await env.DB.prepare("SELECT id FROM news_posts WHERE id = ?").bind(existingId).first();
              if (!existing) return json({ ok: false, error: 'news_not_found' }, 404);
              const hasContent = ['title','slug','summary','body'].some(key => Object.prototype.hasOwnProperty.call(parsed.value, key));
              if (hasContent) {
                const title = cleanText(parsed.value.title, 140);
                const slug = cleanText(parsed.value.slug, 100).toLowerCase();
                const summary = cleanText(parsed.value.summary, 300);
                const body = cleanText(parsed.value.body, 12000);
                if (title.length < 4 || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug) || summary.length < 10 || body.length < 30) return json({ ok: false, error: 'news_fields_invalid' }, 400);
                try {
                  await env.DB.prepare("UPDATE news_posts SET title=?,slug=?,summary=?,body=?,status=?,updated_at=?,published_at=? WHERE id=?").bind(title,slug,summary,body,status,now,status==='published'?now:null,existingId).run();
                } catch (error) {
                  if (String(error && error.message || '').toLowerCase().includes('unique')) return json({ ok: false, error: 'news_slug_exists' }, 409);
                  throw error;
                }
              } else {
                await env.DB.prepare("UPDATE news_posts SET status=?,updated_at=?,published_at=? WHERE id=?").bind(status,now,status==='published'?now:null,existingId).run();
              }
              return json({ ok: true, id: existingId, status });
            }
            const title = cleanText(parsed.value.title, 140);
            const slug = cleanText(parsed.value.slug, 100).toLowerCase();
            const summary = cleanText(parsed.value.summary, 300);
            const body = cleanText(parsed.value.body, 12000);
            if (title.length < 4 || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug) || summary.length < 10 || body.length < 30) return json({ ok: false, error: 'news_fields_invalid' }, 400);
            const id = crypto.randomUUID();
            try {
              await env.DB.prepare("INSERT INTO news_posts (id,title,slug,summary,body,status,author_email,published_at) VALUES (?,?,?,?,?,?,?,?)").bind(id,title,slug,summary,body,status,admin.user.email,status==='published'?now:null).run();
            } catch (error) {
              if (String(error && error.message || '').toLowerCase().includes('unique')) return json({ ok: false, error: 'news_slug_exists' }, 409);
              throw error;
            }
            return json({ ok: true, id, status }, 201);
          }
        }

        if (url.pathname.startsWith('/api/reports') || url.pathname.startsWith('/api/admin/reports')) {
          await env.DB.prepare("CREATE TABLE IF NOT EXISTS reports (id TEXT PRIMARY KEY, reporter_id TEXT NOT NULL REFERENCES users(id), listing_id TEXT REFERENCES listings(id), domain_listing_id TEXT REFERENCES domain_listings(id), reason TEXT NOT NULL, details TEXT, status TEXT NOT NULL DEFAULT 'pending', created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')))").run();
          await env.DB.prepare("CREATE TABLE IF NOT EXISTS report_notes (id TEXT PRIMARY KEY, report_id TEXT NOT NULL REFERENCES reports(id) ON DELETE CASCADE, admin_email TEXT, note TEXT NOT NULL, created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')))").run();
          await env.DB.prepare("CREATE TABLE IF NOT EXISTS report_history (id TEXT PRIMARY KEY, report_id TEXT NOT NULL REFERENCES reports(id) ON DELETE CASCADE, admin_email TEXT, old_status TEXT, new_status TEXT NOT NULL, created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')))").run();
          if (url.pathname === '/api/reports' && request.method === 'POST') {
            const auth=await authenticatedProfile(request,env); if(auth.error)return json({ok:false,error:auth.error},auth.status);
            const parsed=await readJson(request,7000); if(parsed.error)return json({ok:false,error:parsed.error},parsed.status);
            const listingId=cleanText(parsed.value.listing_id,80),domainId=cleanText(parsed.value.domain_listing_id,80);
            const reason=cleanText(parsed.value.reason,80),details=cleanText(parsed.value.details,2000);
            if(!['payment_scam','fake_listing','harassment','stolen_goods','impersonation','other'].includes(reason)||details.length<10)return json({ok:false,error:'report_fields_invalid'},400);
            if(listingId&&!await env.DB.prepare("SELECT id FROM listings WHERE id=?").bind(listingId).first())return json({ok:false,error:'listing_not_found'},404);
            if(domainId&&!await env.DB.prepare("SELECT id FROM domain_listings WHERE id=?").bind(domainId).first())return json({ok:false,error:'listing_not_found'},404);
            if(!listingId&&!domainId&&!cleanText(parsed.value.subject,120))return json({ok:false,error:'report_target_required'},400);
            const id=crypto.randomUUID();
            await env.DB.prepare("INSERT INTO reports (id,reporter_id,listing_id,domain_listing_id,reason,details) VALUES (?,?,?,?,?,?)").bind(id,auth.profile.id,listingId||null,domainId||null,reason,details).run();
            return json({ok:true,id,status:'pending'},201);
          }
          if(url.pathname==='/api/admin/reports'&&request.method==='GET'){
            const admin=await verifiedAdmin(request,env);if(admin.error)return json({ok:false,error:admin.error},admin.status);
            const rows=await env.DB.prepare("SELECT r.id,r.listing_id,r.domain_listing_id,r.reason,r.details,r.status,r.created_at,u.email AS reporter_email,u.display_name AS reporter_name,l.title AS listing_title,d.domain_name FROM reports r JOIN users u ON u.id=r.reporter_id LEFT JOIN listings l ON l.id=r.listing_id LEFT JOIN domain_listings d ON d.id=r.domain_listing_id ORDER BY CASE WHEN r.status='pending' THEN 0 ELSE 1 END,r.created_at DESC LIMIT 200").all();
            const items=[];
            for(const report of (rows.results||[])){
              const notes=await env.DB.prepare("SELECT id,admin_email,note,created_at FROM report_notes WHERE report_id=? ORDER BY created_at DESC LIMIT 50").bind(report.id).all();
              const history=await env.DB.prepare("SELECT id,admin_email,old_status,new_status,created_at FROM report_history WHERE report_id=? ORDER BY created_at DESC LIMIT 50").bind(report.id).all();
              items.push({...report,notes:notes.results||[],history:history.results||[]});
            }
            return json({ok:true,items});
          }
          if(url.pathname==='/api/admin/reports/note'&&request.method==='POST'){
            const admin=await verifiedAdmin(request,env);if(admin.error)return json({ok:false,error:admin.error},admin.status);
            const parsed=await readJson(request,3000);if(parsed.error)return json({ok:false,error:parsed.error},parsed.status);
            const id=cleanText(parsed.value.id,80),note=cleanText(parsed.value.note,1500);
            if(!id||note.length<2)return json({ok:false,error:'report_note_invalid'},400);
            if(!await env.DB.prepare("SELECT id FROM reports WHERE id=?").bind(id).first())return json({ok:false,error:'report_not_found'},404);
            await env.DB.prepare("INSERT INTO report_notes (id,report_id,admin_email,note) VALUES (?,?,?,?)").bind(crypto.randomUUID(),id,admin.user.email,note).run();
            return json({ok:true,id});
          }
          if(url.pathname==='/api/admin/reports/status'&&request.method==='POST'){
            const admin=await verifiedAdmin(request,env);if(admin.error)return json({ok:false,error:admin.error},admin.status);
            const parsed=await readJson(request,2000);if(parsed.error)return json({ok:false,error:parsed.error},parsed.status);
            const id=cleanText(parsed.value.id,80),status=cleanText(parsed.value.status,20);
            if(!id||!['reviewing','resolved','rejected'].includes(status))return json({ok:false,error:'report_status_invalid'},400);
            const current=await env.DB.prepare("SELECT status FROM reports WHERE id=?").bind(id).first();
            if(!current)return json({ok:false,error:'report_not_found'},404);
            const result=await env.DB.prepare("UPDATE reports SET status=? WHERE id=?").bind(status,id).run();
            if(!result.meta||!result.meta.changes)return json({ok:false,error:'report_not_found'},404);
            await env.DB.prepare("INSERT INTO report_history (id,report_id,admin_email,old_status,new_status) VALUES (?,?,?,?,?)").bind(crypto.randomUUID(),id,admin.user.email,current.status,status).run();
            return json({ok:true,id,status});
          }
        }

        if (url.pathname.startsWith('/api/support') || url.pathname.startsWith('/api/me/support') || url.pathname.startsWith('/api/admin/support')) {
          await env.DB.prepare("CREATE TABLE IF NOT EXISTS support_tickets (id TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id), subject TEXT NOT NULL, category TEXT NOT NULL, message TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'open', created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')), updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')))").run();
          await env.DB.prepare("CREATE TABLE IF NOT EXISTS support_messages (id TEXT PRIMARY KEY, ticket_id TEXT NOT NULL REFERENCES support_tickets(id) ON DELETE CASCADE, sender_type TEXT NOT NULL CHECK(sender_type IN ('user','admin')), sender_email TEXT, message TEXT NOT NULL, created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')))").run();
          if (url.pathname === '/api/support' && request.method === 'POST') {
            const auth = await authenticatedProfile(request, env);
            if (auth.error) return json({ ok: false, error: auth.error }, auth.status);
            const parsed = await readJson(request, 10000);
            if (parsed.error) return json({ ok: false, error: parsed.error }, parsed.status);
            const subject = cleanText(parsed.value.subject, 120);
            const category = cleanText(parsed.value.category, 40);
            const message = cleanText(parsed.value.message, 3000);
            if (subject.length < 4 || !['account','listing','report','other'].includes(category) || message.length < 15) return json({ ok: false, error: 'support_fields_invalid' }, 400);
            const id = crypto.randomUUID();
            await env.DB.prepare("INSERT INTO support_tickets (id,user_id,subject,category,message) VALUES (?,?,?,?,?)").bind(id,auth.profile.id,subject,category,message).run();
            return json({ ok: true, id, status: 'open' }, 201);
          }
          if (url.pathname === '/api/me/support' && request.method === 'GET') {
            const auth = await authenticatedProfile(request, env);
            if (auth.error) return json({ ok: false, error: auth.error }, auth.status);
            const rows = await env.DB.prepare("SELECT id,subject,category,message,status,created_at,updated_at FROM support_tickets WHERE user_id = ? ORDER BY created_at DESC LIMIT 50").bind(auth.profile.id).all();
            const items = [];
            for (const ticket of (rows.results || [])) {
              const replies = await env.DB.prepare("SELECT sender_type,message,created_at FROM support_messages WHERE ticket_id = ? ORDER BY created_at ASC").bind(ticket.id).all();
              items.push({ ...ticket, replies: replies.results || [] });
            }
            return json({ ok: true, items });
          }
          if (url.pathname === '/api/admin/support' && request.method === 'GET') {
            const admin = await verifiedAdmin(request, env);
            if (admin.error) return json({ ok: false, error: admin.error }, admin.status);
            const rows = await env.DB.prepare("SELECT t.id,t.subject,t.category,t.message,t.status,t.created_at,u.email AS user_email,u.display_name AS user_name FROM support_tickets t JOIN users u ON u.id=t.user_id ORDER BY CASE WHEN t.status='open' THEN 0 ELSE 1 END,t.created_at DESC LIMIT 100").all();
            const items = [];
            for (const ticket of (rows.results || [])) {
              const replies = await env.DB.prepare("SELECT sender_type,sender_email,message,created_at FROM support_messages WHERE ticket_id = ? ORDER BY created_at ASC").bind(ticket.id).all();
              items.push({ ...ticket, replies: replies.results || [] });
            }
            return json({ ok: true, items });
          }
          if (url.pathname === '/api/admin/support/reply' && request.method === 'POST') {
            const admin = await verifiedAdmin(request, env);
            if (admin.error) return json({ ok: false, error: admin.error }, admin.status);
            const parsed = await readJson(request, 8000);
            if (parsed.error) return json({ ok: false, error: parsed.error }, parsed.status);
            const id = cleanText(parsed.value.id, 80);
            const message = cleanText(parsed.value.message, 3000);
            const status = cleanText(parsed.value.status, 20) || 'answered';
            if (!id || message.length < 2 || !['open','answered','closed'].includes(status)) return json({ ok: false, error: 'support_reply_invalid' }, 400);
            const ticket = await env.DB.prepare("SELECT id FROM support_tickets WHERE id = ?").bind(id).first();
            if (!ticket) return json({ ok: false, error: 'support_ticket_not_found' }, 404);
            await env.DB.prepare("INSERT INTO support_messages (id,ticket_id,sender_type,sender_email,message) VALUES (?,?, 'admin', ?, ?)").bind(crypto.randomUUID(),id,admin.user.email,message).run();
            await env.DB.prepare("UPDATE support_tickets SET status=?,updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id=?").bind(status,id).run();
            return json({ ok: true, id, status });
          }
        }

        if (url.pathname === '/api/admin/review-queue' && request.method === 'GET') {
          const admin = await verifiedAdmin(request, env);
          if (admin.error) return json({ ok: false, error: admin.error }, admin.status);
          await env.DB.prepare("CREATE TABLE IF NOT EXISTS sim_listings (id TEXT PRIMARY KEY, seller_id TEXT NOT NULL REFERENCES users(id), phone_number TEXT NOT NULL UNIQUE, operator TEXT NOT NULL, sim_type TEXT NOT NULL, price INTEGER, price_type TEXT NOT NULL DEFAULT 'negotiable', description TEXT, status TEXT NOT NULL DEFAULT 'pending', created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')), updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')))").run();
          const kind = cleanText(url.searchParams.get('kind'), 20) || 'listings';
          const queries = {
            listings: "SELECT l.id, l.title AS label, l.category AS detail, l.description, l.price, l.price_type, l.province, l.city, l.created_at, c.phone_number AS contact_phone, c.phone_public AS phone_public, u.email AS seller_email, u.display_name AS seller_name FROM listings l LEFT JOIN listing_contacts c ON c.listing_id = l.id LEFT JOIN users u ON u.id = l.seller_id WHERE l.status = 'pending' ORDER BY l.created_at ASC LIMIT 100",
            domains: "SELECT d.id, d.domain_name AS label, d.extension AS detail, d.description, d.price, d.price_type, d.created_at, u.email AS seller_email, u.display_name AS seller_name FROM domain_listings d LEFT JOIN users u ON u.id = d.seller_id WHERE d.status = 'pending' ORDER BY d.created_at ASC LIMIT 100",
            sims: "SELECT s.id, substr(s.phone_number,1,4) || '*****' || substr(s.phone_number,-2) AS label, s.operator || ' · ' || s.sim_type AS detail, s.description, s.price, s.price_type, s.created_at, u.email AS seller_email, u.display_name AS seller_name FROM sim_listings s LEFT JOIN users u ON u.id = s.seller_id WHERE s.status = 'pending' ORDER BY s.created_at ASC LIMIT 100"
          };
          if (kind === 'published') queries.published = "SELECT l.id, l.title AS label, l.category AS detail, l.description, l.price, l.price_type, l.province, l.city, l.created_at, c.phone_number AS contact_phone, c.phone_public AS phone_public, u.email AS seller_email, u.display_name AS seller_name FROM listings l LEFT JOIN listing_contacts c ON c.listing_id = l.id LEFT JOIN users u ON u.id = l.seller_id WHERE l.status = 'published' ORDER BY l.created_at DESC LIMIT 100";
          if (!queries[kind]) return json({ ok: false, error: 'review_kind_invalid' }, 400);
          const rows = await env.DB.prepare(queries[kind]).all();
          return json({ ok: true, kind, items: rows.results || [] });
        }

        if (url.pathname === '/api/admin/delete-item' && request.method === 'POST') {
          const admin = await verifiedAdmin(request, env);
          if (admin.error) return json({ ok: false, error: admin.error }, admin.status);
          const parsed = await readJson(request);
          if (parsed.error) return json({ ok: false, error: parsed.error }, parsed.status);
          const kind = cleanText(parsed.value.kind, 20);
          const id = cleanText(parsed.value.id, 80);
          if (kind !== 'listings' || !id) return json({ ok: false, error: 'delete_action_invalid' }, 400);
          const result = await env.DB.prepare("UPDATE listings SET status = 'deleted', updated_at = strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id = ? AND status IN ('pending','published','rejected')").bind(id).run();
          if (!result.meta || result.meta.changes !== 1) return json({ ok: false, error: 'listing_not_found' }, 404);
          return json({ ok: true, id, status: 'deleted' });
        }

        if (url.pathname === '/api/admin/review' && request.method === 'POST') {
          const admin = await verifiedAdmin(request, env);
          if (admin.error) return json({ ok: false, error: admin.error }, admin.status);
          const parsed = await readJson(request);
          if (parsed.error) return json({ ok: false, error: parsed.error }, parsed.status);
          const kind = cleanText(parsed.value.kind, 20);
          const id = cleanText(parsed.value.id, 80);
          const status = cleanText(parsed.value.status, 20);
          const tables = { listings: 'listings', domains: 'domain_listings', sims: 'sim_listings' };
          if (!tables[kind] || !id || !['published', 'rejected'].includes(status)) return json({ ok: false, error: 'review_action_invalid' }, 400);
          if (kind === 'sims') await env.DB.prepare("CREATE TABLE IF NOT EXISTS sim_listings (id TEXT PRIMARY KEY, seller_id TEXT NOT NULL REFERENCES users(id), phone_number TEXT NOT NULL UNIQUE, operator TEXT NOT NULL, sim_type TEXT NOT NULL, price INTEGER, price_type TEXT NOT NULL DEFAULT 'negotiable', description TEXT, status TEXT NOT NULL DEFAULT 'pending', created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')), updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')))").run();
          const result = await env.DB.prepare('UPDATE ' + tables[kind] + " SET status = ?, updated_at = strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id = ? AND status = 'pending'").bind(status, id).run();
          if (!result.meta || result.meta.changes !== 1) return json({ ok: false, error: 'pending_item_not_found' }, 404);
          return json({ ok: true, id, status });
        }
        return json({ ok: false, error: "not_found" }, 404);
      } catch (error) {
        return json({ ok: false, error: "request_failed" }, 500);
      }
    }

    if (!env.ASSETS) return new Response("Site assets are unavailable", { status: 503 });
    return env.ASSETS.fetch(request);
  },
};

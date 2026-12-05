require('dotenv').config();

const fs = require('fs');
const path = require('path');
const express = require('express');
const compression = require('compression');
const session = require('express-session');
const connectPgSimple = require('connect-pg-simple');

const isProd = process.env.NODE_ENV === 'production';
const PORT = Number(process.env.PORT) || 10000;

const missing = ['DATABASE_URL', 'SESSION_SECRET'].filter((k) => !process.env[k]);
if (missing.length) {
  console.error(`متغيرات البيئة ناقصة: ${missing.join('، ')}. انسخ .env.example إلى .env واملأها.`);
  process.exit(1);
}
if (isProd && process.env.SESSION_SECRET.length < 32) {
  console.error('SESSION_SECRET أقصر من 32 حرفا. استعمل سلسلة عشوائية أطول.');
  process.exit(1);
}

const pool = require('./db/pool');
const { helmetMiddleware, permissionsPolicy, globalLimiter } = require('./middleware/security');
const csrf = require('./middleware/csrf');
const { loadUser } = require('./middleware/auth');
const { baseLocals, errorRenderer, flashMiddleware } = require('./lib/helpers');

const app = express();
const PgStore = connectPgSimple(session);

const trustProxy = process.env.TRUST_PROXY === undefined ? 1 : Number(process.env.TRUST_PROXY);
app.set('trust proxy', Number.isNaN(trustProxy) ? 1 : trustProxy);
app.set('view engine', 'ejs');
app.set('views', path.join(__dirname, 'views'));
app.disable('x-powered-by');

// فحوص الصحة قبل أي وسيط آخر. /health سطحي، و/ready يفحص قاعدة البيانات.
app.get('/health', (req, res) => res.status(200).send('ok'));
app.get('/ready', async (req, res) => {
  try {
    await pool.query('SELECT 1');
    res.status(200).send('ready');
  } catch (err) {
    res.status(503).send('database unavailable');
  }
});

app.use(compression());
app.use(helmetMiddleware);
app.use(permissionsPolicy);

app.use(
  express.static(path.join(__dirname, 'public'), {
    maxAge: isProd ? '7d' : 0,
    etag: true,
  })
);

app.use((req, res, next) => {
  res.setHeader('Cache-Control', 'no-cache');
  next();
});
app.use(baseLocals);
app.use(errorRenderer);
app.use(globalLimiter);

app.use(express.urlencoded({ extended: false, limit: '300kb' }));
app.use(
  express.json({
    limit: '300kb',
    verify: (req, res, buf) => {
      // الجسم الخام مطلوب للتحقق من توقيع webhook الدفع.
      req.rawBody = buf;
    },
  })
);

app.use(
  session({
    store: new PgStore({
      pool,
      tableName: 'session',
      createTableIfMissing: false,
      pruneSessionInterval: 60 * 15,
    }),
    name: 'wm.sid',
    secret: process.env.SESSION_SECRET,
    resave: false,
    saveUninitialized: false,
    rolling: true,
    cookie: {
      httpOnly: true,
      sameSite: 'lax',
      secure: isProd,
      maxAge: 14 * 24 * 60 * 60 * 1000,
    },
  })
);

app.use(flashMiddleware);
app.use(csrf);
app.use(loadUser);

// الترتيب مهم: المسارات الثابتة قبل المسارات ذات المعاملات.
const ROUTE_FILES = [
  'index',
  'auth',
  'pages',
  'newsletter',
  'courses',
  'lessons',
  'teachers',
  'teacher-dashboard',
  'student',
  'admin',
  'payments',
];

for (const name of ROUTE_FILES) {
  const file = path.join(__dirname, 'routes', `${name}.js`);
  if (fs.existsSync(file)) {
    app.use(require(file));
  } else {
    console.warn(`[routes] الملف routes/${name}.js غير موجود بعد، تم تخطيه.`);
  }
}

app.use((req, res) => {
  res.status(404).render('404', { title: 'الصفحة غير موجودة' }, (err, html) => {
    if (err) return res.renderError(404, 'الصفحة غير موجودة', 'الرابط الذي فتحته غير موجود أو نُقل إلى مكان آخر.');
    return res.send(html);
  });
});

// eslint-disable-next-line no-unused-vars
app.use((err, req, res, next) => {
  if (res.headersSent) return next(err);

  const status = err.status >= 400 && err.status < 600 ? err.status : 500;
  if (status >= 500) console.error(err);

  const messages = {
    400: ['الطلب غير مفهوم', 'تعذّرت قراءة البيانات المرسلة. أعد تحميل الصفحة وحاول مرة أخرى.'],
    413: ['المحتوى المرسل كبير', 'حجم النص المرسل أكبر من 300 ك.ب. قلّل حجمه ثم أعد الإرسال.'],
    500: [
      'حدث عطل في الخادم',
      isProd
        ? 'لم يكتمل الطلب بسبب عطل من جهتنا. أعد المحاولة بعد قليل، وإن تكرر العطل فراسلنا من صفحة «اتصل بنا».'
        : err.message,
    ],
  };
  const [title, message] = messages[status] || messages[status >= 500 ? 500 : 400];
  return res.renderError(status, title, message);
});

let server;
if (require.main === module) {
  server = app.listen(PORT, '0.0.0.0', () => {
    console.log(`وميض يعمل على المنفذ ${PORT} (${isProd ? 'إنتاج' : 'تطوير'})`);
  });

  const shutdown = (signal) => {
    console.log(`استُلمت الإشارة ${signal}. إيقاف الخادم.`);
    server.close(() => {
      pool.end().finally(() => process.exit(0));
    });
    setTimeout(() => process.exit(1), 10000).unref();
  };
  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('unhandledRejection', (reason) => console.error('وعد مرفوض دون معالجة:', reason));
}

module.exports = app;

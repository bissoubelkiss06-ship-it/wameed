const helmet = require('helmet');
const rateLimit = require('express-rate-limit');

const isProd = process.env.NODE_ENV === 'production';

// style-src يسمح بالأنماط المضمّنة لأن رسوم SVG المضمّنة تحتاجها.
// img-src يسمح بأي https لأن المدرّس يضع رابط صورة دورته بنفسه.
// form-action يسمح بنطاق Chargily لأن إعادة التوجيه بعد إرسال النموذج تخضع لهذه القاعدة.
const directives = {
  defaultSrc: ["'self'"],
  baseUri: ["'self'"],
  scriptSrc: ["'self'"],
  scriptSrcAttr: ["'none'"],
  styleSrc: ["'self'", "'unsafe-inline'", 'https://fonts.googleapis.com'],
  fontSrc: ["'self'", 'https://fonts.gstatic.com'],
  imgSrc: ["'self'", 'data:', 'https:'],
  frameSrc: ['https://www.youtube-nocookie.com'],
  connectSrc: ["'self'"],
  objectSrc: ["'none'"],
  formAction: ["'self'", 'https://pay.chargily.dz'],
  frameAncestors: ["'none'"],
};
if (isProd) directives.upgradeInsecureRequests = [];

const helmetMiddleware = helmet({
  contentSecurityPolicy: { useDefaults: false, directives },
  crossOriginEmbedderPolicy: false,
  referrerPolicy: { policy: 'strict-origin-when-cross-origin' },
});

function permissionsPolicy(req, res, next) {
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=(), usb=()');
  next();
}

function makeLimiter({ windowMs, limit, message, skipSuccessfulRequests = false, skip }) {
  return rateLimit({
    windowMs,
    limit,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    skipSuccessfulRequests,
    skip,
    handler: (req, res) => res.renderError(429, 'طلبات كثيرة خلال وقت قصير', message),
  });
}

const MINUTE = 60 * 1000;
const HOUR = 60 * MINUTE;

const globalLimiter = makeLimiter({
  windowMs: 15 * MINUTE,
  limit: 400,
  message: 'وصلت حد الطلبات المسموح به. انتظر بضع دقائق ثم أعد المحاولة.',
  skip: (req) => req.path === '/payments/chargily/webhook',
});

const loginLimiter = makeLimiter({
  windowMs: 15 * MINUTE,
  limit: 10,
  skipSuccessfulRequests: true,
  message: 'أخطأت في تسجيل الدخول عدة مرات. انتظر 15 دقيقة ثم حاول مجددا.',
});

const registerLimiter = makeLimiter({
  windowMs: HOUR,
  limit: 8,
  message: 'أُنشئت عدة حسابات من هذا الاتصال خلال ساعة. انتظر ساعة ثم أعد المحاولة.',
});

const contactLimiter = makeLimiter({
  windowMs: HOUR,
  limit: 5,
  message: 'أرسلت عدة رسائل خلال ساعة. انتظر قليلا، وسنرد على ما أرسلته.',
});

const newsletterLimiter = makeLimiter({
  windowMs: HOUR,
  limit: 6,
  message: 'حاولت الاشتراك عدة مرات خلال ساعة. انتظر ثم أعد المحاولة.',
});

const applyLimiter = makeLimiter({
  windowMs: 24 * HOUR,
  limit: 5,
  message: 'أرسلت عدة طلبات انضمام خلال يوم واحد. انتظر إلى الغد.',
});

const paymentLimiter = makeLimiter({
  windowMs: HOUR,
  limit: 30,
  message: 'بدأت عمليات شراء كثيرة خلال ساعة. انتظر قليلا ثم أكمل.',
});

module.exports = {
  helmetMiddleware,
  permissionsPolicy,
  globalLimiter,
  loginLimiter,
  registerLimiter,
  contactLimiter,
  newsletterLimiter,
  applyLimiter,
  paymentLimiter,
};

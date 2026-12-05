const crypto = require('crypto');

const COOKIE_NAME = 'wm.csrf';
const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);
// مسارات يستدعيها خادم خارجي بتوقيع خاص بها، لا بنموذج من المتصفح.
const EXEMPT_PATHS = new Set(['/payments/chargily/webhook']);
const isProd = process.env.NODE_ENV === 'production';

function readCookie(header, name) {
  if (!header) return null;
  for (const part of header.split(';')) {
    const i = part.indexOf('=');
    if (i < 0) continue;
    if (part.slice(0, i).trim() === name) {
      try {
        return decodeURIComponent(part.slice(i + 1).trim());
      } catch (e) {
        return null;
      }
    }
  }
  return null;
}

function sign(secret) {
  return crypto.createHmac('sha256', process.env.SESSION_SECRET).update(secret).digest('base64url');
}

function safeEqual(a, b) {
  const x = Buffer.from(String(a));
  const y = Buffer.from(String(b));
  return x.length === y.length && crypto.timingSafeEqual(x, y);
}

function reject(res) {
  return res.renderError(
    403,
    'تعذّر التحقق من الطلب',
    'انتهت صلاحية الصفحة أو أُرسل النموذج من موقع آخر. ارجع إلى الصفحة السابقة، حدّثها، ثم أعد المحاولة.'
  );
}

module.exports = function csrf(req, res, next) {
  let secret = readCookie(req.headers.cookie, COOKIE_NAME);
  if (!secret || !/^[A-Za-z0-9_-]{43}$/.test(secret)) {
    secret = crypto.randomBytes(32).toString('base64url');
    res.cookie(COOKIE_NAME, secret, {
      httpOnly: true,
      sameSite: 'lax',
      secure: isProd,
      path: '/',
      maxAge: 7 * 24 * 60 * 60 * 1000,
    });
  }

  const token = sign(secret);
  res.locals.csrfToken = token;
  req.csrfToken = () => token;

  if (SAFE_METHODS.has(req.method) || EXEMPT_PATHS.has(req.path)) return next();

  const origin = req.get('origin');
  if (origin && origin !== 'null') {
    try {
      if (new URL(origin).host !== req.get('host')) return reject(res);
    } catch (e) {
      return reject(res);
    }
  }

  const sent = (req.body && req.body._csrf) || req.get('x-csrf-token') || '';
  if (!sent || !safeEqual(sent, token)) return reject(res);
  return next();
};

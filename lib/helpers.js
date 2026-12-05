const crypto = require('crypto');

const APP_URL = (process.env.APP_URL || `http://localhost:${process.env.PORT || 10000}`).replace(/\/+$/, '');

const LEVELS = { beginner: 'مبتدئ', intermediate: 'متوسط', advanced: 'متقدم' };
const COURSE_STATUS = {
  draft: 'مسودة',
  pending_review: 'قيد المراجعة',
  published: 'منشورة',
  rejected: 'مرفوضة',
};
const ORDER_STATUS = {
  pending: 'بانتظار الدفع',
  awaiting_confirmation: 'قيد التأكيد',
  paid: 'مدفوع',
  failed: 'فشل',
  cancelled: 'ملغى',
};
const ROLES = { student: 'طالب', teacher: 'مدرّس', admin: 'مشرف' };

function esc(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function formatDa(amount) {
  const n = Number(amount) || 0;
  if (n === 0) return 'مجانية';
  return String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ' ') + ' د.ج';
}

const dateFormatter = new Intl.DateTimeFormat('ar-DZ-u-nu-latn', { dateStyle: 'medium' });
function formatDate(value) {
  if (!value) return '';
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? '' : dateFormatter.format(d);
}

function slugify(text) {
  const s = String(text || '')
    .toLowerCase()
    .normalize('NFKC')
    .replace(/[ً-ٰٟـ]/g, '')
    .replace(/[^\p{L}\p{N}]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80);
  return s || 'item';
}

function randomSuffix() {
  return crypto.randomBytes(3).toString('hex');
}

function generateCode(prefix) {
  return `${prefix}-${crypto.randomBytes(5).toString('hex').toUpperCase()}`;
}

function youtubeEmbedUrl(raw) {
  if (!raw) return null;
  let u;
  try {
    u = new URL(String(raw).trim());
  } catch (e) {
    return null;
  }
  if (!['http:', 'https:'].includes(u.protocol)) return null;
  const host = u.hostname.replace(/^www\./, '').replace(/^m\./, '');
  let id = null;
  if (host === 'youtu.be') {
    id = u.pathname.slice(1).split('/')[0];
  } else if (host === 'youtube.com' || host === 'youtube-nocookie.com') {
    if (u.pathname === '/watch') {
      id = u.searchParams.get('v');
    } else {
      const m = u.pathname.match(/^\/(?:embed|shorts|live)\/([^/?]+)/);
      if (m) id = m[1];
    }
  }
  return id && /^[A-Za-z0-9_-]{11}$/.test(id)
    ? `https://www.youtube-nocookie.com/embed/${id}?rel=0`
    : null;
}

function safeRedirect(target, fallback = '/') {
  if (typeof target !== 'string' || target.length > 500) return fallback;
  if (!target.startsWith('/') || target.startsWith('//')) return fallback;
  if (target.includes('\\') || /[\r\n]/.test(target)) return fallback;
  return target;
}

function dashboardFor(role) {
  if (role === 'admin') return '/admin';
  if (role === 'teacher') return '/teacher';
  return '/student';
}

const wrap = (fn) => (req, res, next) => {
  Promise.resolve(fn(req, res, next)).catch(next);
};

function baseLocals(req, res, next) {
  Object.assign(res.locals, {
    appName: 'وميض',
    appNameLatin: 'Wameed',
    appUrl: APP_URL,
    currentPath: req.path,
    canonicalUrl: APP_URL + req.path,
    title: '',
    metaDescription: '',
    currentUser: null,
    flash: [],
    csrfToken: '',
    formatDa,
    formatDate,
    youtubeEmbedUrl,
    levelLabel: (k) => LEVELS[k] || k,
    courseStatusLabel: (k) => COURSE_STATUS[k] || k,
    orderStatusLabel: (k) => ORDER_STATUS[k] || k,
    roleLabel: (k) => ROLES[k] || k,
    year: new Date().getFullYear(),
  });
  next();
}

function flashMiddleware(req, res, next) {
  req.flash = (type, message) => {
    if (!req.session.flash) req.session.flash = [];
    req.session.flash.push({ type, message });
  };
  if (req.session && req.session.flash) {
    res.locals.flash = req.session.flash;
    delete req.session.flash;
  }
  next();
}

function errorRenderer(req, res, next) {
  res.renderError = (status, title, message) => {
    res.status(status);
    res.render('error', { title, message, status }, (err, html) => {
      if (err) {
        return res
          .type('html')
          .send(
            '<!doctype html><html lang="ar" dir="rtl"><head><meta charset="utf-8">' +
              `<title>${esc(title)}</title></head>` +
              '<body style="font-family:sans-serif;padding:2rem;line-height:1.8">' +
              `<h1>${esc(title)}</h1><p>${esc(message)}</p><p><a href="/">العودة إلى الرئيسية</a></p></body></html>`
          );
      }
      return res.send(html);
    });
  };
  next();
}

module.exports = {
  APP_URL,
  LEVELS,
  COURSE_STATUS,
  ORDER_STATUS,
  ROLES,
  esc,
  formatDa,
  formatDate,
  slugify,
  randomSuffix,
  generateCode,
  youtubeEmbedUrl,
  safeRedirect,
  dashboardFor,
  wrap,
  baseLocals,
  flashMiddleware,
  errorRenderer,
};

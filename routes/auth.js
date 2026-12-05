const express = require('express');
const bcrypt = require('bcrypt');

const pool = require('../db/pool');
const { requireGuest } = require('../middleware/auth');
const { loginLimiter, registerLimiter } = require('../middleware/security');
const { line, email, newPassword, getErrors, body } = require('../middleware/validate');
const { safeRedirect, dashboardFor, wrap } = require('../lib/helpers');

const router = express.Router();

const BCRYPT_COST = 12;
// يُقارَن به عند غياب الحساب، ليتساوى زمن الرد ولا يُكشف وجود البريد.
const DUMMY_HASH = bcrypt.hashSync('وميض-كلمة-وهمية-للمقارنة-1', BCRYPT_COST);

function startSession(req, userId) {
  return new Promise((resolve, reject) => {
    req.session.regenerate((err) => {
      if (err) return reject(err);
      req.session.userId = userId;
      return req.session.save((saveErr) => (saveErr ? reject(saveErr) : resolve()));
    });
  });
}

router.get('/register', requireGuest, (req, res) => {
  res.render('register', {
    title: 'إنشاء حساب',
    metaDescription: 'أنشئ حسابا في وميض لتلتحق بالدورات وتتابع تقدّمك وتحصل على شهادة الإتمام.',
    errors: {},
    values: {},
    next: safeRedirect(req.query.next, ''),
  });
});

const registerRules = [
  line('name', 'الاسم', 2, 80),
  email('email'),
  newPassword('password'),
  body('password_confirm')
    .custom((v, { req }) => v === req.body.password)
    .withMessage('كلمتا المرور غير متطابقتين. اكتب الكلمة نفسها في الحقلين.'),
  body('terms').equals('on').withMessage('وافق على الشروط وسياسة الخصوصية لإنشاء الحساب.'),
];

router.post(
  '/register',
  requireGuest,
  registerLimiter,
  registerRules,
  wrap(async (req, res) => {
    const errors = getErrors(req);
    const values = { name: req.body.name, email: req.body.email };
    const next = safeRedirect(req.body.next, '');
    const view = { title: 'إنشاء حساب', errors, values, next };

    if (Object.keys(errors).length) return res.status(422).render('register', view);

    const hash = await bcrypt.hash(req.body.password, BCRYPT_COST);
    let user;
    try {
      const { rows } = await pool.query(
        `INSERT INTO users (name, email, password_hash, role)
         VALUES ($1, $2, $3, 'student')
         RETURNING id, role`,
        [req.body.name, req.body.email, hash]
      );
      user = rows[0];
    } catch (err) {
      if (err.code === '23505') {
        errors.email = 'هذا البريد مسجّل من قبل. سجّل الدخول به، أو استعمل بريدا آخر.';
        return res.status(422).render('register', view);
      }
      throw err;
    }

    await startSession(req, user.id);
    req.flash('success', 'أُنشئ حسابك. ابدأ بالدروس المجانية أو تصفّح الدورات.');
    return res.redirect(next || dashboardFor(user.role));
  })
);

router.get('/login', requireGuest, (req, res) => {
  res.render('login', {
    title: 'تسجيل الدخول',
    metaDescription: 'سجّل الدخول إلى وميض لتتابع دوراتك وتقدّمك.',
    errors: {},
    values: {},
    next: safeRedirect(req.query.next, ''),
  });
});

const loginRules = [
  email('email'),
  body('password')
    .isString()
    .isLength({ min: 1, max: 200 })
    .withMessage('اكتب كلمة المرور.'),
];

router.post(
  '/login',
  requireGuest,
  loginLimiter,
  loginRules,
  wrap(async (req, res) => {
    const errors = getErrors(req);
    const values = { email: req.body.email };
    const next = safeRedirect(req.body.next, '');
    const view = { title: 'تسجيل الدخول', errors, values, next };

    if (Object.keys(errors).length) return res.status(422).render('login', view);

    const { rows } = await pool.query(
      'SELECT id, password_hash, role, is_active FROM users WHERE LOWER(email) = $1',
      [req.body.email]
    );
    const user = rows[0];
    const matches = await bcrypt.compare(req.body.password, user ? user.password_hash : DUMMY_HASH);

    if (!user || !matches) {
      errors.form = 'البريد أو كلمة المرور غير صحيحة. تحقق من الكتابة، أو أنشئ حسابا إن لم يكن لديك واحد.';
      return res.status(401).render('login', view);
    }
    if (!user.is_active) {
      errors.form = 'هذا الحساب موقوف. راسلنا من صفحة «اتصل بنا» لنوضّح السبب.';
      return res.status(403).render('login', view);
    }

    await startSession(req, user.id);
    return res.redirect(next || dashboardFor(user.role));
  })
);

router.post('/logout', (req, res, next) => {
  req.session.destroy((err) => {
    if (err) return next(err);
    res.clearCookie('wm.sid', { path: '/' });
    return res.redirect(303, '/');
  });
});

module.exports = router;

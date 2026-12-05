const pool = require('../db/pool');
const { dashboardFor, ROLES } = require('../lib/helpers');

async function loadUser(req, res, next) {
  req.user = null;
  res.locals.currentUser = null;
  const id = req.session && req.session.userId;
  if (!id) return next();
  try {
    const { rows } = await pool.query(
      `SELECT u.id, u.name, u.email, u.role, u.is_active,
              t.id AS teacher_id, t.slug AS teacher_slug
         FROM users u
         LEFT JOIN teachers t ON t.user_id = u.id
        WHERE u.id = $1`,
      [id]
    );
    const user = rows[0];
    if (!user || !user.is_active) {
      delete req.session.userId;
      return next();
    }
    req.user = user;
    res.locals.currentUser = user;
    return next();
  } catch (err) {
    return next(err);
  }
}

function requireAuth(req, res, next) {
  if (req.user) return next();
  if (req.method === 'GET') {
    req.flash('info', 'سجّل الدخول للمتابعة.');
    return res.redirect('/login?next=' + encodeURIComponent(req.originalUrl));
  }
  req.flash('error', 'انتهت جلستك. سجّل الدخول ثم أعد المحاولة.');
  return res.redirect('/login');
}

function requireRole(...roles) {
  return (req, res, next) => {
    if (!req.user) return requireAuth(req, res, next);
    if (roles.includes(req.user.role)) return next();
    const allowed = roles.map((r) => ROLES[r]).join(' أو ');
    return res.renderError(
      403,
      'لا تملك صلاحية هذه الصفحة',
      `هذه الصفحة مخصّصة لحساب من نوع: ${allowed}. حسابك الحالي من نوع: ${ROLES[req.user.role]}.`
    );
  };
}

function requireGuest(req, res, next) {
  if (!req.user) return next();
  return res.redirect(dashboardFor(req.user.role));
}

module.exports = { loadUser, requireAuth, requireRole, requireGuest };

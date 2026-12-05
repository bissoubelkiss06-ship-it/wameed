const { body, validationResult } = require('express-validator');

const cleanLine = (v) =>
  String(v ?? '')
    .replace(/[\u0000-\u001F\u007F]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

const cleanBlock = (v) =>
  String(v ?? '')
    .replace(/\r\n?/g, '\n')
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '')
    .trim();

const line = (field, label, min, max) =>
  body(field)
    .customSanitizer(cleanLine)
    .isLength({ min, max })
    .withMessage(
      min > 0
        ? `${label} قصير أو طويل أكثر من اللازم. اكتب بين ${min} و${max} حرفا.`
        : `${label} أطول من ${max} حرفا. اختصره.`
    );

const block = (field, label, min, max) =>
  body(field)
    .customSanitizer(cleanBlock)
    .isLength({ min, max })
    .withMessage(
      min > 0
        ? `${label} قصير أو طويل أكثر من اللازم. اكتب بين ${min} و${max} حرفا.`
        : `${label} أطول من ${max} حرفا. اختصره.`
    );

const email = (field = 'email') =>
  body(field)
    .customSanitizer((v) => cleanLine(v).toLowerCase())
    .isEmail()
    .withMessage('البريد الإلكتروني غير صالح. اكتبه بالشكل name@example.com.')
    .bail()
    .isLength({ max: 190 })
    .withMessage('البريد الإلكتروني أطول من 190 حرفا. استعمل عنوانا أقصر.');

const newPassword = (field = 'password') =>
  body(field)
    .isString()
    .withMessage('اكتب كلمة المرور.')
    .bail()
    .isLength({ min: 10, max: 128 })
    .withMessage('كلمة المرور يجب أن تكون بين 10 و128 حرفا. أضف حروفا لتصبح أطول.')
    .bail()
    .custom((v) => Buffer.byteLength(v, 'utf8') <= 72)
    .withMessage(
      'كلمة المرور أطول من الحد المسموح بعد الترميز (72 بايتا، والحرف العربي يحسب بايتين). قلّل عدد الحروف أو استعمل حروفا لاتينية.'
    )
    .bail()
    .matches(/\p{L}/u)
    .withMessage('أضف حرفا واحدا على الأقل إلى كلمة المرور.')
    .bail()
    .matches(/\d/)
    .withMessage('أضف رقما واحدا على الأقل إلى كلمة المرور.');

const URL_OPTIONS = {
  protocols: ['http', 'https'],
  require_protocol: true,
  require_tld: true,
  allow_underscores: false,
};

const requiredUrl = (field, label) =>
  body(field)
    .customSanitizer(cleanLine)
    .isURL(URL_OPTIONS)
    .withMessage(`${label} غير صالح. الصق الرابط كاملا، يبدأ بـ https://`)
    .bail()
    .isLength({ max: 500 })
    .withMessage(`${label} أطول من 500 حرف.`);

const optionalUrl = (field, label) =>
  body(field)
    .customSanitizer(cleanLine)
    .optional({ values: 'falsy' })
    .isURL(URL_OPTIONS)
    .withMessage(`${label} غير صالح. الصق الرابط كاملا، يبدأ بـ https://`)
    .bail()
    .isLength({ max: 500 })
    .withMessage(`${label} أطول من 500 حرف.`);

const intInRange = (field, label, min, max) =>
  body(field)
    .toInt()
    .isInt({ min, max })
    .withMessage(`${label} يجب أن يكون عددا صحيحا بين ${min} و${max}.`);

const oneOf = (field, label, list) =>
  body(field)
    .customSanitizer(cleanLine)
    .isIn(list)
    .withMessage(`اختر قيمة صحيحة في حقل ${label}.`);

function getErrors(req) {
  const errors = {};
  for (const e of validationResult(req).array({ onlyFirstError: true })) {
    if (!errors[e.path]) errors[e.path] = e.msg;
  }
  return errors;
}

module.exports = {
  cleanLine,
  cleanBlock,
  line,
  block,
  email,
  newPassword,
  requiredUrl,
  optionalUrl,
  intInRange,
  oneOf,
  getErrors,
  body,
};

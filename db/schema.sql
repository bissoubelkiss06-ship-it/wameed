-- منصة وميض: المخطط الكامل. آمن للتشغيل أكثر من مرة.

CREATE TABLE IF NOT EXISTS users (
  id            BIGSERIAL PRIMARY KEY,
  name          VARCHAR(120) NOT NULL,
  email         VARCHAR(190) NOT NULL,
  password_hash TEXT NOT NULL,
  role          VARCHAR(16) NOT NULL DEFAULT 'student'
                CHECK (role IN ('student', 'teacher', 'admin')),
  is_active     BOOLEAN NOT NULL DEFAULT TRUE,
  is_sample     BOOLEAN NOT NULL DEFAULT FALSE,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE UNIQUE INDEX IF NOT EXISTS users_email_lower_uq ON users (LOWER(email));
CREATE INDEX IF NOT EXISTS users_role_idx ON users (role);

CREATE TABLE IF NOT EXISTS teacher_applications (
  id          BIGSERIAL PRIMARY KEY,
  user_id     BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  full_name   VARCHAR(120) NOT NULL,
  specialty   VARCHAR(160) NOT NULL,
  bio         TEXT NOT NULL,
  work_links  TEXT,
  cv_url      TEXT,
  status      VARCHAR(16) NOT NULL DEFAULT 'pending'
              CHECK (status IN ('pending', 'approved', 'rejected')),
  admin_note  TEXT,
  reviewed_by BIGINT REFERENCES users(id) ON DELETE SET NULL,
  reviewed_at TIMESTAMPTZ,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE UNIQUE INDEX IF NOT EXISTS teacher_applications_one_pending_uq
  ON teacher_applications (user_id) WHERE status = 'pending';
CREATE INDEX IF NOT EXISTS teacher_applications_status_idx ON teacher_applications (status);

CREATE TABLE IF NOT EXISTS teachers (
  id           BIGSERIAL PRIMARY KEY,
  user_id      BIGINT NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
  slug         VARCHAR(140) NOT NULL UNIQUE,
  display_name VARCHAR(120) NOT NULL,
  specialty    VARCHAR(160) NOT NULL,
  bio          TEXT NOT NULL,
  avatar_url   TEXT,
  work_links   TEXT,
  is_sample    BOOLEAN NOT NULL DEFAULT FALSE,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS tracks (
  id          SERIAL PRIMARY KEY,
  slug        VARCHAR(80) NOT NULL UNIQUE,
  title       VARCHAR(120) NOT NULL,
  description VARCHAR(300) NOT NULL,
  icon        VARCHAR(40) NOT NULL,
  position    INT NOT NULL DEFAULT 0
);

INSERT INTO tracks (slug, title, description, icon, position) VALUES
  ('ai-basics',    'أساسيات الذكاء الاصطناعي', 'كيف تتعلم الآلات من البيانات، وما حدود ما تفعله اليوم.', 'brain', 1),
  ('machine-learning', 'التعلم الآلي', 'من الانحدار الخطي إلى الشبكات العصبية، بنماذج تبنيها بيدك.', 'chart', 2),
  ('computer-vision', 'الرؤية الحاسوبية', 'تصنيف الصور وكشف الأجسام وقراءة الوجوه والنصوص من الكاميرا.', 'eye', 3),
  ('arabic-nlp', 'معالجة اللغة العربية', 'التشكيل والتجذيع واللهجات والنماذج اللغوية للنص العربي.', 'text', 4),
  ('robotics', 'الروبوتيك (Arduino وESP32)', 'حساسات ومحركات ولوحات تحكم، من أول دائرة إلى روبوت يتحرك.', 'chip', 5),
  ('python-beginners', 'برمجة بايثون للمبتدئين', 'المتغيرات والحلقات والدوال، بتمارين صغيرة من مسائل حقيقية.', 'code', 6)
ON CONFLICT (slug) DO NOTHING;

CREATE TABLE IF NOT EXISTS courses (
  id            BIGSERIAL PRIMARY KEY,
  teacher_id    BIGINT NOT NULL REFERENCES teachers(id) ON DELETE CASCADE,
  track_id      INT NOT NULL REFERENCES tracks(id),
  slug          VARCHAR(160) NOT NULL UNIQUE,
  title         VARCHAR(160) NOT NULL,
  summary       VARCHAR(300) NOT NULL,
  description   TEXT NOT NULL,
  level         VARCHAR(16) NOT NULL DEFAULT 'beginner'
                CHECK (level IN ('beginner', 'intermediate', 'advanced')),
  image_url     TEXT,
  price_da      INTEGER NOT NULL DEFAULT 0 CHECK (price_da >= 0),
  status        VARCHAR(16) NOT NULL DEFAULT 'draft'
                CHECK (status IN ('draft', 'pending_review', 'published', 'rejected')),
  reject_reason TEXT,
  is_sample     BOOLEAN NOT NULL DEFAULT FALSE,
  published_at  TIMESTAMPTZ,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS courses_status_idx ON courses (status);
CREATE INDEX IF NOT EXISTS courses_track_idx ON courses (track_id);
CREATE INDEX IF NOT EXISTS courses_teacher_idx ON courses (teacher_id);
CREATE INDEX IF NOT EXISTS courses_price_idx ON courses (price_da);

CREATE TABLE IF NOT EXISTS modules (
  id        BIGSERIAL PRIMARY KEY,
  course_id BIGINT NOT NULL REFERENCES courses(id) ON DELETE CASCADE,
  title     VARCHAR(160) NOT NULL,
  position  INT NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS modules_course_idx ON modules (course_id, position);

CREATE TABLE IF NOT EXISTS lessons (
  id             BIGSERIAL PRIMARY KEY,
  module_id      BIGINT NOT NULL REFERENCES modules(id) ON DELETE CASCADE,
  course_id      BIGINT NOT NULL REFERENCES courses(id) ON DELETE CASCADE,
  title          VARCHAR(160) NOT NULL,
  video_url      TEXT,
  body           TEXT,
  attachment_url TEXT,
  access         VARCHAR(16) NOT NULL DEFAULT 'enrolled'
                 CHECK (access IN ('free', 'enrolled')),
  position       INT NOT NULL DEFAULT 0,
  created_at     TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS lessons_module_idx ON lessons (module_id, position);
CREATE INDEX IF NOT EXISTS lessons_course_idx ON lessons (course_id);
CREATE INDEX IF NOT EXISTS lessons_access_idx ON lessons (access);

CREATE TABLE IF NOT EXISTS enrollments (
  id         BIGSERIAL PRIMARY KEY,
  user_id    BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  course_id  BIGINT NOT NULL REFERENCES courses(id) ON DELETE CASCADE,
  source     VARCHAR(16) NOT NULL DEFAULT 'free'
             CHECK (source IN ('free', 'paid', 'admin')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (user_id, course_id)
);
CREATE INDEX IF NOT EXISTS enrollments_course_idx ON enrollments (course_id);

CREATE TABLE IF NOT EXISTS lesson_progress (
  user_id      BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  lesson_id    BIGINT NOT NULL REFERENCES lessons(id) ON DELETE CASCADE,
  completed_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (user_id, lesson_id)
);

CREATE TABLE IF NOT EXISTS orders (
  id         BIGSERIAL PRIMARY KEY,
  reference  VARCHAR(32) NOT NULL UNIQUE,
  user_id    BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  course_id  BIGINT NOT NULL REFERENCES courses(id) ON DELETE CASCADE,
  amount_da  INTEGER NOT NULL CHECK (amount_da > 0),
  provider   VARCHAR(16) NOT NULL CHECK (provider IN ('manual', 'chargily')),
  status     VARCHAR(24) NOT NULL DEFAULT 'pending'
             CHECK (status IN ('pending', 'awaiting_confirmation', 'paid', 'failed', 'cancelled')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  paid_at    TIMESTAMPTZ
);
CREATE INDEX IF NOT EXISTS orders_user_idx ON orders (user_id);
CREATE INDEX IF NOT EXISTS orders_course_idx ON orders (course_id);
CREATE INDEX IF NOT EXISTS orders_status_idx ON orders (status);

-- لا تُخزَّن هنا أي بيانات بطاقات. الحمولة هي ما يرسله مزوّد الدفع فقط.
CREATE TABLE IF NOT EXISTS payments (
  id           BIGSERIAL PRIMARY KEY,
  order_id     BIGINT NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  provider     VARCHAR(16) NOT NULL CHECK (provider IN ('manual', 'chargily')),
  provider_ref VARCHAR(120),
  status       VARCHAR(24) NOT NULL,
  amount_da    INTEGER NOT NULL CHECK (amount_da > 0),
  payload      JSONB,
  confirmed_by BIGINT REFERENCES users(id) ON DELETE SET NULL,
  note         TEXT,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE UNIQUE INDEX IF NOT EXISTS payments_provider_ref_uq
  ON payments (provider, provider_ref) WHERE provider_ref IS NOT NULL;
CREATE INDEX IF NOT EXISTS payments_order_idx ON payments (order_id);

CREATE TABLE IF NOT EXISTS certificates (
  id        BIGSERIAL PRIMARY KEY,
  user_id   BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  course_id BIGINT NOT NULL REFERENCES courses(id) ON DELETE CASCADE,
  code      VARCHAR(24) NOT NULL UNIQUE,
  issued_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (user_id, course_id)
);

CREATE TABLE IF NOT EXISTS messages (
  id         BIGSERIAL PRIMARY KEY,
  name       VARCHAR(120) NOT NULL,
  email      VARCHAR(190) NOT NULL,
  subject    VARCHAR(160) NOT NULL,
  body       TEXT NOT NULL,
  emailed    BOOLEAN NOT NULL DEFAULT FALSE,
  read_at    TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS newsletter_subscribers (
  id              BIGSERIAL PRIMARY KEY,
  email           VARCHAR(190) NOT NULL,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  unsubscribed_at TIMESTAMPTZ
);
CREATE UNIQUE INDEX IF NOT EXISTS newsletter_email_lower_uq
  ON newsletter_subscribers (LOWER(email));

-- جدول الجلسات (connect-pg-simple)
CREATE TABLE IF NOT EXISTS session (
  sid    VARCHAR NOT NULL PRIMARY KEY,
  sess   JSON NOT NULL,
  expire TIMESTAMP(6) NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_session_expire ON session (expire);

CREATE TABLE IF NOT EXISTS users (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  email text NOT NULL UNIQUE,
  username text,
  name text NOT NULL,
  password_hash text NOT NULL,
  role text NOT NULL DEFAULT 'customer' CHECK (role IN ('customer','admin')),
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE users ADD COLUMN IF NOT EXISTS role text NOT NULL DEFAULT 'customer';
ALTER TABLE users ADD COLUMN IF NOT EXISTS username text;
UPDATE users SET username=lower(split_part(email,'@',1)) || '_' || left(replace(id::text,'-',''),6) WHERE username IS NULL OR username='';
ALTER TABLE users ALTER COLUMN username SET NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS users_username_unique ON users(username);
CREATE TABLE IF NOT EXISTS cities (
  id text PRIMARY KEY,
  name_kk text NOT NULL
);
CREATE TABLE IF NOT EXISTS cinemas (
  id text PRIMARY KEY,
  city_id text NOT NULL REFERENCES cities(id),
  name text NOT NULL,
  address text NOT NULL DEFAULT '',
  data_source text,
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS films (
  id text PRIMARY KEY,
  title_kk text NOT NULL,
  title_original text,
  genre text NOT NULL DEFAULT '',
  duration_minutes integer,
  age_rating integer NOT NULL DEFAULT 0,
  poster_url text
);
CREATE TABLE IF NOT EXISTS halls (
  id text PRIMARY KEY,
  cinema_id text NOT NULL REFERENCES cinemas(id),
  name text NOT NULL,
  seats jsonb NOT NULL DEFAULT '[]'
);
CREATE TABLE IF NOT EXISTS showtimes (
  id text PRIMARY KEY,
  film_id text NOT NULL REFERENCES films(id),
  hall_id text NOT NULL REFERENCES halls(id),
  starts_at timestamptz NOT NULL,
  price_kzt integer NOT NULL CHECK (price_kzt > 0),
  source_updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS showtimes_hall_start ON showtimes(hall_id, starts_at);
CREATE TABLE IF NOT EXISTS reservations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users(id),
  showtime_id text NOT NULL REFERENCES showtimes(id),
  status text NOT NULL CHECK (status IN ('pending_payment','paid','cancelled','refund_requested','refunded')),
  total_kzt integer NOT NULL CHECK (total_kzt >= 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS reservation_seats (
  reservation_id uuid NOT NULL REFERENCES reservations(id),
  showtime_id text NOT NULL REFERENCES showtimes(id),
  seat_code text NOT NULL,
  price_kzt integer NOT NULL CHECK (price_kzt > 0),
  PRIMARY KEY (reservation_id, seat_code)
);
CREATE INDEX IF NOT EXISTS reservation_seats_showtime ON reservation_seats(showtime_id, seat_code);
CREATE TABLE IF NOT EXISTS tickets (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  reservation_id uuid NOT NULL UNIQUE REFERENCES reservations(id),
  public_code text NOT NULL UNIQUE,
  qr_token text NOT NULL UNIQUE,
  redeemed_at timestamptz,
  issued_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS payments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  reservation_id uuid NOT NULL REFERENCES reservations(id),
  provider text NOT NULL,
  provider_reference text,
  status text NOT NULL CHECK (status IN ('created','pending','paid','failed','refund_pending','refunded')),
  amount_kzt integer NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS sessions (
  sid text PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  expires_at timestamptz NOT NULL
);
CREATE TABLE IF NOT EXISTS demo_ticket_records (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  public_code text NOT NULL UNIQUE,
  session_key text NOT NULL,
  city text NOT NULL,
  film_id text NOT NULL,
  film_title text NOT NULL,
  cinema text NOT NULL,
  hall text NOT NULL,
  starts_at timestamptz NOT NULL,
  seats jsonb NOT NULL,
  ticket_types jsonb NOT NULL,
  total_kzt integer NOT NULL CHECK (total_kzt >= 0),
  refund_status text NOT NULL DEFAULT 'active' CHECK (refund_status IN ('active','refund_requested','cancelled')),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS demo_ticket_user_session ON demo_ticket_records(user_id,session_key);
CREATE INDEX IF NOT EXISTS demo_ticket_created ON demo_ticket_records(created_at);
INSERT INTO cities(id,name_kk) VALUES ('astana','Астана'),('almaty','Алматы'),('shymkent','Шымкент'),('kostanay','Қостанай') ON CONFLICT DO NOTHING;

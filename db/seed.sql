TRUNCATE care_logs, plants, caretakers, gardens RESTART IDENTITY CASCADE;

INSERT INTO gardens (id, name, city, latitude, longitude) VALUES
  ('11111111-1111-4111-8111-111111111101', 'Home Windowsill', 'Astana',    51.16940, 71.44910),
  ('11111111-1111-4111-8111-111111111102', 'Balcony Garden',  'Astana',    51.12820, 71.43060),
  ('11111111-1111-4111-8111-111111111103', 'Dorm Room 404',   'Astana',    51.09060, 71.41800),
  ('11111111-1111-4111-8111-111111111104', 'Summer Dacha',    'Almaty',    43.23890, 76.88970),
  ('11111111-1111-4111-8111-111111111105', 'Office Corner',   'Karaganda', 49.80470, 73.10940);

INSERT INTO caretakers (id, full_name, email) VALUES
  ('22222222-2222-4222-8222-222222222201', 'Yersaiyn Taubay',  'ytaubay@gmail.com'),
  ('22222222-2222-4222-8222-222222222202', 'Aigerim Nurlanova','aigerim@example.com'),
  ('22222222-2222-4222-8222-222222222203', 'Daniyar Seitov',   'daniyar@example.com'),
  ('22222222-2222-4222-8222-222222222204', 'Madina Abenova',   'madina@example.com'),
  ('22222222-2222-4222-8222-222222222205', 'Timur Kaliyev',    'timur@example.com');

INSERT INTO plants (id, garden_id, nickname, species, location, pot_volume_l, last_watered_at, sunlight, notes) VALUES
  ('33333333-3333-4333-8333-333333333301', '11111111-1111-4111-8111-111111111101', 'Monty',    'Monstera deliciosa',      'indoor',  12.00, CURRENT_DATE - 5,  'bright', 'Kept by Yersaiyn Taubay, student ID 252636.'),
  ('33333333-3333-4333-8333-333333333302', '11111111-1111-4111-8111-111111111101', 'Spike',    'Echinocactus grusonii',   'indoor',   1.50, CURRENT_DATE - 25, 'direct', 'Barely needs anything.'),
  ('33333333-3333-4333-8333-333333333303', '11111111-1111-4111-8111-111111111101', 'Basil Jr', 'Ocimum basilicum',        'indoor',   0.80, CURRENT_DATE - 1,  'bright', 'Kitchen windowsill.'),
  ('33333333-3333-4333-8333-333333333304', '11111111-1111-4111-8111-111111111102', 'Fernanda', 'Nephrolepis exaltata',    'indoor',   6.00, CURRENT_DATE - 3,  'low',    'Likes humidity.'),
  ('33333333-3333-4333-8333-333333333305', '11111111-1111-4111-8111-111111111102', 'Olive',    'Olea europaea',           'outdoor', 35.00, CURRENT_DATE - 10, 'direct', 'Wrapped for winter.'),
  ('33333333-3333-4333-8333-333333333306', '11111111-1111-4111-8111-111111111102', 'Rosemary', 'Salvia rosmarinus',       'outdoor',  4.00, CURRENT_DATE - 7,  'bright', ''),
  ('33333333-3333-4333-8333-333333333307', '11111111-1111-4111-8111-111111111103', 'Aloe',     'Aloe vera',               'indoor',   2.50, CURRENT_DATE - 18, 'medium', 'Used for burns.'),
  ('33333333-3333-4333-8333-333333333308', '11111111-1111-4111-8111-111111111103', 'Figaro',   'Ficus lyrata',            'indoor',  18.00, CURRENT_DATE - 4,  'medium', 'Dropped two leaves in November.'),
  ('33333333-3333-4333-8333-333333333309', '11111111-1111-4111-8111-111111111104', 'Minty',    'Mentha spicata',          'outdoor',  3.00, CURRENT_DATE - 2,  'medium', 'Spreads fast.'),
  ('33333333-3333-4333-8333-333333333310', '11111111-1111-4111-8111-111111111104', 'Succy',    'Echeveria elegans',       'indoor',   0.50, CURRENT_DATE - 30, 'bright', ''),
  ('33333333-3333-4333-8333-333333333311', '11111111-1111-4111-8111-111111111105', 'Zeze',     'Zamioculcas zamiifolia',  'indoor',   8.00, CURRENT_DATE - 14, 'low',    'Survives neglect.'),
  ('33333333-3333-4333-8333-333333333312', '11111111-1111-4111-8111-111111111105', 'Pothy',    'Epipremnum aureum',       'indoor',   5.00, CURRENT_DATE - 6,  'medium', 'Trailing over the shelf.');

INSERT INTO care_logs (plant_id, caretaker_id, action, done_at, water_ml, notes) VALUES
  ('33333333-3333-4333-8333-333333333301', '22222222-2222-4222-8222-222222222201', 'water',     now() - interval '5 days',  1800, 'Weekly watering.'),
  ('33333333-3333-4333-8333-333333333301', '22222222-2222-4222-8222-222222222202', 'fertilize', now() - interval '20 days', NULL, 'Half dose.'),
  ('33333333-3333-4333-8333-333333333301', '22222222-2222-4222-8222-222222222201', 'repot',     now() - interval '60 days', NULL, 'Moved to a 12 L pot.'),
  ('33333333-3333-4333-8333-333333333302', '22222222-2222-4222-8222-222222222203', 'water',     now() - interval '25 days',  75,  'Cactus, very little.'),
  ('33333333-3333-4333-8333-333333333303', '22222222-2222-4222-8222-222222222201', 'water',     now() - interval '1 day',    160, 'Soil was dry.'),
  ('33333333-3333-4333-8333-333333333303', '22222222-2222-4222-8222-222222222204', 'water',     now() - interval '4 days',   160, ''),
  ('33333333-3333-4333-8333-333333333304', '22222222-2222-4222-8222-222222222202', 'water',     now() - interval '3 days',   900, 'Misted the leaves too.'),
  ('33333333-3333-4333-8333-333333333305', '22222222-2222-4222-8222-222222222205', 'water',     now() - interval '10 days', 5250, 'Deep watering before frost.'),
  ('33333333-3333-4333-8333-333333333306', '22222222-2222-4222-8222-222222222205', 'water',     now() - interval '7 days',   800, ''),
  ('33333333-3333-4333-8333-333333333307', '22222222-2222-4222-8222-222222222203', 'water',     now() - interval '18 days',  125, ''),
  ('33333333-3333-4333-8333-333333333308', '22222222-2222-4222-8222-222222222204', 'water',     now() - interval '4 days',  2700, ''),
  ('33333333-3333-4333-8333-333333333308', '22222222-2222-4222-8222-222222222201', 'fertilize', now() - interval '30 days', NULL, 'Spring feed.'),
  ('33333333-3333-4333-8333-333333333309', '22222222-2222-4222-8222-222222222202', 'water',     now() - interval '2 days',   600, ''),
  ('33333333-3333-4333-8333-333333333310', '22222222-2222-4222-8222-222222222204', 'water',     now() - interval '30 days',  25,  'Succulent, minimal.'),
  ('33333333-3333-4333-8333-333333333311', '22222222-2222-4222-8222-222222222205', 'water',     now() - interval '14 days', 1200, ''),
  ('33333333-3333-4333-8333-333333333312', '22222222-2222-4222-8222-222222222201', 'water',     now() - interval '6 days',   750, 'Yellow leaf removed.');

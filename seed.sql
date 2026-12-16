-- Ate My's Kakanin - starter data
-- Import AFTER schema.sql (select the kakanin database first in phpMyAdmin)

USE kakanin;

-- Kakanin varieties (descriptions, images and allergens can be filled in from the admin Products page)
INSERT INTO products (name, is_available, is_seasonal, sort_order) VALUES
  ('Puto Cheese',   1, 0, 1),
  ('Pichi-Pichi',   1, 0, 2),
  ('Kutsinta',      1, 0, 3),
  ('Palitaw',       1, 0, 4),
  ('Sapin-Sapin',   1, 0, 5),
  ('Tikoy',         1, 0, 6),
  ('Biko',          1, 0, 7),
  ('Suman',         1, 0, 8),
  ('Maja Blanca',   1, 0, 9),
  ('Cassava Flan',  1, 0, 10),
  ('Bibingka',      0, 1, 11);  -- seasonal (Christmas): owner turns it on in Products

-- Tray / bilao sizes
INSERT INTO packages (name, pieces, price, is_active, sort_order) VALUES
  ('Aluminum Tray', 30,  280.00, 1, 1),
  ('Medium Bilao',  50,  380.00, 1, 2),
  ('Large Bilao',   100, 580.00, 1, 3);

-- Bulk discount tiers: left empty until the owner gives the quantities and percentages.
-- Example for later:
-- INSERT INTO bulk_discounts (min_quantity, percent_off) VALUES (5, 5.00), (10, 10.00);

-- Site settings (fill in the blanks from the admin Settings page)
INSERT INTO settings (setting_key, setting_value) VALUES
  ('business_name',   'Ate My''s Kakanin'),
  ('contact_phone',   ''),
  ('contact_email',   ''),
  ('contact_address', ''),
  ('owner_email',     ''),
  ('payment_methods', 'GCash, Cash, Maribank'),
  ('gcash_number',    ''),
  ('maribank_details',''),
  ('pickup_note',     'Pickup or delivery (Calinan District). Flexible times, payment on pickup / on delivery (Cash, GCash, Maribank).'),
  ('delivery_enabled', '1'),
  ('delivery_fee', '0'),
  ('delivery_barangays', '["Calinan Poblacion","Biao Joaquin","Cawayan","Dacudao","Dalagdag","Dominga","Inayangan","Lacson","Lamanan","Lampianao","Megkawayan","Pangyan","Riverside","Saloy","Sirib","Subasta","Talomo River","Tamayong","Wangan"]'),
  ('delivery_note', 'Delivery is available within Calinan District, Davao City only.');

-- VICEVERSE Catalog Seed Migration 002
INSERT INTO catalog_items (id, category, name, price_vc, description, metadata) VALUES
  -- Vehicles (Sports Cars, Luxury Sedans, Motorcycles, Convertible, SUV)
  ('breeze_cabrio', 'vehicle', 'Solstice Cabrio', 0, 'Open-top tropical coastal cruiser included with every player.', '{"vehicleClass":"Convertible","maxSpeed":30,"acceleration":20,"handling":2.8,"seats":2,"defaultColor":"#06b6d4"}'),
  ('solaris_gt', 'vehicle', 'Valkyrie GT', 1400, 'Aerodynamic mid-engine coupe tuned for the Racing District.', '{"vehicleClass":"Sports Car","maxSpeed":38,"acceleration":26,"handling":3.1,"seats":2,"defaultColor":"#ec4899"}'),
  ('sovereign_s', 'vehicle', 'Monarch S-Class', 1100, 'Executive evening saloon for smooth dates across Downtown.', '{"vehicleClass":"Luxury Sedan","maxSpeed":29,"acceleration":18,"handling":2.4,"seats":2,"defaultColor":"#e2e8f0"}'),
  ('volt_moto', 'vehicle', 'Kestrel R-750', 850, 'Agile twin-wheel street bike built for Ocean Boulevard.', '{"vehicleClass":"Motorcycle","maxSpeed":39,"acceleration":30,"handling":3.6,"seats":2,"defaultColor":"#a855f7"}'),
  ('atlas_suv', 'vehicle', 'Horizon X-Cruiser', 950, 'Elevated coastal SUV with panoramic glass roof.', '{"vehicleClass":"SUV","maxSpeed":27,"acceleration":17,"handling":2.2,"seats":2,"defaultColor":"#f59e0b"}'),

  -- Outfits
  ('resort_linen', 'outfit', 'Resort Linen Set', 0, 'Breezy coastal evening wear.', '{"accent":"#38bdf8"}'),
  ('neon_jacket', 'outfit', 'Neon Synth Jacket', 350, 'Reflective trim tailored for the Neon District.', '{"accent":"#a855f7"}'),
  ('evening_silk', 'outfit', 'Midnight Silk Ensemble', 480, 'Signature Romance District dinner attire.', '{"accent":"#f472b6"}'),
  ('street_hoodie', 'outfit', 'Bayfront Streetwear', 240, 'Relaxed racing and boardwalk look.', '{"accent":"#22d3ee"}'),
  ('yacht_blazer', 'outfit', 'Marina Riviera Blazer', 600, 'Tailored crisp harbor blazer.', '{"accent":"#2dd4bf"}'),

  -- Emotes
  ('wave', 'emote', 'Friendly Wave', 0, 'Warm greeting gesture.', '{"accent":"#38bdf8"}'),
  ('dance', 'emote', 'Club Mirage Groove', 180, 'Rhythmic dance loop for nightlife and dates.', '{"accent":"#c084fc"}'),
  ('heart', 'emote', 'Heart Spark', 220, 'Warm affection gesture.', '{"accent":"#f472b6"}'),
  ('cheer', 'emote', 'Celebration Toast', 150, 'Celebrate milestones together.', '{"accent":"#fbbf24"}'),

  -- Apartments / Properties
  ('marina_loft', 'apartment', 'Marina Waterfront Loft', 1800, 'Harbor-view private social sanctuary.', '{"boundsX":12,"boundsZ":10,"maxFurniture":25,"theme":"marina_modern"}'),
  ('hills_villa', 'apartment', 'Luxury Hills Villa', 3200, 'Infinity pool hillside estate.', '{"boundsX":18,"boundsZ":14,"maxFurniture":40,"theme":"hills_luxury"}'),

  -- Furniture
  ('velvet_sofa', 'furniture', 'Miami Velvet Lounge Sofa', 220, 'Curved coastal seating for two.', '{"footprint":2.2}'),
  ('neon_bar', 'furniture', 'Synthwave Cocktail Counter', 340, 'Backlit cyan bar counter.', '{"footprint":2.0}'),
  ('palm_planter', 'furniture', 'Indoor Royal Palm Planter', 90, 'Tropical interior accent plant.', '{"footprint":0.9}'),
  ('vinyl_deck', 'furniture', 'Ambient Synth Audio Deck', 260, 'Interactive lounge music deck.', '{"footprint":1.2}'),

  -- Virtual Gifts
  ('sunset_rose', 'gift', 'Sunset Rose Bouquet', 50, 'Romantic coastal token of appreciation.', '{"affinityBonus":15,"receiverBonus":10}')
ON CONFLICT (id) DO NOTHING;

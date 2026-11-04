-- 0002_catalog_seed.sql
-- Seed initial service catalog items for default EcoPest Solutions Agency (hub PF-HUB-8821)

INSERT INTO service_catalog (
  id, agency_id, category, service_key, name, base_price_paise, offer_percent, warranty_days, chemical_name, tagline, is_active
) VALUES 
  (
    'sc000001-0000-0000-0000-000000000001',
    'a2222222-2222-2222-2222-222222222222',
    'PEST_CONTROL',
    'cockroaches',
    'Cockroach Control',
    79900,
    10,
    90,
    'Fipronil 0.05% Gel & Deltamethrin 2.5% EC',
    'Odorless Bayer Maxforce gel baiting + crevice barrier spray',
    TRUE
  ),
  (
    'sc000001-0000-0000-0000-000000000002',
    'a2222222-2222-2222-2222-222222222222',
    'PEST_CONTROL',
    'ants',
    'Ants Eradication',
    49900,
    15,
    60,
    'Imidacloprid 2.15% Gel + Thiamethoxam Barrier',
    'Targeted micro-encapsulated baiting + colony barrier',
    TRUE
  ),
  (
    'sc000001-0000-0000-0000-000000000003',
    'a2222222-2222-2222-2222-222222222222',
    'PEST_CONTROL',
    'termites',
    'Termite & Woodborer Defense',
    149900,
    15,
    365,
    'Imidacloprid 30.5% SC (CIB&RC Approved)',
    'Drill-inject-seal sub-floor barrier & woodwork saturation',
    TRUE
  ),
  (
    'sc000001-0000-0000-0000-000000000004',
    'a2222222-2222-2222-2222-222222222222',
    'PEST_CONTROL',
    'bedbugs',
    'Bedbugs Eradication',
    169900,
    10,
    90,
    'Deltamethrin 2.5% EC + Thermal Steam',
    '180°C dry thermal steam + dual-contact seam treatment',
    TRUE
  ),
  (
    'sc000001-0000-0000-0000-000000000005',
    'a2222222-2222-2222-2222-222222222222',
    'PEST_CONTROL',
    'rodents',
    'Rodent & Rat Eviction',
    99900,
    0,
    90,
    'Bromadiolone 0.005% RB & Glue Boards',
    'Tamper-resistant bait stations + entry barrier seal',
    TRUE
  ),
  (
    'sc000001-0000-0000-0000-000000000006',
    'a2222222-2222-2222-2222-222222222222',
    'PEST_CONTROL',
    'mosquitoes',
    'Mosquito Thermal Fogging',
    69900,
    0,
    30,
    'Cyphenothrin 5% EC & Thermal Fog',
    'Cold ULV misting + high-temperature perimeter thermal fogging',
    TRUE
  ),
  (
    'sc000001-0000-0000-0000-000000000007',
    'a2222222-2222-2222-2222-222222222222',
    'SPECIALIZED',
    'herbal_disinfection',
    'Hospital-Grade Surface Disinfection',
    119900,
    10,
    30,
    'Didecyl Dimethyl Ammonium Chloride 10% (DDAC)',
    'Ultra-low volume microbial fogging for all high-touch surfaces',
    TRUE
  )
ON CONFLICT (agency_id, service_key) DO NOTHING;


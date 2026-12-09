-- StockBridge Development / Pilot Demonstration Seed Data
-- Note: Contains fictional Bamenda demonstration records only (zero production PII or secrets).

INSERT INTO businesses (id, owner_uid, name, business_type, phone, address, currency, timezone)
VALUES ('biz_demo_bamenda', 'demo_owner_uid', 'Bamenda Pride Provisions', 'provision_store', '+237 677 00 00 00', 'Commercial Avenue, Bamenda II', 'XAF', 'Africa/Douala')
ON CONFLICT (id) DO NOTHING;

INSERT INTO stores (id, business_id, owner_uid, name, code, locality, phone)
VALUES ('store_demo_bmd01', 'biz_demo_bamenda', 'demo_owner_uid', 'Main Commercial Ave Branch', 'BMD01', 'Bamenda Commercial Avenue', '+237 677 00 00 00')
ON CONFLICT (id) DO NOTHING;

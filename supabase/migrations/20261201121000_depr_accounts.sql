INSERT INTO accounts (code, name_ar, name_en, account_type, normal_balance, is_group)
SELECT * FROM (VALUES
  ('5010','مصروف الإهلاك','Depreciation Expense','expense','debit',false),
  ('1510','إهلاك مجمع','Accumulated Depreciation','asset','credit',false)
) AS v(code,name_ar,name_en,account_type,normal_balance,is_group)
WHERE NOT EXISTS (SELECT 1 FROM accounts WHERE code = v.code);

INSERT INTO account_mappings (mapping_key, account_id)
SELECT 'depreciation_expense', id FROM accounts WHERE code='5010'
ON CONFLICT (mapping_key) DO NOTHING;
INSERT INTO account_mappings (mapping_key, account_id)
SELECT 'accum_depreciation', id FROM accounts WHERE code='1510'
ON CONFLICT (mapping_key) DO NOTHING;

INSERT INTO accounts (code, name_ar, name_en, account_type, normal_balance, is_group)
SELECT '2410','ضريبة الاستقطاع مستحقة الدفع','WHT Payable','liability','credit',false
WHERE NOT EXISTS (SELECT 1 FROM accounts WHERE code='2410');

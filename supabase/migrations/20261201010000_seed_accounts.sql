INSERT INTO accounts (code, name_ar, name_en, account_type, normal_balance, is_group)
SELECT * FROM (VALUES
  ('1000','الصندوق','Cash','asset','debit',false),
  ('1100','البنك','Bank','asset','debit',false),
  ('1200','العملاء','Accounts Receivable','asset','debit',false),
  ('1300','المخزون','Inventory','asset','debit',false),
  ('2000','الموردون','Accounts Payable','liability','credit',false),
  ('4000','المبيعات','Sales Revenue','revenue','credit',false),
  ('5000','تكلفة المبيعات','Cost of Goods Sold','expense','debit',false)
) AS v(code,name_ar,name_en,account_type,normal_balance,is_group)
WHERE NOT EXISTS (SELECT 1 FROM accounts);

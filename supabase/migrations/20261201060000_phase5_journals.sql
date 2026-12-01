ALTER TABLE general_expenses ADD COLUMN IF NOT EXISTS account_id uuid REFERENCES accounts(id);

INSERT INTO accounts (code, name_ar, name_en, account_type, normal_balance, is_group)
SELECT '1400','ضريبة المدخلات','VAT Input','asset','debit',false
WHERE NOT EXISTS (SELECT 1 FROM accounts WHERE code='1400');

INSERT INTO account_mappings (mapping_key, account_id)
SELECT 'vat_input', id FROM accounts WHERE code='1400'
ON CONFLICT (mapping_key) DO NOTHING;
INSERT INTO account_mappings (mapping_key, account_id)
SELECT 'cash', id FROM accounts WHERE code='1000'
ON CONFLICT (mapping_key) DO NOTHING;
INSERT INTO account_mappings (mapping_key, account_id)
SELECT 'accounts_payable', id FROM accounts WHERE code='2000'
ON CONFLICT (mapping_key) DO NOTHING;

CREATE OR REPLACE FUNCTION fn_generate_purchase_journal(p_invoice_id uuid)
RETURNS uuid LANGUAGE plpgsql AS $$
DECLARE inv public.purchase_invoices; v_fy uuid; v_fp uuid; v_inv uuid; v_ap uuid; v_vat uuid;
  v_total numeric; v_entry uuid;
BEGIN
  SELECT * INTO inv FROM public.purchase_invoices WHERE id=p_invoice_id;
  SELECT id INTO v_fy FROM fiscal_years WHERE is_current=true LIMIT 1;
  SELECT id INTO v_fp FROM fiscal_periods WHERE fiscal_year_id=v_fy AND status='open' LIMIT 1;
  SELECT account_id INTO v_inv FROM account_mappings WHERE mapping_key='inventory';
  SELECT account_id INTO v_ap FROM account_mappings WHERE mapping_key='accounts_payable';
  SELECT account_id INTO v_vat FROM account_mappings WHERE mapping_key='vat_input';
  v_total := coalesce(inv.total,0);
  INSERT INTO journal_entries (fiscal_year_id, fiscal_period_id, entry_date, entry_type, source_type, source_id, source_number, description, status, currency_code, exchange_rate, total_debit_base, total_credit_base, total_debit_foreign, total_credit_foreign)
  VALUES (v_fy, v_fp, now()::date, 'purchase', 'purchase_invoice', inv.id, inv.number::text, 'قيد فاتورة شراء', 'posted', 'YER', 1, v_total, v_total, v_total, v_total)
  RETURNING id INTO v_entry;
  INSERT INTO journal_lines (journal_entry_id, line_no, account_id, debit_base, credit_base, debit_foreign, credit_foreign, currency_code)
  VALUES (v_entry,1,v_inv,v_total,0,v_total,0,'YER'),
         (v_entry,2,v_ap,0,v_total,0,v_total,'YER');
  RETURN v_entry;
END;
$$;

CREATE OR REPLACE FUNCTION fn_generate_expense_journal(p_expense_id uuid)
RETURNS uuid LANGUAGE plpgsql AS $$
DECLARE e public.general_expenses; v_fy uuid; v_fp uuid; v_cash uuid; v_entry uuid; v_amt numeric;
BEGIN
  SELECT * INTO e FROM public.general_expenses WHERE id=p_expense_id;
  SELECT id INTO v_fy FROM fiscal_years WHERE is_current=true LIMIT 1;
  SELECT id INTO v_fp FROM fiscal_periods WHERE fiscal_year_id=v_fy AND status='open' LIMIT 1;
  SELECT account_id INTO v_cash FROM account_mappings WHERE mapping_key='cash';
  v_amt := coalesce(e.amount,0)*coalesce(e.rate_to_yer,1);
  INSERT INTO journal_entries (fiscal_year_id, fiscal_period_id, entry_date, entry_type, source_type, source_id, source_number, description, status, currency_code, exchange_rate, total_debit_base, total_credit_base, total_debit_foreign, total_credit_foreign)
  VALUES (v_fy, v_fp, coalesce(e.expense_date, now()::date), 'expense', 'general_expense', e.id, e.number::text, coalesce(e.description,'مصروف'), 'posted', e.currency_code, coalesce(e.rate_to_yer,1), v_amt, v_amt, v_amt, v_amt)
  RETURNING id INTO v_entry;
  INSERT INTO journal_lines (journal_entry_id, line_no, account_id, debit_base, credit_base, debit_foreign, credit_foreign, currency_code)
  VALUES (v_entry,1,coalesce(e.account_id, (SELECT id FROM accounts WHERE code='5000')), v_amt,0,v_amt,0,e.currency_code),
         (v_entry,2,v_cash,0,v_amt,0,v_amt,e.currency_code);
  RETURN v_entry;
END;
$$;

CREATE OR REPLACE FUNCTION fn_generate_voucher_journal(p_voucher_id uuid)
RETURNS uuid LANGUAGE plpgsql AS $$
DECLARE v public.vouchers; v_fy uuid; v_fp uuid; v_cash uuid; v_ar uuid; v_ap uuid; v_entry uuid; v_amt numeric;
BEGIN
  SELECT * INTO v FROM public.vouchers WHERE id=p_voucher_id;
  SELECT id INTO v_fy FROM fiscal_years WHERE is_current=true LIMIT 1;
  SELECT id INTO v_fp FROM fiscal_periods WHERE fiscal_year_id=v_fy AND status='open' LIMIT 1;
  SELECT account_id INTO v_cash FROM account_mappings WHERE mapping_key='cash';
  SELECT account_id INTO v_ar FROM account_mappings WHERE mapping_key='accounts_receivable';
  SELECT account_id INTO v_ap FROM account_mappings WHERE mapping_key='accounts_payable';
  v_amt := coalesce(v.amount,0)*coalesce(v.exchange_rate_to_yer,1);
  INSERT INTO journal_entries (fiscal_year_id, fiscal_period_id, entry_date, entry_type, source_type, source_id, source_number, description, status, currency_code, exchange_rate, total_debit_base, total_credit_base, total_debit_foreign, total_credit_foreign)
  VALUES (v_fy, v_fp, now()::date, 'receipt', 'voucher', v.id, v.number::text, coalesce(v.notes,'سند'), 'posted', v.currency_code, coalesce(v.exchange_rate_to_yer,1), v_amt, v_amt, v_amt, v_amt)
  RETURNING id INTO v_entry;
  IF v.kind = 'receipt' THEN
    INSERT INTO journal_lines (journal_entry_id, line_no, account_id, debit_base, credit_base, debit_foreign, credit_foreign, currency_code)
    VALUES (v_entry,1,v_cash,v_amt,0,v_amt,0,v.currency_code),
           (v_entry,2,v_ar,0,v_amt,0,v_amt,v.currency_code);
  ELSE
    INSERT INTO journal_lines (journal_entry_id, line_no, account_id, debit_base, credit_base, debit_foreign, credit_foreign, currency_code)
    VALUES (v_entry,1,v_ap,v_amt,0,v_amt,0,v.currency_code),
           (v_entry,2,v_cash,0,v_amt,0,v_amt,v.currency_code);
  END IF;
  RETURN v_entry;
END;
$$;

-- Triggers on status posted
CREATE OR REPLACE FUNCTION trg_purchase_posted() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.status IS DISTINCT FROM OLD.status AND NEW.status='posted' THEN
    PERFORM fn_generate_purchase_journal(NEW.id);
  END IF;
  RETURN NEW;
END;
$$;
CREATE OR REPLACE FUNCTION trg_purchase_posted() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  PERFORM fn_generate_purchase_journal(NEW.id);
  RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS trg_purchase_journal ON purchase_invoices;
CREATE TRIGGER trg_purchase_journal AFTER INSERT ON purchase_invoices
  FOR EACH ROW EXECUTE FUNCTION trg_purchase_posted();
CREATE OR REPLACE FUNCTION trg_expense_posted() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  PERFORM fn_generate_expense_journal(NEW.id);
  RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS trg_expense_journal ON general_expenses;
CREATE TRIGGER trg_expense_journal AFTER INSERT ON general_expenses
  FOR EACH ROW EXECUTE FUNCTION trg_expense_posted();

CREATE OR REPLACE FUNCTION trg_voucher_posted() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.status IS DISTINCT FROM OLD.status AND NEW.status='posted' THEN
    PERFORM fn_generate_voucher_journal(NEW.id);
  END IF;
  RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS trg_voucher_journal ON vouchers;
CREATE TRIGGER trg_voucher_journal AFTER UPDATE ON vouchers
  FOR EACH ROW EXECUTE FUNCTION trg_voucher_posted();

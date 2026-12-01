-- =====================================================================
-- المرحلة 1 (شاملة وموسّعة): السنوات والفترات، دليل الحسابات،
-- قيود اليومية، الأرصدة المجمعة، وسجل التدقيق
-- =====================================================================
-- 1) السنوات المالية
CREATE TABLE IF NOT EXISTS fiscal_years (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  code text NOT NULL UNIQUE,
  name text NOT NULL UNIQUE,
  start_date date NOT NULL,
  end_date date NOT NULL,
  status text NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'closed')),
  is_current boolean NOT NULL DEFAULT false,
  closing_entry_id uuid,
  closed_at timestamptz,
  closed_by uuid,
  notes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK (end_date >= start_date)
);
-- 2) الفترات المالية (الشهور + فترة تسوية/إقفال اختيارية رقم 13)
CREATE TABLE IF NOT EXISTS fiscal_periods (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  fiscal_year_id uuid NOT NULL REFERENCES fiscal_years(id) ON DELETE RESTRICT,
  period_number int NOT NULL CHECK (period_number BETWEEN 1 AND 13),
  name text NOT NULL,
  start_date date NOT NULL,
  end_date date NOT NULL,
  status text NOT NULL DEFAULT 'open' CHECK (
    status IN ('open', 'temporarily_closed', 'permanently_closed')
  ),
  closed_at timestamptz,
  closed_by uuid,
  reopened_at timestamptz,
  reopened_by uuid,
  reopen_reason text,
  notes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (fiscal_year_id, period_number),
  CHECK (end_date >= start_date)
);
CREATE INDEX IF NOT EXISTS idx_fiscal_periods_year_dates
  ON fiscal_periods (fiscal_year_id, start_date, end_date);
-- 3) دليل الحسابات (Chart of Accounts)
CREATE TABLE IF NOT EXISTS accounts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  code text NOT NULL UNIQUE,
  name_ar text NOT NULL,
  name_en text NOT NULL,
  parent_id uuid REFERENCES accounts(id) ON DELETE RESTRICT,
  level int NOT NULL DEFAULT 1 CHECK (level >= 1),
  account_type text NOT NULL CHECK (
    account_type IN ('asset', 'liability', 'equity', 'revenue', 'expense')
  ),
  sub_type text CHECK (
    sub_type IN (
      'cash', 'bank', 'accounts_receivable', 'notes_receivable',
      'inventory', 'prepaid_supplier', 'vat_input', 'fixed_asset', 'accum_depreciation',
      'accounts_payable', 'notes_payable', 'customer_advance', 'vat_output',
      'accrued_expense', 'accrued_salary', 'capital', 'retained_earnings',
      'current_earnings', 'partner_current', 'sales_revenue', 'sales_return',
      'sales_discount', 'other_revenue', 'fx_gain', 'cogs', 'purchases',
      'purchase_return', 'purchase_discount', 'operating_expense', 'commission_expense',
      'stock_variance', 'fx_loss', 'depreciation_expense', 'other'
    )
  ),
  normal_balance text NOT NULL CHECK (normal_balance IN ('debit', 'credit')),
  is_group boolean NOT NULL DEFAULT false,
  is_active boolean NOT NULL DEFAULT true,
  is_system boolean NOT NULL DEFAULT false,
  requires_party boolean NOT NULL DEFAULT false,
  allowed_party_type text CHECK (allowed_party_type IN ('customer', 'supplier', 'employee', 'any')),
  requires_cost_center boolean NOT NULL DEFAULT false,
  currency_code text NOT NULL DEFAULT 'ALL',
  sort_order int NOT NULL DEFAULT 0,
  notes text,
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK (id <> parent_id)
);
CREATE INDEX IF NOT EXISTS idx_accounts_parent ON accounts (parent_id);
CREATE INDEX IF NOT EXISTS idx_accounts_type_active ON accounts (account_type, is_active, is_group);
-- 4) عدادات أرقام القيود التسلسلية لكل سنة مالية
CREATE TABLE IF NOT EXISTS journal_entry_sequences (
  fiscal_year_id uuid PRIMARY KEY REFERENCES fiscal_years(id) ON DELETE RESTRICT,
  prefix text NOT NULL DEFAULT 'JV-',
  last_number bigint NOT NULL DEFAULT 0 CHECK (last_number >= 0),
  updated_at timestamptz NOT NULL DEFAULT now()
);
-- 5) رأس قيد اليومية (Journal Entries)
CREATE TABLE IF NOT EXISTS journal_entries (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  fiscal_year_id uuid NOT NULL REFERENCES fiscal_years(id) ON DELETE RESTRICT,
  fiscal_period_id uuid NOT NULL REFERENCES fiscal_periods(id) ON DELETE RESTRICT,
  entry_number text,
  entry_date date NOT NULL,
  entry_type text NOT NULL CHECK (
    entry_type IN (
      'manual', 'sales', 'purchase', 'sales_return', 'purchase_return',
      'receipt', 'payment', 'expense', 'cash_movement', 'stock_transfer',
      'stock_adjustment', 'commission', 'fx_revaluation', 'depreciation',
      'opening', 'closing', 'reversal'
    )
  ),
  source_type text,
  source_id uuid,
  source_number text,
  description text NOT NULL,
  reference_no text,
  status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'posted', 'reversed')),
  currency_code text NOT NULL,
  exchange_rate numeric(18, 8) NOT NULL DEFAULT 1 CHECK (exchange_rate > 0),
  total_debit_base numeric(18, 4) NOT NULL DEFAULT 0 CHECK (total_debit_base >= 0),
  total_credit_base numeric(18, 4) NOT NULL DEFAULT 0 CHECK (total_credit_base >= 0),
  total_debit_foreign numeric(18, 4) NOT NULL DEFAULT 0 CHECK (total_debit_foreign >= 0),
  total_credit_foreign numeric(18, 4) NOT NULL DEFAULT 0 CHECK (total_credit_foreign >= 0),
  reversal_of_id uuid UNIQUE REFERENCES journal_entries(id) ON DELETE RESTRICT,
  reversed_by_id uuid UNIQUE REFERENCES journal_entries(id) ON DELETE RESTRICT,
  reversal_reason text,
  idempotency_key text UNIQUE,
  requires_second_approval boolean NOT NULL DEFAULT false,
  approved_by uuid,
  approved_at timestamptz,
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  posted_by uuid,
  posted_at timestamptz,
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (fiscal_year_id, entry_number)
);
ALTER TABLE fiscal_years
  DROP CONSTRAINT IF EXISTS fk_fiscal_years_closing_entry,
  ADD CONSTRAINT fk_fiscal_years_closing_entry
    FOREIGN KEY (closing_entry_id) REFERENCES journal_entries(id) ON DELETE RESTRICT;
CREATE INDEX IF NOT EXISTS idx_journal_entries_date ON journal_entries (entry_date);
CREATE INDEX IF NOT EXISTS idx_journal_entries_status ON journal_entries (status, fiscal_period_id);
CREATE INDEX IF NOT EXISTS idx_journal_entries_source ON journal_entries (source_type, source_id)
  WHERE source_id IS NOT NULL;
-- 6) سطور قيد اليومية (Journal Lines)
CREATE TABLE IF NOT EXISTS journal_lines (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  journal_entry_id uuid NOT NULL REFERENCES journal_entries(id) ON DELETE CASCADE,
  line_no int NOT NULL CHECK (line_no > 0),
  account_id uuid NOT NULL REFERENCES accounts(id) ON DELETE RESTRICT,
  description text,
  party_type text CHECK (party_type IN ('customer', 'supplier', 'employee')),
  party_id uuid,
  cost_center_id uuid,
  branch_id uuid,
  currency_code text,
  exchange_rate numeric(18, 8) CHECK (exchange_rate IS NULL OR exchange_rate > 0),
  debit_foreign numeric(18, 4) NOT NULL DEFAULT 0 CHECK (debit_foreign >= 0),
  credit_foreign numeric(18, 4) NOT NULL DEFAULT 0 CHECK (credit_foreign >= 0),
  debit_base numeric(18, 4) NOT NULL DEFAULT 0 CHECK (debit_base >= 0),
  credit_base numeric(18, 4) NOT NULL DEFAULT 0 CHECK (credit_base >= 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (journal_entry_id, line_no),
  CHECK (
    (debit_base > 0 AND credit_base = 0 AND debit_foreign >= 0 AND credit_foreign = 0)
    OR
    (credit_base > 0 AND debit_base = 0 AND credit_foreign >= 0 AND debit_foreign = 0)
  ),
  CHECK (
    (party_type IS NULL AND party_id IS NULL)
    OR (party_type IS NOT NULL AND party_id IS NOT NULL)
  )
);
CREATE INDEX IF NOT EXISTS idx_journal_lines_entry ON journal_lines (journal_entry_id);
CREATE INDEX IF NOT EXISTS idx_journal_lines_account ON journal_lines (account_id);
CREATE INDEX IF NOT EXISTS idx_journal_lines_party ON journal_lines (party_type, party_id)
  WHERE party_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_journal_lines_cost_center ON journal_lines (cost_center_id)
  WHERE cost_center_id IS NOT NULL;
-- 7) جدول الأرصدة المجمعة للحسابات (Account Balances)
CREATE TABLE IF NOT EXISTS account_balances (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  fiscal_year_id uuid NOT NULL REFERENCES fiscal_years(id) ON DELETE RESTRICT,
  fiscal_period_id uuid NOT NULL REFERENCES fiscal_periods(id) ON DELETE RESTRICT,
  account_id uuid NOT NULL REFERENCES accounts(id) ON DELETE RESTRICT,
  currency_code text NOT NULL,
  opening_debit_base numeric(18, 4) NOT NULL DEFAULT 0,
  opening_credit_base numeric(18, 4) NOT NULL DEFAULT 0,
  period_debit_base numeric(18, 4) NOT NULL DEFAULT 0,
  period_credit_base numeric(18, 4) NOT NULL DEFAULT 0,
  closing_debit_base numeric(18, 4) NOT NULL DEFAULT 0,
  closing_credit_base numeric(18, 4) NOT NULL DEFAULT 0,
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (fiscal_year_id, fiscal_period_id, account_id, currency_code)
);
-- 8) سجل التدقيق (Audit Log - للإضافة فقط بدون تعديل أو حذف)
CREATE TABLE IF NOT EXISTS audit_log (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_id uuid,
  action text NOT NULL,
  table_name text NOT NULL,
  record_id uuid,
  reason text,
  old_data jsonb,
  new_data jsonb,
  ip_address inet,
  user_agent text,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_audit_log_table_record ON audit_log (table_name, record_id, created_at DESC);
-- =====================================================================
-- المشغلات والقواعد الصارمة على مستوى قاعدة البيانات
-- =====================================================================
-- أ) منع التعديل والحذف على سجل التدقيق نهائياً
CREATE OR REPLACE FUNCTION fn_audit_log_immutable()
RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'audit_log is append-only: UPDATE and DELETE are strictly prohibited';
END;
$$;
DROP TRIGGER IF EXISTS trg_audit_log_immutable ON audit_log;
CREATE TRIGGER trg_audit_log_immutable
  BEFORE UPDATE OR DELETE ON audit_log
  FOR EACH ROW EXECUTE FUNCTION fn_audit_log_immutable();
-- ب) التحقق من صحة الفترة والحساب عند إنشاء/تعديل القيد أو سطوره
CREATE OR REPLACE FUNCTION fn_validate_period_open(p_period_id uuid, p_entry_date date)
RETURNS void LANGUAGE plpgsql AS $$
DECLARE
  v_status text;
  v_start date;
  v_end date;
BEGIN
  SELECT status, start_date, end_date
    INTO v_status, v_start, v_end
  FROM fiscal_periods
  WHERE id = p_period_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Fiscal period % does not exist', p_period_id;
  END IF;
  IF v_status <> 'open' THEN
    RAISE EXCEPTION 'Cannot post or modify entries in a closed fiscal period (status: %)', v_status;
  END IF;
  IF p_entry_date < v_start OR p_entry_date > v_end THEN
    RAISE EXCEPTION 'Entry date % is outside fiscal period range [% .. %]', p_entry_date, v_start, v_end;
  END IF;
END;
$$;
CREATE OR REPLACE FUNCTION fn_journal_entry_before_write()
RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  -- منع تعديل أو حذف قيد مرحّل
  IF TG_OP = 'DELETE' THEN
    IF OLD.status = 'posted' THEN
      RAISE EXCEPTION 'Cannot delete a posted journal entry (%). Use a reversal entry instead.', OLD.id;
    END IF;
    RETURN OLD;
  END IF;
  IF TG_OP = 'UPDATE' AND OLD.status = 'posted' THEN
    -- يُسمح فقط بتحديث حقل reversed_by_id عند إنشاء قيد عكسي مستقل
    IF NEW.entry_date IS DISTINCT FROM OLD.entry_date
       OR NEW.entry_type IS DISTINCT FROM OLD.entry_type
       OR NEW.description IS DISTINCT FROM OLD.description
       OR NEW.currency_code IS DISTINCT FROM OLD.currency_code
       OR NEW.exchange_rate IS DISTINCT FROM OLD.exchange_rate
       OR NEW.total_debit_base IS DISTINCT FROM OLD.total_debit_base
       OR NEW.total_credit_base IS DISTINCT FROM OLD.total_credit_base
       OR NEW.status IS DISTINCT FROM OLD.status
    THEN
      RAISE EXCEPTION 'Posted journal entries cannot be edited. Create a reversal entry instead.';
    END IF;
  END IF;
  -- التحقق من أن الفترة مفتوحة والتاريخ يقع ضمنها
  PERFORM fn_validate_period_open(NEW.fiscal_period_id, NEW.entry_date);
  -- عند الترحيل: التحقق من التوازن وتوليد رقم القيد التسلسلي إذا لم يكن موجوداً
  IF NEW.status = 'posted' THEN
    IF NEW.total_debit_base <= 0 OR NEW.total_credit_base <= 0 THEN
      RAISE EXCEPTION 'Posted journal entry must have positive debit and credit totals';
    END IF;
    IF NEW.total_debit_base <> NEW.total_credit_base
       OR NEW.total_debit_foreign <> NEW.total_credit_foreign THEN
      RAISE EXCEPTION 'Journal entry is unbalanced: debit (%) != credit (%)',
        NEW.total_debit_base, NEW.total_credit_base;
    END IF;
    IF NEW.entry_number IS NULL OR btrim(NEW.entry_number) = '' THEN
      INSERT INTO journal_entry_sequences (fiscal_year_id, last_number)
      VALUES (NEW.fiscal_year_id, 1)
      ON CONFLICT (fiscal_year_id) DO UPDATE
        SET last_number = journal_entry_sequences.last_number + 1,
            updated_at = now()
      RETURNING prefix || lpad(last_number::text, 6, '0') INTO NEW.entry_number;
    END IF;
    IF NEW.posted_at IS NULL THEN
      NEW.posted_at := now();
    END IF;
  END IF;
  NEW.updated_at := now();
  RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS trg_journal_entry_before_write ON journal_entries;
CREATE TRIGGER trg_journal_entry_before_write
  BEFORE INSERT OR UPDATE OR DELETE ON journal_entries
  FOR EACH ROW EXECUTE FUNCTION fn_journal_entry_before_write();
-- ج) التحقق من سطور القيد (عدم الترحيل على حساب تجميعي أو موقوف، وتطبيق شروط الطرف الثالث ومركز التكلفة)
CREATE OR REPLACE FUNCTION fn_journal_line_before_write()
RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
  v_acc record;
  v_entry_status text;
  v_period_id uuid;
  v_entry_date date;
BEGIN
  SELECT status, fiscal_period_id, entry_date
    INTO v_entry_status, v_period_id, v_entry_date
  FROM journal_entries
  WHERE id = COALESCE(NEW.journal_entry_id, OLD.journal_entry_id);
  IF v_entry_status = 'posted' THEN
    RAISE EXCEPTION 'Cannot insert, update, or delete lines of a posted journal entry';
  END IF;
  PERFORM fn_validate_period_open(v_period_id, v_entry_date);
  IF TG_OP = 'DELETE' THEN
    RETURN OLD;
  END IF;
  SELECT is_group, is_active, requires_party, requires_cost_center, code
    INTO v_acc
  FROM accounts
  WHERE id = NEW.account_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Account % does not exist', NEW.account_id;
  END IF;
  IF NOT v_acc.is_active THEN
    RAISE EXCEPTION 'Account % is inactive and cannot accept entries', v_acc.code;
  END IF;
  IF v_acc.is_group THEN
    RAISE EXCEPTION 'Account % is a group account and cannot accept direct postings', v_acc.code;
  END IF;
  IF v_acc.requires_party AND NEW.party_id IS NULL THEN
    RAISE EXCEPTION 'Account % requires a third party (customer/supplier/employee)', v_acc.code;
  END IF;
  IF v_acc.requires_cost_center AND NEW.cost_center_id IS NULL THEN
    RAISE EXCEPTION 'Account % requires a cost center', v_acc.code;
  END IF;
  RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS trg_journal_line_before_write ON journal_lines;
CREATE TRIGGER trg_journal_line_before_write
  BEFORE INSERT OR UPDATE OR DELETE ON journal_lines
  FOR EACH ROW EXECUTE FUNCTION fn_journal_line_before_write();
-- د) إعادة حساب مجاميع رأس القيد والتحقق من وجود سطرين على الأقل عند الترحيل
CREATE OR REPLACE FUNCTION fn_recalc_journal_totals()
RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
  v_entry_id uuid;
  v_line_count int;
  v_sum_db numeric(18, 4);
  v_sum_cr numeric(18, 4);
  v_sum_df numeric(18, 4);
  v_sum_cf numeric(18, 4);
  v_status text;
BEGIN
  v_entry_id := COALESCE(NEW.journal_entry_id, OLD.journal_entry_id);
  SELECT
    COUNT(*),
    COALESCE(SUM(debit_base), 0),
    COALESCE(SUM(credit_base), 0),
    COALESCE(SUM(debit_foreign), 0),
    COALESCE(SUM(credit_foreign), 0)
  INTO v_line_count, v_sum_db, v_sum_cr, v_sum_df, v_sum_cf
  FROM journal_lines
  WHERE journal_entry_id = v_entry_id;
  SELECT status INTO v_status FROM journal_entries WHERE id = v_entry_id;
  IF v_status = 'posted' THEN
    IF v_line_count < 2 THEN
      RAISE EXCEPTION 'Posted journal entry must have at least 2 lines';
    END IF;
    IF v_sum_db <> v_sum_cr OR v_sum_df <> v_sum_cf THEN
      RAISE EXCEPTION 'Journal entry lines are unbalanced: debit (%) != credit (%)', v_sum_db, v_sum_cr;
    END IF;
  END IF;
  UPDATE journal_entries
  SET
    total_debit_base = v_sum_db,
    total_credit_base = v_sum_cr,
    total_debit_foreign = v_sum_df,
    total_credit_foreign = v_sum_cf,
    updated_at = now()
  WHERE id = v_entry_id;
  RETURN COALESCE(NEW, OLD);
END;
$$;
DROP TRIGGER IF EXISTS trg_recalc_journal_totals ON journal_lines;
CREATE TRIGGER trg_recalc_journal_totals
  AFTER INSERT OR UPDATE OR DELETE ON journal_lines
  FOR EACH ROW EXECUTE FUNCTION fn_recalc_journal_totals();
-- هـ) منع حذف حساب عليه حركة أو تغيير نوعه بعد وجود حركات
CREATE OR REPLACE FUNCTION fn_protect_account_with_movements()
RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
  v_has_lines boolean;
BEGIN
  SELECT EXISTS(SELECT 1 FROM journal_lines WHERE account_id = OLD.id)
    INTO v_has_lines;
  IF TG_OP = 'DELETE' AND v_has_lines THEN
    RAISE EXCEPTION 'Cannot delete account % because it has journal movements. Deactivate it instead.', OLD.code;
  END IF;
  IF TG_OP = 'UPDATE' AND v_has_lines AND NEW.account_type IS DISTINCT FROM OLD.account_type THEN
    RAISE EXCEPTION 'Cannot change account_type of account % after transactions exist.', OLD.code;
  END IF;
  RETURN COALESCE(NEW, OLD);
END;
$$;
DROP TRIGGER IF EXISTS trg_protect_account_with_movements ON accounts;
CREATE TRIGGER trg_protect_account_with_movements
  BEFORE UPDATE OR DELETE ON accounts
  FOR EACH ROW EXECUTE FUNCTION fn_protect_account_with_movements();

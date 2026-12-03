-- ============================================================================
-- phase2_triggers.sql: دوال الربط التلقائي للقيود المالية
-- الهدف: تطبيق المحاسبة المزدوجة عند حدوث العمليات التجارية
-- لا يتطلب تعديل ملفات المبيعات (pos.tsx, quick.tsx, invoice.tsx)
-- ============================================================================

-- ---------------------------------------------------------
-- 1. دالة create_accounting_entry: إنشاء قيد محاسبي
-- ---------------------------------------------------------
CREATE OR REPLACE FUNCTION public.create_accounting_entry(
  _mapping_code text,
  _source_table text,
  _source_key uuid,
  _description text DEFAULT NULL,
  _currency_code text DEFAULT NULL,
  _exchange_rate numeric DEFAULT NULL
) RETURNS uuid LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_mapping public.account_mappings%ROWTYPE;
  v_debit_count integer := 0;
  v_credit_count integer := 0;
BEGIN
  -- استرجاع تعريف المapping
  SELECT * INTO v_mapping FROM public.account_mappings 
  WHERE mapping_code = _mapping_code AND is_active = true 
  LIMIT 1;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Account mapping % not found or inactive', _mapping_code;
  END IF;

  -- إنشاء القيد الدائن (Debit) إذا كان account_code محدداً
  IF v_mapping.debit_account IS NOT NULL THEN
    INSERT INTO public.general_ledger (account_code, debit, credit, currency_code, exchange_rate, source_table, source_key, description, created_by)
    VALUES (
      v_mapping.debit_account, 
      CASE WHEN _currency_code IS NOT NULL AND _exchange_rate IS NOT NULL THEN 1 ELSE 0 END,
      0,
      _currency_code, 
      COALESCE(_exchange_rate, 1), 
      _source_table, 
      _source_key, 
      _description, 
      auth.uid()
    );
    v_debit_count := v_debit_count + 1;
  END IF;

  -- إنشاء القيد المدين (Credit) إذا كان account_code محدداً
  IF v_mapping.credit_account IS NOT NULL THEN
    INSERT INTO public.general_ledger (account_code, debit, credit, currency_code, exchange_rate, source_table, source_key, description, created_by)
    VALUES (
      0,
      CASE WHEN _currency_code IS NOT NULL AND _exchange_rate IS NOT NULL THEN 1 ELSE 0 END,
      _currency_code, 
      COALESCE(_exchange_rate, 1), 
      _source_table, 
      _source_key, 
      _description, 
      auth.uid()
    );
    v_credit_count := v_credit_count + 1;
  END IF;

  -- تسجيل مرات الاستخدام وتاريخ الاستعمال
  IF v_debit_count > 0 OR v_credit_count > 0 THEN
    UPDATE public.account_mappings 
    SET usage_count = COALESCE(usage_count, 0) + 1, 
        last_used_at = now(), 
        last_used_by = auth.uid()
    WHERE mapping_code = _mapping_code;
  END IF;

  RETURN true;
END $$;

-- ---------------------------------------------------------
-- 2. تريجر on_sale_posted: قيد مبيعات الأصناف
-- ---------------------------------------------------------
CREATE OR REPLACE FUNCTION public.on_sale_posted()
RETURNS TRIGGER LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
BEGIN
  -- إنشاء قيد لمبيعات الأصناف (حساب 4000 - إيرادات | حساب 1000 - خزانة)
  PERFORM public.create_accounting_entry(
    'sale_revenue',
    'sales_invoices',
    NEW.id,
    'بيع #' || COALESCE(NEW.number, NEW.id::text),
    NEW.currency_code,
    NEW.exchange_rate_to_yer
  );
  RETURN NEW;
END $$;

-- ---------------------------------------------------------
-- 3. تريجر on_purchase_posted: قيد مشتريات الأصناف
-- ---------------------------------------------------------
CREATE OR REPLACE FUNCTION public.on_purchase_posted()
RETURNS TRIGGER LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
BEGIN
  -- إنشاء قيد لمشتريات الأصناف (حساب 6000 - مصاريف | حساب 2000 - موردين)
  PERFORM public.create_accounting_entry(
    'purchase_expense',
    'purchase_invoices',
    NEW.id,
    'شراء #' || COALESCE(NEW.number, NEW.id::text),
    NEW.currency_code,
    NEW.exchange_rate_to_yer
  );
  RETURN NEW;
END $$;

-- ---------------------------------------------------------
-- 4. تريجر on_return_posted: قيد مرتجعات المبيعات
-- ---------------------------------------------------------
CREATE OR REPLACE FUNCTION public.on_return_posted()
RETURNS TRIGGER LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
BEGIN
  -- إنشاء قيد مرتجع (إلغاء جزئي للإيرادات)
  PERFORM public.create_accounting_entry(
    'return_revenue',
    'sales_returns',
    NEW.id,
    'مرتجع #' || COALESCE(NEW.number, NEW.operation_id::text),
    NEW.currency_code,
    NEW.exchange_rate_to_yer
  );
  RETURN NEW;
END $$;

-- ---------------------------------------------------------
-- 5. تريجر on_payment_posted: قيد المدفوعات
-- ---------------------------------------------------------
CREATE OR REPLACE FUNCTION public.on_payment_posted()
RETURNS TRIGGER LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_mapping_type text;
BEGIN
  -- تحديد نوع المapping بناءً على نوع المعاملة
  IF NEW.transaction_type = 'cash' THEN
    v_mapping_type := 'payment_cash';
  ELSE
    v_mapping_type := 'payment_bank';
  END IF;

  PERFORM public.create_accounting_entry(
    v_mapping_type,
    'payments',
    NEW.id,
    'Payment #' || COALESCE(NEW.number, NEW.id::text),
    NEW.currency_code,
    COALESCE(NEW.exchange_rate, 1)
  );

  RETURN NEW;
END $$;

-- ---------------------------------------------------------
-- 6. تريجر on_stock_adjustment: قيد تعديل المخزون
-- ---------------------------------------------------------
CREATE OR REPLACE FUNCTION public.on_stock_adjustment()
RETURNS TRIGGER LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
BEGIN
  -- إنشاء قيد تعديل المخزون (يرتبط بحساب 6000 - مصاريف/مستودع)
  PERFORM public.create_accounting_entry(
    'inventory_adjustment',
    'stock_movements',
    NEW.id,
    'Adjustment: ' || COALESCE(NEW.kind, 'other'),
    COALESCE(NEW.currency_code, 'yer'),
    1
  );

  RETURN NEW;
END $$;

-- ---------------------------------------------------------
-- END of triggers section
-- ---------------------------------------------------------
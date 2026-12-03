-- ============================================================================
-- جدول account_mappings: الربط المحاسبي التلقائي
-- الهدف: ربط الحركات المالية (مبيعات، مشتريات، مرتجعات،payments، مخزون، تكلفة البضاعة المباعة)
-- بحسابات الخطة المحاسبية المقيدة لضمان تدفق الأتمتة المحاسبية.
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.account_mappings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  mapping_code text NOT NULL UNIQUE COMMENT 'كود الترقيم الفريد للمapping (e.g., sale_revenue, purchase_expense)',
  mapping_type text NOT NULL CHECK (mapping_type IN (
    'sale_revenue',       -- مبيعات: Revenue from sales
    'purchase_expense',   -- مشتريات: Expense from purchases
    'return_revenue',     -- مرتجعات: Revenue reversal from returns
    'payment_cash',       -- نقدية: Cash/bank transaction mapping
    'payment_bank',       -- بنكية: Bank transaction mapping
    'inventory_adjustment', -- مخزون: Adjustment mapping
    'cog_sold'            -- تكلفة البضاعة المباعة: Cost of Goods Sold
  )),
  -- ربط بالجداول المصدر
  source_table text NOT NULL COMMENT 'اسم جدول المصدر (sales_invoices, purchase_invoices, sales_returns, payments, stock_movements)',
  source_key text NOT NULL COMMENT 'مفتاح المصدر (id أو number) للربط مع الجدول',
  -- حسابات الخطة المحاسبية
  debit_account text COMMENT 'الحساب الدائن (Debit) - where money goes out',
  credit_account text COMMENT 'الحساب المدين (Credit) - where money comes in',
  -- عملة ونسبة
  currency_code text REFERENCES public.currencies(code),
  exchange_rate numeric NOT NULL DEFAULT 1 CHECK (exchange_rate > 0),
  -- حالة التفعيل
  is_active boolean NOT NULL DEFAULT true,
  is_auto_apply boolean NOT NULL DEFAULT true COMMENT 'تطبيق تلقائي عند حدوث الحركة',
  -- metadata
  description text COMMENT 'وصف للتعبير عن الغرض من المapping',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  -- مؤشرات الأداء
  usage_count integer NOT NULL DEFAULT 0 COMMENT 'عدد مرات تطبيق هذا المapping',
  last_used_at timestamptz
);

-- مؤشرات لأداء الاستعلامات
CREATE INDEX IF NOT EXISTS account_mappings_mapping_code_idx ON public.account_mappings (mapping_code);
CREATE INDEX IF NOT EXISTS account_mappings_mapping_type_idx ON public.account_mappings (mapping_type);
CREATE INDEX IF NOT EXISTS account_mappings_source_idx ON public.account_mappings (source_table, source_key);
CREATE INDEX IF NOT EXISTS account_mappings_active_idx ON public.account_mappings (is_active);
CREATE INDEX IF NOT EXISTS account_mappings_auto_idx ON public.account_mappings (is_auto_apply);

-- تفعيل Row Level Security
ALTER TABLE public.account_mappings ENABLE ROW LEVEL SECURITY;

-- سياسة القراءة: يمكن للجميع القراءة (بما فيها الضيوف للوحات التحكم)
CREATE POLICY "read account mappings" ON public.account_mappings FOR SELECT TO authenticated USING (true);

-- سياسة التحديث (يتم بواسطة الأدمن فقط)
CREATE POLICY "manage account mappings" ON public.account_mappings FOR ALL TO service_role USING (true);

-- تعليقات على الأعمدة لتوثيق الغرض
COMMENT ON COLUMN public.account_mappings.mapping_code IS 'كود الترقيم الفريد للمapping (e.g., sale_revenue, purchase_expense)';
COMMENT ON COLUMN public.account_mappings.mapping_type TYPE IS 'نوع الترقيم: sale_revenue, purchase_expense, return_revenue, payment_cash, payment_bank, inventory_adjustment, cog_sold';
COMMENT ON COLUMN public.account_mappings.source_table IS 'اسم جدول المصدر (sales_invoices, purchase_invoices, sales_returns, payments, stock_movements)';
COMMENT ON COLUMN public.account_mappings.source_key IS 'مفتاح المصدر (id أو number) للربط مع الجدول';
COMMENT ON COLUMN public.account_mappings.debit_account IS 'الحساب الدائن (Debit) - where money goes out';
COMMENT ON COLUMN public.account_mappings.credit_account IS 'الحساب المدين (Credit) - where money comes in';
COMMENT ON COLUMN public.account_mappings.currency_code IS 'عملة التحويل (يرتبط بجدول currencies)';
COMMENT ON COLUMN public.account_mappings.exchange_rate IS 'معدل التحويل للعملة (1 = العملة الأساسية)';
COMMENT ON COLUMN public.account_mappings.is_auto_apply IS 'تطبيق تلقائي عند حدوث الحركة';
COMMENT ON COLUMN public.account_mappings.usage_count IS 'عدد مرات تطبيق هذا المapping';
COMMENT ON COLUMN public.account_mappings.last_used_at IS 'آخر مرة استخدم فيها هذا المapping';

-- مثال توضيبي للإدراجات (يمكن إزالتها لاحقاً)
INSERT INTO public.account_mappings (mapping_code, mapping_type, source_table, debit_account, credit_account, description) VALUES
  ('sale_revenue', 'sale_revenue', 'sales_invoices', '4000', '1000', 'مبيعات الأصناف - إيرادات المبيعات'),
  ('purchase_expense', 'purchase_expense', 'purchase_invoices', '6000', '2000', 'مشريات الأصناف - نفقات الشراء'),
  ('return_revenue', 'return_revenue', 'sales_returns', '4000', '1000', 'مرتجعات الأصناف - إلغاء إيرادات'),
  ('payment_cash', 'payment_cash', 'payments', '1000', '2000', 'حركة نقدية - خزانة الصندوق'),
  ('payment_bank', 'payment_bank', 'payments', '1100', '1000', 'حركة بنكية - حساب البنك'),
  ('inventory_adjustment', 'inventory_adjustment', 'stock_movements', '6000', '1000', 'تعديل المخزون - مصاريف'),
  ('cog_sold', 'cog_sold', 'stock_movements', '5000', '1000', 'تكلفة البضاعة المباعة - تكلفة المبيعات');

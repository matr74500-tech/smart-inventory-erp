-- ============================================================================
-- migration 0040: جدول account_mappings (مع DROP TABLE لضمان التوافق)
-- ============================================================================

-- أولاً: حذف الجدول إن وجد (لتجنب خطأ column does not exist)
DROP TABLE IF EXISTS public.account_mappings;

-- ثانياً: إنشاء الجدول من الصفر
CREATE TABLE IF NOT EXISTS public.account_mappings (
  mapping_code text PRIMARY KEY,
  name_ar text NOT NULL,
  name_en text NOT NULL,
  debit_account text,
  credit_account text,
  is_active boolean DEFAULT true,
  usage_count integer DEFAULT 0,
  last_used_at timestamptz,
  last_used_by uuid REFERENCES auth.users(id)
);

-- ثالثاً: إدخال بيانات مطابقة الحسابات للمحاسبة المزدوجة
INSERT INTO public.account_mappings (mapping_code, name_ar, name_en, debit_account, credit_account, is_active) VALUES
-- مبيعات (Revenue)
('sale_revenue', 'إيرادات المبيعات', 'Sales Revenue', '4000', '1000', true),
-- مصاريف (Expenses)
('purchase_expense', 'مصاريف المشتريات', 'Purchase Expenses', '6000', '2000', true),
-- مرتجعات (Returns)
('return_revenue', 'مرتجعات المبيعات', 'Return Revenue', '1000', '4000', true),
-- مدفوعات نقدية (Cash Payments)
('payment_cash', 'مدفوعات نقدية', 'Cash Payments', '1000', '2000', true),
-- مدفوعات بنكية (Bank Payments)
('payment_bank', 'مدفوعات بنكية', 'Bank Payments', '1100', '1000', true),
-- تعديل المخزون (Inventory Adjustment)
('inventory_adjustment', 'تعديل المخزون', 'Inventory Adjustment', '6000', '1000', true),
-- تكلفة البضاعة المباعة (COGS Sold)
('cog_sold', 'تكلفة البضاعة المباعة', 'COGS Sold', '5000', '1000', true);

-- تعليقات على الجدول
COMMENT ON TABLE public.account_mappings IS 'جدول مطابقة الحسابات للمحاسبة المزدوجة - determines debit/credit accounts for automatic ledger entries';
COMMENT ON COLUMN public.account_mappings.mapping_code IS 'كود المطابقة (unique identifier for the mapping type)';
COMMENT ON COLUMN public.account_mappings.name_ar IS 'اسم الحساب باللغة العربية';
COMMENT ON COLUMN public.account_mappings.name_en IS 'اسم الحساب باللغة الإنجليزية';
COMMENT ON COLUMN public.account_mappings.debit_account IS 'كود الحساب الدائن (debit account) - حيث يذهب المال';
COMMENT ON COLUMN public.account_mappings.credit_account IS 'كود الحساب المدين (credit account) - حيث يأتي المال';
COMMENT ON COLUMN public.account_mappings.is_active IS 'هل المطابقة فعالة (يمكن استخدامها في التروiggers)';
COMMENT ON COLUMN public.account_mappings.usage_count IS 'عدد مرات الاستخدام (للإحصائيات)';
COMMENT ON COLUMN public.account_mappings.last_used_at IS 'آخر تاريخ استعمال';
COMMENT ON COLUMN public.account_mappings.last_used_by IS 'المستخدم الذي_last استخدام';

-- فهرس لأداء الاستعلامات
CREATE INDEX IF NOT EXISTS account_mappings_code_idx ON public.account_mappings (mapping_code);
CREATE INDEX IF NOT EXISTS account_mappings_active_idx ON public.account_mappings (is_active);
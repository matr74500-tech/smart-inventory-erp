import { useState, useEffect } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { AppShell } from "@/components/AppShell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { supabase } from "@/integrations/supabase/client";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

export const Route = createFileRoute("/accounting/vat-return")({ component: VatReturnPage });

function VatReturnPage() {
  const [years, setYears] = useState<any[]>([]);
  const [periods, setPeriods] = useState<any[]>([]);
  const [yearId, setYearId] = useState("");
  const [periodId, setPeriodId] = useState("");
  const [data, setData] = useState<any>(null);

  useEffect(() => {
    supabase
      .from("fiscal_years")
      .select("*")
      .order("start_date", { ascending: false })
      .then(({ data }) => setYears(data ?? []));
  }, []);

  useEffect(() => {
    if (yearId) {
      supabase
        .from("fiscal_periods")
        .select("*")
        .eq("fiscal_year_id", yearId)
        .eq("status", "open")
        .order("period_number")
        .then(({ data }) => setPeriods(data ?? []));
    }
  }, [yearId]);

  async function calculate() {
    if (!periodId) return;
    const { data: pd } = await supabase
      .from("fiscal_periods")
      .select("*")
      .eq("id", periodId)
      .single();
    if (!pd) return;

    const { data: sales } = await supabase
      .from("journal_lines")
      .select("debit_base, credit_base, accounts!inner(code, account_type)")
      .eq("journal_entries.status", "posted")
      .gte("journal_entries.entry_date", pd.start_date)
      .lte("journal_entries.entry_date", pd.end_date)
      .in("accounts.code", ["4000"]);

    const { data: purchases } = await supabase
      .from("journal_lines")
      .select("debit_base, credit_base, accounts!inner(code, account_type)")
      .eq("journal_entries.status", "posted")
      .gte("journal_entries.entry_date", pd.start_date)
      .lte("journal_entries.entry_date", pd.end_date)
      .in("accounts.code", ["1300"]);

    const salesVatable = (sales ?? []).reduce(
      (s, l) => s + (l.credit_base || 0) - (l.debit_base || 0),
      0,
    );
    const outputTax = salesVatable * 0.15;
    const purchasesVatable = (purchases ?? []).reduce(
      (s, l) => s + (l.debit_base || 0) - (l.credit_base || 0),
      0,
    );
    const inputTax = purchasesVatable * 0.15;

    setData({
      period_from: pd.start_date,
      period_to: pd.end_date,
      sales_vatable: salesVatable,
      sales_exempt: 0,
      output_tax: outputTax,
      purchases_vatable: purchasesVatable,
      input_tax: inputTax,
      net_tax_due: outputTax - inputTax,
    });
  }

  async function save() {
    if (!data || !periodId) return;
    await supabase.from("vat_returns").upsert({
      fiscal_year_id: yearId,
      fiscal_period_id: periodId,
      ...data,
      status: "draft",
    });
    alert("تم الحفظ كمسودة");
  }

  return (
    <AppShell>
      <div className="p-4 space-y-4">
        <h1 className="text-xl font-bold">إقرار ضريبة القيمة المضافة</h1>
        <div className="flex gap-2">
          <Select value={yearId} onValueChange={setYearId}>
            <SelectTrigger className="w-48">
              <SelectValue placeholder="السنة" />
            </SelectTrigger>
            <SelectContent>
              {years.map((y) => (
                <SelectItem key={y.id} value={y.id}>
                  {y.code}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Select value={periodId} onValueChange={setPeriodId}>
            <SelectTrigger className="w-48">
              <SelectValue placeholder="الفترة" />
            </SelectTrigger>
            <SelectContent>
              {periods.map((p) => (
                <SelectItem key={p.id} value={p.id}>
                  فترة {p.period_number}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Button onClick={calculate}>احسب</Button>
          <Button onClick={save} disabled={!data}>
            حفظ مسودة
          </Button>
        </div>
        {data && (
          <div className="grid md:grid-cols-2 gap-4">
            <div className="border p-4">
              <h3 className="font-bold mb-2">المبيعات</h3>
              <div className="flex justify-between">
                <span>خاضعة للضريبة</span>
                <span>{data.sales_vatable}</span>
              </div>
              <div className="flex justify-between">
                <span>معفاة</span>
                <span>{data.sales_exempt}</span>
              </div>
              <div className="flex justify-between font-bold">
                <span>ضريبة المخرجات (15%)</span>
                <span>{data.output_tax}</span>
              </div>
            </div>
            <div className="border p-4">
              <h3 className="font-bold mb-2">المشتريات</h3>
              <div className="flex justify-between">
                <span>خاضعة للضريبة</span>
                <span>{data.purchases_vatable}</span>
              </div>
              <div className="flex justify-between font-bold">
                <span>ضريبة المدخلات (15%)</span>
                <span>{data.input_tax}</span>
              </div>
            </div>
            <div className="border p-4 md:col-span-2 bg-yellow-50">
              <h3 className="font-bold mb-2">الملخص</h3>
              <div className="flex justify-between">
                <span>إجمالي ضريبة المخرجات</span>
                <span>{data.output_tax}</span>
              </div>
              <div className="flex justify-between">
                <span>إجمالي ضريبة المدخلات</span>
                <span>{data.input_tax}</span>
              </div>
              <div className="flex justify-between font-bold text-lg">
                <span>الصافي المستحق</span>
                <span className={data.net_tax_due >= 0 ? "text-red-600" : "text-green-600"}>
                  {data.net_tax_due}
                </span>
              </div>
            </div>
          </div>
        )}
      </div>
    </AppShell>
  );
}

import { useState, useEffect } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { AppShell } from "@/components/AppShell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { supabase } from "@/integrations/supabase/client";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

export const Route = createFileRoute("/accounting/budgets")({ component: BudgetsPage });

function BudgetsPage() {
  const [budgets, setBudgets] = useState<any[]>([]);
  const [years, setYears] = useState<any[]>([]);
  const [accounts, setAccounts] = useState<any[]>([]);
  const [selectedYear, setSelectedYear] = useState("");
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({ account_id: "", amount: 0, period_number: 1 });

  useEffect(() => {
    supabase
      .from("fiscal_years")
      .select("*")
      .order("start_date", { ascending: false })
      .then(({ data }) => setYears(data ?? []));
    supabase
      .from("accounts")
      .select("id,code,name_ar")
      .eq("is_group", false)
      .order("code")
      .then(({ data }) => setAccounts(data ?? []));
  }, []);

  useEffect(() => {
    if (selectedYear) {
      supabase
        .from("budgets")
        .select("*, accounts(code,name_ar)")
        .eq("fiscal_year_id", selectedYear)
        .then(({ data }) => setBudgets(data ?? []));
    }
  }, [selectedYear]);

  async function save() {
    await supabase.from("budgets").upsert({ ...form, fiscal_year_id: selectedYear });
    setOpen(false);
    supabase
      .from("budgets")
      .select("*, accounts(code,name_ar)")
      .eq("fiscal_year_id", selectedYear)
      .then(({ data }) => setBudgets(data ?? []));
  }

  return (
    <AppShell>
      <div className="p-4 space-y-4">
        <div className="flex justify-between items-center">
          <h1 className="text-xl font-bold">الموازنات</h1>
          <div className="flex gap-2 items-center">
            <select
              value={selectedYear}
              onChange={(e) => setSelectedYear(e.target.value)}
              className="border rounded p-2"
            >
              <option value="">اختر سنة</option>
              {years.map((y) => (
                <option key={y.id} value={y.id}>
                  {y.code} - {y.name}
                </option>
              ))}
            </select>
            <Button onClick={() => setOpen(true)}>إضافة موازنة</Button>
          </div>
        </div>
        <table className="w-full border">
          <thead>
            <tr>
              <th>الحساب</th>
              <th>الفترة</th>
              <th>المبلغ</th>
            </tr>
          </thead>
          <tbody>
            {budgets.map((b) => (
              <tr key={b.id}>
                <td>
                  {b.accounts?.code} {b.accounts?.name_ar}
                </td>
                <td>{b.period_number ?? "سنوي"}</td>
                <td>{b.amount}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>موازنة جديدة</DialogTitle>
          </DialogHeader>
          <div className="space-y-2">
            <Label>الحساب</Label>
            <Select
              value={form.account_id}
              onValueChange={(v) => setForm({ ...form, account_id: v })}
            >
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {accounts.map((a) => (
                  <SelectItem key={a.id} value={a.id}>
                    {a.code} {a.name_ar}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Label>المبلغ</Label>
            <Input
              type="number"
              step="0.01"
              value={form.amount}
              onChange={(e) => setForm({ ...form, amount: +e.target.value })}
            />
            <Label>الفترة (اختياري)</Label>
            <Input
              type="number"
              min="1"
              max="13"
              value={form.period_number}
              onChange={(e) => setForm({ ...form, period_number: +e.target.value })}
            />
          </div>
          <DialogFooter>
            <Button onClick={save}>حفظ</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </AppShell>
  );
}

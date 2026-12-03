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

export const Route = createFileRoute("/accounting/exchange-rates")({
  component: ExchangeRatesPage,
});

function ExchangeRatesPage() {
  const [rates, setRates] = useState<any[]>([]);
  const [currencies, setCurrencies] = useState<any[]>([]);
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<any | null>(null);
  const [form, setForm] = useState({
    from_currency: "",
    to_currency: "YER",
    rate: 1,
    rate_date: new Date().toISOString().slice(0, 10),
    source: "",
  });

  useEffect(() => {
    supabase
      .from("exchange_rates")
      .select("*")
      .order("rate_date", { ascending: false })
      .then(({ data }) => setRates(data ?? []));
    supabase
      .from("currencies")
      .select("code,name_ar")
      .then(({ data }) => setCurrencies(data ?? []));
  }, []);

  async function save() {
    if (editing) await supabase.from("exchange_rates").update(form).eq("id", editing.id);
    else await supabase.from("exchange_rates").insert(form);
    setOpen(false);
    supabase
      .from("exchange_rates")
      .select("*")
      .order("rate_date", { ascending: false })
      .then(({ data }) => setRates(data ?? []));
  }

  function edit(r: any) {
    setEditing(r);
    setForm({
      from_currency: r.from_currency,
      to_currency: r.to_currency,
      rate: r.rate,
      rate_date: r.rate_date,
      source: r.source,
    });
    setOpen(true);
  }

  async function del(id: string) {
    await supabase.from("exchange_rates").delete().eq("id", id);
    setRates(rates.filter((r) => r.id !== id));
  }

  return (
    <AppShell>
      <div className="p-4 space-y-4">
        <div className="flex justify-between">
          <h1 className="text-xl font-bold">أسعار الصرف</h1>
          <Button
            onClick={() => {
              setEditing(null);
              setForm({
                from_currency: "",
                to_currency: "YER",
                rate: 1,
                rate_date: new Date().toISOString().slice(0, 10),
                source: "",
              });
              setOpen(true);
            }}
          >
            إضافة
          </Button>
        </div>
        <table className="w-full border">
          <thead>
            <tr>
              <th>من</th>
              <th>إلى</th>
              <th>السعر</th>
              <th>التاريخ</th>
              <th>المصدر</th>
              <th>إجراءات</th>
            </tr>
          </thead>
          <tbody>
            {rates.map((r) => (
              <tr key={r.id}>
                <td>{r.from_currency}</td>
                <td>{r.to_currency}</td>
                <td>{r.rate}</td>
                <td>{r.rate_date}</td>
                <td>{r.source}</td>
                <td className="flex gap-1">
                  <Button size="sm" variant="outline" onClick={() => edit(r)}>
                    تعديل
                  </Button>
                  <Button size="sm" variant="destructive" onClick={() => del(r.id)}>
                    حذف
                  </Button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{editing ? "تعديل" : "إضافة"} سعر صرف</DialogTitle>
          </DialogHeader>
          <div className="space-y-2 p-4">
            <Label>من العملة</Label>
            <select
              value={form.from_currency}
              onChange={(e) => setForm({ ...form, from_currency: e.target.value })}
              className="border rounded p-2 w-full"
            >
              {currencies.map((c) => (
                <option key={c.code} value={c.code}>
                  {c.code} {c.name_ar}
                </option>
              ))}
            </select>
            <Label>إلى العملة</Label>
            <select
              value={form.to_currency}
              onChange={(e) => setForm({ ...form, to_currency: e.target.value })}
              className="border rounded p-2 w-full"
            >
              {currencies.map((c) => (
                <option key={c.code} value={c.code}>
                  {c.code} {c.name_ar}
                </option>
              ))}
            </select>
            <Label>السعر</Label>
            <Input
              type="number"
              step="0.00000001"
              value={form.rate}
              onChange={(e) => setForm({ ...form, rate: +e.target.value })}
            />
            <Label>التاريخ</Label>
            <Input
              type="date"
              value={form.rate_date}
              onChange={(e) => setForm({ ...form, rate_date: e.target.value })}
            />
            <Label>المصدر</Label>
            <Input
              value={form.source}
              onChange={(e) => setForm({ ...form, source: e.target.value })}
              placeholder="مثلاً: البنك المركزي"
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

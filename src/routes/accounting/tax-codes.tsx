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

export const Route = createFileRoute("/accounting/tax-codes")({ component: TaxCodesPage });

function TaxCodesPage() {
  const [codes, setCodes] = useState<any[]>([]);
  const [accounts, setAccounts] = useState<any[]>([]);
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<any | null>(null);
  const [form, setForm] = useState({
    code: "",
    name_ar: "",
    name_en: "",
    rate: 0,
    type: "vat",
    account_id: "",
    is_active: true,
  });

  useEffect(() => {
    supabase
      .from("tax_codes")
      .select("*")
      .order("code")
      .then(({ data }) => setCodes(data ?? []));
    supabase
      .from("accounts")
      .select("id,code,name_ar")
      .eq("is_group", false)
      .order("code")
      .then(({ data }) => setAccounts(data ?? []));
  }, []);

  async function save() {
    if (editing) await supabase.from("tax_codes").update(form).eq("id", editing.id);
    else await supabase.from("tax_codes").insert(form);
    setOpen(false);
    supabase
      .from("tax_codes")
      .select("*")
      .order("code")
      .then(({ data }) => setCodes(data ?? []));
  }

  function edit(t: any) {
    setEditing(t);
    setForm({
      code: t.code,
      name_ar: t.name_ar,
      name_en: t.name_en,
      rate: t.rate,
      type: t.type,
      account_id: t.account_id || "",
      is_active: t.is_active,
    });
    setOpen(true);
  }

  async function del(id: string) {
    await supabase.from("tax_codes").delete().eq("id", id);
    setCodes(codes.filter((t) => t.id !== id));
  }

  return (
    <AppShell>
      <div className="p-4 space-y-4">
        <div className="flex justify-between">
          <h1 className="text-xl font-bold">أكواد الضرائب</h1>
          <Button
            onClick={() => {
              setEditing(null);
              setForm({
                code: "",
                name_ar: "",
                name_en: "",
                rate: 0,
                type: "vat",
                account_id: "",
                is_active: true,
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
              <th>الكود</th>
              <th>الاسم (عربي)</th>
              <th>النوع</th>
              <th>النسبة %</th>
              <th>الحساب</th>
              <th>نشط</th>
              <th>إجراءات</th>
            </tr>
          </thead>
          <tbody>
            {codes.map((t) => (
              <tr key={t.id}>
                <td>{t.code}</td>
                <td>{t.name_ar}</td>
                <td>{t.type}</td>
                <td>{t.rate}</td>
                <td>{accounts.find((a) => a.id === t.account_id)?.code || "—"}</td>
                <td>{t.is_active ? "نعم" : "لا"}</td>
                <td className="flex gap-1">
                  <Button size="sm" variant="outline" onClick={() => edit(t)}>
                    تعديل
                  </Button>
                  <Button size="sm" variant="destructive" onClick={() => del(t.id)}>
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
            <DialogTitle>{editing ? "تعديل" : "إضافة"} كود ضريبة</DialogTitle>
          </DialogHeader>
          <div className="space-y-2 p-4">
            <Label>الكود</Label>
            <Input value={form.code} onChange={(e) => setForm({ ...form, code: e.target.value })} />
            <Label>الاسم عربي</Label>
            <Input
              value={form.name_ar}
              onChange={(e) => setForm({ ...form, name_ar: e.target.value })}
            />
            <Label>الاسم إنجليزي</Label>
            <Input
              value={form.name_en}
              onChange={(e) => setForm({ ...form, name_en: e.target.value })}
            />
            <Label>النسبة %</Label>
            <Input
              type="number"
              step="0.01"
              value={form.rate}
              onChange={(e) => setForm({ ...form, rate: +e.target.value })}
            />
            <Label>النوع</Label>
            <Select value={form.type} onValueChange={(v) => setForm({ ...form, type: v })}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {["vat", "withholding", "custom"].map((t) => (
                  <SelectItem key={t} value={t}>
                    {t}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Label>الحساب</Label>
            <Select
              value={form.account_id}
              onValueChange={(v) => setForm({ ...form, account_id: v })}
            >
              <SelectTrigger>
                <SelectValue placeholder="اختر" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="">—</SelectItem>
                {accounts.map((a) => (
                  <SelectItem key={a.id} value={a.id}>
                    {a.code} {a.name_ar}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={form.is_active}
                onChange={(e) => setForm({ ...form, is_active: e.target.checked })}
              />{" "}
              نشط
            </label>
          </div>
          <DialogFooter>
            <Button onClick={save}>حفظ</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </AppShell>
  );
}

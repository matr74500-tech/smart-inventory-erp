import { useState, useEffect } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { AppShell } from "@/components/AppShell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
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

export const Route = createFileRoute("/accounting/accounts")({
  component: AccountsPage,
});

type Account = {
  id: string;
  code: string;
  name_ar: string;
  name_en: string;
  parent_id: string | null;
  account_type: string;
  normal_balance: string;
  is_group: boolean;
};

function AccountsPage() {
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState<{
    code: string;
    name_ar: string;
    name_en: string;
    parent_id: string | null;
    account_type: string;
    normal_balance: string;
    is_group: boolean;
  }>({
    code: "",
    name_ar: "",
    name_en: "",
    parent_id: null,
    account_type: "asset",
    normal_balance: "debit",
    is_group: false,
  });

  async function load() {
    // @ts-expect-error
    const { data } = await supabase.from("accounts").select("*").order("code");
    setAccounts(data as Account[] ?? []);
  }
  useEffect(() => {
    load();
  }, []);

  async function save() {
    // @ts-expect-error
    const { error } = await supabase.from("accounts").insert(form);
    if (error) toast.error(error.message);
    else {
      toast.success("Saved");
      setOpen(false);
      load();
    }
  }

  const roots = accounts.filter((a) => !a.parent_id);
  function children(id: string) {
    return accounts.filter((a) => a.parent_id === id);
  }

  function Node({ acc, depth }: { acc: Account; depth: number }) {
    const kids = children(acc.id);
    return (
      <div style={{ paddingInlineStart: depth * 16 }}>
        <div className="flex items-center gap-2 py-1">
          <span className="font-mono text-sm">{acc.code}</span>
          <span>{acc.name_ar}</span>
          <span className="text-xs text-muted-foreground">{acc.account_type}</span>
          <span className="text-xs">{acc.normal_balance}</span>
        </div>
        {kids.map((k) => (
          <Node key={k.id} acc={k} depth={depth + 1} />
        ))}
      </div>
    );
  }

  return (
    <AppShell title="دليل الحسابات">
      <div className="p-4 space-y-4">
        <div className="flex justify-between">
          <h1 className="text-xl font-bold">دليل الحسابات</h1>
          <Button onClick={() => setOpen(true)}>إضافة حساب جديد</Button>
        </div>
        <div className="border rounded p-2">
          {roots.map((r) => (
            <Node key={r.id} acc={r} depth={0} />
          ))}
        </div>
      </div>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>حساب جديد</DialogTitle>
          </DialogHeader>
          <div className="space-y-2">
            <Label>الرمز</Label>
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
            <Label>النوع</Label>
            <Select
              value={form.account_type}
              onValueChange={(v) => setForm({ ...form, account_type: v })}
            >
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {["asset", "liability", "equity", "revenue", "expense"].map((t) => (
                  <SelectItem key={t} value={t}>
                    {t}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Label>طبيعة الرصيد</Label>
            <Select
              value={form.normal_balance}
              onValueChange={(v) => setForm({ ...form, normal_balance: v })}
            >
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="debit">debit</SelectItem>
                <SelectItem value="credit">credit</SelectItem>
              </SelectContent>
            </Select>
            <Label>الحساب الأب</Label>
            <Select
              value={form.parent_id ?? "none"}
              onValueChange={(v) => setForm({ ...form, parent_id: v === "none" ? null : v })}
            >
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="none">—</SelectItem>
                {accounts.map((a) => (
                  <SelectItem key={a.id} value={a.id}>
                    {a.code} {a.name_ar}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <DialogFooter>
            <Button onClick={save}>حفظ</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </AppShell>
  );
}

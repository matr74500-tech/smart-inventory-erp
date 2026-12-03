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

export const Route = createFileRoute("/accounting/general-ledger")({
  component: GeneralLedgerPage,
});

function GeneralLedgerPage() {
  const [accounts, setAccounts] = useState<any[]>([]);
  const [accountId, setAccountId] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [rows, setRows] = useState<any[]>([]);

  useEffect(() => {
    supabase
      .from("accounts")
      .select("id,code,name_ar")
      .eq("is_group", false)
      .order("code")
      .then(({ data }) => setAccounts(data ?? []));
  }, []);

  async function load() {
    let q = supabase
      .from("journal_lines")
      .select("*, journal_entries(entry_date, entry_number, status, description)")
      .eq("account_id", accountId);
    const { data } = await q;
    let filtered = (data ?? []).filter((r: any) => r.journal_entries?.status === "posted");
    if (from) filtered = filtered.filter((r: any) => r.journal_entries.entry_date >= from);
    if (to) filtered = filtered.filter((r: any) => r.journal_entries.entry_date <= to);
    filtered.sort((a: any, b: any) =>
      a.journal_entries.entry_date.localeCompare(b.journal_entries.entry_date),
    );
    let bal = 0;
    const out = filtered.map((r: any) => {
      bal += (r.debit_base || 0) - (r.credit_base || 0);
      return { ...r, balance: bal };
    });
    setRows(out);
  }

  return (
    <AppShell>
      <div className="p-4 space-y-4">
        <h1 className="text-xl font-bold">دفتر الأستاذ العام</h1>
        <div className="flex gap-2 items-end">
          <div>
            <Label>الحساب</Label>
            <Select value={accountId} onValueChange={setAccountId}>
              <SelectTrigger className="w-64">
                <SelectValue placeholder="اختر" />
              </SelectTrigger>
              <SelectContent>
                {accounts.map((a) => (
                  <SelectItem key={a.id} value={a.id}>
                    {a.code} {a.name_ar}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div>
            <Label>من</Label>
            <Input type="date" value={from} onChange={(e) => setFrom(e.target.value)} />
          </div>
          <div>
            <Label>إلى</Label>
            <Input type="date" value={to} onChange={(e) => setTo(e.target.value)} />
          </div>
          <Button onClick={load}>عرض</Button>
        </div>
        <table className="w-full border">
          <thead>
            <tr>
              <th>التاريخ</th>
              <th>رقم القيد</th>
              <th>البيان</th>
              <th>مدين</th>
              <th>دائن</th>
              <th>الرصيد</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r, i) => (
              <tr key={i}>
                <td>{r.journal_entries.entry_date}</td>
                <td>{r.journal_entries.entry_number}</td>
                <td>{r.description || r.journal_entries.description}</td>
                <td>{r.debit_base}</td>
                <td>{r.credit_base}</td>
                <td>{r.balance}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </AppShell>
  );
}

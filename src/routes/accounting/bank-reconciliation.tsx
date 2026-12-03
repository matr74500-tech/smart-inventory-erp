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

export type BankAccount = {
  id: string;
  code: string;
  name_ar: string;
};

export type ReconciliationLine = {
  date: string;
  ref: string | null;
  desc: string | null;
  debit: number;
  credit: number;
};

export type ReconciliationResult = {
  account_id: string;
  statement_date: string;
  statement_balance: number;
  book_balance: number;
  status: "completed" | "open";
};

export const Route = createFileRoute("/accounting/bank-reconciliation")({
  component: BankReconPage,
});

function BankReconPage() {
  const [accounts, setAccounts] = useState<BankAccount[]>([]);
  const [accountId, setAccountId] = useState("");
  const [statementDate, setStatementDate] = useState("");
  const [statementBalance, setStatementBalance] = useState("");
  const [rows, setRows] = useState<ReconciliationLine[]>([]);

  useEffect(() => {
    supabase
      .from("accounts")
      .select("id,code,name_ar")
      .eq("account_type", "asset")
      .ilike("sub_type", "%bank%")
      .then(({ data }) => setAccounts(data ?? []));
    supabase
      .from("accounts")
      .select("id,code,name_ar")
      .eq("account_type", "asset")
      .ilike("sub_type", "%cash%")
      .then(({ data }) => setAccounts((prev) => [...prev, ...(data ?? [])]));
  }, []);

  async function load() {
    const { data: rec } = await supabase
      .from("bank_reconciliations")
      .select("*")
      .eq("account_id", accountId)
      .order("statement_date", { ascending: false })
      .limit(1);
    if (rec?.[0]) {
      setStatementDate(rec[0].statement_date);
      setStatementBalance(String(rec[0].statement_balance));
    }
    const { data: lines } = await supabase
      .from("journal_lines")
      .select("debit_base,credit_base,description,journal_entries(entry_date,entry_number)")
      .eq("account_id", accountId);
    setRows(
      (lines ?? []).map((l) => ({
        date: l.journal_entries.entry_date,
        ref: l.journal_entries.entry_number ?? null,
        desc: l.description ?? null,
        debit: l.debit_base ?? 0,
        credit: l.credit_base ?? 0,
      })),
    );
  }

  async function save() {
    const bookBal = rows.reduce((s, r) => s + (r.debit || 0) - (r.credit || 0), 0);
    await supabase.from("bank_reconciliations").upsert({
      account_id: accountId,
      statement_date: statementDate,
      statement_balance: Number(statementBalance),
      book_balance: bookBal,
      status: Number(statementBalance) === bookBal ? "completed" : "open",
    });
    load();
  }

  return (
    <AppShell>
      <div className="p-4 space-y-4">
        <h1 className="text-xl font-bold">مطابقة البنك</h1>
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
            <Label>تاريخ الكشف</Label>
            <Input
              type="date"
              value={statementDate}
              onChange={(e) => setStatementDate(e.target.value)}
            />
          </div>
          <div>
            <Label>رصيد الكشف</Label>
            <Input
              type="number"
              step="0.01"
              value={statementBalance}
              onChange={(e) => setStatementBalance(e.target.value)}
            />
          </div>
          <Button onClick={load}>تحميل</Button>
          <Button onClick={save} variant="default">
            حفظ المطابقة
          </Button>
        </div>
        <table className="w-full border">
          <thead>
            <tr>
              <th>التاريخ</th>
              <th>المرجع</th>
              <th>البيان</th>
              <th>مدين</th>
              <th>دائن</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r, i) => (
              <tr key={i}>
                <td>{r.date}</td>
                <td>{r.ref}</td>
                <td>{r.desc}</td>
                <td>{r.debit}</td>
                <td>{r.credit}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </AppShell>
  );
}

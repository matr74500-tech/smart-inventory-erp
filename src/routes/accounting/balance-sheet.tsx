import { useState, useEffect } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { AppShell } from "@/components/AppShell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { supabase } from "@/integrations/supabase/client";

export type BalanceSheetItem = {
  id: string;
  code: string;
  name_ar: string;
  account_type: "asset" | "liability" | "equity";
  balance: number;
};

export const Route = createFileRoute("/accounting/balance-sheet")({ component: BalanceSheetPage });

function BalanceSheetPage() {
  const [from, setFrom] = useState<Date | undefined>(undefined);
  const [to, setTo] = useState<Date | undefined>(undefined);
  const [items, setItems] = useState<BalanceSheetItem[]>([]);

  useEffect(() => {
    if (!to) return;
    supabase
      .from("trial_balances")
      .select("*")
      .eq("date", to.toISOString().split("T")[0])
      .then(({ data }) => {
        const items = (data ?? []).map((r) => ({
          id: r.id,
          code: r.code,
          name_ar: r.name_ar,
          account_type: r.account_type,
          balance: Number(r.balance),
        }));
        setItems(items);
      });
  }, [to]);

  const sum = (arr: BalanceSheetItem[]) =>
    arr.reduce((s, r) => s + r.balance, 0);

  return (
    <AppShell title="قائمة المركز المالي">
      <div className="p-4 space-y-4">
        <h1 className="text-xl font-bold">قائمة المركز المالي</h1>
        <div className="flex gap-2">
          <div>
            <Label>من</Label>
            <Input
              type="date"
              value={from?.toISOString().split("T")[0] ?? ""}
              onChange={(e) => setFrom(e.target.value ? new Date(e.target.value) : undefined)}
            />
          </div>
          <div>
            <Label>إلى</Label>
            <Input
              type="date"
              value={to?.toISOString().split("T")[0] ?? ""}
              onChange={(e) => setTo(e.target.value ? new Date(e.target.value) : undefined)}
            />
          </div>
        </div>
        <div className="grid md:grid-cols-2 gap-4">
          <div className="border p-4">
            <h3 className="font-bold mb-2">الأصول</h3>
            {items
              .filter((i) => i.account_type === "asset")
              .map((a) => (
                <div key={a.id} className="flex justify-between">
                  <span>
                    {a.code} {a.name_ar}
                  </span>
                  <span>{a.balance}</span>
                </div>
              ))}
            <div className="border-t pt-2 font-bold flex justify-between">
              <span>إجمالي الأصول</span>
              <span>{sum(items.filter((i) => i.account_type === "asset"))}</span>
            </div>
          </div>
          <div className="border p-4">
            <h3 className="font-bold mb-2">الالتزامات</h3>
            {items
              .filter((i) => i.account_type === "liability")
              .map((a) => (
                <div key={a.id} className="flex justify-between">
                  <span>
                    {a.code} {a.name_ar}
                  </span>
                  <span>{a.balance}</span>
                </div>
              ))}
            <div className="border-t pt-2 font-bold flex justify-between">
              <span>إجمالي الالتزامات</span>
              <span>{sum(items.filter((i) => i.account_type === "liability"))}</span>
            </div>
          </div>
          <div className="border p-4 md:col-span-2">
            <h3 className="font-bold mb-2">حقوق الملكية</h3>
            {items
              .filter((i) => i.account_type === "equity")
              .map((a) => (
                <div key={a.id} className="flex justify-between">
                  <span>
                    {a.code} {a.name_ar}
                  </span>
                  <span>{a.balance}</span>
                </div>
              ))}
            <div className="border-t pt-2 font-bold flex justify-between">
              <span>إجمالي حقوق الملكية</span>
              <span>{sum(items.filter((i) => i.account_type === "equity"))}</span>
            </div>
          </div>
        </div>
        <div className="font-bold">
          التحقق:{" "}
          {sum(items.filter((i) => i.account_type === "asset")) -
            (sum(items.filter((i) => i.account_type === "liability")) +
              sum(items.filter((i) => i.account_type === "equity"))) ===
0
            ? "✓ متوازن"
            : "✗ غير متوازن"}
        </div>
      </div>
    </AppShell>
  );
}

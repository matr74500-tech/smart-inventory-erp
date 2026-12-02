import { useState, useEffect } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { AppShell } from "@/components/AppShell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { supabase } from "@/integrations/supabase/client";

export const Route = createFileRoute("/accounting/balance-sheet")({ component: BalanceSheetPage });

function BalanceSheetPage() {
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [assets, setAssets] = useState<any[]>([]);
  const [liabilities, setLiabilities] = useState<any[]>([]);
  const [equity, setEquity] = useState<any[]>([]);

  useEffect(() => {
    if (!to) return;
    supabase.rpc("get_balances_at_date", { p_date: to }).then(({ data }) => {
      const assets = (data ?? []).filter((r: any) => r.account_type === "asset");
      const liabilities = (data ?? []).filter((r: any) => r.account_type === "liability");
      const equity = (data ?? []).filter((r: any) => r.account_type === "equity");
      setAssets(assets);
      setLiabilities(liabilities);
      setEquity(equity);
    });
  }, [to]);

  const sum = (arr: any[]) => arr.reduce((s, r) => s + (r.balance || 0), 0);

  return (
    <AppShell>
      <div className="p-4 space-y-4">
        <h1 className="text-xl font-bold">قائمة المركز المالي</h1>
        <div className="flex gap-2">
          <div><Label>من</Label><Input type="date" value={from} onChange={e => setFrom(e.target.value)} /></div>
          <div><Label>إلى</Label><Input type="date" value={to} onChange={e => setTo(e.target.value)} /></div>
        </div>
        <div className="grid md:grid-cols-2 gap-4">
          <div className="border p-4">
            <h3 className="font-bold mb-2">الأصول</h3>
            {assets.map(a => <div key={a.id} className="flex justify-between"><span>{a.code} {a.name_ar}</span><span>{a.balance}</span></div>)}
            <div className="border-t pt-2 font-bold flex justify-between"><span>إجمالي الأصول</span><span>{sum(assets)}</span></div>
          </div>
          <div className="border p-4">
            <h3 className="font-bold mb-2">الالتزامات</h3>
            {liabilities.map(a => <div key={a.id} className="flex justify-between"><span>{a.code} {a.name_ar}</span><span>{a.balance}</span></div>)}
            <div className="border-t pt-2 font-bold flex justify-between"><span>إجمالي الالتزامات</span><span>{sum(liabilities)}</span></div>
          </div>
          <div className="border p-4 md:col-span-2">
            <h3 className="font-bold mb-2">حقوق الملكية</h3>
            {equity.map(a => <div key={a.id} className="flex justify-between"><span>{a.code} {a.name_ar}</span><span>{a.balance}</span></div>)}
            <div className="border-t pt-2 font-bold flex justify-between"><span>إجمالي حقوق الملكية</span><span>{sum(equity)}</span></div>
          </div>
        </div>
        <div className="font-bold">التحقق: {sum(assets) - (sum(liabilities) + sum(equity)) === 0 ? "✓ متوازن" : "✗ غير متوازن"}</div>
      </div>
    </AppShell>
  );
}

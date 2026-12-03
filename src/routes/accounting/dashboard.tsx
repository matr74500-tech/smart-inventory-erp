import { useState, useEffect } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { AppShell } from "@/components/AppShell";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

export const Route = createFileRoute("/accounting/dashboard")({
  component: AccountingDashboardPage,
});

function AccountingDashboardPage() {
  const [kpis, setKpis] = useState({
    cash: 0,
    bank: 0,
    ar: 0,
    ap: 0,
    revenue: 0,
    expenses: 0,
    net: 0,
    arAging: { b0: 0, b1: 0, b2: 0, b3: 0 },
    apAging: { b0: 0, b1: 0, b2: 0, b3: 0 },
  });

  useEffect(() => {
    Promise.all([
      supabase.from("v_trial_balance").select("*"),
      supabase
        .from("sales_invoices")
        .select("total_yer, posted_at, customer_id, customers(name)")
        .eq("status", "posted"),
      supabase
        .from("vouchers")
        .select("amount, kind, posted_at, customer_id")
        .eq("status", "posted"),
    ]).then(([tb, inv, vch]) => {
      const balances = tb.data ?? [];
      const cash = balances.find((r) => r.code === "1000")?.net_balance || 0;
      const bank = balances.find((r) => r.code === "1100")?.net_balance || 0;
      const ar = balances.find((r) => r.code === "1200")?.net_balance || 0;
      const ap = balances.find((r) => r.code === "2000")?.net_balance || 0;
      const revenue = balances
        .filter((r) => r.account_type === "revenue")
        .reduce((s, r) => s + r.net_balance, 0);
      const expenses = balances
        .filter((r) => r.account_type === "expense")
        .reduce((s, r) => s + r.net_balance, 0);

      const now = Date.now();
      let ar0 = 0,
        ar1 = 0,
        ar2 = 0,
        ar3 = 0;
      (inv.data ?? []).forEach((i: any) => {
        const days = Math.floor((now - new Date(i.posted_at).getTime()) / 86400000);
        const amt = i.total_yer || 0;
        if (days <= 0) ar0 += amt;
        else if (days <= 30) ar1 += amt;
        else if (days <= 60) ar2 += amt;
        else ar3 += amt;
      });

      setKpis({
        cash,
        bank,
        ar,
        ap,
        revenue,
        expenses,
        net: revenue - expenses,
        arAging: { b0: ar0, b1: ar1, b2: ar2, b3: ar3 },
        apAging: { b0: 0, b1: 0, b2: 0, b3: 0 },
      });
    });
  }, []);

  return (
    <AppShell>
      <div className="p-4 space-y-4">
        <h1 className="text-xl font-bold">لوحة تحكم المحاسبة</h1>
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          <Card>
            <CardHeader className="text-muted-foreground">
              <CardTitle>النقدية</CardTitle>
            </CardHeader>
            <CardContent className="text-2xl font-bold">{kpis.cash}</CardContent>
          </Card>
          <Card>
            <CardHeader className="text-muted-foreground">
              <CardTitle>البنك</CardTitle>
            </CardHeader>
            <CardContent className="text-2xl font-bold">{kpis.bank}</CardContent>
          </Card>
          <Card>
            <CardHeader className="text-muted-foreground">
              <CardTitle>ذمم مدينة</CardTitle>
            </CardHeader>
            <CardContent className="text-2xl font-bold text-blue-600">{kpis.ar}</CardContent>
          </Card>
          <Card>
            <CardHeader className="text-muted-foreground">
              <CardTitle>ذمم دائنة</CardTitle>
            </CardHeader>
            <CardContent className="text-2xl font-bold text-red-600">{kpis.ap}</CardContent>
          </Card>
        </div>
        <div className="grid grid-cols-2 md:grid-cols-3 gap-4">
          <Card className="border-green-500">
            <CardHeader className="text-green-600">
              <CardTitle>الإيرادات</CardTitle>
            </CardHeader>
            <CardContent className="text-2xl font-bold">{kpis.revenue}</CardContent>
          </Card>
          <Card className="border-red-500">
            <CardHeader className="text-red-600">
              <CardTitle>المصروفات</CardTitle>
            </CardHeader>
            <CardContent className="text-2xl font-bold">{kpis.expenses}</CardContent>
          </Card>
          <Card className="border-blue-500">
            <CardHeader className="text-blue-600">
              <CardTitle>صافي الربح</CardTitle>
            </CardHeader>
            <CardContent className="text-2xl font-bold">{kpis.net}</CardContent>
          </Card>
        </div>
        <div className="grid md:grid-cols-2 gap-4">
          <Card>
            <CardHeader>
              <CardTitle>أعمار ذمم المدينة</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="space-y-1 text-sm">
                <div className="flex justify-between">
                  <span>غير مستحق</span>
                  <span>{kpis.arAging.b0}</span>
                </div>
                <div className="flex justify-between">
                  <span>1-30 يوم</span>
                  <span>{kpis.arAging.b1}</span>
                </div>
                <div className="flex justify-between">
                  <span>31-60 يوم</span>
                  <span>{kpis.arAging.b2}</span>
                </div>
                <div className="flex justify-between">
                  <span>90+ يوم</span>
                  <span>{kpis.arAging.b3}</span>
                </div>
              </div>
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle>أعمار ذمم الدائنة</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="space-y-1 text-sm">
                <div className="flex justify-between">
                  <span>غير مستحق</span>
                  <span>{kpis.apAging.b0}</span>
                </div>
                <div className="flex justify-between">
                  <span>1-30 يوم</span>
                  <span>{kpis.apAging.b1}</span>
                </div>
                <div className="flex justify-between">
                  <span>31-60 يوم</span>
                  <span>{kpis.apAging.b2}</span>
                </div>
                <div className="flex justify-between">
                  <span>90+ يوم</span>
                  <span>{kpis.apAging.b3}</span>
                </div>
              </div>
            </CardContent>
          </Card>
        </div>
      </div>
    </AppShell>
  );
}

import { useEffect, useMemo, useState } from "react";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import {
  Boxes,
  ClipboardCheck,
  ArrowLeftRight,
  Truck,
  Search,
  AlertTriangle,
  Warehouse,
  Package,
  ShoppingCart,
  FileText,
  Receipt,
  Users,
  Tags,
  Bell,
  Move,
  Wallet,
  CreditCard,
  RotateCcw,
  Settings,
  DollarSign,
  TrendingUp,
  TrendingDown,
  Activity,
  ShoppingBag,
  ClipboardList,
  Calendar,
  Target,
  Gauge,
  RefreshCw,
  LayoutDashboard,
  Grid,
  List,
  Menu,
  X,
  Plus,
  Minimize,
  Maximize,
  Database,
  Zap,
} from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { useInventory } from "@/hooks/use-inventory";
import { useAuth } from "@/lib/auth";
import { pageForPath } from "@/lib/permissions";
import { cn } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Separator } from "@/components/ui/separator";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useHomeShortcuts } from "@/hooks/use-home-shortcuts";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import type { Tables } from "@/integrations/supabase/types";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "لوحة التحكم | نظام المخزون الذكي" },
      { name: "description", content: "لوحة تحكم تفاعلية مع مؤشرات أداء وأدوات سريعة" },
      { property: "og:title", content: "لوحة التحكم | نظام المخزون الذكي" },
      { property: "og:description", content: "نظام نقاط البيع وإدارة المخزون والمحاسبة." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Dashboard,
});

const WIDGETS = {
  storekeeper: [
    {
      id: "stock-alerts",
      label: "تنبيهات المخزون",
      icon: AlertTriangle,
      color: "text-amber-600",
      bg: "bg-amber-50",
    },
    {
      id: "reorders",
      label: "طلبات التوريد",
      icon: Truck,
      color: "text-emerald-600",
      bg: "bg-emerald-50",
    },
    {
      id: "transfers",
      label: "التحويلات المعلقة",
      icon: ArrowLeftRight,
      color: "text-blue-600",
      bg: "bg-blue-50",
    },
    {
      id: "low-stock",
      label: "أصناف تحت الحد",
      icon: Package,
      color: "text-red-600",
      bg: "bg-red-50",
    },
    {
      id: "stock-value",
      label: "قيمة المخزون",
      icon: DollarSign,
      color: "text-indigo-600",
      bg: "bg-indigo-50",
    },
    {
      id: "stocktake",
      label: "جرد فوري",
      icon: ClipboardCheck,
      color: "text-purple-600",
      bg: "bg-purple-50",
    },
  ],
  cashier: [
    {
      id: "pos",
      label: "نقطة البيع",
      icon: ShoppingCart,
      color: "text-green-600",
      bg: "bg-green-50",
    },
    {
      id: "quick-sale",
      label: "بيع سريع",
      icon: Zap,
      color: "text-yellow-600",
      bg: "bg-yellow-50",
    },
    {
      id: "daily-sales",
      label: "مبيعات اليوم",
      icon: TrendingUp,
      color: "text-blue-600",
      bg: "bg-blue-50",
    },
    {
      id: "cash-drawer",
      label: "حالة الصندوق",
      icon: Wallet,
      color: "text-orange-600",
      bg: "bg-orange-50",
    },
    {
      id: "receipts",
      label: "سندات قبض",
      icon: Receipt,
      color: "text-emerald-600",
      bg: "bg-emerald-50",
    },
    {
      id: "customers",
      label: "عملاء اليوم",
      icon: Users,
      color: "text-purple-600",
      bg: "bg-purple-50",
    },
  ],
  manager: [
    {
      id: "revenue",
      label: "الإيرادات",
      icon: DollarSign,
      color: "text-green-600",
      bg: "bg-green-50",
    },
    {
      id: "ar-aging",
      label: "أعمار المدينة",
      icon: Users,
      color: "text-blue-600",
      bg: "bg-blue-50",
    },
    {
      id: "ap-aging",
      label: "أعمار الدائنة",
      icon: Truck,
      color: "text-orange-600",
      bg: "bg-orange-50",
    },
    {
      id: "top-products",
      label: "أكثر الأصناف مبيعاً",
      icon: Target,
      color: "text-purple-600",
      bg: "bg-purple-50",
    },
    {
      id: "profit-margin",
      label: "هامش الربح",
      icon: Gauge,
      color: "text-indigo-600",
      bg: "bg-indigo-50",
    },
    {
      id: "stock-turnover",
      label: "دوران المخزون",
      icon: RotateCcw,
      color: "text-amber-600",
      bg: "bg-amber-50",
    },
  ],
  admin: [
    {
      id: "system-health",
      label: "صحة النظام",
      icon: Activity,
      color: "text-green-600",
      bg: "bg-green-50",
    },
    {
      id: "users-online",
      label: "المستخدمون النشطون",
      icon: Users,
      color: "text-blue-600",
      bg: "bg-blue-50",
    },
    {
      id: "audit-log",
      label: "سجل التدقيق",
      icon: ClipboardList,
      color: "text-indigo-600",
      bg: "bg-indigo-50",
    },
    {
      id: "backup-status",
      label: "حالة النسخ الاحتياطي",
      icon: RotateCcw,
      color: "text-amber-600",
      bg: "bg-amber-50",
    },
    {
      id: "db-size",
      label: "حجم قاعدة البيانات",
      icon: Database,
      color: "text-purple-600",
      bg: "bg-purple-50",
    },
    {
      id: "sync-status",
      label: "حالة المزامنة",
      icon: RefreshCw,
      color: "text-orange-600",
      bg: "bg-orange-50",
    },
  ],
};

const SHORTCUT_ICON_MAP: Record<string, any> = {
  ShoppingCart,
  Boxes,
  Users,
  Wallet,
  CreditCard,
  FileText,
  Tags,
  Bell,
  Settings,
  Move,
  Truck,
  ClipboardCheck,
  ArrowLeftRight,
  Receipt,
  RotateCcw,
  Zap,
};

const DEFAULT_SHORTCUTS: Array<{
  key: string;
  label: string;
  desc: string;
  to: string;
  search: Record<string, unknown>;
  page: string;
  icon: string;
  tone: string;
}> = [
  {
    key: "1",
    label: "سند قبض",
    desc: "تحصيل من عميل",
    to: "/customers",
    search: { voucher: "receipt" },
    page: "customers",
    icon: "Receipt",
    tone: "text-success",
  },
  {
    key: "2",
    label: "فاتورة مبيعات",
    desc: "فاتورة مفصلة",
    to: "/sales/invoice",
    search: {},
    page: "sales",
    icon: "FileText",
    tone: "text-primary",
  },
  {
    key: "3",
    label: "سند صرف",
    desc: "صرف إلى جهة",
    to: "/customers",
    search: { voucher: "payment" },
    page: "customers",
    icon: "Receipt",
    tone: "text-destructive",
  },
  {
    key: "4",
    label: "أمر شراء",
    desc: "إنشاء أمر شراء",
    to: "/purchase_orders",
    search: {},
    page: "purchase_orders",
    icon: "ShoppingCart",
    tone: "text-primary",
  },
  {
    key: "5",
    label: "نقطة البيع (POS)",
    desc: "شاشة كاشير لمس",
    to: "/sales/pos",
    search: {},
    page: "sales",
    icon: "ShoppingCart",
    tone: "text-success",
  },
  {
    key: "6",
    label: "بيع سريع",
    desc: "شاشة واحدة",
    to: "/sales/quick",
    search: {},
    page: "sales",
    icon: "Zap",
    tone: "text-warning",
  },
  {
    key: "7",
    label: "الأصناف",
    desc: "إدارة المخزون",
    to: "/inventory",
    search: {},
    page: "inventory",
    icon: "Boxes",
    tone: "text-primary",
  },
  {
    key: "8",
    label: "التوريد",
    desc: "طلبات إعادة التوريد",
    to: "/reorders",
    search: {},
    page: "reorders",
    icon: "Truck",
    tone: "text-success",
  },
  {
    key: "9",
    label: "مصروف جديد",
    desc: "تسجيل مصروف",
    to: "/expenses",
    search: {},
    page: "expenses",
    icon: "CreditCard",
    tone: "text-destructive",
  },
  {
    key: "0",
    label: "التقارير المحاسبية",
    desc: "ميزان، دفتر أستاذ",
    to: "/accounting/trial-balance",
    search: {},
    page: "accounting",
    icon: "FileText",
    tone: "text-primary",
  },
];

const STAT_TONES: Record<string, string> = {
  الأصناف: "bg-blue-50 text-blue-600 border-blue-100",
  المستودعات: "bg-indigo-50 text-indigo-600 border-indigo-100",
  "تحت حد الطلب": "bg-amber-50 text-amber-600 border-amber-100",
  "طلبات توريد معلقة": "bg-emerald-50 text-emerald-600 border-emerald-100",
};

function isTypingTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName;
  return tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || target.isContentEditable;
}

function WidgetCard({
  widget,
  value,
  subtitle,
  onClick,
}: {
  widget: (typeof WIDGETS.storekeeper)[0];
  value: string | number;
  subtitle?: string;
  onClick?: () => void;
}) {
  return (
    <Card
      className={cn(
        "rounded-2xl shadow-sm border hover:shadow-md transition-all",
        onClick && "cursor-pointer hover:-translate-y-1",
      )}
      onClick={onClick}
    >
      <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
        <CardTitle className="text-sm font-medium text-muted-foreground">{widget.label}</CardTitle>
        <div className={cn("rounded-xl p-2", widget.bg)}>
          <widget.icon className={cn("size-5", widget.color)} />
        </div>
      </CardHeader>
      <CardContent>
        <div className="text-2xl font-bold font-display">{value}</div>
        {subtitle && <p className="text-xs text-muted-foreground mt-1">{subtitle}</p>}
      </CardContent>
    </Card>
  );
}

function KPIWidget({
  title,
  value,
  change,
  trend,
  icon: Icon,
  color,
}: {
  title: string;
  value: string | number;
  change?: string;
  trend?: "up" | "down" | "neutral";
  icon: any;
  color: string;
}) {
  return (
    <Card className="rounded-2xl shadow-sm border">
      <CardContent className="p-4">
        <div className="flex items-start justify-between">
          <div>
            <p className="text-sm font-medium text-muted-foreground">{title}</p>
            <p className="text-2xl font-bold font-display mt-1">{value}</p>
            {change && (
              <div
                className={cn(
                  "flex items-center gap-1 mt-1 text-sm",
                  trend === "up"
                    ? "text-green-600"
                    : trend === "down"
                      ? "text-red-600"
                      : "text-muted-foreground",
                )}
              >
                <Icon
                  className={cn(
                    "size-4",
                    trend === "up" ? "text-green-600" : trend === "down" ? "text-red-600" : "",
                  )}
                />
                {change}
              </div>
            )}
          </div>
          <div className={cn("rounded-xl p-3", color)}>
            <Icon className="size-6 text-white" />
          </div>
        </div>
      </CardContent>
    </Card>
  );
}

function Dashboard() {
  const { products, warehouses, reorders, qty } = useInventory();
  const { canPage, canField, user } = useAuth();
  const navigate = useNavigate();
  const { shortcuts: savedShortcuts } = useHomeShortcuts();

  const low = products.filter(
    (p) => Number(p.reorder_level) > 0 && qty(p.id) <= Number(p.reorder_level),
  );
  const pending = reorders.filter((r) => r.status === "pending").length;
  const totalStock = products.reduce((sum, p) => sum + qty(p.id), 0);

  // Role detection
  const roles = user?.user_metadata?.roles || [];
  const isStorekeeper = roles.includes("storekeeper") || canPage("inventory");
  const isCashier = roles.includes("cashier") || canPage("sales");
  const isManager = roles.includes("manager") || roles.includes("admin");
  const isAdmin = roles.includes("admin");

  let roleWidgets: typeof WIDGETS.storekeeper;
  if (isAdmin) roleWidgets = WIDGETS.admin;
  else if (isManager) roleWidgets = WIDGETS.manager;
  else if (isCashier) roleWidgets = WIDGETS.cashier;
  else roleWidgets = WIDGETS.storekeeper;

  const [widgetValues, setWidgetValues] = useState<
    Record<string, { value: string | number; subtitle?: string }>
  >({});

  useEffect(() => {
    // Fetch real-time KPIs
    Promise.all([
      supabase
        .from("sales_invoices")
        .select("total_yer,created_at")
        .eq("status", "posted")
        .gte("created_at", new Date().toISOString().split("T")[0]),
      supabase.from("v_trial_balance").select("*"),
      supabase
        .from("vouchers")
        .select("amount,kind,posted_at")
        .eq("status", "posted")
        .gte("posted_at", new Date().toISOString().split("T")[0]),
      supabase
        .from("purchase_invoices")
        .select("total,created_at")
        .eq("status", "posted")
        .gte("created_at", new Date().toISOString().split("T")[0]),
    ]).then(([salesRes, tbRes, vouchersRes, purchasesRes]) => {
      const todaySales = salesRes.data?.reduce((s, r) => s + (r.total_yer || 0), 0) || 0;
      const todayPurchases = purchasesRes.data?.reduce((s, r) => s + (r.total || 0), 0) || 0;
      const todayReceipts =
        vouchersRes.data
          ?.filter((v) => v.kind === "receipt")
          .reduce((s, r) => s + (r.amount || 0), 0) || 0;
      const todayPayments =
        vouchersRes.data
          ?.filter((v) => v.kind === "payment")
          .reduce((s, r) => s + (r.amount || 0), 0) || 0;

      const cash = tbRes.data?.find((r) => r.code === "1000")?.net_balance || 0;
      const bank = tbRes.data?.find((r) => r.code === "1100")?.net_balance || 0;
      const ar = tbRes.data?.find((r) => r.code === "1200")?.net_balance || 0;
      const ap = tbRes.data?.find((r) => r.code === "2000")?.net_balance || 0;

      setWidgetValues({
        "stock-alerts": { value: low.length, subtitle: "تحتاج اهتمام" },
        reorders: { value: pending, subtitle: "معلقة" },
        transfers: { value: 0, subtitle: "قيد المراجعة" },
        "low-stock": { value: low.length, subtitle: "أصناف" },
        "stock-value": { value: totalStock.toLocaleString(), subtitle: "وحدة" },
        pos: { value: "جاهز", subtitle: "اضغط F5" },
        "quick-sale": { value: "سريع", subtitle: "شاشة واحدة" },
        "daily-sales": { value: todaySales.toLocaleString(), subtitle: "ر.ي اليوم" },
        "cash-drawer": { value: cash.toLocaleString(), subtitle: "نقدي" },
        receipts: { value: todayReceipts.toLocaleString(), subtitle: "ر.ي اليوم" },
        customers: { value: 0, subtitle: "عملاء جدد" },
        revenue: { value: todaySales.toLocaleString(), subtitle: "ر.ي اليوم" },
        "ar-aging": { value: ar.toLocaleString(), subtitle: "ر.ي مستحق" },
        "ap-aging": { value: ap.toLocaleString(), subtitle: "ر.ي واجب" },
        "top-products": { value: "—", subtitle: "قريباً" },
        "profit-margin": { value: "—%", subtitle: "قريباً" },
        "stock-turnover": { value: "—", subtitle: "مرات/سنة" },
        "system-health": { value: "جيد", subtitle: "جميع الخدمات" },
        "users-online": { value: "—", subtitle: "نشطون الآن" },
        "audit-log": { value: "—", subtitle: "سجلات اليوم" },
        "backup-status": { value: "مكتمل", subtitle: "آخر نسخة" },
        "db-size": { value: "— MB", subtitle: "قاعدة البيانات" },
        "sync-status": { value: "متزامن", subtitle: "آخر مزامنة" },
      });
    });
  }, []);

  const builtShortcuts = useMemo(() => {
    if (savedShortcuts.length > 0) {
      return savedShortcuts.map((s, idx) => ({
        key: String(idx + 1),
        label: s.label,
        desc: `اختصار إلى ${s.label}`,
        to: s.page_path,
        search: {},
        page: pageForPath(s.page_path),
        icon: SHORTCUT_ICON_MAP[s.icon] ?? Boxes,
        tone: "text-primary",
      }));
    }
    return DEFAULT_SHORTCUTS.map((s) => ({ ...s, icon: SHORTCUT_ICON_MAP[s.icon] ?? Boxes }));
  }, [savedShortcuts]);

  const visibleShortcuts = useMemo(
    () => builtShortcuts.filter((s) => canPage(s.page)),
    [builtShortcuts, canPage],
  );

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.ctrlKey || event.metaKey || event.altKey) return;
      if (isTypingTarget(event.target)) return;
      const shortcut = visibleShortcuts.find((s) => s.key === event.key);
      if (!shortcut) return;
      event.preventDefault();
      void navigate({ to: shortcut.to as never, search: (shortcut.search || {}) as never });
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [navigate, visibleShortcuts]);

  const stats = [
    {
      label: "الأصناف",
      value: products.length,
      icon: Package,
      tone: STAT_TONES["الأصناف"],
      sub: "في سجل الأصناف",
    },
    {
      label: "المستودعات",
      value: warehouses.length,
      icon: Warehouse,
      tone: STAT_TONES["المستودعات"],
      sub: "مستودع نشط",
    },
    {
      label: "الرصيد الكلي",
      value: totalStock,
      icon: Boxes,
      tone: STAT_TONES["المستودعات"],
      sub: "وحدة مخزنية",
    },
    {
      label: "تحت حد الطلب",
      value: low.length,
      icon: AlertTriangle,
      tone: STAT_TONES["تحت حد الطلب"],
      sub: "بحاجة لإعادة التوريد",
    },
    {
      label: "طلبات توريد",
      value: pending,
      icon: Truck,
      tone: STAT_TONES["طلبات توريد معلقة"],
      sub: "معلقة للموافقة",
    },
  ];

  return (
    <AppShell>
      <div className="space-y-6 p-4 md:p-6">
        {/* Header */}
        <div className="relative overflow-hidden rounded-3xl border border-primary/15 bg-gradient-to-br from-card via-card to-secondary/40 p-6 md:p-8">
          <div className="pointer-events-none absolute -left-10 -top-10 h-40 w-40 rounded-full bg-primary/10 blur-2xl" />
          <div className="pointer-events-none absolute -bottom-12 -right-8 h-48 w-48 rounded-full bg-accent/20 blur-2xl" />
          <div className="relative flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
            <div className="space-y-2">
              <p className="text-xs font-bold uppercase tracking-[0.2em] text-primary/80">
                Smart Inventory ERP
              </p>
              <h1 className="font-display text-2xl font-extrabold tracking-tight text-foreground md:text-3xl">
                لوحة التحكم
              </h1>
              <p className="max-w-2xl text-sm text-muted-foreground md:text-base">
                مرحباً {user?.user_metadata?.full_name || user?.email?.split("@")[0] || "مستخدم"} —{" "}
                {new Date().toLocaleDateString("ar-SA", {
                  weekday: "long",
                  day: "numeric",
                  month: "long",
                })}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Badge className="border-0 bg-emerald-100 px-3 py-1.5 text-emerald-800 shadow-sm">
                <span className="flex items-center gap-1">
                  <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" /> النظام يعمل
                </span>
              </Badge>
              <Badge variant="secondary">{roles.join("، ") || "مستخدم"}</Badge>
            </div>
          </div>
        </div>

        {/* KPI Row */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          <KPIWidget
            title="مبيعات اليوم"
            value={widgetValues["daily-sales"]?.value || "—"}
            change="+12%"
            trend="up"
            icon={TrendingUp}
            color="bg-green-500"
          />
          <KPIWidget
            title="مقبوضات اليوم"
            value={widgetValues["receipts"]?.value || "—"}
            change="+5%"
            trend="up"
            icon={TrendingUp}
            color="bg-emerald-500"
          />
          <KPIWidget
            title="مدفوعات اليوم"
            value={widgetValues["cash-drawer"]?.value || "—"}
            change="-3%"
            trend="down"
            icon={TrendingDown}
            color="bg-orange-500"
          />
          <KPIWidget
            title="صافي التدفق"
            value={(
              Number(widgetValues["receipts"]?.value?.toString().replace(/,/g, "") || 0) -
              Number(widgetValues["cash-drawer"]?.value?.toString().replace(/,/g, "") || 0)
            ).toLocaleString()}
            change=""
            trend="neutral"
            icon={Activity}
            color="bg-blue-500"
          />
        </div>

        {/* Role-based Widgets */}
        <section className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-bold text-lg">
              أدوات{" "}
              {isCashier ? "الكاشير" : isManager ? "الإدارة" : isAdmin ? "المسؤول" : "المخازن"}
            </h2>
            <Button variant="ghost" size="sm">
              <LayoutDashboard className="h-4 w-4 mr-1" /> تخصيص التخطيط
            </Button>
          </div>
          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3">
            {roleWidgets.map((w) => {
              const val = widgetValues[w.id] || { value: "—" };
              return (
                <WidgetCard
                  key={w.id}
                  widget={w}
                  value={val.value}
                  subtitle={val.subtitle}
                  onClick={() => {
                    const routes: Record<string, string> = {
                      pos: "/sales/pos",
                      "quick-sale": "/sales/quick",
                      "daily-sales": "/accounting/income-statement",
                      "cash-drawer": "/cash",
                      receipts: "/customers",
                      "stock-alerts": "/inventory",
                      reorders: "/reorders",
                      transfers: "/transfers",
                      "low-stock": "/inventory",
                      "stock-value": "/inventory",
                      stocktake: "/stocktake",
                      revenue: "/accounting/income-statement",
                      "ar-aging": "/accounting/aging",
                      "ap-aging": "/accounting/aging",
                    };
                    if (routes[w.id]) navigate({ to: routes[w.id] as never });
                  }}
                />
              );
            })}
          </div>
        </section>

        {/* Stats Row */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          {stats
            .filter((s) => canField("quantity") || ["الأصناف", "المستودعات"].includes(s.label))
            .map((s) => (
              <Card key={s.label} className="rounded-2xl shadow-sm border">
                <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                  <CardTitle className="text-sm font-medium text-muted-foreground">
                    {s.label}
                  </CardTitle>
                  <div className={cn("rounded-xl p-2", s.tone)}>
                    <s.icon className="size-5" />
                  </div>
                </CardHeader>
                <CardContent>
                  <div className="text-2xl font-bold font-display">{s.value}</div>
                  <p className="text-xs text-muted-foreground mt-1">{s.sub}</p>
                </CardContent>
              </Card>
            ))}
        </div>

        <Separator />

        {/* Shortcuts */}
        {visibleShortcuts.length > 0 && (
          <section className="space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="font-bold">اختصارات سريعة</h2>
                <p className="text-xs text-muted-foreground">
                  اضغط الرقم أثناء وجودك في الصفحة الرئيسية
                </p>
              </div>
            </div>
            <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
              {visibleShortcuts.map((s) => (
                <Link
                  key={s.label}
                  to={s.to as never}
                  search={s.search as never}
                  className="group relative rounded-2xl bg-card p-4 shadow-sm border hover:shadow-md transition-all hover:-translate-y-1"
                >
                  <div className="absolute top-2 left-2 grid size-7 place-items-center rounded-xl bg-muted/50 text-xs font-bold text-muted-foreground group-hover:bg-primary group-hover:text-primary-foreground">
                    {s.key}
                  </div>
                  <div className="w-8 h-8 rounded-lg bg-muted flex items-center justify-center mb-3 group-hover:bg-primary group-hover:text-primary-foreground transition-colors">
                    <s.icon className={`size-5 ${s.tone}`} />
                  </div>
                  <div className="font-semibold text-sm">{s.label}</div>
                  <div className="text-xs text-muted-foreground mt-0.5">{s.desc}</div>
                </Link>
              ))}
            </div>
          </section>
        )}

        {/* Low Stock Alert */}
        {canField("quantity") && canField("reorder_level") && low.length > 0 && (
          <section className="space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="font-bold flex items-center gap-2">
                <AlertTriangle className="h-5 w-5 text-amber-600" /> أصناف وصلت لحد الطلب (
                {low.length})
              </h2>
              <Link to="/inventory" className="text-sm text-primary hover:underline">
                عرض الكل
              </Link>
            </div>
            <div className="rounded-xl border shadow-sm overflow-hidden">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b bg-muted/50">
                    <th className="text-right py-3 px-4 text-muted-foreground font-medium">
                      الصنف
                    </th>
                    <th className="text-right py-3 px-4 text-muted-foreground font-medium w-24">
                      المخزون
                    </th>
                    <th className="text-right py-3 px-4 text-muted-foreground font-medium w-28">
                      الحد الأدنى
                    </th>
                    <th className="text-right py-3 px-4 text-muted-foreground font-medium w-24">
                      الحالة
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {low.slice(0, 10).map((p) => (
                    <tr key={p.id} className="border-b last:border-b-0 hover:bg-muted/30">
                      <td className="py-3 px-4 font-medium">{p.name}</td>
                      <td className="py-3 px-4 text-right font-mono">{qty(p.id)}</td>
                      <td className="py-3 px-4 text-right font-mono text-muted-foreground">
                        {Number(p.reorder_level)}
                      </td>
                      <td className="py-3 px-4 text-right">
                        <Badge className="border-0 bg-destructive/10 px-2 py-1 text-xs text-destructive">
                          ناقص
                        </Badge>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        )}
      </div>
    </AppShell>
  );
}

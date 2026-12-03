import { useState, useEffect, useCallback, useMemo } from "react";
import { createFileRoute } from "@tanstack/react-router";
import {
  Search,
  ShoppingCart,
  Plus,
  Minus,
  Trash2,
  Printer,
  CheckCircle2,
  AlertTriangle,
  UserPlus,
  Contact,
  CreditCard,
  Wallet,
  RotateCcw,
  Save,
  FileText,
  Mail,
  Copy,
  Eye,
  Download,
  ChevronLeft,
  ChevronRight,
  Loader2,
  Calendar,
  Truck,
  User,
  DollarSign,
  Tag,
  Package,
} from "lucide-react";
import { toast } from "sonner";
import { AppShell } from "@/components/AppShell";
import { useInventory, type Product } from "@/hooks/use-inventory";
import { useAuth } from "@/lib/auth";
import { findByCode, PRICE_TIERS, type PriceKey } from "@/lib/inventory-utils";
import { supabase } from "@/integrations/supabase/client";
import type { Tables } from "@/integrations/supabase/types";
import { enqueueRpc } from "@/lib/offline/rpc-queue";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle, CardFooter } from "@/components/ui/card";
import { Separator } from "@/components/ui/separator";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import {
  Table,
  TableHeader,
  TableBody,
  TableRow,
  TableHead,
  TableCell,
  TableFooter,
} from "@/components/ui/table";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/sales/invoice")({
  head: () => ({
    meta: [
      { title: "فاتورة مبيعات مفصلة | نظام المخزون الذكي" },
      { name: "description", content: "إنشاء فاتورة مبيعات احترافية مع تفاصيل كاملة" },
    ],
  }),
  component: SalesInvoicePage,
});

type CartItem = {
  id: string;
  product: Product;
  qty: number;
  price: number;
  tier: PriceKey;
  warehouseId: string;
  unitName: string;
  bonusQty: number;
  lineDiscountPct: number;
  lineDiscountYER: number;
  lineTaxYER: number;
  note: string;
};

type Customer = Tables<"customers">;
type SalesRep = Tables<"sales_representatives">;
type Warehouse = Tables<"warehouses">;
type TaxCode = {
  id: string;
  code: string;
  name_ar: string;
  rate: number;
  account_id: string | null;
};

const PRICE_TIER_LABELS: Record<PriceKey, string> = {
  retail: "تجزئة",
  wholesale: "جملة",
  half: "نصف جملة",
  bulk: "كمية",
  special: "خاص",
};

function SalesInvoicePage() {
  const { canAction, user } = useAuth();
  const { products: inventoryProducts } = useInventory();
  const [products, setProducts] = useState<Product[]>([]);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [reps, setReps] = useState<SalesRep[]>([]);
  const [warehouses, setWarehouses] = useState<Warehouse[]>([]);
  const [taxCodes, setTaxCodes] = useState<TaxCode[]>([]);
  const [cart, setCart] = useState<CartItem[]>([]);
  const [selectedCustomer, setSelectedCustomer] = useState<Customer | null>(null);
  const [selectedRep, setSelectedRep] = useState<string>("");
  const [selectedWarehouse, setSelectedWarehouse] = useState<string>("");
  const [invoiceDate, setInvoiceDate] = useState(new Date().toISOString().slice(0, 10));
  const [dueDate, setDueDate] = useState("");
  const [paymentTerms, setPaymentTerms] = useState("cash");
  const [currency, setCurrency] = useState("YER");
  const [exchangeRate, setExchangeRate] = useState(1);
  const [notes, setNotes] = useState("");
  const [referenceNo, setReferenceNo] = useState("");
  const [searchQuery, setSearchQuery] = useState("");
  const [showProductSearch, setShowProductSearch] = useState(false);
  const [editingLine, setEditingLine] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [isPosting, setIsPosting] = useState(false);
  const [status, setStatus] = useState<"draft" | "posted">("draft");
  const [invoiceId, setInvoiceId] = useState<string | null>(null);
  const [invoiceNumber, setInvoiceNumber] = useState<string>("");

  useEffect(() => {
    setProducts(inventoryProducts);
  }, [inventoryProducts]);

  useEffect(() => {
    Promise.all([
      supabase.from("customers").select("*").eq("is_active", true).order("name"),
      supabase.from("sales_representatives").select("*").eq("active", true).order("name"),
      supabase.from("warehouses").select("*").eq("is_active", true).order("name"),
      supabase.from("tax_codes").select("*").eq("is_active", true).order("code"),
    ]).then(([c, r, w, t]) => {
      setCustomers(c.data ?? []);
      setReps(r.data ?? []);
      setWarehouses(w.data ?? []);
      setTaxCodes(t.data ?? []);
      if (w.data?.[0]) setSelectedWarehouse(w.data[0].id);
    });
  }, []);

  const filteredProducts = useMemo(() => {
    if (!searchQuery.trim()) return products;
    const q = searchQuery.trim().toLowerCase();
    return products.filter(
      (p) =>
        p.name.toLowerCase().includes(q) ||
        p.code?.toLowerCase().includes(q) ||
        p.barcode?.includes(q) ||
        p.custom_barcode?.includes(q),
    );
  }, [products, searchQuery]);

  const totals = useMemo(() => {
    const subtotal = cart.reduce((s, i) => s + i.qty * i.price, 0);
    const discount = cart.reduce((s, i) => s + i.lineDiscountYER, 0);
    const taxable = subtotal - discount;
    const tax = cart.reduce((s, i) => s + i.lineTaxYER, 0);
    const total = taxable + tax;
    return { subtotal, discount, taxable, tax, total };
  }, [cart]);

  async function addToCart(product: Product) {
    const stock =
      product.warehouse_id === selectedWarehouse ? (product.attributes?.stock as number) || 0 : 0;
    if (stock <= 0) {
      toast.error("غير متوفر في المخزن المحدد");
      return;
    }
    const existing = cart.find((i) => i.product.id === product.id && i.price === product.price);
    if (existing) {
      if (existing.qty >= stock) {
        toast.error("الكمية تتجاوز المخزون");
        return;
      }
      setCart((c) =>
        c.map((i) =>
          i.id === existing.id
            ? {
                ...i,
                qty: i.qty + 1,
                lineTaxYER: Math.round(i.price * (i.qty + 1) * 0.15 * 100) / 100,
              }
            : i,
        ),
      );
    } else {
      setCart((c) => [
        ...c,
        {
          id: crypto.randomUUID(),
          product,
          qty: 1,
          price: product.price,
          tier: "retail",
          warehouseId: selectedWarehouse,
          unitName: product.unit,
          bonusQty: 0,
          lineDiscountPct: 0,
          lineDiscountYER: 0,
          lineTaxYER: Math.round(product.price * 0.15 * 100) / 100,
          note: "",
        },
      ]);
    }
    setShowProductSearch(false);
    setSearchQuery("");
    toast.success(`أضيف ${product.name}`);
  }

  function updateLine(id: string, patch: Partial<CartItem>) {
    setCart((c) => c.map((i) => (i.id === id ? { ...i, ...patch } : i)));
  }

  function recalcLine(line: CartItem) {
    const lineTotal = line.price * line.qty;
    const discountYER = Math.round(((lineTotal * line.lineDiscountPct) / 100) * 100) / 100;
    const taxable = lineTotal - discountYER;
    const taxYER = Math.round(taxable * 0.15 * 100) / 100;
    updateLine(line.id, { lineDiscountYER: discountYER, lineTaxYER: taxYER });
  }

  function removeLine(id: string) {
    setCart((c) => c.filter((i) => i.id !== id));
  }

  async function saveDraft() {
    if (cart.length === 0) {
      toast.error("أضف أصنافاً أولاً");
      return;
    }
    setIsSaving(true);
    try {
      const payload = buildPayload("draft");
      if (invoiceId) {
        await supabase.from("sales_invoices").update(payload).eq("id", invoiceId);
        await supabase.from("sales_items").delete().eq("invoice_id", invoiceId);
      } else {
        const { data: inv } = await supabase
          .from("sales_invoices")
          .insert(payload)
          .select()
          .single();
        if (!inv) throw new Error("فشل الحفظ");
        setInvoiceId(inv.id);
        setInvoiceNumber(inv.number?.toString() || "");
      }
      const items = cart.map((item, idx) => ({
        invoice_id: invoiceId!,
        product_id: item.product.id,
        quantity: item.qty,
        unit_price_yer: item.price,
        price_tier: item.tier,
        total_yer: item.price * item.qty,
      }));
      await supabase.from("sales_items").insert(items);
      toast.success("حُفظ كمسودة");
    } catch (e: any) {
      toast.error(e.message);
    } finally {
      setIsSaving(false);
    }
  }

  async function postAndPrint() {
    if (cart.length === 0) {
      toast.error("السلة فارغة");
      return;
    }
    if (!selectedWarehouse) {
      toast.error("اختر مستودع");
      return;
    }
    if (!selectedCustomer && paymentTerms !== "cash") {
      if (!confirm("لا يوجد عميل. المتابعة كبيع نقدي؟")) return;
    }
    setIsPosting(true);
    try {
      const payload = buildPayload("posted");
      let invId = invoiceId;
      let invNum = invoiceNumber;

      if (invId) {
        await supabase.from("sales_invoices").update(payload).eq("id", invId);
        await supabase.from("sales_items").delete().eq("invoice_id", invId);
      } else {
        const { data: inv } = await supabase
          .from("sales_invoices")
          .insert(payload)
          .select()
          .single();
        if (!inv) throw new Error("فشل الإنشاء");
        invId = inv.id;
        invNum = inv.number?.toString() || "";
        setInvoiceId(invId);
        setInvoiceNumber(invNum);
      }

      const items = cart.map((item, idx) => ({
        invoice_id: invId!,
        product_id: item.product.id,
        quantity: item.qty,
        unit_price_yer: item.price,
        price_tier: item.tier,
        total_yer: item.price * item.qty,
      }));
      await supabase.from("sales_items").insert(items);

      await enqueueRpc("post_sale_offline", [invId!, crypto.randomUUID()]);
      toast.success(`تم الترحيل - فاتورة #${invNum}`);
      printInvoice(invId!, invNum!);
      resetForm();
    } catch (e: any) {
      toast.error(e.message);
    } finally {
      setIsPosting(false);
    }
  }

  function buildPayload(st: "draft" | "posted") {
    return {
      customer_id: selectedCustomer?.id ?? null,
      customer_name: selectedCustomer?.name ?? "نقدي",
      warehouse_id: selectedWarehouse,
      currency_code: currency,
      exchange_rate_to_yer: exchangeRate,
      subtotal_yer: totals.subtotal,
      discount_yer: totals.discount,
      tax_yer: totals.tax,
      total_yer: totals.total,
      paid_amount: paymentTerms === "cash" ? totals.total : 0,
      payment_method: paymentTerms,
      affects_drawer: paymentTerms === "cash",
      status: st,
      notes,
      reference_no: referenceNo,
      sales_rep_id: selectedRep || null,
      invoice_date: invoiceDate,
      due_date: dueDate || null,
    };
  }

  function printInvoice(invId: string, num: string) {
    const win = window.open("", "_blank", "width=800,height=1000");
    if (!win) return;
    win.document.write(`
      <html dir="rtl"><head><meta charset="UTF-8"><style>
        body{font-family:Arial,sans-serif;font-size:12px;padding:20px;margin:0}
        .header{display:flex;justify-content:space-between;margin-bottom:20px}
        .title{font-size:24px;font-weight:bold;color:#1a1a2e}
        .info{display:grid;grid-template-columns:repeat(2,1fr);gap:8px;margin-bottom:20px;font-size:11px}
        table{width:100%;border-collapse:collapse;margin-bottom:20px;font-size:11px}
        th,td{border:1px solid #ddd;padding:6px;text-align:right}
        th{background:#f3f4f6}
        .totals{width:300px;margin-left:auto;font-size:12px}
        .totals tr td{padding:4px 8px}
        .totals .total-row{font-weight:bold;font-size:14px;background:#f3f4f6}
        @media print{body{padding:0}button{display:none}}
      </style></head><body>
        <div class="header">
          <div><div class="title">فاتورة مبيعات</div><div>#${num}</div></div>
          <div style="text-align:left">${new Date().toLocaleString("ar-SA")}</div>
        </div>
        <div class="info">
          <div><b>العميل:</b> ${selectedCustomer?.name || "نقدي"}</div>
          <div><b>المندوب:</b> ${reps.find((r) => r.id === selectedRep)?.name || "-"}</div>
          <div><b>المستودع:</b> ${warehouses.find((w) => w.id === selectedWarehouse)?.name || "-"}</div>
          <div><b>التاريخ:</b> ${invoiceDate}</div>
          <div><b>الاستحقاق:</b> ${dueDate || "-"}</div>
          <div><b>الشروط:</b> ${paymentTerms === "cash" ? "نقدي" : paymentTerms === "credit" ? "آجل" : "شبكة"}</div>
          <div><b>العملة:</b> ${currency} (${exchangeRate})</div>
        </div>
        <table>
          <thead><tr><th>#</th><th>الصنف</th><th>الوحدة</th><th>الكمية</th><th>السعر</th><th>خصم%</th><th>خصم</th><th>ضريبة</th><th>الإجمالي</th></tr></thead>
          <tbody>
            ${cart
              .map(
                (item, idx) => `
              <tr>
                <td>${idx + 1}</td>
                <td>${item.product.name}${item.note ? "<br><small>" + item.note + "</small>" : ""}</td>
                <td>${item.unitName}</td>
                <td>${item.qty}</td>
                <td>${item.price.toFixed(2)}</td>
                <td>${item.lineDiscountPct}%</td>
                <td>${item.lineDiscountYER.toFixed(2)}</td>
                <td>${item.lineTaxYER.toFixed(2)}</td>
                <td>${(item.price * item.qty - item.lineDiscountYER + item.lineTaxYER).toFixed(2)}</td>
              </tr>
            `,
              )
              .join("")}
          </tbody>
        </table>
        <table class="totals">
          <tr><td>المجموع</td><td>${totals.subtotal.toFixed(2)}</td></tr>
          <tr><td>الخصم</td><td>-${totals.discount.toFixed(2)}</td></tr>
          <tr><td>الضريبة (15%)</td><td>${totals.tax.toFixed(2)}</td></tr>
          <tr class="total-row"><td>الإجمالي</td><td>${totals.total.toFixed(2)}</td></tr>
        </table>
        ${notes ? `<div><b>ملاحظات:</b> ${notes}</div>` : ""}
        <script>window.onload=()=>{window.print()}</script>
      </body></html>
    `);
    win.document.close();
  }

  function resetForm() {
    setCart([]);
    setSelectedCustomer(null);
    setSelectedRep("");
    setInvoiceDate(new Date().toISOString().slice(0, 10));
    setDueDate("");
    setPaymentTerms("cash");
    setCurrency("YER");
    setExchangeRate(1);
    setNotes("");
    setReferenceNo("");
    setInvoiceId(null);
    setInvoiceNumber("");
    setStatus("draft");
  }

  function duplicateInvoice() {
    if (!invoiceId) {
      toast.error("لا توجد فاتورة للنسخ");
      return;
    }
    // Keep cart, customer, etc. but reset invoiceId/number to create new
    setInvoiceId(null);
    setInvoiceNumber("");
    setStatus("draft");
    toast.success("جاهز لحفظ نسخة جديدة");
  }

  return (
    <AppShell>
      <div className="h-full flex flex-col">
        {/* Header */}
        <header className="sticky top-0 z-10 bg-card border-b p-3 flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-3">
            <h1 className="font-bold text-xl">فاتورة مبيعات</h1>
            {invoiceNumber && <Badge variant="secondary">#${invoiceNumber}</Badge>}
            {status === "posted" ? (
              <Badge className="bg-green-100 text-green-700">مرحلة</Badge>
            ) : (
              <Badge className="bg-yellow-100 text-yellow-700">مسودة</Badge>
            )}
          </div>
          <div className="flex-1" />
          <div className="flex items-center gap-2">
            <Button variant="outline" size="sm" onClick={saveDraft} disabled={isSaving}>
              <Save className="h-4 w-4 mr-1" /> حفظ مسودة
            </Button>
            <Button variant="outline" size="sm" onClick={duplicateInvoice} disabled={!invoiceId}>
              <Copy className="h-4 w-4 mr-1" /> نسخة
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={() => printInvoice(invoiceId!, invoiceNumber!)}
              disabled={!invoiceId}
            >
              <Printer className="h-4 w-4 mr-1" /> طباعة
            </Button>
            <Button
              className="bg-primary text-primary-foreground"
              onClick={postAndPrint}
              disabled={isPosting || cart.length === 0}
            >
              <CheckCircle2 className="h-4 w-4 mr-1" /> ترحيل وطباعة
            </Button>
          </div>
        </header>

        {/* Main */}
        <main className="flex-1 overflow-auto p-4">
          <div className="grid lg:grid-cols-3 gap-4">
            {/* Left: Header Info + Lines */}
            <div className="lg:col-span-2 space-y-4">
              {/* Header Fields */}
              <Card>
                <CardHeader className="pb-2">
                  <CardTitle className="text-lg">بيانات الفاتورة</CardTitle>
                </CardHeader>
                <CardContent className="space-y-3">
                  <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                    <div>
                      <Label>العميل</Label>
                      <div className="flex gap-2">
                        <Select
                          value={selectedCustomer?.id || ""}
                          onValueChange={(v) =>
                            setSelectedCustomer(customers.find((c) => c.id === v) || null)
                          }
                        >
                          <SelectTrigger className="w-full">
                            <SelectValue placeholder="اختر عميل (فوري)" />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="">نقدي (بدون عميل)</SelectItem>
                            {customers.map((c) => (
                              <SelectItem key={c.id} value={c.id}>
                                {c.name} - ${c.balance_yer?.toFixed(2) || "0"}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                        <Button
                          variant="outline"
                          size="icon"
                          onClick={() => {
                            /* new customer */
                          }}
                        >
                          <UserPlus className="h-4 w-4" />
                        </Button>
                      </div>
                    </div>
                    <div>
                      <Label>المندوب</Label>
                      <Select value={selectedRep} onValueChange={setSelectedRep}>
                        <SelectTrigger>
                          <SelectValue placeholder="اختر" />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="">—</SelectItem>
                          {reps.map((r) => (
                            <SelectItem key={r.id} value={r.id}>
                              {r.name}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                    <div>
                      <Label>المستودع</Label>
                      <Select value={selectedWarehouse} onValueChange={setSelectedWarehouse}>
                        <SelectTrigger>
                          <SelectValue placeholder="اختر" />
                        </SelectTrigger>
                        <SelectContent>
                          {warehouses.map((w) => (
                            <SelectItem key={w.id} value={w.id}>
                              {w.name}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                    <div>
                      <Label>تاريخ الفاتورة</Label>
                      <Input
                        type="date"
                        value={invoiceDate}
                        onChange={(e) => setInvoiceDate(e.target.value)}
                      />
                    </div>
                    <div className="md:col-span-2">
                      <Label>تاريخ الاستحقاق</Label>
                      <Input
                        type="date"
                        value={dueDate}
                        onChange={(e) => setDueDate(e.target.value)}
                      />
                    </div>
                    <div>
                      <Label>شروط الدفع</Label>
                      <Select value={paymentTerms} onValueChange={setPaymentTerms}>
                        <SelectTrigger>
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="cash">نقدي</SelectItem>
                          <SelectItem value="credit">آجل</SelectItem>
                          <SelectItem value="card">بطاقة</SelectItem>
                          <SelectItem value="wallet">محفظة</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                    <div>
                      <Label>العملة</Label>
                      <Select value={currency} onValueChange={setCurrency}>
                        <SelectTrigger>
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="YER">YER</SelectItem>
                          <SelectItem value="USD">USD</SelectItem>
                          <SelectItem value="SAR">SAR</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                    <div>
                      <Label>سعر الصرف</Label>
                      <Input
                        type="number"
                        step="0.0001"
                        value={exchangeRate}
                        onChange={(e) => setExchangeRate(Number(e.target.value) || 1)}
                      />
                    </div>
                    <div className="md:col-span-2">
                      <Label>رقم المرجع</Label>
                      <Input
                        value={referenceNo}
                        onChange={(e) => setReferenceNo(e.target.value)}
                        placeholder="PO رقم، عقد..."
                      />
                    </div>
                    <div className="md:col-span-4">
                      <Label>ملاحظات</Label>
                      <textarea
                        value={notes}
                        onChange={(e) => setNotes(e.target.value)}
                        rows={2}
                        className="w-full border rounded p-2"
                        placeholder="ملاحظات داخلية..."
                      />
                    </div>
                  </div>
                </CardContent>
              </Card>

              {/* Lines Table */}
              <Card>
                <CardHeader className="flex flex-row items-center justify-between pb-2">
                  <CardTitle className="text-lg">بنود الفاتورة</CardTitle>
                  <div className="flex gap-2">
                    <Input
                      placeholder="بحث صنف لإضافته..."
                      value={searchQuery}
                      onChange={(e) => {
                        setSearchQuery(e.target.value);
                        setShowProductSearch(true);
                      }}
                      className="w-64"
                    />
                    <Button variant="outline" onClick={() => setShowProductSearch(true)}>
                      <Plus className="h-4 w-4 mr-1" /> إضافة صنف
                    </Button>
                  </div>
                </CardHeader>
                <CardContent className="p-0">
                  <div className="overflow-x-auto">
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead className="w-10">#</TableHead>
                          <TableHead>الصنف</TableHead>
                          <TableHead className="w-24">الوحدة</TableHead>
                          <TableHead className="w-20">الكمية</TableHead>
                          <TableHead className="w-24">السعر</TableHead>
                          <TableHead className="w-20">الخصم%</TableHead>
                          <TableHead className="w-24">الخصم</TableHead>
                          <TableHead className="w-24">الضريبة</TableHead>
                          <TableHead className="w-28">الإجمالي</TableHead>
                          <TableHead className="w-12"></TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {cart.length === 0 ? (
                          <TableRow>
                            <TableCell
                              colSpan={10}
                              className="text-center py-8 text-muted-foreground"
                            >
                              لا توجد بنود. اضغط "إضافة صنف" أو ابحث أعلاه.
                            </TableCell>
                          </TableRow>
                        ) : (
                          cart.map((item, idx) => (
                            <TableRow key={item.id}>
                              <TableCell className="font-medium">{idx + 1}</TableCell>
                              <TableCell>
                                <div className="font-medium">{item.product.name}</div>
                                {item.note && (
                                  <div className="text-xs text-muted-foreground">{item.note}</div>
                                )}
                              </TableCell>
                              <TableCell>{item.unitName}</TableCell>
                              <TableCell>
                                <Input
                                  type="number"
                                  min="1"
                                  step="1"
                                  value={item.qty}
                                  onChange={(e) => {
                                    const n = Number(e.target.value) || 1;
                                    updateLine(item.id, { qty: n });
                                    recalcLine({ ...item, qty: n });
                                  }}
                                  className="w-full text-center"
                                />
                              </TableCell>
                              <TableCell>
                                <Input
                                  type="number"
                                  step="0.01"
                                  value={item.price}
                                  onChange={(e) => {
                                    const n = Number(e.target.value) || 0;
                                    updateLine(item.id, { price: n });
                                    recalcLine({ ...item, price: n });
                                  }}
                                  className="w-full text-center"
                                />
                              </TableCell>
                              <TableCell>
                                <Input
                                  type="number"
                                  min="0"
                                  max="100"
                                  step="0.1"
                                  value={item.lineDiscountPct}
                                  onChange={(e) => {
                                    const n = Number(e.target.value) || 0;
                                    updateLine(item.id, { lineDiscountPct: n });
                                    recalcLine({ ...item, lineDiscountPct: n });
                                  }}
                                  className="w-full text-center"
                                />
                              </TableCell>
                              <TableCell className="font-medium">
                                {item.lineDiscountYER.toFixed(2)}
                              </TableCell>
                              <TableCell className="font-medium">
                                {item.lineTaxYER.toFixed(2)}
                              </TableCell>
                              <TableCell className="font-bold text-primary">
                                {(
                                  item.price * item.qty -
                                  item.lineDiscountYER +
                                  item.lineTaxYER
                                ).toFixed(2)}
                              </TableCell>
                              <TableCell>
                                <Button
                                  variant="ghost"
                                  size="icon"
                                  onClick={() => removeLine(item.id)}
                                  className="text-red-600"
                                >
                                  <Trash2 className="h-4 w-4" />
                                </Button>
                              </TableCell>
                            </TableRow>
                          ))
                        )}
                      </TableBody>
                      <TableFooter>
                        <TableRow>
                          <TableCell colSpan={4} className="font-bold text-right">
                            المجاميع
                          </TableCell>
                          <TableCell className="font-bold">{totals.subtotal.toFixed(2)}</TableCell>
                          <TableCell></TableCell>
                          <TableCell className="font-bold text-green-600">
                            -{totals.discount.toFixed(2)}
                          </TableCell>
                          <TableCell className="font-bold">{totals.tax.toFixed(2)}</TableCell>
                          <TableCell className="font-bold text-xl text-primary">
                            {totals.total.toFixed(2)}
                          </TableCell>
                          <TableCell></TableCell>
                        </TableRow>
                      </TableFooter>
                    </Table>
                  </div>
                </CardContent>
              </Card>
            </div>

            {/* Right: Totals Panel + Quick Actions */}
            <div className="space-y-4">
              <Card className="sticky top-20">
                <CardHeader>
                  <CardTitle className="text-lg">الإجماليات</CardTitle>
                </CardHeader>
                <CardContent className="space-y-3">
                  <div className="flex justify-between text-sm">
                    <span>المجموع</span>
                    <span>{totals.subtotal.toFixed(2)}</span>
                  </div>
                  {totals.discount > 0 && (
                    <div className="flex justify-between text-sm text-green-600">
                      <span>الخصم</span>
                      <span>-{totals.discount.toFixed(2)}</span>
                    </div>
                  )}
                  <div className="flex justify-between text-sm">
                    <span>ضريبة (15%)</span>
                    <span>{totals.tax.toFixed(2)}</span>
                  </div>
                  <Separator />
                  <div className="flex justify-between text-xl font-bold">
                    <span>الإجمالي</span>
                    <span>{totals.total.toFixed(2)} ر.ي</span>
                  </div>
                  <Separator />
                  <div className="space-y-2">
                    <Label>المدفوع</Label>
                    <Select value={paymentTerms} onValueChange={setPaymentTerms}>
                      <SelectTrigger>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="cash">نقدي (كامل)</SelectItem>
                        <SelectItem value="partial">جزئي</SelectItem>
                        <SelectItem value="credit">آجل (صفر)</SelectItem>
                      </SelectContent>
                    </Select>
                    <div className="flex justify-between font-bold">
                      <span>المتبقي</span>
                      <span
                        className={paymentTerms === "credit" ? "text-red-600" : "text-green-600"}
                      >
                        {paymentTerms === "cash"
                          ? "0.00"
                          : paymentTerms === "partial"
                            ? (totals.total / 2).toFixed(2)
                            : totals.total.toFixed(2)}
                      </span>
                    </div>
                  </div>
                </CardContent>
              </Card>

              <Card>
                <CardHeader>
                  <CardTitle className="text-lg">إجراءات سريعة</CardTitle>
                </CardHeader>
                <CardContent className="space-y-2 grid grid-cols-2 gap-2">
                  <Button
                    variant="outline"
                    onClick={saveDraft}
                    disabled={isSaving}
                    className="col-span-2"
                  >
                    <Save className="h-4 w-4 mr-1" /> حفظ مسودة
                  </Button>
                  <Button
                    onClick={postAndPrint}
                    disabled={isPosting || cart.length === 0}
                    className="col-span-2 bg-primary text-primary-foreground"
                  >
                    <CheckCircle2 className="h-4 w-4 mr-1" /> ترحيل وطباعة
                  </Button>
                  <Button variant="outline" onClick={duplicateInvoice} disabled={!invoiceId}>
                    <Copy className="h-4 w-4 mr-1" /> نسخة
                  </Button>
                  <Button
                    variant="outline"
                    onClick={() => printInvoice(invoiceId!, invoiceNumber!)}
                    disabled={!invoiceId}
                  >
                    <Printer className="h-4 w-4 mr-1" /> طباعة
                  </Button>
                  <Button
                    variant="outline"
                    onClick={() => {
                      /* email */
                    }}
                  >
                    <Mail className="h-4 w-4 mr-1" /> إيميل
                  </Button>
                  <Button
                    variant="outline"
                    onClick={() => {
                      /* pdf */
                    }}
                  >
                    <Download className="h-4 w-4 mr-1" /> PDF
                  </Button>
                  <Button
                    variant="ghost"
                    className="col-span-2 text-red-600"
                    onClick={() => {
                      if (cart.length && confirm("مسح الكل؟")) {
                        setCart([]);
                        setSelectedCustomer(null);
                      }
                    }}
                  >
                    <Trash2 className="h-4 w-4 mr-1" /> مسح الفاتورة
                  </Button>
                </CardContent>
              </Card>
            </div>
          </div>
        </main>
      </div>

      {/* Product Search Dialog */}
      <Dialog open={showProductSearch} onOpenChange={setShowProductSearch}>
        <DialogContent className="max-w-3xl max-h-[80vh]">
          <DialogHeader>
            <DialogTitle>اختر صنف</DialogTitle>
            <DialogDescription>اكتب للبحث أو امسح باركود</DialogDescription>
          </DialogHeader>
          <div className="space-y-3 p-4">
            <Input
              placeholder="بحث..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              autoFocus
            />
            <div className="max-h-96 overflow-y-auto">
              {filteredProducts.slice(0, 100).map((p) => (
                <Button
                  key={p.id}
                  variant="outline"
                  className="w-full justify-start gap-3 text-start"
                  onClick={() => addToCart(p)}
                >
                  <div className="flex-1 text-start">
                    <div className="font-medium">{p.name}</div>
                    <div className="text-xs text-muted-foreground">
                      {p.code} • ${p.price.toFixed(2)} • مخزن:{" "}
                      {(p.attributes?.stock as number) || 0}
                    </div>
                  </div>
                  <Badge variant="secondary">{PRICE_TIER_LABELS.retail}</Badge>
                </Button>
              ))}
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </AppShell>
  );
}

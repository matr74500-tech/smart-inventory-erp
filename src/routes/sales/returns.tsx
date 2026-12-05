import { useState, useEffect, useMemo } from "react";
import { createFileRoute } from "@tanstack/react-router";
import {
  Search, ShoppingCart, Plus, Minus, Trash2, Printer, CheckCircle2, AlertTriangle,
  UserPlus, Contact, CreditCard, Wallet, RotateCcw, Save, FileText, Mail, Copy,
  Eye, Download, ChevronLeft, ChevronRight, Loader2, Calendar, Truck, User,
  DollarSign, Tag, Package, Receipt, ArrowLeftRight, Clock, MoreHorizontal,
  Zap, Calculator, MessageSquare, RefreshCw, Undo2, Barcode,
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
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle, CardFooter } from "@/components/ui/card";
import { Separator } from "@/components/ui/separator";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell, TableFooter } from "@/components/ui/table";
import { cn } from "@/lib/utils";
import { formatCurrency, formatNumber } from "@/lib/arabic";

export const Route = createFileRoute("/sales/returns")({
  head: () => ({
    meta: [
      { title: "مرتجعات المبيعات | نظام المخزون الذكي" },
      { name: "description", content: "إدارة مرتجعات المبيعات بكل سهولة" },
    ],
  }),
  component: SalesReturnsPage,
});

type Customer = Tables<"customers">;
type SalesRep = Tables<"sales_representatives">;
type Warehouse = Tables<"warehouses">;
type SalesInvoice = Tables<"sales_invoices"> & { items?: Tables<"sales_items">[] };

type ReturnItem = {
  id: string;
  product: Product;
  qty: number;
  price: number;
  tier: PriceKey;
  warehouseId: string;
  unitName: string;
  originalInvoiceId: string;
  originalInvoiceNumber: string;
  originalLineId: string;
  lineDiscountPct: number;
  lineDiscountYER: number;
  note: string;
};

const PRICE_TIER_LABELS: Record<PriceKey, string> = {
  retail: "تجزئة", wholesale: "جملة", half: "نصف جملة", bulk: "كمية", special: "خاص",
};

const RETURN_REASONS = [
  { value: "defective", label: "عيب مصنعي" },
  { value: "wrong_item", label: "صنف خاطئ" },
  { value: "damaged", label: "تالف" },
  { value: "expired", label: "منتهي الصلاحية" },
  { value: "customer_changed_mind", label: "تغيير رأي العميل" },
  { value: "other", label: "أخرى" },
] as const;

function SalesReturnsPage() {
  const { canAction, user } = useAuth();
  const { products: inventoryProducts } = useInventory();
  const [products, setProducts] = useState<Product[]>([]);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [reps, setReps] = useState<SalesRep[]>([]);
  const [warehouses, setWarehouses] = useState<Warehouse[]>([]);
  const [invoices, setInvoices] = useState<SalesInvoice[]>([]);
  const [cart, setCart] = useState<ReturnItem[]>([]);
  const [selectedCustomer, setSelectedCustomer] = useState<Customer | null>(null);
  const [selectedRep, setSelectedRep] = useState<string>("");
  const [selectedWarehouse, setSelectedWarehouse] = useState<string>("");
  const [selectedInvoice, setSelectedInvoice] = useState<SalesInvoice | null>(null);
  const [invoiceDate, setInvoiceDate] = useState(new Date().toISOString().slice(0, 10));
  const [returnReason, setReturnReason] = useState<"defective" | "wrong_item" | "damaged" | "expired" | "customer_changed_mind" | "other">("defective");
  const [notes, setNotes] = useState("");
  const [referenceNo, setReferenceNo] = useState("");
  const [searchQuery, setSearchQuery] = useState("");
  const [showInvoiceSearch, setShowInvoiceSearch] = useState(false);
  const [showProductSearch, setShowProductSearch] = useState(false);
  const [editingLine, setEditingLine] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [isPosting, setIsPosting] = useState(false);
  const [status, setStatus] = useState<"draft" | "posted">("draft");
  const [returnId, setReturnId] = useState<string | null>(null);
  const [returnNumber, setReturnNumber] = useState<string>("");
  const [showCustomerDialog, setShowCustomerDialog] = useState(false);

  useEffect(() => { setProducts(inventoryProducts); }, [inventoryProducts]);

  useEffect(() => {
    Promise.all([
      supabase.from("customers").select("*").eq("active", true).order("name"),
      supabase.from("sales_representatives").select("*").eq("active", true).order("name"),
      supabase.from("warehouses").select("*").eq("active", true).order("name"),
    ]).then(([c, r, w]) => {
      setCustomers(c.data ?? []); setReps(r.data ?? []); setWarehouses(w.data ?? []);
      if (w.data?.[0]) setSelectedWarehouse(w.data[0].id);
    });
  }, []);

  const filteredProducts = useMemo(() => {
    if (!searchQuery.trim()) return products;
    const q = searchQuery.trim().toLowerCase();
    return products.filter(p => p.name.toLowerCase().includes(q) || p.code?.toLowerCase().includes(q) || p.barcode?.includes(q) || p.custom_barcode?.includes(q));
  }, [products, searchQuery]);

  const filteredInvoices = useMemo(() => {
    if (!searchQuery.trim()) return invoices;
    const q = searchQuery.trim().toLowerCase();
    return invoices.filter(inv => inv.number?.toString().includes(q) || inv.customer_name?.toLowerCase().includes(q));
  }, [invoices, searchQuery]);

  const loadInvoicesForCustomer = useCallback(async (customerId: string) => {
    const { data } = await supabase
      .from("sales_invoices")
      .select("*, sales_items(*)")
      .eq("customer_id", customerId)
      .eq("status", "posted")
      .order("created_at", { ascending: false })
      .limit(100);
    setInvoices(data ?? []);
  }, []);

  useEffect(() => {
    if (selectedCustomer) loadInvoicesForCustomer(selectedCustomer.id);
    else setInvoices([]);
  }, [selectedCustomer, loadInvoicesForCustomer]);

  const totals = useMemo(() => {
    let subtotal = 0, discount = 0;
    for (const item of cart) {
      const lineTotal = item.price * item.qty;
      subtotal += lineTotal;
      discount += item.lineDiscountYER;
    }
    const taxable = subtotal - discount;
    const tax = Math.round(taxable * 15 / 100 * 100) / 100;
    const total = taxable + tax;
    return { subtotal, discount, taxable, tax, total };
  }, [cart]);

  async function addFromInvoice(product: Product, invoice: SalesInvoice, line: Tables<"sales_items">) {
    if (!selectedWarehouse) { toast.error("اختر مستودع أولاً"); return; }
    const existing = cart.find(i => i.originalLineId === line.id);
    if (existing) {
      if (existing.qty >= line.quantity) { toast.error("الكمية تتجاوز الكمية الأصلية"); return; }
      setCart(c => c.map(i => i.id === existing.id ? { ...i, qty: i.qty + 1 } : i));
    } else {
      setCart(c => [...c, {
        id: crypto.randomUUID(),
        product, qty: 1, price: line.unit_price_yer, tier: "retail",
        warehouseId: selectedWarehouse, unitName: product.unit,
        originalInvoiceId: invoice.id, originalInvoiceNumber: invoice.number?.toString() || "",
        originalLineId: line.id, lineDiscountPct: 0, lineDiscountYER: 0, note: ""
      }]);
    }
    setShowInvoiceSearch(false); setSearchQuery(""); toast.success(`أضيف ${product.name} من فاتورة #${invoice.number}`);
  }

  async function addToCart(product: Product) {
    if (!selectedWarehouse) { toast.error("اختر مستودع أولاً"); return; }
    const stock = product.warehouse_id === selectedWarehouse ? (product.attributes?.stock as number) || 0 : 0;
    if (stock <= 0) { toast.error("غير متوفر في المخزن المحدد"); return; }
    const existing = cart.find(i => i.product.id === product.id && i.price === product.price && i.tier === "retail");
    if (existing) {
      if (existing.qty >= stock) { toast.error("الكمية تتجاوز المخزون"); return; }
      setCart(c => c.map(i => i.id === existing.id ? { ...i, qty: i.qty + 1 } : i));
    } else {
      setCart(c => [...c, { id: crypto.randomUUID(), product, qty: 1, price: product.price, tier: "retail", warehouseId: selectedWarehouse, unitName: product.unit, bonusQty: 0, lineDiscountPct: 0, lineDiscountYER: 0, originalInvoiceId: "", originalInvoiceNumber: "", originalLineId: "", note: "" }]);
    }
    setShowProductSearch(false); setSearchQuery(""); toast.success(`أضيف ${product.name}`);
  }

  function updateLine(id: string, patch: Partial<ReturnItem>) {
    setCart(c => c.map(item => {
      if (item.id !== id) return item;
      const updated = { ...item, ...patch };
      if (patch.qty !== undefined || patch.price !== undefined || patch.lineDiscountPct !== undefined) {
        const lineTotal = updated.price * updated.qty;
        const discountPct = updated.lineDiscountPct ?? 0;
        const discountYER = Math.round((lineTotal * discountPct) / 100 * 100) / 100;
        return { ...updated, lineDiscountYER: discountYER };
      }
      return updated;
    }));
  }

  function removeLine(id: string) { setCart(c => c.filter(i => i.id !== id)); }

  function buildPayload(st: "draft" | "posted") {
    return {
      customer_id: selectedCustomer?.id ?? null,
      customer_name: selectedCustomer?.name ?? "نقدي",
      warehouse_id: selectedWarehouse,
      currency_code: "YER",
      exchange_rate_to_yer: 1,
      subtotal_yer: totals.subtotal,
      discount_yer: totals.discount,
      tax_yer: totals.tax,
      total_yer: totals.total,
      paid_amount: 0,
      payment_method: "credit",
      affects_drawer: false,
      status: st,
      notes: `مرتجع - ${RETURN_REASONS.find(r => r.value === returnReason)?.label || returnReason}. ${notes}`,
      reference_no: referenceNo,
      sales_rep_id: selectedRep || null,
      invoice_date: invoiceDate,
      due_date: null,
      original_invoice_id: selectedInvoice?.id ?? null,
    };
  }

  async function saveDraft() {
    if (!cart.length) { toast.error("أضف أصنافاً أولاً"); return; }
    if (!selectedWarehouse) { toast.error("اختر مستودع"); return; }
    setIsSaving(true);
    try {
      const payload = buildPayload("draft");
      if (returnId) {
        await supabase.from("sales_returns").update(payload).eq("id", returnId);
        await supabase.from("sales_return_items").delete().eq("return_id", returnId);
      } else {
        const { data: inv } = await supabase.from("sales_returns").insert(payload).select().single();
        if (!inv) throw new Error("فشل الحفظ");
        setReturnId(inv.id); setReturnNumber(inv.number?.toString() || "");
      }
      const items = cart.map((item, idx) => ({
        return_id: returnId!, product_id: item.product.id, quantity: item.qty,
        unit_price_yer: item.price, price_tier: item.tier, total_yer: item.price * item.qty,
        original_invoice_id: item.originalInvoiceId || null, original_line_id: item.originalLineId || null,
      }));
      await supabase.from("sales_return_items").insert(items);
      toast.success("حُفظ كمسودة");
    } catch (e: any) { toast.error(e.message); } finally { setIsSaving(false); }
  }

  async function postAndPrint() {
    if (!cart.length) { toast.error("السلة فارغة"); return; }
    if (!selectedWarehouse) { toast.error("اختر مستودع"); return; }
    if (!selectedCustomer) { if (!confirm("لا يوجد عميل. المتابعة؟")) return; }
    if (!canAction("sales.post")) { toast.error("غير مصرح بالترحيل"); return; }

    setIsPosting(true);
    try {
      const payload = buildPayload("posted");
      let retId = returnId, retNum = returnNumber;
      if (retId) {
        await supabase.from("sales_returns").update(payload).eq("id", retId);
        await supabase.from("sales_return_items").delete().eq("return_id", retId);
      } else {
        const { data: inv } = await supabase.from("sales_returns").insert(payload).select().single();
        if (!inv) throw new Error("فشل الإنشاء");
        retId = inv.id; retNum = inv.number?.toString() || "";
        setReturnId(retId); setReturnNumber(retNum);
      }
      const items = cart.map((item, idx) => ({
        return_id: retId!, product_id: item.product.id, quantity: item.qty,
        unit_price_yer: item.price, price_tier: item.tier, total_yer: item.price * item.qty,
        original_invoice_id: item.originalInvoiceId || null, original_line_id: item.originalLineId || null,
      }));
      await supabase.from("sales_return_items").insert(items);

      // Try direct RPC first (online), fallback to offline queue
      if (navigator.onLine) {
        const opId = crypto.randomUUID();
        const { error } = await supabase.rpc("post_return_offline", { _id: retId!, _operation_id: opId } as never);
        if (error) throw error;
      } else {
        await enqueueRpc({
          id: crypto.randomUUID(),
          name: "post_return_offline",
          args: { _id: retId!, _operation_id: crypto.randomUUID() },
        });
      }
      toast.success(`تم ترحيل المرتجع - #${retNum}`);
      printReturn(retId!, retNum!);
      resetForm();
    } catch (e: any) { toast.error(e.message); } finally { setIsPosting(false); }
  }

  function printReturn(retId: string, num: string) {
    const win = window.open("", "_blank", "width=800,height=1000");
    if (!win) return;
    win.document.write(`
      <html dir="rtl"><head><meta charset="UTF-8"><style>
        body{font-family:Arial,sans-serif;font-size:12px;padding:20px;margin:0}
        .header{display:flex;justify-content:space-between;margin-bottom:20px}
        .title{font-size:24px;font-weight:bold;color:#dc2626}
        .info{display:grid;grid-template-columns:repeat(2,1fr);gap:8px;margin-bottom:20px;font-size:11px}
        table{width:100%;border-collapse:collapse;margin-bottom:20px;font-size:11px}
        th,td{border:1px solid #ddd;padding:6px;text-align:right} th{background:#fef2f2}
        .totals{width:300px;margin-left:auto;font-size:12px}
        .totals tr td{padding:4px 8px} .totals .total-row{font-weight:bold;font-size:14px;background:#fef2f2}
        @media print{body{padding:0}button{display:none}.no-print{display:none}}
      </style></head><body onload="window.print()">
        <div class="header"><div><div class="title">إشعار مرتجع مبيعات</div><div>#${num}</div></div><div style="text-align:left">${new Date().toLocaleString("ar-SA")}</div></div>
        <div class="info">
          <div><b>العميل:</b> ${selectedCustomer?.name || "نقدي"}</div>
          <div><b>المندوب:</b> ${reps.find(r => r.id === selectedRep)?.name || "-"}</div>
          <div><b>المستودع:</b> ${warehouses.find(w => w.id === selectedWarehouse)?.name || "-"}</div>
          <div><b>التاريخ:</b> ${invoiceDate}</div>
          <div><b>السبب:</b> ${RETURN_REASONS.find(r => r.value === returnReason)?.label || returnReason}</div>
          <div><b>فاتورة أصلية:</b> ${selectedInvoice?.number || "متعددة"}</div>
        </div>
        <table><thead><tr><th>#</th><th>الصنف</th><th>الوحدة</th><th>الكمية</th><th>السعر</th><th>خصم%</th><th>خصم</th><th>الإجمالي</th></tr></thead>
        <tbody>${cart.map((item, idx) => `
          <tr><td>${idx+1}</td><td>${item.product.name}${item.note ? "<br><small>"+item.note+"</small>" : ""}</td><td>${item.unitName}</td><td>${item.qty}</td><td>${item.price.toFixed(2)}</td><td>${item.lineDiscountPct}%</td><td>${item.lineDiscountYER.toFixed(2)}</td><td>${(item.price*item.qty-item.lineDiscountYER).toFixed(2)}</td></tr>`).join("")}</tbody></table>
        <table class="totals"><tr><td>المجموع</td><td>${totals.subtotal.toFixed(2)}</td></tr>${totals.discount>0?`<tr><td>خصم</td><td>-${totals.discount.toFixed(2)}</td></tr>`:""}<tr><td>ضريبة (15%)</td><td>${totals.tax.toFixed(2)}</td></tr><tr class="total-row"><td>إجمالي المرتجع</td><td>${totals.total.toFixed(2)}</td></tr></table>
        ${notes?`<div><b>ملاحظات:</b> ${notes}</div>`:""}<script>window.onload=()=>{window.print()}</script></body></html>
    `);
    win.document.close();
  }

  function resetForm() { setCart([]); setSelectedCustomer(null); setSelectedRep(""); setSelectedInvoice(null); setInvoiceDate(new Date().toISOString().slice(0,10)); setReturnReason("defective"); setNotes(""); setReferenceNo(""); setReturnId(null); setReturnNumber(""); setStatus("draft"); }

  return (
    <AppShell>
      <div className="h-full flex flex-col">
        <header className="sticky top-0 z-10 bg-card border-b p-3 flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-3"><h1 className="font-bold text-xl text-red-600">مرتجعات المبيعات</h1>{returnNumber && <Badge variant="secondary" className="bg-red-100 text-red-700">#${returnNumber}</Badge>}{status === "posted" ? <Badge className="bg-green-100 text-green-700">مرحلة</Badge> : <Badge className="bg-yellow-100 text-yellow-700">مسودة</Badge>}</div>
          <div className="flex-1" />
          <div className="flex items-center gap-2">
            <Button variant="outline" size="sm" onClick={saveDraft} disabled={isSaving}><Save className="h-4 w-4 mr-1" /> حفظ مسودة</Button>
            <Button variant="outline" size="sm" onClick={() => printReturn(returnId!, returnNumber!)} disabled={!returnId}><Printer className="h-4 w-4 mr-1" /> طباعة</Button>
            <Button className="bg-red-600 text-white" onClick={postAndPrint} disabled={isPosting || cart.length === 0}><CheckCircle2 className="h-4 w-4 mr-1" /> ترحيل وطباعة</Button>
          </div>
        </header>
        <main className="flex-1 overflow-auto p-4">
          <div className="grid lg:grid-cols-3 gap-4">
            <div className="lg:col-span-2 space-y-4">
              <Card><CardHeader className="pb-2"><CardTitle className="text-lg">بيانات المرتجع</CardTitle></CardHeader><CardContent className="space-y-3">
                <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                  <div><Label>العميل *</Label><div className="flex gap-2"><Select value={selectedCustomer?.id || ""} onValueChange={v => setSelectedCustomer(customers.find(c => c.id === v) || null)}><SelectTrigger className="w-full"><SelectValue placeholder="اختر عميل" /></SelectTrigger><SelectContent><SelectItem value="">نقدي (بدون عميل)</SelectItem>{customers.map(c => <SelectItem key={c.id} value={c.id}>{c.name} - ${formatNumber(c.balance_yer || 0)}</SelectItem>)}</SelectContent></Select><Button variant="outline" size="icon" onClick={() => setShowCustomerDialog(true)}><UserPlus className="h-4 w-4" /></Button></div></div>
                  <div><Label>المندوب</Label><Select value={selectedRep} onValueChange={setSelectedRep}><SelectTrigger><SelectValue placeholder="اختر" /></SelectTrigger><SelectContent><SelectItem value="">—</SelectItem>{reps.map(r => <SelectItem key={r.id} value={r.id}>{r.name}</SelectItem>)}</SelectContent></Select></div>
                  <div><Label>المستودع *</Label><Select value={selectedWarehouse} onValueChange={setSelectedWarehouse}><SelectTrigger><SelectValue placeholder="اختر" /></SelectTrigger><SelectContent>{warehouses.map(w => <SelectItem key={w.id} value={w.id}>{w.name}</SelectItem>)}</SelectContent></Select></div>
                  <div><Label>تاريخ المرتجع</Label><Input type="date" value={invoiceDate} onChange={e => setInvoiceDate(e.target.value)} /></div>
                  <div><Label>سبب المرتجع</Label><Select value={returnReason} onValueChange={setReturnReason}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent>{RETURN_REASONS.map(r => <SelectItem key={r.value} value={r.value}>{r.label}</SelectItem>)}</SelectContent></Select></div>
                  <div className="md:col-span-2"><Label>رقم المرجع</Label><Input value={referenceNo} onChange={e => setReferenceNo(e.target.value)} placeholder="فاتورة أصلية، سبب..." /></div>
                  <div className="md:col-span-4"><Label>ملاحظات</Label><textarea value={notes} onChange={e => setNotes(e.target.value)} rows={2} className="w-full border rounded p-2" placeholder="ملاحظات إضافية..." /></div>
                </div>
              </CardContent></Card>

              <Card><CardHeader className="flex flex-row items-center justify-between pb-2"><CardTitle className="text-lg">بنود المرتجع</CardTitle><div className="flex gap-2"><Input placeholder="بحث صنف أو فاتورة..." value={searchQuery} onChange={e => { setSearchQuery(e.target.value); setShowInvoiceSearch(selectedCustomer ? true : false); setShowProductSearch(!selectedCustomer); }} className="w-64"/><Button variant="outline" onClick={() => setShowProductSearch(true)}><Plus className="h-4 w-4 mr-1" /> إضافة صنف حر</Button>{selectedCustomer && <Button variant="outline" onClick={() => setShowInvoiceSearch(true)}><Barcode className="h-4 w-4 mr-1" /> من فاتورة</Button>}</div></CardHeader><CardContent className="p-0"><div className="overflow-x-auto"><Table><TableHeader><TableRow><TableHead className="w-10">#</TableHead><TableHead>الصنف</TableHead><TableHead className="w-24">الوحدة</TableHead><TableHead className="w-20">الكمية</TableHead><TableHead className="w-24">السعر</TableHead><TableHead className="w-20">الخصم%</TableHead><TableHead className="w-24">الخصم</TableHead><TableHead className="w-28">الإجمالي</TableHead><TableHead className="w-12"></TableHead></TableRow></TableHeader><TableBody>{cart.length === 0 ? <TableRow><TableCell colSpan={9} className="text-center py-8 text-muted-foreground">{selectedCustomer ? "اختر فاتورة أو ابحث صنف" : "اختر عميل أولاً لعرض فواتيره، أو أضف صنف حر"}</TableCell></TableRow> : cart.map((item, idx) => <TableRow key={item.id}><TableCell className="font-medium">{idx+1}</TableCell><TableCell><div className="font-medium">{item.product.name}</div>{item.originalInvoiceNumber && <div className="text-xs text-muted-foreground">من فاتورة #${item.originalInvoiceNumber}</div>}{item.note && <div className="text-xs text-muted-foreground">{item.note}</div>}</TableCell><TableCell>{item.unitName}</TableCell><TableCell><Input type="number" min="1" step="1" value={item.qty} onChange={e => { const n = Number(e.target.value) || 1; updateLine(item.id, { qty: n }); }} className="w-full text-center"/></TableCell><TableCell><Input type="number" step="0.01" value={item.price} onChange={e => { const n = Number(e.target.value) || 0; updateLine(item.id, { price: n }); }} className="w-full text-center"/></TableCell><TableCell><Input type="number" min="0" max="100" step="0.1" value={item.lineDiscountPct} onChange={e => { const n = Number(e.target.value) || 0; updateLine(item.id, { lineDiscountPct: n }); }} className="w-full text-center"/></TableCell><TableCell className="font-medium text-green-600">{item.lineDiscountYER.toFixed(2)}</TableCell><TableCell className="font-bold text-primary">{(item.price*item.qty-item.lineDiscountYER).toFixed(2)}</TableCell><TableCell><Button variant="ghost" size="icon" onClick={() => removeLine(item.id)} className="text-red-600 hover:bg-red-50"><Trash2 className="h-4 w-4" /></Button></TableCell></TableRow>)}</TableBody><TableFooter><TableRow><TableCell colSpan={4} className="font-bold text-right">المجاميع</TableCell><TableCell className="font-bold">{totals.subtotal.toFixed(2)}</TableCell><TableCell></TableCell><TableCell className="font-bold text-green-600">-{totals.discount.toFixed(2)}</TableCell><TableCell className="font-bold">{totals.tax.toFixed(2)}</TableCell><TableCell className="font-bold text-xl text-primary">{totals.total.toFixed(2)}</TableCell><TableCell></TableCell></TableRow></TableFooter></Table></div></CardContent></Card>
            </div>

            <div className="space-y-4">
              <Card className="sticky top-20"><CardHeader><CardTitle className="text-lg">الإجماليات</CardTitle></CardHeader><CardContent className="space-y-3">
                <div className="flex justify-between text-sm"><span>المجموع</span><span>{totals.subtotal.toFixed(2)}</span></div>{totals.discount>0&&<div className="flex justify-between text-sm text-green-600"><span>خصم</span><span>-{totals.discount.toFixed(2)}</span></div>}<div className="flex justify-between text-sm"><span>ضريبة (15%)</span><span>{totals.tax.toFixed(2)}</span></div><Separator/><div className="flex justify-between text-xl font-bold text-red-600"><span>إجمالي المرتجع</span><span>{totals.total.toFixed(2)} ر.ي</span></div>
              </CardContent></Card>

              <Card><CardHeader><CardTitle className="text-lg">إجراءات</CardTitle></CardHeader><CardContent className="space-y-2 grid grid-cols-2 gap-2">
                <Button variant="outline" onClick={saveDraft} disabled={isSaving} className="col-span-2"><Save className="h-4 w-4 mr-1" /> حفظ مسودة</Button>
                <Button onClick={postAndPrint} disabled={isPosting || cart.length === 0} className="col-span-2 bg-red-600 text-white"><CheckCircle2 className="h-4 w-4 mr-1" /> ترحيل وطباعة</Button>
                <Button variant="outline" onClick={() => printReturn(returnId!, returnNumber!)} disabled={!returnId}><Printer className="h-4 w-4 mr-1" /> طباعة</Button>
                <Button variant="ghost" className="col-span-2 text-red-600" onClick={() => { if(cart.length && confirm("مسح الكل؟")) resetForm(); }}><Trash2 className="h-4 w-4 mr-1" /> مسح المرتجع</Button>
              </CardContent></Card>
            </div>
          </div>
        </main>
      </div>

      <Dialog open={showCustomerDialog} onOpenChange={setShowCustomerDialog}><DialogContent className="max-w-md"><DialogHeader><DialogTitle>اختر عميل</DialogTitle></DialogHeader><div className="space-y-3 p-4"><Input placeholder="بحث..." onChange={e => setSearchQuery(e.target.value)} autoFocus/><div className="max-h-64 overflow-y-auto space-y-1"><Button variant="outline" className="w-full justify-start" onClick={() => { setSelectedCustomer(null); setShowCustomerDialog(false); }}><User className="h-4 w-4 mr-2" /> نقدي</Button>{customers.filter(c => c.name.toLowerCase().includes(searchQuery.toLowerCase())).map(c => <Button key={c.id} variant="outline" className="w-full justify-start gap-3" onClick={() => { setSelectedCustomer(c); setShowCustomerDialog(false); }}><div className="flex-1 text-right"><div className="font-medium">{c.name}</div><div className="text-xs text-muted-foreground">رصيد: {formatNumber(c.balance_yer || 0)}</div></div></Button>)}</div></div></DialogContent></Dialog>

      <Dialog open={showInvoiceSearch} onOpenChange={setShowInvoiceSearch}><DialogContent className="max-w-3xl max-h-[80vh]"><DialogHeader><DialogTitle>اختر من فاتورة (${selectedCustomer?.name})</DialogTitle></DialogHeader><div className="space-y-3 p-4"><Input placeholder="بحث في الفواتير..." value={searchQuery} onChange={e => setSearchQuery(e.target.value)} autoFocus/><div className="max-h-96 overflow-y-auto space-y-2">{filteredInvoices.map(inv => <Button key={inv.id} variant="outline" className="w-full justify-start gap-3 text-start p-3" onClick={() => { setSelectedInvoice(inv); setShowInvoiceSearch(false); }}><div className="flex-1 text-start"><div className="font-medium">فاتورة #${inv.number} - ${formatNumber(inv.total_yer || 0)}</div><div className="text-xs text-muted-foreground">${new Date(inv.created_at).toLocaleString("ar-SA")} • ${inv.items?.length || 0} صنف</div></div><RotateCcw className="h-5 w-5 text-orange-600" /></Button>)}</div></div></DialogContent></Dialog>

      <Dialog open={showProductSearch} onOpenChange={setShowProductSearch}><DialogContent className="max-w-3xl max-h-[80vh]"><DialogHeader><DialogTitle>إضافة صنف حر</DialogTitle></DialogHeader><div className="space-y-3 p-4"><Input placeholder="بحث..." value={searchQuery} onChange={e => setSearchQuery(e.target.value)} autoFocus/><div className="max-h-96 overflow-y-auto grid gap-2 sm:grid-cols-2">{filteredProducts.slice(0,100).map(p => <Button key={p.id} variant="outline" className="w-full justify-start gap-3 text-start" onClick={() => { addToCart(p); setShowProductSearch(false); }}><div className="flex-1 text-start"><div className="font-medium">{p.name}</div><div className="text-xs text-muted-foreground">{p.code} • ${p.price.toFixed(2)}</div></div><Badge variant="secondary">{PRICE_TIER_LABELS.retail}</Badge></Button>)}</div></div></DialogContent></Dialog>
    </AppShell>
  );
}
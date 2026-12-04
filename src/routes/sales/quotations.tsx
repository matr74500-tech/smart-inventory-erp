import { useState, useEffect, useMemo, useCallback } from "react";
import { createFileRoute } from "@tanstack/react-router";
import {
  Search, ShoppingCart, Plus, Minus, Trash2, Printer, CheckCircle2, AlertTriangle,
  UserPlus, Contact, CreditCard, Wallet, RotateCcw, Save, FileText, Mail, Copy,
  Eye, Download, ChevronLeft, ChevronRight, Loader2, Calendar, Truck, User,
  DollarSign, Tag, Package, Receipt, ArrowLeftRight, Clock, MoreHorizontal,
  Zap, Calculator, MessageSquare, RefreshCw, Send, X, Edit, Check, Flag,
} from "lucide-react";
import { toast } from "sonner";
import { AppShell } from "@/components/AppShell";
import { useInventory, type Product } from "@/hooks/use-inventory";
import { useAuth } from "@/lib/auth";
import { findByCode, PRICE_TIERS, type PriceKey } from "@/lib/inventory-utils";
import { supabase } from "@/integrations/supabase/client";
import type { Tables } from "@/integrations/supabase/types";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle, CardFooter } from "@/components/ui/card";
import { Separator } from "@/components/ui/separator";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell, TableFooter } from "@/components/ui/table";
import { cn } from "@/lib/utils";
import { formatCurrency, formatNumber } from "@/lib/arabic";

export const Route = createFileRoute("/sales/quotations")({
  head: () => ({
    meta: [
      { title: "عروض الأسعار | نظام المخزون الذكي" },
      { name: "description", content: "إنشاء وإدارة عروض الأسعار الاحترافية" },
    ],
  }),
  component: SalesQuotationsPage,
});

type Customer = Tables<"customers">;
type SalesRep = Tables<"sales_representatives">;
type Warehouse = Tables<"warehouses">;
type Quotation = Tables<"quotations"> & { items?: Tables<"quotation_items">[] };

type QuoteItem = {
  id: string;
  product: Product;
  qty: number;
  price: number;
  tier: PriceKey;
  warehouseId: string;
  unitName: string;
  lineDiscountPct: number;
  lineDiscountYER: number;
  note: string;
};

const PRICE_TIER_LABELS: Record<PriceKey, string> = {
  retail: "تجزئة", wholesale: "جملة", half: "نصف جملة", bulk: "كمية", special: "خاص",
};

const QUOTE_STATUSES = [
  { value: "draft", label: "مسودة", color: "bg-yellow-100 text-yellow-700" },
  { value: "sent", label: "مرسل", color: "bg-blue-100 text-blue-700" },
  { value: "accepted", label: "مقبول", color: "bg-green-100 text-green-700" },
  { value: "rejected", label: "مرفوض", color: "bg-red-100 text-red-700" },
  { value: "expired", label: "منتهي", color: "bg-gray-100 text-gray-700" },
  { value: "converted", label: "محول لفاتورة", color: "bg-purple-100 text-purple-700" },
] as const;

function SalesQuotationsPage() {
  const { canAction, canField, user } = useAuth();
  const { products: inventoryProducts } = useInventory();
  const [products, setProducts] = useState<Product[]>([]);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [reps, setReps] = useState<SalesRep[]>([]);
  const [warehouses, setWarehouses] = useState<Warehouse[]>([]);
  const [quotations, setQuotations] = useState<Quotation[]>([]);
  const [cart, setCart] = useState<QuoteItem[]>([]);
  const [selectedCustomer, setSelectedCustomer] = useState<Customer | null>(null);
  const [selectedRep, setSelectedRep] = useState<string>("");
  const [selectedWarehouse, setSelectedWarehouse] = useState<string>("");
  const [quotationDate, setQuotationDate] = useState(new Date().toISOString().slice(0, 10));
  const [validUntil, setValidUntil] = useState(new Date(Date.now() + 30*24*60*60*1000).toISOString().slice(0, 10));
  const [notes, setNotes] = useState("");
  const [terms, setTerms] = useState("");
  const [searchQuery, setSearchQuery] = useState("");
  const [showProductSearch, setShowProductSearch] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [isPosting, setIsPosting] = useState(false);
  const [status, setStatus] = useState<"draft" | "sent" | "accepted" | "rejected" | "expired" | "converted">("draft");
  const [quoteId, setQuoteId] = useState<string | null>(null);
  const [quoteNumber, setQuoteNumber] = useState<string>("");
  const [showCustomerDialog, setShowCustomerDialog] = useState(false);
  const [showQuotesList, setShowQuotesList] = useState(false);
  const [filterStatus, setFilterStatus] = useState<string>("all");

  const loadQuotations = useCallback(async () => {
    let query = supabase.from("quotations").select("*, quotation_items(*)").order("created_at", { ascending: false }).limit(100);
    if (filterStatus !== "all") query = query.eq("status", filterStatus);
    const { data } = await query;
    setQuotations(data ?? []);
  }, [filterStatus]);

  useEffect(() => { setProducts(inventoryProducts); }, [inventoryProducts]);
  useEffect(() => {
    Promise.all([
      supabase.from("customers").select("*").eq("is_active", true).order("name"),
      supabase.from("sales_representatives").select("*").eq("active", true).order("name"),
      supabase.from("warehouses").select("*").eq("is_active", true).order("name"),
    ]).then(([c, r, w]) => {
      setCustomers(c.data ?? []); setReps(r.data ?? []); setWarehouses(w.data ?? []);
      if (w.data?.[0]) setSelectedWarehouse(w.data[0].id);
    });
    loadQuotations();
  }, [loadQuotations]);

  const filteredProducts = useMemo(() => {
    if (!searchQuery.trim()) return products;
    const q = searchQuery.trim().toLowerCase();
    return products.filter(p => p.name.toLowerCase().includes(q) || p.code?.toLowerCase().includes(q) || p.barcode?.includes(q) || p.custom_barcode?.includes(q));
  }, [products, searchQuery]);

  const filteredQuotes = useMemo(() => {
    if (!searchQuery.trim()) return quotations;
    const q = searchQuery.trim().toLowerCase();
    return quotations.filter(qt => qt.number?.toString().includes(q) || qt.customer_name?.toLowerCase().includes(q));
  }, [quotations, searchQuery]);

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

  async function addToCart(product: Product) {
    if (!selectedWarehouse) { toast.error("اختر مستودع أولاً"); return; }
    const stock = product.warehouse_id === selectedWarehouse ? (product.attributes?.stock as number) || 0 : 0;
    if (stock <= 0) { toast.error("غير متوفر في المخزن المحدد"); return; }
    const existing = cart.find(i => i.product.id === product.id && i.price === product.price && i.tier === "retail");
    if (existing) {
      if (existing.qty >= stock) { toast.error("الكمية تتجاوز المخزون"); return; }
      setCart(c => c.map(i => i.id === existing.id ? { ...i, qty: i.qty + 1 } : i));
    } else {
      setCart(c => [...c, { id: crypto.randomUUID(), product, qty: 1, price: product.price, tier: "retail", warehouseId: selectedWarehouse, unitName: product.unit, lineDiscountPct: 0, lineDiscountYER: 0, note: "" }]);
    }
    setShowProductSearch(false); setSearchQuery(""); toast.success(`أضيف ${product.name}`);
  }

  function updateLine(id: string, patch: Partial<QuoteItem>) {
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

  function buildPayload(st: "draft" | "sent" | "accepted" | "rejected" | "expired" | "converted") {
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
      status: st,
      notes, terms,
      quotation_date: quotationDate, valid_until: validUntil,
      sales_rep_id: selectedRep || null,
    };
  }

  async function saveDraft() {
    if (!cart.length) { toast.error("أضف أصنافاً أولاً"); return; }
    if (!selectedWarehouse) { toast.error("اختر مستودع"); return; }
    setIsSaving(true);
    try {
      const payload = buildPayload("draft");
      if (quoteId) {
        await supabase.from("quotations").update(payload).eq("id", quoteId);
        await supabase.from("quotation_items").delete().eq("quotation_id", quoteId);
      } else {
        const { data: inv } = await supabase.from("quotations").insert(payload).select().single();
        if (!inv) throw new Error("فشل الحفظ");
        setQuoteId(inv.id); setQuoteNumber(inv.number?.toString() || "");
      }
      const items = cart.map((item, idx) => ({ quotation_id: quoteId!, product_id: item.product.id, quantity: item.qty, unit_price_yer: item.price, price_tier: item.tier, total_yer: item.price * item.qty }));
      await supabase.from("quotation_items").insert(items);
      toast.success("حُفظ كمسودة");
      loadQuotations();
    } catch (e: any) { toast.error(e.message); } finally { setIsSaving(false); }
  }

  async function sendQuote() {
    if (!quoteId) { await saveDraft(); if (!quoteId) return; }
    await supabase.from("quotations").update({ status: "sent" }).eq("id", quoteId);
    setStatus("sent"); toast.success("تم إرسال العرض"); loadQuotations();
  }

  async function convertToInvoice() {
    if (!quoteId || status !== "accepted" && status !== "sent") { toast.error("يمكن تحويل العروض المقبولة فقط"); return; }
    if (!canAction("sales.post")) { toast.error("غير مصرح"); return; }
    const { data: quote } = await supabase.from("quotations").select("*, quotation_items(*)").eq("id", quoteId).single();
    if (!quote) return;
    const invPayload = {
      customer_id: quote.customer_id, customer_name: quote.customer_name, warehouse_id: quote.warehouse_id,
      currency_code: quote.currency_code, exchange_rate_to_yer: quote.exchange_rate_to_yer,
      subtotal_yer: quote.subtotal_yer, discount_yer: quote.discount_yer, tax_yer: quote.tax_yer, total_yer: quote.total_yer,
      paid_amount: 0, payment_method: "credit", affects_drawer: false, status: "draft",
      notes: `محول من عرض #${quote.number}`, sales_rep_id: quote.sales_rep_id,
      invoice_date: new Date().toISOString().slice(0, 10), due_date: null,
    };
    const { data: inv } = await supabase.from("sales_invoices").insert(invPayload).select().single();
    if (!inv) return;
    const items = (quote.items || []).map((item: any) => ({ invoice_id: inv.id, product_id: item.product_id, quantity: item.quantity, unit_price_yer: item.unit_price_yer, price_tier: item.price_tier, total_yer: item.total_yer }));
    await supabase.from("sales_items").insert(items);
    await supabase.from("quotations").update({ status: "converted" }).eq("id", quoteId);
    toast.success(`تم إنشاء فاتورة #${inv.number} من العرض`); loadQuotations();
  }

  async function changeStatus(newStatus: typeof status) {
    if (!quoteId) return;
    await supabase.from("quotations").update({ status: newStatus }).eq("id", quoteId);
    setStatus(newStatus); toast.success(`تم تحديث الحالة إلى ${QUOTE_STATUSES.find(s => s.value === newStatus)?.label}`); loadQuotations();
  }

  function printQuote() {
    if (!quoteId) return;
    const win = window.open("", "_blank", "width=800,height=1000");
    if (!win) return;
    win.document.write(`
      <html dir="rtl"><head><meta charset="UTF-8"><style>
        body{font-family:Arial,sans-serif;font-size:12px;padding:20px;margin:0}
        .header{display:flex;justify-content:space-between;margin-bottom:20px}
        .title{font-size:24px;font-weight:bold;color:#7c3aed}
        .info{display:grid;grid-template-columns:repeat(2,1fr);gap:8px;margin-bottom:20px;font-size:11px}
        table{width:100%;border-collapse:collapse;margin-bottom:20px;font-size:11px}
        th,td{border:1px solid #ddd;padding:6px;text-align:right} th{background:#f5f3ff}
        .totals{width:300px;margin-left:auto;font-size:12px}
        .totals tr td{padding:4px 8px} .totals .total-row{font-weight:bold;font-size:14px;background:#f5f3ff}
        @media print{body{padding:0}button{display:none}.no-print{display:none}}
      </style></head><body onload="window.print()">
        <div class="header"><div><div class="title">عرض أسعار</div><div>#${quoteNumber}</div></div><div style="text-align:left">${new Date().toLocaleString("ar-SA")}</div></div>
        <div class="info">
          <div><b>العميل:</b> ${selectedCustomer?.name || "نقدي"}</div>
          <div><b>المندوب:</b> ${reps.find(r => r.id === selectedRep)?.name || "-"}</div>
          <div><b>المستودع:</b> ${warehouses.find(w => w.id === selectedWarehouse)?.name || "-"}</div>
          <div><b>تاريخ العرض:</b> ${quotationDate}</div>
          <div><b>صالح حتى:</b> ${validUntil}</div>
          <div><b>الحالة:</b> ${QUOTE_STATUSES.find(s => s.value === status)?.label || status}</div>
        </div>
        <table><thead><tr><th>#</th><th>الصنف</th><th>الوحدة</th><th>الكمية</th><th>السعر</th><th>خصم%</th><th>خصم</th><th>الإجمالي</th></tr></thead>
        <tbody>${cart.map((item, idx) => `
          <tr><td>${idx+1}</td><td>${item.product.name}${item.note ? "<br><small>"+item.note+"</small>" : ""}</td><td>${item.unitName}</td><td>${item.qty}</td><td>${item.price.toFixed(2)}</td><td>${item.lineDiscountPct}%</td><td>${item.lineDiscountYER.toFixed(2)}</td><td>${(item.price*item.qty-item.lineDiscountYER).toFixed(2)}</td></tr>`).join("")}</tbody></table>
        <table class="totals"><tr><td>المجموع</td><td>${totals.subtotal.toFixed(2)}</td></tr>${totals.discount>0?`<tr><td>خصم</td><td>-${totals.discount.toFixed(2)}</td></tr>`:""}<tr><td>ضريبة (15%)</td><td>${totals.tax.toFixed(2)}</td></tr><tr class="total-row"><td>الإجمالي</td><td>${totals.total.toFixed(2)}</td></tr></table>
        ${terms?`<div><b>الشروط:</b> ${terms}</div>`:""}${notes?`<div><b>ملاحظات:</b> ${notes}</div>`:""}<script>window.onload=()=>{window.print()}</script></body></html>
    `);
    win.document.close();
  }

  function duplicateQuote() { if (!quoteId) { toast.error("لا يوجد عرض للنسخ"); return; } setQuoteId(null); setQuoteNumber(""); setStatus("draft"); toast.success("جاهز لحفظ نسخة جديدة"); }

  function resetForm() { setCart([]); setSelectedCustomer(null); setSelectedRep(""); setQuotationDate(new Date().toISOString().slice(0,10)); setValidUntil(new Date(Date.now() + 30*24*60*60*1000).toISOString().slice(0, 10)); setNotes(""); setTerms(""); setQuoteId(null); setQuoteNumber(""); setStatus("draft"); }

  const statusConfig = QUOTE_STATUSES.find(s => s.value === status) || QUOTE_STATUSES[0];

  return (
    <AppShell>
      <div className="h-full flex flex-col">
        <header className="sticky top-0 z-10 bg-card border-b p-3 flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-3"><h1 className="font-bold text-xl text-purple-600">عروض الأسعار</h1>{quoteNumber && <> <Badge variant="secondary">#${quoteNumber}</Badge> </>}<Badge className={statusConfig.color}>{statusConfig.label}</Badge></div>
          <div className="flex-1" />
          <div className="flex items-center gap-2">
            <Button variant="outline" size="sm" onClick={saveDraft} disabled={isSaving}><Save className="h-4 w-4 mr-1" /> حفظ مسودة</Button>
            <Button variant="outline" size="sm" onClick={printQuote} disabled={!quoteId}><Printer className="h-4 w-4 mr-1" /> طباعة</Button>
            <Button variant="outline" size="sm" onClick={sendQuote} disabled={!quoteId || status !== "draft"}><Send className="h-4 w-4 mr-1" /> إرسال</Button>
            <Button variant="outline" size="sm" onClick={duplicateQuote} disabled={!quoteId}><Copy className="h-4 w-4 mr-1" /> نسخة</Button>
            <Button className="bg-purple-600 text-white" onClick={saveDraft} disabled={isSaving}><CheckCircle2 className="h-4 w-4 mr-1" /> حفظ</Button>
          </div>
        </header>
        <main className="flex-1 overflow-auto p-4">
          <div className="grid lg:grid-cols-3 gap-4">
            <div className="lg:col-span-2 space-y-4">
              <Card><CardHeader className="pb-2"><CardTitle className="text-lg">بيانات العرض</CardTitle></CardHeader><CardContent className="space-y-3">
                <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                  <div><Label>العميل</Label><div className="flex gap-2"><Select value={selectedCustomer?.id || ""} onValueChange={v => setSelectedCustomer(customers.find(c => c.id === v) || null)}><SelectTrigger className="w-full"><SelectValue placeholder="اختر عميل" /></SelectTrigger><SelectContent><SelectItem value="">نقدي</SelectItem>{customers.map(c => <SelectItem key={c.id} value={c.id}>{c.name} - ${formatNumber(c.balance_yer || 0)}</SelectItem>)}</SelectContent></Select><Button variant="outline" size="icon" onClick={() => setShowCustomerDialog(true)}><UserPlus className="h-4 w-4" /></Button></div></div>
                  <div><Label>المندوب</Label><Select value={selectedRep} onValueChange={setSelectedRep}><SelectTrigger><SelectValue placeholder="اختر" /></SelectTrigger><SelectContent><SelectItem value="">—</SelectItem>{reps.map(r => <SelectItem key={r.id} value={r.id}>{r.name}</SelectItem>)}</SelectContent></Select></div>
                  <div><Label>المستودع</Label><Select value={selectedWarehouse} onValueChange={setSelectedWarehouse}><SelectTrigger><SelectValue placeholder="اختر" /></SelectTrigger><SelectContent>{warehouses.map(w => <SelectItem key={w.id} value={w.id}>{w.name}</SelectItem>)}</SelectContent></Select></div>
                  <div><Label>تاريخ العرض</Label><Input type="date" value={quotationDate} onChange={e => setQuotationDate(e.target.value)} /></div>
                  <div><Label>صالح حتى</Label><Input type="date" value={validUntil} onChange={e => setValidUntil(e.target.value)} /></div>
                  <div className="md:col-span-2"><Label>الشروط والأحكام</Label><textarea value={terms} onChange={e => setTerms(e.target.value)} rows={2} className="w-full border rounded p-2" placeholder="شروط الدفع، التوصيل، الضمان..." /></div>
                  <div className="md:col-span-4"><Label>ملاحظات</Label><textarea value={notes} onChange={e => setNotes(e.target.value)} rows={2} className="w-full border rounded p-2" placeholder="ملاحظات داخلية..." /></div>
                </div>
              </CardContent></Card>

              <Card><CardHeader className="flex flex-row items-center justify-between pb-2"><CardTitle className="text-lg">بنود العرض</CardTitle><div className="flex gap-2"><Input placeholder="بحث صنف..." value={searchQuery} onChange={e => { setSearchQuery(e.target.value); setShowProductSearch(true); }} className="w-64"/><Button variant="outline" onClick={() => setShowProductSearch(true)}><Plus className="h-4 w-4 mr-1" /> إضافة صنف</Button></div></CardHeader><CardContent className="p-0"><div className="overflow-x-auto"><Table><TableHeader><TableRow><TableHead className="w-10">#</TableHead><TableHead>الصنف</TableHead><TableHead className="w-24">الوحدة</TableHead><TableHead className="w-20">الكمية</TableHead><TableHead className="w-24">السعر</TableHead><TableHead className="w-20">الخصم%</TableHead><TableHead className="w-24">الخصم</TableHead><TableHead className="w-28">الإجمالي</TableHead><TableHead className="w-12"></TableHead></TableRow></TableHeader><TableBody>{cart.length === 0 ? <TableRow><TableCell colSpan={9} className="text-center py-8 text-muted-foreground">لا توجد بنود. اضغط "إضافة صنف" أو ابحث أعلاه.</TableCell></TableRow> : cart.map((item, idx) => <TableRow key={item.id}><TableCell className="font-medium">{idx+1}</TableCell><TableCell><div className="font-medium">{item.product.name}</div>{item.note && <div className="text-xs text-muted-foreground">{item.note}</div>}</TableCell><TableCell>{item.unitName}</TableCell><TableCell><Input type="number" min="1" step="1" value={item.qty} onChange={e => { const n = Number(e.target.value) || 1; updateLine(item.id, { qty: n }); }} className="w-full text-center"/></TableCell><TableCell><Input type="number" step="0.01" value={item.price} onChange={e => { const n = Number(e.target.value) || 0; updateLine(item.id, { price: n }); }} className="w-full text-center"/></TableCell><TableCell><Input type="number" min="0" max="100" step="0.1" value={item.lineDiscountPct} onChange={e => { const n = Number(e.target.value) || 0; updateLine(item.id, { lineDiscountPct: n }); }} className="w-full text-center"/></TableCell><TableCell className="font-medium text-green-600">{item.lineDiscountYER.toFixed(2)}</TableCell><TableCell className="font-bold text-primary">{(item.price*item.qty-item.lineDiscountYER).toFixed(2)}</TableCell><TableCell><Button variant="ghost" size="icon" onClick={() => removeLine(item.id)} className="text-red-600 hover:bg-red-50"><Trash2 className="h-4 w-4" /></Button></TableCell></TableRow>)}</TableBody><TableFooter><TableRow><TableCell colSpan={4} className="font-bold text-right">المجاميع</TableCell><TableCell className="font-bold">{totals.subtotal.toFixed(2)}</TableCell><TableCell></TableCell><TableCell className="font-bold text-green-600">-{totals.discount.toFixed(2)}</TableCell><TableCell className="font-bold">{totals.tax.toFixed(2)}</TableCell><TableCell className="font-bold text-xl text-primary">{totals.total.toFixed(2)}</TableCell><TableCell></TableCell></TableRow></TableFooter></Table></div></CardContent></Card>
            </div>

            <div className="space-y-4">
              <Card className="sticky top-20"><CardHeader><CardTitle className="text-lg">الإجماليات</CardTitle></CardHeader><CardContent className="space-y-3">
                <div className="flex justify-between text-sm"><span>المجموع</span><span>{totals.subtotal.toFixed(2)}</span></div>{totals.discount>0&&<div className="flex justify-between text-sm text-green-600"><span>خصم</span><span>-{totals.discount.toFixed(2)}</span></div>}<div className="flex justify-between text-sm"><span>ضريبة (15%)</span><span>{totals.tax.toFixed(2)}</span></div><Separator/><div className="flex justify-between text-xl font-bold text-purple-600"><span>الإجمالي</span><span>{totals.total.toFixed(2)} ر.ي</span></div>
              </CardContent></Card>

              <Card><CardHeader><CardTitle className="text-lg">إجراءات</CardTitle></CardHeader><CardContent className="space-y-2 grid grid-cols-2 gap-2">
                <Button variant="outline" onClick={saveDraft} disabled={isSaving} className="col-span-2"><Save className="h-4 w-4 mr-1" /> حفظ مسودة</Button>
                <Button variant="outline" onClick={printQuote} disabled={!quoteId} className="col-span-2"><Printer className="h-4 w-4 mr-1" /> طباعة</Button>
                <Button variant="outline" onClick={sendQuote} disabled={!quoteId || status !== "draft"} className="col-span-2"><Send className="h-4 w-4 mr-1" /> إرسال للعميل</Button>
                <Button variant="outline" onClick={() => changeStatus("accepted")} disabled={!quoteId || status === "accepted"} className="col-span-2 bg-green-600 text-white"><Check className="h-4 w-4 mr-1" /> قبول</Button>
                <Button variant="outline" onClick={() => changeStatus("rejected")} disabled={!quoteId || status === "rejected"} className="col-span-2 bg-red-600 text-white"><X className="h-4 w-4 mr-1" /> رفض</Button>
                <Button variant="outline" onClick={convertToInvoice} disabled={!quoteId || !["sent","accepted"].includes(status)} className="col-span-2 bg-primary text-white"><FileText className="h-4 w-4 mr-1" /> تحويل لفاتورة</Button>
                <Button variant="ghost" className="col-span-2 text-red-600" onClick={() => { if(cart.length && confirm("مسح الكل؟")) resetForm(); }}><Trash2 className="h-4 w-4 mr-1" /> مسح العرض</Button>
              </CardContent></Card>

              <Card><CardHeader><CardTitle className="text-lg">العروض المحفوظة</CardTitle></CardHeader><CardContent className="space-y-2">
                <div className="flex gap-2 mb-2"><Select value={filterStatus} onValueChange={setFilterStatus} className="w-40"><SelectTrigger><SelectValue /></SelectTrigger><SelectContent><SelectItem value="all">الكل</SelectItem>{QUOTE_STATUSES.map(s => <SelectItem key={s.value} value={s.value}>{s.label}</SelectItem>)}</SelectContent></Select><Button variant="outline" size="sm" onClick={loadQuotations}><RefreshCw className="h-4 w-4 mr-1" /> تحديث</Button></div>
                <div className="max-h-64 overflow-y-auto space-y-1">
                  {filteredQuotes.length === 0 ? <p className="text-center text-muted-foreground py-4">لا توجد عروض</p> : filteredQuotes.map(q => <Button key={q.id} variant="outline" className="w-full justify-start gap-3 text-start p-2" onClick={() => { /* load quote */ }}><div className="flex-1 text-start"><div className="font-medium text-sm">#${q.number} - ${q.customer_name}</div><div className="text-xs text-muted-foreground">${formatNumber(q.total_yer || 0)} • ${new Date(q.created_at).toLocaleString("ar-SA")}</div></div><Badge className={QUOTE_STATUSES.find(s => s.value === q.status)?.color || "bg-gray-100 text-gray-700"}>{QUOTE_STATUSES.find(s => s.value === q.status)?.label || q.status}</Badge></Button>)}
                </div>
              </CardContent></Card>
            </div>
          </div>
        </main>
      </div>

      <Dialog open={showCustomerDialog} onOpenChange={setShowCustomerDialog}><DialogContent className="max-w-md"><DialogHeader><DialogTitle>اختر عميل</DialogTitle></DialogHeader><div className="space-y-3 p-4"><Input placeholder="بحث..." onChange={e => setSearchQuery(e.target.value)} autoFocus/><div className="max-h-64 overflow-y-auto space-y-1"><Button variant="outline" className="w-full justify-start" onClick={() => { setSelectedCustomer(null); setShowCustomerDialog(false); }}><User className="h-4 w-4 mr-2" /> نقدي</Button>{customers.filter(c => c.name.toLowerCase().includes(searchQuery.toLowerCase())).map(c => <Button key={c.id} variant="outline" className="w-full justify-start gap-3" onClick={() => { setSelectedCustomer(c); setShowCustomerDialog(false); }}><div className="flex-1 text-right"><div className="font-medium">{c.name}</div><div className="text-xs text-muted-foreground">رصيد: {formatNumber(c.balance_yer || 0)}</div></div></Button>)}</div></div></DialogContent></Dialog>

      <Dialog open={showProductSearch} onOpenChange={setShowProductSearch}><DialogContent className="max-w-3xl max-h-[80vh]"><DialogHeader><DialogTitle>اختر صنف</DialogTitle></DialogHeader><div className="space-y-3 p-4"><Input placeholder="بحث..." value={searchQuery} onChange={e => setSearchQuery(e.target.value)} autoFocus/><div className="max-h-96 overflow-y-auto grid gap-2 sm:grid-cols-2">{filteredProducts.slice(0,100).map(p => <Button key={p.id} variant="outline" className="w-full justify-start gap-3 text-start" onClick={() => { addToCart(p); setShowProductSearch(false); }}><div className="flex-1 text-start"><div className="font-medium">{p.name}</div><div className="text-xs text-muted-foreground">{p.code} • ${p.price.toFixed(2)}</div></div><Badge variant="secondary">{PRICE_TIER_LABELS.retail}</Badge></Button>)}</div></div></DialogContent></Dialog>
    </AppShell>
  );
}
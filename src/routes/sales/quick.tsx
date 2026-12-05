import { useState, useEffect, useRef, useCallback, useMemo } from "react";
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
  Barcode,
  X,
  Zap,
  Calculator,
  User,
  Tag,
  Package,
  ArrowLeftRight,
  Receipt,
  MoreHorizontal,
  Keyboard,
  Zap as ZapIcon,
  Smartphone,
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
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { cn } from "@/lib/utils";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import {
  Table,
  TableHeader,
  TableBody,
  TableRow,
  TableHead,
  TableCell,
  TableFooter,
} from "@/components/ui/table";
import { Separator } from "@/components/ui/separator";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { formatCurrency, formatNumber } from "@/lib/arabic";

export const Route = createFileRoute("/sales/quick")({
  head: () => ({
    meta: [
      { title: "بيع سريع | نظام المخزون الذكي" },
      { name: "description", content: "شاشة واحدة للبيع السريع - كاشير، باركود، دفع، طباعة" },
    ],
  }),
  component: QuickSalePage,
});

type Customer = Tables<"customers">;
type TaxCode = { id: string; code: string; name_ar: string; rate: number; account_id: string | null };

type CartItem = {
  id: string;
  product: Product;
  qty: number;
  price: number;
  tier: PriceKey;
  warehouseId: string;
  unitName: string;
  lineDiscountPct: number;
  lineDiscountYER: number;
  lineTaxYER: number;
  taxCodeId: string | null;
  note: string;
};

const PAYMENT_METHODS = [
  { id: "cash", name: "نقدي", icon: Wallet, color: "bg-green-600", text: "text-green-600" },
  { id: "card", name: "بطاقة", icon: CreditCard, color: "bg-blue-600", text: "text-blue-600" },
  { id: "wallet", name: "محفظة", icon: Smartphone, color: "bg-purple-600", text: "text-purple-600" },
  { id: "credit", name: "آجل", icon: RotateCcw, color: "bg-orange-600", text: "text-orange-600" },
] as const;

function QuickSalePage() {
  const { canAction, canField } = useAuth();
  const { products: inventoryProducts } = useInventory();
  const [products, setProducts] = useState<Product[]>([]);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [warehouses, setWarehouses] = useState<{ id: string; name: string }[]>([]);
  const [taxCodes, setTaxCodes] = useState<TaxCode[]>([]);
  const [cart, setCart] = useState<CartItem[]>([]);
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedCustomer, setSelectedCustomer] = useState<Customer | null>(null);
  const [selectedWarehouse, setSelectedWarehouse] = useState<string>("");
  const [paymentMethod, setPaymentMethod] = useState<"cash" | "card" | "wallet" | "credit">("cash");
  const [receivedAmount, setReceivedAmount] = useState(0);
  const [isPosting, setIsPosting] = useState(false);
  const [showCustomerDialog, setShowCustomerDialog] = useState(false);
  const [showProductDialog, setShowProductDialog] = useState(false);
  const [showCalculator, setShowCalculator] = useState(false);
  const [calculatorValue, setCalculatorValue] = useState("");
  const [discountMode, setDiscountMode] = useState<"percent" | "amount">("percent");
  const [invoiceDiscountPct, setInvoiceDiscountPct] = useState(0);
  const [invoiceDiscountYER, setInvoiceDiscountYER] = useState(0);
  const [notes, setNotes] = useState("");
  const [referenceNo, setReferenceNo] = useState("");
  const [heldCarts, setHeldCarts] = useState<{ id: string; cart: CartItem[]; customer: Customer | null; total: number; createdAt: string }[]>([]);
  const [showHoldDialog, setShowHoldDialog] = useState(false);
  const [highContrast, setHighContrast] = useState(false);

  const searchInputRef = useRef<HTMLInputElement>(null);
  const barcodeInputRef = useRef<HTMLInputElement>(null);
  const receivedInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setProducts(inventoryProducts);
  }, [inventoryProducts]);

  useEffect(() => {
    Promise.all([
      supabase.from("customers").select("*").eq("active", true).order("name"),
      supabase.from("warehouses").select("id,name").eq("active", true).order("name"),
      supabase.from("tax_codes").select("*").eq("is_active", true).order("code"),
    ]).then(([c, w, t]) => {
      setCustomers(c.data ?? []);
      setWarehouses(w.data ?? []);
      setTaxCodes(t.data ?? []);
      if (w.data?.[0]) setSelectedWarehouse(w.data[0].id);
    });
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (e.key === "Escape") {
        setShowCustomerDialog(false);
        setShowProductDialog(false);
        setShowCalculator(false);
        setShowHoldDialog(false);
      }
      if (e.key === "F1" || (e.ctrlKey && e.key === "k")) {
        e.preventDefault();
        setShowCustomerDialog(true);
      }
      if (e.key === "F2") {
        e.preventDefault();
        searchInputRef.current?.focus();
      }
      if (e.key === "F3") {
        e.preventDefault();
        receivedInputRef.current?.focus();
      }
      if (e.key === "F4") {
        e.preventDefault();
        setShowHoldDialog(true);
      }
      if (e.key === "F5" || (e.ctrlKey && e.key === "Enter")) {
        e.preventDefault();
        if (cart.length > 0) postSale();
      }
      if (e.key === "*") {
        e.preventDefault();
        barcodeInputRef.current?.focus();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [cart.length]);

  const defaultTaxCode = taxCodes.find(t => t.code === "VAT15") || taxCodes[0];

  const totals = useMemo(() => {
    let subtotal = 0;
    let discount = 0;
    let tax = 0;

    for (const item of cart) {
      const lineTotal = item.price * item.qty;
      const lineDiscount = item.lineDiscountYER;
      const lineTaxable = lineTotal - lineDiscount;
      const lineTax = item.lineTaxYER;
      
      subtotal += lineTotal;
      discount += lineDiscount;
      tax += lineTax;
    }

    const invoiceDiscount = invoiceDiscountYER;
    const afterInvoiceDiscount = subtotal - discount - invoiceDiscount;
    
    return { subtotal, discount, invoiceDiscount, afterInvoiceDiscount, tax, total: afterInvoiceDiscount + tax };
  }, [cart, invoiceDiscountYER]);

  const change = receivedAmount - totals.total;

  function addToCart(product: Product, quantity = 1, priceOverride?: number) {
    if (!selectedWarehouse) {
      toast.error("اختر مستودع أولاً");
      return;
    }
    const stock = product.warehouse_id === selectedWarehouse ? (product.attributes?.stock as number) || 0 : 0;
    if (stock <= 0) {
      toast.error(`غير متوفر في المخزن المحدد: ${product.name}`);
      return;
    }
    const tier: PriceKey = "retail";
    const price = priceOverride ?? product.price;
    const existingIndex = cart.findIndex((i) => i.product.id === product.id && i.price === price && i.tier === tier);
    if (existingIndex >= 0) {
      const newQty = cart[existingIndex].qty + quantity;
      if (newQty > stock) {
        toast.error("الكمية تتجاوز المخزون");
        return;
      }
      setCart((c) => c.map((item, idx) => idx === existingIndex ? { ...item, qty: newQty } : item));
    } else {
      setCart((c) => [...c, {
        id: crypto.randomUUID(),
        product,
        qty: quantity,
        price,
        tier,
        warehouseId: selectedWarehouse,
        unitName: product.unit,
        lineDiscountPct: 0,
        lineDiscountYER: 0,
        lineTaxYER: Math.round(price * quantity * (defaultTaxCode?.rate || 15) / 100 * 100) / 100,
        taxCodeId: defaultTaxCode?.id || null,
        note: "",
      }]);
    }
    toast.success(`${product.name} × ${quantity}`);
  }

  function updateLine(id: string, patch: Partial<CartItem>) {
    setCart((c) => c.map((item) => {
      if (item.id !== id) return item;
      const updated = { ...item, ...patch };
      if (patch.qty !== undefined || patch.price !== undefined || patch.lineDiscountPct !== undefined) {
        const lineTotal = updated.price * updated.qty;
        const discountPct = updated.lineDiscountPct ?? 0;
        const discountYER = Math.round((lineTotal * discountPct) / 100 * 100) / 100;
        const taxable = lineTotal - discountYER;
        const taxRate = taxCodes.find(t => t.id === updated.taxCodeId)?.rate || 15;
        const taxYER = Math.round(taxable * taxRate / 100 * 100) / 100;
        return { ...updated, lineDiscountYER: discountYER, lineTaxYER: taxYER };
      }
      return updated;
    }));
  }

  function updateQty(id: string, delta: number) {
    setCart((c) => c.map((item) => {
      if (item.id !== id) return item;
      const newQty = Math.max(1, item.qty + delta);
      const stock = item.product.warehouse_id === selectedWarehouse ? (item.product.attributes?.stock as number) || 0 : 0;
      if (newQty > stock) {
        toast.error("يتجاوز المخزون");
        return item;
      }
      return { ...item, qty: newQty };
    }));
  }

  function removeItem(id: string) {
    setCart((c) => c.filter((i) => i.id !== id));
  }

  function clearAll() {
    if (cart.length && confirm("مسح السلة بالكامل؟")) {
      setCart([]);
      setReceivedAmount(0);
      setSelectedCustomer(null);
      setInvoiceDiscountPct(0);
      setInvoiceDiscountYER(0);
      setNotes("");
      setReferenceNo("");
    }
  }

  async function postSale() {
    if (cart.length === 0) { toast.error("السلة فارغة"); return; }
    if (!selectedWarehouse) { toast.error("اختر مستودع"); return; }
    if (paymentMethod !== "credit" && receivedAmount < totals.total) { toast.error("المبلغ المستلم أقل من الإجمالي"); return; }
    if (!canAction("sales.post")) { toast.error("غير مصرح بالترحيل"); return; }

    setIsPosting(true);
    try {
      const invoiceNumber = Date.now().toString().slice(-8);
      const { error: invError } = await supabase.from("sales_invoices").insert({
        number: parseInt(invoiceNumber),
        customer_id: selectedCustomer?.id ?? null,
        customer_name: selectedCustomer?.name ?? "نقدي",
        warehouse_id: selectedWarehouse,
        currency_code: "YER",
        exchange_rate_to_yer: 1,
        subtotal_yer: totals.subtotal,
        discount_yer: totals.discount + totals.invoiceDiscount,
        tax_yer: totals.tax,
        total_yer: totals.total,
        paid_amount: paymentMethod === "credit" ? 0 : totals.total,
        payment_method: paymentMethod,
        affects_drawer: paymentMethod !== "credit",
        status: "posted",
        notes: notes || `بيع سريع - ${paymentMethod}`,
        reference_no: referenceNo,
      });
      if (invError) throw invError;

      const { data: invoice } = await supabase.from("sales_invoices").select("id").eq("number", parseInt(invoiceNumber)).single();
      if (!invoice) throw new Error("فشل إنشاء الفاتورة");

      const items = cart.map((item, idx) => ({
        invoice_id: invoice.id,
        product_id: item.product.id,
        quantity: item.qty,
        unit_price_yer: item.price,
        price_tier: item.tier,
        total_yer: item.price * item.qty,
      }));
      await supabase.from("sales_items").insert(items);

      // Try direct RPC first (online), fallback to offline queue
      if (navigator.onLine) {
        const opId = crypto.randomUUID();
        const { error } = await supabase.rpc("post_sale_offline", { _id: invoice.id, _operation_id: opId } as never);
        if (error) throw error;
      } else {
        await enqueueRpc({
          id: crypto.randomUUID(),
          name: "post_sale_offline",
          args: { _id: invoice.id, _operation_id: crypto.randomUUID() },
        });
      }

      printReceipt(invoice.id, invoiceNumber);
      toast.success(`تم البيع السريع #${invoiceNumber}`);
      clearAll();
    } catch (e: any) {
      toast.error(e.message);
    } finally {
      setIsPosting(false);
    }
  }

  function printReceipt(invId: string, num: string) {
    const win = window.open("", "_blank", "width=320,height=600");
    if (!win) return;
    win.document.write(`
      <html dir="rtl"><head><meta charset="UTF-8"><style>
        body{font-family:monospace,Arial;font-size:11px;padding:8px;margin:0}
        .c{text-align:center}.b{font-weight:bold}.r{text-align:right}.l{text-align:left}
        .flex{display:flex;justify-content:space-between;margin:2px 0}
        hr{border:none;border-top:1px dashed #000;margin:4px 0}
        .totals{font-size:12px}
        @media print{body{margin:0;padding:4px}}
      </style></head><body onload="window.print();setTimeout(()=>window.close(),500)">
        <div class="c b">فاتورة بيع سريع</div>
        <div class="c">#${num}</div>
        <div class="c">${new Date().toLocaleString("ar-SA")}</div>
        <div class="c">${selectedCustomer?.name || "نقدي"}</div>
        <hr>
        ${cart.map((i) => `
          <div class="flex"><span>${i.product.name} × ${i.qty}</span><span>${(i.price * i.qty).toFixed(2)}</span></div>
          ${i.lineDiscountYER > 0 ? `<div class="flex"><span>  خصم ${i.lineDiscountPct}%</span><span>-${i.lineDiscountYER.toFixed(2)}</span></div>` : ""}
        `).join("")}
        <hr>
        <div class="flex"><span>المجموع</span><span>{totals.subtotal.toFixed(2)}</span></div>
        ${totals.discount > 0 ? `<div class="flex text-green-600"><span>خصم سطور</span><span>-{totals.discount.toFixed(2)}</span></div>` : ""}
        ${totals.invoiceDiscount > 0 ? `<div class="flex text-green-600"><span>خصم فاتورة</span><span>-{totals.invoiceDiscount.toFixed(2)}</span></div>` : ""}
        <div class="flex"><span>ضريبة</span><span>{totals.tax.toFixed(2)}</span></div>
        <div class="flex b totals"><span>الإجمالي</span><span>{totals.total.toFixed(2)}</span></div>
        <hr>
        <div class="flex"><span>${paymentMethod === "cash" ? "نقدي" : paymentMethod === "card" ? "بطاقة" : paymentMethod === "wallet" ? "محفظة" : "آجل"}</span><span>${paymentMethod === "credit" ? "0" : totals.total.toFixed(2)}</span></div>
        ${paymentMethod === "cash" ? `<div class="flex"><span>المستلم</span><span>${receivedAmount.toFixed(2)}</span></div><div class="flex b"><span>الباقي</span><span>${change.toFixed(2)}</span></div>` : ""}
        ${notes ? `<div class="c text-xs">${notes}</div>` : ""}
        <hr><div class="c">شكراً لتعاملكم</div>
      </body></html>
    `);
    win.document.close();
  }

  function handleBarcode(e: React.KeyboardEvent) {
    if (e.key === "Enter") {
      const code = e.currentTarget.value.trim();
      if (!code) return;
      const product = findByCode(products, code);
      if (product) addToCart(product);
      else toast.error("غير موجود");
      e.currentTarget.value = "";
    }
  }

  function holdCart() {
    if (!cart.length) return;
    const id = crypto.randomUUID();
    setHeldCarts(prev => [...prev, {
      id, cart: [...cart], customer: selectedCustomer, total: totals.total, createdAt: new Date().toISOString()
    }]);
    clearAll();
    toast.success("تم تعليق الفاتورة");
  }

  function restoreHeld(id: string) {
    const held = heldCarts.find(h => h.id === id);
    if (!held) return;
    setCart(held.cart);
    setSelectedCustomer(held.customer);
    setHeldCarts(prev => prev.filter(h => h.id !== id));
    toast.success("تم استرجاع الفاتورة المعلقة");
  }

  function deleteHeld(id: string) {
    setHeldCarts(prev => prev.filter(h => h.id !== id));
  }

  function addCalculatorValue(val: string) {
    setCalculatorValue(prev => prev + val);
  }

  function applyCalculator() {
    if (!calculatorValue) return;
    const val = parseFloat(calculatorValue);
    if (isNaN(val)) return;
    if (paymentMethod === "cash") {
      setReceivedAmount(val);
    } else if (discountMode === "percent") {
      setInvoiceDiscountPct(val);
      const discount = Math.round(totals.afterInvoiceDiscount * val / 100 * 100) / 100;
      setInvoiceDiscountYER(discount);
    } else {
      setInvoiceDiscountYER(val);
      const pct = totals.afterInvoiceDiscount > 0 ? Math.round(val / totals.afterInvoiceDiscount * 100 * 100) / 100 : 0;
      setInvoiceDiscountPct(pct);
    }
    setCalculatorValue("");
    setShowCalculator(false);
  }

  return (
    <AppShell>
      <div className={cn("h-full flex flex-col", highContrast && "contrast-125")}>
        <header className="sticky top-0 z-10 bg-card border-b p-3 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-3">
            <ZapIcon className="h-6 w-6 text-yellow-500" />
            <h1 className="font-bold text-xl">بيع سريع</h1>
            <Badge variant="secondary">F1:عميل F2:بحث F3:دفع F4:تعليق F5:ترحيل *:باركود</Badge>
          </div>
          <div className="flex items-center gap-2">
            <Select value={selectedWarehouse} onValueChange={setSelectedWarehouse} className="w-48">
              <SelectTrigger><SelectValue placeholder="مستودع" /></SelectTrigger>
              <SelectContent>
                {products.map(p => p.warehouse_id && <SelectItem key={p.warehouse_id} value={p.warehouse_id}>{p.warehouse_id}</SelectItem>)}
              </SelectContent>
            </Select>
            <Button variant="ghost" size="icon" onClick={() => setHighContrast(!highContrast)} title="تباين عالي">
              <Calculator className="h-5 w-5" />
            </Button>
          </div>
        </header>

        <main className="flex-1 flex overflow-hidden">
          {/* Left Panel: Products + Cart (60%) */}
          <div className="w-full md:w-2/3 border-r flex flex-col">
            {/* Product Search Bar */}
            <div className="p-3 border-b flex flex-wrap gap-2">
              <div className="flex-1 min-w-[200px] relative">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                <Input ref={searchInputRef} placeholder="بحث اسم/كود/باركود (F2)..." value={searchQuery} onChange={(e) => setSearchQuery(e.target.value)} className="pl-10" onKeyDown={handleBarcode} />
              </div>
              <div className="relative w-48 min-w-[150px]">
                <Barcode className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                <Input ref={barcodeInputRef} placeholder="مسح باركود (*)..." onKeyDown={handleBarcode} className="pl-10" />
              </div>
              <Button variant="outline" onClick={() => setShowProductDialog(true)} className="whitespace-nowrap">
                <Plus className="h-4 w-4 mr-1" /> صنف
              </Button>
              <Button variant="outline" onClick={() => setShowCustomerDialog(true)} className="whitespace-nowrap">
                <UserPlus className="h-4 w-4 mr-1" /> عميل
              </Button>
            </div>

            {/* Products Grid / Cart Items */}
            <div className="flex-1 overflow-y-auto p-3">
              {cart.length === 0 ? (
                <div className="flex flex-col items-center justify-center h-full text-muted-foreground">
                  <ShoppingCart className="h-16 w-16 mb-4 opacity-30" />
                  <p className="text-lg">سلة فارغة</p>
                  <p className="text-sm">ابحث، امسح باركود، أو اضغط F1 لاختيار عميل</p>
                </div>
              ) : (
                <div className="space-y-2 max-h-80 overflow-y-auto">
                  {cart.map((item) => (
                    <div key={item.id} className="flex items-center gap-2 p-2 bg-card border rounded hover:bg-accent/50 transition-colors">
                      <Button variant="ghost" size="icon" onClick={() => updateQty(item.id, -1)} className="h-8 w-8" aria-label="نقص"><Minus className="h-4 w-4" /></Button>
                      <span className="w-10 text-center font-bold text-lg">{item.qty}</span>
                      <Button variant="ghost" size="icon" onClick={() => updateQty(item.id, 1)} className="h-8 w-8" aria-label="زيادة"><Plus className="h-4 w-4" /></Button>
                      <div className="flex-1 min-w-0">
                        <div className="font-medium truncate">{item.product.name}</div>
                        <div className="flex items-center gap-2 text-xs text-muted-foreground">
                          <Badge variant="secondary">{PRICE_TIERS[item.tier]?.label || item.tier}</Badge>
                          <span>{item.price.toFixed(2)} ر.ي</span>
                          {item.lineDiscountPct > 0 && <Badge variant="outline" className="text-green-600 border-green-600">خصم {item.lineDiscountPct}%</Badge>}
                          {item.taxCodeId && <Badge variant="outline">{taxCodes.find(t => t.id === item.taxCodeId)?.code || "ضريبة"}</Badge>}
                        </div>
                      </div>
                      <div className="text-right">
                        <div className="font-bold text-lg">{(item.price * item.qty - item.lineDiscountYER + item.lineTaxYER).toFixed(2)}</div>
                        <Button variant="ghost" size="icon" onClick={() => removeItem(item.id)} className="h-6 w-6 text-red-600" aria-label="حذف"><X className="h-3 w-3" /></Button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Right Panel: Invoice & Payment (40%) */}
          <div className="md:w-1/3 flex flex-col min-w-0 bg-card/50">
            {/* Invoice Summary Header */}
            <div className="p-3 border-b sticky top-0 bg-card/95 backdrop-blur z-10">
              <Card className="p-3">
                <div className="space-y-3 text-sm">
                  <div className="flex justify-between"><span>المجموع</span><span>{totals.subtotal.toFixed(2)}</span></div>
                  {totals.discount > 0 && <div className="flex justify-between text-green-600"><span>خصم سطور</span><span>-{totals.discount.toFixed(2)}</span></div>}
                  {totals.invoiceDiscount > 0 && <div className="flex justify-between text-green-600"><span>خصم فاتورة</span><span>-{totals.invoiceDiscount.toFixed(2)}</span></div>}
                  <div className="flex justify-between"><span>ضريبة</span><span>{totals.tax.toFixed(2)}</span></div>
                  <Separator />
                  <div className="flex justify-between text-xl font-bold text-primary"><span>الإجمالي</span><span>{totals.total.toFixed(2)}</span></div>
                </div>
              </Card>
            </div>

            {/* Payment Section */}
            <div className="flex-1 p-3 space-y-3 overflow-y-auto">
              <Label>طريقة الدفع</Label>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {PAYMENT_METHODS.map((m) => (
                  <Button key={m.id} variant={paymentMethod === m.id ? "default" : "outline"} className={cn("h-16 flex flex-col items-center gap-1", paymentMethod === m.id && m.color)} onClick={() => setPaymentMethod(m.id as any)}>
                    <m.icon className="h-6 w-6" /><span className="text-sm">{m.name}</span>
                  </Button>
                ))}
              </div>

              {paymentMethod !== "credit" && (
                <div className="space-y-2 p-3 bg-accent/50 rounded-lg">
                  <Label>المبلغ المستلم (F3)</Label>
                  <Input ref={receivedInputRef} type="number" step="0.1" value={receivedAmount} onChange={(e) => setReceivedAmount(Number(e.target.value) || 0)} className="text-3xl text-center font-bold" placeholder="0.00" autoComplete="off" />
                  <div className={cn("text-center text-xl font-bold", change >= 0 ? "text-green-600" : "text-red-600")}>الباقي: {change.toFixed(2)}</div>
                </div>
              )}

              {paymentMethod === "credit" && (
                <div className="p-3 bg-orange-50 border border-orange-200 rounded-lg text-center">
                  <p className="text-sm text-orange-700">بيع آجل - سيتم إضافة المبلغ لرصيد العميل</p>
                  {selectedCustomer ? <p className="text-xs text-orange-600 mt-1">العميل: {selectedCustomer.name}</p> : <p className="text-xs text-orange-600 mt-1">⚠ لا يوجد عميل محدد!</p>}
                </div>
              )}

              {/* Action Buttons */}
              <div className="space-y-2">
                <Button className="w-full h-14 text-lg font-bold" onClick={postSale} disabled={isPosting || cart.length === 0 || (paymentMethod !== "credit" && receivedAmount < totals.total)} style={{ background: paymentMethod === "credit" ? "#ea580c" : "#22c55e" }}>
                  {isPosting ? "جاري الترحيل..." : paymentMethod === "credit" ? "بيع آجل (F5)" : "إتمام البيع (F5)"}
                </Button>

                <Button variant="outline" className="w-full" onClick={holdCart} disabled={cart.length === 0}>
                  <ArrowLeftRight className="h-4 w-4 mr-1" /> تعليق (F4)
                </Button>

                <Button variant="outline" className="w-full" onClick={() => setShowHoldDialog(true)} disabled={heldCarts.length === 0}>
                  <Receipt className="h-4 w-4 mr-1" /> معلقة ({heldCarts.length})
                </Button>

                <Button variant="ghost" className="w-full text-red-600" onClick={clearAll} disabled={cart.length === 0}>
                  <Trash2 className="h-4 w-4 mr-1" /> مسح الكل (Esc)
                </Button>
              </div>

              {/* Discount Section */}
              <div className="pt-2 border-t space-y-1">
                <Label>خصم على الفاتورة</Label>
                <div className="flex gap-2">
                  <Select value={discountMode} onValueChange={setDiscountMode} className="w-24">
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="percent">%</SelectItem>
                      <SelectItem value="amount">مبلغ</SelectItem>
                    </SelectContent>
                  </Select>
                  <Input type="number" step={discountMode === "percent" ? "0.1" : "0.01"} min="0" max={discountMode === "percent" ? 100 : totals.afterInvoiceDiscount} value={discountMode === "percent" ? invoiceDiscountPct : invoiceDiscountYER} onChange={(e) => {
                    const val = parseFloat(e.target.value) || 0;
                    if (discountMode === "percent") {
                      setInvoiceDiscountPct(val);
                      setInvoiceDiscountYER(Math.round(totals.afterInvoiceDiscount * val / 100 * 100) / 100);
                    } else {
                      setInvoiceDiscountYER(val);
                      setInvoiceDiscountPct(totals.afterInvoiceDiscount > 0 ? Math.round(val / totals.afterInvoiceDiscount * 100 * 100) / 100 : 0);
                    }
                  }} className="flex-1" />
                  <Button variant="outline" size="icon" onClick={() => { setInvoiceDiscountPct(0); setInvoiceDiscountYER(0); }} title="إزالة الخصم"><X className="h-4 w-4" /></Button>
                </div>
                {totals.invoiceDiscount > 0 && <p className="text-xs text-green-600 text-center">خصم: {totals.invoiceDiscount.toFixed(2)} ({invoiceDiscountPct}%)</p>}

                <Label>ملاحظات / رقم مرجع</Label>
                <Input value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="ملاحظات..." />
                <Input value={referenceNo} onChange={(e) => setReferenceNo(e.target.value)} placeholder="رقم مرجع (PO، عقد)..." />
              </div>

              {/* Action Buttons Row */}
              <div className="pt-2 border-t flex gap-2">
                <Button variant="outline" size="sm" onClick={() => setShowCalculator(true)} className="flex-1"><Calculator className="h-4 w-4 mr-1" /> آلة حاسبة</Button>
                <Button variant="outline" size="sm" onClick={() => { /* print preview */ }} className="flex-1"><Printer className="h-4 w-4 mr-1" /> معاينة</Button>
              </div>
            </div>
          </div>
        </main>
      </div>

      {/* Customer Dialog */}
      <Dialog open={showCustomerDialog} onOpenChange={setShowCustomerDialog}>
        <DialogContent className="max-w-md">
          <DialogHeader><DialogTitle>اختر عميل</DialogTitle><DialogDescription>أو أضف عميل جديد</DialogDescription></DialogHeader>
          <div className="space-y-3 p-4">
            <Input placeholder="بحث عميل..." onChange={(e) => setSearchQuery(e.target.value)} />
            <div className="max-h-64 overflow-y-auto space-y-1">
              <Button variant="outline" className="w-full justify-start" onClick={() => { setSelectedCustomer(null); setShowCustomerDialog(false); }}><User className="h-4 w-4 mr-2" /> نقدي (بدون عميل)</Button>
              {customers.filter(c => c.name.toLowerCase().includes(searchQuery.toLowerCase())).map(c => (
                <Button key={c.id} variant="outline" className="w-full justify-start gap-3" onClick={() => { setSelectedCustomer(c); setShowCustomerDialog(false); }}>
                  <div className="flex-1 text-right"><div className="font-medium">{c.name}</div><div className="text-xs text-muted-foreground">رصيد: {formatNumber(c.balance_yer || 0)} ر.ي</div></div>
                </Button>
              ))}
            </div>
            <DialogFooter>
              <Button variant="outline" onClick={() => setShowCustomerDialog(false)}>إلغاء</Button>
              <Button onClick={() => { /* create new */ }}>جديد</Button>
            </DialogFooter>
          </div>
        </DialogContent>
      </Dialog>

      {/* Product Dialog */}
      <Dialog open={showProductDialog} onOpenChange={setShowProductDialog}>
        <DialogContent className="max-w-3xl max-h-[80vh]">
          <DialogHeader><DialogTitle>اختر صنف</DialogTitle><DialogDescription>اكتب للبحث أو امسح باركود</DialogDescription></DialogHeader>
          <div className="space-y-3 p-4">
            <Input placeholder="بحث..." value={searchQuery} onChange={(e) => setSearchQuery(e.target.value)} autoFocus />
            <div className="max-h-96 overflow-y-auto grid gap-2 sm:grid-cols-2">
              {products.filter(p => p.name.toLowerCase().includes(searchQuery.toLowerCase())).slice(0, 50).map(p => (
                <Button key={p.id} variant="outline" className="w-full justify-start gap-3 text-start" onClick={() => { addToCart(p); setShowProductDialog(false); }}>
                  <div className="flex-1 text-start"><div className="font-medium">{p.name}</div><div className="text-xs text-muted-foreground">{p.code} • ${p.price.toFixed(2)}</div></div>
                  <Badge variant="secondary">{formatNumber((p.attributes?.stock as number) || 0)}</Badge>
                </Button>
              ))}
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* Calculator Dialog */}
      <Dialog open={showCalculator} onOpenChange={setShowCalculator}>
        <DialogContent className="max-w-sm">
          <DialogHeader><DialogTitle>آلة حاسبة</DialogTitle></DialogHeader>
          <div className="p-4 space-y-2">
            <Input value={calculatorValue} onChange={(e) => setCalculatorValue(e.target.value)} readOnly className="text-2xl text-right font-bold" />
            <div className="grid grid-cols-4 gap-2">
              {["7","8","9","⌫","4","5","6","C","1","2","3","00","0",".","=","Enter"].map((k, i) => (
                <Button key={i} className="h-12" variant={["⌫","C","=","Enter"].includes(k) ? "default" : "outline"} onClick={() => {
                  if (k === "⌫") setCalculatorValue(prev => prev.slice(0, -1));
                  else if (k === "C") setCalculatorValue("");
                  else if (k === "=" || k === "Enter") applyCalculator();
                  else addCalculatorValue(k);
                }}>{k}</Button>
              ))}
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* Held Carts Dialog */}
      <Dialog open={showHoldDialog} onOpenChange={setShowHoldDialog}>
        <DialogContent className="max-w-lg">
          <DialogHeader><DialogTitle>الفواتير المعلقة ({heldCarts.length})</DialogTitle></DialogHeader>
          <div className="p-4 space-y-2 max-h-96 overflow-y-auto">
            {heldCarts.length === 0 ? <p className="text-center text-muted-foreground py-8">لا توجد فواتير معلقة</p> : heldCarts.map(h => (
              <div key={h.id} className="flex items-center justify-between p-3 bg-card border rounded">
                <div>
                  <div className="font-medium">#{h.id.slice(0,8)}</div>
                  <div className="text-sm text-muted-foreground">{h.customer?.name || "نقدي"} • {formatNumber(h.total)} ر.ي</div>
                  <div className="text-xs text-muted-foreground">{new Date(h.createdAt).toLocaleString("ar-SA")}</div>
                </div>
                <div className="flex gap-1">
                  <Button size="sm" onClick={() => { restoreHeld(h.id); setShowHoldDialog(false); }}>استرجاع</Button>
                  <Button size="sm" variant="destructive" onClick={() => deleteHeld(h.id)}>حذف</Button>
                </div>
              </div>
            ))}
          </div>
        </DialogContent>
      </Dialog>
    </AppShell>
  );
}
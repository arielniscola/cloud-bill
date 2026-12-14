import type React from "react";
import { CalendarClock,
  Home, Users, Package, FolderTree, Tag, Layers, Warehouse, PackageSearch,
  FileText, ClipboardList, ClipboardCheck, CreditCard, Landmark, Settings,
  ArrowRightLeft, BarChart2, TrendingUp, History, BookOpen, Truck, ShoppingCart,
  Calculator, Brain, Receipt, ShoppingBag, Store, Banknote, Building2,
  Smartphone, FileEdit, BookMarked, Sliders, Crown, Repeat, Percent, Coins,
  Wallet, PieChart, ClipboardX, CloudOff, MapPin, MapPinned, Tags, PackagePlus,
} from "lucide-react";

/**
 * Fuente única del menú: la usan el Sidebar y el Navbar (barra superior).
 * Antes cada uno tenía su propia copia y el Navbar quedaba atrasado.
 */

export interface NavItem {
  name: string;
  href: string;
  icon: React.ElementType;
  featureKey?: string;  // se oculta si el plan no incluye la feature
  section?: string;     // subtítulo dentro del panel del módulo
  requiredRoles?: readonly string[]; // se oculta a los demás roles
}

/**
 * Un módulo = un icono del riel. Sin `items` el tile navega directo (Inicio,
 * Estadísticas); con `items` abre el panel.
 */
export interface NavModule {
  key: string;
  name: string;
  icon: React.ElementType;
  href: string;
  items?: NavItem[];
  moduleKey?: string;                 // enabledModules de la empresa
  featureKey?: string;
  requiredRoles?: readonly string[];
}

/**
 * Roles que ven las pantallas de back-office de ventas y los movimientos de
 * stock. Depósito (WAREHOUSE_CLERK) queda afuera: solo remitos y consulta.
 */
export const NOT_WAREHOUSE_ROLES = ["ADMIN", "SELLER", "FINANCES", "PURCHASES"] as const;

export const superAdminModules: NavModule[] = [
  {
    key: "global",
    name: "Gestión Global",
    icon: Building2,
    href: "/companies",
    items: [
      { name: "Empresas", href: "/companies", icon: Building2 },
      { name: "Usuarios", href: "/users",     icon: Users },
      { name: "Planes",   href: "/plans",     icon: Crown },
    ],
  },
];

export const navModules: NavModule[] = [
  { key: "inicio",       name: "Inicio",       icon: Home,       href: "/" },
  { key: "estadisticas", name: "Estadísticas", icon: TrendingUp, href: "/dashboard" },

  {
    key: "ventas",
    name: "Ventas",
    icon: Store,
    href: "/invoices",
    moduleKey: "ventas",
    requiredRoles: ["ADMIN", "SELLER", "WAREHOUSE_CLERK", "FINANCES"] as const,
    items: [
      { name: "Órdenes de Pedido", href: "/orden-pedidos",      icon: ShoppingBag },
      { name: "Ventas pendientes", href: "/ventas-pendientes",  icon: CloudOff, requiredRoles: NOT_WAREHOUSE_ROLES },
      { name: "Presupuestos",      href: "/budgets",            icon: Calculator },
      { name: "Facturas",          href: "/invoices",           icon: FileText },
      // Abonos ocultos por ahora (2026-12-14): código y datos se conservan.
      // { name: "Abonos",            href: "/recurring-invoices", icon: Repeat, requiredRoles: NOT_WAREHOUSE_ROLES },
      { name: "Remitos",           href: "/remitos",            icon: ClipboardList },
      { name: "Recibos",           href: "/recibos",            icon: Receipt, requiredRoles: ["ADMIN", "SELLER", "FINANCES"] },
      { name: "Clientes",          href: "/customers",          icon: Users },
      { name: "Cuentas Corrientes",href: "/current-accounts",   icon: CreditCard, featureKey: "current_accounts", requiredRoles: NOT_WAREHOUSE_ROLES },
      { name: "Notas Internas",    href: "/internal-notes?entity=CUSTOMER", icon: FileEdit, requiredRoles: NOT_WAREHOUSE_ROLES },
    ],
  },

  {
    key: "compras",
    name: "Compras",
    icon: ShoppingCart,
    href: "/purchase-invoices",
    moduleKey: "compras",
    requiredRoles: ["ADMIN", "FINANCES", "PURCHASES"] as const,
    items: [
      { name: "Proveedores",       href: "/suppliers",           icon: Truck },
      { name: "Ctas. Ctes.",       href: "/supplier-accounts",   icon: CreditCard, featureKey: "supplier_accounts" },
      { name: "Facturas",          href: "/purchase-invoices",   icon: FileText },
      { name: "Remitos de Compra", href: "/purchase-remitos",    icon: PackageSearch },
      { name: "Retenciones",       href: "/purchase-retentions", icon: Percent },
      { name: "Órdenes de Pago",   href: "/orden-pagos",         icon: Banknote },
      { name: "Notas Internas",    href: "/internal-notes?entity=SUPPLIER", icon: FileEdit },
    ],
  },

  {
    key: "catalogo",
    name: "Catálogo",
    icon: Package,
    href: "/products",
    moduleKey: "catalogo",
    items: [
      { name: "Productos",             href: "/products",                icon: Package,       section: "Productos" },
      { name: "Lista de precios",      href: "/products/price-list",     icon: Tags,          section: "Productos", requiredRoles: NOT_WAREHOUSE_ROLES },
      { name: "Rubros",                href: "/rubros",                  icon: FolderTree,    section: "Productos", requiredRoles: NOT_WAREHOUSE_ROLES },
      { name: "Marcas",                href: "/brands",                  icon: Tag,           section: "Productos", requiredRoles: NOT_WAREHOUSE_ROLES },
      { name: "Categorías",            href: "/categories",              icon: Layers,        section: "Productos", requiredRoles: NOT_WAREHOUSE_ROLES },
      { name: "Campos personalizados", href: "/products/custom-fields",  icon: Sliders,       section: "Productos", requiredRoles: ["ADMIN"] },
      { name: "Inventario",            href: "/stock",                   icon: PackageSearch, section: "Stock" },
      { name: "Movimientos",           href: "/stock/movements",         icon: BarChart2,     section: "Stock", requiredRoles: NOT_WAREHOUSE_ROLES },
      { name: "Transferencias",        href: "/stock/transfer",          icon: ArrowRightLeft,section: "Stock", featureKey: "multi_warehouse" },
      { name: "Conteo físico",         href: "/stock/physical-count",    icon: ClipboardCheck,section: "Stock" },
      // Depósito carga la recepción y un admin la confirma; los admins la ven en Compras › Remitos de Compra.
      { name: "Recepción de mercadería", href: "/purchase-remitos",      icon: PackagePlus,   section: "Stock", requiredRoles: ["WAREHOUSE_CLERK"] },
      { name: "Lotes y vencimientos",  href: "/stock/lots",              icon: CalendarClock, section: "Stock" },
      { name: "Almacenes",             href: "/warehouses",              icon: Warehouse,     section: "Stock" },
      { name: "Inteligente",           href: "/stock/intelligence",      icon: Brain,         section: "Stock", featureKey: "stock_intelligence", requiredRoles: NOT_WAREHOUSE_ROLES },
    ],
  },

  {
    key: "finanzas",
    name: "Finanzas",
    icon: Landmark,
    href: "/cash-registers",
    moduleKey: "finanzas",
    requiredRoles: ["ADMIN", "FINANCES"] as const,
    items: [
      { name: "Cajas",             href: "/cash-registers", icon: Landmark,  section: "Tesorería" },
      { name: "Bancos",            href: "/bancos",         icon: Building2, section: "Tesorería" },
      { name: "Motivos de caja",   href: "/cash-movement-reasons", icon: Tags, section: "Tesorería" },
      { name: "Banco de Cheques",  href: "/banco-cheques",  icon: Banknote,  section: "Tesorería", featureKey: "bank_module" },
      { name: "Motivos de egreso de cheques", href: "/cheque-egreso-reasons", icon: Tags, section: "Tesorería", featureKey: "bank_module" },
      { name: "Cuentas Bancarias", href: "/banks",          icon: Landmark,  section: "Tesorería", featureKey: "bank_module" },
      { name: "Tarjetas",          href: "/cards",          icon: CreditCard,section: "Tesorería", featureKey: "cards" },
      { name: "MercadoPago",       href: "/mercadopago",    icon: Smartphone,section: "Tesorería", featureKey: "mercadopago" },
      // Libro IVA vive acá y solo acá: antes estaba duplicado en Contabilidad.
      { name: "Libro IVA",         href: "/iva",            icon: BookOpen,  section: "Tesorería", featureKey: "iva_book" },
      // Contabilidad se pliega dentro de Finanzas: sin Libro IVA le quedaban
      // 2 pantallas, que no sostienen un icono propio en el riel.
      { name: "Asientos Contables", href: "/accounting/journal-entries", icon: BookOpen,   section: "Contabilidad", featureKey: "accounting" },
      { name: "Plan de Cuentas",    href: "/accounting/accounts",        icon: BookMarked, section: "Contabilidad", featureKey: "accounting" },
    ],
  },

  {
    // Los informes son transversales (ventas, compras, stock, cobranzas): no
    // pertenecen a Compras ni a Finanzas. Un módulo propio sobre el hub.
    key: "reportes",
    name: "Reportes",
    icon: BarChart2,
    href: "/reports",
    featureKey: "reports",
    requiredRoles: ["ADMIN", "FINANCES"] as const,
    items: [
      { name: "Todos los reportes",       href: "/reports",                        icon: BarChart2 },
      { name: "Ventas",                   href: "/reports/sales",                  icon: TrendingUp },
      { name: "Compras por proveedor",    href: "/reports/purchases",              icon: Truck },
      { name: "Facturas de compras",      href: "/reports/purchase-invoices",      icon: FileText },
      { name: "Retenciones practicadas",  href: "/reports/retentions",             icon: Percent },
      { name: "Rentabilidad de productos",href: "/reports/profitability",          icon: PieChart },
      { name: "Valorización de stock",    href: "/reports/stock-valuation",        icon: Coins },
      { name: "Cuentas a cobrar",         href: "/reports/accounts-receivable",    icon: Wallet },
      { name: "Deuda por antigüedad",     href: "/reports/cc-aging",               icon: ClipboardX },
      { name: "Flujo de cobros",          href: "/reports/cash-flow",              icon: Banknote },
    ],
  },

  {
    key: "sistema",
    name: "Sistema",
    icon: Settings,
    href: "/settings",
    requiredRoles: ["ADMIN"] as const,
    items: [
      { name: "General",   href: "/settings", icon: Settings },
      { name: "Provincias", href: "/provincias", icon: MapPin },
      { name: "Localidades", href: "/localidades", icon: MapPinned },
      { name: "Historial", href: "/activity", icon: History, featureKey: "activity_log" },
    ],
  },
];

/** href puede incluir query (?entity=...): separamos el path para comparar. */
export const hrefPath = (h: string) => {
  const i = h.indexOf("?");
  return i >= 0 ? h.slice(0, i) : h;
};

/** ¿El href (con query opcional) coincide con la ubicación actual? */
export const isHrefActive = (href: string, pathname: string, search: string) => {
  const i = href.indexOf("?");
  const path = i >= 0 ? href.slice(0, i) : href;
  if (pathname !== path) return false;
  if (i < 0) return true;
  const target = new URLSearchParams(href.slice(i + 1));
  const current = new URLSearchParams(search);
  for (const [k, v] of target) if (current.get(k) !== v) return false;
  return true;
};

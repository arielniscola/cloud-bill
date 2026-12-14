import { defineConfig } from 'vitepress'

// Manual de usuario de Cloud-Bill. Sitio estático: `npm run build` deja todo en
// .vitepress/dist, listo para servir desde cualquier hosting de archivos.
export default defineConfig({
  lang: 'es-AR',
  title: 'Cloud-Bill',
  description: 'Manual de usuario de Cloud-Bill',
  cleanUrls: true,
  lastUpdated: true,
  // README.md es la guía para quien escribe el manual, no una página del sitio.
  // ventas/abonos.md: los abonos están ocultos en la app por ahora.
  srcExclude: ['README.md', 'ventas/abonos.md'],

  themeConfig: {
    siteTitle: 'Cloud-Bill · Ayuda',

    nav: [
      { text: 'Primeros pasos', link: '/primeros-pasos/' },
      { text: 'Ventas', link: '/ventas/facturar-una-venta' },
      { text: 'Compras', link: '/compras/factura-de-compra' },
      { text: 'Catálogo y stock', link: '/catalogo/alta-de-producto' },
      { text: 'Finanzas', link: '/finanzas/caja' },
      { text: 'Reportes', link: '/reportes/' },
    ],

    sidebar: [
      {
        text: 'Primeros pasos',
        items: [
          { text: 'Antes de empezar', link: '/primeros-pasos/' },
          { text: 'Configuración inicial', link: '/primeros-pasos/configuracion-inicial' },
          { text: 'Inicio y Estadísticas', link: '/primeros-pasos/inicio-y-estadisticas' },
        ],
      },
      {
        text: 'Ventas',
        items: [
          { text: 'Dar de alta un cliente', link: '/ventas/clientes' },
          { text: 'Facturar una venta', link: '/ventas/facturar-una-venta' },
          { text: 'Cobrar una factura', link: '/ventas/cobrar-una-factura' },
          { text: 'Cuenta corriente de un cliente', link: '/ventas/cuenta-corriente' },
          { text: 'Recibos e imputaciones', link: '/ventas/recibos' },
          { text: 'Emitir una nota de crédito', link: '/ventas/nota-de-credito' },
          { text: 'Remitos y entrega de mercadería', link: '/ventas/remitos' },
          { text: 'Presupuestos y órdenes de pedido', link: '/ventas/presupuestos-y-pedidos' },
          { text: 'Notas internas', link: '/ventas/notas-internas' },
          { text: 'Vender sin conexión', link: '/ventas/ventas-sin-conexion' },
        ],
      },
      {
        text: 'Compras',
        items: [
          { text: 'Proveedores y su cuenta corriente', link: '/compras/proveedores' },
          { text: 'Cargar una factura de compra', link: '/compras/factura-de-compra' },
          { text: 'Notas de crédito y débito de proveedores', link: '/compras/notas-de-credito-y-debito' },
          { text: 'Recibir mercadería', link: '/compras/recepcion-de-mercaderia' },
          { text: 'Pagar a un proveedor', link: '/compras/orden-de-pago' },
          { text: 'Retenciones y SICORE', link: '/compras/retenciones' },
        ],
      },
      {
        text: 'Catálogo y stock',
        items: [
          { text: 'Dar de alta un producto', link: '/catalogo/alta-de-producto' },
          { text: 'Importar productos desde Excel', link: '/catalogo/importar-productos' },
          { text: 'Rubros, marcas y categorías', link: '/catalogo/clasificacion' },
          { text: 'Actualizar precios', link: '/catalogo/actualizar-precios' },
          { text: 'Lista de precios', link: '/catalogo/lista-de-precios' },
          { text: 'Ajustar stock y conteo físico', link: '/stock/ajustar-stock' },
          { text: 'Transferir stock entre almacenes', link: '/stock/transferir-stock' },
          { text: 'Lotes y vencimientos', link: '/stock/lotes-y-vencimientos' },
          { text: 'Stock Inteligente: qué reponer', link: '/stock/stock-inteligente' },
        ],
      },
      {
        text: 'Finanzas',
        items: [
          { text: 'Movimientos y cierre de caja', link: '/finanzas/caja' },
          { text: 'Cuentas bancarias', link: '/finanzas/bancos' },
          { text: 'Cheques: cartera, depósito y rechazo', link: '/finanzas/cheques' },
          { text: 'Tarjetas y MercadoPago', link: '/finanzas/tarjetas-y-mercadopago' },
        ],
      },
      {
        text: 'Fiscal',
        items: [
          { text: 'Emitir facturas ante ARCA', link: '/fiscal/emitir-a-arca' },
          { text: 'Modo formal e informal', link: '/fiscal/modo-fiscal' },
          { text: 'Sacar el libro IVA', link: '/fiscal/libro-iva' },
        ],
      },
      {
        text: 'Configuración',
        items: [
          { text: 'Impresión y envío por correo', link: '/configuracion/impresion-y-correo' },
          { text: 'Recargo por horario, mayúsculas y precios', link: '/configuracion/opciones-de-venta' },
        ],
      },
      {
        text: 'Reportes',
        items: [{ text: 'Reportes de gestión', link: '/reportes/' }],
      },
      {
        text: 'Referencia',
        items: [
          { text: 'Roles, permisos y aprobaciones', link: '/referencia/roles-y-permisos' },
          { text: 'Glosario', link: '/referencia/glosario' },
        ],
      },
    ],

    search: {
      provider: 'local',
      options: {
        translations: {
          button: { buttonText: 'Buscar', buttonAriaLabel: 'Buscar' },
          modal: {
            noResultsText: 'Sin resultados para',
            resetButtonTitle: 'Limpiar búsqueda',
            footer: { selectText: 'elegir', navigateText: 'moverse', closeText: 'cerrar' },
          },
        },
      },
    },

    outline: { level: [2, 3], label: 'En esta página' },
    docFooter: { prev: 'Anterior', next: 'Siguiente' },
    lastUpdated: { text: 'Actualizado' },
    returnToTopLabel: 'Volver arriba',
    sidebarMenuLabel: 'Menú',
    darkModeSwitchLabel: 'Tema',
  },
})

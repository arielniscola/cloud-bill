# Manual de usuario — guía para quien lo escribe

Sitio estático hecho con [VitePress](https://vitepress.dev). Cada página es un archivo Markdown.

```bash
cd manual
npm install
npm run dev      # vista previa en http://localhost:5174 (o el puerto que indique)
npm run build    # genera el sitio estático en .vitepress/dist
npm run preview  # sirve el build para revisarlo
```

Para publicarlo, subí el contenido de `.vitepress/dist` a cualquier hosting de archivos estáticos (Netlify, Vercel, S3 + CloudFront, GitHub Pages, nginx…). No necesita servidor ni base de datos.

## Empresa de ejemplo y capturas

Las capturas se sacan de la app real con una empresa ficticia, **Supermercado La Esquina** (productos de almacén, lácteos, bebidas, limpieza, frutas y verduras; marcas inventadas). Los ejemplos de los artículos usan esos mismos productos y clientes.

```bash
# con backend (:3000) y frontend (:5173) corriendo, contra la base LOCAL
node manual/scripts/seed-demo.cjs        # crea la empresa una sola vez
node manual/scripts/capturas.cjs         # saca o actualiza todas las capturas
node manual/scripts/capturas.cjs cobro   # solo las que contienen «cobro»
```

- Usuario de la empresa demo: ver `scripts/demo-config.cjs`. El seed se niega a correr si la base no es `localhost`.
- Las imágenes quedan en `public/capturas/<área>/`. Si cambia la interfaz, se vuelve a correr `capturas.cjs` y listo.
- Para una captura nueva, se agrega una entrada en el objeto `shots` de `capturas.cjs`; si necesita datos, se suman al seed.

## Cómo se organiza

Por **tareas**, no por pantallas: «Cobrar una factura», no «Pantalla de recibos». Una carpeta por área (`ventas/`, `compras/`, `catalogo/`, `finanzas/`, `fiscal/`, `referencia/`). Para que una página aparezca en el menú hay que agregarla al `sidebar` en `.vitepress/config.mts`.

## Plantilla de artículo

```markdown
# <Verbo + objeto: "Cobrar una factura">

::: info Requiere
Módulo X · permiso Y
:::

## Antes de empezar
Qué tiene que existir o estar configurado.

## Pasos
1. Ruta del menú en **negrita**: **Ventas → Facturas**.
2. Nombres de botones y campos tal cual aparecen en pantalla.

## Qué pasa después
Efectos que no se ven en la pantalla: stock, cuenta corriente, caja, ARCA.

## Errores comunes
**"Mensaje exacto que muestra el sistema"**
: Por qué pasa y qué hacer.

## Ver también
```

## Reglas de estilo

- Voseo y segunda persona: «hacé clic», «elegí».
- Textos de la interfaz **idénticos** a los de la pantalla; si cambian en el código, actualizar el artículo en el mismo PR.
- Nada de nombres técnicos (`CUENTA_CORRIENTE`, `DISCOUNT`): usar lo que ve el usuario.
- Las capturas van en `public/capturas/` y se referencian como `/capturas/archivo.png`.

## Hoja de ruta

Primeras 10 tareas (por frecuencia de uso):

- [x] Facturar una venta
- [x] Cobrar una factura
- [x] Dar de alta un producto
- [x] Actualizar precios en masa
- [x] Ajustar stock / conteo físico
- [x] Cargar una factura de compra
- [x] Pagar a un proveedor (orden de pago)
- [x] Movimientos y cierre de caja
- [x] Consultar la cuenta corriente de un cliente
- [x] Sacar el libro IVA

Siguientes:

- [x] Emitir una nota de crédito
- [x] Remitos de venta y entrega de mercadería
- [x] Presupuestos y órdenes de pedido
- [x] Cheques (cartera, depósito, rechazo)
- [x] Transferir stock entre almacenes
- [x] Configuración inicial: empresa, ARCA y usuarios

Tanda 3 (uso diario):

- [x] Dar de alta clientes; proveedores y su cuenta corriente
- [x] Recibos, saldos a favor e imputaciones
- [x] Recibir mercadería (remitos de compra y confirmación del depósito)
- [x] Reportes: ventas, deudores, antigüedad, rentabilidad y valorización

Tanda 4 (módulos):

- [x] Cuentas bancarias
- [x] Importar productos desde Excel
- [x] Lista de precios; rubros, marcas, categorías y campos personalizados
- [x] Lotes y vencimientos · Stock Inteligente
- [x] Abonos (facturación recurrente). Oculto por ahora, igual que en la app: se excluye del sitio con `srcExclude`.
- [x] Retenciones y SICORE · Tarjetas y MercadoPago
- [x] Roles, permisos y aprobaciones del Dueño

Tanda 5 (uso diario, impresión y fiscal):

- [x] Notas de crédito y débito de proveedores; notas internas; motivos de caja
- [x] Vender sin conexión; Inicio y Estadísticas
- [x] Impresión y envío por correo; recargo por horario, mayúsculas y aviso de precios
- [x] Emitir ante ARCA (individual y en lote); modo formal e informal; IVA Digital

Pendientes:

- [ ] Captura de MercadoPago (el plan de la empresa demo no lo incluye)

# Impresión de comprobantes y envío por correo

::: info Requiere
Rol administrador para configurar. Para enviar por correo: configuración de correo (SMTP) cargada.
:::

## Elegir cómo se imprime cada comprobante

1. Andá a **Sistema → General → Operaciones → Impresión**.
2. En **Formato de impresión por comprobante**, elegí para cada tipo **A4** o **Térmica 80mm** (ticketera):
   - **Facturas** (A, B, C, notas de crédito y débito)
   - **Presupuestos**
   - **Órdenes de Pedido**
   - **Remitos**
   - **Recibos**
   - **Retiros / Ingresos de caja**
3. En **Copias del remito**, elegí cómo sale el remito A4: **2 copias por hoja** (original y duplicado en la misma hoja), **1 copia por hoja** o **Una sola copia**.
4. Completá los **Datos en los comprobantes**: **Sitio web**, **N° de establecimiento** y, si tenés, el **CAI de remitos (cód. 091)** con su vencimiento.
5. Hacé clic en **Guardar**.

![Formato de impresión por comprobante](/capturas/config/impresion.png)

Si un formato todavía no tiene plantilla para ese comprobante (lo marca un punto junto al nombre), se imprime con el otro.

::: tip De dónde salen los datos del encabezado
El logo, el teléfono y el email salen de la pestaña **Empresa**. El CUIT, Ingresos Brutos y el inicio de actividades, de la configuración de ARCA. Ver [Configuración inicial](/primeros-pasos/configuracion-inicial).
:::

## Imprimir o descargar un comprobante

En el detalle de una factura:

- **PDF** descarga el comprobante.
- **Imprimir** (en el menú **⋯**) abre la impresión en el formato elegido: A4 o ticket de 80 mm.

Presupuestos, órdenes de pedido y remitos tienen los mismos botones en su detalle.

## Configurar el correo

Para mandar comprobantes por email desde el sistema, cargá una cuenta de correo una sola vez:

1. Andá a **Sistema → General → Correo**.
2. Completá **Servidor SMTP (host)** y **Puerto**. Por ejemplo, para Gmail: `smtp.gmail.com` y `587`.
3. Escribí el **Usuario (email)** y la **Contraseña / App password**. En Gmail no sirve la contraseña normal: hay que generar una «contraseña de aplicación» en la cuenta de Google.
4. Si querés que el remitente se vea distinto, completá **Nombre y email remitente** (por ejemplo, `Supermercado La Esquina <ventas@laesquina.com.ar>`).
5. Hacé clic en **Guardar**.

![Configuración de correo](/capturas/config/correo.png)

## Enviar un comprobante por correo

1. En el detalle de la factura (o del presupuesto, la orden de pedido o el remito), hacé clic en **Enviar**.
2. Revisá el **Destinatario**: viene el email del cliente, si lo tiene cargado.
3. Hacé clic en **Enviar**.

![Enviar una factura por correo](/capturas/ventas/enviar-correo.png)

El cliente recibe un correo con el comprobante en PDF adjunto. El asunto lleva el tipo y número del comprobante y el nombre de tu empresa.

## Errores comunes

**«No se pudo enviar el correo»**
: Revisá la configuración de **Correo**: servidor, puerto, usuario y contraseña. Con Gmail, usá una contraseña de aplicación. Después, hacé clic en **Reintentar**.

**El logo no sale en el PDF**
: El logo tiene que ser PNG o JPG. Revisalo en la pestaña **Empresa**.

## Ver también

- [Opciones de venta: recargo por horario, mayúsculas y precios](./opciones-de-venta)
- [Facturar una venta](/ventas/facturar-una-venta)

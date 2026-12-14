# Remitos y entrega de mercadería

::: info Requiere
Módulo **Ventas** · crear remitos y registrar entregas: rol administrador, vendedor o depósito · facturar y cancelar remitos: administrador o vendedor.
:::

El remito acompaña la mercadería que sale del local: registra **qué** se entregó, **a quién** y **cuándo**. No es una factura y no genera deuda.

## Tres maneras de llegar a un remito

| Situación | Cómo se hace el remito | Stock |
|---|---|---|
| **Factura con «Descontar stock al crear»** tildado y un cliente | Se crea **solo** al emitir la factura, ya *Entregado*. No tenés que hacer nada. | Lo descontó la factura. |
| **Factura con stock reservado** (casilla destildada): el cliente retira después o en partes | Desde la factura, con **Generar remito**. Queda *Pendiente* hasta que registrás la entrega. | Se descuenta al **registrar la entrega**. |
| **Mercadería que sale sin factura**: reparto, consignación, entregas que se facturan a fin de mes | **Remito libre** desde **Ventas → Remitos → Nuevo remito**. Después se factura. | Se descuenta al **crear** el remito. |

![Listado de remitos: los de tipo «Inmediata» ya están entregados; el de «Reserva» espera la entrega](/capturas/ventas/remitos-lista.png)

En la columna **Tipo entrega**, *Inmediata* indica que el stock ya se descontó y *Reserva* que se descuenta al entregar.

## Entregar una venta con stock reservado

Cuando la factura se emitió con el stock reservado, la mercadería sigue en el depósito pero no está disponible para otra venta.

1. Abrí la factura en **Ventas → Facturas** y hacé clic en **Más → Generar remito**.
2. El remito trae los productos de la factura con sus cantidades. Si hoy se lleva menos, bajá la cantidad o quitá el producto: lo que no entra en este remito va en otro. Solo se pueden incluir productos de esa factura.
3. Opcional: **Notas** (por ejemplo, quién retira) y **Transporte** (vacío usa el de la factura).
4. Hacé clic en **Crear remito**. Queda *Pendiente*:

   ![Remito pendiente generado desde una factura con stock reservado](/capturas/ventas/remito-reserva.png)
5. Cuando la mercadería sale, hacé clic en **Registrar entrega**, cargá la cantidad que se lleva de cada producto (0 en los que no se lleva) y **Confirmar entrega**.

   ![Ventana para registrar la entrega, con las cantidades pendientes](/capturas/ventas/remito-entrega.png)

Si entrega todo, el remito pasa a *Entregado*; si falta algo, a *Parcialmente Entregado* y podés volver a registrar entregas hasta completarlo. Con cada entrega el stock se descuenta y se libera la reserva.

## Hacer un remito libre

1. Andá a **Ventas → Remitos** y hacé clic en **Nuevo remito**.
2. **Depósito:** de dónde sale la mercadería. Viene elegido el depósito por defecto.
3. **Cliente:** obligatorio.
4. Cargá los productos escaneándolos o escribiendo el SKU en el lector. `12*BEB-001` suma 12 unidades de una vez. Si cargás un producto que ya está en la lista, se suma a esa línea.
5. Debajo de cada producto ves lo **disponible** en el depósito:
   - Verde (*Disp. N*): alcanza.
   - Ámbar: la línea se lleva todo lo que queda.
   - Rojo (*Faltan N*): no alcanza.

   ![Remito libre al Bar El Faro: gaseosas, agua y galletitas](/capturas/ventas/remito-formulario.png)
6. Opcional: **Notas** y **Transporte**.
7. Hacé clic en **Crear remito**. El remito queda *Entregado* y el stock se descuenta en el momento.

::: warning Si no alcanza el stock
Al crear el remito aparece una ventana con los productos que no alcanzan:
- **Stock disponible insuficiente:** hay mercadería física pero está reservada para otras ventas. Con **Crear igual** la usás de todos modos.
- **Stock insuficiente:** no hay mercadería suficiente en el depósito. Solo podés **Volver** y corregir las cantidades o elegir otro depósito.
:::

## Facturar remitos

Los remitos libres de un cliente se pueden juntar en **una sola factura**, por ejemplo a fin de semana o de mes.

1. Abrí uno de los remitos del cliente y hacé clic en **Facturar**.
2. Tildá los remitos que querés incluir. Aparecen los del mismo cliente que todavía no se facturaron.

   ![Dos remitos del bar elegidos para facturar juntos](/capturas/ventas/remitos-facturar.png)
3. Hacé clic en **Armar factura**. Se abre la factura con una línea por producto, con la cantidad total de los remitos y el precio de lista vigente.
4. Podés cambiar precios, descuento y condición de venta, pero **no** los productos ni las cantidades: tienen que coincidir con los remitos.
5. Emitila como cualquier factura. Ver [Facturar una venta](./facturar-una-venta).

La factura **no vuelve a descontar stock** (ya salió con los remitos). Cada remito muestra «Facturado en …» y, en el listado, la marca **Facturado**. Si anulás esa factura, los remitos vuelven a quedar sin facturar.

## Imprimir y enviar

Desde el detalle del remito:

- **Imprimir / PDF** ofrece cuatro formatos: **Remito**, **Orden de carga** (el mismo comprobante con ese título, para el depósito), o los dos juntos en **1 hoja** o en **2 hojas**.
- **Enviar** lo manda por mail al cliente.

## Cancelar un remito

Con **Cancelar** se revierte el remito:

- **Remito libre** (aunque esté *Entregado*): la mercadería vuelve al depósito del que salió. Sirve cuando el cliente devuelve todo o el remito se hizo por error. Un remito libre ya facturado no se cancela: primero hay que anular la factura.
- **Remito de una venta con stock reservado**, mientras esté *Pendiente* o *Parcialmente Entregado*: devuelve al stock lo entregado y libera la reserva de lo pendiente.

El remito automático de una factura u orden con «Descontar stock al crear» no se cancela por su cuenta: se revierte anulando ese comprobante o con una nota de crédito. El remito queda *Cancelado* (no se borra). Si tu empresa tiene un usuario **Dueño**, la cancelación puede quedar pendiente de su aprobación.

## Errores comunes

**No aparece «Generar remito» en la factura**
: La factura es un borrador, está cancelada o ya se entregó toda la mercadería. Las facturas con «Descontar stock al crear» generan su remito solas.

**«La factura está en borrador: emitila antes de generar un remito.»**
: Emití la factura primero. Un borrador todavía no descontó ni reservó stock.

**«Toda la mercadería de esta factura ya fue entregada. No se pueden crear más remitos.»**
: Los remitos anteriores ya cubren todas las cantidades de la factura.

**No aparece «Cancelar»**
: El remito salió de una factura u orden con el stock ya descontado, o es de una venta con reserva que ya se entregó por completo. Revertí el comprobante de origen (anulación o [nota de crédito](./nota-de-credito)). También desaparece si el remito libre ya se facturó.

**«Este remito salió de una factura u orden de pedido que ya descontó el stock: para revertirlo, anulá ese comprobante o hacé una nota de crédito.»**
: Igual que el anterior: el stock lo movió el comprobante de origen, no el remito.

**«El remito está facturado en … Anulá esa factura (o hacé una nota de crédito) antes de anular el remito.»**
: Un remito facturado depende de su factura. Corregí primero la factura.

**«Este cliente no tiene remitos pendientes de facturar.»**
: Todos sus remitos libres ya están facturados o cancelados. Los remitos que salieron de una factura, un presupuesto o una orden de pedido no se facturan aparte.

## Ver también

- [Facturar una venta](./facturar-una-venta): la casilla «Descontar stock al crear».
- [Presupuestos y órdenes de pedido](./presupuestos-y-pedidos)
- [Ajustar stock y conteo físico](/stock/ajustar-stock)
- [Glosario](/referencia/glosario)

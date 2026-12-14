# Recibir mercadería (remito de compra)

::: info Requiere
Módulo **Compras** · rol administrador, compras o depósito.
:::

La mercadería que llega de un proveedor **entra al stock con el remito de compra**. La factura de compra registra la deuda, pero no mueve stock.

## Antes de empezar

- El proveedor tiene que estar cargado: ver [Proveedores](./proveedores).
- Para que el stock suba, cada renglón tiene que estar vinculado a un **producto**. Un renglón solo con descripción queda en el remito, pero no entra al stock.

## Recibir lo de una factura ya cargada

Es el caso más común: la factura llegó antes (o junto) con la mercadería.

1. Abrí la factura en **Compras → Facturas** y hacé clic en **Registrar mercadería (remito de compra)**. En la lista de facturas, el ícono de la caja con el signo **+** hace lo mismo.
2. Se abre el remito con los productos y cantidades de la factura. Debajo de cada cantidad, **pend.** indica lo que falta recibir.
3. Corregí las cantidades si llegó menos. Lo que no llegó queda pendiente para un remito posterior.
4. Elegí el **Almacén destino** y revisá la **Fecha**.
5. Si el producto lleva lote o vencimiento, completalos. Sin lote, entra al stock como «S/L». Ver [Lotes y vencimientos](../stock/lotes-y-vencimientos).
6. Hacé clic en **Registrar recepción**.

![Remito de compra desde la factura de Lácteos San José](/capturas/compras/recepcion-desde-factura.png)

Si la factura ya tiene remitos, el formulario los muestra arriba en **Remitos ya generados**. Cuando se recibió todo, la factura dice **Mercadería recibida por completo**.

## Recibir sin factura

Si la mercadería llega antes que la factura:

1. Andá a **Compras → Remitos de Compra** y hacé clic en **Nuevo remito**.
2. Elegí el **Proveedor** y el **Almacén destino**.
3. Agregá los productos y las cantidades. En **Notas** podés anotar el número de remito del proveedor o el transporte.
4. Hacé clic en **Registrar recepción**.

El remito queda en la lista como **Recibido**. Cuando llegue la factura, abrí el remito y hacé clic en **Facturar**: se abre la factura de compra con los productos cargados. También podés vincular el remito al cargar la factura: ver [Cargar una factura de compra](./factura-de-compra).

![Remitos de compra](/capturas/compras/remitos-compra-lista.png)

## Si recibe el depósito: confirmar la recepción

Cuando el remito lo carga alguien con rol **Depósito**, el stock **no entra todavía**: queda **Pendiente de confirmación** y los administradores reciben un aviso.

Para revisarlo:

1. En **Compras → Remitos de Compra**, abrí la pestaña **Pendientes** y el remito.
2. Comparalo con el remito en papel. Si hace falta, corregí la cantidad, el lote o el vencimiento de cada renglón.
3. Hacé clic en **Confirmar recepción**: recién ahí entra la mercadería al stock.

![Recepción pendiente de confirmación](/capturas/compras/recepcion-pendiente.png)

Si la mercadería no corresponde (otro proveedor, un pedido que no se hizo), hacé clic en **Rechazar**, escribí el **Motivo** y confirmá con **Rechazar recepción**. No entra nada al stock y el depósito ve el motivo.

Si corregiste una cantidad, el remito muestra también lo que había cargado el depósito.

## Anular un remito

Abrí el remito y hacé clic en **Cancelar remito**. **Se revierte el stock** que había entrado con él.

## Errores comunes

**«Esta factura ya tiene toda la mercadería recibida en remitos previos»**
: Todo lo de la factura ya entró. Revisá los remitos en **Remitos ya generados**.

**«Seleccione el almacén de destino»**
: Falta elegir en qué almacén entra la mercadería.

**«Indicá el motivo del rechazo»**
: Para rechazar una recepción hay que escribir por qué.

**El stock no subió**
: El remito está **Pendiente de confirmación** (un administrador tiene que confirmarlo), o el renglón no estaba vinculado a un producto.

## Ver también

- [Cargar una factura de compra](./factura-de-compra)
- [Ajustar stock y conteo físico](../stock/ajustar-stock)
- [Transferir stock entre almacenes](../stock/transferir-stock)
- [Lotes y vencimientos](../stock/lotes-y-vencimientos)

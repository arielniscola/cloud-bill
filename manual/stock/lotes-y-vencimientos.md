# Lotes y vencimientos

::: info Requiere
Módulo **Catálogo** · rol administrador, vendedor o depósito.
:::

Para productos que vencen (lácteos, fiambres, medicamentos, agroquímicos), el sistema puede llevar el stock **por lote**: cuánto queda de cada uno, cuándo vence y a quién se entregó.

## Activarlo en un producto

1. Abrí el producto en **Catálogo → Productos** y hacé clic en **Editar**.
2. En **Inventario**, activá **Maneja lotes y vencimientos**. Tiene que estar activado **Controla stock**.
3. Guardá.

El stock que ya tenía queda en un lote **S/L** (sin lote), sin vencimiento.

## Cargar lotes al recibir mercadería

En el remito de compra, cada renglón de un producto con lotes pide **Lote** y **Vencimiento**. Si llega mercadería de dos lotes distintos, cargá dos renglones. Ver [Recibir mercadería](../compras/recepcion-de-mercaderia).

Un renglón sin lote entra como «S/L».

## Elegir el lote al vender

En la factura, el remito o la orden de pedido, junto a la cantidad de un producto con lotes aparece **Elegir lote**:

- Si no elegís nada, el sistema saca primero lo que **vence antes**.
- Para elegir a mano, abrí **Elegir lote**, escribí la **Cantidad** de cada lote y hacé clic en **Aplicar**. Si asignás menos que la línea, el resto se reparte automáticamente.
- Un lote vencido muestra «Vencido hace N d». El sistema avisa, pero deja seguir.

## Ver los lotes

Andá a **Catálogo → Lotes y vencimientos**. Arriba tenés los **Lotes con stock**, los que **Vencen en 30 días** y los **Vencidos con stock**. Abajo, cada lote con su producto, número, vencimiento, depósito y stock.

![Lotes del queso y el yogur](/capturas/stock/lotes.png)

- Filtrá por depósito y por vencimiento: **Vencidos**, **Vencen en 30 días**, **60** o **90**.
- **Incluir agotados** muestra también los lotes que ya no tienen stock.
- **Trazabilidad** abre la historia del lote: qué entró, qué salió, en qué comprobante y a qué cliente. Es lo que necesitás si tenés que retirar un lote del mercado.

## Qué pasa después

- Una nota de crédito sobre una factura devuelve la mercadería a los mismos lotes que había entregado esa factura.
- El conteo físico descuenta primero de los lotes que vencen antes. Si sobra mercadería, podés indicar su lote y vencimiento.

## Errores comunes

**«Asignaste N y la línea es de M»**
: La suma de lo elegido por lote supera la cantidad del renglón. Corregí las cantidades.

**«El lote X tiene N»**
: Pediste más de lo que queda en ese lote. Repartilo con otro lote.

**«Sin lotes con stock en el depósito»**
: El producto no tiene stock en el depósito del comprobante. Revisá el depósito elegido.

## Ver también

- [Recibir mercadería](../compras/recepcion-de-mercaderia)
- [Ajustar stock y conteo físico](./ajustar-stock)

# Reportes

::: info Requiere
Módulo **Reportes** · rol administrador o finanzas.
:::

Andá a **Reportes → Todos los reportes** para ver la lista completa. Todos se pueden bajar a Excel con **Exportar Excel**. Los importes en dólares se muestran en pesos.

![Índice de reportes](/capturas/reportes/indice.png)

| Para saber… | Reporte |
|---|---|
| Cuánto vendí en un período, a quién, quién vendió y qué productos | [Ventas](#ventas) |
| Quién me debe (o a quién le debo) a una fecha | [Deudores](#deudores) |
| Qué deudas están más atrasadas | [Deuda por antigüedad](#deuda-por-antiguedad) |
| Qué productos dejan más margen | [Rentabilidad de productos](#rentabilidad-de-productos) |
| Cuánta plata tengo en mercadería | [Valorización de stock](#valorizacion-de-stock) |
| Qué cobré, con qué medio y en qué caja | **Flujo de cobros** |
| Cuánto le compré a cada proveedor | **Compras por proveedor** y **Facturas de compras** |
| Qué retenciones practiqué, y el archivo para SICORE | **Retenciones practicadas** |
| Todos los movimientos de cuentas corrientes de un día | **Movimientos de cuenta corriente** |

## Ventas

**Reportes → Ventas.** Arriba elegís si querés ver **Facturas** u **Órdenes de Pedido**.

1. Elegí el período con **Desde** y **Hasta**. De entrada muestra el mes en curso.
2. Si querés, filtrá por **Tipo**, **Estado**, **Moneda**, **Cliente** o **Vendedor**.
3. Hacé clic en **Buscar**.

Las tarjetas muestran la cantidad de comprobantes, el **Subtotal**, el **IVA** y el **Total neto**. Las notas de crédito **restan**, y los borradores y comprobantes anulados no cuentan. Las pestañas agrupan lo mismo de otras formas: **Por Cliente**, **Por Vendedor** y **Por Producto** (cantidad vendida y precio promedio de cada producto).

![Reporte de ventas del mes](/capturas/reportes/ventas.png)

## Deudores

**Reportes → Cuentas a cobrar.** Muestra la deuda **tal como estaba en la fecha de corte**: un comprobante cobrado después de esa fecha sigue figurando como deuda.

1. Elegí la **Fecha de corte**. Hoy, si querés la deuda actual.
2. Si querés, completá **Fecha desde** para ver solo lo emitido desde esa fecha, y **Ocultar saldos menores a (ARS)** para sacar las deudas chicas.
3. Hacé clic en **Generar**.

La pestaña **Clientes (nos deben)** lista cada cliente con su saldo repartido por atraso: **A vencer**, **0-30**, **31-60**, **61-90** y **+90** días. Hacé clic en un cliente para ver sus comprobantes impagos. La pestaña **Proveedores (les debemos)** muestra lo mismo para lo que debés.

![Deudores al 14/12](/capturas/reportes/deudores.png)

Es el reporte para mandarle a un cliente lo que debe, o para el cierre de mes del contador.

## Deuda por antigüedad

**Reportes → Deuda por antigüedad.** La foto de **hoy** de los comprobantes impagos a cuenta corriente, de clientes y de proveedores, agrupados por cuánto hace que vencieron. Sirve para decidir a quién llamar primero: mirá la columna **+90 días**.

![Deuda por antigüedad](/capturas/reportes/antiguedad.png)

A diferencia de **Deudores**, no tiene fecha de corte: siempre muestra la situación actual. Además, cuenta solo **facturas y notas de débito impagas**: no descuenta el saldo a favor del cliente ni incluye las notas internas (por ejemplo, el débito por un cheque rechazado). Por eso el total de un cliente puede no coincidir con el de **Deudores**, que parte del saldo de la cuenta corriente.

## Rentabilidad de productos

**Reportes → Rentabilidad de productos.** Filtrá por **Rubro** o **Marca** y hacé clic en **Generar**. Para cada producto muestra **Costo**, **Precio**, **Margen $** y **Margen %**, ordenados del más rentable al menos rentable.

![Rentabilidad de productos](/capturas/reportes/rentabilidad.png)

Se calcula con el costo y el precio **cargados hoy** en cada producto, no con las ventas hechas. Un margen bajo o negativo suele indicar que el costo subió y el precio no se actualizó: ver [Actualizar precios](../catalogo/actualizar-precios).

## Valorización de stock

**Reportes → Valorización de stock.** Filtrá por depósito o rubro y hacé clic en **Generar**. Para cada producto y depósito muestra la **Cantidad**, el **Costo unit.** y el **Valor total**. Arriba, el **Total capital**: cuánta plata tenés inmovilizada en mercadería, valuada al costo actual.

![Valorización de stock](/capturas/reportes/valorizacion.png)

## Errores comunes

**No veo el menú Reportes**
: Lo ven los roles administrador y finanzas, y solo si el plan de la empresa incluye el módulo.

**«La fecha desde no puede ser posterior al corte»**
: En Deudores, la **Fecha desde** tiene que ser anterior a la **Fecha de corte**.

**Un cliente que ya pagó aparece en Deudores**
: Pagó después de la fecha de corte. Generá el reporte con la fecha de hoy.

**«No hay filas para exportar»**
: El reporte está vacío con esos filtros. Generalo antes de exportar.

## Ver también

- [Cuenta corriente de un cliente](../ventas/cuenta-corriente)
- [Sacar el libro IVA](../fiscal/libro-iva)

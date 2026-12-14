# Transferir stock entre almacenes

::: info Requiere
Módulo **Catálogo** con varios almacenes (plan PRO o superior) · rol administrador o vendedor.
:::

Si tenés más de un lugar con mercadería (el salón de ventas y un depósito, o dos sucursales), cada uno es un **almacén** con su propio stock. Cuando llevás mercadería de uno a otro, registrás una **transferencia**: sale del origen y entra al destino en un solo paso, sin tocar costos ni precios.

## Antes de empezar

- Tienen que existir los dos almacenes. Se crean en **Catálogo → Almacenes → Nuevo almacén**.
- Para ver dónde está cada producto, andá a **Catálogo → Inventario** y abrí la pestaña **Por depósito**: muestra una columna por almacén y el total.

![Inventario por depósito: el agua mineral está repartida entre el depósito y el salón](/capturas/stock/por-deposito.png)

## Pasos

1. Andá a **Catálogo → Transferencias**, o hacé clic en **Transferir** desde **Catálogo → Inventario**.
2. En **Producto**, buscá por SKU, nombre o marca y elegilo.
3. En **Ruta de transferencia**, elegí el **Origen** y el **Destino**. Debajo del origen ves cuántas unidades hay **disponibles** ahí.
4. En **Detalle**, escribí la **Cantidad a transferir** (acepta decimales, para productos por kilo o por litro) y, si querés, el **Motivo** (por ejemplo, «Reposición de góndola»). El motivo queda en los movimientos y sirve para entender la transferencia después.
5. Si el producto lleva lotes, elegí de qué lote sale. Si no elegís, se mueve el que vence primero.
6. Revisá el resumen (origen → destino y producto) y hacé clic en **Realizar transferencia**.

![Transferencia de 24 botellas de agua del depósito al salón](/capturas/stock/transferencia.png)

## Qué pasa después

- Se registran dos movimientos, visibles en **Catálogo → Movimientos**: una **salida por transferencia** en el origen y una **entrada por transferencia** en el destino, los dos con el mismo motivo.
- El total del producto no cambia: solo cambia en qué almacén está.
- Los lotes viajan con la mercadería: en el destino quedan con el mismo número y vencimiento.
- No se generan movimientos de caja, cuenta corriente ni costos.

![Los dos movimientos de la transferencia en Movimientos de stock](/capturas/stock/movimientos-transferencia.png)

## Errores comunes

**«El origen y destino deben ser diferentes»**
: Elegiste el mismo almacén en los dos lados.

**«Stock insuficiente · disponibles: N»** debajo de la cantidad
: Querés mover más de lo **disponible** en el origen, y el botón **Realizar transferencia** queda deshabilitado. Lo disponible ya descuenta lo reservado para ventas pendientes de entrega: esa mercadería no se puede transferir.

**«Stock disponible insuficiente para "…" en el origen: disponible N (M reservado para entregas pendientes)…»**
: Lo mismo, si alguien reservó mercadería mientras cargabas la transferencia. Bajá la cantidad, o entregá primero el pedido reservado.

**«Stock insuficiente para "…". Disponible: N, Solicitado: M»**
: En el origen no hay tantas unidades. La transferencia no se hace.

**No veo el menú Transferencias**
: Tu plan permite un solo almacén. Hablá con tu proveedor del sistema.

**Quiero corregir un stock que no coincide**
: Eso no es una transferencia: usá un ajuste o un conteo físico. Ver [Ajustar stock y hacer un conteo físico](/stock/ajustar-stock).

## Ver también

- [Ajustar stock y hacer un conteo físico](/stock/ajustar-stock)
- [Remitos y entrega de mercadería](/ventas/remitos): el depósito desde el que sale una venta.
- [Glosario](/referencia/glosario): stock disponible, reserva, lote.

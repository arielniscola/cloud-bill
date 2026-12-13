# Ajustar stock y hacer un conteo físico

::: info Requiere
Módulo **Catálogo** · permiso para registrar movimientos de stock.
:::

El stock cambia solo con las ventas, los remitos y las compras. Cuando la realidad no coincide con el sistema (una rotura, un vencido, un faltante) se corrige con un **ajuste**. Para revisar muchos productos a la vez se usa el **conteo físico**.

## Ajustar un producto

1. Andá a **Catálogo → Inventario**. Ahí ves, por producto, el stock, lo **reservado**, lo **disponible** y el **mínimo**.

   ![Inventario del Salón de ventas](/capturas/stock/inventario.png)

2. Buscá el producto y hacé clic en su botón **Ajustar stock**.
3. Elegí **Entrada** (suma) o **Salida** (resta).
4. Escribí la **Cantidad** y el **Motivo**. El motivo queda registrado: escribí algo que sirva para entender el ajuste después.
5. Revisá el **Disponible resultante** y hacé clic en **Registrar ajuste**.

   ![Salida de 2 botellas de aceite por rotura](/capturas/stock/ajuste-modal.png)

## Hacer un conteo físico

Conviene hacerlo con el local cerrado o sin ventas en curso, para que lo contado y lo del sistema se refieran al mismo momento.

1. Andá a **Catálogo → Conteo físico**.
2. Elegí el **Almacén** y escribí el **Motivo** (por ejemplo, «Conteo mensual de diciembre»).
3. La lista trae cada producto con la cantidad del **Sistema** y la misma cantidad en **Contado**. Cambiá solo la de los productos donde contaste otra cosa.
4. Las filas con diferencia se resaltan y muestran la **Diferencia** (+ sobra, − falta).

   ![Conteo con dos diferencias: faltan 3 kg de banana y sobra un paquete de café](/capturas/stock/conteo-fisico.png)

5. Si un producto con lotes tiene **sobrante**, indicá el **Lote del sobrante** y su vencimiento. Si lo dejás vacío, entra al lote «S/L» (sin lote), salvo que el producto exija lote.
6. Hacé clic en **Aplicar N ajustes**.

## Qué pasa después

- Cada ajuste genera un movimiento de **entrada** o **salida** por ajuste, con el motivo y el usuario, visible en **Catálogo → Movimientos**.
- El conteo físico genera un ajuste por cada producto con diferencia; los que coinciden no se tocan.
- Los ajustes no tocan precios, costos ni cuentas corrientes.

## Errores comunes

**«Stock insuficiente»** al registrar una salida
: No podés sacar más de lo que hay disponible. Revisá si parte del stock está reservado por ventas pendientes de entrega.

**«No hay diferencias para registrar»**
: En el conteo, todas las cantidades contadas coinciden con el sistema.

**Quiero cargar mercadería que llegó de un proveedor**
: No uses un ajuste: cargá un **remito de compra**, así queda asociado al proveedor. Ver [Cargar una factura de compra](/compras/factura-de-compra#primero-recibir-la-mercaderia).

## Ver también

- [Dar de alta un producto](/catalogo/alta-de-producto)
- [Glosario](/referencia/glosario): stock disponible, reserva, lote.

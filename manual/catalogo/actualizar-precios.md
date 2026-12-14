# Actualizar precios

::: info Requiere
Módulo **Catálogo** · permiso para editar productos.
:::

Hay dos formas. Para un aumento parejo sobre algunos productos, usá la **rápida**. Para revisar producto por producto o ajustar costos, usá la **pantalla de actualización**.

## Forma rápida: desde el listado

1. Andá a **Catálogo → Productos**.
2. Tildá los productos que querés actualizar. Abajo aparece una barra con la cantidad de productos seleccionados.
3. Hacé clic en **Actualizar precios**.
4. Escribí el **Porcentaje**. Por ejemplo, `8` sube 8 % y `-5` baja 5 %.
5. Tildá **Aplicar también al costo** si el costo también cambió.
6. Revisá el **Ejemplo** con el primer producto y hacé clic en **Aplicar**.

## Pantalla de actualización: producto por producto

Sirve, por ejemplo, cuando un proveedor manda una lista nueva: filtrás sus productos, aplicás el aumento y corregís a mano los que no siguen la regla.

1. En **Catálogo → Productos**, abrí **Más acciones (⋯)** y elegí **Actualizar precios**.
2. **Filtrá** los productos por **Proveedor**, **Rubro**, **Marca**, o buscá por nombre o SKU.
3. Seleccioná los productos con las casillas (la del encabezado los selecciona todos).
4. Escribí el **% de ajuste** y elegí qué ajustar:

   | Opción | Qué cambia |
   |---|---|
   | Precio venta | Solo el precio de venta. |
   | Costo | Solo el costo en pesos. |
   | Costo USD | Solo el costo en dólares, para productos dolarizados. |
   | Precio + Costo | Los dos. |

5. Hacé clic en **Aumentar** o **Reducir**. Los cambios se ven en la columna **Nuevo precio** pero **todavía no se guardaron**.

   ![Bebidas, almacén y limpieza con un aumento del 8 % listo para guardar](/capturas/catalogo/precios-masivos.png)

6. Si hace falta, corregí a mano el **Nuevo precio** de cualquier fila, o deshacé los cambios de un producto con su botón de deshacer. Tildá **Mostrar costo** para ver y editar costos.
7. Hacé clic en **Guardar cambios**.

## Qué pasa después

- Los precios nuevos se usan desde ese momento en facturas, presupuestos y pedidos. Los comprobantes ya emitidos no cambian.
- Cada cambio queda en el **historial de precios**, con el usuario y la fecha (**Más acciones (⋯) → Historial de precios**, o en la ficha de cada producto).
- Los precios se ajustan **sin IVA**; el precio final al público se recalcula solo.

## Errores comunes

**«Ingresá un porcentaje válido»**
: En la pantalla de actualización el porcentaje tiene que ser mayor a cero. Para bajar precios usá **Reducir**.

**«N con costo en USD: ajustalos con "Costo USD"»**
: Esos productos tienen el costo en dólares: el costo en pesos sale de la cotización. Ajustalos con la opción **Costo USD** o con **Recalcular costos USD**.

**Me fui de la pantalla y no se guardó nada**
: **Aumentar** y **Reducir** solo preparan los cambios. Hay que confirmarlos con **Guardar cambios**.

## Ver también

- [Lista de precios](./lista-de-precios): ajustes masivos, dólar del día y listas de proveedores.
- [Dar de alta un producto](./alta-de-producto): cómo se calcula el precio desde el costo y el margen.
- [Cargar una factura de compra](/compras/factura-de-compra): al cargarla, el sistema ofrece actualizar el costo de los productos.

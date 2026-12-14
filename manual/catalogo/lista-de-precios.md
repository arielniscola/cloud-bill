# Lista de precios

::: info Requiere
Módulo **Catálogo** · rol administrador, vendedor, finanzas o compras.
:::

La **lista de precios** muestra todo el catálogo con costo, precio de venta (con y sin IVA) y margen, y deja cambiar precios de muchos productos de una vez: en pesos, con el dólar del día o con la lista que te manda un proveedor.

Andá a **Catálogo → Lista de precios**.

![Lista de precios](/capturas/catalogo/lista-precios.png)

## Consultar

- Buscá por SKU, nombre o descripción, y filtrá por **Proveedor**, **Categoría** o **Rubro**.
- El **Margen** se marca en rojo si es menor al 10 % y en ámbar si es menor al 20 %.
- **Último cambio** dice cuándo se modificó el precio por última vez.
- **Exportar Excel** baja la lista con los filtros que tengas.

## Cambiar un precio en la tabla

Hacé clic en el precio, el costo o el margen de un producto, escribí el valor nuevo y presioná Enter. Si cambiás el costo y está tildado **Al editar el costo, el precio acompaña**, el precio de venta se mueve en la misma proporción y el margen no cambia.

## Ajustar muchos precios en pesos

1. Tildá los productos (o la casilla del encabezado, para todos los de la página).
2. En la barra de abajo, hacé clic en **Ajustar en pesos**.
3. Elegí **Qué se ajusta**:
   - **Precio de venta**: el costo no cambia, así que el margen se mueve.
   - **Costo**: podés hacer que el precio de venta acompañe y el margen se mantenga.
   - **Fijar margen**: recalcula el precio desde el costo para que todos queden con el mismo margen.
4. Elegí **Porcentaje %** o **Monto $** y escribí la **Variación**. Para bajar, usá un número negativo (por ejemplo, -5).
5. Si querés precios redondos, elegí cómo **Redondear precio**: **Al peso**, **A $10**, **A $50** o **A $100**.
6. Revisá la vista previa, con el precio y el margen de antes y después, y confirmá con **Aplicar**.

![Ajustar precios un 8 %](/capturas/catalogo/lista-precios-ajuste.png)

## Actualizar con el dólar del día

Para productos con costo o precio de venta en dólares:

1. Tildá los productos y revisá la **Cotización** en la barra de abajo. Arranca con el dólar del día y la podés cambiar.
2. Hacé clic en **Actualizar precios con el dólar**.
3. Elegí qué se recalcula:
   - **Precio de venta**: precio en USD × cotización. El costo no cambia.
   - **Costo**: costo en USD × cotización. El precio de venta acompaña y el margen se mantiene.
4. Confirmá. Los productos sin valores en dólares quedan como están.

## Importar la lista de un proveedor

1. Hacé clic en **Importar lista de proveedor** y elegí el archivo (Excel o CSV). La primera fila tiene que tener los encabezados.
2. Indicá la **Columna del código** (se cruza por SKU o por código de barras) y la **Columna del costo**.
3. Si los costos del archivo ya incluyen IVA, tildá **Los costos del archivo ya incluyen IVA**.
4. Dejá tildado **El precio de venta acompaña (mantiene el margen)** si querés que el precio suba junto con el costo.
5. Revisá la vista previa. Podés destildar productos que no querés cambiar.
6. Hacé clic en **Aplicar a N productos**.

## Deshacer

Todos estos cambios quedan en el **historial de precios** (botón **Historial**) y desde ahí se pueden deshacer.

## Errores comunes

**«Ninguno tiene valores en USD»**
: Los productos elegidos no tienen costo ni precio en dólares. Usá **Ajustar en pesos**.

**«El margen debe estar entre 0 y 95 %»**
: Con **Fijar margen**, el valor tiene que estar en ese rango.

**«No se pudo cruzar la lista con tus productos»**
: Elegiste mal la columna del código, o los códigos del proveedor no coinciden con tus SKU ni códigos de barras.

## Ver también

- [Actualizar precios](./actualizar-precios)
- [Importar productos desde Excel](./importar-productos)

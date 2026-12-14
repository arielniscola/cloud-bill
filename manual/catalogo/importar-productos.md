# Importar productos desde Excel

::: info Requiere
Módulo **Catálogo** · rol administrador o vendedor.
:::

Si ya tenés tus productos en una planilla, cargalos todos juntos en lugar de uno por uno. Sirve también para actualizar precios y costos de muchos productos a la vez.

## Antes de empezar

- **Rubros, marcas y proveedores** tienen que estar creados antes: la importación los busca por nombre, pero **no los crea**. Si no existen, el producto entra sin clasificar. Ver [Rubros, marcas y categorías](./clasificacion).
- Los precios van **sin IVA**, igual que en la ficha del producto.

## Pasos

1. Andá a **Catálogo → Productos**, abrí el menú **⋯** (Más acciones) y elegí **Importar CSV**.
2. Hacé clic en **Descargar plantilla** para tener el archivo con las columnas correctas.
3. Completá una fila por producto:

   | Columna | Qué va |
   |---|---|
   | **sku**, **nombre**, **costo**, **precio** | Obligatorias. Costo y precio, sin IVA. |
   | **iva** | 21, 10.5, 27 o 0 (también acepta 0,21). Si queda vacía, 21. |
   | **unidad** | UN, KG, LT, etc. |
   | **costousd**, **preciousd** | Si el producto se cotiza en dólares. El costo en pesos se calcula con la cotización del día. |
   | **rubro**, **superrubro**, **marca**, **proveedor** | El nombre, tal como está cargado en el sistema. |
   | **codigobarras**, **descripcion** | Opcionales. |

4. Arrastrá el archivo al recuadro o hacé clic para elegirlo. Acepta **CSV** o **Excel** (.xlsx, .xlsm). En un Excel, lee la hoja «BASE DE DATOS» o, si no existe, la primera con datos.
5. Hacé clic en **Importar**.

![Importar productos](/capturas/catalogo/importar-productos.png)

## Qué pasa después

- Si el **SKU ya existe**, el producto se **actualiza** (sin distinguir mayúsculas). Si no existe, se **crea**. Al terminar ves cuántos fueron nuevos y cuántos actualizados.
- Los cambios de precio quedan en el historial de precios de cada producto.
- La importación **no carga stock**. Para el stock inicial, hacé un conteo físico: ver [Ajustar stock y conteo físico](../stock/ajustar-stock).

## Errores comunes

**«No se pudo importar ningún registro»**
: Revisá que la primera fila tenga los encabezados de la plantilla y que **sku**, **nombre**, **costo** y **precio** estén completos.

**«Se cortó la importación en la fila N…»**
: Hubo un problema a mitad de camino. Lo anterior a esa fila ya se importó: sacalo del archivo y volvé a importar el resto.

**Los productos quedaron sin rubro o sin marca**
: El rubro o la marca no existían, o el nombre no coincide. Crealos y volvé a importar el mismo archivo: como el SKU ya existe, solo se actualizan.

**«No se pudo leer el archivo»**
: El archivo no es CSV ni Excel, o está dañado. Guardalo de nuevo desde Excel como .xlsx.

## Ver también

- [Dar de alta un producto](./alta-de-producto)
- [Lista de precios](./lista-de-precios)

# Dar de alta un producto

::: info Requiere
Módulo **Catálogo** · permiso para crear productos.
:::

## Antes de empezar

- Si vas a clasificar el producto, conviene tener creados la **categoría**, la **marca** y el **rubro** (**Catálogo → Categorías / Marcas / Rubros**). También se pueden asignar después.
- ¿Tenés muchos productos? En lugar de cargarlos uno por uno podés importarlos con **Más acciones (⋯) → Importar CSV**, que acepta archivos CSV y Excel.

## Pasos

1. Andá a **Catálogo → Productos** y hacé clic en **Nuevo producto**.

   ![Listado de productos del supermercado](/capturas/catalogo/productos-lista.png)
2. **Identificación:**
   - **Nombre** (obligatorio).
   - **SKU** (obligatorio): tu código interno, por ejemplo `ALM-001` para la yerba. No puede repetirse dentro de la empresa.
   - **Código de barras** (opcional): permite vender escaneando el producto.
   - **Descripción comercial**: el texto que sale en facturas y remitos.
3. **Clasificación** (opcional): categoría (Almacén, Lácteos, Bebidas…), marca, rubro y proveedor. En **Unidad de medida** elegí *Unidad* para lo envasado y *Kilogramo* para lo que se vende suelto, como frutas, verduras o fiambres.
4. **Precios.** Completá dos de los tres valores y el tercero se calcula:
   - **Costo**: lo que te cuesta el producto, sin IVA.
   - **Margen**: la ganancia en %, **sobre el precio de venta sin IVA**. Por ejemplo, la yerba de 1 kg cuesta $2.600; con margen 35 % el precio de venta es $4.000.
   - **Precio venta**: sin IVA.

   Si el costo está en dólares, cargá **Costo en USD** y la cotización: el costo en pesos se calcula solo.
5. **IVA:** elegí 0 %, 10,5 %, 21 % o 27 %. En un supermercado, frutas, verduras, pan y harina suelen llevar 10,5 % y el resto 21 %; ante la duda, consultá con tu contador. Abajo ves el **PVP + IVA**, el precio final que paga un consumidor (la yerba: $4.840).

   ![Ficha de la yerba mate: costo, margen, IVA e inventario](/capturas/catalogo/producto-formulario.png)
6. **Inventario:**
   - **Controla stock**: dejalo activado para mercadería. Desactivalo para servicios, como el envío a domicilio, que no llevan inventario.
   - **Maneja lotes y vencimientos**: activalo si necesitás saber de qué lote sale cada venta. Ver [Lotes y vencimientos](/stock/lotes-y-vencimientos).
7. **Producto activo**: solo los productos activos aparecen al facturar, remitir y comprar.
8. Hacé clic en **Crear producto**.

## Qué pasa después

- El producto aparece en **Catálogo → Productos** y ya se puede facturar.
- **Se crea con stock cero.** Las existencias entran con un **remito de compra** (ver [Cargar una factura de compra](/compras/factura-de-compra#primero-recibir-la-mercaderia)) o con un [ajuste de stock](/stock/ajustar-stock).
- Cada cambio de precio queda en el **historial de precios** del producto.

## Errores comunes

**«El SKU es requerido»** o el SKU ya existe
: Cada producto necesita un SKU distinto dentro de la empresa.

**«Debe ser menor a 100%»** en el margen
: El margen se calcula sobre el precio de venta, así que no puede llegar a 100 %. Si querés «duplicar el costo», el margen es 50 %.

**El producto no aparece al facturar**
: Revisá que esté marcado como **Producto activo**.

## Ver también

- [Actualizar precios](./actualizar-precios)
- [Importar productos desde Excel](./importar-productos)
- [Rubros, marcas y categorías](./clasificacion)
- [Facturar una venta](/ventas/facturar-una-venta)
- [Glosario](/referencia/glosario): margen, SKU, lote.

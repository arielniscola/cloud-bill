# Sacar el libro IVA

::: info Requiere
Módulo **Finanzas** con Libro IVA.
:::

El libro IVA lista los comprobantes de un mes con su neto, IVA y total, separados en **ventas** (débito fiscal) y **compras** (crédito fiscal). Es lo que le pasás a tu contador para liquidar el IVA.

## Pasos

1. Andá a **Finanzas → Libro IVA**.
2. Elegí la pestaña **IVA Ventas** o **IVA Compras**.
3. Elegí el **mes** y el **año**.
4. Arriba ves los totales del período: **Neto Gravado**, **IVA** y **Total**. Abajo, un comprobante por fila. Hacé clic en uno para ver su detalle.

   ![Libro IVA Ventas de diciembre](/capturas/fiscal/libro-iva.png)

5. Para llevártelo:
   - **Exportar Excel**: el libro del período en una planilla, para revisarlo o mandárselo al contador.
   - **IVA Digital (ARCA)** (solo en compras): genera los archivos `.txt` de comprobantes y alícuotas para importar en el **Portal IVA** de ARCA.

## Importar las compras en el Portal IVA

El botón **IVA Digital (ARCA)**, en la pestaña **IVA Compras**, baja dos archivos `.txt` del mes elegido, con el formato que pide ARCA:

- **Comprobantes**: una línea por factura, nota de crédito o nota de débito de compra.
- **Alícuotas**: el detalle de IVA de cada comprobante, una línea por alícuota.

En el **Portal IVA** de ARCA, en el libro de compras del período, importá primero el archivo de comprobantes y después el de alícuotas.

::: warning Revisalo con tu contador
Antes de presentar, que tu contador revise la importación: hoy lo no gravado se informa como exento, y las percepciones nacionales y municipales van en cero.
:::

## Qué comprobantes entran

- Solo los del **modo formal**. Los comprobantes informales no aparecen. Ver [Modo formal e informal](./modo-fiscal).
- En ventas, solo las facturas **emitidas**: los **borradores** y las **anuladas** no aparecen.
- En compras, cada factura entra en el mes de su fecha de **imputación** si la cargaste; si no, en el de su fecha.

## Errores comunes

**Falta una factura de compra**
: Revisá su fecha de imputación: puede estar en otro mes.

**El total no coincide con lo que liquidó el contador**
: Revisá si hay notas de crédito del período y si todas las facturas de compra están cargadas.

## Ver también

- [Cargar una factura de compra](/compras/factura-de-compra)
- [Facturar una venta](/ventas/facturar-una-venta)
- [Emitir facturas ante ARCA](./emitir-a-arca)

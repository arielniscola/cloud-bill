# Facturar una venta

::: info Requiere
Módulo **Ventas** · permiso para crear facturas · para facturar en ARCA: configuración de ARCA cargada y modo fiscal formal.
:::

## Antes de empezar

- Los productos que vas a vender tienen que estar dados de alta y **activos**. Ver [Dar de alta un producto](/catalogo/alta-de-producto).
- Si la venta es **a cuenta corriente** o a plazo, el cliente tiene que existir. A **Consumidor Final** se le puede facturar sin cargar un cliente.
- Si el cliente paga en **efectivo** en el momento, tiene que haber al menos una **caja activa** (**Finanzas → Cajas**).

## Pasos

1. Andá a **Ventas → Facturas** y hacé clic en **Nueva factura**.

   ![Listado de facturas](/capturas/ventas/facturas-lista.png)
2. Elegí el diseño de la pantalla, arriba a la derecha:
   - **Clásico**: formulario completo, para ventas con varios datos.
   - **Mostrador**: pensado para vender rápido con lector de código de barras. Escribir `3*código` suma 3 unidades de ese producto. Ver [Vender en modo Mostrador](#vender-en-modo-mostrador).
3. **Cliente.** Buscalo por nombre o CUIT. Si lo dejás vacío, la venta es a **Consumidor Final** y podés cargar el nombre y DNI del comprador si hace falta.
   Al elegir un cliente, el sistema completa solo la **condición de venta** que tiene configurada.
4. **Tipo de comprobante.** Se sugiere según la condición frente al IVA del cliente (A, B o C). Podés cambiarlo.
5. **Fecha de emisión.** Por defecto es hoy. Se puede adelantar hasta **5 días** para venta de bienes y hasta **10 días** si marcás **Comprobante de servicios**.
6. **Ítems.** Para cada producto cargá la cantidad. El precio unitario y el IVA se completan desde el catálogo.
   - Si escribís el **Total de la línea**, el precio unitario se recalcula solo. Sirve para cerrar un precio final redondo.
   - Debajo de cada producto ves el **disponible** («Disp.»). Si no alcanza aparece **Sin stock suficiente**.

   ![Factura a cuenta corriente para Almacén Don Pepe, en diseño Clásico](/capturas/ventas/factura-formulario.png)
7. **Descuento** (opcional): un porcentaje o un monto sobre el total.
8. **Descontar stock al crear:**
   - Tildado: el stock se descuenta en el momento.
   - Destildado: el stock queda **reservado** y se descuenta cuando se entrega la mercadería con un remito. Ver [Remitos y entrega de mercadería](./remitos).

   Si tenés más de un depósito, elegí de cuál sale en **Depósito de stock**.
9. **Condición de venta:**

   | Opción | Qué significa |
   |---|---|
   | Contado, Contra entrega, A convenir | Venta de contado: no genera deuda en la cuenta corriente. |
   | 15, 30, 45, 60, 90 o 120 días | Venta a plazo: va a la cuenta corriente y la **fecha de vencimiento** se calcula sola. |
   | Cuenta Corriente | Va a la cuenta corriente del cliente. |

10. **Registrar pago al crear** (solo en ventas de contado): tildalo para cobrar en el mismo paso. Elegís el medio de pago y la caja o cuenta bancaria. Con efectivo podés cargar lo **recibido** y el sistema calcula el **vuelto**.
11. Elegí cómo guardar con el botón de abajo:

    | Botón | Qué hace |
    |---|---|
    | **Crear y emitir** | Emite la factura: descuenta o reserva stock e impacta en la cuenta corriente. No pide CAE a ARCA. |
    | **Crear y facturar en ARCA** | Emite la factura y obtiene el **CAE** en un solo paso. |
    | **Guardar borrador** | La guarda sin efectos. Se puede editar y emitir después. |

## Vender en modo Mostrador

En el diseño **Mostrador** la pantalla está pensada para la caja del supermercado: se escanea, se cobra y queda lista para el cliente siguiente.

![Venta de mostrador a Consumidor Final: leche, pan lactal, yerba y agua](/capturas/ventas/factura-mostrador.png)

1. Escaneá cada producto o escribí su código y apretá Enter. `3*BEB-002` suma 3 aguas de una vez; con **+** y **−** corregís la cantidad del último.
2. Sin cliente, la venta es a **Consumidor Final**. Revisá el tipo de comprobante: si tu empresa es responsable inscripta, corresponde **Factura B**.
3. Elegí el **medio de pago** (F8). Con efectivo, cargá lo **recibido** o usá los botones de billetes, y el sistema muestra el **vuelto**.
4. Tildá **Pedir CAE a ARCA** si querés la factura electrónica en el momento.
5. Apretá **Cobrar y emitir** (F9). La venta queda emitida y cobrada, y la pantalla se limpia para la siguiente.

Los atajos de teclado figuran debajo de la lista: F1 buscar, F2 cliente, F3 catálogo, F4 descuento, Esc salir.

## Qué pasa después

- **Stock:** baja (o queda reservado) en el depósito elegido. Un **borrador** no mueve stock.
- **Cuenta corriente:** si la venta fue a cuenta corriente o a plazo, la deuda aparece en la cuenta del cliente. Las ventas de contado no generan movimiento.
- **Caja / banco:** si registraste el pago, el ingreso queda en la caja o cuenta elegida y se genera un **recibo**.
- La factura queda en **Ventas → Facturas** con su estado: *Borrador*, *Emitida*, *Parcialmente Pagada* o *Pagada*. Desde el detalle podés imprimirla, enviarla por mail, cobrarla o generar una nota de crédito.

## Errores comunes

**«Una venta a cuenta corriente requiere seleccionar un cliente»**
: Elegiste una condición a plazo o cuenta corriente sin cliente. Elegí el cliente o cambiá la condición a Contado.

**«No hay cajas abiertas: el cobro en efectivo no se va a poder registrar»**
: No hay ninguna caja activa. Creá o reactivá una en **Finanzas → Cajas** (lo hace un administrador), o cobrá con otro medio.

**«Crear y facturar en ARCA» aparece deshabilitado**
: Estás en **modo informal** o **sin conexión a internet**. Usá **Crear y emitir** y pedí el CAE después con **Emitir a ARCA** desde el detalle de la factura.

**La emisión dio error y la factura quedó como borrador**
: No se emitió nada: no hubo movimientos de stock ni de cuenta corriente. Corregí lo que indica el mensaje y emitila desde el detalle.

**La factura se emitió pero el cobro falló**
: La factura es válida. Registrá el cobro desde su detalle: ver [Cobrar una factura](./cobrar-una-factura).

## Ver también

- [Cobrar una factura](./cobrar-una-factura)
- [Cuenta corriente de un cliente](./cuenta-corriente)
- [Emitir una nota de crédito](./nota-de-credito): para corregir o anular una factura ya emitida.
- [Remitos y entrega de mercadería](./remitos): entregar una venta con stock reservado.
- [Presupuestos y órdenes de pedido](./presupuestos-y-pedidos)
- [Emitir facturas ante ARCA](/fiscal/emitir-a-arca): pedir el CAE después, una o varias juntas.
- [Impresión y envío por correo](/configuracion/impresion-y-correo)
- [Glosario](/referencia/glosario): CAE, cuenta corriente, reserva de stock.

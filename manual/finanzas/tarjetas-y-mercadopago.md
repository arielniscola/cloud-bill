# Tarjetas y MercadoPago

::: info Requiere
Tarjetas: módulo **Tarjetas** · rol administrador o vendedor. MercadoPago: módulo **MercadoPago** (según el plan) · rol administrador para configurarlo.
:::

## Tarjetas de crédito y débito

Cargá las tarjetas que aceptás, con el recargo de cada plan de cuotas. Al cobrar con tarjeta, el sistema calcula el recargo solo.

### Configurar una tarjeta

1. Andá a **Finanzas → Tarjetas** y hacé clic en **Nueva tarjeta**.
2. Completá el **Nombre** (Visa, Mastercard…), el **Tipo** (**Crédito** o **Débito**) y, si querés, el **Banco (opcional)**.
3. Agregá los planes de cuotas y el **recargo** de cada uno. Por ejemplo: 1 cuota sin recargo, 3 cuotas con 8 %, 6 cuotas con 15 %. Si no cargás ninguno, se cobra sin recargo.
4. Hacé clic en **Crear tarjeta**.

![Tarjetas con sus recargos por cuotas](/capturas/finanzas/tarjetas.png)

Para dejar de aceptar una tarjeta, desactivala.

### Cobrar con tarjeta

Al cobrar una factura (ver [Cobrar una factura](../ventas/cobrar-una-factura)), elegí **Tarjeta** como método de pago, la tarjeta y la cantidad de cuotas. El sistema muestra el recargo y el total a cobrar.

El recargo **no cancela deuda**: la factura se salda por su importe, y el recargo queda informado en el recibo.

## MercadoPago

Con MercadoPago conectado, podés cobrar una factura con un **link de pago** o un **QR**, y el recibo se registra solo cuando el cliente paga.

### Conectar la cuenta

1. Andá a **Sistema → General → Pagos**.
2. Pegá las credenciales de tu cuenta de MercadoPago (las sacás del panel de desarrolladores de MercadoPago; **¿Cómo obtener las credenciales?** explica dónde están).
3. Elegí el **Modo**: **Sandbox (pruebas)** para probar o **Producción** para cobrar de verdad.
4. Para el QR en el mostrador, completá el ID de la caja creada en el panel de MercadoPago.
5. Guardá.

### Cobrar una factura

1. Abrí la factura, abrí el menú de acciones y elegí **Cobrar con MercadoPago**.
2. Elegí cómo:
   - **Link de pago**: hacé clic en **Copiar link** y mandáselo al cliente por WhatsApp o email.
   - **Pago presencial (posnet)**: mostrale el QR al cliente para que lo escanee con la app de MercadoPago.
3. Cuando el cliente paga, el sistema registra el recibo automáticamente.

### Ver los movimientos

En **Finanzas → MercadoPago** ves el saldo **Disponible** y **En proceso**, y los movimientos de la cuenta por período. Si un pago entró a MercadoPago pero no quedó registrado (por ejemplo, el cliente pagó por otro medio), usá **Vincular pago por ID de MP**: escribí el ID del pago y elegí la factura.

## Errores comunes

**«MercadoPago no está configurado»**
: Faltan las credenciales. Cargalas en **Sistema → General → Pagos**.

**«No se pudo generar el QR»**
: Falta el ID de la caja de MercadoPago en la configuración, o no existe en tu cuenta.

**No veo Tarjetas o MercadoPago en el menú**
: El plan de la empresa no incluye ese módulo.

## Ver también

- [Cobrar una factura](../ventas/cobrar-una-factura)
- [Recibos e imputaciones](../ventas/recibos)

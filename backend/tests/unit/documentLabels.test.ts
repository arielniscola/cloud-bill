import { humanizeDescription, invoiceTypeLabel, paymentMethodLabel } from '../../src/shared/constants/documentLabels';

describe('rótulos de comprobantes y medios de pago', () => {
  it('traduce tipos y medios conocidos y deja pasar los desconocidos', () => {
    expect(invoiceTypeLabel('NOTA_CREDITO_B')).toBe('Nota de Crédito B');
    expect(paymentMethodLabel('BANK_TRANSFER')).toBe('Transferencia bancaria');
    expect(invoiceTypeLabel('OTRO')).toBe('OTRO');
    expect(paymentMethodLabel(null)).toBe('');
  });

  describe('humanizeDescription (movimientos guardados antes del cambio)', () => {
    it.each([
      ['FACTURA_A FA-2026-00000001', 'Factura A FA-2026-00000001'],
      ['Pago BANK_TRANSFER - FACTURA_A FA-2026-00000001 (REC-2026-00000003)',
        'Pago Transferencia bancaria - Factura A FA-2026-00000001 (REC-2026-00000003)'],
      ['Devolución CASH - NOTA_CREDITO_B NB-2026-00000002 (REC-2026-00000009)',
        'Devolución Efectivo - Nota de Crédito B NB-2026-00000002 (REC-2026-00000009)'],
      ['Pago a cuenta REC-2026-00000010: ARS 50000.00 (CASH)', 'Pago a cuenta REC-2026-00000010: ARS 50000.00 (Efectivo)'],
      ['Cancelled: FACTURA_B FB-2026-00000004', 'Anulación Factura B FB-2026-00000004'],
      ['Pago Caja 1 - FACTURA_C FC-2026-00000005 (REC-1)', 'Pago Caja 1 - Factura C FC-2026-00000005 (REC-1)'],
    ])('%s', (input, expected) => {
      expect(humanizeDescription(input)).toBe(expected);
    });

    it('no toca palabras que solo se parecen a un medio de pago (nombres en mayúscula)', () => {
      expect(humanizeDescription('Cobro Factura A FA-1 - CASH & CARRY SRL (REC-1)'))
        .toBe('Cobro Factura A FA-1 - CASH & CARRY SRL (REC-1)');
    });

    it('es idempotente y respeta null', () => {
      const once = humanizeDescription('Pago CARD - FACTURA_A FA-1 (REC-1)');
      expect(humanizeDescription(once)).toBe(once);
      expect(humanizeDescription(null)).toBeNull();
    });
  });
});

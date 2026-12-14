import type { CashMovementConcept, CashMovementDirection } from '../types';

export const CASH_CONCEPT_LABELS: Record<CashMovementConcept, string> = {
  RETIRO: 'Retiro de efectivo',
  DEPOSITO_BANCARIO: 'Depósito bancario',
  GASTO: 'Gasto',
  APORTE: 'Aporte',
  FONDO_CAMBIO: 'Fondo de cambio',
  EXTRACCION_BANCARIA: 'Extracción bancaria',
  OTRO: 'Otro',
  CHEQUE_DEPOSITADO: 'Cheque depositado',
  CHEQUE_RECHAZADO: 'Cheque rechazado',
};

/** Movimientos que genera el sistema al operar cheques: se revierten desde Banco de Cheques, no se anulan a mano. */
export const isChequeConcept = (c: CashMovementConcept) => c === 'CHEQUE_DEPOSITADO' || c === 'CHEQUE_RECHAZADO';

/** Conceptos válidos según el sentido (igual que en el backend). */
export const CASH_CONCEPTS_BY_TYPE: Record<CashMovementDirection, CashMovementConcept[]> = {
  OUT: ['RETIRO', 'DEPOSITO_BANCARIO', 'GASTO', 'OTRO'],
  IN: ['APORTE', 'FONDO_CAMBIO', 'EXTRACCION_BANCARIA', 'OTRO'],
};

/** Conceptos que mueven también una cuenta bancaria. */
export const isBankConcept = (c: CashMovementConcept) => c === 'DEPOSITO_BANCARIO' || c === 'EXTRACCION_BANCARIA';

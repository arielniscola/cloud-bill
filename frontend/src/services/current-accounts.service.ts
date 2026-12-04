import api from './api';
import type {
  CurrentAccount,
  AccountMovement,
  RegisterPaymentDTO,
  SetCreditLimitDTO,
  AccountMovementFilters,
  CurrentAccountStats,
  CurrentAccountSummary,
  Currency,
  ApiResponse,
  PaginatedResponse,
  CustomerCredit,
  CustomerImputation,
} from '../types';

export const currentAccountsService = {
  async getByCustomerId(customerId: string): Promise<CurrentAccount[]> {
    const response = await api.get<ApiResponse<CurrentAccount[]>>(
      `/current-accounts/customer/${customerId}`
    );
    return response.data.data;
  },

  async getBalance(customerId: string, currency?: string): Promise<{ balance: number }> {
    const response = await api.get<ApiResponse<{ balance: number }>>(
      `/current-accounts/customer/${customerId}/balance`,
      { params: { currency } }
    );
    return response.data.data;
  },

  async getMovements(
    customerId: string,
    filters?: AccountMovementFilters & { currency?: string }
  ): Promise<PaginatedResponse<AccountMovement>> {
    const response = await api.get<PaginatedResponse<AccountMovement>>(
      `/current-accounts/customer/${customerId}/movements`,
      { params: filters }
    );
    return response.data;
  },

  /** Pago a cuenta: genera un recibo sin factura (caja/banco según el medio). */
  async registerPayment(
    customerId: string,
    data: RegisterPaymentDTO
  ): Promise<AccountMovement & { recibo?: { id: string; number: string } }> {
    const response = await api.post<ApiResponse<AccountMovement> & { recibo?: { id: string; number: string } }>(
      `/current-accounts/customer/${customerId}/payment`,
      data
    );
    return { ...response.data.data, recibo: response.data.recibo };
  },

  /** Saldo a favor aplicable a facturas (NC con remanente, NC internas, pagos a cuenta). */
  async getImputations(customerId: string): Promise<CustomerImputation[]> {
    const response = await api.get<ApiResponse<CustomerImputation[]>>(`/current-accounts/customer/${customerId}/imputations`);
    return response.data.data;
  },

  /** Borra la imputación (solo ADMIN): reabre la factura y libera el saldo a favor. */
  async deleteImputation(customerId: string, reciboId: string): Promise<void> {
    await api.delete(`/current-accounts/customer/${customerId}/imputations/${reciboId}`);
  },

  async getCredits(customerId: string, currency?: string): Promise<CustomerCredit[]> {
    const response = await api.get<ApiResponse<CustomerCredit[]>>(
      `/current-accounts/customer/${customerId}/credits`,
      { params: { currency } }
    );
    return response.data.data;
  },

  async setCreditLimit(
    customerId: string,
    data: SetCreditLimitDTO
  ): Promise<CurrentAccount> {
    const response = await api.put<ApiResponse<CurrentAccount>>(
      `/current-accounts/customer/${customerId}/credit-limit`,
      data
    );
    return response.data.data;
  },

  /**
   * Antigüedad de la deuda por cliente y cobranza del mes, para el listado.
   * La antigüedad es de la moneda pedida (no mezcla ARS con USD).
   */
  async getStats(currency: Currency = 'ARS'): Promise<CurrentAccountStats> {
    const response = await api.get<ApiResponse<CurrentAccountStats>>('/current-accounts/stats', {
      params: { currency },
    });
    return response.data.data;
  },

  /** Antigüedad y comportamiento de pago de un cliente, para el detalle. */
  async getSummary(customerId: string, currency: Currency = 'ARS'): Promise<CurrentAccountSummary> {
    const response = await api.get<ApiResponse<CurrentAccountSummary>>(
      `/current-accounts/customer/${customerId}/summary`,
      { params: { currency } }
    );
    return response.data.data;
  },

  /** `includeCredit`: suma los saldos a favor del cliente (balance < 0). */
  async getAllWithDebt(includeCredit = false): Promise<CurrentAccount[]> {
    const response = await api.get<ApiResponse<CurrentAccount[]>>('/current-accounts', {
      params: { hasDebt: 'true', ...(includeCredit ? { includeCredit: 'true' } : {}) },
    });
    return response.data.data;
  },
};

export default currentAccountsService;

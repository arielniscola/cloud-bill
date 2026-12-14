import { useState, useEffect, useCallback } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import {
  Edit, Lock, TrendingUp, Activity,
  ArrowUpCircle, ArrowDownCircle, ArrowLeftRight, Printer, XCircle, ShieldAlert, Plus,
} from 'lucide-react';
import toast from 'react-hot-toast';
import { pdf } from '@react-pdf/renderer';
import { Button, Modal, Input, Select } from '../../components/ui';
import { PageHeader, DataTable, ConfirmDialog } from '../../components/shared';
import type { Column } from '../../components/shared/DataTable';
import { cashRegistersService, bankService, appSettingsService, cashMovementReasonsService } from '../../services';
import { useAuthStore } from '../../stores';
import { formatCurrency, formatDate, formatDateTime } from '../../utils/formatters';
import { DEFAULT_PAGE_SIZE } from '../../utils/constants';
import { loadPrintContext, printBlob } from '../../utils/printContext';
import { CASH_CONCEPT_LABELS, CASH_CONCEPTS_BY_TYPE, isBankConcept, isChequeConcept } from '../../utils/cashMovements';
import CashMovementPDF from '../../components/pdf/CashMovementPDF';
import type {
  CashRegister,
  CashRegisterMovement,
  CashRegisterMovementType,
  CashRegisterClose,
  CashRegisterClosePreview,
  CashMovementConcept,
  CashMovementDirection,
  CashMovementReason,
} from '../../types';
import type { BankAccount } from '../../types/bank.types';
import { approvalOutcome } from '../../utils/approvalActions';
import { approvalsService, type ApprovalRequest } from '../../services/approvals.service';
import { useApprovalStore } from '../../stores/approval.store';

// ── Filter components ────────────────────────────────────────────────────────
function CompactDateInput({ label, value, onChange }: {
  label: string;
  value: string;
  onChange: (v: string) => void;
}) {
  return (
    <div className="flex items-center gap-1.5">
      <span className="text-xs text-slate-400 dark:text-slate-500 whitespace-nowrap">{label}</span>
      <input
        type="date"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="text-xs rounded-lg border border-slate-200 dark:border-slate-600 px-2 py-1.5 bg-white dark:bg-slate-700 text-slate-900 dark:text-slate-200 focus:ring-2 focus:ring-primary-500/20 focus:border-primary-400 focus:outline-none"
      />
    </div>
  );
}

function CompactSelect({ value, onChange, options }: {
  value: string;
  onChange: (v: string) => void;
  options: { value: string; label: string }[];
}) {
  return (
    <select
      value={value}
      onChange={(e) => onChange(e.target.value)}
      className="text-xs rounded-lg border border-slate-200 dark:border-slate-600 px-2 py-1.5 bg-white dark:bg-slate-700 text-slate-900 dark:text-slate-200 focus:ring-2 focus:ring-primary-500/20 focus:border-primary-400 focus:outline-none"
    >
      {options.map((o) => (
        <option key={o.value} value={o.value}>{o.label}</option>
      ))}
    </select>
  );
}

// ── Stat card ────────────────────────────────────────────────────────────────
function StatCard({ icon, label, value, color = 'gray', isLoading }: {
  icon: React.ReactNode;
  label: string;
  value: React.ReactNode;
  color?: 'gray' | 'green' | 'red' | 'indigo' | 'blue';
  isLoading?: boolean;
}) {
  const bg: Record<string, string> = {
    gray:  'bg-slate-100 dark:bg-slate-700',
    green: 'bg-emerald-50 dark:bg-emerald-900/30',
    red:   'bg-red-50 dark:bg-red-900/30',
    indigo:'bg-primary-50 dark:bg-primary-900/30',
    blue:  'bg-blue-50 dark:bg-blue-900/30',
  };
  return (
    <div className="bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl p-4">
      <div className="flex items-center gap-3">
        <div className={`w-9 h-9 rounded-lg ${bg[color]} flex items-center justify-center flex-shrink-0`}>
          {icon}
        </div>
        <div className="min-w-0">
          <p className="text-xs text-slate-400 dark:text-slate-500">{label}</p>
          {isLoading ? (
            <div className="h-4 bg-slate-100 dark:bg-slate-700 rounded w-20 mt-1 animate-pulse" />
          ) : (
            <p className="text-sm font-semibold text-slate-900 dark:text-white mt-0.5">{value}</p>
          )}
        </div>
      </div>
    </div>
  );
}

// ── Page skeleton ────────────────────────────────────────────────────────────
function PageSkeleton() {
  return (
    <div className="animate-pulse space-y-6">
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {[1, 2, 3, 4].map((i) => (
          <div key={i} className="bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl p-4 h-20" />
        ))}
      </div>
      <div className="bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl h-64" />
    </div>
  );
}

// ── Main component ───────────────────────────────────────────────────────────
export default function CashRegisterDetailPage() {
  const { id }   = useParams<{ id: string }>();
  const navigate = useNavigate();

  const [cashRegister, setCashRegister]   = useState<CashRegister | null>(null);
  const [movements, setMovements]         = useState<CashRegisterMovement[]>([]);
  const [closes, setCloses]               = useState<CashRegisterClose[]>([]);
  const [preview, setPreview]             = useState<CashRegisterClosePreview | null>(null);

  const [isLoadingMovements, setIsLoadingMovements] = useState(true);
  const [isLoadingCloses, setIsLoadingCloses]       = useState(true);
  const [isLoadingPreview, setIsLoadingPreview]     = useState(true);

  // Paginación movimientos
  const [page, setPage]   = useState(1);
  const [limit, setLimit] = useState(DEFAULT_PAGE_SIZE);
  const [total, setTotal] = useState(0);

  // Paginación cierres
  const [closesPage, setClosesPage]   = useState(1);
  const [closesTotal, setClosesTotal] = useState(0);
  const closesLimit = DEFAULT_PAGE_SIZE;

  // Filtros
  const [filterType, setFilterType]           = useState<CashRegisterMovementType | ''>('');
  const [filterStartDate, setFilterStartDate] = useState('');
  const [filterEndDate, setFilterEndDate]     = useState('');
  const [filterReasonId, setFilterReasonId]   = useState('');

  // Modal cierre
  const [isCloseModalOpen, setIsCloseModalOpen]         = useState(false);
  const [closeModalPreview, setCloseModalPreview]       = useState<CashRegisterClosePreview | null>(null);
  const [isLoadingModalPreview, setIsLoadingModalPreview] = useState(false);
  const [closeNotes, setCloseNotes] = useState('');
  const [isClosing, setIsClosing]   = useState(false);

  // Modal retiro / ingreso manual
  const { user } = useAuthStore();
  const canCancelManual = user?.role === 'SUPER_ADMIN' || user?.role === 'ADMIN' || user?.role === 'OWNER';
  const [isCashModalOpen, setIsCashModalOpen] = useState(false);
  const [cashType, setCashType]               = useState<CashMovementDirection>('OUT');
  const [cashConcept, setCashConcept]         = useState<CashMovementConcept>('RETIRO');
  const [cashAmount, setCashAmount]           = useState('');
  const [cashPerson, setCashPerson]           = useState('');
  const [cashNotes, setCashNotes]             = useState('');
  const [cashBankId, setCashBankId]           = useState('');
  const [cashReasonId, setCashReasonId]       = useState('');
  // Catálogo de motivos de la empresa (Combustible, Viáticos…), solo activos.
  const [reasons, setReasons]                 = useState<CashMovementReason[]>([]);
  const [newReasonName, setNewReasonName]     = useState<string | null>(null);
  const [isSavingReason, setIsSavingReason]   = useState(false);
  const [printAfterSave, setPrintAfterSave]   = useState(true);
  const [isSavingCash, setIsSavingCash]       = useState(false);
  const [bankAccounts, setBankAccounts]       = useState<BankAccount[]>([]);
  const [cancelTarget, setCancelTarget]       = useState<CashRegisterMovement | null>(null);
  // Anulaciones esperando al Dueño, por id de movimiento de caja (bloquean la fila).
  const [pendingApprovals, setPendingApprovals] = useState<Record<string, ApprovalRequest>>({});
  const approvalVersion = useApprovalStore((s) => s.version);
  const [isCancellingCash, setIsCancellingCash] = useState(false);
  const [printingId, setPrintingId]           = useState<string | null>(null);
  const [printFormat, setPrintFormat]         = useState<'A4' | 'THERMAL_80MM'>('A4');

  useEffect(() => {
    appSettingsService.get()
      .then((s) => setPrintFormat(s.printFormatCashMovement === 'THERMAL_80MM' ? 'THERMAL_80MM' : 'A4'))
      .catch(() => {});
  }, []);

  // Load caja
  useEffect(() => {
    if (!id) return;
    cashRegistersService.getById(id)
      .then(setCashRegister)
      .catch(() => navigate('/cash-registers'));
  }, [id, navigate]);

  // Load current-period preview for stat cards
  useEffect(() => {
    if (!id) return;
    cashRegistersService
      .getClosePreview(id)
      .then(setPreview)
      .catch(() => {})
      .finally(() => setIsLoadingPreview(false));
  }, [id]);

  // Movimientos
  const fetchMovements = useCallback(async () => {
    if (!id) return;
    setIsLoadingMovements(true);
    try {
      const response = await cashRegistersService.getMovements(id, {
        page,
        limit,
        ...(filterType      && { type: filterType }),
        ...(filterStartDate && { startDate: filterStartDate }),
        ...(filterEndDate   && { endDate: filterEndDate }),
        ...(filterReasonId  && { reasonId: filterReasonId }),
      });
      setMovements(response.data);
      setTotal(response.total);
    } catch {
      toast.error('Error al cargar movimientos');
    } finally {
      setIsLoadingMovements(false);
    }
  }, [id, page, limit, filterType, filterStartDate, filterEndDate, filterReasonId]);

  useEffect(() => { fetchMovements(); }, [fetchMovements]);

  useEffect(() => {
    const ids = movements.filter((m) => m.cashMovement?.status === 'ACTIVE').map((m) => m.cashMovement!.id);
    if (!ids.length) { setPendingApprovals({}); return; }
    let alive = true;
    approvalsService
      .getOpenForEntities('CASH_MOVEMENT', ids)
      .then((rows) => { if (alive) setPendingApprovals(Object.fromEntries(rows.map((r) => [r.entityId, r]))); })
      .catch(() => { /* sin la marca, el backend igual rechaza una segunda solicitud */ });
    return () => { alive = false; };
  }, [movements, approvalVersion]);

  // Cierres
  const fetchCloses = useCallback(async () => {
    if (!id) return;
    setIsLoadingCloses(true);
    try {
      const response = await cashRegistersService.getCloses(id, { page: closesPage, limit: closesLimit });
      setCloses(response.data);
      setClosesTotal(response.total);
    } catch {
      toast.error('Error al cargar cierres');
    } finally {
      setIsLoadingCloses(false);
    }
  }, [id, closesPage, closesLimit]);

  useEffect(() => { fetchCloses(); }, [fetchCloses]);

  const clearFilters = () => {
    setFilterType('');
    setFilterReasonId('');
    setFilterStartDate('');
    setFilterEndDate('');
    setPage(1);
  };

  const hasActiveFilters = !!(filterType || filterStartDate || filterEndDate || filterReasonId);

  const loadReasons = useCallback(() => {
    cashMovementReasonsService.getAll().then(setReasons).catch(() => {});
  }, []);
  useEffect(() => { loadReasons(); }, [loadReasons]);

  const reasonsFor = (type: CashMovementDirection) => reasons.filter((r) => r.type === 'BOTH' || r.type === type);

  const handleCreateReason = async () => {
    const name = (newReasonName ?? '').trim();
    if (name.length < 2) { toast.error('Ingresá el nombre del motivo'); return; }
    setIsSavingReason(true);
    try {
      const created = await cashMovementReasonsService.create({ name, type: cashType });
      setReasons((prev) => [...prev, created].sort((a, b) => a.name.localeCompare(b.name, 'es')));
      setCashReasonId(created.id);
      setNewReasonName(null);
    } catch (error: unknown) {
      const err = error as { response?: { data?: { message?: string } } };
      toast.error(err.response?.data?.message || 'No se pudo crear el motivo');
    } finally {
      setIsSavingReason(false);
    }
  };

  const refreshPreview = () => {
    if (!id) return;
    setIsLoadingPreview(true);
    cashRegistersService.getClosePreview(id)
      .then(setPreview)
      .catch(() => {})
      .finally(() => setIsLoadingPreview(false));
  };

  // ── Retiro / ingreso manual ──────────────────────────────────────────────
  const openCashModal = (type: CashMovementDirection = 'OUT') => {
    setCashType(type);
    setCashConcept(CASH_CONCEPTS_BY_TYPE[type][0]);
    setCashAmount('');
    setCashPerson('');
    setCashNotes('');
    setCashBankId('');
    setCashReasonId('');
    setNewReasonName(null);
    setIsCashModalOpen(true);
    if (bankAccounts.length === 0) {
      bankService.getAll()
        .then((all) => setBankAccounts(all.filter((b) => b.isActive && b.currency === 'ARS')))
        .catch(() => {});
    }
  };

  const changeCashType = (type: CashMovementDirection) => {
    setCashType(type);
    setCashConcept(CASH_CONCEPTS_BY_TYPE[type][0]);
    setCashBankId('');
    // Un motivo solo de egresos no sirve para un ingreso (y viceversa).
    setCashReasonId((prev) => (reasons.find((r) => r.id === prev && (r.type === 'BOTH' || r.type === type)) ? prev : ''));
  };

  const thermalUrl = (movementId: string) => `/print/cash-movement/${id}/${movementId}`;
  const THERMAL_WINDOW = 'width=420,height=700,scrollbars=yes';

  const printCashMovement = async (movementId: string) => {
    if (!id) return;
    if (printFormat === 'THERMAL_80MM') {
      window.open(thermalUrl(movementId), '_blank', THERMAL_WINDOW);
      return;
    }
    setPrintingId(movementId);
    try {
      const [movement, ctx] = await Promise.all([
        cashRegistersService.getCashMovement(id, movementId),
        loadPrintContext(),
      ]);
      const blob = await pdf(<CashMovementPDF movement={movement} ctx={ctx} />).toBlob();
      printBlob(blob);
    } catch {
      toast.error('Error al generar el comprobante');
    } finally {
      setPrintingId(null);
    }
  };

  const handleSaveCash = async () => {
    if (!id) return;
    const amount = Number(cashAmount.replace(',', '.'));
    if (!amount || amount <= 0) { toast.error('Ingresá un importe mayor a 0'); return; }
    if (isBankConcept(cashConcept) && !cashBankId) { toast.error('Elegí la cuenta bancaria'); return; }
    // El ticket se abre en una ventana nueva: hay que abrirla durante el click
    // (antes del await) o el navegador la bloquea como popup.
    const ticketWin = printAfterSave && printFormat === 'THERMAL_80MM'
      ? window.open('', '_blank', THERMAL_WINDOW)
      : null;
    setIsSavingCash(true);
    try {
      const movement = await cashRegistersService.createCashMovement(id, {
        type: cashType,
        concept: cashConcept,
        amount,
        personName: cashPerson.trim() || undefined,
        notes: cashNotes.trim() || undefined,
        bankAccountId: isBankConcept(cashConcept) ? cashBankId : undefined,
        reasonId: cashReasonId || undefined,
      });
      toast.success(`${cashType === 'OUT' ? 'Retiro' : 'Ingreso'} ${movement.number} registrado`);
      setIsCashModalOpen(false);
      fetchMovements();
      refreshPreview();
      if (ticketWin) ticketWin.location.href = thermalUrl(movement.id);
      else if (printAfterSave) printCashMovement(movement.id);
    } catch (error: unknown) {
      ticketWin?.close();
      const err = error as { response?: { data?: { message?: string } } };
      toast.error(err.response?.data?.message || 'Error al registrar el movimiento');
    } finally {
      setIsSavingCash(false);
    }
  };

  const handleCancelCash = async () => {
    if (!id || !cancelTarget?.cashMovement) return;
    setIsCancellingCash(true);
    try {
      await cashRegistersService.cancelCashMovement(id, cancelTarget.cashMovement.id);
      toast.success(`Movimiento ${cancelTarget.cashMovement.number} anulado`);
      setCancelTarget(null);
      fetchMovements();
      refreshPreview();
    } catch (error: unknown) {
      if (approvalOutcome(error)) { setCancelTarget(null); return; }
      const err = error as { response?: { data?: { message?: string } } };
      toast.error(err.response?.data?.message || 'Error al anular el movimiento');
    } finally {
      setIsCancellingCash(false);
    }
  };

  // Open close modal
  const openCloseModal = async () => {
    if (!id) return;
    setCloseNotes('');
    setCloseModalPreview(null);
    setIsCloseModalOpen(true);
    setIsLoadingModalPreview(true);
    try {
      const p = await cashRegistersService.getClosePreview(id);
      setCloseModalPreview(p);
    } catch {
      toast.error('Error al cargar vista previa del cierre');
      setIsCloseModalOpen(false);
    } finally {
      setIsLoadingModalPreview(false);
    }
  };

  const handleClose = async () => {
    if (!id) return;
    setIsClosing(true);
    try {
      await cashRegistersService.createClose(id, { notes: closeNotes || undefined });
      toast.success('Cierre registrado correctamente');
      setIsCloseModalOpen(false);
      fetchMovements();
      fetchCloses();
      refreshPreview();
    } catch {
      toast.error('Error al registrar el cierre');
    } finally {
      setIsClosing(false);
    }
  };

  // ── Movement columns ─────────────────────────────────────────────────────
  const movementColumns: Column<CashRegisterMovement>[] = [
    {
      key: 'createdAt',
      header: 'Fecha',
      render: (mov) => {
        const dt = new Date(mov.createdAt);
        return (
          <div>
            <p className="text-sm text-slate-800 dark:text-slate-200 tabular-nums">
              {dt.toLocaleDateString('es-AR', { day: '2-digit', month: '2-digit', year: 'numeric' })}
            </p>
            <p className="text-xs text-slate-400 dark:text-slate-500 tabular-nums">
              {dt.toLocaleTimeString('es-AR', { hour: '2-digit', minute: '2-digit' })}
            </p>
          </div>
        );
      },
    },
    {
      key: 'customer',
      header: 'Cliente / Descripción',
      render: (mov) => (
        <div>
          {mov.currentAccount?.customer?.name && (
            <p className="text-sm font-medium text-slate-800 dark:text-slate-200">{mov.currentAccount.customer.name}</p>
          )}
          <p className={`text-xs ${mov.currentAccount?.customer?.name ? 'text-slate-400 dark:text-slate-500' : 'text-sm text-slate-700 dark:text-slate-300'}`}>
            {mov.description}
          </p>
        </div>
      ),
    },
    {
      key: 'invoice',
      header: 'Comprobante',
      render: (mov) =>
        mov.invoice || mov.cashMovement ? (
          <span className="text-xs font-mono font-semibold bg-slate-100 dark:bg-slate-700 text-slate-700 dark:text-slate-300 px-2 py-0.5 rounded-lg">
            {mov.invoice?.number ?? mov.cashMovement?.number}
          </span>
        ) : (
          <span className="text-slate-300 dark:text-slate-600">—</span>
        ),
    },
    {
      key: 'type',
      header: 'Tipo',
      render: (mov) => mov.cashMovement?.status === 'CANCELLED' ? (
        <span className="inline-flex items-center text-xs font-semibold px-2.5 py-0.5 rounded-full border text-slate-500 dark:text-slate-400 bg-slate-100 dark:bg-slate-700 border-slate-200 dark:border-slate-600">
          Anulado
        </span>
      ) : (
        <span
          className={`inline-flex items-center text-xs font-semibold px-2.5 py-0.5 rounded-full border ${
            mov.type === 'CREDIT'
              ? 'text-emerald-700 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-900/30 border-emerald-200 dark:border-emerald-800'
              : 'text-red-600 dark:text-red-400 bg-red-50 dark:bg-red-900/30 border-red-200 dark:border-red-800'
          }`}
        >
          {mov.type === 'CREDIT' ? 'Ingreso' : 'Egreso'}
        </span>
      ),
    },
    {
      key: 'amount',
      header: 'Monto',
      render: (mov) => (
        <span
          className={`text-sm font-semibold tabular-nums ${
            mov.cashMovement?.status === 'CANCELLED'
              ? 'line-through text-slate-400 dark:text-slate-500'
              : mov.type === 'CREDIT' ? 'text-emerald-700 dark:text-emerald-400' : 'text-red-600 dark:text-red-400'
          }`}
        >
          {mov.type === 'CREDIT' ? '+' : '−'}
          {formatCurrency(mov.amount, mov.currentAccount?.currency ?? 'ARS')}
        </span>
      ),
    },
    {
      key: 'actions',
      header: '',
      render: (mov) =>
        mov.cashMovement ? (
          <div className="flex items-center justify-end gap-1">
            <button
              type="button"
              title="Imprimir comprobante"
              onClick={() => printCashMovement(mov.cashMovement!.id)}
              disabled={printingId === mov.cashMovement.id}
              className="p-1.5 rounded-lg text-slate-400 hover:text-primary-600 hover:bg-primary-50 dark:text-slate-500 dark:hover:text-primary-400 dark:hover:bg-primary-900/30 transition-colors disabled:opacity-50"
            >
              <Printer className="w-4 h-4" />
            </button>
            {pendingApprovals[mov.cashMovement.id] ? (
              <button
                type="button"
                onClick={() => navigate('/approvals')}
                title={`Anulación pedida por ${pendingApprovals[mov.cashMovement.id].requestedByName ?? 'un usuario'}${pendingApprovals[mov.cashMovement.id].reason ? ` — Motivo: ${pendingApprovals[mov.cashMovement.id].reason}` : ''}`}
                className="inline-flex items-center gap-1 rounded-full border border-amber-200 bg-amber-50 px-2 py-0.5 text-xs font-medium text-amber-700 hover:bg-amber-100 dark:border-amber-800 dark:bg-amber-900/30 dark:text-amber-300 dark:hover:bg-amber-900/50 transition-colors"
              >
                <ShieldAlert className="w-3.5 h-3.5" />
                Anulación pendiente
              </button>
            ) : canCancelManual && mov.cashMovement.status === 'ACTIVE' && !isChequeConcept(mov.cashMovement.concept) && (
              <button
                type="button"
                title="Anular"
                onClick={() => setCancelTarget(mov)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 dark:text-slate-500 dark:hover:text-red-400 dark:hover:bg-red-900/30 transition-colors"
              >
                <XCircle className="w-4 h-4" />
              </button>
            )}
          </div>
        ) : null,
    },
  ];

  // ── Close history columns ────────────────────────────────────────────────
  const closeColumns: Column<CashRegisterClose>[] = [
    {
      key: 'closedAt',
      header: 'Fecha de cierre',
      render: (c) => {
        const dt = new Date(c.closedAt);
        return (
          <div>
            <p className="text-sm text-slate-800 dark:text-slate-200 tabular-nums">
              {dt.toLocaleDateString('es-AR', { day: '2-digit', month: '2-digit', year: 'numeric' })}
            </p>
            <p className="text-xs text-slate-400 dark:text-slate-500 tabular-nums">
              {dt.toLocaleTimeString('es-AR', { hour: '2-digit', minute: '2-digit' })}
            </p>
          </div>
        );
      },
    },
    {
      key: 'period',
      header: 'Período',
      render: (c) => (
        <span className="text-xs bg-slate-100 dark:bg-slate-700 text-slate-600 dark:text-slate-400 px-2 py-0.5 rounded-lg whitespace-nowrap">
          {c.fromDate ? formatDate(c.fromDate) : 'Inicio'} → {formatDate(c.closedAt)}
        </span>
      ),
    },
    {
      key: 'movementsCount',
      header: 'Movimientos',
      render: (c) => (
        <span className="text-xs font-semibold bg-primary-50 dark:bg-primary-900/30 text-primary-700 dark:text-primary-400 px-2.5 py-0.5 rounded-full">
          {c.movementsCount}
        </span>
      ),
    },
    {
      key: 'totalIn',
      header: 'Ingresos',
      render: (c) => (
        <span className="text-sm font-semibold text-emerald-700 dark:text-emerald-400 tabular-nums">
          +{formatCurrency(c.totalIn)}
        </span>
      ),
    },
    {
      key: 'totalOut',
      header: 'Egresos',
      render: (c) =>
        c.totalOut > 0 ? (
          <span className="text-sm font-semibold text-red-600 dark:text-red-400 tabular-nums">
            −{formatCurrency(c.totalOut)}
          </span>
        ) : (
          <span className="text-slate-300 dark:text-slate-600">—</span>
        ),
    },
    {
      key: 'netTotal',
      header: 'Neto',
      render: (c) => (
        <span
          className={`text-sm font-bold tabular-nums ${
            c.netTotal >= 0 ? 'text-emerald-700 dark:text-emerald-400' : 'text-red-600 dark:text-red-400'
          }`}
        >
          {formatCurrency(c.netTotal)}
        </span>
      ),
    },
    {
      key: 'user',
      header: 'Realizado por',
      render: (c) =>
        c.user?.name ? (
          <span className="text-sm text-slate-700 dark:text-slate-300">{c.user.name}</span>
        ) : (
          <span className="text-slate-300 dark:text-slate-600">—</span>
        ),
    },
    {
      key: 'notes',
      header: 'Observaciones',
      render: (c) =>
        c.notes ? (
          <span className="text-xs text-slate-500 dark:text-slate-400">{c.notes}</span>
        ) : (
          <span className="text-slate-300 dark:text-slate-600">—</span>
        ),
    },
    {
      key: 'detail',
      header: '',
      render: (c) => (
        <button
          type="button"
          onClick={() => navigate(`/cash-registers/${id}/closes/${c.id}`)}
          className="text-xs font-medium text-primary-600 hover:text-primary-800 dark:text-primary-400 dark:hover:text-primary-300 whitespace-nowrap"
        >
          Ver detalle
        </button>
      ),
    },
  ];

  if (!cashRegister) {
    return (
      <div>
        <PageHeader title="Caja" backTo="/cash-registers" />
        <PageSkeleton />
      </div>
    );
  }

  const lastClose = closes[0] ?? null;

  return (
    <div>
      <PageHeader
        title={cashRegister.name}
        subtitle={cashRegister.description ?? 'Detalle de caja'}
        backTo="/cash-registers"
        actions={
          <div className="flex gap-2">
            <Button variant="outline" onClick={() => navigate(`/cash-registers/${id}/edit`)}>
              <Edit className="w-4 h-4 mr-2" />
              Editar
            </Button>
            <Button variant="outline" onClick={() => openCashModal('OUT')}>
              <ArrowLeftRight className="w-4 h-4 mr-2" />
              Retiro / Ingreso
            </Button>
            <Button onClick={openCloseModal}>
              <Lock className="w-4 h-4 mr-2" />
              Cerrar caja
            </Button>
          </div>
        }
      />

      {/* Stat cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
        <StatCard
          icon={<Activity className="w-4 h-4 text-blue-500 dark:text-blue-400" />}
          label="Último cierre"
          color="blue"
          isLoading={isLoadingCloses}
          value={lastClose ? formatDate(lastClose.closedAt) : 'Sin cierres'}
        />
        <StatCard
          icon={<ArrowUpCircle className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />}
          label="Ingresos (período)"
          color="green"
          isLoading={isLoadingPreview}
          value={preview ? formatCurrency(preview.totalIn) : '—'}
        />
        <StatCard
          icon={<ArrowDownCircle className="w-4 h-4 text-red-500 dark:text-red-400" />}
          label="Egresos (período)"
          color="red"
          isLoading={isLoadingPreview}
          value={preview ? formatCurrency(preview.totalOut) : '—'}
        />
        <StatCard
          icon={<TrendingUp className="w-4 h-4 text-primary-600 dark:text-primary-400" />}
          label="Neto (período)"
          color="indigo"
          isLoading={isLoadingPreview}
          value={
            preview ? (
              <span className={preview.netTotal >= 0 ? 'text-emerald-700 dark:text-emerald-400' : 'text-red-600 dark:text-red-400'}>
                {formatCurrency(preview.netTotal)}
              </span>
            ) : '—'
          }
        />
      </div>

      {/* Movimientos */}
      <div className="bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl overflow-hidden mb-6">
        <div className="px-5 py-4 border-b border-slate-100 dark:border-slate-700">
          <div className="flex items-center justify-between gap-3 flex-wrap">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white">Movimientos</h3>
            <div className="flex items-center gap-2 flex-wrap">
              <CompactDateInput
                label="Desde"
                value={filterStartDate}
                onChange={(v) => { setFilterStartDate(v); setPage(1); }}
              />
              <CompactDateInput
                label="Hasta"
                value={filterEndDate}
                onChange={(v) => { setFilterEndDate(v); setPage(1); }}
              />
              <CompactSelect
                value={filterType}
                onChange={(v) => { setFilterType(v as CashRegisterMovementType | ''); setPage(1); }}
                options={[
                  { value: '',       label: 'Todos los tipos' },
                  { value: 'CREDIT', label: 'Ingresos' },
                  { value: 'DEBIT',  label: 'Egresos' },
                ]}
              />
              {reasons.length > 0 && (
                <CompactSelect
                  value={filterReasonId}
                  onChange={(v) => { setFilterReasonId(v); setPage(1); }}
                  options={[
                    { value: '', label: 'Todos los motivos' },
                    ...reasons.map((r) => ({ value: r.id, label: r.name })),
                  ]}
                />
              )}
              {hasActiveFilters && (
                <button
                  type="button"
                  onClick={clearFilters}
                  className="text-xs text-primary-600 dark:text-primary-400 hover:text-primary-800 dark:hover:text-primary-300 font-medium transition-colors"
                >
                  Limpiar
                </button>
              )}
            </div>
          </div>
        </div>

        <DataTable
          columns={movementColumns}
          data={movements}
          isLoading={isLoadingMovements}
          keyExtractor={(mov) => mov.id}
          emptyMessage="No hay movimientos para esta caja"
          pagination={{
            page,
            totalPages: Math.ceil(total / limit),
            limit,
            total,
            onPageChange: setPage,
            onLimitChange: (newLimit) => { setLimit(newLimit); setPage(1); },
          }}
        />
      </div>

      {/* Historial de cierres */}
      <div className="bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-100 dark:border-slate-700">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-white">Historial de cierres</h3>
        </div>
        <DataTable
          columns={closeColumns}
          data={closes}
          isLoading={isLoadingCloses}
          keyExtractor={(c) => c.id}
          emptyMessage="No hay cierres registrados"
          pagination={{
            page: closesPage,
            totalPages: Math.ceil(closesTotal / closesLimit),
            limit: closesLimit,
            total: closesTotal,
            onPageChange: setClosesPage,
            onLimitChange: () => {},
          }}
        />
      </div>

      {/* Modal retiro / ingreso manual */}
      <Modal
        isOpen={isCashModalOpen}
        onClose={() => setIsCashModalOpen(false)}
        title="Retiro / Ingreso de caja"
        size="sm"
      >
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-2">
            {(['OUT', 'IN'] as const).map((t) => {
              const active = cashType === t;
              return (
                <button
                  key={t}
                  type="button"
                  onClick={() => changeCashType(t)}
                  className={`flex items-center justify-center gap-2 px-3 py-2.5 rounded-xl border text-sm font-medium transition-colors ${
                    active
                      ? t === 'OUT'
                        ? 'border-red-400 bg-red-50 text-red-700 dark:bg-red-900/30 dark:border-red-500 dark:text-red-300'
                        : 'border-emerald-400 bg-emerald-50 text-emerald-700 dark:bg-emerald-900/30 dark:border-emerald-500 dark:text-emerald-300'
                      : 'border-slate-200 dark:border-slate-600 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-700/50'
                  }`}
                >
                  {t === 'OUT' ? <ArrowDownCircle className="w-4 h-4" /> : <ArrowUpCircle className="w-4 h-4" />}
                  {t === 'OUT' ? 'Retiro (egreso)' : 'Ingreso'}
                </button>
              );
            })}
          </div>

          <Select
            label="Concepto"
            value={cashConcept}
            onChange={(v) => { setCashConcept(v as CashMovementConcept); setCashBankId(''); }}
            options={CASH_CONCEPTS_BY_TYPE[cashType].map((c) => ({ value: c, label: CASH_CONCEPT_LABELS[c] }))}
          />

          {newReasonName === null ? (
            <div>
              <Select
                label="Motivo (opcional)"
                value={cashReasonId}
                onChange={setCashReasonId}
                placeholder={reasonsFor(cashType).length ? 'Sin motivo' : 'No hay motivos cargados'}
                options={[
                  { value: '', label: 'Sin motivo' },
                  ...reasonsFor(cashType).map((r) => ({ value: r.id, label: r.name })),
                ]}
              />
              <button
                type="button"
                onClick={() => setNewReasonName('')}
                className="mt-1.5 inline-flex items-center gap-1 text-xs font-medium text-primary-600 hover:text-primary-800 dark:text-primary-400 dark:hover:text-primary-300"
              >
                <Plus className="w-3.5 h-3.5" /> Nuevo motivo
              </button>
            </div>
          ) : (
            <div>
              <Input
                label={`Nuevo motivo de ${cashType === 'OUT' ? 'retiro' : 'ingreso'}`}
                placeholder="Ej.: Combustible, Viáticos…"
                value={newReasonName}
                autoFocus
                onChange={(e) => setNewReasonName(e.target.value)}
                onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); handleCreateReason(); } }}
              />
              <div className="mt-2 flex gap-2">
                <Button size="sm" onClick={handleCreateReason} isLoading={isSavingReason}>Agregar</Button>
                <Button size="sm" variant="ghost" onClick={() => setNewReasonName(null)}>Cancelar</Button>
              </div>
            </div>
          )}

          {isBankConcept(cashConcept) && (
            <Select
              label={cashConcept === 'DEPOSITO_BANCARIO' ? 'Cuenta donde se deposita' : 'Cuenta de la que se extrae'}
              value={cashBankId}
              onChange={setCashBankId}
              placeholder={bankAccounts.length ? 'Seleccionar cuenta...' : 'No hay cuentas bancarias en ARS'}
              options={bankAccounts.map((b) => ({ value: b.id, label: `${b.bank} · ${b.name}${b.accountNumber ? ` (${b.accountNumber})` : ''}` }))}
            />
          )}

          <Input
            label="Importe"
            type="number"
            min={0}
            step="0.01"
            placeholder="0,00"
            value={cashAmount}
            onChange={(e) => setCashAmount(e.target.value)}
          />

          <Input
            label={cashType === 'OUT' ? 'Retirado por (opcional)' : 'Entregado por (opcional)'}
            placeholder="Nombre de quien se lleva / trae la plata"
            value={cashPerson}
            onChange={(e) => setCashPerson(e.target.value)}
          />

          <Input
            label="Observaciones (opcional)"
            placeholder="Detalle..."
            value={cashNotes}
            onChange={(e) => setCashNotes(e.target.value)}
          />

          <label className="flex items-center gap-2 text-sm text-slate-700 dark:text-slate-300 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={printAfterSave}
              onChange={(e) => setPrintAfterSave(e.target.checked)}
              className="rounded border-slate-300 dark:border-slate-600 text-primary-600 focus:ring-primary-500"
            />
            Imprimir comprobante al guardar ({printFormat === 'THERMAL_80MM' ? 'ticket 80mm' : 'A4'})
          </label>

          <div className="flex gap-3 pt-1">
            <Button onClick={handleSaveCash} isLoading={isSavingCash}>
              {cashType === 'OUT' ? 'Registrar retiro' : 'Registrar ingreso'}
            </Button>
            <Button type="button" variant="outline" onClick={() => setIsCashModalOpen(false)}>
              Cancelar
            </Button>
          </div>
        </div>
      </Modal>

      <ConfirmDialog
        isOpen={!!cancelTarget}
        onClose={() => setCancelTarget(null)}
        onConfirm={handleCancelCash}
        title="Anular movimiento de caja"
        message={`¿Anular ${cancelTarget?.cashMovement?.number ?? ''} por ${cancelTarget ? formatCurrency(cancelTarget.amount) : ''}? Deja de contar en la caja${cancelTarget?.cashMovement && isBankConcept(cancelTarget.cashMovement.concept) ? ' y se revierte el movimiento bancario' : ''}.`}
        confirmText="Anular"
        isLoading={isCancellingCash}
      />

      {/* Modal cierre de caja */}
      <Modal
        isOpen={isCloseModalOpen}
        onClose={() => setIsCloseModalOpen(false)}
        title="Cerrar caja"
        size="sm"
      >
        {isLoadingModalPreview ? (
          <div className="py-10 flex flex-col items-center gap-3">
            <div className="w-8 h-8 border-2 border-primary-200 dark:border-primary-800 border-t-primary-600 dark:border-t-primary-400 rounded-full animate-spin" />
            <p className="text-sm text-slate-500 dark:text-slate-400">Calculando totales...</p>
          </div>
        ) : closeModalPreview ? (
          <div className="space-y-4">
            {/* Period label */}
            <div className="text-xs text-slate-500 dark:text-slate-400 bg-slate-50 dark:bg-slate-700/50 rounded-lg px-3 py-2 border border-slate-100 dark:border-slate-600">
              Período:{' '}
              <span className="font-medium text-slate-700 dark:text-slate-300">
                {closeModalPreview.fromDate
                  ? `desde ${formatDateTime(closeModalPreview.fromDate)}`
                  : 'desde el inicio'}
                {' '}hasta ahora
              </span>
            </div>

            {/* Stats grid */}
            <div className="grid grid-cols-2 gap-3">
              <div className="bg-blue-50 dark:bg-blue-900/30 border border-blue-100 dark:border-blue-800 rounded-xl p-3 text-center">
                <p className="text-xs text-slate-500 dark:text-slate-400 mb-1">Movimientos</p>
                <p className="text-2xl font-bold text-blue-700 dark:text-blue-400">{closeModalPreview.movementsCount}</p>
              </div>
              <div className="bg-emerald-50 dark:bg-emerald-900/30 border border-emerald-100 dark:border-emerald-800 rounded-xl p-3 text-center">
                <p className="text-xs text-slate-500 dark:text-slate-400 mb-1">Ingresos</p>
                <p className="text-base font-bold text-emerald-700 dark:text-emerald-400 tabular-nums">
                  {formatCurrency(closeModalPreview.totalIn)}
                </p>
              </div>
              <div className="bg-red-50 dark:bg-red-900/30 border border-red-100 dark:border-red-800 rounded-xl p-3 text-center">
                <p className="text-xs text-slate-500 dark:text-slate-400 mb-1">Egresos</p>
                <p className="text-base font-bold text-red-700 dark:text-red-400 tabular-nums">
                  {formatCurrency(closeModalPreview.totalOut)}
                </p>
              </div>
              <div
                className={`border rounded-xl p-3 text-center ${
                  closeModalPreview.netTotal >= 0
                    ? 'bg-emerald-100 dark:bg-emerald-900/40 border-emerald-200 dark:border-emerald-800'
                    : 'bg-red-100 dark:bg-red-900/40 border-red-200 dark:border-red-800'
                }`}
              >
                <p className="text-xs text-slate-500 dark:text-slate-400 mb-1">Neto</p>
                <p
                  className={`text-base font-bold tabular-nums ${
                    closeModalPreview.netTotal >= 0 ? 'text-emerald-800 dark:text-emerald-300' : 'text-red-800 dark:text-red-300'
                  }`}
                >
                  {formatCurrency(closeModalPreview.netTotal)}
                </p>
              </div>
            </div>

            <Input
              label="Observaciones (opcional)"
              placeholder="Notas del cierre..."
              value={closeNotes}
              onChange={(e) => setCloseNotes(e.target.value)}
            />

            <div className="flex gap-3 pt-1">
              <Button onClick={handleClose} isLoading={isClosing}>
                <Lock className="w-4 h-4 mr-2" />
                Confirmar cierre
              </Button>
              <Button type="button" variant="outline" onClick={() => setIsCloseModalOpen(false)}>
                Cancelar
              </Button>
            </div>
          </div>
        ) : null}
      </Modal>
    </div>
  );
}

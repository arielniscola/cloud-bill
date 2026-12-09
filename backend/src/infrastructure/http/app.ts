import 'reflect-metadata';
import express, { Application } from 'express';
import cors from 'cors';
import helmet from 'helmet';
import { errorMiddleware } from './middlewares/errorMiddleware';
import { requestLogger } from './middlewares/requestLogger';
import { env } from '../config/env';
import { authRoutes } from './routes/authRoutes';
import { customerRoutes } from './routes/customerRoutes';
import { productRoutes } from './routes/productRoutes';
import { uploadRoutes } from './routes/uploadRoutes';
import { rubroRoutes } from './routes/rubroRoutes';
import { warehouseRoutes } from './routes/warehouseRoutes';
import { stockRoutes } from './routes/stockRoutes';
import { invoiceRoutes } from './routes/invoiceRoutes';
import { currentAccountRoutes } from './routes/currentAccountRoutes';
import { remitoRoutes } from './routes/remitoRoutes';
import { cashRegisterRoutes } from './routes/cashRegisterRoutes';
import { activityLogRoutes } from './routes/activityLogRoutes';
import { afipRoutes } from './routes/afipRoutes';
import { ivaRoutes } from './routes/ivaRoutes';
import { supplierRoutes } from './routes/supplierRoutes';
import { purchaseRoutes } from './routes/purchaseRoutes';
import { purchaseInvoiceRoutes } from './routes/purchaseInvoiceRoutes';
import { dashboardRoutes } from './routes/dashboardRoutes';
import { brandRoutes } from './routes/brandRoutes';
import { budgetRoutes } from './routes/budgetRoutes';
import { appSettingsRoutes } from './routes/appSettingsRoutes';
import { stockIntelligenceRoutes } from './routes/stockIntelligenceRoutes';
import { reciboRoutes } from './routes/reciboRoutes';
import { recurringInvoiceRoutes } from './routes/recurringInvoiceRoutes';
import { ordenPedidoRoutes } from './routes/ordenPedidoRoutes';
import { purchaseRemitoRoutes } from './routes/purchaseRemitoRoutes';
import { userRoutes } from './routes/userRoutes';
import { companyRoutes } from './routes/companyRoutes';
import { ordenPagoRoutes } from './routes/ordenPagoRoutes';
import { bankRoutes } from './routes/bankRoutes';
import { searchRoutes } from './routes/searchRoutes';
import { remindersRoutes } from './routes/remindersRoutes';
import { catalogRoutes } from './routes/catalogRoutes';
import { reportsRoutes } from './routes/reportsRoutes';
import { mpRoutes } from './routes/mpRoutes';
import { cardRoutes } from './routes/cardRoutes';
import { bancoRoutes } from './routes/bancoRoutes';
import { agroRoutes } from './routes/agroRoutes';
import { provinciaRoutes } from './routes/provinciaRoutes';
import { localidadRoutes } from './routes/localidadRoutes';
import { chequeraRoutes } from './routes/chequeraRoutes';
import { categoryRoutes } from './routes/categoryRoutes';
import { productVariantRoutes, productVariantStandaloneRoutes } from './routes/productVariantRoutes';
import { productCustomFieldRoutes } from './routes/productCustomFieldRoutes';
import { internalNoteRoutes } from './routes/internalNoteRoutes';
import { accountingRoutes } from './routes/accountingRoutes';
import { pdvRoutes } from './routes/pdvRoutes';
import { chequeRoutes } from './routes/chequeRoutes';
import { chequeEgresoReasonRoutes } from './routes/chequeEgresoReasonRoutes';
import { exchangeRateRoutes } from './routes/exchangeRateRoutes';
import { fiscalModeMiddleware } from './middlewares/fiscalModeMiddleware';
import { approvalRoutes } from './routes/approvalRoutes';
import { pushRoutes } from './routes/pushRoutes';
import { cashMovementReasonRoutes } from './routes/cashMovementReasonRoutes';

const LARGE_BODY_PATH = /\/(import|send-email|bulk[^/]*)$/;

/**
 * El navegador manda `Origin` también en los POST al mismo sitio. En la
 * instalación local la app se abre desde otras PC de la red por IP o por nombre
 * de máquina y nginx reenvía el Host original: si coincide con el del Origin,
 * el pedido no es cross-origin y no hay nada que autorizar.
 */
function isSameOrigin(origin: string, host: string | undefined): boolean {
  if (!host) return false;
  try {
    return new URL(origin).host === host;
  } catch {
    return false;
  }
}

export function createApp(): Application {
  const app = express();

  // IP real del cliente detrás del proxy (la usa el rate limit del login).
  app.set('trust proxy', env.TRUST_PROXY);

  // Security headers
  app.use(helmet());

  // Middleware
  const allowedOrigins = process.env.ALLOWED_ORIGINS
    ? process.env.ALLOWED_ORIGINS.split(',').map((o) => o.trim())
    : ['*'];

  app.use(
    cors((req, callback) => {
      const origin = req.headers.origin;
      // Allow requests with no origin (mobile apps, Postman, server-to-server)
      if (!origin || allowedOrigins.includes(origin) || isSameOrigin(origin, req.headers.host)) {
        return callback(null, { origin: true, credentials: true });
      }
      callback(new Error(`CORS: origin ${origin} not allowed`));
    })
  );
  app.use(requestLogger);

  // El body se parsea antes de autenticar, así que el tope general es chico.
  // Solo las rutas que de verdad mandan mucho aceptan 20mb: importaciones y
  // actualizaciones masivas (miles de filas) y los envíos por mail (PDF en base64).
  const smallJson = express.json({ limit: '1mb' });
  const largeJson = express.json({ limit: '20mb' });
  app.use((req, res, next) => (LARGE_BODY_PATH.test(req.path) ? largeJson : smallJson)(req, res, next));
  app.use(express.urlencoded({ extended: true, limit: '1mb' }));
  app.use(fiscalModeMiddleware);

  // Health check
  // Se expone tambien bajo /api porque es el unico prefijo que nginx proxea
  // (y el unico que cubre VITE_API_URL): el ping de conectividad de la PWA
  // necesita una ruta que llegue al backend por los dos caminos.
  const health = (_req: express.Request, res: express.Response) => {
    res.json({ status: 'ok', timestamp: new Date().toISOString() });
  };
  app.get('/health', health);
  app.get('/api/health', health);

  // Routes
  app.use('/api/auth', authRoutes);
  app.use('/api/customers', customerRoutes);
  app.use('/api/products/:productId/variants', productVariantRoutes);
  app.use('/api/product-variants', productVariantStandaloneRoutes);
  app.use('/api/products', productRoutes);
  app.use('/api/uploads', uploadRoutes);
  app.use('/api/rubros', rubroRoutes);
  app.use('/api/warehouses', warehouseRoutes);
  app.use('/api/stock', stockRoutes);
  app.use('/api/invoices', invoiceRoutes);
  app.use('/api/current-accounts', currentAccountRoutes);
  app.use('/api/remitos', remitoRoutes);
  app.use('/api/cash-registers', cashRegisterRoutes);
  app.use('/api/activity-logs', activityLogRoutes);
  app.use('/api/afip', afipRoutes);
  app.use('/api/iva', ivaRoutes);
  app.use('/api/suppliers', supplierRoutes);
  app.use('/api/purchases', purchaseRoutes);
  app.use('/api/purchase-invoices', purchaseInvoiceRoutes);
  app.use('/api/dashboard', dashboardRoutes);
  app.use('/api/brands', brandRoutes);
  app.use('/api/budgets', budgetRoutes);
  app.use('/api/app-settings', appSettingsRoutes);
  app.use('/api/stock-intelligence', stockIntelligenceRoutes);
  app.use('/api/recibos', reciboRoutes);
  app.use('/api/recurring-invoices', recurringInvoiceRoutes);
  app.use('/api/orden-pedidos', ordenPedidoRoutes);
  app.use('/api/purchase-remitos', purchaseRemitoRoutes);
  app.use('/api/users', userRoutes);
  app.use('/api/companies', companyRoutes);
  app.use('/api/orden-pagos', ordenPagoRoutes);
  app.use('/api/banks', bankRoutes);
  app.use('/api/search', searchRoutes);
  app.use('/api/reminders', remindersRoutes);
  // `/api/sync` DESMONTADO: alimentaba la instalación local (retirada, la
  // reemplazó la PWA) y su export entregaba a cualquier ADMIN los hashes de
  // contraseñas, el certificado y la clave privada de ARCA. El código queda en
  // routes/syncRoutes.ts + controllers/SyncController.ts; no volver a montarlo
  // sin quitar antes esos campos del export.
  app.use('/api/catalog', catalogRoutes);
  app.use('/api/reports', reportsRoutes);
  app.use('/api/mercadopago', mpRoutes);
  app.use('/api/cards', cardRoutes);
  app.use('/api/bancos', bancoRoutes);
  app.use('/api/agro', agroRoutes);
  app.use('/api/provincias', provinciaRoutes);
  app.use('/api/localidades', localidadRoutes);
  app.use('/api/chequeras', chequeraRoutes);
  app.use('/api/categories', categoryRoutes);
  app.use('/api/product-custom-fields', productCustomFieldRoutes);
  app.use('/api/internal-notes', internalNoteRoutes);
  app.use('/api/accounting', accountingRoutes);
  app.use('/api/pdv', pdvRoutes);
  app.use('/api/cheques', chequeRoutes);
  app.use('/api/exchange-rate', exchangeRateRoutes);
  app.use('/api/approvals', approvalRoutes);
  app.use('/api/push', pushRoutes);
  app.use('/api/cash-movement-reasons', cashMovementReasonRoutes);
  app.use('/api/cheque-egreso-reasons', chequeEgresoReasonRoutes);

  // 404 handler
  app.use((_req, res) => {
    res.status(404).json({
      status: 'error',
      message: 'Route not found',
    });
  });

  // Error handling
  app.use(errorMiddleware);

  return app;
}

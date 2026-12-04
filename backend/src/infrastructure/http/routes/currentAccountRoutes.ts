import { Router } from 'express';
import { CurrentAccountController } from '../controllers/CurrentAccountController';
import { authMiddleware, requireRoles } from '../middlewares/authMiddleware';
import { requireFeature } from '../middlewares/featureMiddleware';
import { validate } from '../middlewares/validationMiddleware';
import {
  createPaymentSchema,
  setCreditLimitSchema,
  movementQuerySchema,
} from '../../../application/dtos/currentAccount.dto';

const router = Router();
const currentAccountController = new CurrentAccountController();

router.use(authMiddleware);
router.use(requireFeature('current_accounts'));
// Depósito (WAREHOUSE_CLERK) no accede a esta sección, ni siquiera para leer.
router.use(requireRoles('SUPER_ADMIN', 'ADMIN', 'SELLER', 'FINANCES', 'PURCHASES'));

router.get('/', currentAccountController.findAll);
router.get('/stats', currentAccountController.getStats);
router.get('/customer/:customerId', currentAccountController.findByCustomerId);
router.get('/customer/:customerId/summary', currentAccountController.getSummary);
router.get('/customer/:customerId/balance', currentAccountController.getBalance);
router.get('/customer/:customerId/credits', currentAccountController.getCredits);
router.get('/customer/:customerId/imputations', currentAccountController.getImputations);
// Eliminar una imputación la borra físicamente y reabre factura / NC: solo ADMIN.
router.delete(
  '/customer/:customerId/imputations/:reciboId',
  requireRoles('ADMIN'),
  currentAccountController.deleteImputation
);
router.get(
  '/customer/:customerId/movements',
  validate({ query: movementQuerySchema }),
  currentAccountController.getMovements
);
router.post(
  '/customer/:customerId/payment',
  requireRoles('ADMIN', 'SELLER'),
  validate({ body: createPaymentSchema }),
  currentAccountController.addPayment
);
router.put(
  '/customer/:customerId/credit-limit',
  requireRoles('SUPER_ADMIN', 'ADMIN'),
  validate({ body: setCreditLimitSchema }),
  currentAccountController.setCreditLimit
);

export { router as currentAccountRoutes };

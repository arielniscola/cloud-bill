import { Router } from 'express';
import { CashRegisterController } from '../controllers/CashRegisterController';
import { authMiddleware, requireRoles } from '../middlewares/authMiddleware';
import { validate } from '../middlewares/validationMiddleware';
import { withApproval } from '../middlewares/approvalMiddleware';
import { resolveCashMovementCancel } from '../middlewares/approvalResolvers';
import {
  createCashRegisterSchema,
  updateCashRegisterSchema,
  createCashRegisterCloseSchema,
  createCashMovementSchema,
} from '../../../application/dtos/cashRegister.dto';

const router = Router();
const cashRegisterController = new CashRegisterController();

router.use(authMiddleware);

router.post(
  '/',
  requireRoles('SUPER_ADMIN', 'ADMIN'),
  validate({ body: createCashRegisterSchema }),
  cashRegisterController.create
);
router.get('/', cashRegisterController.findAll);
router.get('/:id/movements', requireRoles('SUPER_ADMIN', 'ADMIN', 'FINANCES'), cashRegisterController.getMovements);
router.get('/:id/close-preview', requireRoles('SUPER_ADMIN', 'ADMIN', 'FINANCES'), cashRegisterController.getClosePreview);
router.get('/:id/closes/:closeId', requireRoles('SUPER_ADMIN', 'ADMIN', 'FINANCES'), cashRegisterController.getCloseDetail);
router.get('/:id/closes',requireRoles('SUPER_ADMIN', 'ADMIN', 'FINANCES'), cashRegisterController.getCloses);
router.post(
  '/:id/close',
  requireRoles('SUPER_ADMIN', 'ADMIN'),
  validate({ body: createCashRegisterCloseSchema }),
  cashRegisterController.createClose
);
// Retiros / ingresos manuales de caja
router.post(
  '/:id/cash-movements',
  requireRoles('SUPER_ADMIN', 'ADMIN', 'FINANCES'),
  validate({ body: createCashMovementSchema }),
  cashRegisterController.createCashMovement
);
router.get('/:id/cash-movements/:movementId', requireRoles('SUPER_ADMIN', 'ADMIN', 'FINANCES'), cashRegisterController.getCashMovement);
router.post(
  '/:id/cash-movements/:movementId/cancel',
  requireRoles('SUPER_ADMIN', 'ADMIN'),
  ...withApproval('cashMovements.cancel', resolveCashMovementCancel, cashRegisterController.cancelCashMovement)
);
router.get('/:id', cashRegisterController.findById);
router.put(
  '/:id',
  requireRoles('SUPER_ADMIN', 'ADMIN'),
  validate({ body: updateCashRegisterSchema }),
  cashRegisterController.update
);
router.delete('/:id', requireRoles('SUPER_ADMIN', 'ADMIN'), cashRegisterController.delete);

export { router as cashRegisterRoutes };

import { Router } from 'express';
import { authMiddleware, requireRoles } from '../middlewares/authMiddleware';
import { requireFeature } from '../middlewares/featureMiddleware';
import { OrdenPagoController } from '../controllers/OrdenPagoController';

export const ordenPagoRoutes = Router();
const ctrl = new OrdenPagoController();

ordenPagoRoutes.use(authMiddleware);

ordenPagoRoutes.get('/',                             requireRoles('ADMIN', 'FINANCES', 'PURCHASES'), (req, res, next) => ctrl.findAll(req, res, next));
ordenPagoRoutes.get('/:id',                          requireRoles('ADMIN', 'FINANCES', 'PURCHASES'), (req, res, next) => ctrl.findById(req, res, next));
ordenPagoRoutes.post('/',                            requireRoles('ADMIN', 'PURCHASES'),             (req, res, next) => ctrl.create(req, res, next));
ordenPagoRoutes.post('/:id/pay',                     requireRoles('ADMIN', 'PURCHASES'),             (req, res, next) => ctrl.pay(req, res, next));
ordenPagoRoutes.delete('/:id',                       requireRoles('ADMIN', 'PURCHASES'),             (req, res, next) => ctrl.cancel(req, res, next));
ordenPagoRoutes.get('/supplier/:supplierId/account', requireRoles('ADMIN', 'FINANCES', 'PURCHASES'), requireFeature('supplier_accounts'), (req, res, next) => ctrl.getSupplierAccount(req, res, next));
ordenPagoRoutes.get('/supplier/:supplierId/open-items', requireRoles('ADMIN', 'FINANCES', 'PURCHASES'), requireFeature('supplier_accounts'), (req, res, next) => ctrl.getOpenItems(req, res, next));
ordenPagoRoutes.post('/supplier/:supplierId/adjustments', requireRoles('ADMIN', 'FINANCES', 'PURCHASES'), requireFeature('supplier_accounts'), (req, res, next) => ctrl.createAdjustment(req, res, next));
ordenPagoRoutes.get('/supplier/:supplierId/adjustments', requireRoles('ADMIN', 'FINANCES', 'PURCHASES'), requireFeature('supplier_accounts'), (req, res, next) => ctrl.listAdjustments(req, res, next));
// Eliminar una imputación la borra físicamente y reabre los comprobantes: solo ADMIN.
ordenPagoRoutes.delete('/supplier/:supplierId/adjustments/:adjustmentId', requireRoles('ADMIN'), requireFeature('supplier_accounts'), (req, res, next) => ctrl.deleteAdjustment(req, res, next));

import { Router } from 'express';
import { AgroController } from '../controllers/AgroController';
import { authMiddleware, requireRoles } from '../middlewares/authMiddleware';
import { requireModule } from '../middlewares/moduleMiddleware';

const router = Router();
const ctrl = new AgroController();

router.use(authMiddleware, requireModule('agroquimicos'));

router.get('/settings', (req, res, next) => ctrl.getSettings(req, res, next));
router.put('/settings', requireRoles('ADMIN'), (req, res, next) => ctrl.updateSettings(req, res, next));

export { router as agroRoutes };

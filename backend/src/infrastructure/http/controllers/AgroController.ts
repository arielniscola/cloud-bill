import { Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import { TOXIC_BANDS, TOXIC_BAND_CODES } from '../../../shared/constants/toxicBands';
import { getAgroLotBands, setAgroLotBands } from '../../services/agroLots';

const updateSettingsSchema = z.object({
  lotBands: z.array(z.enum(TOXIC_BAND_CODES)),
});

/** Módulo agroquímicos: bandas SENASA (fijas) y cuáles exigen lote + vencimiento. */
export class AgroController {
  async getSettings(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const lotBands = await getAgroLotBands(req.companyId!);
      res.json({ status: 'success', data: { bands: TOXIC_BANDS, lotBands } });
    } catch (error) {
      next(error);
    }
  }

  async updateSettings(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const { lotBands } = updateSettingsSchema.parse(req.body);
      const { productsUpdated } = await setAgroLotBands(req.companyId!, lotBands);
      res.json({ status: 'success', data: { bands: TOXIC_BANDS, lotBands, productsUpdated } });
    } catch (error) {
      next(error);
    }
  }
}

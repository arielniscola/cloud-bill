import api from './api';
import type { AgroSettings, ToxicBandCode } from '../types/agro.types';

const agroService = {
  async getSettings(): Promise<AgroSettings> {
    const res = await api.get<{ status: string; data: AgroSettings }>('/agro/settings');
    return res.data.data;
  },

  async updateSettings(lotBands: ToxicBandCode[]): Promise<AgroSettings & { productsUpdated: number }> {
    const res = await api.put<{ status: string; data: AgroSettings & { productsUpdated: number } }>(
      '/agro/settings', { lotBands },
    );
    return res.data.data;
  },
};

export default agroService;

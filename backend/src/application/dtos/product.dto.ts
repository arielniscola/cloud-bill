import { z } from 'zod';
import { TOXIC_BAND_CODES } from '../../shared/constants/toxicBands';

export const createProductSchema = z.object({
  sku: z.string().min(1, 'SKU is required'),
  name: z.string().min(2, 'Name must be at least 2 characters'),
  description: z.string().optional().nullable(),
  rubroId: z.string().uuid().optional().nullable(),
  brandId: z.string().uuid().optional().nullable(),
  categoryId: z.string().uuid().optional().nullable(),
  supplierId: z.string().uuid().optional().nullable(),
  barcode: z.string().optional().nullable(),
  unit: z.string().optional().nullable(),
  internalNotes: z.string().optional().nullable(),
  cost: z.number().min(0, 'Cost must be positive'),
  costUSD: z.number().min(0).optional().nullable(),
  // Cotización elegida por el usuario para convertir costUSD (ver applyUsdCost).
  costUsdRate: z.number().positive().optional().nullable(),
  price: z.number().min(0, 'Price must be positive'),
  salePriceUSD: z.number().min(0).optional().nullable(),
  taxRate: z.number().min(0).max(100).default(21),
  trackStock: z.boolean().default(true),
  // Sin default: en el update parcial un default lo apagaría en cada edición.
  trackLots: z.boolean().optional(),
  // Módulo agroquimicos: banda SENASA (null la quita). Se ignora sin el módulo.
  toxicBand: z.enum(TOXIC_BAND_CODES).optional().nullable(),
  isActive: z.boolean().default(true),
});

export const updateProductSchema = createProductSchema.partial();

const emptyToUndefined = (v: unknown) => (v === '' ? undefined : v);

export const productQuerySchema = z.object({
  page: z.string().transform(Number).optional(),
  limit: z.string().transform(Number).optional(),
  search: z.preprocess(emptyToUndefined, z.string().optional()),
  rubroId: z.preprocess(emptyToUndefined, z.string().uuid().optional()),
  brandId: z.preprocess(emptyToUndefined, z.string().uuid().optional()),
  categoryId: z.preprocess(emptyToUndefined, z.string().uuid().optional()),
  supplierId: z.preprocess(emptyToUndefined, z.string().uuid().optional()),
  isActive: z.preprocess(emptyToUndefined, z.string().transform((v) => v === 'true').optional()),
  minPrice: z.preprocess(emptyToUndefined, z.string().transform(Number).optional()),
  maxPrice: z.preprocess(emptyToUndefined, z.string().transform(Number).optional()),
  // Sin declararlos acá, el parse los descartaba y el repo nunca los recibía.
  stockState: z.preprocess(emptyToUndefined, z.enum(['with', 'low', 'out']).optional()),
  stockWarehouseId: z.preprocess(emptyToUndefined, z.string().uuid().optional()),
  sortBy: z.preprocess(emptyToUndefined, z.string().optional()),
  sortOrder: z.preprocess(emptyToUndefined, z.enum(['asc', 'desc']).optional()),
  includeCustomFields: z.preprocess(emptyToUndefined, z.string().optional()),
});

export type CreateProductDTO = z.infer<typeof createProductSchema>;
export type UpdateProductDTO = z.infer<typeof updateProductSchema>;
export type ProductQueryDTO = z.infer<typeof productQuerySchema>;

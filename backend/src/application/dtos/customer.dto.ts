import { z } from 'zod';

export const createCustomerSchema = z.object({
  // Nombre y apellido / razón social siempre en mayúscula.
  name: z.string().trim().min(2, 'Name must be at least 2 characters').transform((v) => v.toUpperCase()),
  taxId: z.string().optional().nullable(),
  taxCondition: z
    .enum(['RESPONSABLE_INSCRIPTO', 'MONOTRIBUTISTA', 'EXENTO', 'CONSUMIDOR_FINAL'])
    .default('CONSUMIDOR_FINAL'),
  address: z.string().optional().nullable(),
  city: z.string().optional().nullable(),
  province: z.string().optional().nullable(),
  postalCode: z.string().optional().nullable(),
  grossIncome: z.string().optional().nullable(),
  phone: z.string().optional().nullable(),
  email: z.string().email().optional().nullable(),
  notes: z.string().optional().nullable(),
  saleCondition: z.enum(['CONTADO', 'CUENTA_CORRIENTE']).default('CONTADO'),
  isActive: z.boolean().default(true),
});

export const updateCustomerSchema = createCustomerSchema.partial();

const emptyToUndefined = (v: unknown) => (v === '' ? undefined : v);

export const customerQuerySchema = z.object({
  page: z.string().transform(Number).optional(),
  limit: z.string().transform(Number).optional(),
  search: z.preprocess(emptyToUndefined, z.string().optional()),
  taxCondition: z.preprocess(
    emptyToUndefined,
    z.enum(['RESPONSABLE_INSCRIPTO', 'MONOTRIBUTISTA', 'EXENTO', 'CONSUMIDOR_FINAL']).optional(),
  ),
  isActive: z.preprocess(emptyToUndefined, z.string().transform((v) => v === 'true').optional()),
});

export type CreateCustomerDTO = z.infer<typeof createCustomerSchema>;
export type UpdateCustomerDTO = z.infer<typeof updateCustomerSchema>;
export type CustomerQueryDTO = z.infer<typeof customerQuerySchema>;

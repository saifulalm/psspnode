import { z } from 'zod';

/** Body `PATCH /api/users/:id/role`. */
export const roleUpdateSchema = z.object({
  role: z.string().trim().min(1, 'Role wajib diisi'),
});

/** Query `GET /api/users/students/options`. */
export const studentOptionQuerySchema = z.object({
  search: z.string().trim().max(100).optional(),
});

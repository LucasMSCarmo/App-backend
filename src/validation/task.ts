import { z } from 'zod';

export const createTaskSchema = z.object({
  title: z.string().min(1, 'Título é obrigatório'),
  description: z.string().optional(),
  deadline: z.string().datetime({ message: 'Fromato de data inválido' }).refine((date) => new Date(date) > new Date(), { message: 'O prazo deve ser uma data futura' }).optional(),
  priority: z.enum(['low', 'medium', 'high']).optional(),
  categoriesId: z.array(z.string()).optional(),
  assignedTo: z.array(z.string()).optional(),
});

export const updateTaskSchema = z.object({
  title: z.string().min(1, 'Título é obrigatório').optional(),
  description: z.string().optional(),
  deadline: z.string().datetime({ message: 'Fromato de data inválido' }).refine((date) => new Date(date) > new Date(), { message: 'O prazo deve ser uma data futura' }).optional(),
  priority: z.enum(['low', 'medium', 'high']).optional(),
  status: z.enum(['pending', 'in_progress', 'completed']).default('pending'),
});

export type CreateTaskInput = z.infer<typeof createTaskSchema>;
export type UpdateTaskInput = z.infer<typeof updateTaskSchema>;
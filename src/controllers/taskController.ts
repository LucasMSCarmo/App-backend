import { Request, Response } from 'express';
import { taskService } from '../services/taskService';
import { createTaskSchema, updateTaskSchema } from '../validation/task';
import { z } from 'zod';

export const taskController = {
    async getTasks(req: Request, res: Response) {
        try {
            const userId = req.user?.id;
            if (!userId) throw new Error('Usuário não autenticado');
            const tasks = await taskService.getTasks(userId);
            return res.json(tasks);
        } catch (err) {
            return taskController.handleError(res, err);
        }
    },

    async createTask(req: Request, res: Response) {
        try {
            const userId = req.user?.id;
            const data = createTaskSchema.parse(req.body);
            if (!userId) throw new Error('Usuário não autenticado');
            const task = await taskService.createTask(data, userId);
            return res.status(201).json(task);
        } catch (err) {
            return taskController.handleError(res, err);
        }
    },

    async updateTask(req: Request, res: Response) {
        try {
            const userId = req.user?.id;
            const taskId = req.params.id as string;
            const data = updateTaskSchema.parse(req.body);
            if (!userId) throw new Error('Usuário não autenticado');
            const task = await taskService.updateTask(data, taskId, userId);
            return res.json(task);
        } catch (err) {
            return taskController.handleError(res, err);
        }
    },

    async deleteTask(req: Request, res: Response) {
        try {
            const userId = req.user?.id;
            const taskId = req.params.id as string;
            if (!userId) throw new Error('Usuário não autenticado');
            const result = await taskService.deleteTask(taskId, userId);
            return res.json(result);
        } catch (err) {
            return taskController.handleError(res, err);
        }
    },

    async addMember(req: Request, res: Response) {
        try {
            const userId = req.user?.id;
            const taskId = req.params.id as string;
            const { memberId } = req.body;

            if (!memberId) return res.status(400).json({ message: 'ID do membro é obrigatório' });
            if (!userId) throw new Error('Usuário não autenticado');

            const task = await taskService.addMember(taskId, userId, memberId);
            return res.json(task);
        } catch (err) {
            return taskController.handleError(res, err);
        }
    },

    async removeMember(req: Request, res: Response) {
        try {
            const userId = req.user?.id;
            const taskId = req.params.id as string;
            const { memberId } = req.body;

            if (!userId) throw new Error('Usuário não autenticado');

            const result = await taskService.removeMember(taskId, userId, memberId);
            return res.json(result);
        } catch (err) {
            return taskController.handleError(res, err);
        }
    },

    handleError(res: Response, err: unknown) {
        if (err instanceof z.ZodError) {
            return res.status(400).json({ success: false, errors: err.issues });
        }

        if (err instanceof Error) {
            const msg = err.message;

            if (msg.includes('não encontrada')) return res.status(404).json({ message: msg });
            if (msg.includes('permissão') || msg.includes('autorizado')) return res.status(403).json({ message: msg });
            if (msg.includes('já é membro') || msg.includes('não é membro')) return res.status(400).json({ message: msg });
            if (msg.includes('autenticado')) return res.status(401).json({ message: msg });

            return res.status(500).json({ success: false, message: msg });
        }

        return res.status(500).json({ success: false, message: 'Erro interno desconhecido' });
    }
};
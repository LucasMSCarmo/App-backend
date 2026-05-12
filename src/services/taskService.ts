import { prisma } from '../config/database';
import { CreateTaskInput, UpdateTaskInput } from '../validation/task';

export const taskService = {
    async createTask(data: CreateTaskInput, userId: string) {
        if (!userId) throw new Error('Usuário não autenticado');
        const userExists = await prisma.user.findUnique({ where: { id: userId } });
        if (!userExists) throw new Error('Usuário não encontrado');
        try {
            const memberIds = new Set<string>();
            memberIds.add(userId);
            if (data.assignedTo) {
                data.assignedTo.forEach(id => memberIds.add(id));
            }
            const taskData: any = {
                title: data.title,
                createdBy: userId,
                members: {
                    connect: Array.from(memberIds).map(id => ({ id }))
                }
            }
            if (data.description) taskData.description = data.description;
            if (data.deadline) taskData.deadline = new Date(data.deadline);
            if (data.priority) taskData.priority = data.priority;
            if (data.categoriesId) taskData.categories = { connect: data.categoriesId.map(id => ({ id })) };
            const task = await prisma.task.create({
                data: taskData,
            });
            return task;
        } catch (error) {
            throw new Error('Erro ao criar tarefa');
        }
    },

    async updateTask(data: UpdateTaskInput, taskId: string, userId: string) {
        if (!userId) throw new Error('Usuário não autenticado');

        const task = await prisma.task.findUnique({
            where: { id: taskId },
            select: { createdBy: true }
        });

        if (!task) throw new Error('Tarefa não encontrada');
        if (task.createdBy !== userId) throw new Error('Apenas o criador pode editar os detalhes da tarefa');

        try {
            const taskData: any = {};
            if (data.title) taskData.title = data.title;
            if (data.description) taskData.description = data.description;
            if (data.deadline) taskData.deadline = new Date(data.deadline);
            if (data.priority) taskData.priority = data.priority;
            if (data.status) taskData.status = data.status;

            return await prisma.task.update({
                where: { id: taskId },
                data: taskData,
                include: { members: true, categories: true }
            });
        } catch (error) {
            throw new Error('Erro ao atualizar tarefa');
        }
    },

    async deleteTask(taskId: string, userId: string) {
        if (!userId) throw new Error('Usuário não autenticado');
        const task = await prisma.task.findUnique({
            where: { id: taskId },
            select: { createdBy: true }
        });
        if (!task) throw new Error('Tarefa não encontrada');
        if (task.createdBy !== userId) throw new Error('Você não tem permissão para deletar esta tarefa');
        try {
            await prisma.task.delete({
                where: { id: taskId }
            });
            return { message: 'Tarefa deletada com sucesso' };
        } catch (error) {
            throw new Error('Erro ao deletar tarefa');
        }
    },

    async getTasks(userId: string) {
        if (!userId) throw new Error('Usuário não autenticado');
        const userExists = await prisma.user.findUnique({ where: { id: userId } });
        if (!userExists) throw new Error('Usuário não encontrado');
        try {
            return await prisma.task.findMany({
                where: {
                    members: { some: { id: userId } }
                },
                include: {
                    members: { select: { id: true, name: true, email: true } },
                    categories: { select: { id: true, name: true, createdBy: true } }
                }
            });
        } catch (error) {
            throw new Error('Erro ao buscar tarefas');
        }
    },

    async addMember(taskId: string, userId: string, memberId: string) {
        if (!userId) throw new Error('Usuário não autenticado');
        const task = await prisma.task.findUnique({
            where: { id: taskId },
            select: { members: { select: { id: true } } }
        });
        if (!task) throw new Error('Tarefa não encontrada');
        if (!task.members.some(m => m.id === userId)) throw new Error('Você não tem permissão para adicionar membros a esta tarefa');
        if (task.members.some(m => m.id === memberId)) throw new Error('Usuário já é membro desta tarefa');
        try {
            return await prisma.task.update({
                where: { id: taskId },
                data: { members: { connect: { id: memberId } } },
                include: {
                    members: {
                        select: {
                            id: true,
                            name: true,
                            email: true
                        }
                    }
                }
            });
        } catch (error) {
            throw new Error('Erro ao adicionar membro à tarefa');
        }
    },

    async removeMember(taskId: string, userId: string, memberId: string) {
        if (!userId) throw new Error('Usuário não autenticado');
        const task = await prisma.task.findUnique({
            where: { id: taskId },
            select: { members: { select: { id: true } } }
        });
        if (!task) throw new Error('Tarefa não encontrada');
        if (!task.members.some(m => m.id === userId)) throw new Error('Você não tem permissão para remover membros desta tarefa');
        if (!task.members.some(m => m.id === memberId)) throw new Error('Usuário não é membro desta tarefa');
        try {
            return await prisma.task.update({
                where: { id: taskId },
                data: { members: { disconnect: { id: memberId } } },
            });
        } catch (error) {
            throw new Error('Erro ao remover membro da tarefa');
        }
    },
}
import { prisma } from '../config/database';
import {
  PushCategory,
  PushComment,
  PushMedia,
  PushSubtask,
  PushTask,
  PushTaskCategory,
  PushTaskMember,
  PushTombstone,
  SyncPushBody,
  Timestamped,
} from '../types/sync';

const taskInclude = {
  taskMembers: {
    include: { user: { select: { id: true, name: true, email: true } } },
  },
  taskCategories: {
    include: { category: true },
  },
  comments: {
    include: { user: { select: { id: true, name: true, email: true } } },
    orderBy: { createdAt: 'asc' as const },
  },
  media: true,
  subtasks: { orderBy: { order: 'asc' as const } },
};

function exposeTask(task: any) {
  return {
    ...task,
    members: task.taskMembers?.filter((member: any) => !member.deletedAt).map((member: any) => member.user) ?? [],
    categories: task.taskCategories?.filter((item: any) => !item.deletedAt && !item.category?.deletedAt).map((item: any) => item.category) ?? [],
  };
}

function parseDate(value?: string | number | Date | null) {
  if (!value) return null;
  const date = value instanceof Date ? value : new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

function isIncomingNewer(existing: Timestamped | null | undefined, incoming?: string | number | Date | null) {
  if (!existing) return true;
  const incomingDate = parseDate(incoming);
  if (!incomingDate) return false;
  const existingAction = parseDate(existing.deletedAt) ?? parseDate(existing.updatedAt);
  if (!existingAction) return true;
  return incomingDate >= existingAction;
}

async function canAccessTask(taskId: string, userId: string) {
  const task = await prisma.task.findUnique({
    where: { id: taskId },
    select: { createdBy: true, taskMembers: { where: { deletedAt: null }, select: { userId: true } } },
  });

  return {
    task,
    canRead: !!task?.taskMembers.some((member) => member.userId === userId),
    isCreator: task?.createdBy === userId,
  };
}

async function canAccessTaskWithClient(client: any, taskId: string, userId: string) {
  const task = await client.task.findUnique({
    where: { id: taskId },
    select: { createdBy: true, updatedAt: true, deletedAt: true, taskMembers: { where: { deletedAt: null }, select: { userId: true } } },
  });

  return {
    task,
    canRead: !!task?.taskMembers.some((member: any) => member.userId === userId),
    isCreator: task?.createdBy === userId,
  };
}

function actionDate(value?: string | number | Date | null) {
  return parseDate(value) ?? new Date();
}

function normalizePriority(priority?: string | null) {
  return priority === 'none' ? '' : priority || '';
}

function taskWriteData(task: PushTask) {
  return {
    title: task.title,
    description: task.description,
    status: task.status || 'pending',
    priority: normalizePriority(task.priority),
    deadlineDate: task.deadlineDate,
    deadlineTime: task.deadlineTime,
    recurrenceType: task.recurrenceType || 'none',
    recurrenceWeekdays: task.recurrenceWeekdays,
    latitude: task.latitude,
    longitude: task.longitude,
    address: task.address,
    updatedAt: actionDate(task.updatedAt),
    deletedAt: parseDate(task.deletedAt),
  };
}

async function applySyncAction(client: any, userId: string, type: string, payload: any) {
  const updatedAt = actionDate(payload?.updatedAt ?? payload?.task?.updatedAt);

  if (type === 'category.create' || type === 'category.update') {
    const category = payload?.category ?? payload;
    if (!category?.id || !category?.name) return;
    const existing = await client.category.findUnique({ where: { id: category.id } });
    if (!isIncomingNewer(existing, category.updatedAt)) return;

    await client.category.upsert({
      where: { id: category.id },
      update: {
        name: category.name,
        color: category.color || '#3B82F6',
        updatedAt: actionDate(category.updatedAt),
        deletedAt: parseDate(category.deletedAt),
      },
      create: {
        id: category.id,
        name: category.name,
        color: category.color || '#3B82F6',
        createdBy: userId,
        updatedAt: actionDate(category.updatedAt),
        deletedAt: parseDate(category.deletedAt),
      },
    });
    return;
  }

  if (type === 'category.delete') {
    const id = payload?.id;
    if (!id) return;
    const category = await client.category.findUnique({ where: { id } });
    if (category?.createdBy === userId && isIncomingNewer(category, updatedAt)) {
      await client.category.update({ where: { id }, data: { updatedAt, deletedAt: updatedAt } });
    }
    return;
  }

  if (type === 'task.create' || type === 'task.update') {
    const task = payload?.task as PushTask | undefined;
    if (!task?.id || !task?.title) return;
    const existing = await client.task.findUnique({ where: { id: task.id }, include: { taskMembers: true } });
    const canUpdate = !existing || existing.createdBy === userId || existing.taskMembers.some((member: any) => member.userId === userId && !member.deletedAt);
    if (!canUpdate || !isIncomingNewer(existing, task.updatedAt)) return;

    await client.task.upsert({
      where: { id: task.id },
      update: taskWriteData(task),
      create: {
        id: task.id,
        ...taskWriteData(task),
        createdAt: parseDate((task as any).createdAt) ?? new Date(),
        createdBy: task.createdBy || userId,
        taskMembers: { create: { userId: task.createdBy || userId, updatedAt: actionDate(task.updatedAt) } },
      },
    });

    const categoryIds = Array.isArray(payload?.categoryIds) ? payload.categoryIds.filter(Boolean) : null;
    if (categoryIds) {
      const currentRelations = await client.taskCategory.findMany({ where: { taskId: task.id } });
      for (const relation of currentRelations) {
        if (!categoryIds.includes(relation.categoryId) && isIncomingNewer(relation, task.updatedAt)) {
          await client.taskCategory.update({
            where: { taskId_categoryId: { taskId: task.id, categoryId: relation.categoryId } },
            data: { updatedAt: actionDate(task.updatedAt), deletedAt: actionDate(task.updatedAt) },
          });
        }
      }

      for (const categoryId of categoryIds) {
        await client.taskCategory.upsert({
          where: { taskId_categoryId: { taskId: task.id, categoryId } },
          update: { updatedAt: actionDate(task.updatedAt), deletedAt: null },
          create: { taskId: task.id, categoryId, updatedAt: actionDate(task.updatedAt) },
        }).catch(() => null);
      }
    }

    const media = Array.isArray(payload?.media) ? payload.media : [];
    for (const item of media) {
      if (!item?.id || !item?.name || !item?.url || !item?.mimeType || !item?.type) continue;
      const existingMedia = await client.media.findUnique({ where: { id: item.id } });
      if (!isIncomingNewer(existingMedia, item.updatedAt ?? task.updatedAt)) continue;
      await client.media.upsert({
        where: { id: item.id },
        update: {
          name: item.name,
          url: item.url,
          mimeType: item.mimeType,
          type: item.type,
          size: item.size ?? null,
          updatedAt: actionDate(item.updatedAt ?? task.updatedAt),
          deletedAt: parseDate(item.deletedAt),
        },
        create: {
          id: item.id,
          taskId: task.id,
          name: item.name,
          url: item.url,
          mimeType: item.mimeType,
          type: item.type,
          size: item.size ?? null,
          updatedAt: actionDate(item.updatedAt ?? task.updatedAt),
          deletedAt: parseDate(item.deletedAt),
        },
      });
    }
    return;
  }

  if (type === 'task.delete' || type === 'task.leave') {
    const taskId = payload?.taskId || payload?.id;
    if (!taskId) return;
    const { task, isCreator, canRead } = await canAccessTaskWithClient(client, taskId, userId);
    if (!task || !canRead) return;
    if (type === 'task.delete' && isCreator && isIncomingNewer(task, updatedAt)) {
      await client.task.update({ where: { id: taskId }, data: { updatedAt, deletedAt: updatedAt } });
    }
    if (type === 'task.leave' && !isCreator) {
      await client.taskMember.update({
        where: { taskId_userId: { taskId, userId } },
        data: { updatedAt, deletedAt: updatedAt },
      }).catch(() => null);
    }
    return;
  }

  if (type === 'taskMember.add' || type === 'taskMember.remove') {
    const taskId = payload?.taskId;
    const memberId = payload?.userId;
    if (!taskId || !memberId) return;
    const { isCreator, canRead, task } = await canAccessTaskWithClient(client, taskId, userId);
    if (!task || !canRead) return;
    if (type === 'taskMember.add') {
      await client.taskMember.upsert({
        where: { taskId_userId: { taskId, userId: memberId } },
        update: { updatedAt, deletedAt: null },
        create: { taskId, userId: memberId, updatedAt },
      }).catch(() => null);
    } else if ((isCreator && memberId !== task.createdBy) || memberId === userId) {
      await client.taskMember.update({
        where: { taskId_userId: { taskId, userId: memberId } },
        data: { updatedAt, deletedAt: updatedAt },
      }).catch(() => null);
    }
    return;
  }

  if (type === 'comment.create' || type === 'comment.update' || type === 'comment.delete') {
    const comment = payload?.comment ?? payload;
    if (!comment?.id || !comment?.taskId) return;
    const { canRead } = await canAccessTaskWithClient(client, comment.taskId, userId);
    if (!canRead) return;
    const existing = await client.comment.findUnique({ where: { id: comment.id } });
    if (!isIncomingNewer(existing, comment.updatedAt)) return;
    if (type === 'comment.delete') {
      await client.comment.update({ where: { id: comment.id }, data: { updatedAt, deletedAt: updatedAt } }).catch(() => null);
      return;
    }
    if (!comment.body?.trim()) return;
    await client.comment.upsert({
      where: { id: comment.id },
      update: { body: comment.body.trim(), updatedAt: actionDate(comment.updatedAt), deletedAt: parseDate(comment.deletedAt) },
      create: {
        id: comment.id,
        taskId: comment.taskId,
        userId,
        body: comment.body.trim(),
        createdAt: parseDate(comment.createdAt) ?? new Date(),
        updatedAt: actionDate(comment.updatedAt),
        deletedAt: parseDate(comment.deletedAt),
      },
    });
    return;
  }

  if (type === 'subtask.create' || type === 'subtask.update' || type === 'subtask.delete') {
    const subtask = payload?.subtask ?? payload;
    if (!subtask?.id || !subtask?.taskId) return;
    const { canRead } = await canAccessTaskWithClient(client, subtask.taskId, userId);
    if (!canRead) return;
    const existing = await client.subtask.findUnique({ where: { id: subtask.id } });
    if (!isIncomingNewer(existing, subtask.updatedAt)) return;
    if (type === 'subtask.delete') {
      await client.subtask.update({ where: { id: subtask.id }, data: { updatedAt, deletedAt: updatedAt } }).catch(() => null);
      return;
    }
    if (!subtask.name?.trim()) return;
    await client.subtask.upsert({
      where: { id: subtask.id },
      update: {
        name: subtask.name,
        details: subtask.details,
        status: !!subtask.status,
        order: subtask.order ?? 0,
        updatedAt: actionDate(subtask.updatedAt),
        deletedAt: parseDate(subtask.deletedAt),
      },
      create: {
        id: subtask.id,
        taskId: subtask.taskId,
        name: subtask.name,
        details: subtask.details,
        status: !!subtask.status,
        order: subtask.order ?? 0,
        updatedAt: actionDate(subtask.updatedAt),
        deletedAt: parseDate(subtask.deletedAt),
      },
    });
  }
}

export const syncService = {
  async applyAction(userId: string, action: { id?: string; type?: string; payload?: any }) {
    if (!action.id || !action.type) {
      throw new Error('Ação de sincronização inválida');
    }

    const existingAction = await prisma.syncActionLog.findUnique({ where: { id: action.id } });
    if (existingAction) {
      return { message: 'Ação já aplicada', idempotent: true };
    }

    await prisma.$transaction(async (client) => {
      await applySyncAction(client, userId, action.type as string, action.payload ?? {});
      await client.syncActionLog.create({ data: { id: action.id as string, userId, actionType: action.type as string } });
    });

    return { message: 'Ação aplicada', idempotent: false };
  },

  async pull(userId: string, sinceValue?: string) {
    const since = parseDate(sinceValue);
    const changedSince = since
      ? {
          OR: [
            { updatedAt: { gte: since } },
            { deletedAt: { gte: since } },
            { taskMembers: { some: { OR: [{ updatedAt: { gte: since } }, { deletedAt: { gte: since } }] } } },
            { taskCategories: { some: { OR: [{ updatedAt: { gte: since } }, { deletedAt: { gte: since } }] } } },
            { comments: { some: { OR: [{ updatedAt: { gte: since } }, { deletedAt: { gte: since } }] } } },
            { media: { some: { OR: [{ updatedAt: { gte: since } }, { deletedAt: { gte: since } }] } } },
            { subtasks: { some: { OR: [{ updatedAt: { gte: since } }, { deletedAt: { gte: since } }] } } },
          ],
        }
      : {};

    const tasks = await prisma.task.findMany({
      where: {
        taskMembers: { some: { userId, deletedAt: null } },
        ...changedSince,
      },
      include: taskInclude,
      orderBy: { updatedAt: 'desc' },
    });

    const taskIds = tasks.map((task) => task.id);
    const accessibleTaskMemberships = await prisma.taskMember.findMany({
      where: { userId, deletedAt: null },
      select: { taskId: true },
    });
    const accessibleTaskIds = accessibleTaskMemberships.map((membership) => membership.taskId);
    const categories = await prisma.category.findMany({
      where: {
        AND: [
          {
            OR: [
              { createdBy: userId },
              { taskCategories: { some: { taskId: { in: accessibleTaskIds }, deletedAt: null } } },
            ],
          },
          ...(since ? [{ OR: [{ updatedAt: { gte: since } }, { deletedAt: { gte: since } }] }] : []),
        ],
      },
    });

    const comments = await prisma.comment.findMany({
      where: {
        taskId: { in: taskIds },
        ...(since ? { OR: [{ updatedAt: { gte: since } }, { deletedAt: { gte: since } }] } : {}),
      },
      include: { user: { select: { id: true, name: true, email: true } } },
      orderBy: { createdAt: 'asc' },
    });
    const removedTaskMemberships = await prisma.taskMember.findMany({
      where: {
        userId,
        deletedAt: { not: null, ...(since ? { gte: since } : {}) },
      },
      select: { taskId: true, deletedAt: true, updatedAt: true },
    });

    return {
      tasks: tasks.map(exposeTask),
      categories,
      comments,
      removedTaskMemberships,
      serverTime: new Date().toISOString(),
    };
  },

  async push(userId: string, body: SyncPushBody) {
    const tasks = (body?.tasks ?? []) as PushTask[];
    const categories = (body?.categories ?? []) as PushCategory[];
    const taskCategories = (body?.taskCategories ?? []) as PushTaskCategory[];
    const taskMembers = (body?.taskMembers ?? []) as PushTaskMember[];
    const comments = (body?.comments ?? []) as PushComment[];
    const media = (body?.media ?? []) as PushMedia[];
    const subtasks = (body?.subtasks ?? []) as PushSubtask[];
    const tombstones = (body?.tombstones ?? []) as PushTombstone[];

    for (const category of categories) {
      if (!category.id || !category.name) continue;
      const existing = await prisma.category.findUnique({ where: { id: category.id } });
      if (!isIncomingNewer(existing, category.updatedAt)) continue;

      await prisma.category.upsert({
        where: { id: category.id },
        update: {
          name: category.name,
          color: category.color || '#3B82F6',
          deletedAt: parseDate(category.deletedAt),
        },
        create: {
          id: category.id,
          name: category.name,
          color: category.color || '#3B82F6',
          createdBy: userId,
          deletedAt: parseDate(category.deletedAt),
        },
      });
    }

    for (const task of tasks) {
      if (!task.id || !task.title) continue;
      const existing = await prisma.task.findUnique({
        where: { id: task.id },
        include: { taskMembers: true },
      });

      const canUpdate = !existing || existing.createdBy === userId || existing.taskMembers.some((member) => member.userId === userId && !member.deletedAt);
      if (!canUpdate || !isIncomingNewer(existing, task.updatedAt)) continue;

      await prisma.task.upsert({
        where: { id: task.id },
        update: {
          title: task.title,
          description: task.description,
          status: task.status || 'pending',
          priority: task.priority === 'none' ? '' : task.priority || '',
          deadlineDate: task.deadlineDate,
          deadlineTime: task.deadlineTime,
          recurrenceType: task.recurrenceType || 'none',
          recurrenceWeekdays: task.recurrenceWeekdays,
          latitude: task.latitude,
          longitude: task.longitude,
          address: task.address,
          deletedAt: parseDate(task.deletedAt),
        },
        create: {
          id: task.id,
          title: task.title,
          description: task.description,
          status: task.status || 'pending',
          priority: task.priority === 'none' ? '' : task.priority || '',
          deadlineDate: task.deadlineDate,
          deadlineTime: task.deadlineTime,
          recurrenceType: task.recurrenceType || 'none',
          recurrenceWeekdays: task.recurrenceWeekdays,
          latitude: task.latitude,
          longitude: task.longitude,
          address: task.address,
          deletedAt: parseDate(task.deletedAt),
          createdBy: userId,
          taskMembers: { create: { userId } },
        },
      });
    }

    for (const relation of taskCategories) {
      if (!relation.taskId || !relation.categoryId) continue;
      const { canRead } = await canAccessTask(relation.taskId, userId);
      if (!canRead) continue;
      const existing = await prisma.taskCategory.findUnique({
        where: { taskId_categoryId: { taskId: relation.taskId, categoryId: relation.categoryId } },
      });
      if (!isIncomingNewer(existing, relation.updatedAt)) continue;

      await prisma.taskCategory.upsert({
        where: { taskId_categoryId: { taskId: relation.taskId, categoryId: relation.categoryId } },
        update: { deletedAt: parseDate(relation.deletedAt) },
        create: { taskId: relation.taskId, categoryId: relation.categoryId, deletedAt: parseDate(relation.deletedAt) },
      }).catch(() => null);
    }

    for (const relation of taskMembers) {
      if (!relation.taskId || !relation.userId) continue;
      const { canRead } = await canAccessTask(relation.taskId, userId);
      if (!canRead) continue;
      const existing = await prisma.taskMember.findUnique({
        where: { taskId_userId: { taskId: relation.taskId, userId: relation.userId } },
      });
      if (!isIncomingNewer(existing, relation.updatedAt)) continue;

      await prisma.taskMember.upsert({
        where: { taskId_userId: { taskId: relation.taskId, userId: relation.userId } },
        update: { deletedAt: parseDate(relation.deletedAt) },
        create: { taskId: relation.taskId, userId: relation.userId, deletedAt: parseDate(relation.deletedAt) },
      }).catch(() => null);
    }

    for (const comment of comments) {
      if (!comment.id || !comment.taskId || !comment.body?.trim()) continue;
      const { canRead } = await canAccessTask(comment.taskId, userId);
      if (!canRead) continue;
      const existing = await prisma.comment.findUnique({ where: { id: comment.id } });
      if (!isIncomingNewer(existing, comment.updatedAt)) continue;

      await prisma.comment.upsert({
        where: { id: comment.id },
        update: { body: comment.body.trim(), deletedAt: parseDate(comment.deletedAt) },
        create: {
          id: comment.id,
          taskId: comment.taskId,
          userId,
          body: comment.body.trim(),
          deletedAt: parseDate(comment.deletedAt),
        },
      });
    }

    for (const item of media) {
      if (!item.id || !item.taskId || !item.name || !item.url || !item.mimeType || !item.type) continue;
      const { canRead } = await canAccessTask(item.taskId, userId);
      if (!canRead) continue;
      const existing = await prisma.media.findUnique({ where: { id: item.id } });
      if (!isIncomingNewer(existing, item.updatedAt)) continue;

      await prisma.media.upsert({
        where: { id: item.id },
        update: {
          name: item.name,
          url: item.url,
          mimeType: item.mimeType,
          type: item.type,
          size: item.size ?? null,
          deletedAt: parseDate(item.deletedAt),
        },
        create: {
          id: item.id,
          taskId: item.taskId,
          name: item.name,
          url: item.url,
          mimeType: item.mimeType,
          type: item.type,
          size: item.size ?? null,
          deletedAt: parseDate(item.deletedAt),
        },
      });
    }

    for (const item of subtasks) {
      if (!item.id || !item.taskId || !item.name) continue;
      const { canRead } = await canAccessTask(item.taskId, userId);
      if (!canRead) continue;
      const existing = await prisma.subtask.findUnique({ where: { id: item.id } });
      if (!isIncomingNewer(existing, item.updatedAt)) continue;

      await prisma.subtask.upsert({
        where: { id: item.id },
        update: {
          name: item.name,
          details: item.details,
          status: !!item.status,
          order: item.order ?? 0,
          deletedAt: parseDate(item.deletedAt),
        },
        create: {
          id: item.id,
          taskId: item.taskId,
          name: item.name,
          details: item.details,
          status: !!item.status,
          order: item.order ?? 0,
          deletedAt: parseDate(item.deletedAt),
        },
      });
    }

    for (const tombstone of tombstones) {
      const deletedAt = parseDate(tombstone.deletedAt) ?? new Date();
      const id = tombstone.serverId || tombstone.id;

      if (tombstone.table === 'tasks') {
        const task = await prisma.task.findUnique({ where: { id }, select: { createdBy: true, updatedAt: true, deletedAt: true } });
        if (!task) continue;
        if (task.createdBy === userId) {
          if (isIncomingNewer(task, deletedAt)) {
            await prisma.task.update({ where: { id }, data: { deletedAt } });
          }
        } else {
          await prisma.taskMember.update({
            where: { taskId_userId: { taskId: id, userId } },
            data: { deletedAt },
          }).catch(() => null);
        }
      }

      if (tombstone.table === 'task_members') {
        const taskId = tombstone.taskServerId || tombstone.taskId;
        if (!taskId || !tombstone.userId) continue;
        const { task, isCreator } = await canAccessTask(taskId, userId);
        if (!task || (!isCreator && userId !== tombstone.userId)) continue;
        await prisma.taskMember.update({
          where: { taskId_userId: { taskId, userId: tombstone.userId } },
          data: { deletedAt },
        }).catch(() => null);
      }

      if (tombstone.table === 'task_categories') {
        const taskId = tombstone.taskServerId || tombstone.taskId;
        const categoryId = tombstone.categoryServerId || tombstone.categoryId;
        if (!taskId || !categoryId) continue;
        const { isCreator } = await canAccessTask(taskId, userId);
        if (!isCreator) continue;
        await prisma.taskCategory.update({
          where: { taskId_categoryId: { taskId, categoryId } },
          data: { deletedAt },
        }).catch(() => null);
      }

      if (tombstone.table === 'categories') {
        const category = await prisma.category.findUnique({ where: { id }, select: { createdBy: true, updatedAt: true, deletedAt: true } });
        if (category?.createdBy === userId && isIncomingNewer(category, deletedAt)) {
          await prisma.category.update({ where: { id }, data: { deletedAt } });
        }
      }

      if (tombstone.table === 'subtasks') {
        await prisma.subtask.update({ where: { id }, data: { deletedAt } }).catch(() => null);
      }

      if (tombstone.table === 'media') {
        await prisma.media.update({ where: { id }, data: { deletedAt } }).catch(() => null);
      }

      if (tombstone.table === 'comments') {
        await prisma.comment.update({ where: { id }, data: { deletedAt } }).catch(() => null);
      }
    }

    return { message: 'Sincronização recebida' };
  },
};

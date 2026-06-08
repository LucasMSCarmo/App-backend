export type Timestamped = {
  updatedAt?: string | number | Date | null;
  deletedAt?: string | number | Date | null;
};

export type PushTask = Timestamped & {
  id: string;
  title: string;
  description?: string;
  status?: string;
  priority?: string;
  deadlineDate?: string;
  deadlineTime?: string;
  recurrenceType?: string;
  recurrenceWeekdays?: string;
  latitude?: number | null;
  longitude?: number | null;
  address?: string | null;
  createdBy?: string;
};

export type PushCategory = Timestamped & {
  id: string;
  name: string;
  color?: string;
};

export type PushTaskCategory = Timestamped & {
  taskId: string;
  categoryId: string;
};

export type PushTaskMember = Timestamped & {
  taskId: string;
  userId: string;
};

export type PushComment = Timestamped & {
  id: string;
  taskId: string;
  body: string;
};

export type PushMedia = Timestamped & {
  id: string;
  taskId: string;
  name: string;
  url: string;
  mimeType: string;
  type: string;
  size?: number | null;
};

export type PushSubtask = Timestamped & {
  id: string;
  taskId: string;
  name: string;
  details?: string | null;
  status?: boolean;
  order?: number;
};

export type PushTombstone = {
  table: string;
  id: string;
  serverId?: string;
  taskId?: string;
  taskServerId?: string;
  categoryId?: string;
  categoryServerId?: string;
  userId?: string;
  createdBy?: string;
  deletedAt: string | number | Date;
};

export type SyncPushBody = {
  tasks?: PushTask[];
  categories?: PushCategory[];
  taskCategories?: PushTaskCategory[];
  taskMembers?: PushTaskMember[];
  comments?: PushComment[];
  media?: PushMedia[];
  subtasks?: PushSubtask[];
  tombstones?: PushTombstone[];
};

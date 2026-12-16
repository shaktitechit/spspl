export type GeoBulkCreateRowNotice = {
  index: number;
  name: string;
  reason: string;
};

export type GeoBulkCreateResult<T = unknown> = {
  createdCount: number;
  skippedCount: number;
  failedCount: number;
  created: T[];
  skipped: GeoBulkCreateRowNotice[];
  failed: GeoBulkCreateRowNotice[];
};

export type GeoBulkDeleteBlockedItem = {
  id: string;
  name: string;
  reason: string;
};

export type GeoBulkDeleteResult = {
  deletedCount: number;
  deletedIds: string[];
  blockedCount: number;
  blocked: GeoBulkDeleteBlockedItem[];
  notFoundIds: string[];
};

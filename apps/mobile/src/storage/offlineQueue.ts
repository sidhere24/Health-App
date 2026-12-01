export interface QueuedLogMutation {
  id: string;
  createdAt: string;
  attempts: number;
  status: 'pending' | 'synced' | 'failed';
  lastError: string | null;
  payload: {
    day: 'Mon' | 'Tue' | 'Wed' | 'Thu' | 'Fri' | 'Sat' | 'Sun';
    slot: 'breakfast' | 'lunch' | 'snack' | 'dinner';
    mealId?: string | null;
    mealName: string;
    servings: number;
    calories: number;
    proteinG: number;
    carbsG: number;
    fatG: number;
    source: 'manual' | 'plan' | 'voice' | 'photo';
    provenance: 'VERIFIED_CATALOG' | 'USER_CUSTOM' | 'AI_ESTIMATE';
  };
}

export interface OfflineQueueDriver {
  listPending(): Promise<QueuedLogMutation[]>;
  insert(entry: QueuedLogMutation): Promise<void>;
  markSynced(id: string): Promise<void>;
  markRetryFailed(id: string, errorMessage: string): Promise<void>;
  pruneSyncedOlderThan(isoCutoff: string): Promise<number>;
}

/**
 * In-memory queue driver used for fast tests and web-preview fallbacks.
 */
export function createMemoryQueueDriver(): OfflineQueueDriver {
  const rows = new Map<string, QueuedLogMutation>();
  return {
    async listPending() {
      return Array.from(rows.values()).filter((r) => r.status !== 'synced' && r.attempts < 5);
    },
    async insert(entry) {
      rows.set(entry.id, { ...entry });
    },
    async markSynced(id) {
      const existing = rows.get(id);
      if (existing) rows.set(id, { ...existing, status: 'synced' });
    },
    async markRetryFailed(id, errorMessage) {
      const existing = rows.get(id);
      if (!existing) return;
      const attempts = existing.attempts + 1;
      rows.set(id, {
        ...existing,
        attempts,
        status: attempts >= 5 ? 'failed' : 'pending',
        lastError: errorMessage,
      });
    },
    async pruneSyncedOlderThan(isoCutoff) {
      let removed = 0;
      for (const [id, entry] of rows.entries()) {
        if (entry.status === 'synced' && entry.createdAt < isoCutoff) {
          rows.delete(id);
          removed += 1;
        }
      }
      return removed;
    },
  };
}

/**
 * Wraps an expo-sqlite async database connection when running on native iOS/Android.
 */
export function createExpoSqliteDriver(db: {
  execAsync(sql: string): Promise<void>;
  getAllAsync<T>(sql: string): Promise<T[]>;
  runAsync(sql: string, params: unknown[]): Promise<void>;
}): OfflineQueueDriver {
  let initialized = false;
  const ensureTable = async () => {
    if (initialized) return;
    await db.execAsync(`
      CREATE TABLE IF NOT EXISTS hp_sync_queue (
        id TEXT PRIMARY KEY NOT NULL,
        created_at TEXT NOT NULL,
        attempts INTEGER NOT NULL DEFAULT 0,
        status TEXT NOT NULL DEFAULT 'pending',
        last_error TEXT,
        payload_json TEXT NOT NULL
      );
    `);
    initialized = true;
  };

  return {
    async listPending() {
      await ensureTable();
      const rawRows = await db.getAllAsync<{
        id: string;
        created_at: string;
        attempts: number;
        status: 'pending' | 'synced' | 'failed';
        last_error: string | null;
        payload_json: string;
      }>(`SELECT * FROM hp_sync_queue WHERE status != 'synced' AND attempts < 5 ORDER BY created_at ASC`);
      return rawRows.map((row) => ({
        id: row.id,
        createdAt: row.created_at,
        attempts: row.attempts,
        status: row.status,
        lastError: row.last_error,
        payload: JSON.parse(row.payload_json) as QueuedLogMutation['payload'],
      }));
    },
    async insert(entry) {
      await ensureTable();
      await db.runAsync(
        `INSERT OR REPLACE INTO hp_sync_queue (id, created_at, attempts, status, last_error, payload_json) VALUES (?, ?, ?, ?, ?, ?)`,
        [
          entry.id,
          entry.createdAt,
          entry.attempts,
          entry.status,
          entry.lastError,
          JSON.stringify(entry.payload),
        ]
      );
    },
    async markSynced(id) {
      await ensureTable();
      await db.runAsync(`UPDATE hp_sync_queue SET status = 'synced' WHERE id = ?`, [id]);
    },
    async markRetryFailed(id, errorMessage) {
      await ensureTable();
      await db.runAsync(
        `UPDATE hp_sync_queue SET attempts = attempts + 1, last_error = ?, status = CASE WHEN attempts + 1 >= 5 THEN 'failed' ELSE 'pending' END WHERE id = ?`,
        [errorMessage, id]
      );
    },
    async pruneSyncedOlderThan(isoCutoff) {
      await ensureTable();
      await db.runAsync(`DELETE FROM hp_sync_queue WHERE status = 'synced' AND created_at < ?`, [
        isoCutoff,
      ]);
      return 0;
    },
  };
}

export class OfflineSyncEngine {
  constructor(private readonly driver: OfflineQueueDriver) {}

  async enqueueLog(payload: QueuedLogMutation['payload']): Promise<QueuedLogMutation> {
    const entry: QueuedLogMutation = {
      id: `mlog_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
      createdAt: new Date().toISOString(),
      attempts: 0,
      status: 'pending',
      lastError: null,
      payload,
    };
    await this.driver.insert(entry);
    return entry;
  }

  async pendingCount(): Promise<number> {
    return (await this.driver.listPending()).length;
  }

  async flushQueue(
    uploader: (payload: QueuedLogMutation['payload']) => Promise<void>
  ): Promise<{ synced: number; remaining: number }> {
    const pending = await this.driver.listPending();
    let synced = 0;
    for (const item of pending) {
      try {
        await uploader(item.payload);
        await this.driver.markSynced(item.id);
        synced += 1;
      } catch (err) {
        await this.driver.markRetryFailed(
          item.id,
          err instanceof Error ? err.message : 'Network error'
        );
      }
    }
    const remaining = (await this.driver.listPending()).length;
    return { synced, remaining };
  }
}

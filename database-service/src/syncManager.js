const stats = {
  pending: 0,
  replicated: 0,
  failed: 0,
  last_error: '',
};

const mirrorReadyPools = new Set();

async function ensureMirrorTable(pgAdapter) {
  if (mirrorReadyPools.has(pgAdapter.name)) return;
  await pgAdapter.execSql({
    sql: `CREATE TABLE IF NOT EXISTS opms_doc_mirror (
      collection TEXT NOT NULL,
      doc_id TEXT NOT NULL,
      doc_jsonb JSONB NOT NULL,
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      PRIMARY KEY (collection, doc_id)
    )`,
    params_json: '[]',
  });
  mirrorReadyPools.add(pgAdapter.name);
}

async function replicateOperation(primary, backup, op, req, result) {
  if (!backup) return;

  // Same-engine direct replay
  if (primary.engine === backup.engine) {
    if (typeof backup[op] === 'function') {
      await backup[op](req);
    }
    return;
  }

  // Cross-engine mirror: MongoDB -> PostgreSQL JSONB table
  if (primary.engine === 'mongodb' && backup.engine === 'postgres') {
    await ensureMirrorTable(backup);
    const collection = String(req.collection || 'default');
    if (op === 'insertOne') {
      const docId = String(result?.inserted_id || '');
      if (docId) {
        await backup.execSql({
          sql: `INSERT INTO opms_doc_mirror (collection, doc_id, doc_jsonb, updated_at)
                VALUES ($1, $2, $3::jsonb, NOW())
                ON CONFLICT (collection, doc_id) DO UPDATE SET doc_jsonb = EXCLUDED.doc_jsonb, updated_at = NOW()`,
          params_json: JSON.stringify([collection, docId, result.doc_json || req.doc_json || '{}']),
        });
      }
    } else if (op === 'deleteOne') {
      const filter = req.filter_json ? JSON.parse(req.filter_json) : {};
      if (filter._id) {
        await backup.execSql({
          sql: `DELETE FROM opms_doc_mirror WHERE collection = $1 AND doc_id = $2`,
          params_json: JSON.stringify([collection, String(filter._id)]),
        });
      }
    }
  }
}

async function runWithRetry(task, attempt = 0) {
  try {
    await replicateOperation(task.primary, task.backup, task.op, task.req, task.result);
    stats.pending = Math.max(0, stats.pending - 1);
    stats.replicated += 1;
  } catch (err) {
    if (attempt < 2) {
      const delayMs = 500 * Math.pow(3, attempt);
      setTimeout(() => void runWithRetry(task, attempt + 1), delayMs);
      return;
    }
    stats.pending = Math.max(0, stats.pending - 1);
    stats.failed += 1;
    stats.last_error = err?.message || 'sync_failed';
    console.warn(`[database-service] Backup sync failed (${task.primary.name} -> ${task.backup.name}): ${stats.last_error}`);
  }
}

function enqueueSync(primary, backup, op, req, result) {
  if (!backup) return;
  stats.pending += 1;
  setImmediate(() => {
    void runWithRetry({ primary, backup, op, req, result });
  });
}

function getSyncStats() {
  return { ...stats };
}

module.exports = {
  enqueueSync,
  getSyncStats,
  replicateOperation,
};

const { Pool } = require('pg');

function createPostgresAdapter(name, url) {
  const pool = new Pool({
    connectionString: url,
    max: 20,
    idleTimeoutMillis: 30000,
    connectionTimeoutMillis: 5000,
  });
  let ready = false;

  pool.on('error', () => {
    ready = false;
  });

  async function ping() {
    const t0 = Date.now();
    await pool.query('SELECT 1');
    ready = true;
    return { ok: true, latency_ms: Date.now() - t0, error: '' };
  }

  async function querySql({ sql, params_json }) {
    const params = params_json ? JSON.parse(params_json) : [];
    const res = await pool.query(sql, Array.isArray(params) ? params : []);
    ready = true;
    return {
      ok: true,
      rows_json: JSON.stringify(res.rows || []),
      row_count: res.rowCount ?? (res.rows ? res.rows.length : 0),
      error: '',
    };
  }

  async function execSql({ sql, params_json }) {
    const params = params_json ? JSON.parse(params_json) : [];
    const res = await pool.query(sql, Array.isArray(params) ? params : []);
    ready = true;
    return { ok: true, affected_rows: res.rowCount || 0, error: '' };
  }

  async function runTransaction({ statements = [] }) {
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      const results = [];
      for (const stmt of statements) {
        const params = stmt.params_json ? JSON.parse(stmt.params_json) : [];
        const r = await client.query(stmt.sql, Array.isArray(params) ? params : []);
        results.push({ row_count: r.rowCount || 0, rows: r.rows || [] });
      }
      await client.query('COMMIT');
      ready = true;
      return { ok: true, results_json: JSON.stringify(results), error: '' };
    } catch (err) {
      await client.query('ROLLBACK').catch(() => {});
      throw err;
    } finally {
      client.release();
    }
  }

  return {
    name,
    engine: 'postgres',
    isReady: () => ready,
    connect: ping,
    ping,
    querySql,
    execSql,
    runTransaction,
    close: () => pool.end(),
  };
}

module.exports = { createPostgresAdapter };

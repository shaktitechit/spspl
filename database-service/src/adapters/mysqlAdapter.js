const mysql = require('mysql2/promise');

function createMysqlAdapter(name, url) {
  const pool = mysql.createPool({
    uri: url,
    connectionLimit: 20,
    waitForConnections: true,
    connectTimeout: 5000,
  });
  let ready = false;

  async function ping() {
    const t0 = Date.now();
    await pool.query('SELECT 1');
    ready = true;
    return { ok: true, latency_ms: Date.now() - t0, error: '' };
  }

  async function querySql({ sql, params_json }) {
    const params = params_json ? JSON.parse(params_json) : [];
    const [rows] = await pool.execute(sql, Array.isArray(params) ? params : []);
    ready = true;
    const list = Array.isArray(rows) ? rows : [];
    return {
      ok: true,
      rows_json: JSON.stringify(list),
      row_count: list.length,
      error: '',
    };
  }

  async function execSql({ sql, params_json }) {
    const params = params_json ? JSON.parse(params_json) : [];
    const [res] = await pool.execute(sql, Array.isArray(params) ? params : []);
    ready = true;
    return { ok: true, affected_rows: Number(res?.affectedRows || 0), error: '' };
  }

  async function runTransaction({ statements = [] }) {
    const conn = await pool.getConnection();
    try {
      await conn.beginTransaction();
      const results = [];
      for (const stmt of statements) {
        const params = stmt.params_json ? JSON.parse(stmt.params_json) : [];
        const [rows] = await conn.execute(stmt.sql, Array.isArray(params) ? params : []);
        results.push({ rows });
      }
      await conn.commit();
      ready = true;
      return { ok: true, results_json: JSON.stringify(results), error: '' };
    } catch (err) {
      await conn.rollback().catch(() => {});
      throw err;
    } finally {
      conn.release();
    }
  }

  return {
    name,
    engine: 'mysql',
    isReady: () => ready,
    connect: ping,
    ping,
    querySql,
    execSql,
    runTransaction,
    close: () => pool.end(),
  };
}

module.exports = { createMysqlAdapter };

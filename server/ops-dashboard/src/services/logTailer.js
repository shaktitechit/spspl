import fs from 'node:fs/promises';

/**
 * Tails a log file from its end (plus an initial tail snapshot) and invokes
 * `onLines(lines, isInitial)` whenever new lines appear. Logrotate-safe.
 */
export function createLogTailer(filePath, { initialBytes = 32768, initialMaxLines = 40, intervalMs = 1000, onLines, onError }) {
  let offset = 0;
  let partial = '';
  let stopped = false;
  let timer = null;

  async function init() {
    try {
      const stat = await fs.stat(filePath);
      const start = Math.max(0, stat.size - initialBytes);
      offset = stat.size;
      if (stat.size > 0) {
        const fh = await fs.open(filePath, 'r');
        try {
          const buf = Buffer.alloc(stat.size - start);
          await fh.read(buf, 0, buf.length, start);
          const lines = buf.toString('utf8').split('\n').filter(Boolean);
          if (lines.length > 0) {
            onLines(lines.slice(-initialMaxLines), true);
          }
        } finally {
          await fh.close();
        }
      }
    } catch (err) {
      if (onError) onError(err);
    }
  }

  async function poll() {
    if (stopped) return;
    try {
      const stat = await fs.stat(filePath);
      if (stat.size < offset) {
        // Logrotated or truncated
        offset = 0;
        partial = '';
      }
      if (stat.size > offset) {
        const len = Math.min(stat.size - offset, 512 * 1024); // cap 512 KB per tick
        const fh = await fs.open(filePath, 'r');
        try {
          const buf = Buffer.alloc(len);
          await fh.read(buf, 0, len, offset);
          offset += len;
          const text = partial + buf.toString('utf8');
          const parts = text.split('\n');
          partial = parts.pop() || '';
          const lines = parts.filter(Boolean);
          if (lines.length > 0) {
            onLines(lines, false);
          }
        } finally {
          await fh.close();
        }
      }
    } catch (err) {
      if (err.code !== 'ENOENT' && onError) onError(err);
    } finally {
      if (!stopped) {
        timer = setTimeout(poll, intervalMs);
      }
    }
  }

  init().then(() => {
    if (!stopped) timer = setTimeout(poll, intervalMs);
  });

  return () => {
    stopped = true;
    if (timer) clearTimeout(timer);
  };
}

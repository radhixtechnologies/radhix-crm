// Keep the liveness route independent from MongoDB so monitoring can distinguish
// a database outage from a process that needs restarting.
function createReadiness(connection, timeoutMS = 2000) {
  let pending;
  async function probe() {
    if (connection.readyState !== 1 || !connection.db) return false;
    let timer;
    try {
      const deadline = new Promise(resolve => {
        timer = setTimeout(() => resolve(false), timeoutMS);
      });
      const check = connection.db.command({ ping: 1 }, { timeoutMS });
      const result = await Promise.race([check, deadline]);
      return result?.ok === 1 && connection.readyState === 1;
    } catch {
      return false;
    } finally {
      clearTimeout(timer);
    }
  }
  return async (_req, res) => {
    if (!pending) pending = probe().finally(() => { pending = null; });
    const ready = await pending;
    res.set('Cache-Control', 'no-store');
    res.status(ready ? 200 : 503).json({ status: ready ? 'ready' : 'unavailable' });
  };
}

module.exports = { createReadiness };

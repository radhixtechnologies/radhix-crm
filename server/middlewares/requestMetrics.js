const { randomUUID } = require('node:crypto');

// Keep customer identifiers, URLs, authentication headers and request bodies out of logs.
module.exports = function requestMetrics(req, res, next) {
  const id = randomUUID();
  const start = performance.now();
  res.setHeader('X-Request-Id', id);
  res.once('finish', () => {
    const durationMs = Math.round(performance.now() - start);
    if (res.statusCode < 500 && durationMs < 1500) return;
    const output = res.statusCode >= 500 ? console.error : console.warn;
    output(JSON.stringify({
      event: res.statusCode >= 500 ? 'api_error' : 'slow_response',
      requestId: id, method: req.method, route: req.route?.path || 'unmatched',
      status: res.statusCode, durationMs,
    }));
  });
  next();
};
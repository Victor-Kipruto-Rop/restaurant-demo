import assert from 'node:assert/strict';

// Authentication, recovery and administrative HTML must not be cached, framed,
// or leak URL context to unrelated origins. Fail closed on absent headers.
export function assertProtectedPageHeaders(response, label) {
  assert.equal(response.status, 200, label);
  const h = response.headers;
  assert.match(h.get('content-type') || '', /text\/html/i, label);
  assert.match(h.get('cache-control') || '', /(?:^|,\s*)no-store(?:,|$)/i, label);
  assert.equal(h.get('referrer-policy'), 'no-referrer', label);
  assert.equal(h.get('x-content-type-options'), 'nosniff', label);
  assert.equal(h.get('x-frame-options'), 'DENY', label);
  const csp = h.get('content-security-policy') || '';
  assert.match(csp, /(?:^|;\s*)frame-ancestors 'none'(?:;|$)/i, label);
  assert.match(csp, /(?:^|;\s*)base-uri 'self'(?:;|$)/i, label);
  if (!/\/admin\/?$/.test(label)) {
    assert.match(csp, /(?:^|;\s*)form-action 'self'(?:;|$)/i, label);
    const permissions = h.get('permissions-policy') || '';
    for (const feature of ['camera', 'microphone', 'geolocation']) {
      assert.ok(permissions.includes(feature + '=()'), label + ' missing ' + feature);
    }
  }
}

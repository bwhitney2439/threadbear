// Fetch's useful error is usually in its cause, or in an AggregateError
// from trying several addresses. Only codes go into the public message:
// cause messages and addresses can contain private connection details.
const NETWORK_CODES = new Set([
  'ECONNRESET', 'ECONNREFUSED', 'ECONNABORTED', 'ENOTFOUND', 'EAI_AGAIN',
  'ETIMEDOUT', 'EHOSTUNREACH', 'ENETUNREACH', 'ENETDOWN', 'EADDRNOTAVAIL', 'EPROTO', 'EPIPE',
  'UND_ERR_CONNECT_TIMEOUT', 'UND_ERR_HEADERS_TIMEOUT',
  'UND_ERR_BODY_TIMEOUT', 'UND_ERR_SOCKET', 'UND_ERR_DESTROYED', 'UND_ERR_CLOSED', 'UND_ERR_ABORTED',
  'CERT_HAS_EXPIRED', 'DEPTH_ZERO_SELF_SIGNED_CERT',
  'UNABLE_TO_VERIFY_LEAF_SIGNATURE', 'ERR_TLS_CERT_ALTNAME_INVALID',
  'SELF_SIGNED_CERT_IN_CHAIN', 'UNABLE_TO_GET_ISSUER_CERT_LOCALLY',
]);

export function withNetworkCause(error: unknown): unknown {
  try {
    if (!(error instanceof Error)) return error;
    const pending: unknown[] = [error];
    const seen = new Set<object>();
    const codes = new Set<string>();
    for (let i = 0; i < pending.length && i < 16 && codes.size < 3; i++) {
      const item = pending[i];
      if (!item || typeof item !== 'object' || seen.has(item)) continue;
      seen.add(item);
      const e = item as { code?: unknown; name?: unknown; cause?: unknown; errors?: unknown };
      if (typeof e.code === 'string' && NETWORK_CODES.has(e.code)) codes.add(e.code);
      if (codes.size < 3 && (e.name === 'TimeoutError' || e.name === 'AbortError')) codes.add(e.name);
      if (e.cause) pending.push(e.cause);
      if (Array.isArray(e.errors)) pending.push(...e.errors.slice(0, 4));
    }
    return codes.size ? new Error(`${error.message} (${[...codes].join(', ')})`, { cause: error }) : error;
  } catch {
    // A diagnostic must never replace the failure it's meant to explain.
    return error;
  }
}

// Failures from before the request could have left this computer. A lookup or
// a connect that failed sent nothing; anything later may have been acted on.
const BEFORE_SENDING = new Set([
  'ENOTFOUND', 'EAI_AGAIN', 'ECONNREFUSED', 'EADDRNOTAVAIL', 'UND_ERR_CONNECT_TIMEOUT',
  'CERT_HAS_EXPIRED', 'DEPTH_ZERO_SELF_SIGNED_CERT', 'UNABLE_TO_VERIFY_LEAF_SIGNATURE',
  'ERR_TLS_CERT_ALTNAME_INVALID', 'SELF_SIGNED_CERT_IN_CHAIN', 'UNABLE_TO_GET_ISSUER_CERT_LOCALLY',
]);

/** A reply that came but couldn't be read: the write behind it may stand. */
export function replyLost(error: Error): Error {
  return Object.assign(error, { replyLost: true });
}

/**
 * Whether a write that failed this way may have gone through all the same:
 * no answer in time, or a connection lost with it on its way. False for one
 * that never left, and for a refusal the other side answered with.
 */
export function mayHaveArrived(error: unknown): boolean {
  const pending: unknown[] = [error];
  const seen = new Set<object>();
  let unsure = false;
  for (let i = 0; i < pending.length && i < 16; i++) {
    const item = pending[i];
    if (!item || typeof item !== 'object' || seen.has(item)) continue;
    seen.add(item);
    const e = item as { code?: unknown; name?: unknown; syscall?: unknown; replyLost?: unknown; cause?: unknown; errors?: unknown };
    if (e.replyLost === true) return true;
    if (typeof e.code === 'string' && (BEFORE_SENDING.has(e.code) || e.syscall === 'connect')) return false;
    if (e.name === 'TimeoutError' || e.name === 'AbortError' || (typeof e.code === 'string' && NETWORK_CODES.has(e.code))) unsure = true;
    if (e.cause) pending.push(e.cause);
    if (Array.isArray(e.errors)) pending.push(...e.errors.slice(0, 4));
  }
  return unsure;
}

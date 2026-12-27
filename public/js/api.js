export const creds = {
  get passcode() { return localStorage.getItem('morsel.passcode') || ''; },
  set passcode(v) { localStorage.setItem('morsel.passcode', v); },
  get claudeKey() { return localStorage.getItem('morsel.claudeKey') || ''; },
  set claudeKey(v) { localStorage.setItem('morsel.claudeKey', v); },
  get groqKey() { return localStorage.getItem('morsel.groqKey') || ''; },
  set groqKey(v) { localStorage.setItem('morsel.groqKey', v); },
};

export class ApiError extends Error {
  constructor(message, status) {
    super(message);
    this.status = status;
  }
}

async function request(path, { method = 'GET', body, headers = {} } = {}) {
  let res;
  try {
    res = await fetch(path, {
      method,
      headers: { 'x-passcode': creds.passcode, ...(body ? { 'Content-Type': 'application/json' } : {}), ...headers },
      body: body ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw new ApiError("You're offline. Try again when you have signal.", 0);
  }
  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    if (res.status === 401) window.dispatchEvent(new Event('morsel:locked'));
    throw new ApiError(data.error || `Request failed (${res.status})`, res.status);
  }
  return res;
}

export const sendWithHeaders = (path, body, headers) => request(path, { method: 'POST', body, headers }).then((r) => r.json());
export const getJson = (path) => request(path).then((r) => r.json());
export const sendJson = (method, path, body) => request(path, { method, body }).then((r) => r.json());
export const getBlob = (path) => request(path).then((r) => r.blob());

/** Posts to /api/chat and calls onEvent for every line of the reply. */
export async function chat(body, onEvent) {
  const res = await request('/api/chat', { method: 'POST', body, headers: creds.claudeKey ? { 'x-claude-key': creds.claudeKey } : {} });
  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '', finished = false;
  for (;;) {
    const { value, done } = await reader.read();
    buffer += decoder.decode(value, { stream: !done });
    const lines = buffer.split('\n');
    buffer = lines.pop();
    for (const line of lines) {
      if (!line) continue;
      const event = JSON.parse(line);
      if (event.type === 'done' || event.type === 'error') finished = true;
      onEvent(event);
    }
    if (done) break;
  }
  if (!finished) throw new ApiError('The connection dropped before Claude finished. Send it again.', 0);
}

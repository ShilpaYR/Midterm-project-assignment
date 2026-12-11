import { RelayError } from './harness.mjs';

export function createApi(harness, { maxDelay, mode, schedule, clock = Date.now }) {
  return async (request) => {
    let status = 200;
    let result;
    try {
      const path = new URL(request.url).pathname;
      if (path === '/api/health' && request.method === 'GET') {
        result = { status: 'ok', mode, maxDelay };
      } else {
        const id = /^Bearer ([a-f0-9]{48})$/.exec(request.headers.get('Authorization') ?? '')?.[1];
        if (!id) throw new RelayError('Workspace authorization is required.', 401);
        if (path === '/api/state' && request.method === 'GET') {
          result = await harness.read(id);
        } else if (request.method === 'POST' && ['/api/inbox', '/api/decide', '/api/recover'].includes(path)) {
          if (path === '/api/recover') {
            result = await harness.tick(id);
          } else {
            if (!request.headers.get('Content-Type')?.startsWith('application/json')) {
              throw new RelayError('Send JSON.', 415);
            }
            const reader = request.body?.getReader();
            let text = '';
            if (reader) {
              const decoder = new TextDecoder();
              let size = 0;
              for (;;) {
                const { value, done } = await reader.read();
                if (done) break;
                size += value.byteLength;
                if (size > 2048) {
                  await reader.cancel();
                  throw new RelayError('Request is too large.', 413);
                }
                text += decoder.decode(value, { stream: true });
              }
              text += decoder.decode();
            }
            let data;
            try {
              data = JSON.parse(text);
            } catch {
              throw new RelayError('Invalid JSON.');
            }
            if (!data || typeof data !== 'object' || Array.isArray(data)) throw new RelayError('Send a JSON object.');
            result = path === '/api/inbox'
              ? await harness.submit(id, data)
              : await harness.decide(id, data.id, data.decision);
          }
          if (schedule) {
            for (const timer of result.timers) {
              const delay = timer.dueAt - clock();
              if (timer.status === 'scheduled' && delay <= maxDelay * 1000) schedule(id, Math.max(0, delay));
            }
          }
        } else {
          throw new RelayError('API route not found.', 404);
        }
      }
    } catch (error) {
      status = error instanceof RelayError ? error.status : 500;
      if (status === 500) console.error(error);
      result = { error: status === 500 ? 'The server could not complete the request.' : error.message };
    }
    return Response.json(result, { status, headers: { 'Cache-Control': 'no-store' } });
  };
}

import type { IncomingMessage, ServerResponse } from 'node:http';
import type { LookupResponse } from '../src/features/company-intelligence/types';
import { createOgdService, LocalBudget } from './ogd';

export function createHandler(service: (id:string,client:string) => Promise<LookupResponse>, options: {
  clientAddress?: (req: IncomingMessage) => string | undefined;
} = {}) {
  return async (req: IncomingMessage, res: ServerResponse) => {
    const send = (status:number, body:LookupResponse) => {
      res.writeHead(status, {'content-type':'application/json; charset=utf-8','cache-control':'no-store','x-content-type-options':'nosniff'});
      res.end(JSON.stringify(body));
    };
    if (req.method !== 'POST') return send(405,{ok:false,error:'invalid'});
    const origin = req.headers.origin;
    try {
      if (origin && new URL(origin).host !== req.headers.host) return send(403,{ok:false,error:'invalid'});
      if (!req.headers['content-type']?.toLowerCase().startsWith('application/json')) return send(415,{ok:false,error:'invalid'});
      if (Number(req.headers['content-length'] ?? 0) > 256) return send(413,{ok:false,error:'invalid'});
      let text = '';
      for await (const part of req) {
        text += String(part);
        if (Buffer.byteLength(text) > 256) return send(413,{ok:false,error:'invalid'});
      }
      const body = JSON.parse(text) as unknown;
      if (!body || typeof body !== 'object' || Array.isArray(body) || Object.keys(body).length !== 1 || !('identifier' in body) || typeof body.identifier !== 'string') return send(400,{ok:false,error:'invalid'});
      const client = options.clientAddress ? options.clientAddress(req) : req.socket.remoteAddress ?? 'unknown';
      if (!client) return send(503, { ok:false, error:'unavailable' });
      const result = await service(body.identifier, client);
      const codes = { invalid:400, not_found:200, unavailable:503, timeout:504, rate_limited:429, budget_exhausted:429, configuration:503, unexpected:502 };
      return send(result.ok ? 200 : codes[result.error],result);
    } catch { return send(400,{ok:false,error:'invalid'}); }
  };
}
export function localHandler(key?:string) {
  return createHandler(createOgdService({key, budget:new LocalBudget()}));
}

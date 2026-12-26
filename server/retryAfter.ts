// Only propagate explicit, usable upstream retry times.
export function retryAtFromHeader(value: string | null, now: number): number | undefined {
  if (!value) return undefined;
  const trimmed = value.trim();
  const at = /^\d+$/.test(trimmed) ? now + Number(trimmed) * 1000 :
    /^[A-Za-z]{3}, /.test(trimmed) ? Date.parse(trimmed) : NaN;
  return Number.isFinite(at) && at > now && at - now <= 86400000 ? at : undefined;
}

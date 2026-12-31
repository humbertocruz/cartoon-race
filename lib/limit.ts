// Freio simples por IP, na memória de cada instância. O IP não é gravado.
const hits = new Map<string, number[]>();
export function limited(req: Request, max: number, ms = 60_000) {
  const ip = req.headers.get('x-forwarded-for')?.split(',')[0].trim() ?? 'local', key = `${ip}:${max}`, now = Date.now();
  const recent = (hits.get(key) ?? []).filter(t => now - t < ms);
  if (hits.size > 5000) hits.clear();
  hits.set(key, [...recent, now]);
  return recent.length >= max;
}

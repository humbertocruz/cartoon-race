import { limited } from '@/lib/limit';
import { issueRun } from '@/lib/run-token';

export async function POST(req: Request) {
  if (limited(req, 60)) return Response.json({ error: 'Muitas largadas seguidas.' }, { status: 429 });
  return Response.json(issueRun(), { headers: { 'cache-control': 'no-store' } });
}

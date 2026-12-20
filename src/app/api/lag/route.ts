// Local-only lag log: the game posts long frames here and they are appended to lag.log next to the server, so a slow spot can be read afterwards.
import { appendFile } from 'node:fs/promises';
import { join } from 'node:path';
export const dynamic = 'force-dynamic';
export async function POST(req: Request) {
	try {
		const host = req.headers.get('host') ?? ''; if (!/^(127\.0\.0\.1|localhost)(:\d+)?$/.test(host)) return new Response('local only', { status: 403 });
		const text = (await req.text()).slice(0, 20000);
		await appendFile(join(process.cwd(), 'lag.log'), text.endsWith('\n') ? text : text + '\n');
	} catch { /* a log that cannot be written must never matter to the game */ }
	return new Response(null, { status: 204 });
}

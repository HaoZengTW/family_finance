// LINE Webhook：使用者傳訊息給 bot（或把 bot 加入群組）時，回覆對應的 LINE ID，方便貼到後台。
// Webhook URL：https://<project-ref>.supabase.co/functions/v1/line-webhook?bot=<Bot 編號>

// ── service role RPC 與 LINE Messaging API（每支 Function 單檔，方便部署）──
const SUPABASE_URL = Deno.env.get('SUPABASE_URL') ?? '';
const SERVICE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';

// 以 service role 呼叫只開放給 service_role 的 RPC
async function serviceRpc<T>(name: string, body: Record<string, unknown> = {}): Promise<T> {
  const response = await fetch(`${SUPABASE_URL}/rest/v1/rpc/${name}`, {
    method: 'POST', body: JSON.stringify(body), signal: AbortSignal.timeout(10_000),
    headers: { apikey: SERVICE_KEY, Authorization: 'Bearer ' + SERVICE_KEY, 'Content-Type': 'application/json' },
  });
  if (!response.ok) throw new Error('rpc ' + name + ' ' + response.status);
  // 回傳 void 的 RPC 可能是 204 無內容
  const raw = await response.text();
  return (raw ? JSON.parse(raw) : null) as T;
}

type Credentials = { household_id: string; token: string; secret: string; recipients: string[] } | null;
const credentials = (bot: number) => serviceRpc<Credentials>('line_bot_credentials', { p_bot: bot });

type Message = { type: 'text'; text: string };
const text = (value: string): Message => ({ type: 'text', text: value.slice(0, 5000) });

async function reply(token: string, replyToken: string, messages: Message[]) {
  await fetch('https://api.line.me/v2/bot/message/reply', {
    method: 'POST', signal: AbortSignal.timeout(10_000),
    headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
    body: JSON.stringify({ replyToken, messages }),
  }).catch(() => null);
}
// ── 以上 ──

async function validSignature(secret: string, body: string, signature: string | null) {
  if (!signature) return false;
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['verify']);
  let expected: Uint8Array;
  try { expected = Uint8Array.from(atob(signature), c => c.charCodeAt(0)); } catch { return false; }
  return crypto.subtle.verify('HMAC', key, expected, new TextEncoder().encode(body));
}

Deno.serve(async (request) => {
  if (request.method !== 'POST') return new Response('POST only', { status: 405 });
  const bot = Number(new URL(request.url).searchParams.get('bot'));
  const body = await request.text();
  if (!Number.isSafeInteger(bot) || bot <= 0) return new Response('not found', { status: 404 });
  try {
    const creds = await credentials(bot);
    if (!creds) return new Response('not found', { status: 404 });
    if (!await validSignature(creds.secret, body, request.headers.get('x-line-signature'))) {
      return new Response('unauthorized', { status: 401 });
    }
    const events = (JSON.parse(body).events ?? []) as Array<Record<string, any>>;
    for (const event of events) {
      if (!event.replyToken || !['message', 'follow', 'join'].includes(event.type)) continue;
      const source = event.source ?? {};
      const [label, id] = source.groupId ? ['群組 ID', source.groupId] : source.roomId ? ['聊天室 ID', source.roomId] : ['你的 LINE ID', source.userId];
      if (!id) continue;
      await reply(creds.token, event.replyToken, [text(`${label}：`), text(String(id)), text('請把上面這串 ID 貼到理財簿「通知設定」的通知對象。')]);
    }
    return new Response('ok');
  } catch {
    return new Response('error', { status: 500 });
  }
});

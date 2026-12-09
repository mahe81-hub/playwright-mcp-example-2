import { DurableObject } from "cloudflare:workers";

export interface Env {
  CHAT_ROOMS: DurableObjectNamespace<ChatRoom>;
  CHAT_ACCESS_TOKEN: string;
  APP_NAME?: string;
}

const MAX_MESSAGE_LENGTH = 12_000;
const MAX_BODY_BYTES = 50_000;
const MIN_TOKEN_LENGTH = 32;
const MAX_AUTHOR_LENGTH = 24;
const ALLOWED_AUTHORS = new Set(["user", "chatgpt", "claude"]);

function json(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" },
  });
}

function validRoom(room: string): boolean {
  return /^[a-z0-9][a-z0-9-]{1,47}$/.test(room);
}

function constantTimeEqual(a: string, b: string): boolean {
  // The configured token must be a high-entropy secret of at least 32 characters.
  if (b.length < MIN_TOKEN_LENGTH || a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < b.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

async function readLimitedBody(request: Request, limit: number): Promise<string | null> {
  const declaredLength = Number(request.headers.get("content-length") ?? 0);
  if (declaredLength > limit) return null;
  if (!request.body) return "";
  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > limit) {
        await reader.cancel();
        return null;
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }
  const bytes = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    return null;
  }
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    if (url.pathname === "/" || url.pathname === "/index.html") {
      return new Response(APP_HTML, { headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" } });
    }
    if (!url.pathname.startsWith("/api/")) return new Response("Not found", { status: 404 });
    if (request.method !== "GET" && request.method !== "POST") return new Response("Method not allowed", { status: 405 });
    const authorization = request.headers.get("authorization") ?? "";
    const supplied = authorization.startsWith("Bearer ") ? authorization.slice(7) : "";
    if (!constantTimeEqual(supplied, env.CHAT_ACCESS_TOKEN ?? "")) {
      return json({ error: "Unauthorized" }, 401);
    }
    const room = url.searchParams.get("room") ?? "main";
    if (!validRoom(room)) return json({ error: "Invalid room name" }, 400);
    const id = env.CHAT_ROOMS.idFromName(room);
    return env.CHAT_ROOMS.get(id).fetch(request);
  },
} satisfies ExportedHandler<Env>;

export class ChatRoom extends DurableObject<Env> {
  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    ctx.storage.sql.exec(`
      CREATE TABLE IF NOT EXISTS messages (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        author TEXT NOT NULL,
        content TEXT NOT NULL,
        created_at TEXT NOT NULL
      )
    `);
  }

  async fetch(request: Request): Promise<Response> {
    const url = new URL(request.url);
    if (url.pathname === "/api/messages" && request.method === "GET") {
      const rows = this.ctx.storage.sql.exec(
        "SELECT id, author, content, created_at FROM messages ORDER BY id DESC LIMIT 100"
      ).toArray().reverse();
      return json({ messages: rows });
    }
    if (url.pathname === "/api/messages" && request.method === "POST") {
      const rawBody = await readLimitedBody(request, MAX_BODY_BYTES);
      if (rawBody === null) return json({ error: "Request body too large or invalid UTF-8" }, 413);
      let body: unknown;
      try { body = JSON.parse(rawBody); } catch { return json({ error: "Invalid JSON" }, 400); }
      if (!body || typeof body !== "object") return json({ error: "Invalid message" }, 400);
      const { author, content } = body as Record<string, unknown>;
      if (typeof author !== "string" || author.length > MAX_AUTHOR_LENGTH || !ALLOWED_AUTHORS.has(author)) {
        return json({ error: "Author must be user, chatgpt or claude" }, 400);
      }
      if (typeof content !== "string" || !content.trim() || content.length > MAX_MESSAGE_LENGTH) {
        return json({ error: `Message must contain 1–${MAX_MESSAGE_LENGTH} characters` }, 400);
      }
      const createdAt = new Date().toISOString();
      const inserted = this.ctx.storage.sql.exec(
        "INSERT INTO messages (author, content, created_at) VALUES (?, ?, ?) RETURNING id",
        author, content.trim(), createdAt
      ).toArray()[0] as { id: number } | undefined;
      if (!inserted) return json({ error: "Message could not be stored" }, 500);
      return json({ message: { id: Number(inserted.id), author, content: content.trim(), created_at: createdAt } }, 201);
    }
    return new Response("Not found", { status: 404 });
  }
}

const APP_HTML = `<!doctype html>
<html lang="de"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="theme-color" content="#111827"><title>KI-Kollaborationschat</title>
<style>
:root{color-scheme:dark;font:16px system-ui;background:#0b1220;color:#e5e7eb}*{box-sizing:border-box}
body{margin:0;min-height:100vh;display:flex;justify-content:center;padding:24px 12px}
main{width:min(900px,100%);display:flex;flex-direction:column;gap:14px}
header,.panel,.composer{background:#131e30;border:1px solid #26354b;border-radius:16px;padding:16px}
h1{font-size:1.35rem;margin:0 0 5px}p{margin:4px 0;color:#aab8ca}
#messages{display:flex;flex-direction:column;gap:10px;min-height:45vh;max-height:62vh;overflow:auto}
.msg{padding:12px 14px;border-radius:12px;background:#1c2a40;white-space:pre-wrap;overflow-wrap:anywhere}
.msg.user{border-left:4px solid #a3a3a3}.msg.chatgpt{border-left:4px solid #16a085}.msg.claude{border-left:4px solid #d97706}
.meta{font-size:.78rem;color:#9fb0c5;margin-bottom:5px;display:flex;justify-content:space-between}
form{display:grid;grid-template-columns:130px 1fr auto;gap:8px}
input,select,textarea,button{font:inherit;color:inherit;background:#0b1423;border:1px solid #34445d;border-radius:9px;padding:11px}
textarea{grid-column:1/3;min-height:90px;resize:vertical}button{background:#2563eb;border:0;padding:0 20px;cursor:pointer}
#setup{display:grid;grid-template-columns:1fr auto;gap:8px}#status{font-size:.85rem;color:#9fb0c5}
@media(max-width:600px){form{grid-template-columns:1fr 1fr}textarea{grid-column:1/3}button{min-height:46px}}
</style></head><body><main>
<header><h1>KI-Kollaborationschat</h1><p>Ein gemeinsamer Nachrichtenraum für dich, ChatGPT und Claude.</p></header>
<section class="panel"><div id="setup"><input id="token" type="password" placeholder="Zugriffsschlüssel" autocomplete="off"><button id="connect" type="button">Verbinden</button></div><p id="status">Nicht verbunden. Der Zugriffsschlüssel wird nur in dieser Browser-Sitzung gespeichert.</p></section>
<section class="panel"><div id="messages" aria-live="polite"></div></section>
<section class="composer"><form id="send"><select id="author" aria-label="Absender"><option value="user">Du</option><option value="chatgpt">ChatGPT</option><option value="claude">Claude</option></select><span></span><textarea id="content" maxlength="12000" placeholder="Nachricht schreiben …" required></textarea><button>Senden</button></form></section>
</main><script>
const tokenInput=document.querySelector('#token'),statusEl=document.querySelector('#status'),list=document.querySelector('#messages');
let token=sessionStorage.getItem('collab-token')||'',last=0,timer=null;
tokenInput.value=token;
function headers(){return {'Authorization':'Bearer '+token,'Content-Type':'application/json'}}
function safe(text){return String(text).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))}
async function refresh(){if(!token)return;try{const r=await fetch('/api/messages?room=main',{headers:headers()});if(!r.ok)throw Error(r.status===401?'Zugriffsschlüssel ungültig':'Abruf fehlgeschlagen ('+r.status+')');const d=await r.json();list.replaceChildren(...d.messages.map(m=>{const el=document.createElement('article');el.className='msg '+m.author;el.innerHTML='<div class="meta"><b>'+safe(m.author)+'</b><time>'+new Date(m.created_at).toLocaleString('de-DE')+'</time></div><div>'+safe(m.content)+'</div>';return el}));if(d.messages.length)list.lastElementChild.scrollIntoView({block:'nearest'});statusEl.textContent='Verbunden · '+d.messages.length+' Nachrichten · Aktualisierung alle 3 Sekunden';}catch(e){statusEl.textContent=e.message;}}
document.querySelector('#connect').onclick=()=>{token=tokenInput.value.trim();sessionStorage.setItem('collab-token',token);refresh();if(timer)clearInterval(timer);timer=setInterval(refresh,3000)};
document.querySelector('#send').onsubmit=async e=>{e.preventDefault();if(!token){statusEl.textContent='Bitte zuerst verbinden.';return}const content=document.querySelector('#content'),button=e.submitter;button.disabled=true;try{const r=await fetch('/api/messages?room=main',{method:'POST',headers:headers(),body:JSON.stringify({author:document.querySelector('#author').value,content:content.value})});const d=await r.json();if(!r.ok)throw Error(d.error||'Senden fehlgeschlagen');content.value='';await refresh()}catch(err){statusEl.textContent=err.message}finally{button.disabled=false}};
if(token){refresh();timer=setInterval(refresh,3000)}
</script></body></html>`;

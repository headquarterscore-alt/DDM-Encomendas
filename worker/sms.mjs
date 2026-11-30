const smsRpc = "https://c--1d4e2f3e-c086-4293-8fd9-9ee55c295b01-prod.lovable.cloud/rest/v1/rpc/receive_shop_sms";
const bodyLimit = 32 * 1024;
const encoder = new TextEncoder();

function reply(status, headers = {}) {
  return new Response(null, { status, headers: { "Cache-Control": "no-store", ...headers } });
}

async function authorized(header, secret) {
  const match = /^Bearer ([^\s]{1,512})$/i.exec(header || "");
  if (!match) return false;
  const [expected, supplied] = await Promise.all([secret, match[1]].map(
    value => crypto.subtle.digest("SHA-256", encoder.encode(value))
  ));
  return crypto.subtle.timingSafeEqual(expected, supplied);
}

async function readMessage(request) {
  if (Number(request.headers.get("Content-Length")) > bodyLimit) return { error: 413 };
  const reader = request.body?.getReader();
  if (!reader) return { error: 400 };
  const decoder = new TextDecoder("utf-8", { fatal: true });
  let length = 0;
  let json = "";
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      length += value.byteLength;
      if (length > bodyLimit) {
        await reader.cancel();
        return { error: 413 };
      }
      json += decoder.decode(value, { stream: true });
    }
    return { message: JSON.parse(json + decoder.decode()) };
  } catch {
    return { error: 400 };
  } finally {
    reader.releaseLock();
  }
}

function timestamp(value) {
  if (typeof value !== "string") return null;
  const parts = /^([1-9]\d{3})-(\d{2})-(\d{2})T(?:[01]\d|2[0-3]):[0-5]\d:[0-5]\d(?:\.\d{1,3})?(?:Z|[+-](?:[01]\d|2[0-3]):[0-5]\d)$/.exec(value);
  if (!parts) return null;
  const [year, month, day] = parts.slice(1).map(Number);
  const lastDay = new Date(Date.UTC(year, month, 0)).getUTCDate();
  if (month < 1 || month > 12 || day < 1 || day > lastDay) return null;
  const epoch = Date.parse(value);
  return Number.isFinite(epoch) ? new Date(epoch).toISOString() : null;
}

function parameters(message) {
  if (!message || typeof message !== "object" || Array.isArray(message)) return null;
  const { id, from, text, received_at } = message;
  if (typeof id !== "string" || !/^[A-Za-z0-9._:-]{1,128}$/.test(id)) return null;
  if (typeof from !== "string" || !/^\+[1-9]\d{7,14}$/.test(from)) return null;
  if (typeof text !== "string" || !text.trim() || [...text].length > 4000 || /[\u0000\uD800-\uDFFF]/u.test(text)) return null;
  const received = timestamp(received_at);
  if (!received) return null;
  return { p_message_id: id, p_sender: from, p_text: text, p_received_at: received };
}

export async function handleRequest(request, env, forward = fetch) {
  const url = new URL(request.url);
  if (url.pathname !== "/api/sms") return env.ASSETS.fetch(request);
  if (request.method !== "POST" && request.method !== "HEAD") return reply(405, { Allow: "POST, HEAD" });
  if (url.protocol !== "https:" || url.search) return reply(400);
  const configured = env.DDM_SMS_TOKEN && env.SUPABASE_SERVICE_ROLE_KEY && url.host === env.DDM_SMS_HOST;
  if (request.method === "HEAD") {
    return reply(configured ? 204 : 503, { "X-DDM-SMS-Check": "configuration" });
  }
  if (!configured) return reply(503);
  if (!await authorized(request.headers.get("Authorization"), env.DDM_SMS_TOKEN)) {
    return reply(401, { "WWW-Authenticate": "Bearer" });
  }
  const contentType = request.headers.get("Content-Type")?.split(";")[0].trim().toLowerCase();
  if (contentType !== "application/json") return reply(415);
  const { error, message } = await readMessage(request);
  if (error) return reply(error);
  const payload = parameters(message);
  if (!payload) return reply(400);

  const key = env.SUPABASE_SERVICE_ROLE_KEY;
  const headers = { apikey: key, "Content-Type": "application/json" };
  // Legacy service-role keys are JWTs. Modern Supabase secret keys use the apikey header alone.
  if (!key.startsWith("sb_secret_")) headers.Authorization = "Bearer " + key;
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 10000);
  try {
    const response = await forward(smsRpc, {
      method: "POST", headers, body: JSON.stringify(payload),
      redirect: "manual", signal: controller.signal
    });
    if (!response.ok) return reply(503);
    const receipt = await response.json();
    return reply(receipt?.received === true ? 204 : 503);
  } catch {
    return reply(503);
  } finally {
    clearTimeout(timeout);
  }
}

export default {
  fetch(request, env) {
    return handleRequest(request, env);
  }
};

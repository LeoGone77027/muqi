import { serveRankingFeed } from "./ranking-feed.mjs";

const MAX_REQUEST_BYTES = 480 * 1024;
const MAX_RESPONSE_BYTES = 1536 * 1024;
const MAX_PROMPT_LENGTH = 120_000;
const MAX_GENERATION_TOKENS = 8192;
const UPSTREAM_TIMEOUT_MS = 55_000;

const providers = new Map([
  ["openai", { protocol: "responses", base: "https://api.openai.com/v1" }],
  ["anthropic", { protocol: "anthropic", base: "https://api.anthropic.com/v1" }],
  ["google", { protocol: "gemini", base: "https://generativelanguage.googleapis.com/v1beta" }],
  ["deepseek", { protocol: "chat", base: "https://api.deepseek.com/v1", disableThinking: true }],
  ["qwen", { protocol: "chat", base: "https://dashscope.aliyuncs.com/compatible-mode/v1" }],
  ["moonshot", { protocol: "chat", base: "https://api.moonshot.cn/v1" }],
  ["siliconflow", { protocol: "chat", base: "https://api.siliconflow.cn/v1" }],
  ["openrouter", { protocol: "chat", base: "https://openrouter.ai/api/v1" }],
]);

function json(payload, status = 200, headers = {}) {
  return new Response(JSON.stringify(payload), {
    status,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "cache-control": "no-store",
      "x-content-type-options": "nosniff",
      ...headers,
    },
  });
}

function failure(error, status, headers) {
  return json({ error }, status, headers);
}

class PayloadTooLarge extends Error {}

async function readJson(message, byteLimit) {
  if (Number(message.headers.get("content-length")) > byteLimit) throw new PayloadTooLarge();
  if (!message.body) throw new SyntaxError();
  const reader = message.body.getReader();
  const decoder = new TextDecoder("utf-8", { fatal: true });
  let size = 0;
  let source = "";
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > byteLimit) throw new PayloadTooLarge();
      source += decoder.decode(value, { stream: true });
    }
    return JSON.parse(source + decoder.decode());
  } catch (error) {
    void reader.cancel().catch(() => {});
    throw error;
  } finally {
    reader.releaseLock();
  }
}

function composeRequest(provider, { model, apiKey, prompt, maxTokens }) {
  const headers = { "content-type": "application/json", accept: "application/json" };
  if (provider.protocol === "gemini") {
    const id = model.replace(/^models\//, "");
    return {
      url: `${provider.base}/models/${encodeURIComponent(id)}:generateContent`,
      headers: { ...headers, "x-goog-api-key": apiKey },
      body: { contents: [{ role: "user", parts: [{ text: prompt }] }], generationConfig: { maxOutputTokens: maxTokens } },
    };
  }
  const messages = [{ role: "user", content: prompt }];
  if (provider.protocol === "anthropic") {
    const legacy = /^(?:claude-3(?:[-.]|$)|claude-(?:opus|sonnet|haiku)-4(?:$|[.-](?:[0-6](?:[.-]|$)|\d{8}(?:$|[.-]))))/i.test(model);
    return {
      url: `${provider.base}/messages`,
      headers: { ...headers, "x-api-key": apiKey, "anthropic-version": legacy ? "2023-06-01" : "2026-10-21" },
      body: { model, messages, max_tokens: maxTokens },
    };
  }
  headers.authorization = `Bearer ${apiKey}`;
  if (provider.protocol === "responses") {
    return {
      url: `${provider.base}/responses`,
      headers,
      body: { model, input: prompt, max_output_tokens: maxTokens, store: false },
    };
  }
  const body = { model, messages, max_tokens: maxTokens };
  if (provider.disableThinking) body.thinking = { type: "disabled" };
  return {
    url: `${provider.base}/chat/completions`,
    headers,
    body,
  };
}

function textParts(parts, accepts) {
  if (typeof parts === "string") return parts;
  if (!Array.isArray(parts)) return "";
  return parts.filter((part) => part && typeof part.text === "string" && accepts(part))
    .map((part) => part.text).join("");
}

function extractText(protocol, result) {
  if (protocol === "responses") {
    if (typeof result?.output_text === "string") return result.output_text;
    if (!Array.isArray(result?.output)) return "";
    return result.output.filter((item) => item?.type === "message")
      .map((item) => textParts(item.content, (part) => part.type === "output_text"))
      .filter(Boolean).join("\n");
  }
  if (protocol === "anthropic") {
    return textParts(result?.content, (part) => part.type === "text");
  }
  if (protocol === "gemini") {
    return textParts(result?.candidates?.[0]?.content?.parts, (part) => part.thought !== true);
  }
  return textParts(result?.choices?.[0]?.message?.content, (part) => part.type === "text");
}

function upstreamFailure(status) {
  if (status === 401 || status === 403) return failure("服务商拒绝授权。请核对密钥、账户与模型权限。", status);
  if (status === 402) return failure("服务商余额不足或当前账户无法使用此模型。", 402);
  if (status === 404) return failure("服务商找不到这个模型。请核对模型 ID 和账户权限。", 404);
  if (status === 429) return failure("已达到服务商频率或额度限制，请查看额度后重试。", 429);
  if (status === 400 || status === 413 || status === 422) return failure("服务商拒绝了请求。请核对模型 ID 或缩短输入。", 400);
  return failure("服务商暂时无法完成请求，请稍后重试。", 502);
}

async function complete(request, origin) {
  if (request.method !== "POST") return failure("请使用 POST 请求。", 405, { allow: "POST" });
  if (!request.headers.get("oai-authenticated-user-id")?.trim()) return failure("请在站点登录后重试。", 401);
  if (request.headers.get("origin") !== origin) return failure("请在工作台页面发起请求。", 403);
  const contentType = request.headers.get("content-type")?.split(";")[0].trim().toLowerCase();
  if (contentType !== "application/json") return failure("请求格式应为 JSON。", 415);

  let data;
  try {
    data = await readJson(request, MAX_REQUEST_BYTES);
  } catch (error) {
    if (error instanceof PayloadTooLarge) return failure("请求过长，请缩短文本后重试。", 413);
    return failure("请求内容不是有效的 JSON。", 400);
  }
  const provider = providers.get(data?.providerId);
  if (!provider || provider.protocol !== data.protocol || provider.base !== data.baseUrl) {
    return failure("这个服务商地址需要由浏览器直连。", 400);
  }
  const { model, apiKey, prompt, maxTokens = 4096 } = data;
  if (typeof model !== "string" || !/^[A-Za-z0-9][A-Za-z0-9._:/-]{0,199}$/.test(model)
    || (provider.protocol === "gemini" && !/^(?:models\/)?[A-Za-z0-9][A-Za-z0-9._-]*$/.test(model))) {
    return failure("请填写有效的模型 ID。", 400);
  }
  if (typeof apiKey !== "string" || !/^[!-~]{1,2048}$/.test(apiKey)) return failure("请填写有效的 API 密钥。", 400);
  if (typeof prompt !== "string" || !prompt.trim()) return failure("请输入要处理的文字。", 400);
  if (prompt.length > MAX_PROMPT_LENGTH) return failure("文本超过 12 万字符，请缩短后重试。", 413);
  if (!Number.isInteger(maxTokens) || maxTokens < 16 || maxTokens > MAX_GENERATION_TOKENS) {
    return failure("生成长度超过接口允许范围。", 400);
  }

  const upstream = composeRequest(provider, { model, apiKey, prompt, maxTokens });
  const controller = new AbortController();
  const cancel = () => controller.abort();
  let timedOut = false;
  const timer = setTimeout(() => {
    timedOut = true;
    cancel();
  }, UPSTREAM_TIMEOUT_MS);
  if (request.signal?.aborted) cancel();
  else request.signal?.addEventListener("abort", cancel, { once: true });
  try {
    const result = await fetch(upstream.url, {
      method: "POST",
      headers: upstream.headers,
      body: JSON.stringify(upstream.body),
      redirect: "manual",
      signal: controller.signal,
    });
    if (!result.ok) {
      void result.body?.cancel().catch(() => {});
      return upstreamFailure(result.status);
    }
    const response = await readJson(result, MAX_RESPONSE_BYTES);
    const text = extractText(provider.protocol, response).trim();
    if (!text) return failure("模型未返回可用文本，请核对模型类型或缩短输入。", 502);
    return json({ text });
  } catch {
    if (timedOut) return failure("服务商响应超时，请缩短输入或稍后重试。", 504);
    return failure("服务商连接失败或响应格式异常，请稍后重试。", 502);
  } finally {
    clearTimeout(timer);
    request.signal?.removeEventListener("abort", cancel);
  }
}

function assetContent(asset) {
  if (typeof asset.text === "string") return asset.text;
  if (typeof Uint8Array.fromBase64 === "function") return Uint8Array.fromBase64(asset.base64);
  const binary = atob(asset.base64);
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index += 1) bytes[index] = binary.charCodeAt(index);
  return bytes;
}

function assetResponse(request, path, assets) {
  const asset = Object.hasOwn(assets, path) ? assets[path] : undefined;
  if (!asset) return new Response("Not Found", { status: 404 });
  if (request.method !== "GET" && request.method !== "HEAD") {
    return new Response("Method Not Allowed", { status: 405, headers: { allow: "GET, HEAD" } });
  }
  return new Response(request.method === "HEAD" ? null : assetContent(asset), {
    headers: {
      "content-type": asset.type,
      "cache-control": "no-cache",
      "referrer-policy": "no-referrer",
      "x-content-type-options": "nosniff",
    },
  });
}

export function makeWorker(assets) {
  return {
    fetch(request) {
      const url = new URL(request.url);
      if (url.pathname === "/api/complete") return complete(request, url.origin);
      if (url.pathname === "/api/ranking-feed") return serveRankingFeed(request, url.searchParams);
      return assetResponse(request, url.pathname === "/" ? "/index.html" : url.pathname, assets);
    },
  };
}

const HONGGUO_URL = "https://hongguoduanju.com/rank/hot-drama";
const RANKING_SNAPSHOT_TTL_MS = 60_000;
const MAX_RANKING_PAGE_BYTES = 768 * 1024;
const beijingDate = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Shanghai", year: "numeric", month: "2-digit", day: "2-digit" });
let hongguoSnapshot;

function trimRankingText(value, limit) {
  return typeof value === "string" ? value.trim().slice(0, limit) : "";
}

function rankingDate(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value ?? "")) return null;
  const date = new Date(`${value}T00:00:00Z`);
  return Number.isFinite(+date) && date.toISOString().slice(0, 10) === value ? date : null;
}

function rankingQuery(params) {
  const start = rankingDate(params.get("start"));
  const end = rankingDate(params.get("end"));
  const period = params.get("period");
  if (!start || !end) return null;
  const expectedEnd = new Date(start);
  if (period === "week" && start.getUTCDay() === 1) expectedEnd.setUTCDate(start.getUTCDate() + 6);
  else if (period === "month" && start.getUTCDate() === 1) expectedEnd.setUTCMonth(start.getUTCMonth() + 1, 0);
  else return null;
  if (+expectedEnd !== +end) return null;
  return { start: params.get("start"), end: params.get("end") };
}

async function readRankingPage(response) {
  if (!response.body || Number(response.headers.get("content-length")) > MAX_RANKING_PAGE_BYTES) {
    throw new Error("榜单页面大小异常");
  }
  const decoder = new TextDecoder("utf-8", { fatal: true });
  const reader = response.body.getReader();
  let size = 0;
  let page = "";
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) return page + decoder.decode();
      size += value.byteLength;
      if (size > MAX_RANKING_PAGE_BYTES) throw new Error("榜单页面超过大小限制");
      page += decoder.decode(value, { stream: true });
    }
  } catch (error) {
    void reader.cancel().catch(() => {});
    throw error;
  } finally {
    reader.releaseLock();
  }
}

function firstRankingObject(source) {
  if (!source.startsWith("{")) throw new Error("榜单结构不可识别");
  let depth = 0;
  let quoted = false;
  let escaped = false;
  for (let index = 0; index < source.length; index += 1) {
    const char = source[index];
    if (quoted) {
      if (escaped) escaped = false;
      else if (char === "\\") escaped = true;
      else if (char === '"') quoted = false;
    } else if (char === '"') quoted = true;
    else if (char === "{") depth += 1;
    else if (char === "}" && --depth === 0) return JSON.parse(source.slice(0, index + 1));
  }
  throw new Error("榜单结构不完整");
}

function hongguoPublishedDay(updatedText, fetchedAt) {
  const today = beijingDate.format(new Date(fetchedAt));
  const explicit = updatedText?.match(/(?:(\d{4})年)?(\d{1,2})月(\d{1,2})日已更新/u);
  if (!explicit) return null;
  const [, suppliedYear, month, day] = explicit;
  const year = Number(suppliedYear || today.slice(0, 4));
  const suffix = `-${month.padStart(2, "0")}-${day.padStart(2, "0")}`;
  const candidate = `${year}${suffix}`;
  const previousYear = suppliedYear || candidate <= today ? candidate : `${year - 1}${suffix}`;
  return rankingDate(previousYear) && previousYear <= today ? previousYear : null;
}

function hongguoCover(value) {
  try {
    const url = new URL(value);
    const trusted = /^p\d+-novel(?:-seo)?\.byteimg\.com$/u.test(url.hostname);
    if (trusted && url.protocol === "https:" && !url.username && !url.password) return url.href;
  } catch { /* The source sometimes leaves the cover blank. */ }
  return "";
}

function hongguoEntry(row) {
  const id = trimRankingText(row?.seriesId ?? row?.id, 40);
  const title = trimRankingText(row?.title, 150);
  if (!/^\d{10,25}$/.test(id) || !title || !Number.isInteger(row.rank) || row.rank < 1) return null;
  const heat = trimRankingText(row.primaryMetricText ?? row.heatText, 32).match(/^([\d.]+)([千万亿]?)\s*热度$/u);
  const rawSummary = trimRankingText(row.description, 640);
  const summary = rawSummary.length > 120 ? `${rawSummary.slice(0, 120)}…` : rawSummary;
  return {
    id, rank: row.rank, title, originalTitle: "", platform: "hongguo", metricValue: heat && Number.isFinite(Number(heat[1])) ? Number(heat[1]) : null,
    metricLabel: "红果热度", metricUnit: heat?.[2] || "", tags: Array.isArray(row.tags)
      ? row.tags.slice(0, 2).map((tag) => trimRankingText(tag, 45)).filter(Boolean) : [],
    coverUrl: hongguoCover(row.cover), sourceUrl: `https://hongguoduanju.com/detail?series_id=${id}`, summary,
    episodeCount: Number.isInteger(row.episodeCount) && row.episodeCount > 0 ? row.episodeCount : null,
    likes: trimRankingText(row.likeText, 32), favorites: trimRankingText(row.favoriteText, 32), rating: trimRankingText(row.scoreText, 32),
  };
}

export function parseHongguoRanking(page, fetchedAt) {
  const marker = /<script\b[^>]*>\s*_ROUTER_DATA\s*=\s*/iu.exec(page);
  if (!marker) throw new Error("官网未返回可读榜单");
  const router = firstRankingObject(page.slice(marker.index + marker[0].length));
  const result = Object.values(router.loaderData ?? {}).find((entry) => (
    /^https:\/\/(?:www\.)?hongguoduanju\.com\/rank\/hot-drama\/?$/.test(entry?.canonicalUrl || "")
    && Array.isArray(entry.content?.rankList)
  ));
  if (!result?.content.isSuccess) throw new Error("官网未返回热播榜");
  const rows = result.content.rankList.slice(0, 20);
  const items = rows.map(hongguoEntry).filter(Boolean);
  const sourceDay = hongguoPublishedDay(result.updatedText, fetchedAt);
  if (!items.length || !sourceDay) throw new Error("榜单记录或官网更新日期不可核验");
  return {
    items,
    sourceName: "红果短剧官网热播榜",
    sourceUrl: HONGGUO_URL,
    updatedAt: sourceDay,
    fetchedAt,
    coverage: { start: sourceDay, end: sourceDay },
    coverageNote: "官网当日热播快照（前 20），发布日以官网为准。热度为红果口径。",
    kind: "snapshot",
    skipped: rows.length - items.length,
  };
}

async function loadHongguoRanking() {
  if (hongguoSnapshot && Date.now() - Date.parse(hongguoSnapshot.fetchedAt) < RANKING_SNAPSHOT_TTL_MS) return hongguoSnapshot;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 10_000);
  try {
    const response = await fetch(HONGGUO_URL, { headers: { accept: "text/html" }, redirect: "manual", signal: controller.signal });
    if (!response.ok || !/^text\/html\b/i.test(response.headers.get("content-type") || "")) {
      void response.body?.cancel().catch(() => {});
      throw new Error("官网访问失败");
    }
    const page = await readRankingPage(response);
    hongguoSnapshot = parseHongguoRanking(page, new Date().toISOString());
    return hongguoSnapshot;
  } finally {
    clearTimeout(timer);
  }
}

export async function serveRankingFeed(request, params) {
  const response = (data, status = 200, headers = {}) => new Response(JSON.stringify(data), {
    status, headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store", "x-content-type-options": "nosniff", ...headers },
  });
  if (request.method !== "GET") return response({ error: "请使用 GET 请求。" }, 405, { allow: "GET" });
  if (!request.headers.get("oai-authenticated-user-id")?.trim()) return response({ error: "请在工作台登录后重试。" }, 401);
  if (params.get("capabilities") === "1") return response({ platforms: ["hongguo"] });
  const range = rankingQuery(params);
  if (!range) return response({ error: "请选用有效的榜单周期。" }, 400);
  if (params.get("region") !== "domestic" || params.get("platform") !== "hongguo") {
    return response({ error: "该平台暂未接入可用的公开榜单数据。" }, 404);
  }
  try {
    const snapshot = await loadHongguoRanking();
    if (snapshot.updatedAt < range.start || snapshot.updatedAt > range.end) {
      return response({ error: "该区间没有可核验的榜单记录。红果官网仅提供最新热播快照。", sourceName: snapshot.sourceName,
        sourceUrl: snapshot.sourceUrl, availableOn: snapshot.updatedAt }, 404);
    }
    return response(snapshot);
  } catch {
    return response({ error: "暂时未能从红果官网核验榜单数据。" }, 502);
  }
}

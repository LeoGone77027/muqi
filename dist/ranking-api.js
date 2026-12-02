(() => {
  "use strict";

  const markets = {
    domestic: {
      label: "国内短剧",
      platforms: [
        { id: "hongguo", label: "红果" },
        { id: "douyin", label: "抖音" },
        { id: "kuaishou", label: "快手" },
        { id: "wechat", label: "微信热榜" },
      ],
    },
    overseas: {
      label: "海外短剧",
      platforms: [
        { id: "tiktok", label: "TikTok" },
        { id: "dramabox", label: "DramaBox" },
        { id: "dramawave", label: "DramaWave" },
        { id: "goodshort", label: "GoodShort" },
        { id: "reelshort", label: "ReelShort" },
        { id: "shortmax", label: "ShortMax" },
      ],
    },
  };
  const datePattern = /^(\d{4})-(\d{2})-(\d{2})$/;
  const templateKeys = ["region", "platform", "period", "start", "end"];
  const fields = [
    "id", "rank", "title", "originalTitle", "platform", "metricValue", "metricLabel",
    "metricUnit", "tags", "coverUrl", "sourceUrl", "summary", "updatedAt", "sourceName",
    "feedSourceUrl", "region", "period", "start", "end", "episodeCount", "era",
    "audience", "format", "releaseDate", "likes", "favorites", "rating",
  ];
  const arrayPaths = [
    "items", "rankings", "list", "rows", "records", "results", "data", "result",
    "data.items", "data.rankings", "data.list", "data.rows", "data.records", "data.results",
    "result.items", "result.rankings", "result.list", "result.rows", "result.records", "result.results",
  ];
  const secretParameter = /^(?:api(?:key|token|secret)|access(?:key|token|secret)|(?:x)?apikey|authorization|auth|token|key|password|secret|signature|sig|credential|credentials|clientsecret|clienttoken)$/i;
  const invalidPathPart = /^(?:__proto__|prototype|constructor)$/;
  const maxResponseBytes = 2 * 1024 * 1024;
  const maxItems = 1000;
  const timeoutMs = 16000;

  function trim(value, max) {
    return typeof value === "string" ? value.trim().slice(0, max) : "";
  }

  function dateFromISO(value) {
    const parts = typeof value === "string" && value.match(datePattern);
    if (!parts || Number(parts[1]) < 1900) return null;
    const date = new Date(`${value}T00:00:00.000Z`);
    return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value ? date : null;
  }

  function beijingToday() {
    const parts = new Intl.DateTimeFormat("en-CA", {
      timeZone: "Asia/Shanghai", year: "numeric", month: "2-digit", day: "2-digit",
    }).formatToParts(new Date());
    const values = Object.fromEntries(parts.map(({ type, value }) => [type, value]));
    return `${values.year}-${values.month}-${values.day}`;
  }

  function periodRange(period, anchorDate = beijingToday()) {
    const anchor = dateFromISO(anchorDate);
    if (!anchor) throw new Error("请选择有效的日期。");
    const start = new Date(anchor);
    const end = new Date(anchor);
    if (period === "week") {
      const sinceMonday = (anchor.getUTCDay() + 6) % 7;
      start.setUTCDate(anchor.getUTCDate() - sinceMonday);
      end.setUTCDate(anchor.getUTCDate() + 6 - sinceMonday);
    } else if (period === "month") {
      start.setUTCDate(1);
      end.setUTCMonth(end.getUTCMonth() + 1, 0);
    } else {
      throw new Error("请选择周榜或月榜。");
    }
    return { start: start.toISOString().slice(0, 10), end: end.toISOString().slice(0, 10) };
  }

  function parseEndpoint(value) {
    let url;
    try {
      url = new URL(value);
    } catch {
      throw new Error("请输入完整的 HTTPS 数据接口地址。");
    }
    const local = ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname);
    if (!(url.protocol === "https:" || (local && url.protocol === "http:")) || url.username || url.password || url.hash) {
      throw new Error("请使用 HTTPS 接口地址，不含登录信息或片段。本机接口可使用 HTTP。");
    }
    for (const name of url.searchParams.keys()) {
      if (secretParameter.test(name.replace(/[^a-z\d]/gi, ""))) {
        throw new Error("请把接口密钥填到鉴权区，接口地址中不能附带密钥或签名参数。");
      }
    }
    return url;
  }

  function normalizePath(value, label) {
    const path = trim(value, 250);
    if (!path) return "";
    if (path === "." || path === "$") return ".";
    const normalized = path.replace(/^\$\./, "").replace(/\[(\d+)\]/g, ".$1");
    const parts = normalized.split(".");
    if (parts.length > 16 || parts.some((part) => !/^[\p{L}\p{N}_ -]{1,64}$/u.test(part) || invalidPathPart.test(part))) {
      throw new Error(`${label}需要点分隔的 JSON 字段，例如 data.items。`);
    }
    return normalized;
  }

  function normalizeConfig(config = {}) {
    const url = trim(config.url, 2400);
    if (!url || /[\s\\]/.test(url)) throw new Error("请输入完整的 HTTPS 数据接口地址。");
    const markers = new Set();
    const sample = url.replace(/\{([a-z]+)\}/g, (placeholder, key) => {
      if (!templateKeys.includes(key)) throw new Error(`接口地址中有未知变量 ${placeholder}。`);
      markers.add(key);
      return `muqi-var-${key}`;
    });
    if (/[{}]/.test(sample) || url.includes("#")) throw new Error("接口地址只接受约定的变量，不能附带片段。");
    const parsed = parseEndpoint(sample);
    if (Array.from(markers).some((key) => parsed.hostname.includes(`muqi-var-${key}`))) {
      throw new Error("接口地址变量只能放在路径或查询参数中。");
    }
    const method = (trim(config.method, 12) || "GET").toUpperCase();
    if (!["GET", "POST"].includes(method)) throw new Error("接口请求方式仅支持 GET 和 POST。");
    const auth = config.auth || "none";
    if (!["none", "bearer", "api-key"].includes(auth)) throw new Error("请选择有效的鉴权方式。");
    const authHeader = trim(config.authHeader, 60) || "X-API-Key";
    if (auth === "api-key" && (!/^(?:Access-Token|Api-Key|X-[A-Z0-9][A-Z0-9-]{1,47})$/i.test(authHeader)
      || /^X-(?:FORWARDED|PROXY|METHOD-OVERRIDE|HTTP-METHOD|HOST|REAL-IP|ORIGINAL|REWRITE|CSRF)/i.test(authHeader))) {
      throw new Error("密钥请求头请输入 Access-Token、Api-Key 或 X- 类型名称，例如 X-API-Key。");
    }
    const fieldMap = {};
    for (const key of fields) {
      const mapped = normalizePath(config.fieldMap?.[key], key);
      if (mapped) fieldMap[key] = mapped;
    }
    return {
      name: trim(config.name, 100) || parsed.hostname,
      url,
      method,
      auth,
      authHeader,
      itemsPath: normalizePath(config.itemsPath, "列表路径"),
      fieldMap,
      metricLabel: trim(config.metricLabel, 60),
      metricUnit: trim(config.metricUnit, 32),
    };
  }

  function normalizeQuery(query = {}) {
    const { region, platform, period } = query;
    if (!Object.hasOwn(markets, region) || !markets[region].platforms.some(({ id }) => id === platform)) {
      throw new Error("请选择榜单平台。");
    }
    const { start, end } = periodRange(period, query.start);
    if ((query.start && query.start !== start) || (query.end && query.end !== end)) {
      throw new Error("榜单日期需要对应一个完整的自然周或自然月。");
    }
    return { region, platform, period, start, end };
  }

  function buildRequest(config, query, secret) {
    let hasTemplate = false;
    const target = parseEndpoint(config.url.replace(/\{([a-z]+)\}/g, (_, key) => {
      hasTemplate = true;
      return encodeURIComponent(query[key]);
    }));
    const headers = new Headers({ "Accept": "application/json" });
    if (config.auth !== "none") {
      const key = typeof secret === "string" ? secret.trim() : "";
      if (!key) throw new Error("此接口需要鉴权，请填写当前会话使用的密钥。");
      if (key.length > 2048 || !/^[\x21-\x7E]+$/.test(key)) throw new Error("密钥格式无效，请重新复制完整密钥。");
      if (config.auth === "bearer") headers.set("Authorization", `Bearer ${key}`);
      else headers.set(config.authHeader, key);
    }
    const request = {
      method: config.method, headers, credentials: "omit", mode: "cors",
      referrerPolicy: "no-referrer", redirect: "error", cache: "no-store",
    };
    if (config.method === "GET" && !hasTemplate) {
      for (const key of templateKeys) target.searchParams.set(key, query[key]);
    }
    if (config.method === "POST") {
      headers.set("Content-Type", "application/json");
      request.body = JSON.stringify(query);
    }
    return { target, request };
  }

  function ownPath(value, path) {
    if (path === ".") return value;
    for (const part of path.split(".")) {
      if (value === null || typeof value !== "object" || !Object.hasOwn(value, part)) return undefined;
      value = value[part];
    }
    return value;
  }

  function present(value) {
    return value !== undefined && value !== null && (typeof value !== "string" || Boolean(value.trim()));
  }

  function entry(value, paths) {
    for (const path of paths) {
      const candidate = ownPath(value, path);
      if (present(candidate)) return { value: candidate, path };
    }
    return {};
  }

  function mappedEntry(value, config, field, defaults) {
    return entry(value, config.fieldMap[field] ? [config.fieldMap[field]] : defaults);
  }

  function fieldValue(value, config, field, defaults) {
    return mappedEntry(value, config, field, defaults).value;
  }

  function displayUrl(value) {
    if (typeof value !== "string" || value.length > 2400 || /[\u0000-\u001F\\]/.test(value)) return null;
    try {
      const link = new URL(value);
      if (link.protocol !== "https:" || link.username || link.password) return null;
      return link.href;
    } catch {
      return null;
    }
  }

  function normalizeTagList(value) {
    const items = typeof value === "string" ? value.split(/[，,、|;；]/) : Array.isArray(value) ? value : [];
    const tags = items.slice(0, 40).map((item) => trim(typeof item === "string" ? item : item?.name ?? item?.label, 45)).filter(Boolean);
    return Array.from(new Set(tags)).slice(0, 10);
  }

  const metricNames = {
    peakHeat: "峰值热度", heat: "热度", heatValue: "热度", hot: "热度", hotValue: "热度",
    popularity: "热度", views: "播放量", playCount: "播放量", viewCount: "播放量",
    playIncrease: "播放增量", likes: "点赞", likeCount: "点赞",
  };

  function rootField(payload, config, field, names) {
    const paths = names.flatMap((name) => [
      name, `meta.${name}`, `metadata.${name}`, `data.${name}`, `data.meta.${name}`, `result.${name}`, `result.meta.${name}`,
    ]);
    return fieldValue(payload, config, field, paths);
  }

  function normalizedRank(value) {
    const candidate = typeof value === "string" ? value.trim().match(/^(?:#|TOP\s*|NO\.?\s*)?(\d+)$/i)?.[1] : value;
    if (typeof candidate !== "number" && typeof candidate !== "string") return null;
    const rank = Number(candidate);
    return Number.isSafeInteger(rank) && rank > 0 ? rank : null;
  }

  function normalizedMetric(value) {
    if (typeof value === "number" && Number.isFinite(value)) return value;
    return trim(value, 110) || null;
  }

  function normalizedEpisodeCount(value) {
    const count = typeof value === "string" ? Number(value.trim().match(/^(\d+)\s*集?$/)?.[1]) : value;
    return Number.isSafeInteger(count) && count > 0 ? count : null;
  }

  function platformId(value) {
    if (typeof value !== "string") return null;
    const normalized = value.toLowerCase().replace(/[\s_-]|短剧|热榜|榜/g, "");
    const common = { 红果: "hongguo", 抖音: "douyin", 快手: "kuaishou", 微信: "wechat", wx: "wechat", 红果短剧: "hongguo" };
    if (Object.hasOwn(common, normalized)) return common[normalized];
    return Object.values(markets).flatMap(({ platforms }) => platforms).find(({ id }) => id === normalized)?.id ?? null;
  }

  function normalizedItem(row, config, query, metadata) {
    const title = trim(fieldValue(row, config, "title", ["title", "titleZh", "name", "dramaTitle", "dramaName", "seriesTitle", "workTitle", "剧名"]), 240);
    if (!title) return null;
    const originalTitle = trim(fieldValue(row, config, "originalTitle", ["originalTitle", "titleEn", "englishTitle", "originalName"]), 240);
    const rank = normalizedRank(fieldValue(row, config, "rank", ["rank", "ranking", "position", "排名"]));
    const metric = mappedEntry(row, config, "metricValue", [
      "metric.value", "metricValue", "peakHeat", "heat", "heatValue", "hot", "hotValue", "popularity",
      "playIncrease", "playCount", "viewCount", "views", "likeCount", "likes", "score", "value", "热度值",
    ]);
    const inferredMetricLabel = Object.hasOwn(metricNames, metric.path) ? metricNames[metric.path] : "";
    const metricLabel = trim(fieldValue(row, config, "metricLabel", ["metric.label", "metric.name", "metricLabel", "metricName", "valueLabel"]), 60)
      || metadata.metricLabel || inferredMetricLabel;
    const metricUnit = trim(fieldValue(row, config, "metricUnit", ["metric.unit", "metricUnit", "valueUnit", "unit"]), 32) || metadata.metricUnit;
    const tags = normalizeTagList(fieldValue(row, config, "tags", ["tags", "genres", "labels", "genre", "category", "categories", "题材"]));
    const platform = trim(fieldValue(row, config, "platform", ["platform.name", "platform", "app", "appName", "channel", "platformName"]), 80);
    const sourceUrl = displayUrl(fieldValue(row, config, "sourceUrl", ["sourceUrl", "detailUrl", "workUrl", "url", "link", "source.url"]));
    const coverUrl = displayUrl(fieldValue(row, config, "coverUrl", ["cover.url", "coverUrl", "posterUrl", "cover", "imageUrl", "poster", "image", "thumbnail"]));
    const summary = trim(fieldValue(row, config, "summary", ["summary", "description", "synopsis", "intro"]), 1100);
    const episodeCount = normalizedEpisodeCount(fieldValue(row, config, "episodeCount", ["episodeCount", "episodeTotal", "totalEpisodes", "episodes.total", "episodes", "集数"]));
    const era = trim(fieldValue(row, config, "era", ["era", "storyEra", "settingEra", "年代"]), 60);
    const audience = trim(fieldValue(row, config, "audience", ["audience", "targetAudience", "audienceGroup", "受众"]), 60);
    const format = trim(fieldValue(row, config, "format", ["format", "dramaFormat", "seriesFormat", "形式"]), 60);
    const releaseDate = updateTime(fieldValue(row, config, "releaseDate", ["releaseDate", "releasedAt", "premiereDate", "上线时间"]));
    const likes = normalizedMetric(fieldValue(row, config, "likes", ["likes", "likeCount", "stats.likes"]));
    const favorites = normalizedMetric(fieldValue(row, config, "favorites", ["favorites", "favoriteCount", "stats.favorites"]));
    const rating = normalizedMetric(fieldValue(row, config, "rating", ["rating", "ratingScore", "stats.rating"]));
    const distinctId = fieldValue(row, config, "id", ["id", "dramaId", "workId", "seriesId"]);
    const providerId = typeof distinctId === "number" && Number.isFinite(distinctId) ? String(distinctId) : trim(distinctId, 150);
    const id = `${platformId(platform) || query.platform}:${providerId || originalTitle || title}`;
    return {
      id, rank, title, originalTitle, platform, metricValue: normalizedMetric(metric.value), metricLabel,
      metricUnit, tags, coverUrl, sourceUrl, summary, episodeCount, era, audience, format, releaseDate, likes, favorites, rating,
    };
  }

  function regionId(value) {
    const normalized = typeof value === "string" ? value.toLowerCase().replace(/\s|短剧/g, "") : "";
    if (["domestic", "cn", "china", "中国", "中国大陆", "国内", "大陆"].includes(normalized)) return "domestic";
    if (["overseas", "foreign", "global", "intl", "international", "海外", "国外", "国际"].includes(normalized)) return "overseas";
    return null;
  }

  function suppliedDate(value) {
    const candidate = typeof value === "string" ? value.trim().slice(0, 10) : "";
    return dateFromISO(candidate) ? candidate : null;
  }

  function checkCoverage(payload, config, query) {
    const reportedRegion = regionId(rootField(payload, config, "region", ["region", "market", "regionId"]));
    const reportedPlatform = platformId(rootField(payload, { ...config, fieldMap: {} }, "platform", ["platform", "platformId", "platformName"]));
    const rawPeriod = trim(rootField(payload, config, "period", ["period", "periodType", "interval"]), 40).toLowerCase();
    const reportedPeriod = ["week", "weekly", "周", "周榜"].includes(rawPeriod)
      ? "week" : ["month", "monthly", "月", "月榜"].includes(rawPeriod) ? "month" : null;
    const start = suppliedDate(rootField(payload, config, "start", ["start", "startDate", "periodStart", "range.start", "dateRange.start"]));
    const end = suppliedDate(rootField(payload, config, "end", ["end", "endDate", "periodEnd", "range.end", "dateRange.end"]));
    if ((reportedRegion && reportedRegion !== query.region)
      || (reportedPlatform && reportedPlatform !== query.platform)
      || (reportedPeriod && reportedPeriod !== query.period)
      || (start && start !== query.start)
      || (end && (end < query.start || end > query.end))) {
      throw new Error("接口返回的地区、平台或日期区间与当前筛选不一致，请检查接口参数。");
    }
    return { start, end };
  }

  function updateTime(value) {
    if (typeof value === "number" && Number.isFinite(value)) {
      const milliseconds = value < 1e11 ? value * 1000 : value;
      const date = new Date(milliseconds);
      return Number.isFinite(date.getTime()) && date.getUTCFullYear() >= 1900 ? date.toISOString() : null;
    }
    const original = trim(value, 60);
    if (/^\d{10}(?:\d{3})?$/.test(original)) return updateTime(Number(original));
    const epoch = Date.parse(original);
    return Number.isFinite(epoch) ? original : null;
  }

  function normalizePayload(payload, config, query, fetchedAt) {
    const coverage = checkCoverage(payload, config, query);
    const rows = config.itemsPath
      ? ownPath(payload, config.itemsPath)
      : Array.isArray(payload) ? payload : arrayPaths.map((path) => ownPath(payload, path)).find(Array.isArray);
    if (!Array.isArray(rows)) throw new Error("接口返回的 JSON 中没有找到榜单列表。请检查列表路径，例如 data.items。");
    if (rows.length > maxItems) throw new Error("接口返回超过 1000 条结果，请在接口侧缩小结果数量。");
    const metadata = {
      metricLabel: trim(rootField(payload, { ...config, fieldMap: {} }, "metricLabel", ["metricLabel", "metricName", "metric.label"]), 60) || config.metricLabel,
      metricUnit: trim(rootField(payload, { ...config, fieldMap: {} }, "metricUnit", ["metricUnit", "metric.unit", "unit"]), 32) || config.metricUnit,
    };
    const items = rows.map((row) => normalizedItem(row, config, query, metadata)).filter(Boolean);
    if (rows.length && !items.length) throw new Error("接口返回的榜单记录缺少剧名，请检查剧名字段映射。");
    return {
      items,
      sourceName: trim(rootField(payload, config, "sourceName", ["sourceName", "source.name", "providerName", "datasetName"]), 100) || config.name,
      sourceUrl: displayUrl(rootField(payload, config, "feedSourceUrl", ["sourceUrl", "source.url", "datasetUrl", "sourceLink"])),
      updatedAt: updateTime(rootField(payload, config, "updatedAt", ["updatedAt", "dataUpdatedAt", "lastUpdated", "updateTime", "publishedAt", "asOf"])),
      fetchedAt, coverage, skipped: rows.length - items.length,
    };
  }

  async function readResponse(response) {
    if (Number(response.headers.get("content-length")) > maxResponseBytes) {
      throw new Error("接口响应超过 2 MB，请在接口侧缩小结果范围。");
    }
    if (!response.body) throw new Error("接口没有返回榜单数据。");
    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let bytes = 0;
    let body = "";
    try {
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        bytes += value.byteLength;
        if (bytes > maxResponseBytes) {
          void reader.cancel().catch(() => {});
          throw new Error("接口响应超过 2 MB，请在接口侧缩小结果范围。");
        }
        body += decoder.decode(value, { stream: true });
      }
    } finally {
      reader.releaseLock();
    }
    try {
      return JSON.parse(body + decoder.decode());
    } catch {
      throw new Error("接口返回的内容不是有效 JSON，请检查数据地址。");
    }
  }

  async function load(rawConfig, rawQuery, { signal, secret } = {}) {
    const config = normalizeConfig(rawConfig);
    const query = normalizeQuery(rawQuery);
    const { target, request } = buildRequest(config, query, secret);
    const controller = new AbortController();
    const relayAbort = () => controller.abort(signal.reason);
    if (signal?.aborted) relayAbort();
    else signal?.addEventListener("abort", relayAbort, { once: true });
    let timedOut = false;
    const timer = setTimeout(() => {
      timedOut = true;
      controller.abort();
    }, timeoutMs);
    try {
      let response;
      try {
        response = await fetch(target.href, { ...request, signal: controller.signal });
      } catch (error) {
        if (controller.signal.aborted) throw error;
        throw new Error("无法连接数据接口。请检查地址、网络与浏览器跨域许可，地址应可直接访问。");
      }
      if (response.status === 401 || response.status === 403) throw new Error("数据接口拒绝访问，请检查密钥和榜单权限。");
      if (response.status === 429) throw new Error("数据接口触发限流，请放慢自动刷新频率后重试。");
      if (!response.ok) throw new Error(`数据接口返回 HTTP ${response.status}，请检查地址和请求方式。`);
      const payload = await readResponse(response);
      return normalizePayload(payload, config, query, new Date().toISOString());
    } catch (error) {
      if (timedOut) throw new Error("数据接口响应超时，请稍后重试。");
      throw error;
    } finally {
      clearTimeout(timer);
      signal?.removeEventListener("abort", relayAbort);
    }
  }

  window.DramaRankingAPI = { markets, beijingToday, periodRange, normalizeConfig, load };
})();

(() => {
  "use strict";

  const api = window.DramaRankingAPI;
  const panel = document.querySelector('[data-panel="rankings"]');
  if (!api || !panel) return;

  const { markets, beijingToday, periodRange, normalizeConfig, load } = api;
  const insights = window.DramaRankingInsights;
  const get = (id) => document.getElementById(`ranking-${id}`);
  const storeKey = "muqi-ranking-settings-v1";
  const intervals = [60, 300, 900];
  const earliest = "1900-01-01";
  const cached = new Map();
  const platformChoices = Object.fromEntries(
    Object.entries(markets).map(([id, market]) => [id, market.platforms[0].id]),
  );
  const regional = get("regions");
  const platforms = get("platforms");
  const periods = get("periods");
  const date = get("date");
  const search = get("search");
  const genre = get("genre");
  const refreshControl = get("refresh");
  const monitorControl = get("monitor");
  const intervalControl = get("interval");
  const itemsList = get("list");
  const settings = get("settings");
  const settingsForm = get("settings-form");
  const testControl = get("test-settings");
  const clearControl = get("clear-settings");
  const scopeControl = get("config-scope");
  const secretField = get("secret");
  const authMode = get("auth-mode");
  const authHeader = get("auth-header");
  const discover = get("discover");
  const signals = get("signals");
  const brief = get("brief");
  const headerUpdated = get("view-updated");
  const detailDialog = get("detail");
  const detailBody = get("detail-body");

  const timeFormatter = new Intl.DateTimeFormat("zh-CN", {
    timeZone: "Asia/Shanghai", year: "numeric", month: "2-digit", day: "2-digit",
    hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23",
  });
  const numberFormatter = new Intl.NumberFormat("zh-CN", { maximumFractionDigits: 20 });

  const configs = new Map();
  const secrets = new Map();
  let monitor = true;
  let interval = 300;
  try {
    const saved = JSON.parse(localStorage.getItem(storeKey));
    if (typeof saved?.monitor === "boolean") monitor = saved.monitor;
    if (intervals.includes(saved?.interval)) interval = saved.interval;
    for (const scope of ["global", ...Object.values(markets).flatMap(({ platforms }) => platforms.map(({ id }) => id))]) {
      const value = saved?.configs?.[scope] || (scope === "global" ? saved?.config : null);
      if (!value) continue;
      try {
        configs.set(scope, normalizeConfig(value));
      } catch {
        continue;
      }
    }
  } catch { /* Browser storage is optional. */ }

  let region = "domestic";
  let period = "week";
  let view = "discover";
  let followsToday = true;
  let pending = null;
  const errors = new Map();
  let settingsTest = null;
  let timer;

  function timestamp(value) {
    if (!value) return "";
    if (typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value)) return value;
    if (typeof value === "string" && /^\d{4}-\d{2}-\d{2}[ T]\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?$/.test(value)) {
      return `${value.replace("T", " ")}（源时区未注明）`;
    }
    const time = new Date(value);
    return Number.isNaN(time.valueOf()) ? "" : `${timeFormatter.format(time)}（北京时间）`;
  }

  function element(tag, className, value) {
    const item = document.createElement(tag);
    if (className) item.className = className;
    if (value !== undefined) item.textContent = value;
    return item;
  }

  function setPressed(control, active) {
    control.classList.toggle("is-active", active);
    control.setAttribute("aria-pressed", String(active));
  }

  function storeSettings() {
    try {
      localStorage.setItem(storeKey, JSON.stringify({ configs: Object.fromEntries(configs), monitor, interval }));
      return true;
    } catch {
      return false;
    }
  }

  function activeScope(platform = platformChoices[region]) {
    if (configs.has(platform)) return platform;
    return configs.has("global") ? "global" : "builtin";
  }

  function settingsScope() {
    return scopeControl?.value === "platform" ? platformChoices[region] : "global";
  }

  function builtInSupported(selection) {
    return location.protocol !== "file:" && selection.region === "domestic" && selection.platform === "hongguo";
  }

  function routeStatus(selection) {
    const scope = activeScope(selection.platform);
    if (scope === "builtin") {
      if (builtInSupported(selection)) return { scope, ready: true };
      return { scope, ready: false, issue: "这个平台暂无可自动同步的公开榜单源。" };
    }
    const config = configs.get(scope);
    const ready = config.auth === "none" || secrets.has(scope);
    return { scope, config, ready, issue: ready ? "" : "自定义接口需要本次会话的密钥。" };
  }

  function canRequest() {
    return currentQueries().some((selection) => routeStatus(selection).ready);
  }

  function query() {
    const today = beijingToday();
    date.max = today;
    if (followsToday || !date.value || date.value < earliest || date.value > today) date.value = today;
    const range = periodRange(period, date.value);
    return { region, platform: platformChoices[region], period, ...range };
  }

  function weeklySelection() {
    const selected = query();
    return { ...selected, period: "week", ...periodRange("week", date.value) };
  }

  function currentQueries() {
    if (view === "discover" || !insights) return [query()];
    const selection = weeklySelection();
    return markets[region].platforms.map(({ id }) => ({ ...selection, platform: id }));
  }

  function queryKey(selection) {
    return [activeScope(selection.platform), selection.region, selection.platform, selection.period, selection.start, selection.end].join("/");
  }

  function renderPlatforms() {
    platforms.replaceChildren(...markets[region].platforms.map(({ id, label }) => {
      const control = element("button", "ranking-platform", label);
      control.type = "button";
      control.dataset.rankingPlatform = id;
      setPressed(control, id === platformChoices[region]);
      return control;
    }));
  }

  function renderFilters(selection) {
    regional.querySelectorAll("[data-ranking-region]").forEach((control) => {
      setPressed(control, control.dataset.rankingRegion === selection.region);
    });
    platforms.querySelectorAll("[data-ranking-platform]").forEach((control) => {
      setPressed(control, control.dataset.rankingPlatform === selection.platform);
    });
    periods.querySelectorAll("[data-ranking-period]").forEach((control) => {
      setPressed(control, control.dataset.rankingPeriod === selection.period);
    });
    get("range").textContent = `${selection.start} 至 ${selection.end}`;
    const current = get("current");
    if (current) current.disabled = followsToday;
  }

  function safeLink(value) {
    if (!value) return "";
    try {
      const url = new URL(value);
      return url.protocol === "https:" && !url.username && !url.password ? url.href : "";
    } catch {
      return "";
    }
  }

  async function loadFeed(selection, signal) {
    const route = routeStatus(selection);
    if (route.scope !== "builtin") {
      return load(route.config, selection, { signal, secret: secrets.get(route.scope) || "" });
    }
    const response = await fetch(`/api/ranking-feed?${new URLSearchParams(selection)}`, {
      cache: "no-store", credentials: "same-origin", signal,
    });
    const payload = await response.json().catch(() => null);
    if (!response.ok || !Array.isArray(payload?.items)) {
      throw new Error(typeof payload?.error === "string" ? payload.error : "内置榜单源暂时无法同步。");
    }
    return payload;
  }

  function platformLabel(value, selected) {
    for (const market of Object.values(markets)) {
      const match = market.platforms.find(({ id }) => id === value);
      if (match) return match.label;
    }
    return value || markets[region].platforms.find(({ id }) => id === selected)?.label || "—";
  }

  function displayMetric(entry) {
    const formatted = typeof entry.metricValue === "number"
      ? numberFormatter.format(entry.metricValue)
      : String(entry.metricValue ?? "");
    if (!formatted) return "—";
    const unit = entry.metricUnit || "";
    return unit && !formatted.endsWith(unit) ? `${formatted}${unit}` : formatted;
  }

  function posterFor(entry, detail = false) {
    const fallback = element("span", detail ? "ranking-detail-cover ranking-detail-cover-fallback" : "ranking-poster-fallback", detail ? "暂无海报" : "短剧");
    if (!detail) fallback.setAttribute("aria-hidden", "true");
    const cover = safeLink(entry.coverUrl);
    if (!cover) return fallback;
    const poster = element("img", detail ? "ranking-detail-cover" : "ranking-poster");
    poster.alt = detail ? `《${entry.title}》海报` : "";
    poster.loading = "lazy";
    poster.decoding = "async";
    poster.referrerPolicy = "no-referrer";
    poster.addEventListener("error", () => poster.replaceWith(fallback), { once: true });
    poster.src = cover;
    return poster;
  }

  function createDetailField(label, value) {
    const item = element("div", "");
    item.append(element("dt", "", label), element("dd", "", String(value ?? "—")));
    return item;
  }

  function openDetail(entry, selection, feed) {
    if (!detailDialog || !detailBody) return;
    const tags = (entry.tags || []).filter(Boolean);
    const synopsis = typeof entry.summary === "string" ? entry.summary.trim() : "";
    const source = safeLink(entry.sourceUrl) || safeLink(feed?.sourceUrl);
    const layout = element("div", "ranking-detail-layout");
    const main = element("div", "ranking-detail-main");
    const profile = element("div", "ranking-detail-profile");
    const identity = element("div", "");
    identity.append(
      element("p", "muted-text", `${markets[selection.region].label} · ${platformLabel(entry.platform, selection.platform)}`),
      element("h3", "", entry.title),
    );
    if (entry.originalTitle && entry.originalTitle !== entry.title) {
      identity.append(element("p", "ranking-subtitle", entry.originalTitle));
    }
    if (tags.length) {
      const tagList = element("div", "ranking-tags ranking-detail-tags");
      for (const tag of tags) tagList.append(element("span", "", tag));
      identity.append(tagList);
    }
    profile.append(posterFor(entry, true), identity);
    main.append(profile);

    const overview = element("section", "ranking-detail-overview");
    overview.append(element("h3", "", "剧情概述"), element("p", "", synopsis || "数据源未提供剧情概述。"));
    main.append(overview);

    const performance = element("section", "ranking-detail-performance");
    const timeWindow = feed?.kind === "snapshot"
      ? `公开榜快照 · ${feed.coverage?.start || "源日期未标注"}`
      : `${selection.period === "week" ? "周榜" : "月榜"} · ${selection.start} 至 ${selection.end}`;
    performance.append(element("h3", "", "榜单表现"), element("p", "muted-text", timeWindow));
    const metrics = element("dl", "ranking-detail-metrics");
    metrics.append(
      createDetailField(`${platformLabel(entry.platform, selection.platform)}名次`, entry.rank),
      createDetailField(entry.metricLabel || "榜单指标", displayMetric(entry)),
    );
    performance.append(metrics);
    if (feed?.coverageNote) performance.append(element("p", "muted-text", feed.coverageNote));
    main.append(performance);
    const availableStats = [["点赞", entry.likes], ["收藏", entry.favorites], ["评分", entry.rating]]
      .filter(([, value]) => value !== undefined && value !== null && value !== "");
    if (availableStats.length) {
      const stats = element("section", "ranking-detail-performance");
      stats.append(element("h3", "", "来源数据"));
      const values = element("dl", "ranking-detail-metrics");
      for (const [label, value] of availableStats) {
        values.append(createDetailField(label, typeof value === "number" ? numberFormatter.format(value) : value));
      }
      stats.append(values);
      main.append(stats);
    }

    const aside = element("aside", "ranking-detail-aside");
    aside.append(element("h3", "", "短剧档案"));
    const metadata = element("dl", "ranking-detail-metadata");
    const episodeCount = entry.episodeCount ?? entry.episodes;
    metadata.append(
      createDetailField("平台", platformLabel(entry.platform, selection.platform)),
      createDetailField("集数", Number.isSafeInteger(episodeCount) && episodeCount > 0 ? `${episodeCount} 集` : null),
      createDetailField("数据来源", feed?.sourceName),
    );
    const created = timestamp(entry.releaseDate);
    if (created) metadata.append(createDetailField("上线时间", created));
    aside.append(metadata);
    if (source) {
      const link = element("a", "ranking-link", entry.sourceUrl ? "查看短剧来源" : "查看榜单来源");
      link.href = source;
      link.target = "_blank";
      link.rel = "noopener noreferrer";
      aside.append(link);
    }

    const actions = element("div", "ranking-detail-actions");
    actions.append(element("h3", "", "带去创作"));
    const genre = tags.join("、");
    const content = [`参考短剧：${entry.title}`, genre && `题材：${genre}`, synopsis && `剧情概述：${synopsis}`].filter(Boolean).join("\n");
    const copy = element("button", "btn btn-outline", "复制题材和概述");
    copy.type = "button";
    copy.disabled = !genre && !synopsis;
    const use = element("button", "btn btn-accent", "复制题材和剧情概述去创作");
    use.type = "button";
    const status = element("p", "muted-text");
    status.setAttribute("role", "status");
    copy.addEventListener("click", async () => {
      try {
        await navigator.clipboard.writeText(content);
        status.textContent = synopsis && genre ? "已复制题材和剧情概述。" : "已复制来源提供的内容。";
      } catch {
        const existing = actions.querySelector("textarea");
        const fallback = existing || element("textarea", "");
        fallback.value = content;
        fallback.rows = 4;
        fallback.readOnly = true;
        fallback.setAttribute("aria-label", "短剧创作参考");
        if (!existing) actions.append(fallback);
        fallback.focus();
        fallback.select();
        status.textContent = "已选中内容，可以手动复制。";
      }
    });
    use.addEventListener("click", async () => {
      use.disabled = true;
      try {
        await navigator.clipboard.writeText(content);
      } catch {
        // The fields are passed directly to the idea workshop even without clipboard permission.
      }
      detailDialog.close();
      document.dispatchEvent(new CustomEvent("drama-use-ranking", {
        detail: { title: entry.title, genre, hook: synopsis, audience: entry.audience || "", format: entry.format || "", sourceUrl: source },
      }));
    });
    actions.append(copy, use, status);
    if (!synopsis) actions.append(element("p", "muted-text", "可带入已提供的题材和参考剧名，再填写原创构思。"));
    aside.append(actions);
    layout.append(main, aside);
    detailBody.replaceChildren(layout);
    if (!detailDialog.open) detailDialog.showModal();
  }

  function renderRow(entry, selection, feed) {
    const row = element("li", "ranking-row");
    const rank = element("span", "ranking-rank", entry.rank ?? "—");
    const rankValue = Number(entry.rank);
    if (rankValue >= 1 && rankValue <= 3) row.classList.add("is-leading");
    const title = element("div", "ranking-title-cell");
    title.append(posterFor(entry));

    const details = element("div", "ranking-title-copy");
    details.append(element("h3", "", entry.title));
    if (entry.originalTitle && entry.originalTitle !== entry.title) {
      details.append(element("p", "ranking-subtitle", entry.originalTitle));
    }
    if (entry.tags?.length) {
      const tags = element("div", "ranking-tags");
      entry.tags.forEach((tag) => tags.append(element("span", "", tag)));
      details.append(tags);
    }
    title.append(details);

    const platform = element("span", "ranking-platform-cell", platformLabel(entry.platform, selection.platform));
    const metric = element("div", "ranking-metric");
    metric.append(element("strong", "", displayMetric(entry)));
    if (entry.metricLabel) metric.append(element("small", "", entry.metricLabel));

    const url = safeLink(entry.sourceUrl);
    let detail = element("button", "ranking-link ranking-detail-trigger", "详情");
    if (detailDialog && detailBody) {
      detail.type = "button";
      detail.setAttribute("aria-label", `查看《${entry.title}》详情`);
      detail.addEventListener("click", () => openDetail(entry, selection, feed));
    } else if (url) {
      detail = element("a", "ranking-link", "查看来源");
      detail.href = url;
      detail.target = "_blank";
      detail.rel = "noopener noreferrer";
      detail.setAttribute("aria-label", `查看《${entry.title}》来源`);
    } else if (entry.summary) {
      detail = element("details", "ranking-entry-details");
      detail.append(element("summary", "ranking-link", "简介"), element("p", "ranking-subtitle", entry.summary));
    } else {
      detail = element("span", "", "—");
    }
    row.append(rank, title, platform, metric, detail);
    return row;
  }

  function updateGenres(rows) {
    if (!genre) return;
    const selected = genre.value;
    const tags = Array.from(new Set(rows.flatMap((entry) => entry.tags || [])))
      .sort((left, right) => left.localeCompare(right, "zh-CN"));
    const all = element("option", "", "全部题材");
    all.value = "";
    genre.replaceChildren(all, ...tags.map((tag) => {
      const option = element("option", "", tag);
      option.value = tag;
      return option;
    }));
    genre.value = tags.includes(selected) ? selected : "";
    genre.disabled = tags.length === 0;
  }

  function setEmpty(title, description) {
    get("empty").hidden = !title;
    get("empty-title").textContent = title || "";
    get("empty-text").textContent = description || "";
  }

  function visibleEntries(rows, selection) {
    const keyword = search.value.trim().toLocaleLowerCase("zh-CN");
    const selected = genre?.value;
    return rows.filter((entry) => {
      if (selected && !entry.tags?.includes(selected)) return false;
      if (!keyword) return true;
      const values = [entry.title, entry.originalTitle, platformLabel(entry.platform, selection.platform), ...(entry.tags || [])];
      return values.some((value) => String(value || "").toLocaleLowerCase("zh-CN").includes(keyword));
    });
  }

  function render() {
    const selection = query();
    const key = queryKey(selection);
    const route = routeStatus(selection);
    const feed = cached.get(key);
    const issue = errors.get(key) || "";
    const loading = pending?.keys.has(key);
    const ready = canRequest();
    const isDiscover = view === "discover" || !insights;
    if (discover) discover.hidden = !isDiscover;
    if (signals) signals.hidden = view !== "signals" || !insights;
    if (brief) brief.hidden = view !== "brief" || !insights;
    panel.querySelectorAll("[data-ranking-view]").forEach((control) => setPressed(control, control.dataset.rankingView === view));
    renderFilters(selection);
    refreshControl.disabled = !ready || Boolean(pending);
    panel.setAttribute("aria-busy", String(Boolean(pending)));
    monitorControl.checked = monitor;
    monitorControl.disabled = !ready;
    intervalControl.value = String(interval);
    intervalControl.disabled = !ready || !monitor;
    if (!isDiscover) {
      const reports = currentQueries().map((item) => {
        const target = queryKey(item);
        return {
          platform: item.platform, label: platformLabel(item.platform),
          feed: cached.get(target), issue: errors.get(target) || routeStatus(item).issue,
        };
      });
      const container = view === "signals" ? signals : brief;
      const week = weeklySelection();
      const synced = container ? insights.render(container, view, {
        reports, selection: week, marketLabel: markets[region].label, loading: Boolean(pending), timestamp,
        currentWeek: week.start === periodRange("week", beijingToday()).start,
      }) : "";
      if (headerUpdated) headerUpdated.textContent = synced ? `最近同步 ${timestamp(synced)}` : "";
      return;
    }

    const rows = feed?.items || [];
    updateGenres(rows);
    const visible = visibleEntries(rows, selection);
    itemsList.replaceChildren(...visible.map((entry) => renderRow(entry, selection, feed)));
    get("table").hidden = visible.length === 0;

    const source = get("source-label");
    source.textContent = feed?.sourceName || route.config?.name || (route.ready ? "内置公开数据源" : "暂无已连接数据源");
    const sourceLink = get("source-link");
    const sourceUrl = safeLink(feed?.sourceUrl);
    if (sourceLink) {
      sourceLink.hidden = !sourceUrl;
      if (sourceUrl) sourceLink.href = sourceUrl;
      else sourceLink.removeAttribute("href");
    }
    const times = get("updated");
    const syncedAt = timestamp(feed?.fetchedAt);
    const dataAt = timestamp(feed?.updatedAt);
    if (headerUpdated) headerUpdated.textContent = syncedAt ? `最近同步 ${syncedAt}` : "";
    const coverage = feed?.coverage?.start && feed?.coverage?.end && (
      feed.coverage.start !== selection.start || feed.coverage.end !== selection.end
    ) ? `实际覆盖 ${feed.coverage.start} 至 ${feed.coverage.end}` : "";
    times.textContent = feed
      ? [dataAt ? `数据更新 ${dataAt}` : "源数据未标注更新时间", syncedAt && `本站同步 ${syncedAt}`, coverage, feed.coverageNote].filter(Boolean).join(" · ")
      : "";

    let message = "";
    if (!route.ready && route.scope === "builtin") {
      setEmpty("这个平台暂无已连接榜单", route.issue);
    } else if (!route.ready) {
      message = "请在数据接口设置中填写本次会话的密钥。";
      setEmpty("需要接口密钥", "接口配置已保留。填写密钥后即可同步这个平台的榜单。");
    } else if (!feed) {
      if (loading) {
        message = "正在同步当前榜单…";
        setEmpty("正在读取榜单", "正在请求当前平台和周期的数据。");
      } else if (issue) {
        message = issue;
        setEmpty("当前榜单同步失败", "可以重试同步，或检查接口配置和所选周期。");
      } else {
        setEmpty("当前周期待同步", "打开榜单或点击手动同步即可读取当前选项。");
      }
    } else {
      if (loading) message = "正在更新，当前显示上一次取得的记录。";
      else if (issue) message = `刷新失败，仍显示上次成功取得的记录。${issue}`;
      else if (rows.length) message = `显示 ${visible.length} / ${rows.length} 条剧集记录。`;
      else message = feed.coverageNote || "数据接口已响应，本次没有返回剧集。";
      if (feed.skipped > 0) message += ` 已忽略 ${feed.skipped} 条缺少剧名的记录。`;

      if (visible.length) setEmpty();
      else if (rows.length) setEmpty("没有与筛选匹配的剧集", "清空搜索词或调整题材筛选后再查看。");
      else setEmpty("当前周期暂无记录", "可以切换平台或周期，或者稍后重新同步。");
    }
    const status = get("status");
    if (status.textContent !== message) status.textContent = message;
    status.dataset.state = issue && !loading ? (feed ? "stale" : "error") : loading ? "loading" : "";
  }

  function stopTimer() {
    window.clearTimeout(timer);
    timer = undefined;
  }

  function mayPoll() {
    return monitor && canRequest() && !panel.hidden && !document.hidden && !settings.open;
  }

  function schedule() {
    stopTimer();
    if (mayPoll() && !pending) timer = window.setTimeout(() => void sync(), interval * 1000);
  }

  function cancelSync() {
    stopTimer();
    pending?.controller.abort();
    pending = null;
  }

  async function sync() {
    if (!canRequest() || panel.hidden || document.hidden || pending) return null;
    stopTimer();
    const selections = currentQueries().filter((selection) => routeStatus(selection).ready);
    const controller = new AbortController();
    const request = { keys: new Set(selections.map(queryKey)), controller };
    pending = request;
    for (const key of request.keys) errors.delete(key);
    render();

    try {
      const results = await Promise.all(selections.map(async (selection) => {
        const key = queryKey(selection);
        try {
          const feed = await loadFeed(selection, controller.signal);
          if (pending !== request || controller.signal.aborted) return null;
          cached.delete(key);
          cached.set(key, feed);
          if (cached.size > 30) cached.delete(cached.keys().next().value);
          return { count: feed.items.length };
        } catch (error) {
          if (pending !== request || controller.signal.aborted) return null;
          const message = error?.message || "接口未返回可用的榜单数据。";
          errors.set(key, message);
          if (errors.size > 30) errors.delete(errors.keys().next().value);
          return { error: message };
        }
      }));
      if (pending !== request || controller.signal.aborted) return null;
      if (results.length === 1) return results[0];
      const successes = results.filter((result) => result && !result.error);
      if (!successes.length) return { error: results.find((result) => result?.error)?.error || "本周榜单同步失败。" };
      return { count: successes.reduce((total, result) => total + result.count, 0) };
    } finally {
      if (pending === request) {
        pending = null;
        render();
        schedule();
      }
    }
  }

  function changeSelection() {
    if (genre) genre.value = "";
    cancelSync();
    if (!canRequest() || panel.hidden || document.hidden) render();
    else void sync();
  }

  function setSettingsStatus(message, tone = "") {
    const status = get("settings-status");
    status.textContent = message;
    status.dataset.state = tone;
  }

  function cancelTest() {
    settingsTest?.abort();
    settingsTest = null;
    testControl.disabled = false;
  }

  function renderAuth() {
    const mode = authMode.value;
    secretField.disabled = mode === "none";
    secretField.required = false;
    if (authHeader) {
      authHeader.disabled = mode !== "api-key";
      const label = authHeader.closest("label");
      if (label) label.hidden = mode !== "api-key";
    }
  }

  function populateSettings() {
    const scope = settingsScope();
    const config = configs.get(scope);
    const secret = secrets.get(scope);
    get("config-name").value = config?.name || "";
    get("endpoint").value = config?.url || "";
    get("method").value = config?.method || "GET";
    authMode.value = config?.auth || "none";
    if (authHeader) authHeader.value = config?.authHeader || "X-API-Key";
    secretField.value = "";
    secretField.placeholder = secret ? "密钥已填写，留空继续使用" : "输入本次会话的接口密钥";
    get("items-path").value = config?.itemsPath || "";
    const map = config?.fieldMap;
    get("field-map").value = map && Object.keys(map).length ? JSON.stringify(map, null, 2) : "";
    clearControl.disabled = !config;
    renderAuth();
    setSettingsStatus(config && config.auth !== "none" && !secret ? "请填写接口密钥，再测试或保存。" : "");
  }

  function readSettings() {
    const fieldMapText = get("field-map").value.trim();
    let fieldMap;
    if (fieldMapText) {
      try {
        fieldMap = JSON.parse(fieldMapText);
      } catch {
        throw new Error("字段映射需要填写有效的 JSON 对象。");
      }
      if (fieldMap === null || Array.isArray(fieldMap) || typeof fieldMap !== "object") {
        throw new Error("字段映射需要填写有效的 JSON 对象。");
      }
    }
    const draft = normalizeConfig({
      name: get("config-name").value,
      url: get("endpoint").value,
      method: get("method").value,
      auth: authMode.value,
      authHeader: authHeader?.value,
      itemsPath: get("items-path").value,
      fieldMap,
    });
    const scope = settingsScope();
    const config = configs.get(scope);
    const secret = secrets.get(scope);
    const sameDestination = config?.url === draft.url && config?.auth === draft.auth
      && config?.authHeader === draft.authHeader;
    const key = draft.auth === "none" ? "" : (secretField.value.trim() || (sameDestination ? secret : ""));
    if (draft.auth !== "none" && !key) throw new Error("请填写本次会话的接口密钥。");
    return { draft, key, scope };
  }

  async function checkSettings(values, prefix = "") {
    cancelTest();
    const controller = new AbortController();
    settingsTest = controller;
    testControl.disabled = true;
    setSettingsStatus(prefix + "正在用当前平台和周期测试接口…");
    try {
      const result = await load(values.draft, query(), { signal: controller.signal, secret: values.key });
      if (settingsTest === controller) setSettingsStatus(prefix + `测试通过，当前周期返回 ${result.items.length} 条记录。`, "success");
    } catch (error) {
      if (settingsTest === controller) setSettingsStatus(prefix + error.message, "error");
    } finally {
      if (settingsTest === controller) cancelTest();
    }
  }

  function testSettings() {
    if (!settingsForm.reportValidity()) return;
    try {
      void checkSettings(readSettings());
    } catch (error) {
      setSettingsStatus(error.message, "error");
    }
  }

  function clearScopeCache(scope) {
    for (const key of cached.keys()) {
      if (key.startsWith(`${scope}/`)) cached.delete(key);
    }
    for (const key of errors.keys()) {
      if (key.startsWith(`${scope}/`)) errors.delete(key);
    }
  }

  async function saveSettings(event) {
    event.preventDefault();
    let values;
    try {
      values = readSettings();
    } catch (error) {
      setSettingsStatus(error.message, "error");
      return;
    }
    cancelTest();
    cancelSync();
    const { scope } = values;
    const oldConfig = configs.get(scope);
    const changesFeed = JSON.stringify(oldConfig) !== JSON.stringify(values.draft);
    if (changesFeed || (secrets.get(scope) || "") !== values.key) clearScopeCache(scope);
    if (!configs.size) monitor = true;
    configs.set(scope, values.draft);
    if (values.key) secrets.set(scope, values.key);
    else secrets.delete(scope);
    const stored = storeSettings();
    populateSettings();
    render();
    const prefix = stored ? "接口配置已启用。" : "接口已在当前会话启用，浏览器存储不可用。";
    if (scope !== activeScope()) {
      void checkSettings(values, prefix);
      return;
    }
    setSettingsStatus(prefix + "正在同步当前榜单…");
    const result = await sync();
    if (configs.get(scope) !== values.draft || !settings.open || scope !== settingsScope()) return;
    if (!result) setSettingsStatus(prefix, "success");
    else if (result.error) setSettingsStatus(prefix + result.error, "error");
    else setSettingsStatus(prefix + `本次同步取得 ${result.count} 条记录。`, "success");
  }

  function openSettings() {
    if (settings.open) return;
    stopTimer();
    cancelTest();
    if (scopeControl) {
      const option = scopeControl.querySelector('option[value="platform"]');
      if (option) option.textContent = `仅 ${platformLabel(platformChoices[region])}`;
      scopeControl.value = activeScope() === platformChoices[region] ? "platform" : "global";
    }
    populateSettings();
    settings.showModal();
  }

  document.addEventListener("click", (event) => {
    if (event.target.closest("[data-ranking-settings]")) openSettings();
    if (event.target.closest("[data-ranking-close]")) settings.close();
    if (event.target.closest("[data-ranking-detail-close]")) detailDialog?.close();
  });
  panel.addEventListener("click", (event) => {
    const nextView = event.target.closest("[data-ranking-view]")?.dataset.rankingView;
    if (!insights || !["discover", "signals", "brief"].includes(nextView) || nextView === view) return;
    view = nextView;
    changeSelection();
  });
  regional.addEventListener("click", (event) => {
    const code = event.target.closest("[data-ranking-region]")?.dataset.rankingRegion;
    if (!Object.hasOwn(markets, code) || code === region) return;
    region = code;
    renderPlatforms();
    changeSelection();
  });
  platforms.addEventListener("click", (event) => {
    const id = event.target.closest("[data-ranking-platform]")?.dataset.rankingPlatform;
    if (!id || id === platformChoices[region]) return;
    platformChoices[region] = id;
    changeSelection();
  });
  periods.addEventListener("click", (event) => {
    const intervalName = event.target.closest("[data-ranking-period]")?.dataset.rankingPeriod;
    if (!["week", "month"].includes(intervalName) || intervalName === period) return;
    period = intervalName;
    changeSelection();
  });
  date.addEventListener("change", () => {
    if (date.value && !date.validity.valid) return;
    followsToday = !date.value || date.value === beijingToday();
    changeSelection();
  });
  get("current")?.addEventListener("click", () => {
    followsToday = true;
    date.value = beijingToday();
    changeSelection();
  });
  search.addEventListener("input", render);
  genre?.addEventListener("change", render);
  refreshControl.addEventListener("click", () => void sync());
  monitorControl.addEventListener("change", () => {
    monitor = monitorControl.checked;
    storeSettings();
    if (monitor) void sync();
    else stopTimer();
    render();
  });
  intervalControl.addEventListener("change", () => {
    const seconds = Number(intervalControl.value);
    if (!intervals.includes(seconds)) return;
    interval = seconds;
    storeSettings();
    schedule();
  });

  function activeViewChanged() {
    if (panel.hidden || document.hidden) cancelSync();
    else if (canRequest()) {
      void sync();
      return;
    }
    render();
  }

  document.addEventListener("drama-view-change", activeViewChanged);
  document.addEventListener("drama-ranking-date", (event) => {
    const selected = event.detail?.date;
    const today = beijingToday();
    if (typeof selected !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(selected) || selected < earliest) return;
    date.value = selected <= today ? selected : today;
    if (!date.value) return;
    followsToday = date.value === today;
    period = "month";
    view = "discover";
    changeSelection();
  });
  document.addEventListener("visibilitychange", () => {
    if (document.hidden || monitor) activeViewChanged();
    else render();
  });
  settingsForm.addEventListener("submit", saveSettings);
  settingsForm.addEventListener("input", (event) => {
    if (event.target === scopeControl) return;
    cancelTest();
    setSettingsStatus("");
    renderAuth();
  });
  scopeControl?.addEventListener("change", () => {
    cancelTest();
    populateSettings();
  });
  settings.addEventListener("close", () => {
    cancelTest();
    secretField.value = "";
    schedule();
  });
  testControl.addEventListener("click", () => void testSettings());
  clearControl.addEventListener("click", () => {
    const scope = settingsScope();
    if (!configs.has(scope) || !window.confirm("清除当前范围的榜单数据接口配置？")) return;
    cancelTest();
    cancelSync();
    const active = scope === activeScope();
    configs.delete(scope);
    secrets.delete(scope);
    clearScopeCache(scope);
    storeSettings();
    populateSettings();
    setSettingsStatus("已清除榜单接口配置。", "success");
    render();
    if (active) void sync();
  });

  renderPlatforms();
  date.min = earliest;
  date.value = beijingToday();
  render();
  activeViewChanged();
})();

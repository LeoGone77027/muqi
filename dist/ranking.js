(() => {
  "use strict";

  const api = window.DramaRankingAPI;
  const panel = document.querySelector('[data-panel="rankings"]');
  if (!api || !panel) return;

  const { markets, beijingToday, periodRange, normalizeConfig, load } = api;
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
  let followsToday = true;
  let pending = null;
  let latestError = null;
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

  function activeScope() {
    const platform = platformChoices[region];
    return configs.has(platform) ? platform : "global";
  }

  function settingsScope() {
    return scopeControl?.value === "platform" ? platformChoices[region] : "global";
  }

  function canRequest() {
    const scope = activeScope();
    const config = configs.get(scope);
    return Boolean(config && (config.auth === "none" || secrets.has(scope)));
  }

  function query() {
    const today = beijingToday();
    date.max = today;
    if (followsToday || !date.value || date.value < earliest || date.value > today) date.value = today;
    const range = periodRange(period, date.value);
    return { region, platform: platformChoices[region], period, ...range };
  }

  function queryKey(selection) {
    return [activeScope(), selection.region, selection.platform, selection.period, selection.start, selection.end].join("/");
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

  function platformLabel(value, selected) {
    for (const market of Object.values(markets)) {
      const match = market.platforms.find(({ id }) => id === value);
      if (match) return match.label;
    }
    return value || markets[region].platforms.find(({ id }) => id === selected)?.label || "—";
  }

  function renderRow(entry, selection) {
    const row = element("li", "ranking-row");
    const rank = element("span", "ranking-rank", entry.rank ?? "—");
    const rankValue = Number(entry.rank);
    if (rankValue >= 1 && rankValue <= 3) row.classList.add("is-leading");
    const title = element("div", "ranking-title-cell");
    const posterFallback = element("span", "ranking-poster-fallback", "短剧");
    posterFallback.setAttribute("aria-hidden", "true");
    const cover = safeLink(entry.coverUrl);
    if (cover) {
      const poster = element("img", "ranking-poster");
      poster.alt = "";
      poster.loading = "lazy";
      poster.decoding = "async";
      poster.referrerPolicy = "no-referrer";
      poster.addEventListener("error", () => poster.replaceWith(posterFallback), { once: true });
      poster.src = cover;
      title.append(poster);
    } else {
      title.append(posterFallback);
    }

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
    const value = typeof entry.metricValue === "number"
      ? numberFormatter.format(entry.metricValue)
      : entry.metricValue ?? "—";
    metric.append(element("strong", "", `${value}${value !== "—" ? entry.metricUnit || "" : ""}`));
    if (entry.metricLabel) metric.append(element("small", "", entry.metricLabel));

    const url = safeLink(entry.sourceUrl);
    let detail = element("span", "ranking-link", "—");
    if (url) {
      detail = element("a", "ranking-link", "查看来源");
      detail.href = url;
      detail.target = "_blank";
      detail.rel = "noopener noreferrer";
      detail.setAttribute("aria-label", `查看《${entry.title}》来源`);
    } else if (entry.summary) {
      detail = element("details", "ranking-entry-details");
      detail.append(element("summary", "ranking-link", "简介"), element("p", "ranking-subtitle", entry.summary));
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
    const config = configs.get(activeScope());
    const feed = cached.get(key);
    const issue = latestError?.key === key ? latestError.message : "";
    const loading = pending?.key === key;
    const rows = feed?.items || [];
    renderFilters(selection);
    updateGenres(rows);
    const visible = visibleEntries(rows, selection);
    itemsList.replaceChildren(...visible.map((entry) => renderRow(entry, selection)));
    get("table").hidden = visible.length === 0;

    const source = get("source-label");
    source.textContent = feed?.sourceName || config?.name || "数据接口未配置";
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
    const coverage = feed?.coverage?.start && feed?.coverage?.end && (
      feed.coverage.start !== selection.start || feed.coverage.end !== selection.end
    ) ? `实际覆盖 ${feed.coverage.start} 至 ${feed.coverage.end}` : "";
    times.textContent = feed
      ? [dataAt ? `数据更新 ${dataAt}` : "源数据未标注更新时间", syncedAt && `本站同步 ${syncedAt}`, coverage].filter(Boolean).join(" · ")
      : "";

    refreshControl.disabled = !canRequest() || Boolean(loading);
    panel.setAttribute("aria-busy", String(Boolean(loading)));
    monitorControl.checked = Boolean(config && monitor);
    monitorControl.disabled = !canRequest();
    intervalControl.value = String(interval);
    intervalControl.disabled = !canRequest() || !monitor;

    let message = "";
    if (!config) {
      setEmpty("还没有榜单数据", "连接有权限的数据接口后，这里会显示所选平台的榜单。");
    } else if (!canRequest()) {
      message = "请在数据接口设置中填写本次会话的密钥。";
      setEmpty("需要接口密钥", "接口配置已保留。填写密钥后即可同步这个平台的榜单。");
    } else if (!feed) {
      if (loading) {
        message = "正在同步当前榜单…";
        setEmpty("正在读取榜单", "正在向配置的数据接口请求当前平台和周期的数据。");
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
      else message = "数据接口已响应，本次没有返回剧集。";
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
    const selection = query();
    const key = queryKey(selection);
    const scope = activeScope();
    const config = configs.get(scope);
    const secret = secrets.get(scope) || "";
    const controller = new AbortController();
    const request = { key, controller };
    pending = request;
    latestError = null;
    render();

    try {
      const feed = await load(config, selection, { signal: controller.signal, secret });
      if (pending !== request || controller.signal.aborted) return null;
      cached.delete(key);
      cached.set(key, { ...feed, fetchedAt: feed.fetchedAt || new Date().toISOString() });
      if (cached.size > 12) cached.delete(cached.keys().next().value);
      return { count: feed.items.length };
    } catch (error) {
      if (pending !== request || controller.signal.aborted) return null;
      const message = error?.message || "接口未返回可用的榜单数据。";
      latestError = { key, message };
      return { error: message };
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
    latestError = null;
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
    latestError = null;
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
      scopeControl.value = activeScope() === "global" ? "global" : "platform";
    }
    populateSettings();
    settings.showModal();
  }

  document.addEventListener("click", (event) => {
    if (event.target.closest("[data-ranking-settings]")) openSettings();
    if (event.target.closest("[data-ranking-close]")) settings.close();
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
    latestError = null;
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

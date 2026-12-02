(() => {
  "use strict";

  const storageName = "muqi-provider-configs-v1";
  const protocols = {
    responses: "OpenAI Responses",
    chat: "Chat Completions",
    anthropic: "Anthropic Messages",
    gemini: "Gemini generateContent",
  };
  const presets = [
    { id: "openai", name: "OpenAI", protocol: "responses", baseUrl: "https://api.openai.com/v1", model: "gpt-5.4-mini" },
    { id: "anthropic", name: "Anthropic", protocol: "anthropic", baseUrl: "https://api.anthropic.com/v1", model: "claude-haiku-5-5" },
    { id: "google", name: "Google Gemini", protocol: "gemini", baseUrl: "https://generativelanguage.googleapis.com/v1beta", model: "gemini-3.8-flash" },
    { id: "deepseek", name: "DeepSeek", protocol: "chat", baseUrl: "https://api.deepseek.com/v1", model: "deepseek-flash" },
    { id: "qwen", name: "阿里云百炼 · 通义千问", protocol: "chat", baseUrl: "https://dashscope.aliyuncs.com/compatible-mode/v1", model: "qwen-plus" },
    { id: "moonshot", name: "月之暗面 · Kimi", protocol: "chat", baseUrl: "https://api.moonshot.cn/v1", model: "kimi-k3.1-pro" },
    { id: "siliconflow", name: "硅基流动", protocol: "chat", baseUrl: "https://api.siliconflow.cn/v1", model: "deepseek-ai/DeepSeek-V4-Flash" },
    { id: "openrouter", name: "OpenRouter", protocol: "chat", baseUrl: "https://openrouter.ai/api/v1", model: "openai/gpt-5.4-mini" },
    { id: "newapi", name: "New API", protocol: "chat", baseUrl: "", model: "" },
    { id: "custom", name: "自定义服务商", protocol: "chat", baseUrl: "", model: "" },
  ];
  const presetById = new Map(presets.map((preset) => [preset.id, preset]));
  const temporaryKeys = new Map();
  const byId = (id) => document.getElementById(id);
  const dialog = byId("providers-dialog");
  const list = byId("provider-presets");
  const form = byId("provider-form");
  const name = byId("provider-name");
  const base = byId("provider-base");
  const key = byId("provider-key");
  const model = byId("provider-model");
  const protocol = byId("provider-type");
  const status = byId("provider-status");
  const testButton = byId("provider-test");
  const saved = byId("provider-configs");
  const remove = byId("provider-remove");
  const label = byId("provider-label");
  const fields = [name, base, key, model, protocol];
  const { configs, activeId: savedActiveId } = readConfigs();
  let activeId = savedActiveId;
  let editingId = "";
  let presetId = "openai";
  let testRequest;

  function validatedUrl(raw) {
    const value = typeof raw === "string" ? raw.trim() : "";
    if (!value || /[?#\\\s]/.test(value)) {
      throw new Error("请填写有效的 API 基础地址，地址中请勿附带查询参数或片段。");
    }
    let url;
    try {
      url = new URL(value);
    } catch {
      throw new Error("请填写完整的 API 基础地址，例如 https://api.example.com/v1。");
    }
    const local = ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname);
    if (url.username || url.password || !(url.protocol === "https:" || (url.protocol === "http:" && local))) {
      throw new Error("API 地址需使用 HTTPS。本机 localhost 可使用 HTTP，地址中请勿包含用户名或密码。");
    }
    if (/\/(?:chat\/completions|responses|messages|models\/[^/]+:generateContent)\/?$/i.test(url.pathname)) {
      throw new Error("请填写 API 基础地址，省略 /chat/completions、/messages 等接口路径。");
    }
    return url.href.replace(/\/+$/, "");
  }

  function readConfigs() {
    const empty = { configs: new Map(), activeId: "" };
    try {
      const stored = JSON.parse(window.localStorage.getItem(storageName));
      if (!Array.isArray(stored?.configs)) return empty;
      for (const item of stored.configs) {
        if (!item || !Object.hasOwn(protocols, item.protocol) || typeof item.id !== "string"
          || typeof item.name !== "string" || typeof item.model !== "string") continue;
        try {
          empty.configs.set(item.id, {
            id: item.id,
            presetId: presetById.has(item.presetId) ? item.presetId : "custom",
            protocol: item.protocol,
            name: item.name,
            model: item.model,
            baseUrl: validatedUrl(item.baseUrl),
          });
        } catch {
          continue;
        }
      }
      empty.activeId = empty.configs.has(stored.activeId)
        ? stored.activeId
        : empty.configs.keys().next().value ?? "";
    } catch {
      return empty;
    }
    return empty;
  }

  function saveConfigs() {
    try {
      window.localStorage.setItem(storageName, JSON.stringify({ activeId, configs: [...configs.values()] }));
      return true;
    } catch {
      return false;
    }
  }

  function active() {
    const config = configs.get(activeId);
    if (!config) return null;
    const hasKey = temporaryKeys.has(activeId);
    return { ...config, hasKey, ready: hasKey || acceptsAnonymous(config) };
  }

  function acceptsAnonymous(config) {
    return config.presetId === "custom" || config.presetId === "newapi"
      || ["localhost", "127.0.0.1", "[::1]"].includes(new URL(config.baseUrl).hostname);
  }

  function announceActive() {
    const selected = active();
    if (label) {
      label.textContent = selected?.name ?? "模型服务";
      if (selected) {
        label.title = selected.ready ? `${selected.name} · ${selected.model}` : `${selected.name} · 待输入 API 密钥`;
      } else {
        label.removeAttribute("title");
      }
    }
    document.dispatchEvent(new CustomEvent("drama-provider-change", { detail: selected }));
  }

  function usesProxy(config) {
    const preset = presetById.get(config.presetId);
    const { location } = window;
    const proxyAvailable = (location.protocol === "https:" && location.hostname.endsWith(".chatgpt.site"))
      || document.documentElement.dataset.providerProxy === "true";
    return Boolean(proxyAvailable && preset?.baseUrl === config.baseUrl && preset.protocol === config.protocol);
  }

  function directRequest(config, apiKey, prompt, maxTokens) {
    const { baseUrl, model: modelId } = config;
    const headers = {};
    const messages = [{ role: "user", content: prompt }];
    switch (config.protocol) {
      case "responses":
        if (apiKey) headers.Authorization = `Bearer ${apiKey}`;
        return { url: `${baseUrl}/responses`, headers, body: { model: modelId, input: prompt, max_output_tokens: maxTokens, store: false } };
      case "anthropic": {
        const historicModel = /^(?:claude-3(?:[-.]|$)|claude-(?:opus|sonnet|haiku)-4(?:$|[.-](?:[0-6](?:[.-]|$)|\d{8}(?:$|[.-]))))/i.test(modelId);
        if (apiKey) headers["x-api-key"] = apiKey;
        headers["anthropic-version"] = historicModel ? "2023-06-01" : "2026-10-21";
        headers["anthropic-dangerous-direct-browser-access"] = "true";
        return { url: `${baseUrl}/messages`, headers, body: { model: modelId, messages, max_tokens: maxTokens } };
      }
      case "gemini": {
        const resource = encodeURIComponent(modelId.replace(/^models\//, ""));
        const url = `${baseUrl}/models/${resource}:generateContent`;
        if (apiKey) headers["x-goog-api-key"] = apiKey;
        return { url, headers, body: {
          contents: [{ role: "user", parts: [{ text: prompt }] }],
          generationConfig: { maxOutputTokens: maxTokens },
        } };
      }
      default: {
        const payload = { model: modelId, messages };
        const isOpenAI = new URL(baseUrl).hostname === "api.openai.com";
        payload[isOpenAI ? "max_completion_tokens" : "max_tokens"] = maxTokens;
        if (baseUrl === presetById.get("deepseek").baseUrl) payload.thinking = { type: "disabled" };
        if (baseUrl === presetById.get("moonshot").baseUrl && /^kimi-k3\.1(?:-|$)/.test(modelId)) {
          payload.reasoning_effort = "low";
        }
        if (apiKey) headers.Authorization = `Bearer ${apiKey}`;
        return { url: `${baseUrl}/chat/completions`, headers, body: payload };
      }
    }
  }

  function joinedText(blocks, include = () => true) {
    if (!Array.isArray(blocks)) return "";
    return blocks.filter((block) => typeof block?.text === "string" && include(block))
      .map((block) => block.text).join("");
  }

  function responseText(kind, result) {
    switch (kind) {
      case "proxy":
        return typeof result?.text === "string" ? result.text : "";
      case "responses": {
        if (typeof result?.output_text === "string" && result.output_text.trim()) return result.output_text;
        if (!Array.isArray(result?.output)) return "";
        return result.output
          .filter((item) => item?.type === "message")
          .map((item) => joinedText(item.content, (block) => block.type === "output_text"))
          .filter(Boolean).join("\n");
      }
      case "anthropic":
        return joinedText(result?.content, (block) => block.type === "text");
      case "gemini":
        return joinedText(result?.candidates?.[0]?.content?.parts, (block) => !block.thought);
      default: {
        const content = result?.choices?.[0]?.message?.content;
        return typeof content === "string" ? content : joinedText(content);
      }
    }
  }

  function requestFailure(code) {
    if (code === 400 || code === 422) return "服务商拒绝了请求。请核对模型名称、接口类型及输入长度。";
    if (code === 401 || code === 403) return "服务商鉴权失败。请检查 API 密钥、模型访问权限及服务区域。";
    if (code === 402) return "服务商账户余额不足或尚未开通计费。";
    if (code === 404) return "模型或接口不存在。请核对模型 ID 和 API 基础地址。";
    if (code === 413) return "发送内容超过接口限制。请缩短输入后重试。";
    if (code === 429) return "请求受限。请检查服务商额度，或稍后重试。";
    if (code === 408 || code === 504) return "请求超时。请缩短内容或更换响应更快的模型。";
    if (code >= 500) return "模型服务暂时不可用，请稍后重试。";
    return `请求失败（HTTP ${code}）。请检查服务商设置。`;
  }

  async function request(config, apiKey, prompt, { signal, maxTokens } = {}) {
    if (typeof prompt !== "string" || !prompt.trim()) throw new Error("请输入要发送的内容。");
    if (prompt.length > 120_000) throw new Error("单次请求最多支持 120,000 个字符。请缩短内容后重试。");
    const tokens = Math.max(16, Math.min(8192, Math.trunc(Number(maxTokens) || 2500)));
    const proxy = usesProxy(config);
    const { url, headers, body } = proxy ? {
      url: "/api/complete",
      body: {
        providerId: config.presetId, protocol: config.protocol,
        baseUrl: config.baseUrl, model: config.model, apiKey, prompt, maxTokens: tokens,
      },
    } : directRequest(config, apiKey, prompt, tokens);
    const timeout = AbortSignal.timeout(150_000);
    const requestSignal = signal ? AbortSignal.any([signal, timeout]) : timeout;
    let response;
    let result;
    try {
      response = await window.fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json", Accept: "application/json", ...headers },
        body: JSON.stringify(body),
        signal: requestSignal,
        cache: "no-store",
        credentials: proxy ? "same-origin" : "omit",
        redirect: "error",
        referrerPolicy: "no-referrer",
      });
      if (response.ok) result = await response.json();
    } catch (error) {
      if (signal?.aborted) throw new DOMException("已取消请求。", "AbortError");
      if (timeout.aborted) throw new Error("请求超时。请缩短内容或更换响应更快的模型。");
      if (error instanceof SyntaxError) throw new Error("接口返回的内容无法解析为 JSON，请检查 API 基础地址。");
      throw new Error(proxy
        ? "无法连接模型服务。请检查网络或重新打开工作台后重试。"
        : "浏览器无法直连。请检查网络、HTTPS 和服务端是否允许跨域请求（CORS）。");
    }
    if (!response.ok) throw new Error(requestFailure(response.status));
    const output = responseText(proxy ? "proxy" : config.protocol, result).trim();
    if (!output) throw new Error("模型未返回可用文本。请检查模型是否支持文本输出，或换用其他模型。");
    return output;
  }

  function activeRequest(prompt, options) {
    const config = configs.get(activeId);
    const apiKey = temporaryKeys.get(activeId);
    if (!config || (!apiKey && !acceptsAnonymous(config))) {
      return Promise.reject(new Error("请先在模型服务中选择服务商并填入 API 密钥。"));
    }
    return request(config, apiKey, prompt, options);
  }

  function setStatus(message = "", tone = "") {
    status.textContent = message;
    status.classList.toggle("is-error", tone === "error");
    status.classList.toggle("is-success", tone === "success");
    status.dataset.state = tone;
  }

  function stopTest() {
    testRequest?.abort();
    testRequest = undefined;
    testButton.disabled = false;
  }

  function refreshSaved() {
    const prompt = document.createElement("option");
    prompt.value = "";
    prompt.textContent = "请选择已保存的配置";
    const options = [...configs.values()].map((config) => {
      const option = document.createElement("option");
      option.value = config.id;
      option.textContent = `${config.name} · ${config.model}`;
      return option;
    });
    saved.replaceChildren(prompt, ...options);
    saved.value = editingId;
    remove.disabled = !editingId;
  }

  function refreshPresetButtons() {
    for (const button of list.querySelectorAll("[data-provider-preset]")) {
      const selected = button.dataset.providerPreset === presetId;
      button.classList.toggle("is-active", selected);
      button.setAttribute("aria-pressed", String(selected));
    }
  }

  function fillFields(config) {
    stopTest();
    name.value = config.name;
    base.value = config.baseUrl;
    key.value = "";
    const optionalKey = ["custom", "newapi"].includes(config.presetId ?? config.id);
    key.placeholder = temporaryKeys.has(editingId)
      ? "已填写 · 留空沿用"
      : optionalKey ? "接口无需认证时可留空" : "输入服务商 API 密钥";
    model.value = config.model;
    protocol.value = config.protocol;
    refreshPresetButtons();
    refreshSaved();
    setStatus();
  }

  function choosePreset(preset) {
    const existing = [...configs.values()].find((config) => config.presetId === preset.id);
    if (preset.baseUrl && existing) {
      editConfig(existing);
      return;
    }
    editingId = "";
    presetId = preset.id;
    fillFields({ ...preset, name: preset.id === "custom" ? "" : preset.name });
  }

  function editConfig(config) {
    editingId = config.id;
    presetId = config.presetId;
    fillFields(config);
  }

  function open() {
    if (dialog.open) return;
    if (activeId) editConfig(configs.get(activeId));
    else choosePreset(presets[0]);
    dialog.showModal();
  }

  function formValues() {
    const displayName = name.value.trim();
    const modelId = model.value.trim();
    const baseUrl = validatedUrl(base.value);
    const providerProtocol = protocol.value;
    if (!displayName || displayName.length > 80) throw new Error("请输入服务商名称，最多 80 个字符。");
    if (!modelId || modelId.length > 200 || /[\u0000-\u001f\u007f]/.test(modelId)) {
      throw new Error("请输入服务商控制台提供的模型 ID，最多 200 个字符。");
    }
    if (!Object.hasOwn(protocols, providerProtocol)) throw new Error("请选择支持的 API 类型。");
    const config = { id: editingId, presetId, protocol: providerProtocol, name: displayName, model: modelId, baseUrl };
    const original = configs.get(editingId);
    const endpointChanged = original && (original.baseUrl !== baseUrl || original.protocol !== providerProtocol);
    const apiKey = key.value.trim() || (!endpointChanged && temporaryKeys.get(editingId)) || "";
    if (apiKey.length > 4096 || (apiKey && !/^[\x21-\x7e]+$/.test(apiKey))) {
      throw new Error("API 密钥格式无效。请从服务商控制台重新复制完整密钥。");
    }
    return { config, apiKey };
  }

  function saveProvider(event) {
    event.preventDefault();
    let values;
    try {
      values = formValues();
    } catch (error) {
      setStatus(error.message, "error");
      return;
    }
    const { config, apiKey } = values;
    config.id ||= window.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(36).slice(2)}`;
    configs.set(config.id, config);
    if (apiKey) temporaryKeys.set(config.id, apiKey);
    else temporaryKeys.delete(config.id);
    activeId = config.id;
    const savedLocally = saveConfigs();
    editConfig(config);
    announceActive();
    const prefix = savedLocally ? "配置已保存并启用。" : "配置已启用，浏览器存储不可用。";
    setStatus(apiKey || acceptsAnonymous(config) ? prefix : `${prefix}请输入 API 密钥后发起调用。`, "success");
  }

  async function testProvider() {
    let values;
    try {
      values = formValues();
      if (!values.apiKey && !acceptsAnonymous(values.config)) {
        throw new Error("请先输入 API 密钥。更换 API 地址或类型后需重新填写密钥。");
      }
    } catch (error) {
      setStatus(error.message, "error");
      return;
    }
    const controller = new AbortController();
    testRequest = controller;
    testButton.disabled = true;
    setStatus("正在用一条简短提示词测试模型…");
    try {
      await request(values.config, values.apiKey, "连接测试。请直接回复 OK。", {
        signal: controller.signal, maxTokens: 1024,
      });
      if (testRequest === controller) setStatus("连接成功，模型已返回文本。", "success");
    } catch (error) {
      if (testRequest === controller) setStatus(error.message, "error");
    } finally {
      if (testRequest === controller) stopTest();
    }
  }

  if (!dialog || !list || !form) return;

  for (const [id, text] of Object.entries(protocols)) {
    if (Array.from(protocol.options).some((option) => option.value === id)) continue;
    const option = document.createElement("option");
    option.value = id;
    option.textContent = text;
    protocol.append(option);
  }
  const presetButtons = presets.map((preset) => {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "provider-preset";
    button.dataset.providerPreset = preset.id;
    const title = document.createElement("strong");
    title.textContent = preset.name;
    const subtitle = document.createElement("small");
    subtitle.textContent = preset.baseUrl ? protocols[preset.protocol] : "填写接入地址";
    button.append(title, subtitle);
    button.addEventListener("click", () => choosePreset(preset));
    return button;
  });
  list.replaceChildren(...presetButtons);

  key.autocomplete = "new-password";
  fields.forEach((field) => field.addEventListener("input", () => {
    stopTest();
    setStatus();
  }));
  saved.addEventListener("change", () => {
    const config = configs.get(saved.value);
    if (config) {
      activeId = config.id;
      saveConfigs();
      editConfig(config);
      announceActive();
      setStatus(active().ready ? "已切换当前模型。" : "已切换配置，请重新输入本次会话的 API 密钥。");
    } else {
      choosePreset(presetById.get("custom"));
    }
  });
  byId("provider-add").addEventListener("click", () => {
    choosePreset(presetById.get("custom"));
    name.focus();
  });
  remove.addEventListener("click", () => {
    const config = configs.get(editingId);
    if (!config || !window.confirm(`删除服务商配置「${config.name}」？`)) return;
    configs.delete(config.id);
    temporaryKeys.delete(config.id);
    if (activeId === config.id) activeId = configs.keys().next().value ?? "";
    if (activeId) editConfig(configs.get(activeId));
    else choosePreset(presets[0]);
    saveConfigs();
    announceActive();
    setStatus("已删除服务商配置。", "success");
  });
  form.addEventListener("submit", saveProvider);
  testButton.addEventListener("click", testProvider);
  dialog.addEventListener("close", () => {
    stopTest();
    key.value = "";
  });
  document.addEventListener("click", (event) => {
    if (event.target.closest("[data-open-providers]")) open();
    if (event.target.closest("[data-close-providers]")) dialog.close();
  });

  window.DramaProviders = { active, complete: activeRequest, open };
  announceActive();
})();

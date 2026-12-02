(() => {
  "use strict";

  const { topics, sources, methodology, inspiration, angles } = window.DramaTopics;
  const { stages, generate, assess } = window.DramaWriting;
  const byId = (id) => document.getElementById(id);
  const storeKey = "muqi-short-drama-projects-v1";
  const ideaHistoryKey = "muqi-idea-cursors-v1";
  const defaultCount = 12;
  const scriptStage = stages.length - 1;
  const views = {
    topics: "选题发现",
    rankings: "爆款榜单",
    ideas: "灵感工坊",
    studio: "剧本创作",
    analysis: "爆款分析",
  };
  const filters = [
    { name: "全部方向" },
    { name: "悬疑奇幻", ids: ["metro", "folklore"] },
    { name: "情感关系", ids: ["romance", "romance-male"] },
    { name: "现实议题", ids: ["realism"] },
    { name: "科幻末日", ids: ["sci-fi"] },
  ];
  const fieldIds = {
    title: "idea-title",
    genre: "idea-genre",
    format: "idea-format",
    audience: "idea-audience",
    hook: "idea-hook",
    episodeCount: "idea-count",
  };
  const panels = Array.from(document.querySelectorAll("[data-panel]"));
  const navigation = Array.from(document.querySelectorAll(".nav-item[data-view]"));
  const editor = byId("stage-input");
  const episodePicker = byId("episode-picker");
  const ideaTopic = byId("idea-topic");
  const ideaForm = byId("idea-form");
  const ideaSubmit = ideaForm.querySelector("[type=submit]");
  const stageGenerate = byId("stage-generate");
  const stageAI = byId("stage-ai");
  const stageCopy = byId("stage-copy");
  const methodDialog = byId("method-dialog");
  const scriptFile = byId("script-file");
  const uploadName = byId("upload-name");
  const uploadText = byId("upload-text");
  const uploadStatus = byId("upload-status");
  const reviewAI = byId("analysis-ai");
  const analysisMarket = byId("analysis-market");
  const analysisMarkets = new Map();
  const editorTools = window.DramaEditorTools;
  let canSave = true;
  let state = readStorage();
  let currentView = "topics";
  let filterIndex = 0;
  let angleIndex = 0;
  const ideaCursors = new Map();
  let editingId = null;
  let toastTimer;
  let analysisSource = state.activeId ? "project" : "upload";
  let imported = null;
  let fileReadId = 0;
  let draftRequest = null;
  let reviewRequest = null;

  function node(tag, className, content) {
    const element = document.createElement(tag);
    if (className) element.className = className;
    if (content !== undefined) element.textContent = content;
    return element;
  }

  function button(className, label, pressed) {
    const element = node("button", className, label);
    element.type = "button";
    if (pressed !== undefined) {
      element.classList.toggle("is-active", pressed);
      element.setAttribute("aria-pressed", String(pressed));
    }
    return element;
  }

  function clampInteger(value, min, max, fallback = min) {
    return Number.isInteger(Number(value))
      ? Math.min(Math.max(Number(value), min), max)
      : fallback;
  }

  function readStorage() {
    let raw;
    try {
      raw = window.localStorage.getItem(storeKey);
    } catch {
      canSave = false;
    }

    let saved;
    try {
      saved = JSON.parse(raw);
    } catch {
      saved = null;
    }

    const projects = Array.isArray(saved?.projects)
      ? saved.projects.filter((project) => typeof project?.id === "string" && typeof project.title === "string")
      : [];

    for (const project of projects) {
      const values = project.stages;
      project.stages = stages.map((_, index) => typeof values?.[index] === "string" ? values[index] : "");
      project.episodeCount = clampInteger(project.episodeCount, 1, 100, defaultCount);
      project.stageIndex = clampInteger(project.stageIndex, 0, scriptStage);
      project.episodeNumber = clampInteger(project.episodeNumber, 1, project.episodeCount);
      const episodeEntries = project.episodeDrafts && typeof project.episodeDrafts === "object"
        ? Object.entries(project.episodeDrafts)
        : [];
      project.episodeDrafts = Object.fromEntries(
        episodeEntries.filter(([episode, value]) => /^[0-9]+$/.test(episode) && typeof value === "string"),
      );
    }

    return {
      projects,
      activeId: projects.some((project) => project.id === saved?.activeId)
        ? saved.activeId
        : projects[0]?.id ?? null,
    };
  }

  function saveStorage() {
    try {
      window.localStorage.setItem(storeKey, JSON.stringify(state));
      canSave = true;
    } catch {
      canSave = false;
    }
  }

  function activeProject() {
    return state.projects.find((project) => project.id === state.activeId);
  }

  function toast(message) {
    const display = byId("toast");
    window.clearTimeout(toastTimer);
    display.hidden = false;
    display.textContent = "";
    display.textContent = message;
    toastTimer = window.setTimeout(() => { display.hidden = true; }, 3200);
  }

  function setButtonText(target, label) {
    const icon = target.firstElementChild;
    if (icon?.localName === "svg") {
      target.replaceChildren(icon, document.createTextNode(label));
    } else {
      target.textContent = label;
    }
  }

  function showView(view) {
    if (!Object.hasOwn(views, view)) return;
    const previousView = currentView;
    if (previousView === "studio" && view !== "studio") draftRequest?.abort();
    const focusLeavesPanel = document.activeElement?.closest("[data-panel]")?.dataset.panel === previousView;
    currentView = view;
    for (const panel of panels) {
      panel.hidden = panel.dataset.panel !== view;
    }
    for (const item of navigation) {
      const selected = item.dataset.view === view;
      item.classList.toggle("is-active", selected);
      if (selected) item.setAttribute("aria-current", "page");
      else item.removeAttribute("aria-current");
    }
    byId("page-label").textContent = views[view];
    if (view === "studio") renderStudio();
    if (view === "analysis") renderAnalysis();
    renderProjects();
    if (view !== previousView) document.dispatchEvent(new CustomEvent("drama-view-change", { detail: { view } }));
    if (view !== previousView) {
      window.scrollTo(0, 0);
      if (focusLeavesPanel) {
        const heading = panels.find((panel) => panel.dataset.panel === view)?.querySelector("h1");
        if (heading) {
          heading.tabIndex = -1;
          heading.focus({ preventScroll: true });
        }
      }
    }
  }

  function renderTopics(refocusFilter = false) {
    const filterButtons = filters.map((filter, index) => {
      const item = button("filter", filter.name, filterIndex === index);
      item.addEventListener("click", () => {
        filterIndex = index;
        renderTopics(true);
      });
      return item;
    });
    byId("topic-filters").replaceChildren(...filterButtons);
    if (refocusFilter) filterButtons[filterIndex].focus();

    const category = filters[filterIndex];
    const cards = topics
      .filter((topic) => !category.ids || category.ids.includes(topic.id))
      .map((topic) => {
        const card = node("article", "topic-card");
        const hit = button("topic-hit");
        const media = node("span", "topic-image");
        const photo = node("img");
        photo.src = topic.image;
        photo.alt = "";
        photo.decoding = "async";
        media.append(photo, node("span", "topic-tag", topic.tag));

        const content = node("span", "topic-content");
        content.append(
          node("span", "topic-meta", [topic.format, topic.audience].filter(Boolean).join(" · ")),
          node("span", "topic-title", topic.title),
          node("span", "topic-description", topic.description),
          node("span", "topic-action", "用这个题材"),
        );

        hit.setAttribute("aria-label", `用这个题材 · ${topic.title}`);
        hit.append(media, content);
        hit.addEventListener("click", () => startIdea(topic));
        card.append(hit);
        return card;
      });
    byId("topic-grid").replaceChildren(...cards);
  }

  function updateIdeaRisk() {
    const risk = byId("idea-risk");
    const topic = topics.find((item) => item.id === ideaTopic.value);
    risk.hidden = !topic?.risk;
    risk.textContent = topic?.risk ?? "";
  }

  function renderAngles(refocusAngle = false) {
    const choices = angles.map((angle, index) => {
      const item = button("filter", angle, angleIndex === index);
      item.addEventListener("click", () => {
        angleIndex = index;
        renderAngles(true);
      });
      return item;
    });
    byId("idea-angles").replaceChildren(...choices);
    if (refocusAngle) choices[angleIndex]?.focus();
  }

  function setIdeaFields(values) {
    for (const [key, id] of Object.entries(fieldIds)) {
      if (values[key] !== undefined) byId(id).value = values[key];
    }
  }

  function fillInspiration(topic) {
    const angle = angles[angleIndex];
    const key = `${topic.id}/${angleIndex}`;
    let savedCursor;
    try { savedCursor = Number(window.localStorage.getItem(`${ideaHistoryKey}/${key}`)); } catch {}
    const cursor = Math.max(ideaCursors.get(key) ?? 0, Number.isSafeInteger(savedCursor) && savedCursor > 0 ? savedCursor : 0);
    const next = cursor === Number.MAX_SAFE_INTEGER ? 0 : cursor + 1;
    ideaCursors.set(key, next);
    try { window.localStorage.setItem(`${ideaHistoryKey}/${key}`, String(next)); } catch {}
    const idea = window.DramaIdeaVariants?.create(topic, angle, cursor) ?? inspiration(topic, angle);
    byId("idea-reference").hidden = true;
    setIdeaFields(idea);
    toast("新灵感已填入项目设定");
  }

  function startIdea(topic) {
    editingId = null;
    ideaForm.reset();
    byId("idea-reference").hidden = true;
    setButtonText(ideaSubmit, "创建项目");
    ideaTopic.value = topic?.id ?? topics[0]?.id ?? "";
    angleIndex = 0;
    renderAngles();
    updateIdeaRisk();
    showView("ideas");
    if (topic) fillInspiration(topic);
    byId("idea-title").focus({ preventScroll: true });
  }

  function editActiveProject() {
    const project = activeProject();
    if (!project) return;
    editingId = project.id;
    byId("idea-reference").hidden = true;
    setIdeaFields(project);
    setButtonText(ideaSubmit, "保存设定");
    showView("ideas");
    byId("idea-title").focus({ preventScroll: true });
  }

  function useRankingReference(event) {
    const entry = event.detail;
    if (!entry || typeof entry.title !== "string" || !entry.title.trim()) return;
    // Always enter the idea form first, then write the carried fields after reset.
    // This keeps the transfer visible even when the detail dialog is closed by the browser.
    startIdea();
    setIdeaFields({
      genre: typeof entry.genre === "string" ? entry.genre.slice(0, 72) : "",
      hook: typeof entry.hook === "string" ? entry.hook.slice(0, 2000) : "",
      audience: typeof entry.audience === "string" ? entry.audience.slice(0, 100) : "",
      format: typeof entry.format === "string" ? entry.format.slice(0, 72) : "",
    });
    byId("idea-reference-title").textContent = `参考《${entry.title.slice(0, 160)}》· 请填写新剧名`;
    const link = byId("idea-reference-link");
    link.hidden = true;
    link.removeAttribute("href");
    try {
      const url = new URL(entry.sourceUrl);
      if (url.protocol === "https:" && !url.username && !url.password) {
        link.href = url.href;
        link.hidden = false;
      }
    } catch {}
    byId("idea-reference").hidden = false;
    // Re-assert the target view after the dialog transition and focus the first carried field.
    showView("ideas");
    byId("idea-genre").focus({ preventScroll: true });
    toast("题材和剧情概述已自动填入创作设定");
  }

  function submitIdea(event) {
    event.preventDefault();
    const details = {};
    for (const [key, id] of Object.entries(fieldIds)) {
      details[key] = byId(id).value.trim();
    }

    for (const [key, label] of [["title", "剧名"], ["hook", "一句话故事"]]) {
      if (details[key]) continue;
      const input = byId(fieldIds[key]);
      input.setCustomValidity(`请填写${label}`);
      input.reportValidity();
      input.setCustomValidity("");
      return;
    }
    details.episodeCount = clampInteger(details.episodeCount, 1, 100, defaultCount);

    const existing = state.projects.find((project) => project.id === editingId);
    if (existing) {
      Object.assign(existing, details);
      existing.episodeNumber = Math.min(existing.episodeNumber, existing.episodeCount);
      state.activeId = existing.id;
      editingId = null;
      ideaForm.reset();
      setButtonText(ideaSubmit, "创建项目");
    } else {
      const project = {
        ...details,
        id: window.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(36).slice(2)}`,
        stages: stages.map(() => ""),
        stageIndex: 0,
        episodeNumber: 1,
        episodeDrafts: {},
      };
      state.projects.unshift(project);
      state.activeId = project.id;
      ideaForm.reset();
    }
    updateIdeaRisk();
    saveStorage();
    showView("studio");
    toast(existing ? "项目设定已更新" : "项目已创建");
  }

  function renderProjects() {
    const list = byId("project-nav");
    const focusedId = list.contains(document.activeElement) ? document.activeElement.dataset.projectId : null;
    const links = state.projects.map((project) => {
      const item = button("project-link", project.title);
      item.dataset.projectId = project.id;
      item.title = project.title;
      item.classList.toggle("is-active", project.id === state.activeId);
      if (project.id === state.activeId) item.setAttribute("aria-current", "true");
      item.addEventListener("click", () => {
        state.activeId = project.id;
        saveStorage();
        showView(currentView === "analysis" ? "analysis" : "studio");
      });
      return item;
    });
    list.replaceChildren(...links);
    if (focusedId) {
      links.find((link) => link.dataset.projectId === focusedId)?.focus({ preventScroll: true });
    }
  }

  function deleteActiveProject() {
    const project = activeProject();
    if (!project || !window.confirm(`确定删除「${project.title}」及其草稿？`)) return;
    state.projects = state.projects.filter((item) => item.id !== project.id);
    state.activeId = state.projects[0]?.id ?? null;
    if (editingId === project.id) {
      editingId = null;
      ideaForm.reset();
      setButtonText(ideaSubmit, "创建项目");
      updateIdeaRisk();
    }
    saveStorage();
    showView("studio");
    if (!state.activeId) byId("studio-empty").querySelector("[data-new-project]")?.focus();
    toast(canSave ? "项目已删除" : "项目已从当前会话移除");
  }

  function getCurrentText(project) {
    if (project.stageIndex !== scriptStage || project.episodeNumber === 1) {
      return project.stages[project.stageIndex];
    }
    return project.episodeDrafts[project.episodeNumber] ?? "";
  }

  function storeCurrentText(project, value) {
    if (project.stageIndex !== scriptStage || project.episodeNumber === 1) {
      project.stages[project.stageIndex] = value;
    } else if (value) {
      project.episodeDrafts[project.episodeNumber] = value;
    } else {
      delete project.episodeDrafts[project.episodeNumber];
    }
    saveStorage();
    renderEditorStatus(project);
  }

  function renderStageTabs(project, refocusStage = false) {
    const tabs = stages.map((stage, index) => {
      const tab = button("stage-tab");
      tab.append(node("span", "stage-number", String(index + 1)), node("span", "stage-name", stage.title));
      const selected = index === project.stageIndex;
      const complete = project.stages[index].trim().length > 0
        || (index === scriptStage && Object.values(project.episodeDrafts).some((text) => String(text).trim()));
      tab.classList.toggle("is-active", selected);
      tab.classList.toggle("is-complete", complete);
      if (selected) tab.setAttribute("aria-current", "step");
      if (complete) tab.setAttribute("aria-label", `第 ${index + 1} 步 ${stage.title}，已有草稿`);
      tab.addEventListener("click", () => selectStage(project, index, true));
      return tab;
    });
    byId("stage-tabs").replaceChildren(...tabs);
    if (refocusStage) tabs[project.stageIndex].focus();
  }

  function renderEditorStatus(project) {
    const hasText = Boolean(getCurrentText(project).trim());
    const saveStatus = byId("save-status");
    const message = canSave
      ? hasText ? "已保存到当前浏览器" : "草稿自动保存"
      : "浏览器存储不可用 · 当前会话有效";
    if (saveStatus.textContent !== message) saveStatus.textContent = message;
    const generateLabel = hasText ? "重新生成草稿" : "生成草稿";
    if (stageGenerate.textContent.trim() !== generateLabel) setButtonText(stageGenerate, generateLabel);
    stageCopy.disabled = !hasText;
    const polish = byId("stage-polish");
    if (polish) {
      polish.hidden = project.stageIndex !== scriptStage;
      polish.disabled = !hasText;
    }
    const provider = window.DramaProviders.active();
    stageAI.title = provider
      ? `将项目设定和相关草稿发送至「${provider.name}」的 ${provider.model}`
      : "配置模型服务后，使用当前项目资料生成草稿";
  }

  function renderStage(project) {
    const stage = stages[project.stageIndex];
    const scriptSelected = project.stageIndex === scriptStage;
    byId("stage-title").textContent = stage.title;
    byId("stage-hint").textContent = stage.hint;
    editor.placeholder = stage.placeholder;
    editor.value = getCurrentText(project);
    byId("episode-picker-wrap").hidden = !scriptSelected;
    if (scriptSelected) {
      episodePicker.replaceChildren(...Array.from({ length: project.episodeCount }, (_, index) => {
        const number = index + 1;
        const option = node("option", "", `第 ${number} 集`);
        option.value = String(number);
        return option;
      }));
      episodePicker.value = String(project.episodeNumber);
    }
    byId("stage-next").textContent = scriptSelected ? "查看爆款分析" : "下一步";
    renderEditorStatus(project);
  }

  function selectStage(project, index, refocusStage = false) {
    if (index !== project.stageIndex) draftRequest?.abort();
    project.stageIndex = index;
    saveStorage();
    renderStageTabs(project, refocusStage);
    renderStage(project);
  }

  function renderStudio() {
    const project = activeProject();
    byId("studio-empty").hidden = Boolean(project);
    byId("studio-project").hidden = !project;
    if (!project) return;

    byId("project-title").textContent = project.title;
    byId("project-info").textContent = [
      project.genre, project.format, project.audience, `计划 ${project.episodeCount} 集`,
    ].filter(Boolean).join(" · ");
    renderStageTabs(project);
    renderStage(project);
  }

  function assessActive(project, market) {
    const scripts = { ...project.episodeDrafts, 1: project.stages[scriptStage] };
    const selectedEpisode = [project.episodeNumber, ...Object.keys(scripts).map(Number)]
      .find((episode) => scripts[episode]?.trim());
    const stageTexts = project.stages.slice();
    stageTexts[scriptStage] = scripts[selectedEpisode] ?? "";
    const scriptReview = window.DramaScriptReview;
    const report = scriptReview.screenplayCues(stageTexts[scriptStage])
      ? scriptReview.assess(stageTexts[scriptStage])
      : assess({ ...project, stages: stageTexts });
    return { ...editorTools.marketReport(report, market), episode: selectedEpisode };
  }

  function analysisMarketKey() {
    return analysisSource === "upload" ? "upload" : activeProject()?.id ?? "unselected";
  }

  function currentMarket() {
    return analysisMarkets.get(analysisMarketKey()) ?? "";
  }

  function renderAnalysis() {
    for (const control of document.querySelectorAll("[data-analysis-source]")) {
      const selected = control.dataset.analysisSource === analysisSource;
      control.classList.toggle("is-active", selected);
      control.setAttribute("aria-pressed", String(selected));
    }
    const isUpload = analysisSource === "upload";
    const market = currentMarket();
    const profile = editorTools.profile(market);
    analysisMarket.value = market;
    byId("analysis-market-help").textContent = profile?.focus ?? "选择国内剧或海外剧后开始分析。";
    const material = analysisMaterial();
    byId("upload-panel").hidden = !isUpload;
    byId("analysis-empty").hidden = isUpload || Boolean(activeProject());
    byId("analysis-result").hidden = !material;
    if (!material) return;

    const { report, title, basis } = material;
    byId("analysis-title").textContent = title;
    byId("analysis-back").hidden = isUpload;
    byId("analysis-title").parentElement.querySelector("p").textContent = `${profile.label} · 规则评分 · 满分 100 · ${basis}`;
    byId("analysis-score").textContent = report.score;
    byId("analysis-level").textContent = report.level;
    byId("analysis-dimensions").replaceChildren(...report.dimensions.map((dimension) => {
      const section = node("div", "dimension");
      const heading = node("div", "dimension-heading");
      const name = node("h3", "", dimension.name);
      const score = node("span", "", `${dimension.score} / ${dimension.max}`);
      const bar = node("progress");
      bar.max = dimension.max;
      bar.value = dimension.score;
      bar.setAttribute("aria-label", dimension.name);
      heading.append(name, score);
      section.append(heading, bar, node("p", "dimension-detail", dimension.detail));
      return section;
    }));
    byId("analysis-strengths").replaceChildren(...(report.strengths.length
      ? report.strengths
      : ["积累更多草稿后可识别亮点。"]
    ).map((text) => node("li", "", text)));
    byId("analysis-suggestions").replaceChildren(...report.suggestions.map((text) => node("li", "", text)));
    renderAIReview(material);
  }

  function analysisMaterial() {
    const market = currentMarket();
    if (!editorTools.profile(market)) return null;
    if (analysisSource === "upload") {
      if (!imported) return null;
      if (imported.market !== market) {
        const base = window.DramaScriptReview.assess(imported.text);
        imported = { ...imported, market, report: editorTools.marketReport(base, market) };
      }
      return imported;
    }
    const project = activeProject();
    if (!project) return null;
    const report = assessActive(project, market);
    const text = report.episode === 1 ? project.stages[scriptStage] : (project.episodeDrafts[report.episode] ?? "");
    const context = [project.genre, project.format, project.audience, project.hook]
      .filter(Boolean).concat(project.stages.slice(0, 3).map((value) => value.trim().slice(0, 1200)).filter(Boolean))
      .join("\n");
    return {
      id: project.id, mode: "project", title: project.title, text, context, report, market,
      basis: report.episode ? `正文第 ${report.episode} 集` : "正文待编写",
    };
  }

  function sameMaterial(first, second) {
    return first && second && first.mode === second.mode && first.id === second.id
      && first.title === second.title && first.text === second.text && first.context === second.context
      && first.basis === second.basis && first.market === second.market;
  }

  function setAnalysisSource(source) {
    if (source !== analysisSource) {
      analysisSource = source;
      if (reviewRequest?.busy) {
        reviewRequest.controller.abort();
        reviewRequest = null;
      }
    }
    renderAnalysis();
  }

  function evaluateUpload(focusMarket = false) {
    const text = uploadText.value.trim();
    if (!text) {
      uploadStatus.textContent = "请先选择文件或粘贴剧本正文。";
      return;
    }
    if (text.length > 300000) {
      uploadStatus.textContent = "正文超过 30 万字，请拆成数份后分析。";
      return;
    }
    imported = {
      mode: "upload", title: uploadName.value.trim() || "未命名剧本",
      text, context: "", basis: "上传或粘贴的正文",
    };
    if (currentView === "analysis" && analysisSource === "upload") renderAnalysis();
    if (!currentMarket() && focusMarket) analysisMarket.focus();
  }

  async function readScriptFile() {
    const file = scriptFile.files?.[0];
    if (!file) return;
    const requestId = ++fileReadId;
    uploadStatus.textContent = "正在读取剧本…";
    try {
      const { title, text, format } = await window.DramaImport.read(file);
      if (requestId !== fileReadId) return;
      uploadName.value = title.slice(0, 160);
      uploadText.value = text;
      uploadStatus.textContent = `已读取 ${format} · ${text.length.toLocaleString("zh-CN")} 字符`;
      evaluateUpload();
    } catch (error) {
      if (requestId === fileReadId) uploadStatus.textContent = error.message || "无法读取这个剧本。";
    } finally {
      if (requestId === fileReadId) scriptFile.value = "";
    }
  }

  function resetUploadReport() {
    fileReadId += 1;
    scriptFile.value = "";
    imported = null;
    uploadStatus.textContent = "";
    if (reviewRequest?.material.mode === "upload" && reviewRequest.busy) {
      reviewRequest.controller.abort();
      reviewRequest = null;
    }
    renderAnalysis();
  }

  function renderAIReview(material) {
    const provider = window.DramaProviders.active();
    const result = sameMaterial(material, reviewRequest?.material) ? reviewRequest : null;
    byId("analysis-ai-info").textContent = provider
      ? `运行时会将待评内容发送至「${provider.name}」的 ${provider.model}。`
      : "配置模型服务后可用。运行时会将待评内容发送给所选服务商。";
    byId("analysis-ai-status").textContent = result?.status ?? "";
    byId("analysis-ai-result").hidden = !result?.text;
    byId("analysis-ai-content").textContent = result?.text ?? "";
    reviewAI.disabled = !material.text || !material.market;
    setButtonText(reviewAI, result?.busy ? "取消 AI 分析" : "运行 AI 分析");
  }

  async function runAIReview() {
    const material = analysisMaterial();
    if (!material?.text) return;
    if (reviewRequest?.busy) {
      if (sameMaterial(material, reviewRequest.material)) {
        reviewRequest.controller.abort();
        return;
      }
      reviewRequest.controller.abort();
    }
    const provider = window.DramaProviders.active();
    if (!(provider?.ready ?? provider?.hasKey)) {
      window.DramaProviders.open();
      return;
    }
    const prompt = window.DramaScriptReview.prompt(material);
    if (prompt.length > 120000) {
      byId("analysis-ai-status").textContent = "正文超出单次 AI 分析的长度，请拆分到较短的剧本段落后重试。";
      return;
    }
    const request = {
      material, controller: new AbortController(), busy: true,
      status: `${provider.name} 正在分析剧本…`,
    };
    reviewRequest = request;
    renderAIReview(material);
    try {
      request.text = await window.DramaProviders.complete(prompt, { signal: request.controller.signal, maxTokens: 3500 });
      request.status = `分析完成 · ${provider.name} · ${provider.model}`;
    } catch (error) {
      request.status = request.controller.signal.aborted ? "已取消 AI 分析。" : error.message;
    } finally {
      request.busy = false;
      if (reviewRequest === request && currentView === "analysis") renderAnalysis();
    }
  }

  async function generateWithAI() {
    if (draftRequest) {
      draftRequest.abort();
      return;
    }
    const project = activeProject();
    if (!project) return;
    const provider = window.DramaProviders.active();
    if (!(provider?.ready ?? provider?.hasKey)) {
      window.DramaProviders.open();
      return;
    }
    const { stageIndex, episodeNumber } = project;
    const originalText = getCurrentText(project);
    const prompt = window.DramaPrompts.stage(project, stageIndex, episodeNumber);
    if (prompt.length > 120000) {
      toast("项目资料超出单次请求长度，请精简当前草稿或前序材料。");
      return;
    }
    if (originalText.trim() && !window.confirm("生成成功后会替换当前草稿。继续生成？")) return;
    const controller = new AbortController();
    draftRequest = controller;
    setButtonText(stageAI, "取消生成");
    toast(`正在请求 ${provider.name} 生成草稿…`);
    try {
      const text = await window.DramaProviders.complete(prompt, { signal: controller.signal, maxTokens: stageIndex === 3 ? 8192 : 4000 });
      if (controller.signal.aborted) return;
      if (currentView !== "studio" || activeProject() !== project || project.stageIndex !== stageIndex
        || (stageIndex === scriptStage && project.episodeNumber !== episodeNumber) || getCurrentText(project) !== originalText) {
        toast("创作内容在生成时发生变化，请在当前阶段重新生成。");
        return;
      }
      editor.value = text;
      storeCurrentText(project, text);
      renderStageTabs(project);
      toast("AI 草稿已写入，可继续编辑");
    } catch (error) {
      toast(controller.signal.aborted ? "已取消 AI 生成。" : error.message);
    } finally {
      draftRequest = null;
      setButtonText(stageAI, "用 AI 生成");
    }
  }

  async function copyText(value, label, container, field) {
    const control = document.activeElement;
    container.querySelector(".prompt-fallback")?.remove();
    let copied = false;
    try {
      await navigator.clipboard.writeText(value);
      copied = true;
    } catch {
      let fallback;
      if (!field) {
        fallback = node("label", "field prompt-fallback", "提示词");
        field = node("textarea");
        field.rows = 6;
        field.readOnly = true;
        field.value = value;
        fallback.append(field);
        container.append(fallback);
      }
      field.focus({ preventScroll: !fallback });
      field.select();
      try {
        copied = Boolean(document.execCommand?.("copy"));
      } catch {
        copied = false;
      }
      if (copied && fallback) {
        fallback.remove();
        control?.focus({ preventScroll: true });
      }
    }

    const message = copied ? `${label}已复制` : `${label}已选中，可手动复制`;
    if (container.id === "dialogue-dialog") {
      byId("dialogue-status").textContent = message;
    } else if (container === methodDialog || methodDialog.contains(container)) {
      let status = container.querySelector(".copy-status");
      if (!status) {
        status = node("p", "muted-text copy-status");
        status.setAttribute("role", "status");
        container.append(status);
      }
      status.textContent = message;
    } else {
      toast(message);
    }
  }

  function copyCurrentStage() {
    if (editor.value.trim()) copyText(editor.value, "当前草稿", editor.closest(".editor"), editor);
  }

  function configureTrendPrompt(form) {
    if (!form || !window.DramaPrompts) return;
    const start = byId("trend-start");
    const end = byId("trend-end");
    const goal = byId("trend-goal");
    const range = byId("trend-range");
    const previewField = byId("trend-preview-field");
    const preview = byId("trend-preview");
    const copy = byId("trend-copy");
    const viewRankings = byId("trend-open-rankings");
    const copyStatus = form.querySelector(".copy-status");
    const today = new Intl.DateTimeFormat("en-CA", {
      timeZone: "Asia/Shanghai", year: "numeric", month: "2-digit", day: "2-digit",
    }).formatToParts(new Date());
    const year = Number(today.find((part) => part.type === "year").value);
    const month = Number(today.find((part) => part.type === "month").value);
    const currentDay = today.find((part) => part.type === "day").value;
    const currentDate = `${year}-${String(month).padStart(2, "0")}-${currentDay}`;
    start.value = new Date(Date.UTC(year, month - 3, 1)).toISOString().slice(0, 10);
    end.value = new Date(Date.UTC(year, month - 1, 0)).toISOString().slice(0, 10);

    function updatePreview() {
      const startValid = Number.isFinite(start.valueAsNumber);
      const endValid = Number.isFinite(end.valueAsNumber);
      const backwards = startValid && endValid && start.valueAsNumber > end.valueAsNumber;
      const error = !startValid || !endValid
        ? "请选择完整的开始日期和结束日期。"
        : backwards ? "结束日期须等于或晚于开始日期。" : "";
      start.setAttribute("aria-invalid", String(!startValid));
      end.setAttribute("aria-invalid", String(!endValid || backwards));
      end.setCustomValidity(backwards ? error : "");
      range.textContent = error || `调研区间 ${start.value} 至 ${end.value}`;
      copy.disabled = Boolean(error);
      const outsideBoard = end.value < "1900-01-01" || end.value > currentDate;
      viewRankings.disabled = Boolean(error) || outsideBoard;
      viewRankings.title = outsideBoard && !error ? "月榜可查看 1900 年起至今天的日期。" : "";
      previewField.hidden = Boolean(error);
      const prompt = error ? "" : window.DramaPrompts.trend(start.value, end.value, goal.value);
      if (preview.value !== prompt) {
        preview.value = prompt;
        preview.scrollTop = 0;
        copyStatus.textContent = "";
      }
      return !error;
    }

    for (const field of [start, end, goal]) {
      field.addEventListener("input", updatePreview);
      field.addEventListener("change", updatePreview);
    }
    form.addEventListener("submit", (event) => {
      event.preventDefault();
      if (updatePreview()) copyText(preview.value, "调研提示词", form, preview);
    });
    viewRankings.addEventListener("click", () => {
      if (!updatePreview() || viewRankings.disabled) return;
      document.dispatchEvent(new CustomEvent("drama-ranking-date", { detail: { date: end.value } }));
      methodDialog.close();
      showView("rankings");
    });
    updatePreview();
  }

  function exportMarkdown(project) {
    const separator = "\n\n";
    const scriptTexts = Object.entries({ ...project.episodeDrafts, 1: project.stages[scriptStage] })
      .filter(([episode, text]) => Number(episode) >= 1 && typeof text === "string" && text.trim())
      .sort(([first], [second]) => Number(first) - Number(second))
      .map(([episode, text]) => `### 第 ${episode} 集${separator}${text.trim()}`);
    const metadata = [
      ["题材", project.genre],
      ["制作形式", project.format],
      ["目标受众", project.audience],
      ["计划集数", String(project.episodeCount)],
    ]
      .filter(([, value]) => value)
      .map(([label, value]) => `- **${label}** ${value}`)
      .join("\n");
    const sections = stages.map(({ title }, index) => {
      const text = index === scriptStage ? scriptTexts.join(separator) : project.stages[index].trim();
      return `## ${title}${separator}${text || "（待编写）"}`;
    });
    const assessment = [];
    const market = analysisMarkets.get(project.id);
    const profile = editorTools.profile(market);
    if (profile) {
      const report = assessActive(project, market);
      const dimensions = report.dimensions
        .map(({ name, score, max, detail }) => `- **${name}** ${score}/${max} · ${detail}`)
        .join("\n");
      const strengths = report.strengths.map((item) => `- ${item}`).join("\n");
      const suggestions = report.suggestions.map((item) => `- ${item}`).join("\n");
      assessment.push(
        "## 爆款潜力分析",
        `${profile.label} · 编辑评分 **${report.score}/100** · ${report.level}${report.episode ? ` · 正文第 ${report.episode} 集` : ""}`,
        dimensions,
      );
      if (strengths) assessment.push(`### 可保留的亮点${separator}${strengths}`);
      if (suggestions) assessment.push(`### 修改建议${separator}${suggestions}`);
    }
    const markdown = [`# ${project.title}`, metadata, "## 一句话故事", project.hook, ...sections, ...assessment]
      .join(separator) + "\n";
    const blob = new Blob([markdown], { type: "text/markdown;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const download = node("a");
    const safeTitle = project.title.replace(/[<>:"/\\|?*\u0000-\u001f]/g, "_").replace(/[ .]+$/, "");
    download.href = url;
    download.download = `${safeTitle || "短剧项目"}.md`;
    download.hidden = true;
    document.body.append(download);
    download.click();
    download.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    toast("项目已导出为 Markdown");
  }

  function renderMethod() {
    const content = methodology.map(({ title, body }) => {
      const section = node("section", "method-section");
      section.append(node("h3", "", title), node("p", "", body));
      return section;
    });
    const sourceSection = node("section", "method-section");
    const list = node("ul", "method-sources");
    for (const { name, scope, note } of sources) {
      const item = node("li");
      item.append(node("strong", "", name), node("p", "", [scope, note].filter(Boolean).join("。")));
      list.append(item);
    }
    sourceSection.append(node("h3", "", "可核验的数据来源"), list);
    byId("method-content").replaceChildren(...content, sourceSection);
  }

  for (const topic of topics) {
    const option = node("option", "", topic.title);
    option.value = topic.id;
    ideaTopic.append(option);
  }
  ideaTopic.addEventListener("change", updateIdeaRisk);
  byId("idea-refresh").addEventListener("click", () => {
    const topic = topics.find((item) => item.id === ideaTopic.value);
    if (topic) fillInspiration(topic);
  });
  ideaForm.addEventListener("submit", submitIdea);
  byId("project-edit")?.addEventListener("click", editActiveProject);
  byId("project-delete").addEventListener("click", deleteActiveProject);

  editor.addEventListener("input", () => {
    const project = activeProject();
    if (!project) return;
    const hadText = Boolean(getCurrentText(project).trim());
    storeCurrentText(project, editor.value);
    if (hadText !== Boolean(editor.value.trim())) renderStageTabs(project);
  });
  episodePicker.addEventListener("change", () => {
    const project = activeProject();
    if (!project) return;
    draftRequest?.abort();
    project.episodeNumber = Number(episodePicker.value);
    editor.value = getCurrentText(project);
    saveStorage();
    renderEditorStatus(project);
  });
  stageGenerate.addEventListener("click", () => {
    const project = activeProject();
    if (!project) return;
    if (getCurrentText(project).trim() && !window.confirm("重新生成会替换这份草稿。继续生成？")) return;
    const draft = generate(project, project.stageIndex, project.episodeNumber);
    editor.value = draft;
    storeCurrentText(project, draft);
    renderStageTabs(project);
    toast("草稿已生成，可继续修改");
  });
  stageAI.addEventListener("click", generateWithAI);
  stageCopy.addEventListener("click", copyCurrentStage);
  byId("stage-prompt")?.addEventListener("click", () => {
    const project = activeProject();
    if (!project || !window.DramaPrompts) return;
    const prompt = window.DramaPrompts.stage(project, project.stageIndex, project.episodeNumber);
    copyText(prompt, "AI 提示词", editor.closest(".editor"));
  });
  configureTrendPrompt(byId("trend-form"));
  document.addEventListener("drama-use-ranking", useRankingReference);
  byId("stage-next").addEventListener("click", () => {
    const project = activeProject();
    if (!project) return;
    if (project.stageIndex !== scriptStage) {
      selectStage(project, project.stageIndex + 1);
      return;
    }
    analysisSource = "project";
    showView("analysis");
  });

  scriptFile.accept = window.DramaImport.supported;
  byId("upload-formats").textContent = "支持 TXT、Markdown、DOCX，单文件不超过 8 MB。也可以粘贴正文。";
  scriptFile.addEventListener("change", readScriptFile);
  uploadName.addEventListener("input", resetUploadReport);
  uploadText.addEventListener("input", resetUploadReport);
  byId("upload-form").addEventListener("submit", (event) => {
    event.preventDefault();
    evaluateUpload(true);
  });
  byId("upload-clear").addEventListener("click", () => {
    byId("upload-form").reset();
    resetUploadReport();
    uploadText.focus();
  });
  reviewAI.addEventListener("click", runAIReview);
  byId("analysis-ai-copy").addEventListener("click", () => {
    if (reviewRequest?.text && sameMaterial(analysisMaterial(), reviewRequest.material)) {
      copyText(reviewRequest.text, "AI 分析", reviewAI.closest(".ai-review"));
    }
  });
  analysisMarket.addEventListener("change", () => {
    analysisMarkets.set(analysisMarketKey(), analysisMarket.value);
    if (reviewRequest?.busy) reviewRequest.controller.abort();
    reviewRequest = null;
    renderAnalysis();
  });
  editorTools.bindDialogueEditor({
    snapshot: () => {
      const project = activeProject();
      if (!project || project.stageIndex !== scriptStage || !editor.value.trim()) return null;
      const original = editor.value;
      const start = editor.selectionStart;
      const end = editor.selectionEnd;
      const source = original.slice(start, end);
      const selected = source.trim() ? { start, end } : null;
      return { project, episode: project.episodeNumber, original, selected, source: selected ? source : original };
    },
    apply: ({ project: captured, episode, original, selected }, text) => {
      const project = activeProject();
      if (!project || currentView !== "studio" || project.id !== captured.id || project.stageIndex !== scriptStage
        || project.episodeNumber !== episode || getCurrentText(project) !== original || editor.value !== original) return false;
      editor.value = selected ? original.slice(0, selected.start) + text + original.slice(selected.end) : text;
      storeCurrentText(project, editor.value);
      renderStageTabs(project);
      toast("已应用台词修改");
      return true;
    },
    copyText, setButtonText,
  });
  document.addEventListener("drama-provider-change", () => {
    const project = activeProject();
    if (currentView === "studio" && project) renderEditorStatus(project);
    if (currentView === "analysis") renderAnalysis();
  });

  document.addEventListener("click", (event) => {
    const control = event.target.closest("button");
    if (!control) return;
    if (control.hasAttribute("data-new-project")) {
      startIdea();
    } else if (control.dataset.analysisSource) {
      setAnalysisSource(control.dataset.analysisSource);
    } else if (control.dataset.view) {
      showView(control.dataset.view);
    } else if (control.hasAttribute("data-method")) {
      if (!methodDialog.open) methodDialog.showModal();
    } else if (control.hasAttribute("data-close-method")) {
      methodDialog.close();
    } else if (control.hasAttribute("data-export")) {
      const project = activeProject();
      if (project) exportMarkdown(project);
    }
  });

  window.addEventListener("storage", (event) => {
    if (event.key !== storeKey && event.key !== null) return;
    const preferredId = state.activeId;
    state = readStorage();
    if (state.projects.some((project) => project.id === preferredId)) {
      state.activeId = preferredId;
    }
    showView(currentView);
  });

  renderTopics();
  renderAngles();
  updateIdeaRisk();
  renderMethod();
  showView(location.hash === "#rankings" ? "rankings" : "topics");
})();

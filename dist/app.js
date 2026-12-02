(() => {
  "use strict";

  const { topics, sources, methodology, inspiration, angles } = window.DramaTopics;
  const { stages, generate, assess } = window.DramaWriting;
  const byId = (id) => document.getElementById(id);
  const storeKey = "muqi-short-drama-projects-v1";
  const defaultCount = 12;
  const scriptStage = stages.length - 1;
  const views = {
    topics: "选题发现",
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
  const stageCopy = byId("stage-copy");
  const methodDialog = byId("method-dialog");
  let canSave = true;
  let state = readStorage();
  let currentView = "topics";
  let filterIndex = 0;
  let angleIndex = 0;
  let editingId = null;
  let toastTimer;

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
    setIdeaFields(inspiration(topic, angles[angleIndex]));
    toast("灵感已填入项目设定");
  }

  function startIdea(topic) {
    editingId = null;
    ideaForm.reset();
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
    setIdeaFields(project);
    setButtonText(ideaSubmit, "保存设定");
    showView("ideas");
    byId("idea-title").focus({ preventScroll: true });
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

  function assessActive(project) {
    const scripts = { ...project.episodeDrafts, 1: project.stages[scriptStage] };
    const selectedEpisode = [project.episodeNumber, ...Object.keys(scripts).map(Number)]
      .find((episode) => scripts[episode]?.trim());
    const stageTexts = project.stages.slice();
    stageTexts[scriptStage] = scripts[selectedEpisode] ?? "";
    return { ...assess({ ...project, stages: stageTexts }), episode: selectedEpisode };
  }

  function renderAnalysis() {
    const project = activeProject();
    byId("analysis-empty").hidden = Boolean(project);
    byId("analysis-result").hidden = !project;
    if (!project) return;

    const report = assessActive(project);
    byId("analysis-title").textContent = project.title;
    const basis = report.episode ? `正文第 ${report.episode} 集` : "正文待编写";
    byId("analysis-title").parentElement.querySelector("p").textContent = `编辑评估 · 满分 100 · ${basis}`;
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
    if (container === methodDialog || methodDialog.contains(container)) {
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
    const now = new Date();
    const localDate = (date) => [
      date.getFullYear(),
      String(date.getMonth() + 1).padStart(2, "0"),
      String(date.getDate()).padStart(2, "0"),
    ].join("-");
    start.value = localDate(new Date(now.getFullYear(), now.getMonth() - 2, 1));
    end.value = localDate(new Date(now.getFullYear(), now.getMonth(), 0));
    for (const field of [start, end]) {
      field.addEventListener("input", () => end.setCustomValidity(""));
    }
    form.addEventListener("submit", (event) => {
      event.preventDefault();
      if (start.value > end.value) {
        end.setCustomValidity("结束日期须等于或晚于开始日期");
        end.reportValidity();
        return;
      }
      copyText(window.DramaPrompts.trend(start.value, end.value, goal.value), "调研提示词", form);
    });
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
    const report = assessActive(project);
    const dimensions = report.dimensions
      .map(({ name, score, max, detail }) => `- **${name}** ${score}/${max} · ${detail}`)
      .join("\n");
    const strengths = report.strengths.map((item) => `- ${item}`).join("\n");
    const suggestions = report.suggestions.map((item) => `- ${item}`).join("\n");
    const assessment = [
      "## 爆款潜力分析",
      `编辑评分 **${report.score}/100** · ${report.level}${report.episode ? ` · 正文第 ${report.episode} 集` : ""}`,
      dimensions,
    ];
    if (strengths) assessment.push(`### 可保留的亮点${separator}${strengths}`);
    if (suggestions) assessment.push(`### 修改建议${separator}${suggestions}`);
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
  stageCopy.addEventListener("click", copyCurrentStage);
  byId("stage-prompt")?.addEventListener("click", () => {
    const project = activeProject();
    if (!project || !window.DramaPrompts) return;
    const prompt = window.DramaPrompts.stage(project, project.stageIndex, project.episodeNumber);
    copyText(prompt, "AI 提示词", editor.closest(".editor"));
  });
  configureTrendPrompt(byId("trend-form"));
  byId("stage-next").addEventListener("click", () => {
    const project = activeProject();
    if (!project) return;
    if (project.stageIndex === scriptStage) showView("analysis");
    else selectStage(project, project.stageIndex + 1);
  });

  document.addEventListener("click", (event) => {
    const control = event.target.closest("button");
    if (!control) return;
    if (control.hasAttribute("data-new-project")) {
      startIdea();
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
  showView("topics");
})();

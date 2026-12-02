(function () {
  "use strict";

  const stages = ["构思题材", "剧情大纲", "人物小传", "分集集纲", "剧本正文"];
  const scriptStage = stages.length - 1;

  function clean(value) {
    return typeof value === "string" ? value.trim() : "";
  }

  function episodeDraft(project, number) {
    const draft = number === 1 ? project.stages?.[scriptStage] : project.episodeDrafts?.[number];
    return clean(draft);
  }

  function labeledDraft(label, text) {
    return [`### ${label}`, text].join("\n");
  }

  function stage(project, stageIndex, episodeNumber) {
    const index = Number(stageIndex);
    if (!stages[index]) return "";
    const rawCount = Math.trunc(Number(project.episodeCount));
    const count = rawCount > 0 ? rawCount : 12;
    const rawEpisode = Math.trunc(Number(episodeNumber ?? project.episodeNumber));
    const episode = rawEpisode > 0 ? rawEpisode : 1;
    const requirements = [
      "给出一句话故事、目标受众和情绪承诺、主角的目标与失败代价、冲突的持续来源、首集开场画面、每集可复用的追更机制和 AI 制作约束。用具体角色、道具或行动承载设定。",
      "按建置、升级、中段转折、高潮、结局组织故事。写出每一阶段的主动行动、相应后果和推动下一阶段的因果关系。确认中段转折如何改变主角的选择，尾声如何回收开场承诺。",
      "为主角、主要对手和关键关系角色分别写姓名、身份、可见特征、外在目标、内在需求、底线、关键关系、说话特点及人物弧光。给主要人物各一句能体现性格的台词，用少量稳定特征帮助 AI 保持角色一致。",
      `列出第 1 集到第 ${count} 集，每集单独占一行，依次写集名、开场承接、核心行动、情绪回报和结尾悬念。每集交付一个推进，尾集把悬念改为主线回收。参考已存大纲和人设安排阶段转折。`,
      `只写第 ${episode} 集正文。按集名和场次组织，标明内外景、地点、时间和人物。开场用可见动作抓住注意力。动作写成镜头可呈现的行为，台词短而有目的，每场都推进目标或关系。开头承接前情，本集要兑现该集集纲的承诺，结尾留下集纲约定的悬念或完成主线回收。按已有时长约束安排场次，并优先复用已定场景、道具与角色素材。`
    ];

    const fields = [
      ["剧名", clean(project.title)], ["题材", clean(project.genre)],
      ["呈现形式", clean(project.format)], ["受众", clean(project.audience)],
      ["核心灵感", clean(project.hook)], ["计划集数", String(count)]
    ];
    const profile = fields.map(([label, value]) => `- ${label}　${value || "待补充"}`).join("\n");
    const current = index === scriptStage ? episodeDraft(project, episode) : clean(project.stages?.[index]);
    const otherDrafts = stages.slice(0, scriptStage).flatMap((name, otherIndex) => {
      const text = clean(project.stages?.[otherIndex]);
      return otherIndex === index || !text ? [] : [labeledDraft(name, text)];
    });

    if (index === scriptStage) {
      for (const number of [episode - 1, episode + 1]) {
        if (number < 1 || number > count) continue;
        const text = episodeDraft(project, number);
        if (text) otherDrafts.push(labeledDraft(`第 ${number} 集正文，供衔接参考`, text));
      }
    }

    return [
      `你是一名擅长竖屏 AI 短剧的编剧。请为这个项目完成「${stages[index]}」阶段${index === scriptStage ? `的第 ${episode} 集` : ""}。`,
      ["## 项目资料", profile].join("\n"),
      [
        "## 本次任务",
        requirements[index],
        "延续已存资料中的人物姓名、关系、动机、世界规则和已发生的事件。资料冲突时优先按项目设定和前序定稿处理，并简短标明会影响连续性的改动。缺失信息可在合理范围内补写，关键假设在末尾列出。",
        current ? "依据当前草稿完成修订，保留仍然成立的角色行动、伏笔和关键信息。" : "根据现有设定起草内容。",
        "用中文 Markdown 输出本阶段可直接粘贴回工作台的成稿。"
      ].join("\n"),
      current ? labeledDraft("当前草稿", current) : "",
      otherDrafts.length ? ["## 已存创作资料", ...otherDrafts].join("\n\n") : ""
    ].filter(Boolean).join("\n\n");
  }

  function trend(start, end, goal) {
    const from = clean(start);
    const through = clean(end);
    let dateRange = "最近两个完整自然月";
    if (from && through) dateRange = `${from} 至 ${through}`;
    else if (from) dateRange = `自 ${from} 起至检索日`;
    else if (through) dateRange = `截至 ${through}，向前约两个月`;

    return [
      "你是一名短视频行业研究员。请先核验数据，再给出适合创作者试拍的 AI 短片与 AI 短剧选题。",
      `主平台为抖音，红果短剧作为独立观察渠道。统计区间为${dateRange}。上期尾段的引爆案例另注明日期和补充观察身份。创作目标为${clean(goal) || "低成本验证题材，并判断其连载和涨粉潜力"}。`,
      [
        "## 采集与核验",
        "- 检索飞瓜、新榜的 AI 原生影像或 AI 短剧账号榜，每月尽量取得涨粉前 30，补查日榜、周榜和平台内作品。单独检索红果官方热榜和 DataEye 红果 AI 剧、抖音原生剧月榜。",
        "- 先记录账号、作品、平台、发布日期、统计区间、原指标、数值和来源链接，再观看代表作后归类。核对两个月涨粉榜前 20 是否都有记录，说明排除、缺榜或付费访问限制。对头部案例寻找两条独立来源，单一来源明确标注。",
        "- 分别检索女性向偶像剧、男性向偶像剧、男频漫剧、规则怪谈、古风志怪、科幻末日、现实仿真人、萌宠、儿童启蒙和 AI 恋综等，不同受众或叙事机制分别看。",
        "- 红果热度、峰值热度、抖音播放增量、点赞、涨粉和分账分别注明口径与日期。营销号盘点用于发现候选作品，数值回到原榜或官方战报核验。无法查询、核实或取得同口径比较时，注明「待核」及原因。遇到月榜缺失，标出最近一期真实榜单和实时官方榜各自的日期。"
      ].join("\n"),
      [
        "## 交付",
        "1. 总结资料覆盖与缺口，并用简洁对照表比较已核选题。每行给出题材、核心受众、代表作品或账号、指标口径和日期、来源链接、值得验证的追更机制。",
        "2. 给出 3–5 个可试拍选题。每个写一句原创故事钩子、首集画面或冲突、连载机制、制作门槛、最小样片验证方法和取舍理由。按创作目标排优先级，并指出哪些判断仍是待验证的创作假设。",
        "3. 在末尾列出检索截至日期、涨粉榜前 20 的实际覆盖情况和关键证据缺口。若无法联网或无法访问榜单，清楚交代限制，给出待核的检索清单，只把创作方向作为假设交付。"
      ].join("\n")
    ].join("\n\n");
  }

  window.DramaPrompts = { stage, trend };
})();

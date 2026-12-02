(() => {
  "use strict";

  const eraTags = [
    ["现代", /^(?:现代|当代|现代都市|都市现代|现代背景|都市日常|contemporary|modern|present day)$/i],
    ["年代", /^(?:年代|年代剧|年代文|八零|九零|年代背景|period drama)$/i],
    ["古代", /^(?:古代|古装|古风|古代背景|古装历史|historical|ancient)$/i],
    ["民国", /^(?:民国|民国剧|民国背景)$/i],
    ["未来", /^(?:未来|未来世界|未来背景|futuristic|future)$/i],
  ];
  const audienceLabels = {
    female: /^(?:女频|女性向|女频向|female[- ]targeted)$/i,
    male: /^(?:男频|男性向|男频向|male[- ]targeted)$/i,
  };
  const percentFormatter = new Intl.NumberFormat("zh-CN", { style: "percent", maximumFractionDigits: 1 });

  function element(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  }

  function titleKey(item) {
    return (item.originalTitle || item.title || "").normalize("NFKC").toLowerCase()
      .replace(/[^\p{L}\p{N}]/gu, "");
  }

  function entryTags(item) {
    return Array.isArray(item.tags) ? item.tags.filter((value) => typeof value === "string" && value.trim()) : [];
  }

  function byFrequency(counts) {
    return Array.from(counts.entries())
      .sort(([left, a], [right, b]) => b - a || left.localeCompare(right, "zh-CN"));
  }

  function increment(counts, key) {
    counts.set(key, (counts.get(key) || 0) + 1);
  }

  function latestSuccessfulFetch(reports) {
    return reports.reduce((newest, report) => {
      const stamp = report.feed?.fetchedAt;
      const milliseconds = Date.parse(stamp);
      return milliseconds > newest.ms ? { time: stamp, ms: milliseconds } : newest;
    }, { time: "", ms: -Infinity }).time;
  }

  function summarize(reports) {
    const works = new Map();
    const covered = reports.filter((report) => report.feed);
    for (const { feed } of covered) {
      for (const item of feed.items) {
        const key = titleKey(item);
        if (!key) continue;
        const sample = works.get(key) || { tags: new Set(), eras: new Set(), audiences: new Set() };
        const explicitEra = typeof item.era === "string" ? item.era : "";
        const explicitAudience = typeof item.audience === "string" ? item.audience : "";
        if (explicitEra) sample.eras.add(explicitEra);
        if (explicitAudience) sample.audiences.add(explicitAudience);
        for (const tag of entryTags(item)) sample.tags.add(tag);
        works.set(key, sample);
      }
    }

    const eras = new Map();
    const tags = new Map();
    const audience = { female: 0, male: 0 };
    let unattributedEra = 0;
    for (const sample of works.values()) {
      const knownEras = eraTags.filter(([, matcher]) => [...sample.eras, ...sample.tags].some((term) => matcher.test(term)));
      if (knownEras.length === 1) increment(eras, knownEras[0][0]);
      else unattributedEra += 1;
      for (const term of sample.tags) increment(tags, term);
      for (const [label, matcher] of Object.entries(audienceLabels)) {
        if ([...sample.audiences, ...sample.tags].some((term) => matcher.test(term))) audience[label] += 1;
      }
    }
    return { works: works.size, covered, eras: byFrequency(eras), tags: byFrequency(tags), audience, unattributedEra };
  }

  function barChart(title, entries, total, empty, description) {
    const article = element("article", "ranking-weekly-chart");
    article.append(element("h3", "", title), element("p", "muted-text", description));
    if (!entries.length) {
      article.append(element("p", "ranking-weekly-empty", empty));
      return article;
    }
    const bars = element("ul", "ranking-weekly-bars");
    for (const [name, count] of entries) {
      const bar = element("li", "ranking-weekly-bar");
      const label = element("span", "", name);
      const measure = element("progress", "");
      measure.max = Math.max(1, total);
      measure.value = count;
      measure.setAttribute("aria-label", `${name} ${count} 部`);
      const value = element("span", "", `${count} 部 · ${percentFormatter.format(count / total)}`);
      const header = element("div", "");
      header.append(label, value);
      bar.append(header, measure);
      bars.append(bar);
    }
    article.append(bars);
    return article;
  }

  function stat(label, value, note) {
    const card = element("article", "ranking-weekly-card");
    card.append(element("h3", "", label), element("strong", "", value));
    if (note) card.append(element("p", "muted-text", note));
    return card;
  }

  function platformCard(report, timestamp) {
    const card = element("article", "ranking-weekly-card");
    card.append(element("h3", "", report.label));
    if (!report.feed) {
      card.append(element("p", "muted-text", report.issue || "等待接口返回这一周的样本。"));
      return card;
    }
    const count = report.feed.items.length;
    const sourceUrl = report.feed.sourceUrl;
    const ranked = report.feed.items.filter(({ rank }) => Number.isSafeInteger(rank) && rank > 0)
      .sort((left, right) => left.rank - right.rank).slice(0, 3);
    const sourceTime = timestamp(report.feed.updatedAt);
    card.append(element("p", "muted-text", [report.feed.sourceName, `返回 ${count} 条`, sourceTime && `数据更新 ${sourceTime}`].filter(Boolean).join(" · ")));
    if (report.issue) card.append(element("p", "ranking-weekly-status", `沿用最近一次结果。${report.issue}`));
    if (report.feed.coverageNote) card.append(element("p", "muted-text", report.feed.coverageNote));
    if (ranked.length) {
      const list = element("ol", "ranking-weekly-top");
      for (const entry of ranked) {
        const item = element("li", "", `第 ${entry.rank} 名 · ${entry.title}`);
        list.append(item);
      }
      card.append(list);
    } else if (count) {
      card.append(element("p", "muted-text", "接口返回了作品，但未标注可用于排序的名次。"));
    }
    if (typeof sourceUrl === "string" && /^https:\/\//i.test(sourceUrl)) {
      const link = element("a", "ranking-link", "查看数据来源");
      link.href = sourceUrl;
      link.rel = "noopener noreferrer";
      link.target = "_blank";
      card.append(link);
    }
    return card;
  }

  function render(container, view, { reports, selection, marketLabel, loading, timestamp, currentWeek }) {
    const stats = summarize(reports);
    const isSignals = view === "signals";
    const article = element("div", "ranking-weekly-content");
    const header = element("header", "ranking-weekly-header");
    const title = element("div", "");
    const prefix = currentWeek ? "本周" : "所选周";
    title.append(element("h2", "", isSignals ? `${prefix}榜单样本分布` : `${prefix}数据简报`));
    title.append(element("p", "muted-text", `${marketLabel} · ${stats.covered.length} / ${reports.length} 个平台已响应`));
    header.append(title, element("span", "ranking-range", `${selection.start} 至 ${selection.end}`));
    article.append(header);
    if (loading) article.append(element("p", "ranking-weekly-status", "正在同步各平台的周榜。"));
    if (stats.covered.length) {
      article.append(element("p", "muted-text", `样本共 ${stats.works} 部，按接口提供的原名或剧名去重。题材按原始标签计数，同一部作品可计入多个题材。`));
      const snapshots = stats.covered.filter(({ feed }) => feed.kind === "snapshot");
      if (snapshots.length) {
        const dates = new Set(snapshots.map(({ feed }) => feed.coverage?.start).filter(Boolean));
        const dateLabel = dates.size ? `，采样日期 ${Array.from(dates).sort().join("、")}` : "";
        article.append(element("p", "muted-text", `${snapshots.length} 个平台仅提供已发布的榜单快照${dateLabel}。`));
      }
    } else if (!loading) {
      article.append(element("p", "ranking-weekly-status", "目前没有可用于统计的周榜数据。"));
    }

    if (stats.works > 0 && isSignals) {
      const charts = element("div", "ranking-weekly-grid");
      charts.append(
        barChart("时代分布", stats.eras, stats.works, "当前样本缺少可识别的年代标签。",
          `有 ${stats.works - stats.unattributedEra} 部能从来源标签确定时代，未标注或标签冲突 ${stats.unattributedEra} 部。`),
        barChart("上榜题材", stats.tags.slice(0, 8), stats.works, "当前样本没有提供题材标签。", "显示已获取样本中出现次数最多的标签。"),
      );
      article.append(charts);
    }
    if (stats.works > 0 && !isSignals) {
      const totals = element("div", "ranking-weekly-cards");
      totals.append(
        stat("样本短剧", `${stats.works} 部`, "按来源剧名去重"),
        stat("收录标签", `${stats.tags.length} 种`, stats.tags[0] ? `${stats.tags[0][0]} · ${stats.tags[0][1]} 部` : "来源未提供题材标签"),
        stat("女性向标记", stats.audience.female ? `${stats.audience.female} 部` : "未标注", "按数据源明确标记统计"),
        stat("男性向标记", stats.audience.male ? `${stats.audience.male} 部` : "未标注", "按数据源明确标记统计"),
      );
      article.append(totals);
    }

    const reportList = element("section", "ranking-weekly-platforms");
    reportList.append(element("h3", "", isSignals ? "样本覆盖" : "平台看点"));
    const cards = element("div", "ranking-weekly-cards");
    for (const report of reports) cards.append(platformCard(report, timestamp));
    reportList.append(cards);
    article.append(reportList);
    container.replaceChildren(article);
    return latestSuccessfulFetch(reports);
  }

  window.DramaRankingInsights = { summarize, render };
})();

/**
 * FeynMap (费曼图谱) 极简双栏版前端引擎
 * 布局结构：
 * - 顶部栏：一键切换 3 套跨学科课程示例 + 「➕ 导入新讲义」弹窗 + 「🗂️ 错题本」弹窗
 * - 左主区：大尺寸知识图谱画布（两行极简节点卡片 + 建议先学导航）+ 底部一句话概念速览
 * - 右主区：纯粹的费曼学弟问答舱 + 一目了然的评分卡片
 */

(function () {
  const state = {
    activePresetId: "tcp_network",
    activeSavedId: "",
    savedLectures: [],
    graph: null,
    topology: null,
    selectedNodeId: null,
    nodePositions: {},
    chatHistories: {},
    scaffoldLevels: {},
    reverseModeNodes: {},
    correctionCards: [],
    transform: { x: 40, y: 30, scale: 1 },
    draggingNodeId: null,
    dragOffset: { x: 0, y: 0 },
    panning: false,
    panStart: { x: 0, y: 0 },
    llmConfig: {
      provider: localStorage.getItem("feynmap_provider") || "zhipu",
      model: localStorage.getItem("feynmap_model") || "glm-4-flash",
      base_url:
        localStorage.getItem("feynmap_base_url") ||
        "https://open.bigmodel.cn/api/paas/v4/chat/completions",
      api_key: sessionStorage.getItem("feynmap_api_key") || "",
    },
    serverHasEnvKey: false,
  };

  const MASTERY_META = {
    untested: { label: "未测", color: "#64748b", bg: "#1e293b", border: "#475569" },
    weak: { label: "未讲透", color: "#ef4444", bg: "#311822", border: "#ef4444" },
    partial: { label: "待巩固", color: "#f59e0b", bg: "#312415", border: "#f59e0b" },
    mastered: { label: "已掌握", color: "#10b981", bg: "#132e29", border: "#10b981" },
  };

  const SHORT_TAB_NAMES = {
    tcp_network: "计算机网络",
    chinese_linguistics: "现代汉语语法",
    calculus_math: "高等数学",
  };

  const DEFAULT_HOT_TOPICS = [
    { label: "二语习得与中介语", query: "第二语言习得", tag: "汉教/语言学" },
    { label: "语言学纲要·音位学", query: "音位学", tag: "汉教/语言学" },
    { label: "古代汉语与训诂", query: "古代汉语", tag: "汉教/中文" },
    { label: "跨文化交际学", query: "跨文化交际", tag: "汉教/人文" },
    { label: "传播学概论", query: "传播学", tag: "新传" },
    { label: "编译原理", query: "编译原理", tag: "计算机" },
    { label: "操作系统", query: "操作系统", tag: "计算机" },
    { label: "数据结构与算法", query: "数据结构", tag: "计算机" },
    { label: "数据库管理系统", query: "数据库管理系统", tag: "计算机" },
    { label: "机器学习", query: "机器学习", tag: "人工智能" },
    { label: "线性代数", query: "线性代数", tag: "数学" },
    { label: "贝叶斯定理", query: "贝叶斯定理", tag: "数学" },
    { label: "教育心理学", query: "教育心理学", tag: "教育/心理" },
    { label: "宏观经济学", query: "宏观经济学", tag: "经管" },
    { label: "微观经济学", query: "微观经济学", tag: "经管" },
    { label: "民法学总论", query: "民法学", tag: "法学" },
  ];

  const el = (id) => document.getElementById(id);

  let speech, coach, study;
  function backendFetch(...args) {
    if (!state.hasServer) throw new Error("static_mode");
    return fetch(...args);
  }
  async function init() {
    speech = window.FeynSpeech.bind(state);
    coach = window.FeynCoach.bind(state);
    study = window.FeynStudy.bind(state,{escapeHtml,hash:hashStringForLayout,center:centerViewport,
      selectNode,download:downloadFile,card:addCorrectionCard,stop:speech.reset});
    renderPresetTabs();
    renderHotTopicChips(DEFAULT_HOT_TOPICS);
    new ResizeObserver(() => {
      if (state.graph && el("svgContainer").clientWidth) {
        const was = state.vertical;
        if (was !== preferVertical()) {computeLayeredLayout();renderGraphSvg();}
        centerViewport();
      }
    }).observe(el("svgContainer"));
    bindEvents();
    if (document.querySelector('meta[name="feynmap-host"]')) await checkServerStatus();
    else updateEngineStatusPill();
    await window.FeynCloud.init();
    await fetchSavedLectures();
    await loadPreset("tcp_network");
    window.FeynCloud.onRefresh(()=>{
      fetchSavedLectures();
      if(!state.graph)return;
      study.restore(state.graph,true);
      state.topology=window.FeynMapEngine.analyzeTopologyAndRecommend(state.graph);
      updateTopStatusBar(); renderGraphSvg(); study.remote();
      if(state.selectedNodeId)selectNode(state.selectedNodeId);
    });
  }

  async function fetchSavedLectures() {
    try {
      const resp = await backendFetch("/api/saved-lectures");
      if (!resp.ok) throw new Error("static_mode");
      const data = await resp.json();
      if (data.ok && Array.isArray(data.items)) {
        state.savedLectures = data.items;
      }
    } catch (_) {
      try {
        const local = JSON.parse(window.FeynCloud.read("feynmap_saved_lectures") || "[]");
        if (Array.isArray(local)) state.savedLectures = local;
      } catch (_) {}
    }
    renderSavedLectureTabs();
  }

  function renderSavedLectureTabs() {
    const container = el("savedLectureTabs");
    if (!container) return;
    container.innerHTML = "";
    state.savedLectures.forEach((item) => {
      const wrap = document.createElement("div");
      wrap.className = `saved-tab-wrap ${state.activeSavedId === item.id ? "active" : ""}`;

      const btn = document.createElement("button");
      btn.className = "saved-tab-btn";
      const shortTitle = (item.title || "已存讲义").replace(/ · 知识图谱$/, "");
      btn.textContent = shortTitle.length > 9 ? shortTitle.slice(0, 9) + "…" : shortTitle;
      btn.title = `点击切换到已保存讲义：${item.title}`;
      btn.addEventListener("click", () => loadSavedLecture(item.id));

      const delBtn = document.createElement("button");
      delBtn.className = "saved-tab-del";
      delBtn.textContent = "✕";
      delBtn.title = "删除该保存项";
      delBtn.addEventListener("click", (e) => {
        e.stopPropagation();
        deleteSavedLecture(item.id);
      });

      wrap.appendChild(btn);
      wrap.appendChild(delBtn);
      container.appendChild(wrap);
    });
  }

  async function saveCurrentLecture() {
    if (!state.graph) return;
    const btn = el("btnSaveCurrentLecture");
    const rawTitle =
      (el("customTitleInput") && el("customTitleInput").value.trim()) ||
      state.graph.title ||
      "自定义讲义";
    const sourceText =
      (el("customTextInput") && el("customTextInput").value.trim()) ||
      state.graph.summary ||
      "";

    const itemPayload = {
      id: state.activeSavedId || `saved_${Date.now()}`,
      title: rawTitle,
      sourceText: sourceText,
      graph: JSON.parse(JSON.stringify(state.graph)),
      chatHistories: JSON.parse(JSON.stringify(state.chatHistories || {})),
      savedAt: new Date().toLocaleString(),
    };

    if (btn) {
      btn.disabled = true;
      btn.textContent = "保存中...";
    }

    try {
      const resp = await backendFetch("/api/saved-lectures", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ item: itemPayload }),
      });
      if (!resp.ok) throw new Error("static_mode");
      const data = await resp.json();
      if (data.ok && Array.isArray(data.items)) {
        state.savedLectures = data.items;
        state.activeSavedId = data.item.id;
        state.activePresetId = "";
      } else {
        throw new Error("static_mode");
      }
    } catch (_) {
      // 本地降级保存（静态 CDN 托管模式下直接保存在 localStorage）
      const idx = state.savedLectures.findIndex(
        (x) => x.id === itemPayload.id || x.title === itemPayload.title
      );
      if (idx >= 0) {
        itemPayload.id = state.savedLectures[idx].id;
        state.savedLectures[idx] = itemPayload;
      } else {
        state.savedLectures.unshift(itemPayload);
      }
      state.activeSavedId = itemPayload.id;
      state.activePresetId = "";
    }

    try {
      window.FeynCloud.write("feynmap_saved_lectures", JSON.stringify(state.savedLectures));
    } catch (_) {
      if (!state.hasServer) {
        el("storeNote").textContent="存储空间不足，本次讲义更改仅当前页面有效";
        el("storeNote").classList.add("warn");
      }
    }

    renderPresetTabs();
    renderSavedLectureTabs();
    el("savedLectureTabs").querySelector(".active")?.scrollIntoView({block:"nearest",inline:"nearest"});

    if (btn) {
      btn.disabled = false;
      btn.textContent = "已保存到顶部栏";
      setTimeout(() => {
        btn.textContent = "保存讲义与测试";
      }, 2200);
    }
  }

  async function loadSavedLecture(savedId) {
    const item = state.savedLectures.find((x) => x.id === savedId);
    if (!item || !item.graph) return;

    state.activeSavedId = item.id;
    state.activePresetId = "";
    renderPresetTabs();
    renderSavedLectureTabs();

    if (el("customTitleInput")) el("customTitleInput").value = item.title || item.graph.title || "";
    if (el("customTextInput")) el("customTextInput").value = item.sourceText || "";

    state.chatHistories = JSON.parse(JSON.stringify(item.chatHistories || {}));
    const graphCopy = JSON.parse(JSON.stringify(item.graph));
    await applyNewGraph(graphCopy, true);
  }

  async function deleteSavedLecture(savedId) {
    try {
      const resp = await backendFetch("/api/delete-saved-lecture", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: savedId }),
      });
      const data = await resp.json();
      if (data.ok && Array.isArray(data.items)) {
        state.savedLectures = data.items;
      }
    } catch (_) {
      state.savedLectures = state.savedLectures.filter((x) => x.id !== savedId);
    }

    try {
      window.FeynCloud.write("feynmap_saved_lectures", JSON.stringify(state.savedLectures));
    } catch (_) {
      if (!state.hasServer) {
        el("storeNote").textContent="存储空间不足，本次讲义更改仅当前页面有效";
        el("storeNote").classList.add("warn");
      }
    }

    if (state.activeSavedId === savedId) {
      state.activeSavedId = "";
      await loadPreset("tcp_network");
    } else {
      renderSavedLectureTabs();
    }
  }

  function renderHotTopicChips(topics) {
    const container = el("hotTopicsList");
    if (!container) return;
    container.innerHTML = "";
    topics.forEach((t) => {
      const btn = document.createElement("button");
      btn.className = "chip-btn";
      btn.innerHTML = `<span style="color:#60a5fa; font-weight:600;">[${escapeHtml(t.tag)}]</span> ${escapeHtml(t.label)}`;
      btn.addEventListener("click", () => {
        el("lectureSearchInput").value = t.query;
        performLectureSearch(t.query);
      });
      container.appendChild(btn);
    });
  }

  async function performLectureSearch(queryStr) {
    const q = (queryStr || el("lectureSearchInput").value || "").trim();
    if (!q) {
      el("lectureSearchInput").focus();
      return;
    }

    const btn = el("btnDoLectureSearch");
    const container = el("searchResultsContainer");
    btn.disabled = true;
    btn.textContent = "检索中...";
    container.innerHTML = `<div style="text-align:center; color:var(--text-muted); padding:38px;">正在检索「${escapeHtml(q)}」相关大学课程讲义...</div>`;

    try {
      let list = [];
      try {
        const resp = await backendFetch(`/api/search-lectures?q=${encodeURIComponent(q)}`);
        if (!resp.ok) throw new Error("static_mode");
        const data = await resp.json();
        if (!data.ok) throw new Error(data.error || "search_err");
        list = data.results || [];
      } catch (_) {
        if (window.FeynMapEngine) {
          list = await window.FeynMapEngine.searchLecturesInBrowser(q);
        }
      }

      if (list.length === 0) {
        container.innerHTML = `<div style="text-align:center; color:var(--text-muted); padding:35px;">未找到与「${escapeHtml(q)}」匹配的大学讲义，请尝试更换核心学科关键词。</div>`;
        return;
      }

      container.innerHTML = "";
      const renderedTitles = new Set();
      list.forEach((item) => {
        const cleanTitle = (item.raw_key || item.title || "")
          .replace(/（高校标准教学大纲精编）$/, "")
          .trim();
        const displayTitle = (item.title || cleanTitle)
          .replace(/（高校标准教学大纲精编）$/, "")
          .trim();
        if (!displayTitle || renderedTitles.has(displayTitle)) return;
        renderedTitles.add(displayTitle);

        const card = document.createElement("div");
        card.className = "search-result-card";
        card.innerHTML = `
          <strong style="font-size:14.5px; color:#f8fafc; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;">
            ${escapeHtml(displayTitle)}
          </strong>
          <button class="btn btn-primary btn-sm select-lecture-btn" style="flex-shrink:0; padding:7px 14px;">
            选用并生成费曼测试
          </button>
        `;

        const selectBtn = card.querySelector(".select-lecture-btn");
        selectBtn.addEventListener("click", () =>
          selectSearchedLectureAndGenerate(item.source, cleanTitle, selectBtn)
        );
        container.appendChild(card);
      });
    } catch (err) {
      container.innerHTML = `<div style="color:var(--weak); text-align:center; padding:30px;">网络请求异常：${escapeHtml(err.message)}</div>`;
    } finally {
      btn.disabled = false;
      btn.textContent = "搜索讲义";
    }
  }

  async function selectSearchedLectureAndGenerate(source, title, btnEl) {
    const originalText = btnEl.textContent;
    btnEl.disabled = true;
    btnEl.textContent = "正在拉取讲义并生成图谱...";

    try {
      let res = null;
      try {
        const resp = await backendFetch("/api/fetch-and-generate", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            source,
            title,
            llm_config: state.llmConfig.api_key ? state.llmConfig : null,
          }),
        });
        if (!resp.ok) throw new Error("static_mode");
        res = await resp.json();
        if (!res.ok) throw new Error(res.error || "gen_err");
      } catch (_) {
        if (window.FeynMapEngine) {
          const fallbackRes = await window.FeynMapEngine.fetchAndGenerateInBrowser(
            source,
            title,
            state.llmConfig.api_key ? state.llmConfig : null
          );
          res = { ok: true, lecture: fallbackRes.lecture, data: fallbackRes.data };
        }
      }
      if (!res || !res.ok) {
        alert("生成失败，请重试");
        return;
      }

      // 同步保存拉取到的完整讲义原文到「当前讲义/自定义」弹窗，方便用户随时查阅
      if (res.lecture) {
        el("customTitleInput").value = res.lecture.title || title;
        el("customTextInput").value = res.lecture.content || "";
      }

      state.activePresetId = "";
      state.activeSavedId = "";
      renderPresetTabs();
      renderSavedLectureTabs();
      state.chatHistories = {};
      el("searchModal").classList.remove("open");
      await applyNewGraph(res.data.graph, true);
    } catch (err) {
      alert("拉取或生成异常：" + err.message);
    } finally {
      btnEl.disabled = false;
      btnEl.textContent = originalText;
    }
  }

  async function checkServerStatus() {
    try {
      const resp = await fetch("/api/status");
      const data = await resp.json();
      if (data.ok) {
        state.hasServer = true;
        state.localAI = data.local_ai || {};
        state.serverHasEnvKey = Boolean(data.has_env_key);
      }
    } catch (_) {}
    updateEngineStatusPill();
  }

  function updateEngineStatusPill() {
    coach.changed();
    study.refresh();
    el("micBtn").title = state.localAI?.speech ? "使用本机 Whisper，不上传音频" : "浏览器听写可能使用在线语音服务";
    const dot = el("engineStatusDot");
    const txt = el("engineStatusText");
    const hasCustomKey = Boolean(state.llmConfig.api_key && state.llmConfig.api_key.trim());
    if (hasCustomKey || state.serverHasEnvKey) {
      dot.style.background = "#10b981";
      txt.textContent = "云端大模型已启用";
    } else {
      dot.style.background = "#3b82f6";
      txt.textContent = state.localAI?.nli ? "本机 AI · 设置" : "API 设置";
    }
  }

  function renderPresetTabs() {
    const container = el("presetTabs");
    container.innerHTML = "";
    Object.values(window.FEYNMAP_PRESETS).forEach((preset) => {
      const btn = document.createElement("button");
      btn.className = `course-tab ${state.activePresetId === preset.id ? "active" : ""}`;
      btn.textContent = SHORT_TAB_NAMES[preset.id] || preset.title;
      btn.addEventListener("click", () => loadPreset(preset.id));
      container.appendChild(btn);
    });
  }

  async function loadPreset(presetId) {
    const preset = window.FEYNMAP_PRESETS[presetId];
    if (!preset) return;
    state.activePresetId = presetId;
    state.activeSavedId = "";
    renderPresetTabs();
    renderSavedLectureTabs();

    if (el("customTitleInput")) el("customTitleInput").value = preset.title;
    if (el("customTextInput")) el("customTextInput").value = preset.sourceText;

    const graphCopy = JSON.parse(JSON.stringify(preset.graph));
    state.chatHistories = {};
    await applyNewGraph(graphCopy, true);
  }

  async function applyNewGraph(graphObj, resetLayout = true) {
    speech.reset(); coach.reset();
    state.selectedNodeId = null;
    state.scaffoldLevels = {}; state.reverseModeNodes = {};
    study.restore(graphObj);
    try {
      const resp = await backendFetch("/api/analyze-topology", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ graph: graphObj }),
      });
      if (!resp.ok) throw new Error("static_mode");
      const res = await resp.json();
      if (res.ok) {
        state.graph = res.graph;
        state.topology = res.topology;
      } else {
        throw new Error("static_mode");
      }
    } catch (_) {
      if (window.FeynMapEngine) {
        const rep = window.FeynMapEngine.validateAndRepairGraph(graphObj);
        state.graph = rep.graph;
        state.topology = window.FeynMapEngine.analyzeTopologyAndRecommend(rep.graph);
      } else {
        state.graph = graphObj;
      }
    }

    if (resetLayout) {
      computeLayeredLayout();
      centerViewport();
    }

    updateTopStatusBar();
    renderGraphSvg();

    const rec = (state.topology && state.topology.recommended_next) || [];
    const targetId = rec[0] || (state.graph.nodes[0] && state.graph.nodes[0].id);
    if (targetId) selectNode(targetId);
    study.show("graph");
  }

  function hashStringForLayout(str) {
    let h = 2166136261;
    const s = String(str || "");
    for (let i = 0; i < s.length; i++) {
      h ^= s.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return h >>> 0;
  }

  function preferVertical() {
    const levels=Object.values(state.topology?.layers||{});
    return matchMedia("(max-width:850px)").matches ||
      (levels.length && Math.max(...levels)>=5 && el("svgContainer").clientWidth<1250);
  }

  function computeLayeredLayout() {
    if (!state.graph || !state.graph.nodes) return;
    const nodes = state.graph.nodes;
    const edges = state.graph.edges || [];
    const layers = (state.topology && state.topology.layers) || {};

    const parentsOf = {};
    const outDegree = {};
    nodes.forEach((n) => {
      parentsOf[n.id] = [];
      outDegree[n.id] = 0;
    });
    edges.forEach((e) => {
      if (!parentsOf[e.target] || outDegree[e.source] === undefined) return;
      if (e.relation === "confused_with") return;
      parentsOf[e.target].push(e.source);
      outDegree[e.source] += 1;
    });

    const layerGroups = {};
    nodes.forEach((n) => {
      const lv = layers[n.id] !== undefined ? layers[n.id] : 0;
      if (!layerGroups[lv]) layerGroups[lv] = [];
      layerGroups[lv].push(n);
    });

    const sortedLayers = Object.keys(layerGroups)
      .map(Number)
      .sort((a, b) => a - b);

    state.vertical=preferVertical();
    if (state.vertical) {
      const maxCols=matchMedia("(max-width:850px)").matches?3:5;
      let row=0;
      state.nodePositions={};
      for (const level of sortedLayers) {
        const group=layerGroups[level];
        for(let i=0;i<group.length;i+=maxCols) {
          const items=group.slice(i,i+maxCols);
          items.forEach((node,j)=>{
            state.nodePositions[node.id]={x:(j-(items.length-1)/2)*193, y:row*98};
          });
          row++;
        }
      }
      return;
    }
    const colGap = 232;
    const minRowGap = 98;
    const startX = 48;
    const centerY = 250;

    state.nodePositions = {};
    sortedLayers.forEach((lv, colIdx) => {
      const group = layerGroups[lv].slice();
      const count = group.length;

      // Sugiyama 重心启发式排序：将同一层的子节点对齐到上游父节点的平均 Y 坐标附近，大幅减少交叉线
      if (colIdx > 0) {
        group.sort((a, b) => {
          const pa = parentsOf[a.id].filter((pid) => state.nodePositions[pid]);
          const pb = parentsOf[b.id].filter((pid) => state.nodePositions[pid]);
          const ya = pa.length
            ? pa.reduce((acc, pid) => acc + state.nodePositions[pid].y, 0) / pa.length
            : centerY;
          const yb = pb.length
            ? pb.reduce((acc, pid) => acc + state.nodePositions[pid].y, 0) / pb.length
            : centerY;
          if (Math.abs(ya - yb) > 4) return ya - yb;
          return (outDegree[b.id] || 0) - (outDegree[a.id] || 0);
        });
      }

      // 计算每个节点的理想纵坐标（融合上游父节点牵引力 + 自然展开间距 + 细微有机起伏）
      const desiredYs = group.map((node, rowIdx) => {
        const baseSpread = count <= 3 ? 118 : count === 4 ? 106 : 98;
        const uniformY = centerY + (rowIdx - (count - 1) / 2) * baseSpread;
        const placedParents = parentsOf[node.id].filter((pid) => state.nodePositions[pid]);
        const parentAvgY = placedParents.length
          ? placedParents.reduce((acc, pid) => acc + state.nodePositions[pid].y, 0) / placedParents.length
          : uniformY;
        const seed = hashStringForLayout(`${state.graph.title || ""}:${node.label}:${node.id}`);
        const waveY = ((seed % 29) - 14);
        return uniformY * 0.55 + parentAvgY * 0.45 + waveY;
      });

      // 一维防碰撞扫描：保证相邻卡片最小垂直间距 >= minRowGap，杜绝重叠
      for (let i = 1; i < desiredYs.length; i++) {
        if (desiredYs[i] - desiredYs[i - 1] < minRowGap) {
          desiredYs[i] = desiredYs[i - 1] + minRowGap;
        }
      }
      // 整体回拉至视觉重心附近，避免整列向下漂移
      if (desiredYs.length > 0) {
        const midCurrent = (desiredYs[0] + desiredYs[desiredYs.length - 1]) / 2;
        const targetCenter =
          colIdx === 0
            ? centerY
            : centerY + (((hashStringForLayout(`${state.graph.title}:lv${lv}`) % 27) - 13));
        const shiftY = (targetCenter - midCurrent) * 0.72;
        for (let i = 0; i < desiredYs.length; i++) {
          desiredYs[i] += shiftY;
        }
      }

      group.forEach((node, rowIdx) => {
        const seed = hashStringForLayout(`${node.label}:${rowIdx}`);
        // 扇形微弧度 + 轻微横向错落，彻底打破呆板的 Excel 砖墙感
        const normPos = count > 1 ? (rowIdx - (count - 1) / 2) / ((count - 1) / 2) : 0;
        const fanArcX = count >= 3 ? Math.round(normPos * normPos * 18) : 0;
        const jitterX = colIdx === 0 ? 0 : (seed % 15) - 7;
        state.nodePositions[node.id] = {
          x: Math.round(startX + colIdx * colGap + fanArcX + jitterX),
          y: Math.round(desiredYs[rowIdx]),
        };
      });
    });
  }

  function centerViewport() {
    const container = el("svgContainer");
    const positions = Object.values(state.nodePositions);
    if (!container || positions.length === 0) {
      state.transform = { x: 40, y: 20, scale: 1 };
      applyViewportTransform();
      return;
    }

    const NODE_W = 164;
    const NODE_H = 60;
    let minX = Infinity,
      minY = Infinity,
      maxX = -Infinity,
      maxY = -Infinity;

    positions.forEach((p) => {
      if (p.x < minX) minX = p.x;
      if (p.y < minY) minY = p.y;
      if (p.x + NODE_W > maxX) maxX = p.x + NODE_W;
      if (p.y + NODE_H > maxY) maxY = p.y + NODE_H;
    });

    const graphW = Math.max(1, maxX - minX);
    const graphH = Math.max(1, maxY - minY);
    const rect = container.getBoundingClientRect();
    const compact=matchMedia("(max-width:850px)").matches;
    const availW = Math.max(230, rect.width - (compact?22:54));
    const availH = Math.max(100, rect.height - (compact?30:105));

    const scale = Math.max(0.12, Math.min(1.05, Math.min(availW / graphW, availH / graphH)));
    const x = (rect.width - graphW * scale) / 2 - minX * scale;
    const y = (rect.height - graphH * scale) / 2 - minY * scale + (compact?0:30);

    state.transform = {
      x: Math.round(x),
      y: Math.round(y),
      scale: Number(scale.toFixed(3)),
    };
    applyViewportTransform();
  }

  function applyViewportTransform() {
    const g = el("viewportGroup");
    if (g) {
      g.setAttribute(
        "transform",
        `translate(${state.transform.x}, ${state.transform.y}) scale(${state.transform.scale})`
      );
    }
  }

  function updateTopStatusBar() {
    if (!state.graph) return;
    const nodes = state.graph.nodes || [];
    const masteredCount = nodes.filter((n) => n.mastery === "mastered").length;
    el("masteryProgressText").textContent = `${masteredCount} / ${nodes.length} 已掌握`;

    const recBanner = el("recommendBanner");
    const recIds = (state.topology && state.topology.recommended_next) || [];
    if (recIds.length === 0) {
      recBanner.innerHTML = `<i class="dot" style="background:var(--mastered);"></i>全部节点已掌握`;
      recBanner.onclick = null;
    } else {
      const firstNode = nodes.find((n) => n.id === recIds[0]);
      if (firstNode) {
        recBanner.innerHTML = `<i class="dot" style="background:var(--recommend);"></i>建议先学：${escapeHtml(firstNode.label)}（点击前往）`;
        recBanner.onclick = () => {selectNode(firstNode.id); if (matchMedia("(max-width:850px)").matches) study.show("teach");};
      }
    }
  }

  /**
   * 渲染清爽版 SVG 知识图谱（每个节点仅两行核心信息：状态 + 概念名）
   */
  function renderGraphSvg() {
    if (!state.graph) return;
    const edgesLayer = el("edgesLayer");
    const nodesLayer = el("nodesLayer");
    edgesLayer.innerHTML = "";
    nodesLayer.innerHTML = "";

    const nodes = state.graph.nodes || [];
    const edges = state.graph.edges || [];
    const recSet = new Set((state.topology && state.topology.recommended_next) || []);

    const NODE_W = 164;
    const NODE_H = 60;

    // 1. 绘制连线（前端同时对相同节点对之间的多条边做去重保护，杜绝两条边文字叠印）
    const renderedPairs = new Set();
    edges.forEach((edge) => {
      const pairKey =
        edge.source < edge.target
          ? `${edge.source}--${edge.target}`
          : `${edge.target}--${edge.source}`;
      if (renderedPairs.has(pairKey)) return;
      renderedPairs.add(pairKey);

      const p1 = state.nodePositions[edge.source];
      const p2 = state.nodePositions[edge.target];
      if (!p1 || !p2) return;

      const x1 = p1.x + NODE_W / 2;
      const y1 = p1.y + NODE_H / 2;
      const x2 = p2.x + NODE_W / 2;
      const y2 = p2.y + NODE_H / 2;

      const dx = x2 - x1;
      const dy = y2 - y1;
      const dist = Math.hypot(dx, dy) || 1;

      let pathD = "";
      let labelX = (x1 + x2) / 2;
      let labelY = (y1 + y2) / 2 - 10;

      if(state.vertical && dy>NODE_H) {
        const sy=p1.y+NODE_H+1, ty=p2.y-6;
        const bend=(ty-sy)*0.5;
        if(dy > 112) {
          const side=(x1+x2)/2>=82?1:-1;
          const route=side>0?Math.max(x1,x2)+95:Math.min(x1,x2)-95;
          pathD=["M",x1,sy,"C",x1,sy+24,route,sy+8,route,sy+30,"L",route,ty-30,
            "C",route,ty-8,x2,ty-24,x2,ty].join(" ");
        } else {
          pathD=["M",x1,sy,"C",x1,sy+bend,x2,ty-bend,x2,ty].join(" ");
        }
        labelY=(sy+ty)/2;
        labelX=x1+dx*.5;
      } else if (p2.x >= p1.x + NODE_W + 12) {
        // 跨层正向演进连线：从源卡片右侧平滑引出 S 型三次贝塞尔曲线至目标卡片左侧，箭头完整外露不遮挡
        const sx = p1.x + NODE_W + 2;
        const sy = y1 + Math.max(-14, Math.min(14, dy * 0.12));
        const tx = p2.x - 5;
        const ty = y2 - Math.max(-14, Math.min(14, dy * 0.12));
        const spanX = Math.max(42, (tx - sx) * 0.48);
        pathD = `M ${sx} ${sy} C ${sx + spanX} ${sy}, ${tx - spanX} ${ty}, ${tx} ${ty}`;
        labelX = (sx + tx) / 2;
        labelY = (sy + ty) / 2 - 7;
      } else {
        // 同层辨析或纵向连线：精准裁剪至圆角矩形边缘并向外轻柔弯曲
        const hw = NODE_W / 2;
        const hh = NODE_H / 2;
        const sScale = 1 / Math.max(Math.abs(dx) / (hw + 2), Math.abs(dy) / (hh + 2), 0.001);
        const tScale = 1 / Math.max(Math.abs(dx) / (hw + 6), Math.abs(dy) / (hh + 6), 0.001);
        const sx = x1 + dx * sScale;
        const sy = y1 + dy * sScale;
        const tx = x2 - dx * tScale;
        const ty = y2 - dy * tScale;
        const bend = edge.relation === "confused_with" ? 22 : 14;
        const cx = (sx + tx) / 2 + (-dy / dist) * bend;
        const cy = (sy + ty) / 2 + (dx / dist) * bend;
        pathD = `M ${sx} ${sy} Q ${cx} ${cy} ${tx} ${ty}`;
        labelX = 0.25 * sx + 0.5 * cx + 0.25 * tx;
        labelY = 0.25 * sy + 0.5 * cy + 0.25 * ty - 6;
      }

      let strokeColor = "#60a5fa";
      let dashArray = "none";
      let markerId = "url(#arrow-prereq)";
      if (edge.relation === "confused_with") {
        strokeColor = "#f59e0b";
        dashArray = "5,4";
        markerId = "url(#arrow-confuse)";
      } else if (edge.relation === "part_of") {
        strokeColor = "#a78bfa";
        markerId = "url(#arrow-partof)";
      }

      const isHighlighted =
        state.selectedNodeId === edge.source || state.selectedNodeId === edge.target;

      const gEdge = document.createElementNS("http://www.w3.org/2000/svg", "g");
      const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
      path.setAttribute("d", pathD);
      path.setAttribute("fill", "none");
      path.setAttribute("stroke", strokeColor);
      path.setAttribute("stroke-width", isHighlighted ? "2.5" : "1.65");
      path.setAttribute("stroke-opacity", isHighlighted ? "0.95" : "0.48");
      if (dashArray !== "none") path.setAttribute("stroke-dasharray", dashArray);
      path.setAttribute("marker-end", markerId);
      gEdge.appendChild(path);

      // 仅在选中关联节点或易混对比边时显示简短边标签，并加深色描边衬底防止与线条重叠看不清
      if (state.vertical ? (isHighlighted && dy>60 && dy<=112) : (isHighlighted || edge.relation === "confused_with")) {
        const text = document.createElementNS("http://www.w3.org/2000/svg", "text");
        text.setAttribute("x", String(Math.round(labelX)));
        text.setAttribute("y", String(Math.round(labelY)));
        text.setAttribute("text-anchor", "middle");
        text.setAttribute("fill", isHighlighted ? "#f8fafc" : "#cbd5e1");
        text.setAttribute("font-size", "11");
        text.setAttribute("font-weight", "600");
        text.setAttribute("style", "paint-order: stroke; stroke: #0f172a; stroke-width: 4px; stroke-linejoin: round;");
        text.textContent = edge.label || "";
        gEdge.appendChild(text);
      }

      edgesLayer.appendChild(gEdge);
    });

    // 2. 绘制两行极简节点卡片
    nodes.forEach((node) => {
      const pos = state.nodePositions[node.id] || { x: 100, y: 100 };
      const mMeta = MASTERY_META[node.mastery] || MASTERY_META.untested;
      const isSelected = state.selectedNodeId === node.id;
      const isRecommended = recSet.has(node.id);

      const gNode = document.createElementNS("http://www.w3.org/2000/svg", "g");
      gNode.setAttribute("class", "graph-node");
      gNode.dataset.nodeId = node.id;
      gNode.setAttribute("transform", `translate(${pos.x}, ${pos.y})`);

      if (isRecommended) {
        const recRing = document.createElementNS("http://www.w3.org/2000/svg", "rect");
        recRing.setAttribute("x", "-4");
        recRing.setAttribute("y", "-4");
        recRing.setAttribute("width", String(NODE_W + 8));
        recRing.setAttribute("height", String(NODE_H + 8));
        recRing.setAttribute("rx", "14");
        recRing.setAttribute("fill", "none");
        recRing.setAttribute("stroke", "#fbbf24");
        recRing.setAttribute("class", "recommended-ring");
        gNode.appendChild(recRing);
      }

      const rect = document.createElementNS("http://www.w3.org/2000/svg", "rect");
      rect.setAttribute("class", "node-card");
      rect.setAttribute("width", String(NODE_W));
      rect.setAttribute("height", String(NODE_H));
      rect.setAttribute("rx", "10");
      rect.setAttribute("fill", mMeta.bg);
      rect.setAttribute("stroke", isSelected ? "#60a5fa" : mMeta.border);
      rect.setAttribute("stroke-width", isSelected ? "3" : "1.8");
      gNode.appendChild(rect);

      // 第一行：扁平颜色圆点（如图三样式）+ 状态与分数
      const dotColor = isRecommended ? "#fbbf24" : mMeta.color;
      const statusDot = document.createElementNS("http://www.w3.org/2000/svg", "circle");
      statusDot.setAttribute("cx", "16");
      statusDot.setAttribute("cy", "17");
      statusDot.setAttribute("r", "4.5");
      statusDot.setAttribute("fill", dotColor);
      gNode.appendChild(statusDot);

      const statusText = document.createElementNS("http://www.w3.org/2000/svg", "text");
      statusText.setAttribute("x", "26");
      statusText.setAttribute("y", "21");
      statusText.setAttribute("fill", dotColor);
      statusText.setAttribute("font-size", state.vertical?"13":"11");
      statusText.setAttribute("font-weight", "700");
      const scoreLabel = node.score > 0 ? ` · ${node.score}分` : "";
      statusText.textContent = isRecommended
        ? `建议先学${scoreLabel}`
        : `${mMeta.label}${scoreLabel}`;
      gNode.appendChild(statusText);

      // 第二行：概念名称
      const titleText = document.createElementNS("http://www.w3.org/2000/svg", "text");
      titleText.setAttribute("x", "12");
      titleText.setAttribute("y", "44");
      titleText.setAttribute("fill", "#ffffff");
      titleText.setAttribute("font-size", state.vertical?"15":"13.5");
      titleText.setAttribute("font-weight", "700");
      const title=Array.from(node.label);
      const units=title.reduce((sum,c)=>sum+(/[ -~]/.test(c) ? 0.58 : 1),0);
      if (units>9) titleText.setAttribute("font-size",String(Math.max(12,Math.min(15,138/units))));
      titleText.textContent=units>11.5?title.slice(0,10).join("")+"…":node.label;
      const tooltip=document.createElementNS("http://www.w3.org/2000/svg","title");
      tooltip.textContent=node.label;
      gNode.appendChild(tooltip);
      gNode.appendChild(titleText);

      gNode.addEventListener("mousedown", (e) => {
        e.stopPropagation();
        state.draggingNodeId = node.id;
        const pt = clientToGraphCoords(e.clientX, e.clientY);
        state.dragOffset = { x: pt.x - pos.x, y: pt.y - pos.y };
        selectNode(node.id);
      });

      nodesLayer.appendChild(gNode);
    });

    applyViewportTransform();
  }

  function clientToGraphCoords(clientX, clientY) {
    const svgRect = el("graphSvg").getBoundingClientRect();
    return {
      x: (clientX - svgRect.left - state.transform.x) / state.transform.scale,
      y: (clientY - svgRect.top - state.transform.y) / state.transform.scale,
    };
  }

  function selectNode(nodeId) {
    if (!state.graph) return;
    const node = state.graph.nodes.find((n) => n.id === nodeId);
    if (!node) return;
    if (state.selectedNodeId !== nodeId) { speech.reset(); coach.reset(); }
    state.selectedNodeId = nodeId;
    study.mobileList();

    const mMeta = MASTERY_META[node.mastery] || MASTERY_META.untested;

    // 更新画布底部的一句话速览卡
    el("inspTitle").textContent = node.label;
    const badge = el("inspMasteryBadge");
    badge.innerHTML = `<i class="dot" style="background:${mMeta.color};"></i>${mMeta.label}${node.score ? ` ${node.score}分` : ""}`;
    badge.style.color = mMeta.color;
    badge.style.background = mMeta.bg;

    el("inspSummary").textContent = `核心意思：${node.summary || ""}`;
    el("inspPitfall").textContent = `易错提醒：${node.pitfall || ""}`;

    // 初始化右侧与学弟的对话
    if (!state.chatHistories[nodeId] || state.chatHistories[nodeId].length === 0) {
      state.chatHistories[nodeId] = [
        {
          role: "student",
          content: node.feynman_opening,
        },
      ];
    }

    el("chatNodeName").textContent = node.label;
    updateScaffoldAndModeUI(node);
    renderChatMessages();
    renderGraphSvg();
  }

  function updateScaffoldAndModeUI(node) {
    if (!node) return;
    const isRev = Boolean(state.reverseModeNodes[node.id]);
    const revBtn = el("btnToggleReverseMode");
    const subTitle = el("chatModeSubtitle");
    const inputEl = el("feynmanInput");
    if (revBtn) {
      revBtn.textContent = isRev ? "切回正向讲解" : "给学弟挑刺";
      revBtn.classList.toggle("btn-mode-active", isRev);
    }
    if (subTitle) {
      subTitle.textContent = isRev
        ? "反转找茬模式：找出 AI 学弟试讲中的概念偷换或边界漏洞并纠正他"
        : "用大白话+例子讲懂 AI 学弟，得分 ≥85 即可点亮该节点";
    }
    if (inputEl) {
      inputEl.placeholder = isRev
        ? "指出学弟上面哪句话说错了、为什么错，并给出正确的原理或例子... (Ctrl+Enter 发送)"
        : "试着用你自己的话（最好举个生活例子）回答学弟的问题... (按 Ctrl+Enter 发送)";
    }

    const level = state.scaffoldLevels[node.id] || 0;
    const hintBtn = el("btnScaffoldHint");
    const hintStatus = el("scaffoldHintStatus");
    if (hintBtn) {
      const nextLv = Math.min(3, level + 1);
      hintBtn.textContent =
        level >= 3 ? "已获取全部 3 级支架" : `获取支架提示 (${nextLv}/3)`;
    }
    if (hintStatus) {
      const labels = [
        "卡壳时可点左侧分步提示",
        "已解锁 1/3：直觉类比引子",
        "已解锁 2/3：关键词因果骨架",
        "已解锁 3/3：半成品开口引导（已填入输入框）",
      ];
      hintStatus.textContent = labels[Math.min(3, level)];
    }
  }

  function buildFlawedStudentClaim(node) {
    const kws = (node.keywords || []).filter(Boolean);
    const kw1 = kws[0] || node.label;
    const kw2 = kws[1] || "前置条件";
    const confIds =
      (state.topology &&
        state.topology.confusables &&
        state.topology.confusables[node.id]) ||
      [];
    const confNode =
      state.graph &&
      state.graph.nodes.find((n) => confIds.includes(n.id));
    const pit = (node.pitfall || "").replace(/^(?:高频混淆点|常见盲区|避坑要点|易错警示)[：:]\s*/, "");

    if (confNode) {
      return `学长/学姐，这次换我来试讲「${node.label}」，你帮我挑挑刺！按我的理解，「${node.label}」和旁边的「${confNode.label}」本质上其实是完全一样的，不用管『${kw1}』或者『${kw2}』的前提限制，平时直接混着用也没任何问题（而且我觉得也没必要注意什么“${pit.slice(0, 38)}”）。你看我这个理解有没有漏洞？错在哪儿了？`;
    }
    return `学长/学姐，这次换我来试讲「${node.label}」，你来给我挑刺！我觉得这个概念特别简单，根本不需要考虑『${kw1}』和『${kw2}』的约束条件，在任何极端情况下直接无脑套字面意思就行——至于大家常说的误区（${pit}），我觉得完全不用在意。快帮我听听，我这段理解踩了哪个致命雷区？`;
  }

  function toggleReverseMode() {
    if (!state.graph || !state.selectedNodeId) return;
    const node = state.graph.nodes.find((n) => n.id === state.selectedNodeId);
    if (!node) return;

    speech.reset(); coach.reset();
    const nextMode = !state.reverseModeNodes[node.id];
    state.reverseModeNodes[node.id] = nextMode;
    state.scaffoldLevels[node.id] = 0;

    if (nextMode) {
      state.chatHistories[node.id] = [
        {
          role: "challenge",
          content: buildFlawedStudentClaim(node),
        },
      ];
    } else {
      state.chatHistories[node.id] = [
        {
          role: "student",
          content: node.feynman_opening,
        },
      ];
    }
    updateScaffoldAndModeUI(node);
    renderChatMessages();
  }

  function triggerScaffoldHint() {
    if (!state.graph || !state.selectedNodeId) return;
    const node = state.graph.nodes.find((n) => n.id === state.selectedNodeId);
    if (!node) return;

    const curr = state.scaffoldLevels[node.id] || 0;
    const nextLv = Math.min(3, curr + 1);
    state.scaffoldLevels[node.id] = nextLv;

    const kws = (node.keywords || []).filter(Boolean);
    const kw1 = kws[0] || node.label;
    const kw2 = kws[1] || "底层机制";
    const kw3 = kws[2] || "适用边界";
    const history = state.chatHistories[node.id] || [];

    let scaffoldText = "";
    if (nextLv === 1) {
      scaffoldText = `【第 1 级认知支架 · 生活直觉切入】先别急着背定义！试着在脑海里找一个生活中的常见场景（用“就像……好比……”开头），想一想：「${node.label}」最初是为了解决什么痛点或矛盾才被设计出来的？`;
    } else if (nextLv === 2) {
      scaffoldText = `【第 2 级认知支架 · 核心术语骨架】试着把下面这几个核心支点词用“因为……所以……”串成一条完整的因果链：『${kw1}』 → 『${kw2}』 → 『${kw3}』，并顺带点明它的易错边界（${(node.pitfall || "").slice(0, 42)}）。`;
    } else {
      const starter = `简单来说，可以把「${node.label}」打个比方来理解：它核心依靠『${kw1}』与『${kw2}』来解决`;
      scaffoldText = `【第 3 级认知支架 · 半成品开口引导】已为你把开口前半句填入了下方输入框！你只需要顺着前半句，把它的核心作用和一个具体例子补完即可。`;
      const inputEl = el("feynmanInput");
      if (inputEl && !inputEl.value.trim()) {
        inputEl.value = starter;
        inputEl.focus();
      }
    }

    history.push({ role: "scaffold", level: nextLv, content: scaffoldText });
    updateScaffoldAndModeUI(node);
    renderChatMessages();
  }

  /**
   * 原话句子级靶向高亮批注：
   * - 绿色 (.hl-kw)：命中的学科核心概念词
   * - 蓝色 (.hl-analogy)：使用的通俗类比与逻辑连接词
   * - 琥珀虚线 (.hl-copy-warn)：照搬教材定义的文段警示
   * - 红色标签 (.hl-missing-tag)：尚未覆盖的盲区关键词
   */
  function buildInlineHighlightHtml(node, rawUserText) {
    if (!rawUserText) return "";
    const summaryText = String(node.summary || "");
    const isVerbatim =
      summaryText.length > 14 &&
      (summaryText.includes(rawUserText.trim()) || rawUserText.includes(summaryText.slice(0, 22)));

    let html = escapeHtml(rawUserText);
    const kws = (node.keywords || []).map((k) => String(k).trim()).filter((k) => k.length >= 2);
    const missingKws = [];

    kws.forEach((kw) => {
      const escapedKw = escapeHtml(kw);
      if (html.toLowerCase().includes(escapedKw.toLowerCase())) {
        const reg = new RegExp(escapedKw.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "gi");
        html = html.replace(reg, (m) => `<span class="hl-kw" title="命中核心概念支点">${m}</span>`);
      } else {
        missingKws.push(kw);
      }
    });

    const analogyWords = ["就像", "好比", "比如", "例如", "相当于", "打个比方", "简单说", "因为", "所以", "首先", "其次", "区别在于"];
    analogyWords.forEach((w) => {
      const reg = new RegExp(w, "g");
      html = html.replace(reg, `<span class="hl-analogy" title="费曼通俗类比/逻辑连接词">${w}</span>`);
    });

    if (isVerbatim) {
      html = `<span class="hl-copy-warn">${html}</span> <span class="hl-missing-tag">检测到接近教材原句，建议换成自己的生活类比</span>`;
    } else if (missingKws.length > 0) {
      const tags = missingKws
        .slice(0, 2)
        .map((k) => `<span class="hl-missing-tag">未覆盖：${escapeHtml(k)}</span>`)
        .join("");
      html += ` ${tags}`;
    }

    return html;
  }

  function renderChatMessages() {
    const container = el("chatMessages");
    container.innerHTML = "";
    const node =
      state.graph && state.graph.nodes.find((n) => n.id === state.selectedNodeId);
    const history = state.chatHistories[state.selectedNodeId] || [];

    history.forEach((msg) => {
      if (msg.role === "student") {
        const div = document.createElement("div");
        div.className = "msg-bubble msg-student";
        div.innerHTML = `
          <div class="msg-role">AI 学弟提问</div>
          <div>${escapeHtml(msg.content)}</div>
        `;
        container.appendChild(div);
      } else if (msg.role === "challenge") {
        const div = document.createElement("div");
        div.className = "msg-bubble msg-challenge";
        div.innerHTML = `
          <div class="msg-role" style="color:#fbbf24;">AI 学弟试讲（内含典型误区 · 请挑刺纠偏）</div>
          <div>${escapeHtml(msg.content)}</div>
        `;
        container.appendChild(div);
      } else if (msg.role === "scaffold") {
        const div = document.createElement("div");
        div.className = "msg-bubble msg-scaffold";
        div.innerHTML = `
          <div class="msg-role" style="color:#60a5fa;">维果茨基渐进式认知支架 (${msg.level || 1}/3)</div>
          <div>${escapeHtml(msg.content)}</div>
        `;
        container.appendChild(div);
      } else if (msg.role === "user") {
        const div = document.createElement("div");
        div.className = "msg-bubble msg-user";
        div.innerHTML = `<div>${escapeHtml(msg.content)}</div>`;
        container.appendChild(div);
      } else if (msg.role === "eval" && msg.eval) {
        const ev = msg.eval;
        const mMeta = MASTERY_META[ev.mastery] || MASTERY_META.untested;
        const rawUserView = (ev.correction_card && ev.correction_card.user_view) || "";
        const highlightedHtml = node ? buildInlineHighlightHtml(node, rawUserView) : escapeHtml(rawUserView);

        const card = document.createElement("div");
        card.className = "eval-card";
        card.innerHTML = `
          <div class="eval-top">
            <span class="eval-score-big" style="color:${mMeta.color};">
              <i class="dot" style="background:${mMeta.color};"></i>${ev.overall_score} 分 · ${mMeta.label}
            </span>
            <div class="eval-sub-scores">
              <span>${escapeHtml(ev.checked_by || (String(ev.engine).includes("cloud") ? "云端 AI" : "规则评分"))}</span>
              <span>准确 ${ev.accuracy}</span>
              <span>通俗 ${ev.simplicity}</span>
              <span>完整 ${ev.completeness}</span>
            </div>
          </div>
          ${
            highlightedHtml
              ? `<div>
                  <div style="font-size:11px; color:var(--text-muted); margin-bottom:4px;">原话靶向批注（绿=命中概念 · 蓝=通俗类比 · 红=待补盲区）：</div>
                  <div class="inline-highlight-box">${highlightedHtml}</div>
                </div>`
              : ""
          }
          <div style="color:#a7f3d0;"><strong>反馈：</strong>${escapeHtml(ev.praise)}</div>
          <div style="color:#fde68a;"><strong>待补充：</strong>${escapeHtml(ev.blind_spot)}</div>
        `;
        container.appendChild(card);
      }
    });

    container.scrollTop = container.scrollHeight;
  }

  async function submitFeynmanExplanation() {
    if (speech.active() || el("btnSendFeynman").disabled) return;
    if (!state.graph || !state.selectedNodeId) return;
    const node = state.graph.nodes.find((n) => n.id === state.selectedNodeId);
    if (!node) return;

    const inputEl = el("feynmanInput");
    const explanation = inputEl.value.trim();
    if (!explanation) {
      inputEl.focus();
      return;
    }

    const btn = el("btnSendFeynman");
    btn.disabled = true;
    btn.textContent = "正在评分...";
    speech.reset();
    el("micBtn").disabled = true;
    inputEl.readOnly = true;
    const review = coach.finalCheck(node,explanation);

    const history = state.chatHistories[node.id] || [];
    history.push({ role: "user", content: explanation });
    inputEl.value = "";
    renderChatMessages();

    const confIds =
      (state.topology &&
        state.topology.confusables &&
        state.topology.confusables[node.id]) ||
      [];
    const confNodes = state.graph.nodes.filter((n) => confIds.includes(n.id));

    try {
      let ev = null;
      try {
        const resp = await backendFetch("/api/feynman-evaluate", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            node,
            explanation,
            history,
            confusable_nodes: confNodes,
            llm_config: state.llmConfig.api_key ? state.llmConfig : null,
          }),
        });
        if (!resp.ok) throw new Error("static_mode");
        const res = await resp.json();
        if (res.ok && res.evaluation) ev = res.evaluation;
      } catch (_) {
        if (window.FeynMapEngine) {
          const roundNum = Math.max(1, Math.floor(history.length / 2));
          ev = window.FeynMapEngine.evaluateFeynmanHeuristic(node, explanation, roundNum, confNodes);
        }
      }
      const result = await review;
      if (state.chatHistories[node.id] !== history) return;
      if (ev) {
        ev = coach.grade(ev,result,explanation);
        node.score = ev.overall_score;
        node.mastery = ev.mastery;

        history.push({ role: "eval", eval: ev });
        history.push({ role: "student", content: ev.follow_up_question });

        addCorrectionCard(node, ev);
        study.track(node, ev);
        await refreshTopologyOnly();
        if (state.selectedNodeId === node.id && state.chatHistories[node.id] === history) selectNode(node.id);
      }
    } catch (err) {
      history.push({
        role: "student",
        content: `请求出错 (${err.message})，请重试。`,
      });
      renderChatMessages();
    } finally {
      btn.disabled = false;
      btn.textContent = "发送讲解并打分 ↵";
      el("micBtn").disabled = false;
      inputEl.readOnly = false;
      coach.changed();
    }
  }

  async function refreshTopologyOnly() {
    if (!state.graph) return;
    try {
      const resp = await backendFetch("/api/analyze-topology", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ graph: state.graph }),
      });
      if (!resp.ok) throw new Error("static_mode");
      const res = await resp.json();
      if (res.ok) {
        state.topology = res.topology;
      } else {
        throw new Error("static_mode");
      }
    } catch (_) {
      if (window.FeynMapEngine) {
        state.topology = window.FeynMapEngine.analyzeTopologyAndRecommend(state.graph);
      }
    }
    updateTopStatusBar();
    renderGraphSvg();
  }

  function addCorrectionCard(node, ev) {
    const cardObj = {
      id: "c_" + Date.now(),
      nodeId: node.id,
      nodeLabel: node.label,
      score: ev.overall_score,
      mastery: ev.mastery,
      blindSpot: ev.blind_spot,
      userView: (ev.correction_card && ev.correction_card.user_view) || "",
      expertFix: (ev.correction_card && ev.correction_card.expert_fix) || node.summary,
    };
    state.correctionCards = state.correctionCards.filter((c) => c.nodeId !== node.id);
    if (ev.mastery !== "mastered") state.correctionCards.unshift(cardObj);
    el("cardCountBadge").textContent = String(state.correctionCards.length);
  }

  function renderCorrectionCardsModal() {
    const list = el("correctionCardsList");
    if (state.correctionCards.length === 0) {
      list.innerHTML = `
        <div style="text-align:center; color:var(--text-muted); padding:28px 12px;">
          目前还没有错题记录。<br/>在右侧和 AI 学弟完成一次问答后，系统会自动把需要巩固的知识点收录到这里！
        </div>
      `;
      return;
    }

    list.innerHTML = "";
    state.correctionCards.forEach((c) => {
      const mMeta = MASTERY_META[c.mastery] || MASTERY_META.untested;
      const div = document.createElement("div");
      div.className = "correction-item";
      div.innerHTML = `
        <div style="display:flex; justify-content:space-between; align-items:center;">
          <strong style="font-size:14px; color:#60a5fa;">${escapeHtml(c.nodeLabel)}</strong>
          <span style="font-size:12px; font-weight:700; color:${mMeta.color};"><i class="dot" style="background:${mMeta.color};"></i>${c.score}分 · ${mMeta.label}</span>
        </div>
        <div style="color:var(--text-muted); font-size:12.5px;">
          <strong>我的回答：</strong>${escapeHtml(c.userView)}
        </div>
        <div style="color:#fde68a; font-size:12.5px;">
          <strong>待补盲区：</strong>${escapeHtml(c.blindSpot)}
        </div>
        <div style="color:#a7f3d0; font-size:12.5px; white-space:pre-line;">
          <strong>标准要点：</strong>${escapeHtml(c.expertFix)}
        </div>
      `;
      list.appendChild(div);
    });
  }

  function exportMarkdownNotes() {
    if (!state.graph) return;
    const lines = [
      `# ${state.graph.title} · FeynMap 费曼自测复习笔记`,
      "",
      "## 一、概念掌握清单",
    ];
    state.graph.nodes.forEach((n) => {
      const m = MASTERY_META[n.mastery] || MASTERY_META.untested;
      lines.push(`- **${n.label}** [${m.label}${n.score ? ` ${n.score}分` : ""}]：${n.summary}`);
    });

    lines.push("", "## 二、盲区错题记录");
    if (state.correctionCards.length === 0) {
      lines.push("- 暂无记录");
    } else {
      state.correctionCards.forEach((c, idx) => {
        lines.push(
          `### ${idx + 1}. ${c.nodeLabel} (${c.score}分)`,
          `- **我的表述**：${c.userView}`,
          `- **诊断盲区**：${c.blindSpot}`,
          `- **标准要点**：${c.expertFix.replace(/\n/g, " ")}`,
          ""
        );
      });
    }
    downloadFile(`${state.graph.title}_复习笔记.md`, lines.join("\n"), "text/markdown;charset=utf-8");
  }

  function exportAnkiCards() {
    if (!state.graph) return;
    const rows = ["#separator:tab", "#html:false"];
    state.graph.nodes.forEach((n) => {
      rows.push(
        `${n.feynman_opening.replace(/\t/g, " ")}\t核心意思：${n.summary.replace(/\t/g, " ")} | 易错点：${n.pitfall.replace(/\t/g, " ")}`
      );
    });
    downloadFile(`${state.graph.title}_Anki闪卡.txt`, rows.join("\n"), "text/plain;charset=utf-8");
  }

  function downloadFile(filename, content, mime) {
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }

  async function handleGenerateCustomGraph() {
    if (el("btnGenerateGraph").disabled) return;
    const text = el("customTextInput").value.trim();
    const title = el("customTitleInput").value.trim();
    if (text.length < 20) {
      alert("请粘贴至少 20 字的讲义或笔记内容！");
      return;
    }

    const btn = el("btnGenerateGraph");
    btn.disabled = true;
    btn.textContent = "正在生成图谱...";

    try {
      let graphToApply = null;
      try {
        const resp = await backendFetch("/api/generate-graph", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            text,
            title,
            llm_config: state.llmConfig.api_key ? state.llmConfig : null,
          }),
        });
        if (!resp.ok) throw new Error("static_mode");
        const res = await resp.json();
        if (res.ok && res.data && res.data.graph) {
          graphToApply = res.data.graph;
        }
      } catch (_) {
        if (window.FeynMapEngine) {
          const built = await window.FeynMapEngine.generateGraphInBrowser(
            text,
            title,
            state.llmConfig.api_key ? state.llmConfig : null
          );
          graphToApply = built.graph;
        }
      }
      if (!graphToApply) {
        alert("生成失败，请检查输入文本！");
        return;
      }
      state.activePresetId = "";
      state.activeSavedId = "";
      renderPresetTabs();
      renderSavedLectureTabs();
      state.chatHistories = {};
      el("importModal").classList.remove("open");
      await applyNewGraph(graphToApply, true);
    } catch (err) {
      alert("请求异常：" + err.message);
    } finally {
      btn.disabled = false;
      btn.textContent = "生成知识图谱";
    }
  }

  async function runAutomatedTestsInModal() {
    const container = el("testCasesContainer");
    const subtitle = el("testSummarySubtitle");
    container.innerHTML = `<div style="color:var(--text-muted);">正在运行单元测试...</div>`;

    try {
      let rep = null;
      try {
        const resp = await backendFetch("/api/run-tests");
        if (!resp.ok) throw new Error("static_mode");
        const data = await resp.json();
        if (data.ok && data.report) rep = data.report;
      } catch (_) {
        if (window.FeynMapEngine) {
          rep = window.FeynMapEngine.runTestSuiteInBrowser();
        }
      }
      if (rep) {
        subtitle.textContent="实际通过 "+rep.passed+" / "+rep.total+" 项，耗时 "+rep.total_duration_ms+" ms";
        container.innerHTML = "";
        const CN_TITLES = {
          test_01_extract_json_with_markdown_and_trailing_commas: "01 · 大模型返回格式容错与 JSON 提取",
          test_02_validate_and_repair_dangling_and_self_loop_edges: "02 · 异常连线剔除与图谱结构自动修复",
          test_03_auto_connect_isolated_nodes: "03 · 孤立知识点自动重连防丢失",
          test_04_cycle_detection_and_dag_enforcement: "04 · 知识依赖死循环（环路）检测与破环",
          test_05_topological_learning_path_recommendation: "05 · 拓扑排序「建议先学」路径推荐算法",
          test_06_document_chunking_boundary_and_sampling: "06 · 过短文本拦截与超长讲义智能分段",
          test_07_feynman_evaluation_discrimination: "07 · 费曼评分区分度（识破敷衍与照抄定义）",
          test_08_local_graph_extraction_from_raw_notes: "08 · 自定义讲义离线抽取连通知识图谱",
          test_09_university_lecture_cleaning_and_graph_generation: "09 · 在线大学讲义检索清洗与费曼图谱生成",
          test_10_semantic_topology_non_formulaic_diversity: "10 · 跨学科非对称语义拓扑与命题追问多样性",
        };
        rep.cases.forEach((c) => {
          const row = document.createElement("div");
          row.className = "test-case-row";
          const titleCn = CN_TITLES[c.id] || c.id;
          const cleanDesc = (c.description || "").replace(/^测试[：:]\s*/, "");
          row.innerHTML = `
            <div>
              <div style="font-weight:700; color:#f8fafc;">${escapeHtml(titleCn)}</div>
              <div style="font-size:12px; color:var(--text-muted); margin-top:2px;">${escapeHtml(cleanDesc)}</div>
            </div>
            <span class="badge-pass" style="color:${c.status==="PASS"?"#6ee7b7":"#fda4af"}">${c.status==="PASS"?"✓ 通过":"× 未通过"} · ${c.duration_ms}ms</span>
          `;
          container.appendChild(row);
        });
      }
    } catch (err) {
      container.innerHTML = `<div style="color:var(--weak);">运行失败: ${escapeHtml(err.message)}</div>`;
    }
  }

  function bindEvents() {
    // 发送费曼讲解
    el("btnSendFeynman").addEventListener("click", submitFeynmanExplanation);
    el("feynmanInput").addEventListener("keydown", (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key === "Enter") {
        e.preventDefault();
        submitFeynmanExplanation();
      }
    });

    // 重来当前节点对话
    el("btnResetNodeChat").addEventListener("click", () => {
      if (!state.selectedNodeId || !state.graph) return;
      const node = state.graph.nodes.find((n) => n.id === state.selectedNodeId);
      if (!node) return;
      speech.reset(); coach.reset();
      state.scaffoldLevels[node.id] = 0;
      const isRev = Boolean(state.reverseModeNodes[node.id]);
      state.chatHistories[node.id] = [
        {
          role: isRev ? "challenge" : "student",
          content: isRev ? buildFlawedStudentClaim(node) : node.feynman_opening,
        },
      ];
      updateScaffoldAndModeUI(node);
      renderChatMessages();
    });

    // 切换「给学弟挑刺（反转找茬模式）」与「三级渐进认知支架提示」
    if (el("btnToggleReverseMode")) {
      el("btnToggleReverseMode").addEventListener("click", toggleReverseMode);
    }
    if (el("btnScaffoldHint")) {
      el("btnScaffoldHint").addEventListener("click", triggerScaffoldHint);
    }

    // 保存当前讲义与费曼测试进度
    if (el("btnSaveCurrentLecture")) {
      el("btnSaveCurrentLecture").addEventListener("click", saveCurrentLecture);
    }

    // 在线搜索大学讲义弹窗
    el("btnOpenSearchModal").addEventListener("click", () => {
      el("searchModal").classList.add("open");
      el("lectureSearchInput").focus();
    });
    el("btnCloseSearchModal").addEventListener("click", () => {
      el("searchModal").classList.remove("open");
    });
    el("btnDoLectureSearch").addEventListener("click", () => performLectureSearch());
    el("lectureSearchInput").addEventListener("keydown", (e) => {
      if (e.key === "Enter") {
        e.preventDefault();
        performLectureSearch();
      }
    });

    // 导入新讲义弹窗
    el("btnOpenImportModal").addEventListener("click", () => {
      speech.reset();
      el("importModal").classList.add("open");
    });
    el("btnCloseImportModal").addEventListener("click", () => {
      el("importModal").classList.remove("open");
    });
    el("btnCancelImport").addEventListener("click", () => {
      el("importModal").classList.remove("open");
    });
    el("btnGenerateGraph").addEventListener("click", handleGenerateCustomGraph);

    window.FeynCourseware.bind();

    // 错题本弹窗
    el("btnOpenCardsModal").addEventListener("click", () => {
      renderCorrectionCardsModal();
      el("cardsModal").classList.add("open");
    });
    el("btnCloseCardsModal").addEventListener("click", () => {
      el("cardsModal").classList.remove("open");
    });
    el("btnExportMd").addEventListener("click", exportMarkdownNotes);
    el("btnExportAnki").addEventListener("click", exportAnkiCards);

    // 工程测试弹窗
    el("btnOpenTests").addEventListener("click", () => {
      el("testsModal").classList.add("open");
      runAutomatedTestsInModal();
    });
    el("btnCloseTestsModal").addEventListener("click", () => {
      el("testsModal").classList.remove("open");
    });
    el("btnRunTestsNow").addEventListener("click", runAutomatedTestsInModal);

    // API 设置弹窗
    el("btnOpenApiModal").addEventListener("click", () => {
      speech.reset();
      el("apiProviderSelect").value = state.llmConfig.provider;
      el("apiModelInput").value = state.llmConfig.model;
      el("apiBaseUrlInput").value = state.llmConfig.base_url;
      el("apiKeyInput").value = state.llmConfig.api_key;
      el("apiModal").classList.add("open");
    });
    el("btnCloseApiModal").addEventListener("click", () => {
      el("apiModal").classList.remove("open");
    });

    const providerDefaults = {
      zhipu: {
        model: "glm-4-flash",
        base_url: "https://open.bigmodel.cn/api/paas/v4/chat/completions",
      },
      siliconflow: {
        model: "Qwen/Qwen2.5-7B-Instruct",
        base_url: "https://api.siliconflow.cn/v1/chat/completions",
      },
      deepseek: {
        model: "deepseek-chat",
        base_url: "https://api.deepseek.com/chat/completions",
      },
      qwen: {
        model: "qwen-turbo",
        base_url: "https://dashscope.aliyuncs.com/compatible-mode/v1/chat/completions",
      },
    };

    el("apiProviderSelect").addEventListener("change", (e) => {
      const p = e.target.value;
      if (providerDefaults[p]) {
        el("apiModelInput").value = providerDefaults[p].model;
        el("apiBaseUrlInput").value = providerDefaults[p].base_url;
      }
    });

    el("btnSaveApiKey").addEventListener("click", () => {
      state.llmConfig.provider = el("apiProviderSelect").value;
      state.llmConfig.model = el("apiModelInput").value.trim();
      state.llmConfig.base_url = el("apiBaseUrlInput").value.trim();
      state.llmConfig.api_key = el("apiKeyInput").value.trim();

      localStorage.setItem("feynmap_provider", state.llmConfig.provider);
      localStorage.setItem("feynmap_model", state.llmConfig.model);
      localStorage.setItem("feynmap_base_url", state.llmConfig.base_url);
      sessionStorage.setItem("feynmap_api_key", state.llmConfig.api_key);

      updateEngineStatusPill();
      el("apiModal").classList.remove("open");
    });

    el("btnClearApiKey").addEventListener("click", () => {
      state.llmConfig.api_key = "";
      el("apiKeyInput").value = "";
      sessionStorage.removeItem("feynmap_api_key");
      updateEngineStatusPill();
      el("apiModal").classList.remove("open");
    });

    // 画布控制（仅保留「居中」按钮，一键复位排版与视角；滚轮负责缩放）
    if (el("btnZoomReset")) {
      el("btnZoomReset").addEventListener("click", () => {
        computeLayeredLayout();
        centerViewport();
        renderGraphSvg();
      });
    }

    const svgContainer = el("svgContainer");
    let touch;
    svgContainer.addEventListener("touchstart",e=>{
      if(e.touches.length===1){
        const t=e.touches[0];
        touch={x:t.clientX,y:t.clientY,id:e.target.closest(".graph-node")?.dataset.nodeId,
          tx:state.transform.x,ty:state.transform.y};
      } else if(e.touches.length===2){
        const [a,b]=e.touches,r=svgContainer.getBoundingClientRect();
        touch={dist:Math.hypot(a.clientX-b.clientX,a.clientY-b.clientY)||1,scale:state.transform.scale,
          x:((a.clientX+b.clientX)/2-r.left-state.transform.x)/state.transform.scale,
          y:((a.clientY+b.clientY)/2-r.top-state.transform.y)/state.transform.scale};
      }
    },{passive:true});
    svgContainer.addEventListener("touchmove",e=>{
      if(!touch)return;
      const [a,b]=e.touches;
      if(touch.dist && b){
        const r=svgContainer.getBoundingClientRect();
        const scale=Math.max(.14,Math.min(2.6,touch.scale*Math.hypot(a.clientX-b.clientX,a.clientY-b.clientY)/touch.dist));
        state.transform={scale,x:(a.clientX+b.clientX)/2-r.left-touch.x*scale,y:(a.clientY+b.clientY)/2-r.top-touch.y*scale};
      } else if(!touch.dist && a) {
        const dx=a.clientX-touch.x,dy=a.clientY-touch.y;
        if(Math.hypot(dx,dy)>7)touch.id=null;
        state.transform.x=touch.tx+dx;state.transform.y=touch.ty+dy;
      }
      applyViewportTransform();
    },{passive:true});
    svgContainer.addEventListener("touchcancel",()=>touch=null);
    svgContainer.addEventListener("touchend",e=>{
      if(e.cancelable)e.preventDefault();
      if(touch?.id){selectNode(touch.id);if(matchMedia("(max-width:850px)").matches)study.show("teach");}
      touch=null;
    },{passive:false});
    svgContainer.addEventListener("mousedown", (e) => {
      if (state.draggingNodeId) return;
      state.panning = true;
      state.panStart = {
        x: e.clientX - state.transform.x,
        y: e.clientY - state.transform.y,
      };
    });

    window.addEventListener("mousemove", (e) => {
      if (state.draggingNodeId) {
        const pt = clientToGraphCoords(e.clientX, e.clientY);
        state.nodePositions[state.draggingNodeId] = {
          x: pt.x - state.dragOffset.x,
          y: pt.y - state.dragOffset.y,
        };
        renderGraphSvg();
      } else if (state.panning) {
        state.transform.x = e.clientX - state.panStart.x;
        state.transform.y = e.clientY - state.panStart.y;
        applyViewportTransform();
      }
    });

    window.addEventListener("mouseup", () => {
      state.draggingNodeId = null;
      state.panning = false;
    });

    svgContainer.addEventListener(
      "wheel",
      (e) => {
        e.preventDefault();
        const factor = e.deltaY < 0 ? 1.09 : 0.91;
        state.transform.scale = Math.max(0.4, Math.min(2.4, state.transform.scale * factor));
        applyViewportTransform();
      },
      { passive: false }
    );
  }

  function escapeHtml(str) {
    return String(str || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  document.addEventListener("DOMContentLoaded", init);
})();

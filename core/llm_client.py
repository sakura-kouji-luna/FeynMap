"""
FeynMap 国内大模型统一客户端与离线智能生成器
支持平台（均兼容 OpenAI Chat Completions 协议，国内免代理直连）：
- zhipu: 智谱 BigModel (默认模型 glm-4-flash，官方永久免费)
- siliconflow: 硅基流动 SiliconFlow (默认模型 Qwen/Qwen2.5-7B-Instruct，官方免费模型)
- deepseek: DeepSeek 官方 API (deepseek-chat)
- qwen: 阿里云百炼 (qwen-plus / qwen-turbo)
- custom: 任意 OpenAI 兼容接口

安全策略：
- 严禁在代码库中硬编码 API Key。
- 优先从服务端环境变量或本地 .env（已列入 .gitignore）读取，也支持用户在网页弹窗临时传入会话级 Key。
- 当未配置 API Key 或网络异常时，自动平滑降级至「本地结构化抽取 + 启发式费曼评估引擎」，保证现场演示 100% 可用。
"""

from __future__ import annotations
import json
import os
import re
import ssl
import urllib.error
import urllib.request
from typing import Any, Dict, List, Optional, Tuple

from core.graph_engine import (
    analyze_topology_and_recommend,
    chunk_document_text,
    evaluate_feynman_heuristic,
    extract_json_from_text,
    validate_and_repair_graph,
)
from core.semantic_graph import (
    classify_node_category,
    craft_bespoke_feynman_question,
    extract_authentic_pitfall,
    infer_semantic_edges,
)


PROVIDER_PRESETS: Dict[str, Dict[str, str]] = {
    "zhipu": {
        "name": "智谱清言 BigModel (GLM-4-Flash 永久免费)",
        "base_url": "https://open.bigmodel.cn/api/paas/v4/chat/completions",
        "default_model": "glm-4-flash",
        "env_key": "ZHIPU_API_KEY",
    },
    "siliconflow": {
        "name": "硅基流动 SiliconFlow (Qwen2.5-7B 免费模型)",
        "base_url": "https://api.siliconflow.cn/v1/chat/completions",
        "default_model": "Qwen/Qwen2.5-7B-Instruct",
        "env_key": "SILICONFLOW_API_KEY",
    },
    "deepseek": {
        "name": "DeepSeek 官方 API",
        "base_url": "https://api.deepseek.com/chat/completions",
        "default_model": "deepseek-chat",
        "env_key": "DEEPSEEK_API_KEY",
    },
    "qwen": {
        "name": "阿里云百炼 / 通义千问",
        "base_url": "https://dashscope.aliyuncs.com/compatible-mode/v1/chat/completions",
        "default_model": "qwen-turbo",
        "env_key": "DASHSCOPE_API_KEY",
    },
}


def load_local_env(env_path: str = ".env") -> None:
    """轻量读取本地 .env 文件到环境变量（不依赖第三方 python-dotenv 包）。"""
    if not os.path.exists(env_path):
        return
    try:
        with open(env_path, "r", encoding="utf-8") as f:
            for line in f:
                line = line.strip()
                if not line or line.startswith("#") or "=" not in line:
                    continue
                k, v = line.split("=", 1)
                k = k.strip()
                v = v.strip().strip("'").strip('"')
                if k and v and k not in os.environ:
                    os.environ[k] = v
    except Exception:
        pass


def resolve_llm_config(override: Optional[Dict[str, str]] = None) -> Dict[str, str]:
    """解析当前生效的大模型提供商、Endpoint、Model 与 API Key。"""
    load_local_env()
    override = override or {}

    provider = (
        override.get("provider")
        or os.environ.get("FEYNMAP_PROVIDER")
        or "zhipu"
    ).strip().lower()

    preset = PROVIDER_PRESETS.get(provider, PROVIDER_PRESETS["zhipu"])
    base_url = (
        override.get("base_url")
        or os.environ.get("FEYNMAP_BASE_URL")
        or preset["base_url"]
    ).strip()
    model = (
        override.get("model")
        or os.environ.get("FEYNMAP_MODEL")
        or preset["default_model"]
    ).strip()

    api_key = (
        override.get("api_key")
        or os.environ.get("FEYNMAP_API_KEY")
        or os.environ.get(preset["env_key"])
        or ""
    ).strip()

    # 如果默认 provider 没配 key，自动扫描其他已配置环境变量的国内平台
    if not api_key:
        for p_id, p_info in PROVIDER_PRESETS.items():
            candidate = os.environ.get(p_info["env_key"], "").strip()
            if candidate:
                provider = p_id
                base_url = p_info["base_url"]
                model = p_info["default_model"]
                api_key = candidate
                break

    return {
        "provider": provider,
        "provider_name": PROVIDER_PRESETS.get(provider, {}).get("name", "自定义 OpenAI 兼容接口"),
        "base_url": base_url,
        "model": model,
        "api_key": api_key,
    }


def call_chat_completion(
    messages: List[Dict[str, str]],
    config: Dict[str, str],
    temperature: float = 0.3,
    timeout: int = 35,
) -> str:
    """调用国内兼容 OpenAI 格式的大模型接口，返回 assistant 文本内容。"""
    api_key = config.get("api_key", "").strip()
    if not api_key:
        raise RuntimeError("未检测到 API Key")

    payload = {
        "model": config["model"],
        "messages": messages,
        "temperature": temperature,
    }

    data_bytes = json.dumps(payload, ensure_ascii=False).encode("utf-8")
    req = urllib.request.Request(
        config["base_url"],
        data=data_bytes,
        headers={
            "Content-Type": "application/json; charset=utf-8",
            "Authorization": f"Bearer {api_key}",
            "User-Agent": "FeynMap/1.0",
        },
        method="POST",
    )

    ctx = ssl.create_default_context()
    try:
        with urllib.request.urlopen(req, context=ctx, timeout=timeout) as resp:
            body = resp.read().decode("utf-8", errors="replace")
            parsed = json.loads(body)
            return parsed["choices"][0]["message"]["content"]
    except urllib.error.HTTPError as e:
        err_body = ""
        try:
            err_body = e.read().decode("utf-8", errors="replace")[:300]
        except Exception:
            pass
        raise RuntimeError(f"大模型 API HTTP {e.code}: {err_body or e.reason}") from e
    except Exception as e:
        raise RuntimeError(f"大模型接口调用异常: {str(e)}") from e


# 严禁作为知识图谱节点名称的空泛词、百科属性词或句首动词短语
INVALID_NODE_LABELS = {
    "中文名", "外文名", "英文名", "简称", "别名", "又称", "拼音", "外文缩写",
    "属性", "分类", "类型", "学科", "领域", "出处", "作者", "时间", "提出者",
    "概念总论与核心定义", "概念总论", "核心定义", "概述", "简介", "导论", "引言",
    "定义", "描述", "功能", "结构", "组成", "构成", "特点", "特征", "性质",
    "优点", "缺点", "优缺点", "优势", "劣势", "局限", "局限性", "不足",
    "历史", "发展史", "沿革", "背景", "演进", "现状", "趋势", "未来",
    "应用", "用途", "意义", "影响", "作用", "价值", "评价", "例子", "示例",
    "总结", "小结", "参见", "参考文献", "参考资料", "外部链接", "注释",
}

BAD_LABEL_PREFIXES = (
    "减少", "增加", "提供", "支持", "允许", "使用", "通过", "用于", "具有",
    "包括", "包含", "可以", "能够", "使得", "实现", "为了", "由于", "因为",
    "因此", "所以", "此外", "另外", "例如", "比如", "其中", "如果", "当",
    "在", "从", "对", "把", "被", "将", "根据", "按照", "所谓", "简而言之",
)


def _clean_concept_label(raw_label: str) -> str:
    """清洗候选节点标题：剥离外文括号、解释性长括号、残缺半括号、序号前缀与多余标点。"""
    if not raw_label:
        return ""
    s = raw_label.strip()
    # 剥离超过4字或含外文/解释说明的括号，保留极短核心缩写如 (DDL) / (MVCC) / (2PL) / (i+1)
    s = re.sub(r"[（(][^）)]{5,}[）)]", "", s)
    s = re.sub(r"[（(][^）)]*(?:英语|英文|缩写|简称|音标|读音|又译|即|如)[^）)]*[）)]", "", s)
    # 剥离未闭合的左括号及后续残缺内容
    s = re.sub(r"[（(][^）)]*$", "", s)
    s = re.sub(r"^[^（(]*[）)]", "", s)
    # 剥离前导序号与符号
    s = re.sub(r"^(?:#+|\d+[\.\、\s]+|[一二三四五六七八九十]+[\.\、\s]+|[•·\-—_]+\s*)", "", s)
    s = re.sub(r"\s+", " ", s)
    s = s.strip(" ：:，,。；;“”\"'「」『』《》【】[]")
    return s.strip()


def _is_valid_concept_label(label: str) -> bool:
    """判断清洗后的标题是否是一个合格的学科知识图谱节点名（拒绝属性废话、空泛标题与残句）。"""
    if not label or len(label) < 2 or len(label) > 16:
        return False
    if label in INVALID_NODE_LABELS:
        return False
    if any(label.startswith(p) for p in BAD_LABEL_PREFIXES):
        return False
    if any(label.startswith(p) for p in ("来", "以", "由", "如", "且", "或", "并", "而", "但", "则")):
        return False
    if any(label.endswith(s) for s in ("的", "了", "着", "过", "是", "为", "有", "中", "等", "来", "去")):
        return False
    # 拦截类似“差异来区别词义的音位”这种带“来...的”的动词修饰长定语残句
    if re.search(r"(?:来|去|以|去|所).+的", label):
        return False
    if not re.search(r"[\u4e00-\u9fa5A-Za-z]", label):
        return False
    return True


def _extract_clean_keywords(desc: str, main_label: str) -> List[str]:
    """从段落描述中提取纯正的 2~6 字专业术语关键词，剔除“如汉语”、“且词义不同”等带连词/虚词的碎句。"""
    kws: List[str] = []

    # 1. 优先提取引号内的专有概念词
    for q in re.findall(r"[“「『]([^”」』]{2,7})[”」』]", desc):
        q_clean = re.sub(r"^(?:如|即|或|且|与|和|所谓)", "", q.strip())
        if 2 <= len(q_clean) <= 7 and q_clean != main_label and q_clean not in kws:
            if not any(ch in q_clean for ch in "，。；：、！？"):
                kws.append(q_clean)

    # 2. 提取括号内的简短核心概念或缩写（排除“如...”举例括号）
    for p in re.findall(r"[（(]([^）)]{2,6})[）)]", desc):
        p_clean = p.strip()
        if not re.match(r"^(?:如|即|例如|比如|又称|又译|简称|缩写)", p_clean):
            if 2 <= len(p_clean) <= 6 and p_clean != main_label and p_clean not in kws:
                kws.append(p_clean)

    # 3. 按标点与常见虚词/动词切分，提取干净的名词性短语
    tokens = re.split(
        r"[，,。、；;：:\s（）()“”\"「」『』《》\[\]]+|(?:是指|指的是|定义为|称为|分为|包括|包含|或者|以及|通过|利用|采用|具有|可以|能够|必须|如果|因此|其中|例如|比如|如|且|或|与|和|及|的|了|在|对|把|被|将|由|从|以|而|但|则|即)",
        desc,
    )
    stop_tokens = {
        "一个", "一种", "一些", "这个", "这种", "这些", "同一", "不同",
        "主要", "基本", "核心", "重要", "一般", "通常", "往往", "可能",
        "过程", "结果", "情况", "方面", "问题", "关系", "作用", "功能",
    }
    for tok in tokens:
        t = tok.strip()
        if 2 <= len(t) <= 6 and t != main_label and t not in kws and t not in stop_tokens and t not in INVALID_NODE_LABELS:
            if _is_valid_concept_label(t):
                kws.append(t)
        if len(kws) >= 5:
            break

    if not kws:
        kws.append(main_label)
    return kws[:5]


def build_local_graph_from_text(text: str, custom_title: str = "") -> Dict[str, Any]:
    """
    本地确定性结构化图谱抽取器（去噪增强版）。
    支持从在线检索的大学讲义或自由课堂笔记中，过滤“中文名/外文名/功能/描述/优点”等空泛词，
    精准提取 8~12 个纯正的学科专业概念节点、多层依赖边及多样化费曼测试题。
    """
    # 预先清理全文中的冗长外文注音括号，防止任何截断产生“（英语”残余
    cleaned_full_text = re.sub(
        r"[（(][^）)]*(?:英语|英文|缩写|简称|拉丁|日语|德语|法语|音标|又译)[^）)]*[）)]",
        "",
        text,
    )
    lines = [ln.strip() for ln in re.split(r"\n+", cleaned_full_text) if ln.strip()]
    title = _clean_concept_label(custom_title)
    if not title:
        first_line = _clean_concept_label(lines[0]) if lines else "自定义学习资料"
        title = (first_line[:20] + " · 知识图谱") if len(first_line) <= 24 else "大学讲义概念依赖图谱"

    candidates: List[Tuple[str, str]] = []

    # 第一步：扫描「Markdown 章节标题 + 紧随其后的正文段落」以及「概念：解释」格式
    i = 0
    while i < len(lines):
        ln = lines[i]
        if ln.startswith("# ") and i == 0:
            i += 1
            continue

        m_sec = re.match(r"^(#{2,4})\s*(.+)$", ln)
        if m_sec:
            sec_title = _clean_concept_label(m_sec.group(2))
            body_parts: List[str] = []
            j = i + 1
            while j < len(lines) and not lines[j].startswith("#"):
                if len(lines[j]) >= 12:
                    body_parts.append(lines[j])
                if len(body_parts) >= 2:
                    break
                j += 1

            full_body = " ".join(body_parts).strip()
            if full_body and _is_valid_concept_label(sec_title):
                candidates.append((sec_title, full_body))
            elif full_body:
                # 若章节标题是“功能/结构/描述”等被过滤的空泛词，则从该节正文中挖掘带引号或“XX是指”的真概念
                for sent in re.split(r"[。！？；\n]+", full_body):
                    m_sub = re.search(
                        r"([A-Za-z0-9\u4e00-\u9fa5]{2,12})\s*(?:是指|指的是|称为|定义为|即|包括)",
                        sent,
                    )
                    if m_sub:
                        sub_lbl = _clean_concept_label(m_sub.group(1))
                        if _is_valid_concept_label(sub_lbl):
                            candidates.append((sub_lbl, sent.strip()))
            i = j
            continue

        m_colon = re.match(r"^(?:\d+[\.\、]\s*)?([^：:\n]{2,16})[：:]\s*(.{14,})$", ln)
        if m_colon:
            c_lbl = _clean_concept_label(m_colon.group(1))
            c_desc = m_colon.group(2).strip()
            if _is_valid_concept_label(c_lbl):
                candidates.append((c_lbl, c_desc))
        i += 1

    # 第二步：若有效概念节点不足 10 个，从正文定义句中提取（注意：严禁用单字字符集切分以免劈断“数据表/指针/数据包”）
    if len(candidates) < 10:
        sentences = [
            s.strip()
            for s in re.split(r"[。！？；\n]+", cleaned_full_text)
            if len(s.strip()) >= 18 and not s.strip().startswith("#")
        ]
        for sent in sentences:
            if len(candidates) >= 14:
                break
            # 优先匹配 “XX是指 / XX称为 / XX定义为 / 所谓“XX””
            m_def = re.search(
                r"(?:所谓)?[“「『《]?([A-Za-z0-9\u4e00-\u9fa5\+]{2,12})[”」』》]?\s*(?:是指|指的是|定义为|又称为|简称为|是一种|是一类|是用来)",
                sent,
            )
            if m_def:
                lbl = _clean_concept_label(m_def.group(1))
                if _is_valid_concept_label(lbl):
                    candidates.append((lbl, sent))
                    continue

            # 其次匹配书名号/引号中的核心专业术语
            quoted = re.findall(r"[「『“《]([^」』”》]{2,10})[」』”》]", sent)
            for q_term in quoted:
                lbl = _clean_concept_label(q_term)
                if _is_valid_concept_label(lbl):
                    candidates.append((lbl, sent))
                    break

    # 去重并构建高质量知识点节点（基于语义角色分类 + 原生避坑提取 + 命题拆解式费曼提问）
    unique_nodes: List[Dict[str, Any]] = []
    seen_labels = set()
    est_total = min(12, len(candidates))

    for idx, (lbl, desc) in enumerate(candidates):
        clean_lbl = _clean_concept_label(lbl)
        if not _is_valid_concept_label(clean_lbl) or clean_lbl in seen_labels:
            continue
        seen_labels.add(clean_lbl)
        nid = f"n{len(unique_nodes) + 1}"
        summary_clean = re.sub(r"\s+", " ", desc).strip()[:175]
        cat = classify_node_category(clean_lbl, summary_clean, len(unique_nodes), est_total)
        kws = _extract_clean_keywords(desc, clean_lbl)

        prev_lbl = unique_nodes[-1]["label"] if unique_nodes else ""
        pitfall_text = extract_authentic_pitfall(clean_lbl, summary_clean, kws[:5])
        feynman_q = craft_bespoke_feynman_question(
            course_title=title,
            node_idx=len(unique_nodes),
            label=clean_lbl,
            desc=summary_clean,
            kws=kws[:5],
            upstream_label=prev_lbl,
        )
        demo_ans = (
            f"简单来说，可以把「{clean_lbl}」打个比方来理解：{summary_clean[:95]}；"
            f"所以只要抓住『{'、'.join(kws[:3])}』这几个支点并注意边界限制，就能彻底掌握它了！"
        )

        unique_nodes.append(
            {
                "id": nid,
                "label": clean_lbl,
                "category": cat,
                "summary": summary_clean,
                "source_quote": summary_clean[:95],
                "pitfall": pitfall_text,
                "feynman_opening": feynman_q,
                "keywords": kws[:5],
                "difficulty": 2 + (len(unique_nodes) % 3),
                "mastery": "untested",
                "score": 0,
                "demo_good_answer": demo_ans,
            }
        )
        if len(unique_nodes) >= 12:
            break

    # A short handout may contain just one real concept.
    if not unique_nodes:
        summary = re.sub(r"\s+", " ", text).strip()[:175]
        unique_nodes.append({
            "id": "n1", "label": title[:20], "category": "core",
            "summary": summary, "source_quote": summary[:95],
            "pitfall": "注意区分讲义中的前提和结论。",
            "feynman_opening": "你能结合一个例子讲讲这段材料的主要结论和适用条件吗？",
            "keywords": _extract_clean_keywords(summary, title)[:5],
            "difficulty": 2, "mastery": "untested", "score": 0,
        })

    # 通过语义亲和度与引用关系构建非对称有机图谱拓扑（告别死板双轨平行线）
    edges = infer_semantic_edges(unique_nodes, course_title=title)

    return {
        "title": title,
        "summary": f"从讲义资料（共 {len(text)} 字）中自动抽取的 {len(unique_nodes)} 个核心知识点与多层依赖图谱。",
        "nodes": unique_nodes,
        "edges": edges,
    }


def generate_knowledge_graph(
    raw_text: str,
    title_hint: str = "",
    llm_override: Optional[Dict[str, str]] = None,
) -> Dict[str, Any]:
    """
    主入口：将用户输入的课件/笔记文本转化为经过 Schema 校验和拓扑分析的知识图谱。
    优先调用配置的国内大模型 API；若未配置 Key 或调用失败，自动切换本地结构化抽取引擎并记录状态。
    """
    sampled_text, chunk_meta = chunk_document_text(raw_text)
    config = resolve_llm_config(llm_override)
    engine_used = "local_structured_extractor"
    llm_error = None

    raw_graph: Optional[Dict[str, Any]] = None

    if config.get("api_key"):
        system_prompt = (
            "你是一个严谨的学科知识图谱架构师与费曼学习法导师。"
            "请从用户提供的课程资料中抽取 10 到 12 个具体的学科专业概念节点，以及它们之间的前置依赖、包含或易混对比关系。"
            "注意：严禁将“中文名、外文名、简介、概述、定义、历史、功能、描述、结构、优点、缺点”等属性词或空泛章节词作为节点名称！"
            "必须严格只输出合法的 JSON 对象，不要包含任何多余解释文字。JSON Schema 如下：\n"
            "{\n"
            '  "title": "课程/专题名称",\n'
            '  "summary": "一句话核心脉络总结",\n'
            '  "nodes": [\n'
            "    {\n"
            '      "id": "n1",\n'
            '      "label": "概念短名称(2-10字)",\n'
            '      "category": "prerequisite | core | confusable | application",\n'
            '      "summary": "概念核心原理解释(50-100字)",\n'
            '      "source_quote": "资料中的对应原文或依据简述",\n'
            '      "pitfall": "初学者最容易踩的坑或混淆点",\n'
            '      "feynman_opening": "扮演好奇学弟发起的第一句追问（要求每个节点提问角度各不相同：可采用思想实验反问、故意提出直觉误解求纠偏、易混概念对比辨析、抽掉某个条件看后果、或现实案例破题等多样化问法，切忌所有节点使用相同的提问句式模板！）",\n'
            '      "keywords": ["关键词1", "关键词2", "关键词3"],\n'
            '      "difficulty": 3\n'
            "    }\n"
            "  ],\n"
            '  "edges": [\n'
            "    {\n"
            '      "id": "e1",\n'
            '      "source": "n1",\n'
            '      "target": "n2",\n'
            '      "relation": "prerequisite | part_of | confused_with",\n'
            '      "label": "具体学科演进关系短语(2-6字，如:词元输入/推翻魔弹论/消除传递依赖/权利外观，切忌全写千篇一律的前置依赖！)"\n'
            "    }\n"
            "  ]\n"
            "}"
        )
        user_prompt = f"专题提示：{title_hint or '自动识别'}\n\n学习资料内容：\n{sampled_text}"
        try:
            content = call_chat_completion(
                messages=[
                    {"role": "system", "content": system_prompt},
                    {"role": "user", "content": user_prompt},
                ],
                config=config,
                temperature=0.2,
            )
            raw_graph = extract_json_from_text(content)
            engine_used = f"cloud_llm ({config['provider']}:{config['model']})"
        except Exception as exc:
            llm_error = str(exc)

    if raw_graph is None:
        raw_graph = build_local_graph_from_text(sampled_text, title_hint)

    repaired_graph, warnings = validate_and_repair_graph(raw_graph)
    topology = analyze_topology_and_recommend(repaired_graph)

    return {
        "graph": repaired_graph,
        "topology": topology,
        "meta": {
            "engine": engine_used,
            "chunk_info": chunk_meta,
            "schema_warnings": warnings,
            "llm_fallback_reason": llm_error,
        },
    }


def evaluate_feynman_turn(
    node: Dict[str, Any],
    user_explanation: str,
    history: List[Dict[str, str]],
    confusable_nodes: Optional[List[Dict[str, Any]]] = None,
    llm_override: Optional[Dict[str, str]] = None,
) -> Dict[str, Any]:
    """
    主入口：对用户在费曼挑战中的解释进行双角色处理（幕后导师三维评分 + 前台学弟追问）。
    优先使用配置的国内大模型 API；若未配置或超时则平滑降级到本地启发式评估引擎。
    """
    config = resolve_llm_config(llm_override)
    round_num = max(1, (len(history) // 2) + 1)

    if config.get("api_key"):
        conf_names = "、".join(n.get("label", "") for n in (confusable_nodes or []) if n.get("label"))
        system_prompt = (
            "你同时扮演两个角色：\n"
            "1. 【幕后诊断导师】：根据标准概念信息，评估用户（讲解者）的解释是否准确、通俗易懂、逻辑完整，指出亮点与知识盲区。\n"
            "2. 【好奇但容易迷糊的学弟】：根据用户刚刚的解释，继续用自然口语追问一个他没讲透的细节，或故意拿易混概念向他请教区别。\n\n"
            f"当前考核概念：{node.get('label')}\n"
            f"标准原理参考：{node.get('summary')}\n"
            f"核心关键词：{', '.join(node.get('keywords', []))}\n"
            f"常见误区/避坑点：{node.get('pitfall')}\n"
            f"关联易混概念：{conf_names or '无'}\n\n"
            "请严格只输出如下 JSON 格式，不要输出其他解释：\n"
            "{\n"
            '  "accuracy": 0到100整数(准确性),\n'
            '  "simplicity": 0到100整数(通俗度与举例，若直接照抄晦涩定义应扣分),\n'
            '  "completeness": 0到100整数(逻辑完整度),\n'
            '  "overall_score": 0到100整数(综合得分),\n'
            '  "mastery": "weak(<60) | partial(60-84) | mastered(>=85)",\n'
            '  "praise": "肯定用户讲得好的地方(1句话)",\n'
            '  "blind_spot": "指出遗漏点、不严谨处或易错边界(1-2句话)",\n'
            '  "correction_card": {\n'
            '    "user_view": "提炼用户刚才表达中的薄弱点或原话",\n'
            '    "expert_fix": "对应的规范原理与通俗纠错建议"\n'
            "  },\n"
            '  "follow_up_question": "以学弟口吻发起的下一句追问"\n'
            "}"
        )
        messages = [{"role": "system", "content": system_prompt}]
        for h in history[-4:]:
            role = "assistant" if h.get("role") == "student" else "user"
            messages.append({"role": role, "content": str(h.get("content", ""))})
        messages.append({"role": "user", "content": user_explanation})

        try:
            raw_resp = call_chat_completion(messages=messages, config=config, temperature=0.35)
            parsed = extract_json_from_text(raw_resp)
            acc = max(0, min(100, int(parsed.get("accuracy", 70))))
            simp = max(0, min(100, int(parsed.get("simplicity", 70))))
            comp = max(0, min(100, int(parsed.get("completeness", 70))))
            overall = max(0, min(100, int(parsed.get("overall_score", round(acc * 0.45 + simp * 0.3 + comp * 0.25)))))
            mastery = "mastered" if overall >= 85 else ("partial" if overall >= 60 else "weak")
            card = parsed.get("correction_card") if isinstance(parsed.get("correction_card"), dict) else {}
            return {
                "accuracy": acc,
                "simplicity": simp,
                "completeness": comp,
                "overall_score": overall,
                "mastery": mastery,
                "praise": str(parsed.get("praise") or "切入点很清晰！"),
                "blind_spot": str(parsed.get("blind_spot") or node.get("pitfall", "")),
                "correction_card": {
                    "user_view": str(card.get("user_view") or user_explanation),
                    "expert_fix": str(card.get("expert_fix") or f"{node.get('summary')}（注意：{node.get('pitfall')}）"),
                },
                "follow_up_question": str(
                    parsed.get("follow_up_question")
                    or f"那如果结合「{node.get('pitfall')}」来看，实际碰到时该怎么判断呀？"
                ),
                "engine": f"cloud_llm ({config['provider']}:{config['model']})",
            }
        except Exception as exc:
            fallback = evaluate_feynman_heuristic(node, user_explanation, round_num, confusable_nodes)
            fallback["llm_fallback_reason"] = str(exc)
            return fallback

    return evaluate_feynman_heuristic(node, user_explanation, round_num, confusable_nodes)

"""
FeynMap 语义拓扑推理与命题式费曼问题生成引擎 (De-templated Organic Graph Engine v2)
彻底解决规则生成图谱“双轨平行线/长蛇阵”、“连线标签生硬”与“首轮提问套路化”三大痛点：
1. 受控深度（4~5层）非对称有机拓扑：结合语义互引、词根重合度与最大深度约束，自动生成星簇辐射、菱形汇聚、分板块递进等多变图谱形态（如 [1,3,3,2,1]、[1,2,4,2,1]、[2,3,3,2]）。
2. 精准学术关系标签：根据上下游节点的角色与语义自动匹配贴切关系词（如“理论基石”、“批判与演进”、“核心构件”、“概念辨析”），绝不出现截断乱码或满屏“前置依赖”。
3. 命题拆解式费曼提问与原生易错点提取：直接从讲义段落中提取真实转折句、条件句与对比概念生成自然追问。
"""

from __future__ import annotations
import hashlib
import re
from typing import Any, Dict, List, Set, Tuple


def _stable_hash(text: str) -> int:
    return int(hashlib.md5(text.encode("utf-8")).hexdigest()[:8], 16)


def classify_node_category(label: str, desc: str, idx: int, total: int) -> str:
    """根据概念标题与正文语义特征自动判定节点角色。"""
    if re.search(r"与|和|vs|VS|辨析|对比|区分|异同", label):
        return "confusable"
    if re.search(r"基本原则|定义|总论|本质|公理|基础|要素|属性|分类", label) or idx == 0:
        return "prerequisite"
    if re.search(r"应用|诊断|恢复|优化|失灵|演进|实践|校勘|案例|综合|策略|救济|分配", label) or idx >= total - 2:
        return "application"
    if re.search(r"误区|陷阱|谬误|反例|瑕疵|冲突|死锁|异常", label):
        return "confusable"
    return "core"


def extract_authentic_pitfall(label: str, desc: str, kws: List[str]) -> str:
    """优先从讲义段落原文中直接捕获转折、限制、反例与易混警示句。"""
    sentences = [s.strip() for s in re.split(r"[。！？\n]+", desc) if len(s.strip()) >= 12]

    for s in sentences:
        if re.search(r"注意|但|然而|并非|不等于|而非|不能|不可|切勿|必须|充要条件|水火不容|反之|除外|失效|否则", s):
            return s + "。"

    for s in sentences:
        if "；" in s and 18 <= len(s) <= 115:
            return s + "。"

    kw1 = kws[0] if len(kws) > 0 else label
    kw2 = kws[1] if len(kws) > 1 else "适用条件"
    h = _stable_hash(label + desc[:20])
    fallbacks = [
        f"理解「{label}」时，需重点厘清『{kw1}』成立的边界条件，不能脱离『{kw2}』单独套用结论。",
        f"判断「{label}」的关键在于区分表面定义与底层机制（特别是『{kw1}』与『{kw2}』的联动关系）。",
        f"切勿将「{label}」简单等同于字面直觉，分析具体问题时应先核验『{kw1}』是否满足。",
        f"掌握「{label}」的难点在于说清『{kw1}』是如何推导出『{kw2}』的，中间因果环节不可跳步。",
    ]
    return fallbacks[h % len(fallbacks)]


def craft_bespoke_feynman_question(
    course_title: str,
    node_idx: int,
    label: str,
    desc: str,
    kws: List[str],
    upstream_label: str = "",
) -> str:
    """命题拆解式费曼提问器：紧扣段落内的目的、条件、转折或二元对比构造自然口语追问。"""
    clean_lbl = re.sub(r"[（(][^）)]*[）)]", "", label).strip()
    distinct_kws = [k for k in kws if k != clean_lbl and len(k) >= 2]
    kw1 = distinct_kws[0] if len(distinct_kws) >= 1 else clean_lbl
    kw2 = distinct_kws[1] if len(distinct_kws) >= 2 else "底层机制"
    seed = _stable_hash(f"{course_title}::{label}::{node_idx}")
    short_course = re.sub(r"[《》]|·.*|与.*", "", course_title).strip()[:8] or "这门课"

    # 1. 严格匹配双字“为了 / 旨在 / 用以”，避免误匹配“被称为 / 成为”
    m_goal = re.search(r"(?:为了|旨在|用以|专门用来|为消除|为减少|为防止|为解决)([^，,。；;]{4,24})", desc)
    if m_goal and seed % 3 != 0:
        goal_txt = m_goal.group(0).strip()
        goal_templates = [
            f"讲义里提到「{clean_lbl}」主要是{goal_txt}——如果不引入它，用最原始的笨办法硬做会发生什么具体问题？",
            f"为什么「{clean_lbl}」能够做到{goal_txt}？里面的『{kw1}』在这个过程中到底起到了什么决定性作用？",
            f"要实现“{goal_txt}”这个目标，为什么非得设计出「{clean_lbl}」不可？你能拿个通俗例子给我讲透吗？",
        ]
        return goal_templates[seed % len(goal_templates)]

    # 2. 匹配“若...则... / 只有...才...”条件命题
    m_cond = re.search(r"(?:若|如果|只有|当且仅当)([^，,。；;]{4,22}?)(?:时|，|,)(?:则|才|就|即)([^，,。；;]{4,22})", desc)
    if m_cond:
        cond_part = m_cond.group(1).strip()
        res_part = m_cond.group(2).strip()
        cond_templates = [
            f"为什么只有在“{cond_part}”的前提下，才会得出“{res_part}”？如果这个前提条件不成立，结果会怎样？",
            f"关于「{clean_lbl}」，讲义说一旦“{cond_part}”就会“{res_part}”——你能举个具体例子帮我把这个推导串起来吗？",
        ]
        return cond_templates[seed % len(cond_templates)]

    # 3. 匹配标题中的“A与B / A和B”（先剥离末尾的“区分/辨析/对比/异同/关系”）
    pair_candidate = re.sub(r"(?:区分|辨析|对比|异同|关系|比较)$", "", clean_lbl).strip()
    m_pair = re.match(r"^(.{2,9}?)(?:与|和|及|vs|VS)(.{2,9})$", pair_candidate)
    if m_pair:
        a, b = m_pair.group(1).strip(), m_pair.group(2).strip()
        pair_templates = [
            f"「{a}」和「{b}」放在一起时特别容易混——如果遇到具体案例，你靠什么最核心的标尺一眼把它们区分开？",
            f"有人说「{a}」和「{b}」只是同一个问题的正反两面，你认同吗？试着结合『{kw1}』给我讲讲它俩的真正边界。",
            f"如果给完全没学过《{short_course}》的朋友科普「{a}」和「{b}」，你会打什么生活比方让他一下子记住两者的差别？",
            f"在什么具体情境下该用「{a}」，什么情境下又必须看「{b}」？要是把两者张冠李戴会闹出什么错误？",
            f"为什么《{short_course}》非要把「{a}」与「{b}」放在一块儿讲？它们之间到底是怎么互相参照或互相制约的？",
        ]
        return pair_templates[seed % len(pair_templates)]

    # 4. 匹配正文中的转折或否定界定（“但... / 并非... / 而不是...”）
    m_but = re.search(r"(?:但|然而|并非|而不是|不同于|不等于)([^。；！？]{6,28})", desc)
    if m_but:
        but_clause = m_but.group(0).strip()
        but_templates = [
            f"讲义里专门提醒了一句“{but_clause}”——为什么初学者特别容易在这里踩坑？你能用大白话给我拆解一下吗？",
            f"理解「{clean_lbl}」时，为什么“{but_clause}”这一点这么关键？能举个反例说明吗？",
        ]
        return but_templates[seed % len(but_templates)]

    # 5. 自然口语化追问池（无刻板套话，按课程+概念哈希打散）
    natural_pool = [
        f"如果合上书，只用你自己的大白话加一个身边的例子，你会怎么向我介绍「{clean_lbl}」最核心的机制？",
        f"看「{clean_lbl}」的定义好像每个字都认识，但里面的『{kw1}』和『{kw2}』到底是怎么配合起作用的？",
        f"为什么在《{short_course}》里，「{clean_lbl}」是一个绕不开的核心概念？它最初是为了解决什么实际痛点而产生的？",
        f"我平时老是死背「{clean_lbl}」的条文，一遇到活题就卡壳——你觉得只要想通哪一层逻辑（比如『{kw1}』），这个概念就彻底通透了？",
        f"假如我现在对「{clean_lbl}」一无所知，你能别甩专业术语，先拿一个通俗场景带我入门，再告诉我『{kw1}』指什么吗？",
        (
            f"在搞懂了「{upstream_label}」之后，为什么顺理成章就会引出「{clean_lbl}」？你能帮我把这两步之间的桥梁搭起来吗？"
            if upstream_label
            else f"作为《{short_course}》的底层基石，「{clean_lbl}」里的『{kw1}』是怎么支撑起后续整套知识框架的？"
        ),
        f"在运用「{clean_lbl}」分析具体问题时，最容易忽略的隐含前提是什么？围绕『{kw1}』有哪些必须留心的边界？",
        f"如果让你当考官考别人对「{clean_lbl}」是不是真懂（而不是背书），你会抓住『{kw1}』里的哪个细节来追问？你先给我示范讲一遍吧！",
    ]
    return natural_pool[seed % len(natural_pool)]


def _derive_specific_edge_label(src_node: Dict[str, Any], tgt_node: Dict[str, Any], relation: str) -> str:
    """根据源节点与目标节点的语义特征，生成干净准确的 4 字学术演进/对比标签（绝不截出半截碎词）。"""
    src_lbl = re.sub(r"[（(][^）)]*[）)]", "", src_node["label"]).strip()
    tgt_lbl = re.sub(r"[（(][^）)]*[）)]", "", tgt_node["label"]).strip()
    tgt_sum = tgt_node.get("summary", "")
    h = _stable_hash(src_lbl + "->" + tgt_lbl)

    if relation == "confused_with":
        conf_labels = ["易混概念辨析", "边界对比", "对称机制对照", "适用场景区分"]
        return conf_labels[h % len(conf_labels)]

    if re.search(r"消除|克服|解决|防止|避免|推翻|弥补", tgt_sum):
        fix_labels = ["突破局限", "问题消解", "批判与演进", "防错机制"]
        return fix_labels[h % len(fix_labels)]
    if re.search(r"优化|加速|高效|改进|精简", tgt_sum) or "优化" in tgt_lbl:
        return "效能优化"
    if re.search(r"推广|扩展|衍生|演化|发展", tgt_sum):
        return "理论拓展"
    if tgt_node.get("category") == "application" or re.search(r"诊断|恢复|救济|失灵|应用|实践|分配", tgt_lbl):
        app_labels = ["综合落地", "实践应用", "机制协同", "规则适用"]
        return app_labels[h % len(app_labels)]
    if src_node.get("category") == "prerequisite":
        base_labels = ["理论基石", "概念前提", "底层支撑", "总纲统领"]
        return base_labels[h % len(base_labels)]
    if relation == "part_of":
        part_labels = ["核心构件", "体系分支", "关键环节", "子模块"]
        return part_labels[h % len(part_labels)]

    prog_labels = ["机制递进", "逻辑推演", "条件支撑", "深化演进", "结构承接"]
    return prog_labels[h % len(prog_labels)]


def infer_semantic_edges(nodes: List[Dict[str, Any]], course_title: str = "") -> List[Dict[str, Any]]:
    """
    受控深度（4~5 层）语义有机拓扑生成器：
    自动根据节点间的术语互引、词根共享与角色递进，构建层次紧凑（绝不拉成 10 列长蛇，也绝不排成呆板 2 行平行铁轨）、
    带有枢纽发散（Hub）、分支演进与尾部综合汇聚（Convergence）的真实学科图谱。
    """
    n_total = len(nodes)
    if n_total <= 1:
        return []

    edges: List[Dict[str, Any]] = []
    used_pairs: Set[Tuple[str, str]] = set()

    def add_edge(src_idx: int, tgt_idx: int, rel: str) -> bool:
        if src_idx == tgt_idx or not (0 <= src_idx < n_total) or not (0 <= tgt_idx < n_total):
            return False
        s_id, t_id = nodes[src_idx]["id"], nodes[tgt_idx]["id"]
        pair = (s_id, t_id) if s_id < t_id else (t_id, s_id)
        if pair in used_pairs:
            return False
        used_pairs.add(pair)
        lbl = _derive_specific_edge_label(nodes[src_idx], nodes[tgt_idx], rel)
        edges.append(
            {
                "id": f"e{len(edges) + 1}",
                "source": s_id,
                "target": t_id,
                "relation": rel,
                "label": lbl,
            }
        )
        return True

    node_terms: List[Set[str]] = []
    for nd in nodes:
        clean_l = re.sub(r"[（(][^）)]*[）)]", "", nd["label"]).strip()
        terms = set(nd.get("keywords", []))
        terms.add(clean_l)
        for seg in re.split(r"[与和及、·\s]+", clean_l):
            if len(seg) >= 2:
                terms.add(seg)
        if len(clean_l) >= 4:
            terms.add(clean_l[:2])
            terms.add(clean_l[-2:])
        node_terms.append(terms)

    def calc_affinity(i: int, j: int) -> float:
        src_nd, tgt_nd = nodes[i], nodes[j]
        src_clean = re.sub(r"[（(][^）)]*[）)]", "", src_nd["label"]).strip()
        tgt_text = tgt_nd["label"] + " " + tgt_nd.get("summary", "")
        score = 0.0

        if len(src_clean) >= 2 and src_clean in tgt_text:
            score += 5.5
        for sub_w in re.split(r"[与和及、\s]+", src_clean):
            if len(sub_w) >= 2 and sub_w in tgt_nd.get("summary", ""):
                score += 2.6

        overlap = node_terms[i].intersection(node_terms[j])
        score += len(overlap) * 1.8

        role_rank = {"prerequisite": 0, "core": 1, "confusable": 1, "application": 2}
        if role_rank.get(src_nd.get("category", "core"), 1) < role_rank.get(tgt_nd.get("category", "core"), 1):
            score += 1.5

        return score

    topo_seed = _stable_hash(course_title or nodes[0]["label"])
    # 将最大拓扑层深控制在 3 或 4（即整张图横向共 4~5 列，视觉饱满舒展！）
    max_allowed_depth = 3 if n_total <= 9 else 4

    depths = [0] * n_total
    out_degree = [0] * n_total

    for j in range(1, n_total):
        # 根据节点进度设定目标理想深度区间，防止串成单链长蛇
        ideal_depth = min(max_allowed_depth, max(1, round((j / max(1, n_total - 1)) * max_allowed_depth)))
        candidates: List[Tuple[float, int]] = []

        for i in range(0, j):
            # 严格防止超过最大层深导致图谱过宽
            if depths[i] >= max_allowed_depth:
                continue
            aff = calc_affinity(i, j)
            # 鼓励选择深度接近 ideal_depth - 1 的上游节点，使图谱自然形成错落有致的板块簇
            depth_diff_penalty = abs((depths[i] + 1) - ideal_depth) * 1.9
            fanout_penalty = max(0, out_degree[i] - (2 + (topo_seed + i) % 2)) * 1.8
            jitter = ((_stable_hash(f"{course_title}:{i}->{j}") % 100) / 140.0)
            total_s = aff - depth_diff_penalty - fanout_penalty + jitter
            candidates.append((total_s, i))

        if not candidates:
            candidates = [(0.0, 0)]
        candidates.sort(key=lambda x: x[0], reverse=True)

        best_score, best_p = candidates[0]
        rel_type = "part_of" if ((j + topo_seed) % 4 == 0) else "prerequisite"
        if add_edge(best_p, j, rel_type):
            out_degree[best_p] += 1
            depths[j] = depths[best_p] + 1

        # 多路汇聚边（菱形收敛与跨模块关联，仅当不会把深度撑破 max_allowed_depth 时添加）
        if len(candidates) >= 2:
            sec_score, sec_p = candidates[1]
            is_synth = nodes[j].get("category") == "application" or j >= n_total - 2
            if depths[sec_p] < depths[j] and (sec_score >= 3.2 or (is_synth and j >= 5)):
                if add_edge(sec_p, j, "prerequisite"):
                    out_degree[sec_p] += 1

    # 添加 1~3 条真实的语义对比虚线（同层或相邻层具有相似词根/对比关系的节点）
    conf_cands: List[Tuple[float, int, int]] = []
    for i in range(1, n_total):
        for j in range(i + 1, n_total):
            if abs(depths[i] - depths[j]) > 1:
                continue
            c_score = 0.0
            if nodes[i].get("category") == "confusable" or nodes[j].get("category") == "confusable":
                c_score += 2.2
            c_score += len(node_terms[i].intersection(node_terms[j])) * 2.0
            if c_score >= 2.2:
                conf_cands.append((c_score, i, j))

    conf_cands.sort(key=lambda x: x[0], reverse=True)
    target_conf_count = 1 + (topo_seed % 3)
    added_conf = 0
    for _, ci, cj in conf_cands:
        if added_conf >= target_conf_count:
            break
        if add_edge(ci, cj, "confused_with"):
            added_conf += 1

    # 收拢过早悬空的中间叶子节点，使其汇入后层关联度最高的综合节点
    for i in range(1, n_total - 2):
        if out_degree[i] == 0 and depths[i] < max_allowed_depth:
            downstream = [t for t in range(i + 1, n_total) if depths[t] > depths[i]]
            if downstream:
                best_t = max(downstream, key=lambda t: calc_affinity(i, t))
                if add_edge(i, best_t, "prerequisite"):
                    out_degree[i] += 1

    return edges

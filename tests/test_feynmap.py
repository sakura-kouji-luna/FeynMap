"""
FeynMap 自动化测试与边界验证套件
覆盖范围：
1. 大模型返回脏 JSON 提取与尾逗号/Markdown代码块剥离测试
2. 知识图谱 Schema 合法性修复、悬空边剔除、自环剔除、孤立节点自动重连测试
3. 有向图环路检测与自动破环 (Cycle Detection & Breaking) + Kahn 拓扑排序分层测试
4. 动态掌握度驱动的「最优下一步学习节点推荐」算法验证
5. 超长课件文档的智能首中尾分块采样 (Chunking) 与过短文本边界拦截测试
6. 费曼评估引擎的区分度验证（敷衍短回答 vs 照抄教材定义 vs 通俗类比高分回答）
"""

from __future__ import annotations
import time
import unittest
from typing import Any, Dict, List

from core.graph_engine import (
    analyze_topology_and_recommend,
    chunk_document_text,
    evaluate_feynman_heuristic,
    extract_json_from_text,
    validate_and_repair_graph,
)
from core.lecture_search import _clean_mediawiki_extract
from core.llm_client import build_local_graph_from_text


class FeynMapEngineeringTests(unittest.TestCase):
    def test_01_extract_json_with_markdown_and_trailing_commas(self) -> None:
        """测试：从带有寒暄前后缀、代码块包裹及尾随逗号的 LLM 文本中稳健提取 JSON"""
        dirty_output = """
        好的，这是为您抽取的课程知识图谱：
        ```json
        {
          "title": "测试课程",
          "nodes": [
            {"id": "n1", "label": "概念A",}
          ],
        }
        ```
        希望这能帮到你！
        """
        data = extract_json_from_text(dirty_output)
        self.assertEqual(data["title"], "测试课程")
        self.assertEqual(len(data["nodes"]), 1)

    def test_02_validate_and_repair_dangling_and_self_loop_edges(self) -> None:
        """测试：自动剔除自环边、悬空引用边，并修正非法节点分类"""
        raw = {
            "title": "异常图谱修复测试",
            "nodes": [
                {"id": "n1", "label": "基础概念", "category": "invalid_cat"},
                {"id": "n2", "label": "核心概念", "category": "core"},
            ],
            "edges": [
                {"source": "n1", "target": "n1", "relation": "prerequisite"},  # 自环
                {"source": "n1", "target": "n999", "relation": "prerequisite"},  # 悬空边
                {"source": "n1", "target": "n2", "relation": "prerequisite"},  # 有效边
            ],
        }
        repaired, warnings = validate_and_repair_graph(raw)
        self.assertEqual(repaired["nodes"][0]["category"], "core")
        self.assertEqual(len(repaired["edges"]), 1)
        self.assertEqual(repaired["edges"][0]["target"], "n2")
        self.assertGreaterEqual(len(warnings), 3)

    def test_03_auto_connect_isolated_nodes(self) -> None:
        """测试：孤立节点自动重连机制，防止图谱渲染时节点漂移丢失"""
        raw = {
            "title": "孤立节点图谱",
            "nodes": [
                {"id": "n1", "label": "锚点概念"},
                {"id": "n2", "label": "孤岛概念"},
            ],
            "edges": [],
        }
        repaired, warnings = validate_and_repair_graph(raw)
        self.assertEqual(len(repaired["edges"]), 1)
        self.assertTrue(any("孤立节点" in w for w in warnings))

    def test_04_cycle_detection_and_dag_enforcement(self) -> None:
        """测试：有向图环路检测 (n1 -> n2 -> n3 -> n1) 与自动破环保证 DAG 拓扑排序正常"""
        cyclic_graph = {
            "title": "含环图谱",
            "nodes": [
                {"id": "n1", "label": "A", "mastery": "untested"},
                {"id": "n2", "label": "B", "mastery": "untested"},
                {"id": "n3", "label": "C", "mastery": "untested"},
            ],
            "edges": [
                {"id": "e1", "source": "n1", "target": "n2", "relation": "prerequisite"},
                {"id": "e2", "source": "n2", "target": "n3", "relation": "prerequisite"},
                {"id": "e3", "source": "n3", "target": "n1", "relation": "prerequisite"},
            ],
        }
        topo = analyze_topology_and_recommend(cyclic_graph)
        self.assertTrue(topo["is_dag"])
        self.assertEqual(topo["cycles_detected_and_broken"], 1)
        self.assertEqual(topo["topological_order"], ["n1", "n2", "n3"])

    def test_05_topological_learning_path_recommendation(self) -> None:
        """测试：基于前置掌握度的最优学习节点推荐算法"""
        graph = {
            "title": "路径推荐",
            "nodes": [
                {"id": "n1", "label": "前置1", "mastery": "mastered"},
                {"id": "n2", "label": "核心2", "mastery": "untested"},
                {"id": "n3", "label": "进阶3", "mastery": "untested"},
            ],
            "edges": [
                {"id": "e1", "source": "n1", "target": "n2", "relation": "prerequisite"},
                {"id": "e2", "source": "n2", "target": "n3", "relation": "prerequisite"},
            ],
        }
        topo = analyze_topology_and_recommend(graph)
        # n1 已掌握，其直接后继 n2 应成为首选推荐；而 n3 因前置 n2 未掌握不应排在前面
        self.assertIn("n2", topo["recommended_next"])
        self.assertNotIn("n3", topo["recommended_next"])

    def test_06_document_chunking_boundary_and_sampling(self) -> None:
        """测试：过短文本异常拦截与超长课件（>6000字）的首中尾智能采样"""
        with self.assertRaises(ValueError):
            chunk_document_text("太短了")

        long_doc = "【第一章】概念导论。" * 1000
        sampled, meta = chunk_document_text(long_doc, max_chars=2000)
        self.assertTrue(meta["truncated"])
        self.assertEqual(meta["strategy"], "head_mid_tail_sampling")
        self.assertLessEqual(len(sampled), 2200)

    def test_07_feynman_evaluation_discrimination(self) -> None:
        """测试：费曼诊断引擎对「敷衍回答」「死记硬背照抄」「通俗类比好回答」的评分区分度"""
        sample_node = {
            "id": "n1",
            "label": "TCP三次握手",
            "summary": "客户端与服务端通过发送SYN、SYN-ACK、ACK三个报文段确认双方收发能力正常并同步初始序列号。",
            "pitfall": "容易误以为三次握手是为了传输业务数据，实际上是为了防止历史失效连接请求报文突然又传送到服务端。",
            "keywords": ["SYN", "ACK", "序列号", "收发能力", "历史连接"],
        }

        # 1) 敷衍极短回答
        res_poor = evaluate_feynman_heuristic(sample_node, "不知道")
        self.assertEqual(res_poor["mastery"], "weak")
        self.assertLess(res_poor["overall_score"], 40)

        # 2) 直接照抄标准定义（扣通俗度分）
        res_copy = evaluate_feynman_heuristic(sample_node, sample_node["summary"])
        # 3) 带有类比、因果与关键词的费曼式回答
        good_answer = (
            "简单说就像两个人打电话确认耳麦正常：首先客户端发SYN好比问『听得到吗』，"
            "服务端回SYN-ACK相当于说『我听得到你，你听得到我吗』，最后客户端再回ACK确认。"
            "这样不仅双方都确认了对方的收发能力和初始序列号，还能防止以前卡在半路的历史连接突然冒出来造成错误。"
        )
        res_good = evaluate_feynman_heuristic(sample_node, good_answer)

        self.assertGreater(res_good["simplicity"], res_copy["simplicity"])
        self.assertGreaterEqual(res_good["overall_score"], 85)
        self.assertEqual(res_good["mastery"], "mastered")

    def test_08_local_graph_extraction_from_raw_notes(self) -> None:
        """测试：离线结构化抽取器从任意自由笔记中生成连通 DAG 图谱"""
        notes = """
        # 现代汉语语法偏误分析
        1. 词类划分标准：汉语词类主要依据词的语法功能（组合能力与充当句法成分的能力），而非单纯看形态变化。
        2. 实词与虚词：实词能独立充当句法成分，虚词主要起连接或附着作用、表达语法意义。
        3. “把”字句限制：动词一般不能是光杆动词，且宾语通常是已知确定的事物。
        4. “了1”与“了2”辨析：动词后的“了1”表示动作完成（完整体），句末的“了2”表示事态出现新变化。
        5. 教学应用：针对母语无体标记的二语学习者，需通过时间轴对比场景来纠偏。
        """
        raw_g = build_local_graph_from_text(notes)
        repaired, _ = validate_and_repair_graph(raw_g)
        topo = analyze_topology_and_recommend(repaired)
        self.assertGreaterEqual(len(repaired["nodes"]), 4)
        self.assertGreaterEqual(len(repaired["edges"]), 3)
        self.assertTrue(topo["is_dag"])

    def test_09_university_lecture_cleaning_and_graph_generation(self) -> None:
        """测试：在线大学讲义清洗（剔除中文名/外文名/外文注音括号/空泛描述词）并生成纯正概念图谱"""
        raw_wiki = """
        数据库管理系统（英语：Database Management System，缩写：DBMS）是管理数据库的系统软件。
        中文名：数据库管理系统
        外文名：Database Management System
        == 描述 ==
        所谓“三级模式”是指外模式、概念模式与内模式构成的体系。
        == 事务与并发控制 ==
        数据库事务是指作为单个逻辑工作单元执行的一系列操作，必须满足ACID特性。
        == 多版本并发控制 ==
        多版本并发控制是指通过维护数据历史版本快照实现读写不阻塞的隔离机制。
        == 索引与B+树 ==
        B+树索引是指利用多路平衡查找树降低磁盘随机I/O次数的核心检索结构。
        == 参考文献 ==
        1. 某参考文献不应进入图谱
        """
        cleaned = _clean_mediawiki_extract(raw_wiki, "数据库管理系统")
        self.assertNotIn("某参考文献", cleaned)
        graph = build_local_graph_from_text(cleaned, "数据库管理系统")
        labels = [n["label"] for n in graph["nodes"]]
        for bad in ("中文名", "外文名", "描述", "功能", "优点"):
            self.assertNotIn(bad, labels)
        self.assertTrue(all("（英语" not in lbl for lbl in labels))
        self.assertGreaterEqual(len(labels), 4)

    def test_10_semantic_topology_non_formulaic_diversity(self) -> None:
        """测试：不同学科讲义生成差异化非对称拓扑、专属学术关系标签与非雷同首轮追问"""
        from core.lecture_search import UNIVERSITY_SYLLABUS_ENHANCERS

        g_comm = build_local_graph_from_text(UNIVERSITY_SYLLABUS_ENHANCERS["传播学"], "传播学")
        g_comp = build_local_graph_from_text(UNIVERSITY_SYLLABUS_ENHANCERS["编译原理"], "编译原理")
        rep_comm, _ = validate_and_repair_graph(g_comm)
        rep_comp, _ = validate_and_repair_graph(g_comp)
        topo_comm = analyze_topology_and_recommend(rep_comm)
        topo_comp = analyze_topology_and_recommend(rep_comp)

        def layer_profile(topo: Dict[str, Any]) -> List[int]:
            counts: Dict[int, int] = {}
            for lv in topo["layers"].values():
                counts[lv] = counts.get(lv, 0) + 1
            return [counts[k] for k in sorted(counts)]

        # 1) 两门学科的层级宽度分布不应完全死板一致，且杜绝全部 [2,2,2,2,2] 双轨平行线
        prof_comm = layer_profile(topo_comm)
        prof_comp = layer_profile(topo_comp)
        self.assertNotEqual(prof_comm, prof_comp)
        self.assertNotEqual(prof_comm, [2] * len(prof_comm))

        # 2) 连线关系标签应包含具体学科语义标签，而非全部千篇一律的“前置依赖”
        edge_labels = {e["label"] for e in rep_comm["edges"]}
        self.assertGreaterEqual(len(edge_labels), 3)
        self.assertFalse(edge_labels.issubset({"前置依赖", "逻辑组成"}))

        # 3) 两门课程首节点的费曼追问不应套用同一个死板句式
        self.assertNotEqual(
            rep_comm["nodes"][0]["feynman_opening"][:10],
            rep_comp["nodes"][0]["feynman_opening"][:10],
        )


def run_test_suite_as_dict() -> Dict[str, Any]:
    """供 Web 后端 /api/run-tests 调用，实时执行全部单元测试并返回结构化 JSON 报告。"""
    loader = unittest.TestLoader()
    suite = loader.loadTestsFromTestCase(FeynMapEngineeringTests)
    cases_report: List[Dict[str, Any]] = []
    passed = 0
    failed = 0
    t0 = time.perf_counter()

    for test in suite:
        case_t0 = time.perf_counter()
        res = unittest.TestResult()
        test.run(res)
        elapsed_ms = round((time.perf_counter() - case_t0) * 1000, 2)
        ok = res.wasSuccessful()
        if ok:
            passed += 1
        else:
            failed += 1
        err_msg = ""
        if res.failures:
            err_msg = res.failures[0][1]
        elif res.errors:
            err_msg = res.errors[0][1]

        cases_report.append(
            {
                "id": test.id().split(".")[-1],
                "description": (test.shortDescription() or test.id()).strip(),
                "status": "PASS" if ok else "FAIL",
                "duration_ms": elapsed_ms,
                "error": err_msg,
            }
        )

    total_ms = round((time.perf_counter() - t0) * 1000, 2)
    return {
        "total": passed + failed,
        "passed": passed,
        "failed": failed,
        "pass_rate": f"{round(passed / max(1, passed + failed) * 100, 1)}%",
        "total_duration_ms": total_ms,
        "cases": cases_report,
    }


if __name__ == "__main__":
    report = run_test_suite_as_dict()
    print(f"=== FeynMap 自动化测试结果: {report['passed']}/{report['total']} 通过 ({report['total_duration_ms']} ms) ===")
    for c in report["cases"]:
        print(f"  [{c['status']}] {c['id']} ({c['duration_ms']}ms) - {c['description']}")
        if c["error"]:
            print(c["error"])

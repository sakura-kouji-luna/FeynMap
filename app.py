"""
FeynMap (费曼图谱) 本地与云端通用 Web 服务端

启动方式：
  python app.py
默认监听：
  http://127.0.0.1:8000
"""

from __future__ import annotations
import io
import json
import mimetypes
import os
import sys
import traceback
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from typing import Any, Dict
from urllib.parse import parse_qs, urlparse

# 确保 Windows 后台管道下 stdout / stderr 均为 UTF-8 且实时刷新，防止编码异常断连
if hasattr(sys.stdout, "reconfigure"):
    try:
        sys.stdout.reconfigure(encoding="utf-8", errors="replace")
        sys.stderr.reconfigure(encoding="utf-8", errors="replace")
    except Exception:
        pass

from core import local_ai
from core.graph_engine import analyze_topology_and_recommend, validate_and_repair_graph
from core.lecture_search import (
    RECOMMENDED_UNIVERSITY_TOPICS,
    fetch_lecture_content,
    search_university_lectures,
)
from core.llm_client import (
    PROVIDER_PRESETS,
    call_chat_completion,
    evaluate_feynman_turn,
    generate_knowledge_graph,
    resolve_llm_config,
)
from tests.test_feynmap import run_test_suite_as_dict

BASE_DIR = Path(__file__).resolve().parent
STATIC_DIR = BASE_DIR / "static"
DATA_DIR = BASE_DIR / "data"
SAVED_LECTURES_FILE = DATA_DIR / "saved_lectures.json"


def load_saved_lectures() -> list:
    if not SAVED_LECTURES_FILE.is_file():
        return []
    try:
        data = json.loads(SAVED_LECTURES_FILE.read_text(encoding="utf-8"))
        return data if isinstance(data, list) else []
    except Exception:
        return []


def write_saved_lectures(items: list) -> None:
    DATA_DIR.mkdir(parents=True, exist_ok=True)
    SAVED_LECTURES_FILE.write_text(
        json.dumps(items, ensure_ascii=False, indent=2),
        encoding="utf-8",
    )


def mask_key(key: str) -> str:
    if not key or len(key) < 8:
        return ""
    return f"{key[:4]}****{key[-3:]}"


class SafeThreadingHTTPServer(ThreadingHTTPServer):
    daemon_threads = True
    allow_reuse_address = True


class FeynMapHandler(BaseHTTPRequestHandler):
    server_version = "FeynMapServer/1.1"

    def log_message(self, fmt: str, *args: Any) -> None:
        try:
            sys.stderr.write(f"[FeynMap] {self.address_string()} - {fmt % args}\n")
            sys.stderr.flush()
        except Exception:
            pass

    def _send_json(self, payload: Dict[str, Any], status: int = 200) -> None:
        raw = json.dumps(payload, ensure_ascii=False).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(raw)))
        self.send_header("Cache-Control", "no-store")
        self.send_header("Connection", "close")
        try:
            self.end_headers()
            self.wfile.write(raw)
        except (ConnectionError, TimeoutError):
            # A new draft can cancel an outstanding inference.
            self.close_connection = True

    def _read_json_body(self) -> Dict[str, Any]:
        length = int(self.headers.get("Content-Length", "0") or "0")
        if length <= 0:
            return {}
        body = self.rfile.read(length).decode("utf-8", errors="replace")
        return json.loads(body) if body.strip() else {}

    def do_GET(self) -> None:
        try:
            parsed = urlparse(self.path)
            route = parsed.path

            if route == "/api/status":
                cfg = resolve_llm_config()
                has_env_key = bool(cfg.get("api_key"))
                self._send_json(
                    {
                        "ok": True,
                        "provider": cfg["provider"],
                        "provider_name": cfg["provider_name"],
                        "model": cfg["model"],
                        "base_url": cfg["base_url"],
                        "has_env_key": has_env_key,
                        "local_ai": local_ai.capabilities() if self.client_address[0] in ("127.0.0.1", "::1") else {},
                        "masked_key": mask_key(cfg.get("api_key", "")),
                        "presets": PROVIDER_PRESETS,
                    }
                )
                return

            if route == "/api/run-tests":
                report = run_test_suite_as_dict()
                self._send_json({"ok": True, "report": report})
                return

            if route == "/api/saved-lectures":
                self._send_json({"ok": True, "items": load_saved_lectures()})
                return

            if route == "/api/search-lectures":
                qs = parse_qs(parsed.query)
                q = (qs.get("q", [""])[0] or "").strip()
                if not q:
                    self._send_json(
                        {
                            "ok": True,
                            "results": [],
                            "recommended_topics": RECOMMENDED_UNIVERSITY_TOPICS,
                        }
                    )
                    return
                try:
                    results = search_university_lectures(q)
                    self._send_json(
                        {
                            "ok": True,
                            "results": results,
                            "recommended_topics": RECOMMENDED_UNIVERSITY_TOPICS,
                        }
                    )
                except Exception as exc:
                    self._send_json({"ok": False, "error": str(exc)}, status=400)
                return

            # 静态资源服务
            rel_path = "index.html" if route in ("/", "") else route.lstrip("/")
            file_path = (STATIC_DIR / rel_path).resolve()

            if not str(file_path).startswith(str(STATIC_DIR)) or not file_path.is_file():
                file_path = STATIC_DIR / "index.html"

            content_type, _ = mimetypes.guess_type(str(file_path))
            if file_path.suffix == ".mjs":
                content_type = "application/javascript"
            content_type = content_type or "application/octet-stream"
            if content_type.startswith("text/") or content_type in ("application/javascript", "application/json"):
                content_type += "; charset=utf-8"

            data = file_path.read_bytes()
            if file_path == STATIC_DIR / "index.html":
                data = data.replace(b"<head>", b'<head><meta name="feynmap-host" content="python">', 1)
            self.send_response(200)
            self.send_header("Content-Type", content_type)
            self.send_header("Content-Length", str(len(data)))
            self.send_header("Cache-Control", "no-store")
            self.send_header("Connection", "close")
            self.end_headers()
            self.wfile.write(data)
        except Exception as exc:
            traceback.print_exc()
            try:
                self._send_json({"ok": False, "error": f"服务器内部错误: {exc}"}, status=500)
            except Exception:
                pass

    def do_POST(self) -> None:
        try:
            parsed = urlparse(self.path)
            route = parsed.path

            if route in ("/api/transcribe", "/api/coach"):
                if self.headers.get_content_type() != "application/json" or int(self.headers.get("Content-Length", "0")) > 560000:
                    self._send_json({"ok": False, "error": "请分段讲解"}, status=413)
                    return

            try:
                body = self._read_json_body()
            except Exception as exc:
                self._send_json({"ok": False, "error": f"无效的 JSON 请求体: {exc}"}, status=400)
                return

            if route in ("/api/transcribe", "/api/coach"):
                try:
                    if self.client_address[0] not in ("127.0.0.1", "::1"):
                        raise ValueError("本地推理请通过 127.0.0.1 访问")
                    if route == "/api/transcribe":
                        text = local_ai.transcribe(body.get("pcm"), body.get("context", ""))
                        self._send_json({"ok": True, "text": text})
                        return
                    node = body.get("node")
                    answer = str(body.get("answer") or "")[:5000]
                    if not isinstance(node, dict) or not answer.strip():
                        raise ValueError("缺少知识点或讲解")
                    if body.get("cloud"):
                        override = body.get("config") or {}
                        cfg = resolve_llm_config(override if override.get("api_key") else None)
                        if override.get("api_key") and cfg["base_url"] not in {
                            p["base_url"] for p in PROVIDER_PRESETS.values()
                        }:
                            raise ValueError("请使用预设模型接口")
                        messages = [{"role": "system", "content": str(body["instruction"])[:800]},
                                    {"role": "user", "content": json.dumps(
                                        {"node": node, "answer": answer}, ensure_ascii=False)[:8500]}]
                        response = call_chat_completion(messages, cfg, temperature=0.1, timeout=12)
                        self._send_json({"ok": True, "response": response})
                    else:
                        self._send_json({"ok": True, "result": local_ai.compare(node, answer)})
                except ValueError as exc:
                    self._send_json({"ok": False, "error": str(exc)}, status=400)
                except Exception:
                    self._send_json({"ok": False, "error": "模型暂不可用"}, status=503)
                return

            if route == "/api/generate-graph":
                text = str(body.get("text") or "").strip()
                title = str(body.get("title") or "").strip()
                llm_cfg = body.get("llm_config") if isinstance(body.get("llm_config"), dict) else None
                try:
                    result = generate_knowledge_graph(text, title_hint=title, llm_override=llm_cfg)
                    self._send_json({"ok": True, "data": result})
                except Exception as exc:
                    self._send_json({"ok": False, "error": str(exc)}, status=400)
                return

            if route == "/api/saved-lectures":
                item = body.get("item")
                if not isinstance(item, dict) or not isinstance(item.get("graph"), dict):
                    self._send_json({"ok": False, "error": "缺少有效的讲义与图谱数据"}, status=400)
                    return
                items = load_saved_lectures()
                item_id = str(item.get("id") or f"saved_{len(items) + 1}").strip()
                item["id"] = item_id
                # 若存在同名或同 ID 则覆盖更新，否则插入头部
                updated = False
                for idx, existing in enumerate(items):
                    if existing.get("id") == item_id or existing.get("title") == item.get("title"):
                        item["id"] = existing.get("id", item_id)
                        items[idx] = item
                        updated = True
                        break
                if not updated:
                    items.insert(0, item)
                write_saved_lectures(items)
                self._send_json({"ok": True, "item": item, "items": items})
                return

            if route == "/api/delete-saved-lecture":
                target_id = str(body.get("id") or "").strip()
                items = [x for x in load_saved_lectures() if x.get("id") != target_id]
                write_saved_lectures(items)
                self._send_json({"ok": True, "items": items})
                return

            if route == "/api/fetch-and-generate":
                source = str(body.get("source") or "wikipedia").strip()
                title = str(body.get("title") or "").strip()
                llm_cfg = body.get("llm_config") if isinstance(body.get("llm_config"), dict) else None
                try:
                    lecture = fetch_lecture_content(source=source, title=title)
                    result = generate_knowledge_graph(
                        lecture["content"],
                        title_hint=lecture["title"],
                        llm_override=llm_cfg,
                    )
                    self._send_json(
                        {
                            "ok": True,
                            "lecture": lecture,
                            "data": result,
                        }
                    )
                except Exception as exc:
                    self._send_json({"ok": False, "error": str(exc)}, status=400)
                return

            if route == "/api/analyze-topology":
                graph = body.get("graph")
                if not isinstance(graph, dict):
                    self._send_json({"ok": False, "error": "缺少 graph 对象"}, status=400)
                    return
                try:
                    repaired, warnings = validate_and_repair_graph(graph)
                    topo = analyze_topology_and_recommend(repaired)
                    self._send_json(
                        {
                            "ok": True,
                            "graph": repaired,
                            "topology": topo,
                            "warnings": warnings,
                        }
                    )
                except Exception as exc:
                    self._send_json({"ok": False, "error": str(exc)}, status=400)
                return

            if route == "/api/feynman-evaluate":
                node = body.get("node")
                explanation = str(body.get("explanation") or "").strip()
                history = body.get("history") if isinstance(body.get("history"), list) else []
                confusables = body.get("confusable_nodes") if isinstance(body.get("confusable_nodes"), list) else []
                llm_cfg = body.get("llm_config") if isinstance(body.get("llm_config"), dict) else None

                if not isinstance(node, dict):
                    self._send_json({"ok": False, "error": "缺少目标概念节点信息"}, status=400)
                    return
                try:
                    eval_res = evaluate_feynman_turn(
                        node=node,
                        user_explanation=explanation,
                        history=history,
                        confusable_nodes=confusables,
                        llm_override=llm_cfg,
                    )
                    self._send_json({"ok": True, "evaluation": eval_res})
                except Exception as exc:
                    self._send_json({"ok": False, "error": str(exc)}, status=500)
                return

            self._send_json({"ok": False, "error": f"未知接口: {route}"}, status=404)
        except Exception as exc:
            traceback.print_exc()
            try:
                self._send_json({"ok": False, "error": f"服务器内部错误: {exc}"}, status=500)
            except Exception:
                pass


def main() -> None:
    port = int(os.environ.get("PORT", "8000"))
    host = os.environ.get("HOST", "127.0.0.1")
    try:
        server = SafeThreadingHTTPServer((host, port), FeynMapHandler)
    except OSError as exc:
        if "--open" not in sys.argv or exc.errno not in (48, 98, 10048):
            raise
        server = SafeThreadingHTTPServer((host, 0), FeynMapHandler)
        port = server.server_port
    print("============================================================", flush=True)
    print(f"  FeynMap (费曼图谱) 服务已启动: http://{host}:{port}", flush=True)
    print("============================================================", flush=True)
    if "--open" in sys.argv:
        import webbrowser
        webbrowser.open(f"http://127.0.0.1:{server.server_port}/")
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        server.server_close()


if __name__ == "__main__":
    main()

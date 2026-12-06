"""LexIT Neuro-Symbolic Legal MCP Server (JSON-RPC 2.0 over stdio).

Phơi bày 6 công cụ pháp lý CNTT Việt Nam tất định theo chuẩn Model Context Protocol
(MCP 2024-11-05) không phụ thuộc thư viện MCP bên ngoài, đồng thời cung cấp
`AGENTIC_TOOLS_CATALOG` và schema OpenAI/Gemini Function Calling cho endpoint
`GET /agent/tools` trong FastAPI.

Khởi chạy độc lập cho Claude Desktop / Cursor / Windsurf / Antigravity:
    python backend/mcp_server.py
"""

from __future__ import annotations

import asyncio
from contextlib import redirect_stdout
import json
from pathlib import Path
import sys
from typing import Any

_BACKEND_DIR = Path(__file__).resolve().parent
if str(_BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(_BACKEND_DIR))

MCP_PROTOCOL_VERSION = "2024-11-05"
MCP_SERVER_NAME = "lexit-vietnam-it-law-mcp"
MCP_SERVER_VERSION = "2.2.0"

AGENTIC_TOOLS_CATALOG: list[dict[str, Any]] = [
    {
        "name": "lexit_ask_hybrid_rag",
        "category": "rag",
        "http_endpoint": "POST /chat",
        "description": (
            "Tư vấn pháp luật CNTT, An ninh mạng và Dữ liệu cá nhân Việt Nam bằng kiến trúc "
            "Neuro-Symbolic Hybrid RAG (PGVector HNSW + Neo4j Knowledge Graph + Deterministic Rule Engine "
            "+ CRAG Multi-Action Decomposition + PII Privacy Guard Luật 91/2025/QH15)."
        ),
        "inputSchema": {
            "type": "object",
            "properties": {
                "question": {
                    "type": "string",
                    "description": "Câu hỏi tình huống hoặc tra cứu pháp lý CNTT bằng tiếng Việt.",
                },
                "as_of_date": {
                    "type": "string",
                    "description": "Ngày mốc hiệu lực pháp luật theo định dạng YYYY-MM-DD (tùy chọn).",
                },
            },
            "required": ["question"],
            "additionalProperties": False,
        },
    },
    {
        "name": "lexit_search_documents",
        "category": "corpus",
        "http_endpoint": "GET /legal/documents/search",
        "description": (
            "Tra cứu danh mục văn bản quy phạm pháp luật CNTT Việt Nam (Luật, Nghị định, Thông tư, Bộ luật) "
            "theo từ khóa, loại văn bản và trạng thái hiệu lực tại một thời điểm cụ thể."
        ),
        "inputSchema": {
            "type": "object",
            "properties": {
                "query": {
                    "type": "string",
                    "description": "Từ khóa tìm kiếm theo số hiệu, tên văn bản hoặc nội dung điều luật.",
                },
                "doc_type": {
                    "type": "string",
                    "enum": ["ALL", "LAW", "DECREE", "CIRCULAR", "DECISION", "CODE"],
                    "description": "Lọc theo loại văn bản (mặc định ALL).",
                },
                "status": {
                    "type": "string",
                    "enum": ["ALL", "ACTIVE", "UPCOMING", "EXPIRED"],
                    "description": "Lọc theo trạng thái hiệu lực (mặc định ALL).",
                },
                "as_of_date": {
                    "type": "string",
                    "description": "Ngày đánh giá hiệu lực YYYY-MM-DD (tùy chọn).",
                },
                "limit": {
                    "type": "integer",
                    "minimum": 1,
                    "maximum": 60,
                    "description": "Số lượng kết quả tối đa (mặc định 10).",
                },
            },
            "additionalProperties": False,
        },
    },
    {
        "name": "lexit_get_article",
        "category": "corpus",
        "http_endpoint": "GET /legal/article-detail",
        "description": (
            "Lấy toàn văn một Điều luật cụ thể kèm trạng thái hiệu lực theo thời điểm, "
            "ánh xạ văn bản kế thừa (VD: NĐ 15/2020 -> NĐ 174/2026) và án lệ liên quan."
        ),
        "inputSchema": {
            "type": "object",
            "properties": {
                "doc_code": {
                    "type": "string",
                    "description": "Số hiệu văn bản (VD: '174/2026/NĐ-CP', '91/2025/QH15', '15/2020/NĐ-CP').",
                },
                "article_number": {
                    "type": "string",
                    "description": "Số Điều cần tra cứu (VD: '95', '101', '12').",
                },
                "as_of_date": {
                    "type": "string",
                    "description": "Ngày đánh giá hiệu lực YYYY-MM-DD (tùy chọn).",
                },
            },
            "required": ["doc_code", "article_number"],
            "additionalProperties": False,
        },
    },
    {
        "name": "lexit_simulate_penalty",
        "category": "symbolic",
        "http_endpoint": "POST /penalty/simulate",
        "description": (
            "Tính toán tất định mức xử phạt vi phạm hành chính theo bộ luật chuyên ngành "
            "(NĐ 15/2020, NĐ 174/2026, NĐ 330/2026) có xét chủ thể (cá nhân 1/2 vs tổ chức x2), "
            "trần lĩnh vực và độ tuổi vị thành niên theo Luật XLVPHC."
        ),
        "inputSchema": {
            "type": "object",
            "properties": {
                "doc_code": {
                    "type": "string",
                    "description": "Số hiệu Nghị định xử phạt (VD: '174/2026/NĐ-CP', '15/2020/NĐ-CP', '330/2026/NĐ-CP').",
                },
                "article_number": {
                    "type": "string",
                    "description": "Số Điều xử phạt (VD: '95', '101', '12').",
                },
                "subject": {
                    "type": "string",
                    "enum": ["INDIVIDUAL", "ORGANIZATION"],
                    "description": "Chủ thể vi phạm: INDIVIDUAL (cá nhân) hoặc ORGANIZATION (tổ chức).",
                },
                "age": {
                    "type": "integer",
                    "minimum": 1,
                    "maximum": 120,
                    "description": "Độ tuổi của cá nhân vi phạm (mặc định 25).",
                },
                "base_min": {
                    "type": "integer",
                    "minimum": 0,
                    "description": "Mức phạt tối thiểu gốc theo văn bản (VNĐ, tùy chọn nếu tra từ đồ thị).",
                },
                "base_max": {
                    "type": "integer",
                    "minimum": 0,
                    "description": "Mức phạt tối đa gốc theo văn bản (VNĐ, tùy chọn nếu tra từ đồ thị).",
                },
            },
            "required": ["doc_code", "article_number"],
            "additionalProperties": False,
        },
    },
    {
        "name": "lexit_review_compliance",
        "category": "compliance",
        "http_endpoint": "POST /compliance/review",
        "description": (
            "Rà soát tuân thủ hợp đồng CNTT / chính sách quyền riêng tư theo pipeline Redlining 3 tầng: "
            "bóc tách điều khoản + ẩn danh PII -> đối soát Luật 91/2025/QH15, NĐ 174/2026 & NĐ 330/2026 "
            "-> sinh đề xuất chỉnh sửa Redline và bản vá Markdown."
        ),
        "inputSchema": {
            "type": "object",
            "properties": {
                "document_text": {
                    "type": "string",
                    "description": "Nội dung văn bản, hợp đồng hoặc chính sách bảo mật cần rà soát (>= 15 ký tự).",
                },
                "doc_type": {
                    "type": "string",
                    "description": "Loại tài liệu (PRIVACY_POLICY, TERMS_OF_SERVICE, DPA, SLA, SOFTWARE_CONTRACT).",
                },
                "subject": {
                    "type": "string",
                    "enum": ["ORGANIZATION", "INDIVIDUAL"],
                    "description": "Chủ thể áp dụng đánh giá chế tài (mặc định ORGANIZATION).",
                },
                "as_of_date": {
                    "type": "string",
                    "description": "Ngày đánh giá hiệu lực pháp luật YYYY-MM-DD (tùy chọn).",
                },
            },
            "required": ["document_text"],
            "additionalProperties": False,
        },
    },
    {
        "name": "lexit_redact_pii",
        "category": "privacy",
        "http_endpoint": "POST /agent/pii-redact",
        "description": (
            "Ẩn danh tất định thông tin định danh cá nhân (Số điện thoại VN, CCCD/CMND, Email, STK/Thẻ ngân hàng) "
            "tuân thủ Luật Bảo vệ dữ liệu cá nhân 91/2025/QH15 mà vẫn bảo toàn số tiền phạt, độ tuổi và số hiệu luật."
        ),
        "inputSchema": {
            "type": "object",
            "properties": {
                "text": {
                    "type": "string",
                    "description": "Đoạn văn bản cần ẩn danh thông tin cá nhân nhạy cảm.",
                },
            },
            "required": ["text"],
            "additionalProperties": False,
        },
    },
]

_TOOL_NAMES = frozenset(tool["name"] for tool in AGENTIC_TOOLS_CATALOG)


def build_mcp_tools_list() -> list[dict[str, Any]]:
    """Trả về danh sách công cụ đúng định dạng MCP `tools/list`."""
    return [
        {
            "name": item["name"],
            "description": item["description"],
            "inputSchema": item["inputSchema"],
        }
        for item in AGENTIC_TOOLS_CATALOG
    ]


def build_openai_function_schemas() -> list[dict[str, Any]]:
    """Chuyển đổi danh mục công cụ sang định dạng OpenAI / Gemini Function Calling."""
    return [
        {
            "type": "function",
            "function": {
                "name": item["name"],
                "description": item["description"],
                "parameters": item["inputSchema"],
            },
        }
        for item in AGENTIC_TOOLS_CATALOG
    ]


def _import_main_quietly():
    """Lazy-import `main` và đẩy mọi log khởi động sang stderr để giữ stdout JSON-RPC tinh sạch."""
    with redirect_stdout(sys.stderr):
        import main as main_module
    return main_module


def _run_coro_sync(coro: Any) -> Any:
    """Chạy coroutine an toàn dù hiện tại đã có event loop hay chưa."""
    try:
        asyncio.get_running_loop()
    except RuntimeError:
        return asyncio.run(coro)
    from concurrent.futures import ThreadPoolExecutor

    with ThreadPoolExecutor(max_workers=1) as pool:
        return pool.submit(asyncio.run, coro).result()


def _age_band_from_age(age: int) -> str:
    if age < 14:
        return "UNDER_14"
    if age < 16:
        return "14_TO_UNDER_16"
    if age < 18:
        return "16_TO_UNDER_18"
    return "ADULT"


def _dispatch_simulate_penalty(arguments: dict[str, Any]) -> dict[str, Any]:
    from legal_rules import (
        DECREE_RULES,
        INDIVIDUAL,
        ORGANIZATION,
        QueryFacts,
        apply_penalty_rules,
    )
    import workspace_tools

    doc_code = str(arguments.get("doc_code") or "").strip().upper().replace("ND-CP", "NĐ-CP")
    art_raw = str(arguments.get("article_number") or "").strip()
    if not doc_code or not art_raw:
        raise ValueError("Cần cung cấp đầy đủ 'doc_code' và 'article_number'.")
    if doc_code not in DECREE_RULES:
        supported = ", ".join(sorted(DECREE_RULES.keys()))
        raise ValueError(f"Văn bản '{doc_code}' chưa hỗ trợ tính phạt tất định. Hỗ trợ: {supported}.")

    subject = str(arguments.get("subject") or INDIVIDUAL).strip().upper()
    if subject not in {INDIVIDUAL, ORGANIZATION}:
        raise ValueError("Tham số 'subject' phải là 'INDIVIDUAL' hoặc 'ORGANIZATION'.")

    age_raw = arguments.get("age", 25)
    age = int(age_raw) if age_raw is not None else 25
    if not (1 <= age <= 120):
        raise ValueError("Tham số 'age' phải nằm trong khoảng 1..120.")

    base_min = arguments.get("base_min")
    base_max = arguments.get("base_max")
    penalty_payload: dict[str, Any] | None = None

    if base_min is not None and base_max is not None:
        penalty_payload = {
            "type": "FINE",
            "min_amount": int(base_min),
            "max_amount": int(base_max),
        }
    else:
        main_module = _import_main_quietly()
        for row in getattr(main_module, "_CURATED_SIMULATION_ACTIONS", {}).values():
            if (
                str(row.get("doc_code") or "").upper() == doc_code
                and str(row.get("article_number") or "").lower() == art_raw.lower()
                and row.get("min_amount") is not None
                and row.get("max_amount") is not None
            ):
                penalty_payload = {
                    "type": row.get("penalty_type") or "FINE",
                    "min_amount": row["min_amount"],
                    "max_amount": row["max_amount"],
                    "base_subject": row.get("base_subject"),
                }
                break
        if penalty_payload is None and getattr(main_module, "neo4j_driver", None) is not None:
            penalty_payload = workspace_tools._lookup_neo4j_penalty_for_article(
                main_module.neo4j_driver, doc_code, art_raw
            )

    if penalty_payload is None:
        raise ValueError(
            f"Không tìm thấy khung phạt gốc cho Điều {art_raw} ({doc_code}) trong đồ thị. "
            "Vui lòng truyền thêm 'base_min' và 'base_max' (VNĐ)."
        )

    art_ref: int | str = int(art_raw) if art_raw.isdigit() else art_raw.lower()
    facts = QueryFacts(
        subjects=[subject],
        subject_detected=True,
        age=age,
        age_band=_age_band_from_age(age),
        article_refs=[art_ref],
        doc_hints=[doc_code],
    )
    computed = apply_penalty_rules(penalty_payload, doc_code, art_ref, facts)
    calculation = next((r for r in computed["results"] if r.get("subject") == subject), None)
    if not computed.get("rule_supported") or calculation is None:
        raise ValueError(f"Không áp dụng được quy tắc tính phạt tất định cho Điều {art_raw} ({doc_code}).")

    return {
        "doc_code": doc_code,
        "article_number": art_ref,
        "subject": subject,
        "age": age,
        "rule_supported": True,
        "calculation": calculation,
        "results": computed["results"],
        "steps": computed["steps"],
    }


def dispatch_agentic_tool(name: str, arguments: dict[str, Any] | None = None) -> dict[str, Any]:
    """Thực thi trực tiếp một công cụ LexIT đã đăng ký trong `AGENTIC_TOOLS_CATALOG`."""
    if name not in _TOOL_NAMES:
        raise KeyError(f"Unknown tool: {name}")

    args = dict(arguments or {})

    if name == "lexit_redact_pii":
        from legal_rules import redact_sensitive_pii

        text = str(args.get("text") or "")
        if not text.strip():
            raise ValueError("Tham số 'text' không được để trống.")
        return redact_sensitive_pii(text)

    if name == "lexit_simulate_penalty":
        return _dispatch_simulate_penalty(args)

    if name == "lexit_search_documents":
        import workspace_tools

        main_module = _import_main_quietly()
        limit_val = max(1, min(60, int(args.get("limit") or 10)))
        return workspace_tools.search_legal_documents(
            query=str(args.get("query") or ""),
            doc_type=str(args.get("doc_type") or ""),
            status=str(args.get("status") or ""),
            as_of=args.get("as_of_date"),
            limit=limit_val,
            sql_engine=getattr(main_module, "_sql_engine", None),
        )

    if name == "lexit_get_article":
        import workspace_tools

        doc_code = str(args.get("doc_code") or "").strip()
        article_number = str(args.get("article_number") or "").strip()
        if not doc_code or not article_number:
            raise ValueError("Cần cung cấp đầy đủ 'doc_code' và 'article_number'.")
        main_module = _import_main_quietly()
        return workspace_tools.get_article_detail_with_history(
            doc_code=doc_code,
            article_number=article_number,
            sql_engine=getattr(main_module, "_sql_engine", None),
            neo4j_driver=getattr(main_module, "neo4j_driver", None),
            as_of=args.get("as_of_date"),
        )

    if name == "lexit_review_compliance":
        import workspace_tools

        document_text = str(args.get("document_text") or "")
        main_module = _import_main_quietly()
        return workspace_tools.review_it_compliance_document(
            document_text=document_text,
            doc_type=str(args.get("doc_type") or "PRIVACY_POLICY"),
            subject=str(args.get("subject") or "ORGANIZATION"),
            as_of=args.get("as_of_date"),
            neo4j_driver=getattr(main_module, "neo4j_driver", None),
            use_llm=False,
        )

    if name == "lexit_ask_hybrid_rag":
        question = str(args.get("question") or "").strip()
        if not question:
            raise ValueError("Tham số 'question' không được để trống.")
        main_module = _import_main_quietly()
        req = main_module.ChatRequest(
            question=question,
            as_of_date=args.get("as_of_date"),
            comparison_mode=False,
        )
        with redirect_stdout(sys.stderr):
            res = _run_coro_sync(main_module.chat_endpoint(req))
        return {
            "answer": res.get("answer"),
            "effective_as_of": res.get("effective_as_of"),
            "evidence_state": res.get("evidence_state"),
            "symbolic_reasoning": res.get("symbolic_reasoning"),
            "sources": res.get("sources"),
            "suggested_followups": res.get("suggested_followups", []),
        }

    raise KeyError(f"Unknown tool: {name}")


def _jsonrpc_result(req_id: Any, result: dict[str, Any]) -> dict[str, Any]:
    return {"jsonrpc": "2.0", "id": req_id, "result": result}


def _jsonrpc_error(req_id: Any, code: int, message: str) -> dict[str, Any]:
    return {"jsonrpc": "2.0", "id": req_id, "error": {"code": code, "message": message}}


def handle_mcp_request(payload: dict[str, Any]) -> dict[str, Any] | None:
    """Xử lý một gói tin JSON-RPC 2.0 theo chuẩn MCP 2024-11-05."""
    if not isinstance(payload, dict):
        return _jsonrpc_error(None, -32600, "Invalid Request: payload must be a JSON object.")

    req_id = payload.get("id")
    method = payload.get("method")
    if not isinstance(method, str) or not method:
        return _jsonrpc_error(req_id, -32600, "Invalid Request: missing 'method'.")

    # JSON-RPC notifications (no 'id') expect no response frame
    if req_id is None and method.startswith("notifications/"):
        return None

    if method == "initialize":
        return _jsonrpc_result(
            req_id,
            {
                "protocolVersion": MCP_PROTOCOL_VERSION,
                "capabilities": {"tools": {"listChanged": False}},
                "serverInfo": {
                    "name": MCP_SERVER_NAME,
                    "version": MCP_SERVER_VERSION,
                },
            },
        )

    if method == "ping":
        return _jsonrpc_result(req_id, {})

    if method == "tools/list":
        return _jsonrpc_result(req_id, {"tools": build_mcp_tools_list()})

    if method == "tools/call":
        params = payload.get("params")
        if not isinstance(params, dict):
            return _jsonrpc_error(req_id, -32602, "Invalid params: expected object.")
        tool_name = params.get("name")
        arguments = params.get("arguments")
        if not isinstance(tool_name, str) or tool_name not in _TOOL_NAMES:
            return _jsonrpc_error(req_id, -32602, f"Unknown tool: {tool_name}")
        if arguments is not None and not isinstance(arguments, dict):
            return _jsonrpc_error(req_id, -32602, "Invalid params: 'arguments' must be an object.")
        try:
            tool_output = dispatch_agentic_tool(tool_name, arguments or {})
            return _jsonrpc_result(
                req_id,
                {
                    "content": [
                        {
                            "type": "text",
                            "text": json.dumps(tool_output, ensure_ascii=False),
                        }
                    ],
                    "structuredContent": tool_output,
                    "isError": False,
                },
            )
        except Exception as exc:
            err_payload = {"error": str(exc), "tool": tool_name}
            return _jsonrpc_result(
                req_id,
                {
                    "content": [
                        {
                            "type": "text",
                            "text": json.dumps(err_payload, ensure_ascii=False),
                        }
                    ],
                    "isError": True,
                },
            )

    return _jsonrpc_error(req_id, -32601, f"Method not found: {method}")


def run_stdio_server() -> None:
    """Vòng lặp đọc/ghi JSON-RPC 2.0 theo từng dòng qua stdin/stdout."""
    if hasattr(sys.stdin, "reconfigure"):
        sys.stdin.reconfigure(encoding="utf-8", errors="replace")
    if hasattr(sys.stdout, "reconfigure"):
        sys.stdout.reconfigure(encoding="utf-8", errors="replace")

    for raw_line in sys.stdin:
        line = raw_line.strip()
        if not line:
            continue
        try:
            payload = json.loads(line)
        except json.JSONDecodeError as exc:
            resp = _jsonrpc_error(None, -32700, f"Parse error: {exc.msg}")
        else:
            resp = handle_mcp_request(payload)

        if resp is not None:
            sys.stdout.write(json.dumps(resp, ensure_ascii=False) + "\n")
            sys.stdout.flush()


if __name__ == "__main__":
    run_stdio_server()

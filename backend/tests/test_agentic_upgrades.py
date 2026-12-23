"""Unit tests for Agentic Legal upgrades:
- PII Privacy Guard (Law 91/2025/QH15)
- CRAG Multi-Action Query Decomposition
- 3-Stage Contract Redlining Pipeline
- JSON-RPC 2.0 MCP Server (backend/mcp_server.py) & Agentic REST APIs
"""

from __future__ import annotations

import json
from pathlib import Path
import sys
import unittest
from unittest.mock import patch

from langchain_core.documents import Document

BACKEND_DIR = Path(__file__).resolve().parent.parent
ROOT_DIR = BACKEND_DIR.parent
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from legal_rules import decompose_compound_legal_query, redact_sensitive_pii
import main
import mcp_server
import workspace_tools


class PiiPrivacyGuardTests(unittest.TestCase):
    def test_redacts_sensitive_pii_while_preserving_legal_numbers_and_statutes(self) -> None:
        raw = (
            "Khách hàng Nguyễn Văn A, SĐT 0912.345.678 và +84987654321, "
            "CCCD 001099012345, CMND: 123456789, email an.nguyen@example.vn, "
            "thẻ 4111-2222-3333-4444 và STK: 19034567890123. "
            "Theo Nghị định 174/2026/NĐ-CP hiệu lực 01/07/2026 và Luật 91/2025/QH15, "
            "người 15 tuổi có bị phạt 20.000.000 đồng đến 200.000.000 đồng không?"
        )
        res = redact_sensitive_pii(raw)
        redacted = res["redacted_text"]

        # Sensitive PII must be masked
        for secret in (
            "0912.345.678",
            "+84987654321",
            "001099012345",
            "123456789",
            "an.nguyen@example.vn",
            "4111-2222-3333-4444",
            "19034567890123",
        ):
            self.assertNotIn(secret, redacted)

        self.assertIn("[SĐT_ĐÃ_ẨN]", redacted)
        self.assertIn("[CCCD_ĐÃ_ẨN]", redacted)
        self.assertIn("[EMAIL_ĐÃ_ẨN]", redacted)
        self.assertIn("[STK_ĐÃ_ẨN]", redacted)
        self.assertEqual(res["counts_by_type"]["phone"], 2)
        self.assertEqual(res["counts_by_type"]["cccd"], 2)
        self.assertEqual(res["counts_by_type"]["email"], 1)
        self.assertEqual(res["counts_by_type"]["bank_account"], 2)
        self.assertEqual(res["redacted_count"], 7)
        self.assertIn("91/2025/QH15", res["legal_basis"])

        # Legal numbers, ages, dates, and statute codes must remain untouched
        for preserved in (
            "174/2026/NĐ-CP",
            "01/07/2026",
            "91/2025/QH15",
            "15 tuổi",
            "20.000.000 đồng",
            "200.000.000 đồng",
        ):
            self.assertIn(preserved, redacted)

    def test_clean_legal_query_triggers_zero_redactions(self) -> None:
        raw = "Điều 95 Nghị định 174/2026/NĐ-CP phạt cá nhân 10.000.000 đồng đến 20.000.000 đồng đúng không?"
        res = redact_sensitive_pii(raw)
        self.assertEqual(res["redacted_count"], 0)
        self.assertEqual(res["redacted_text"], raw)
        self.assertEqual(res["redacted_types"], [])


class CragQueryDecompositionTests(unittest.TestCase):
    def test_skips_single_action_and_explicit_article_queries(self) -> None:
        self.assertEqual(
            decompose_compound_legal_query("Cá nhân chia sẻ thông tin giả mạo trên mạng xã hội bị phạt bao nhiêu?"),
            [],
        )
        self.assertEqual(
            decompose_compound_legal_query(
                "Điều 95 và Điều 101 Nghị định 174/2026/NĐ-CP vừa quy định tin giả vừa quy định gì?"
            ),
            [],
        )

    def test_splits_vua_vua_and_preserves_subject_prefix(self) -> None:
        q = (
            "Công ty vừa giả mạo trang thông tin điện tử của cơ quan nhà nước, "
            "vừa mua bán dữ liệu cá nhân trái phép thì bị phạt bao nhiêu?"
        )
        parts = decompose_compound_legal_query(q)
        self.assertEqual(len(parts), 2)
        self.assertTrue(parts[0].lower().startswith("công ty "))
        self.assertTrue(parts[1].lower().startswith("công ty "))
        self.assertIn("giả mạo trang thông tin điện tử", parts[0].lower())
        self.assertIn("mua bán dữ liệu cá nhân", parts[1].lower())

    def test_splits_semicolon_and_dong_thoi_compound_query(self) -> None:
        q = "Cá nhân phát tán tin nhắn rác; đồng thời xâm nhập trái phép tài khoản mạng của người khác"
        parts = decompose_compound_legal_query(q)
        self.assertEqual(len(parts), 2)
        self.assertTrue(parts[0].lower().startswith("cá nhân "))
        self.assertTrue(parts[1].lower().startswith("cá nhân "))
        self.assertIn("tin nhắn rác", parts[0].lower())
        self.assertIn("xâm nhập trái phép", parts[1].lower())


class RetrievalBundleAgenticIntegrationTests(unittest.TestCase):
    def test_prepare_retrieval_bundle_redacts_pii_and_runs_crag_decomposition(self) -> None:
        def _fake_pg(query, facts, query_vector, as_of=None, k=5):
            if "dữ liệu cá nhân" in query.lower():
                return [
                    Document(
                        page_content="Điều 12 Nghị định 330/2026/NĐ-CP về mua bán dữ liệu cá nhân.",
                        metadata={
                            "doc_code": "330/2026/NĐ-CP",
                            "doc_title": "Nghị định 330/2026/NĐ-CP",
                            "article_number": "12",
                            "article_id": "330/2026/NĐ-CP:12",
                        },
                    )
                ]
            return [
                Document(
                    page_content="Điều 93 Nghị định 174/2026/NĐ-CP về giả mạo trang thông tin điện tử.",
                    metadata={
                        "doc_code": "174/2026/NĐ-CP",
                        "doc_title": "Nghị định 174/2026/NĐ-CP",
                        "article_number": "93",
                        "article_id": "174/2026/NĐ-CP:93",
                    },
                )
            ]

        def _fake_kg(facts, raw_question, neural_article_ids, query_vector, as_of, reference_date=None):
            if "dữ liệu cá nhân" in raw_question.lower():
                return {
                    "matched_actions": [
                        {
                            "doc_code": "330/2026/NĐ-CP",
                            "doc_title": "Nghị định 330/2026/NĐ-CP",
                            "article_number": "12",
                            "action_name": "Mua bán dữ liệu cá nhân trái phép",
                        }
                    ],
                    "penalty_calculations": [],
                    "provision_versions": [],
                    "rule_steps": [],
                    "status_notices": [],
                    "graph_view": {"nodes": [{"id": "doc:330", "label": "NĐ 330"}], "edges": []},
                }
            return {
                "matched_actions": [
                    {
                        "doc_code": "174/2026/NĐ-CP",
                        "doc_title": "Nghị định 174/2026/NĐ-CP",
                        "article_number": "93",
                        "action_name": "Giả mạo trang thông tin điện tử",
                    }
                ],
                "penalty_calculations": [],
                "provision_versions": [],
                "rule_steps": [],
                "status_notices": [],
                "graph_view": {"nodes": [{"id": "doc:174", "label": "NĐ 174"}], "edges": []},
            }

        req = main.ChatRequest(
            question=(
                "Công ty vừa giả mạo trang thông tin điện tử của cơ quan nhà nước, "
                "vừa mua bán dữ liệu cá nhân trái phép (liên hệ SĐT 0912345678, CCCD 001099012345, "
                "email contact@victim.vn) thì bị phạt bao nhiêu?"
            ),
            as_of_date="2026-11-02",
            comparison_mode=True,
        )

        with patch.object(main, "_get_cached_embedding", return_value=None), \
             patch.object(main, "fast_embed_query", return_value=None), \
             patch.object(main, "fast_pg_hybrid_search", side_effect=_fake_pg), \
             patch.object(main, "query_knowledge_graph", side_effect=_fake_kg):
            bundle = main._prepare_retrieval_bundle(req)

        self.assertIsNone(bundle["early_response"])
        # Raw PII must never leak into outbound LLM prompts
        for prompt_key in ("hybrid_prompt_text", "naive_prompt_text"):
            prompt_text = bundle[prompt_key]
            self.assertNotIn("0912345678", prompt_text)
            self.assertNotIn("001099012345", prompt_text)
            self.assertNotIn("contact@victim.vn", prompt_text)
            self.assertIn("[SĐT_ĐÃ_ẨN]", prompt_text)

        rule_names = [s.get("rule") for s in bundle["symbolic_reasoning"]["rule_steps"]]
        self.assertIn("PII_PRIVACY_GUARD_91_2025", rule_names)
        self.assertIn("CRAG_MULTI_ACTION_DECOMPOSITION", rule_names)

        merged_docs = {a["doc_code"] for a in bundle["symbolic_reasoning"]["matched_actions"]}
        self.assertIn("174/2026/NĐ-CP", merged_docs)
        self.assertIn("330/2026/NĐ-CP", merged_docs)


class ThreeStageContractRedliningTests(unittest.TestCase):
    def test_review_compliance_segments_clauses_redacts_pii_and_generates_redlines(self) -> None:
        sample_policy = (
            "Điều 1. Thu thập dữ liệu cá nhân.\n"
            "Công ty thu thập thông tin của khách hàng qua email dpo@acme.vn, SĐT 0987654321 và CCCD 001098765432.\n\n"
            "Điều 2. Bảo mật hệ thống.\n"
            "Công ty cam kết bảo vệ dữ liệu và thông báo sự cố khi cần thiết.\n"
        )
        captured_prompts: list[str] = []

        class _FakeLlm:
            def invoke(self, prompt: str):
                captured_prompts.append(prompt)
                return type("Resp", (), {"content": "Nhận xét kiểm thử ngắn gọn."})()

        report = workspace_tools.review_it_compliance_document(
            document_text=sample_policy,
            doc_type="PRIVACY_POLICY",
            subject="ORGANIZATION",
            as_of="2026-11-02",
            neo4j_driver=None,
            llm=_FakeLlm(),
            use_llm=True,
        )

        # Validate against FastAPI Pydantic contract
        validated = main.ComplianceReviewResponse.model_validate(report)
        self.assertEqual(validated.clause_count, 2)
        self.assertIsNotNone(validated.pii_protection)
        self.assertEqual(validated.pii_protection["redacted_count"], 3)
        self.assertTrue(validated.redline_patch_markdown)
        self.assertIn("Bản vá điều khoản đề xuất", validated.redline_patch_markdown)

        # LLM prompt must have redacted PII
        self.assertEqual(len(captured_prompts), 1)
        self.assertNotIn("0987654321", captured_prompts[0])
        self.assertNotIn("001098765432", captured_prompts[0])
        self.assertNotIn("dpo@acme.vn", captured_prompts[0])

        actions = {
            f["redline"]["action"]
            for f in report["findings"]
            if f.get("redline") is not None
        }
        self.assertIn("AMEND_CLAUSE", actions)
        self.assertIn("INSERT_CLAUSE", actions)

        amended = [f for f in report["findings"] if (f.get("redline") or {}).get("action") == "AMEND_CLAUSE"]
        self.assertTrue(any(f.get("matched_clause_ref") in {"Điều 1", "Điều 2"} for f in amended))

    def test_generate_legal_draft_redacts_pii_before_llm_invoke(self) -> None:
        captured_prompts: list[str] = []

        class _FakeLlm:
            def invoke(self, prompt: str):
                captured_prompts.append(prompt)
                return type(
                    "Resp",
                    (),
                    {
                        "content": (
                            "# THÔNG BÁO SỰ CỐ ĐÃ CHUẨN HÓA\n\n"
                            "Căn cứ Luật 91/2025/QH15 và Nghị định 13/2023/NĐ-CP Điều 23, "
                            "đơn vị báo cáo [SĐT_ĐÃ_ẨN] xác nhận đã tiếp nhận thông tin sự cố."
                        )
                    },
                )()

        result = workspace_tools.generate_legal_draft(
            template_type="DATA_BREACH_72H",
            party_a="Công ty ABC (SĐT 0912345678)",
            party_b="Cục An ninh mạng (email contact@victim.vn)",
            incident_or_scope="Lộ dữ liệu CCCD 001099012345 của khách hàng",
            as_of="2026-11-02",
            llm=_FakeLlm(),
            use_llm=True,
        )

        self.assertTrue(result["llm_refined"])
        self.assertEqual(len(captured_prompts), 1)
        prompt_sent = captured_prompts[0]
        self.assertNotIn("0912345678", prompt_sent)
        self.assertNotIn("001099012345", prompt_sent)
        self.assertNotIn("contact@victim.vn", prompt_sent)
        self.assertIn("[SĐT_ĐÃ_ẨN]", prompt_sent)
        self.assertIn("[CCCD_ĐÃ_ẨN]", prompt_sent)
        self.assertIn("[EMAIL_ĐÃ_ẨN]", prompt_sent)
        self.assertIn("91/2025/QH15", prompt_sent)


class McpServerAndAgenticApiTests(unittest.TestCase):
    def test_mcp_protocol_lifecycle_and_tool_calls(self) -> None:
        # 1. initialize
        init_res = mcp_server.handle_mcp_request({"jsonrpc": "2.0", "id": 1, "method": "initialize"})
        self.assertIsNotNone(init_res)
        self.assertEqual(init_res["result"]["protocolVersion"], mcp_server.MCP_PROTOCOL_VERSION)
        self.assertEqual(init_res["result"]["serverInfo"]["name"], mcp_server.MCP_SERVER_NAME)

        # 2. notification returns None
        self.assertIsNone(
            mcp_server.handle_mcp_request({"jsonrpc": "2.0", "method": "notifications/initialized"})
        )

        # 3. ping
        ping_res = mcp_server.handle_mcp_request({"jsonrpc": "2.0", "id": 2, "method": "ping"})
        self.assertEqual(ping_res["result"], {})

        # 4. tools/list returns all 6 registered legal tools
        list_res = mcp_server.handle_mcp_request({"jsonrpc": "2.0", "id": 3, "method": "tools/list"})
        tool_names = [t["name"] for t in list_res["result"]["tools"]]
        self.assertEqual(len(tool_names), 6)
        self.assertEqual(
            set(tool_names),
            {
                "lexit_ask_hybrid_rag",
                "lexit_search_documents",
                "lexit_get_article",
                "lexit_simulate_penalty",
                "lexit_review_compliance",
                "lexit_redact_pii",
            },
        )

        # 5. tools/call -> lexit_redact_pii
        pii_res = mcp_server.handle_mcp_request(
            {
                "jsonrpc": "2.0",
                "id": 4,
                "method": "tools/call",
                "params": {
                    "name": "lexit_redact_pii",
                    "arguments": {"text": "SĐT 0912345678, phạt 20.000.000 đồng"},
                },
            }
        )
        self.assertFalse(pii_res["result"]["isError"])
        pii_data = json.loads(pii_res["result"]["content"][0]["text"])
        self.assertEqual(pii_data["redacted_count"], 1)
        self.assertIn("20.000.000 đồng", pii_data["redacted_text"])

        # 6. tools/call -> lexit_simulate_penalty (adult individual + 15-year-old minor)
        sim_adult = mcp_server.handle_mcp_request(
            {
                "jsonrpc": "2.0",
                "id": 5,
                "method": "tools/call",
                "params": {
                    "name": "lexit_simulate_penalty",
                    "arguments": {
                        "doc_code": "174/2026/NĐ-CP",
                        "article_number": "95",
                        "subject": "INDIVIDUAL",
                        "age": 25,
                        "base_min": 10_000_000,
                        "base_max": 20_000_000,
                    },
                },
            }
        )
        self.assertFalse(sim_adult["result"]["isError"])
        adult_calc = sim_adult["result"]["structuredContent"]["calculation"]
        self.assertEqual(adult_calc["min_amount"], 5_000_000)
        self.assertEqual(adult_calc["max_amount"], 10_000_000)

        sim_minor = mcp_server.handle_mcp_request(
            {
                "jsonrpc": "2.0",
                "id": 6,
                "method": "tools/call",
                "params": {
                    "name": "lexit_simulate_penalty",
                    "arguments": {
                        "doc_code": "174/2026/NĐ-CP",
                        "article_number": "95",
                        "subject": "INDIVIDUAL",
                        "age": 15,
                        "base_min": 10_000_000,
                        "base_max": 20_000_000,
                    },
                },
            }
        )
        self.assertFalse(sim_minor["result"]["isError"])
        minor_calc = sim_minor["result"]["structuredContent"]["calculation"]
        self.assertIn("cảnh cáo", minor_calc["display"].lower())

        # 7. tools/call -> lexit_search_documents & lexit_review_compliance
        with patch.object(main, "_sql_engine", None), patch.object(main, "neo4j_driver", None):
            search_res = mcp_server.handle_mcp_request(
                {
                    "jsonrpc": "2.0",
                    "id": 7,
                    "method": "tools/call",
                    "params": {
                        "name": "lexit_search_documents",
                        "arguments": {"query": "91/2025/QH15", "limit": 5},
                    },
                }
            )
            self.assertFalse(search_res["result"]["isError"])
            self.assertGreaterEqual(search_res["result"]["structuredContent"]["total"], 1)

            rev_res = mcp_server.handle_mcp_request(
                {
                    "jsonrpc": "2.0",
                    "id": 8,
                    "method": "tools/call",
                    "params": {
                        "name": "lexit_review_compliance",
                        "arguments": {
                            "document_text": "Điều 1. Chính sách quyền riêng tư của Công ty ABC thu thập dữ liệu người dùng.",
                            "as_of_date": "2026-11-02",
                        },
                    },
                }
            )
            self.assertFalse(rev_res["result"]["isError"])
            self.assertIn("redline_patch_markdown", rev_res["result"]["structuredContent"])

        # 8. Error handling: unknown tool (-32602), unknown method (-32601), invalid tool input (isError=True)
        unknown_tool = mcp_server.handle_mcp_request(
            {
                "jsonrpc": "2.0",
                "id": 9,
                "method": "tools/call",
                "params": {"name": "nonexistent_tool", "arguments": {}},
            }
        )
        self.assertEqual(unknown_tool["error"]["code"], -32602)

        unknown_method = mcp_server.handle_mcp_request({"jsonrpc": "2.0", "id": 10, "method": "bogus/method"})
        self.assertEqual(unknown_method["error"]["code"], -32601)

        bad_args = mcp_server.handle_mcp_request(
            {
                "jsonrpc": "2.0",
                "id": 11,
                "method": "tools/call",
                "params": {"name": "lexit_redact_pii", "arguments": {"text": "   "}},
            }
        )
        self.assertTrue(bad_args["result"]["isError"])

    def test_agent_rest_endpoints_match_pydantic_contracts(self) -> None:
        manifest_payload = main.agent_tools_manifest_endpoint()
        manifest = main.AgentToolsManifestResponse.model_validate(manifest_payload)
        self.assertEqual(manifest.total_tools, 6)
        self.assertEqual(len(manifest.tools), 6)
        self.assertEqual(len(manifest.openai_functions), 6)
        self.assertEqual(manifest.openai_functions[0]["type"], "function")

        redact_payload = main.agent_pii_redact_endpoint(
            main.PiiRedactionRequest(text="Email admin@test.vn và SĐT 0912345678")
        )
        redacted = main.PiiRedactionResponse.model_validate(redact_payload)
        self.assertEqual(redacted.redacted_count, 2)
        self.assertNotIn("admin@test.vn", redacted.redacted_text)
        self.assertNotIn("0912345678", redacted.redacted_text)


class SuperpowersGateAndSkillSyncTests(unittest.TestCase):
    def test_lexit_superpowers_gate_skill_enforces_iron_laws_and_rationalization_table(self) -> None:
        skill_path = ROOT_DIR / ".agents" / "skills" / "lexit-superpowers-gate" / "SKILL.md"
        if not skill_path.exists():
            self.skipTest("Local .agents/ directory is gitignored in CI environments")
        content = skill_path.read_text(encoding="utf-8")

        self.assertTrue(content.startswith("---\n"), "SKILL.md must begin with YAML frontmatter")
        self.assertIn("name: lexit-superpowers-gate", content)
        self.assertIn("description:", content)

        # Iron Laws & 5-Step Gate Function
        for token in (
            "NO PRODUCTION RULE/PARSER/QUERY CHANGE WITHOUT A FAILING TEST FIRST",
            "NO COMPLETION CLAIMS WITHOUT FRESH VERIFICATION EVIDENCE",
            "IDENTIFY",
            "RUN",
            "READ",
            "VERIFY",
            "ONLY THEN",
        ):
            self.assertIn(token, content, f"Missing Superpowers gate token: {token}")

        # All 4 LexIT verification gates & Anti-Rationalization coverage
        for token in (
            "ruff check",
            "unittest discover",
            "evaluate_benchmark.py",
            "npm run build",
            "LOWER(e.cmetadata->>'article_number')",
            "collect()",
            "91/2025/QH15",
            "research",
            "git worktree",
        ):
            self.assertIn(token, content, f"Missing LexIT safeguard token: {token}")

    def test_all_workspace_skills_are_documented_in_agents_md(self) -> None:
        skills_root = ROOT_DIR / ".agents" / "skills"
        agents_md_path = ROOT_DIR / "AGENTS.md"
        if not skills_root.exists() or not agents_md_path.exists():
            self.skipTest("Local .agents/ and AGENTS.md are gitignored in CI environments")
        agents_text = agents_md_path.read_text(encoding="utf-8")
        skill_dirs = sorted(
            d.name for d in skills_root.iterdir() if d.is_dir() and (d / "SKILL.md").exists()
        )
        self.assertGreaterEqual(len(skill_dirs), 1)
        missing = [name for name in skill_dirs if f"/{name}" not in agents_text]
        self.assertEqual(missing, [], f"Workspace skills missing from AGENTS.md: {missing}")


if __name__ == "__main__":
    unittest.main()

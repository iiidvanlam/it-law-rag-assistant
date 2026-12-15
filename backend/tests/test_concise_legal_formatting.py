"""Strict TDD tests for concise, bolded, non-verbatim Legal AI responses & LLM failover:
1. Default LLM_MAX_TOKENS <= 1024 (avoids OpenRouter HTTP 402 reservation failure) + Gemini fallback LLM helper.
2. NEURO_SYMBOLIC_PROMPT enforces direct-answer lead, purposeful **bold**, and bans verbatim law dumps.
3. _synthesize_deterministic_hybrid_answer formats crisp ### headings + **bold** without dumping raw PDF snippets when penalty calculations already exist.
4. Social-media user queries rank Điều 95 (174/2026/NĐ-CP) ahead of platform-operator Điều 94.
5. output_verifier does not append duplicate 'Khung phạt chuẩn hóa' lines when LLM already stated exact primary amounts.
"""

from __future__ import annotations

import os
from pathlib import Path
import sys
import unittest
from unittest.mock import patch

BACKEND_DIR = Path(__file__).resolve().parent.parent
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

import config
import main
from output_verifier import _verify_and_guard_llm_output


class LlmFailoverConfigTests(unittest.TestCase):
    def test_default_llm_max_tokens_prevents_402_and_fallback_llm_exists(self) -> None:
        self.assertLessEqual(config.LLM_MAX_TOKENS, 1024)
        self.assertTrue(callable(getattr(config, "create_fallback_llm", None)))

        with patch.dict(os.environ, {"GEMINI_API_KEY": "", "GOOGLE_API_KEY": ""}, clear=False):
            with patch("config.load_dotenv"):
                self.assertIsNone(config.create_fallback_llm())

    def test_extract_llm_content_handles_str_and_gemini_block_lists(self) -> None:
        class _MockMsg:
            def __init__(self, content):
                self.content = content

        self.assertEqual(main._extract_llm_content(_MockMsg("**Điều 95**")), "**Điều 95**")
        self.assertEqual(
            main._extract_llm_content(
                _MockMsg(
                    [
                        {"type": "thinking", "thinking": "internal"},
                        {"type": "text", "text": "Phạt **10.000.000 đồng**."},
                    ]
                )
            ),
            "Phạt **10.000.000 đồng**.",
        )


class PromptAndDeterministicFormattingTests(unittest.TestCase):
    def test_neuro_symbolic_prompt_enforces_concise_bold_direct_style(self) -> None:
        prompt = main.NEURO_SYMBOLIC_PROMPT
        self.assertIn("### 1. Kết luận trọng tâm", prompt)
        self.assertIn("**", prompt)
        self.assertRegex(prompt.lower(), r"không\s+chép\s+nguyên\s+văn|không\s+bê\s+nguyên\s+văn")

    def test_deterministic_synthesis_uses_headings_bold_and_skips_raw_source_dump_when_penalties_exist(self) -> None:
        bundle = {
            "symbolic_reasoning": {
                "facts": {"doc_hints": ["174/2026/NĐ-CP"], "article_refs": []},
                "penalty_calculations": [
                    {
                        "action_id": "174:95:1a",
                        "action": "Cung cấp, chia sẻ thông tin giả mạo, thông tin sai sự thật trên mạng xã hội",
                        "clause": "Khoản 1 Điểm a",
                        "article": "Điều 95 (Nghị định 174/2026/NĐ-CP)",
                        "article_number": 95,
                        "doc_code": "174/2026/NĐ-CP",
                        "effective_from": "2026-07-01",
                        "effective_to": None,
                        "base_min": 20_000_000,
                        "base_max": 30_000_000,
                        "calculations": [
                            {
                                "subject": "INDIVIDUAL",
                                "subject_label": "Cá nhân",
                                "applicable": True,
                                "min_amount": 10_000_000,
                                "max_amount": 15_000_000,
                                "display": "10.000.000 đồng - 15.000.000 đồng",
                                "formula": "Cá nhân = 1/2 × mức phạt Tổ chức",
                            }
                        ],
                        "sanctions": [
                            "Buộc gỡ bỏ thông tin sai sự thật đối với hành vi vi phạm quy định tại khoản 1 Điều này;; Buộc gỡ bỏ thông tin sai sự thật đối với hành vi vi phạm quy định tại khoản 1 Điều này."
                        ],
                    }
                ],
                "matched_actions": [],
                "rule_steps": [],
                "law_paths": [],
                "as_of_date": "2026-12-08",
            },
            "sources": [
                {
                    "title": "Nghị định 174/2026/NĐ-CP",
                    "article": "Điều 95",
                    "snippet": "1. Phạt tiền từ 20.000.000 đồng đến 30.000.000 đồng... " + ("Nội dung nguyên văn dài " * 30),
                }
                for _ in range(5)
            ],
        }
        ans = main._synthesize_deterministic_hybrid_answer(bundle)
        self.assertIn("### 1. Kết luận trọng tâm", ans)
        self.assertIn("**10.000.000 đồng - 15.000.000 đồng**", ans)
        self.assertIn("**Cá nhân**", ans)
        self.assertNotIn("Trích dẫn nguồn [", ans)
        self.assertNotIn(";;", ans)
        self.assertLess(len(ans), 1800)


class SocialUserRankingAndVerifierTests(unittest.TestCase):
    def test_social_media_user_query_ranks_article_95_ahead_of_platform_article_94(self) -> None:
        req = main.ChatRequest(
            question="Một cá nhân đăng tin sai sự thật lên Facebook bị phạt bao nhiêu tiền?",
            comparison_mode=False,
        )
        bundle = main._prepare_retrieval_bundle(req)
        calcs = bundle["symbolic_reasoning"].get("penalty_calculations") or []
        self.assertGreaterEqual(len(calcs), 1)
        self.assertEqual(str(calcs[0].get("article_number")), "95")
        self.assertEqual(calcs[0].get("doc_code"), "174/2026/NĐ-CP")
        # Prompt đầu vào phải đủ gọn (< 7500 ký tự ~ <= 3000 token) để tránh lỗi 402 prompt limit trên OpenRouter
        self.assertLess(len(bundle.get("hybrid_prompt_text") or ""), 7500)
        # Bản tổng hợp tất định phải cô đọng, không xả các dòng dấu vết BASE_SUBJECT/CAP_CHECK của điều luật phụ
        det_ans = main._synthesize_deterministic_hybrid_answer(bundle)
        self.assertLess(len(det_ans), 2400)
        self.assertNotIn("Xác định chủ thể áp dụng gốc", det_ans)
        self.assertNotIn("Kiểm tra mức trần phạt tiền tối đa", det_ans)

    def test_output_verifier_avoids_duplicate_or_secondary_footer_when_primary_amounts_present(self) -> None:
        bundle = {
            "symbolic_reasoning": {
                "facts": {"article_refs": [], "doc_hints": []},
                "rule_steps": [],
                "penalty_calculations": [
                    {
                        "doc_code": "174/2026/NĐ-CP",
                        "article_number": 95,
                        "calculations": [
                            {
                                "subject_label": "Cá nhân",
                                "applicable": True,
                                "min_amount": 10_000_000,
                                "max_amount": 15_000_000,
                                "display": "10.000.000 đồng - 15.000.000 đồng",
                            }
                        ],
                    },
                    {
                        "doc_code": "174/2026/NĐ-CP",
                        "article_number": 94,
                        "calculations": [
                            {
                                "subject_label": "Cá nhân",
                                "applicable": True,
                                "min_amount": 25_000_000,
                                "max_amount": 35_000_000,
                                "display": "25.000.000 đồng - 35.000.000 đồng",
                            }
                        ],
                    },
                ],
            },
            "sources": [],
        }
        concise_llm_answer = (
            "### 1. Kết luận trọng tâm\n"
            "Cá nhân đăng tin sai sự thật lên Facebook bị phạt tiền từ **10.000.000 đồng đến 15.000.000 đồng** "
            "theo **Điểm a Khoản 1 Điều 95 Nghị định 174/2026/NĐ-CP**."
        )
        verified = _verify_and_guard_llm_output(concise_llm_answer, bundle)
        self.assertNotIn("Khung phạt chuẩn hóa", verified)
        self.assertNotIn("25.000.000", verified)


class UxAuditPolishTests(unittest.TestCase):
    def test_guardrail_early_response_sets_blocked_flag_and_returns_it_starters(self) -> None:
        from datetime import date
        from legal_rules import analyze_question
        from main import _build_guardrail_early_response
        from workspace_tools import generate_suggested_followups

        facts = analyze_question("Vượt đèn đỏ xe máy bị phạt bao nhiêu tiền?")
        early_bundle = _build_guardrail_early_response(
            answer="Ngoài phạm vi Pháp luật CNTT.",
            facts=facts,
            rule="IRRELEVANT_QUERY_GUARDRAIL",
            basis="Domain Relevance Filter",
            detail="Chặn truy vấn giao thông.",
            effective_date=date(2026, 11, 19),
        )
        reasoning = early_bundle["symbolic_reasoning"]
        self.assertTrue(reasoning.get("guardrail_blocked"))

        followups = generate_suggested_followups(
            "Vượt đèn đỏ xe máy bị phạt bao nhiêu tiền?",
            reasoning,
            [],
        )
        self.assertEqual(len(followups), 3)
        joined = " | ".join(followups)
        self.assertNotIn("Thời hiệu xử phạt", joined)
        self.assertNotIn("chuyển từ xử phạt hành chính", joined)
        self.assertIn("91/2025/QH15", joined)

        # Also works when only *_GUARDRAIL rule_steps are present without explicit flag
        fallback_followups = generate_suggested_followups(
            "Vượt đèn đỏ xe máy?",
            {"rule_steps": [{"rule": "OUT_OF_SCOPE_GUARDRAIL"}]},
            [],
        )
        self.assertEqual(len(fallback_followups), 3)
        self.assertNotIn("Thời hiệu xử phạt", " | ".join(fallback_followups))

    def test_document_type_and_domain_classification_for_official_letter_and_ip_laws(self) -> None:
        from legal_parser import DOCUMENT_REGISTRY
        from workspace_tools import _infer_doc_type_label, _infer_it_domain

        entry_48 = next((e for e in DOCUMENT_REGISTRY if e.get("code") == "48/CP-KGVX"), None)
        self.assertIsNotNone(entry_48)
        self.assertEqual(entry_48.get("type"), "OFFICIAL_LETTER")
        self.assertEqual(_infer_doc_type_label("48/CP-KGVX", "OFFICIAL_LETTER"), ("OFFICIAL_LETTER", "Công văn"))
        self.assertEqual(_infer_doc_type_label("48/CP-KGVX", "DECREE"), ("OFFICIAL_LETTER", "Công văn"))

        self.assertEqual(
            _infer_it_domain("07/2022/QH15", "Luật sửa đổi, bổ sung một số điều của Luật Sở hữu trí tuệ 2022"),
            "Sở hữu trí tuệ & Phần mềm",
        )
        self.assertEqual(
            _infer_it_domain("131/2025/QH15", "Luật sửa đổi, bổ sung một số điều của Luật Sở hữu trí tuệ 2025"),
            "Sở hữu trí tuệ & Phần mềm",
        )


if __name__ == "__main__":
    unittest.main()

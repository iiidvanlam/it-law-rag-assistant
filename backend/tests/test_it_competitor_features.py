"""Strict TDD tests for IT-Law features inspired by LEXcentra & AI Pháp luật:
1. IT Administrative Procedures & Licensing Lookup (/legal/procedures/search)
2. Internal Enterprise IT Policy check in Compliance Review (internal_policy_text + PII Guard)
3. Executive Compliance Briefs on Legal Updates & Legal Document Search
4. Bilingual Legal Q&A / Clause Translation support (ChatRequest.response_language)
"""

from __future__ import annotations

from pathlib import Path
import sys
import unittest

from pydantic import ValidationError

BACKEND_DIR = Path(__file__).resolve().parent.parent
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

import main
import workspace_tools


class ItAdministrativeProceduresTests(unittest.TestCase):
    def test_search_it_procedures_catalog_and_filtering(self) -> None:
        all_res = workspace_tools.search_it_administrative_procedures()
        self.assertGreaterEqual(all_res["total"], 8)
        self.assertGreaterEqual(len(all_res["categories"]), 4)

        items = all_res["items"]
        ids = {item["id"] for item in items}
        self.assertIn("PROC_DLP_BREACH_72H", ids)
        self.assertIn("PROC_DLP_DPIA_60D", ids)
        self.assertIn("PROC_SNS_LICENSE_147", ids)

        for item in items:
            self.assertTrue(item["title"])
            self.assertTrue(item["authority"])
            self.assertTrue(item["processing_time"])
            self.assertTrue(item["doc_code"])
            self.assertTrue(item["article_number"])
            self.assertGreaterEqual(len(item["required_dossier"]), 2)
            self.assertGreaterEqual(len(item["steps"]), 2)

        dlp_only = workspace_tools.search_it_administrative_procedures(category="DLP")
        self.assertGreaterEqual(dlp_only["total"], 3)
        for item in dlp_only["items"]:
            self.assertEqual(item["category"], "DLP")

        breach_hit = workspace_tools.search_it_administrative_procedures(query="72 giờ")
        self.assertGreaterEqual(breach_hit["total"], 1)
        self.assertEqual(breach_hit["items"][0]["id"], "PROC_DLP_BREACH_72H")

    def test_procedures_endpoint_registered_with_rate_limit_and_schema(self) -> None:
        self.assertIn("/legal/procedures/search", main._RATE_LIMITS)
        payload = main.legal_procedures_search_endpoint(q="mạng xã hội", category="ALL", limit=10)
        validated = main.LegalProceduresSearchResponse.model_validate(payload)
        self.assertGreaterEqual(validated.total, 1)


class InternalPolicyComplianceTests(unittest.TestCase):
    def test_review_compliance_evaluates_internal_it_rules_and_redacts_pii(self) -> None:
        contract_text = (
            "Điều 1. Hợp đồng cung cấp dịch vụ phần mềm SaaS. "
            "Bên xử lý dữ liệu cam kết lưu trữ nhật ký hệ thống tối thiểu 12 tháng tại Việt Nam "
            "và thông báo sự cố trong 72 giờ theo Nghị định 13/2023/NĐ-CP."
        )
        internal_rules = (
            "1. Lưu trữ nhật ký hệ thống tối thiểu 12 tháng tại Việt Nam (liên hệ DPO: dpo@company.vn, SĐT 0912345678);\n"
            "2. Bắt buộc mã hóa cơ sở dữ liệu khách hàng bằng chuẩn AES-256 và HSM riêng biệt."
        )
        res = workspace_tools.review_it_compliance_document(
            document_text=contract_text,
            doc_type="SOFTWARE_CONTRACT",
            internal_policy_text=internal_rules,
        )
        self.assertEqual(res.get("internal_rules_evaluated"), 2)
        self.assertGreaterEqual(res["pii_protection"]["redacted_count"], 2)

        internal_findings = [f for f in res["findings"] if f.get("is_internal_rule")]
        self.assertEqual(len(internal_findings), 2)
        self.assertEqual(internal_findings[0]["rule_id"], "INTERNAL-01")
        self.assertEqual(internal_findings[0]["status"], "PASS")
        self.assertEqual(internal_findings[1]["rule_id"], "INTERNAL-02")
        self.assertEqual(internal_findings[1]["status"], "MISSING")
        self.assertNotIn("dpo@company.vn", internal_findings[0]["title"])
        self.assertNotIn("0912345678", internal_findings[0]["title"])
        self.assertIn("INTERNAL-02", res["redline_patch_markdown"])

    def test_internal_policy_does_not_false_pass_on_short_substring_collisions(self) -> None:
        sample_policy = (
            "CHÍNH SÁCH BẢO MẬT ỨNG DỤNG CÔNG NGHỆ\n"
            "Chúng tôi thu thập họ tên, số điện thoại và nhật ký sử dụng ứng dụng để cung cấp dịch vụ.\n"
            "Dữ liệu có thể được gửi kèm email quảng cáo sản phẩm mới cho khách hàng.\n"
            "Máy chủ lưu trữ hiện đặt trên nền tảng điện toán đám mây tại nước ngoài."
        )
        res = workspace_tools.review_it_compliance_document(
            document_text=sample_policy,
            doc_type="PRIVACY_POLICY",
            internal_policy_text="1. Bắt buộc mã hóa cơ sở dữ liệu khách hàng bằng chuẩn AES-256",
        )
        internal_findings = [f for f in res["findings"] if f.get("is_internal_rule")]
        self.assertEqual(len(internal_findings), 1)
        self.assertEqual(internal_findings[0]["status"], "MISSING")


class ExecutiveSummaryAndBilingualChatTests(unittest.TestCase):
    def test_updates_and_document_search_include_executive_compliance_briefs(self) -> None:
        updates = workspace_tools.list_legal_updates(limit=15)
        self.assertGreaterEqual(len(updates["items"]), 5)
        for item in updates["items"]:
            self.assertTrue(isinstance(item.get("executive_summary"), str) and len(item["executive_summary"]) > 20)
            self.assertTrue(
                isinstance(item.get("compliance_highlights"), list)
                and len(item["compliance_highlights"]) >= 2
            )

        docs = workspace_tools.search_legal_documents(query="174/2026", limit=5)
        self.assertGreaterEqual(len(docs["items"]), 1)
        first = docs["items"][0]
        self.assertTrue(first.get("executive_summary"))
        self.assertGreaterEqual(len(first.get("compliance_highlights") or []), 2)

    def test_chat_request_validates_response_language(self) -> None:
        req_default = main.ChatRequest(question="Điều 8 Luật An ninh mạng cấm hành vi nào?")
        self.assertEqual(req_default.response_language, "vi")

        req_en = main.ChatRequest(
            question="What is the data breach notification deadline under Decree 13/2023/ND-CP?",
            response_language="en",
        )
        self.assertEqual(req_en.response_language, "en")

        with self.assertRaises(ValidationError):
            main.ChatRequest(question="Test", response_language="fr")


if __name__ == "__main__":
    unittest.main()

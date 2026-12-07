import re
import sys
import unittest
from pathlib import Path
from unittest.mock import patch

BACKEND_DIR = Path(__file__).resolve().parents[1]
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from legal_parser import (
    Article,
    LegalDocument,
    _is_consolidated_source,
    apply_effective_dates,
    identify_document_by_name,
    load_corpus,
)


class LegalParserMetadataTests(unittest.TestCase):
    def test_current_decree_files_have_registry_entries(self):
        self.assertEqual(
            identify_document_by_name("174-2026-ndcp.docx")["code"],
            "174/2026/NĐ-CP",
        )

    def test_canonical_edition_detection(self):
        self.assertTrue(_is_consolidated_source("Nội-dung-hợp-nhất-Luật-67-2006-QH11.pdf"))
        self.assertFalse(_is_consolidated_source("luat-cong-nghe-thong-tin-67-2006-QH11.pdf"))
        self.assertEqual(
            identify_document_by_name("330-2026-ndcp.docx")["code"],
            "330/2026/NĐ-CP",
        )
        self.assertEqual(
            identify_document_by_name("2022_645_646_08-vbhn-btttt.pdf")["code"],
            "15/2020/NĐ-CP",
        )

    def test_repealed_15_articles_keep_historical_effective_dates(self):
        document = LegalDocument(
            code="15/2020/NĐ-CP",
            title="Nghị định 15/2020",
            short="Nghị định 15/2020/NĐ-CP",
            doc_type="DECREE",
            effective_from="2020-04-15",
            articles=[
                Article("15/2020/NĐ-CP", 101, "", "", "", "source.pdf", 1),
                Article("15/2020/NĐ-CP", 4, "", "", "", "source.pdf", 1),
            ],
        )
        apply_effective_dates(document)
        self.assertEqual(document.articles[0].effective_to, "2026-06-30")
        self.assertEqual(document.articles[0].effective_from, "2020-04-15")
        self.assertIsNone(document.articles[1].effective_to)

    def test_current_decree_files_parse_articles_and_fines(self):
        data_dir = Path(__file__).resolve().parents[2] / "data"
        required_files = ["174-2026-ndcp.docx", "330-2026-ndcp.docx"]
        if not all((data_dir / fn).exists() for fn in required_files):
            self.skipTest("Bỏ qua test vì thiếu tệp nhị phân trong data/")
        documents = {
            doc.code: doc
            for doc in load_corpus(
                data_dir,
                only_sources={"174-2026-ndcp.docx", "330-2026-ndcp.docx"},
            )
        }
        article_174 = next(a for a in documents["174/2026/NĐ-CP"].articles if a.number == 95)
        article_330 = next(a for a in documents["330/2026/NĐ-CP"].articles if a.number == 50)
        self.assertEqual((article_174.clauses[0].fine_min, article_174.clauses[0].fine_max), (20_000_000, 30_000_000))
        self.assertEqual((article_330.clauses[1].fine_min, article_330.clauses[1].fine_max), (30_000_000, 50_000_000))
        self.assertEqual(article_174.effective_from, "2026-07-01")
        self.assertEqual(article_330.effective_from, "2026-08-19")

    def test_official_consolidation_uses_both_parts_and_2025_amendments(self):
        data_dir = Path(__file__).resolve().parents[2] / "data"
        required_files = [
            "2022_643_644_08-vbhn-btttt.pdf",
            "2022_645_646_08-vbhn-btttt.pdf",
        ]
        if not all((data_dir / fn).exists() for fn in required_files):
            self.skipTest("Bỏ qua test vì thiếu tệp nhị phân trong data/")
        document = next(
            doc for doc in load_corpus(
                data_dir,
                only_sources={
                    "2022_643_644_08-vbhn-btttt.pdf",
                    "2022_645_646_08-vbhn-btttt.pdf",
                },
            )
            if doc.code == "15/2020/NĐ-CP"
        )
        by_number = {article.number: article for article in document.articles}
        self.assertIn(124, by_number)
        self.assertEqual(by_number["93a"].effective_from, "2025-09-09")
        self.assertEqual(by_number["93a"].effective_to, "2026-06-30")
        self.assertEqual(by_number["93b"].effective_from, "2025-09-09")
        self.assertEqual(by_number[114].effective_from, "2025-09-09")
        self.assertEqual(by_number["114a"].effective_to, "2026-06-30")
        self.assertEqual(by_number["119a"].effective_to, "2026-06-30")
        self.assertEqual(by_number[124].effective_to, "2026-06-30")
        self.assertIn("211-2025-ndcp.signed.pdf", document.sources)

    def test_main_sql_and_cypher_performance_guards(self):
        main_src = (BACKEND_DIR / "main.py").read_text(encoding="utf-8")
        # 1. Functional index idx_pg_embedding_art_doc_lower guard:
        # Every SQL predicate on cmetadata->>'article_number' must be wrapped in LOWER(...)
        raw_article_predicates = re.findall(
            r"(?<!LOWER\()e\.cmetadata->>'article_number'",
            main_src,
        )
        self.assertEqual(
            raw_article_predicates,
            [],
            "Mọi truy vấn SQL theo article_number phải dùng LOWER(e.cmetadata->>'article_number')",
        )
        self.assertGreaterEqual(
            main_src.count("LOWER(e.cmetadata->>'article_number')"),
            4,
        )
        # 2. No correlated SubPlan unnest count in fast_pg_hybrid_search
        self.assertNotIn("FROM unnest(CAST(:pats AS text[])) AS pattern", main_src)
        # 3. HNSW ef_search = 100, statement_timeout, and halfvec distance reuse
        self.assertIn("SET LOCAL hnsw.ef_search = 100", main_src)
        self.assertIn("SET LOCAL statement_timeout = '3500ms'", main_src)
        # Stage 2 re-rank on full-precision embeddings (halfvec HNSW only shortlists candidates)
        self.assertIn("ORDER BY (e.embedding <=> CAST(:query_vector AS vector)) ASC, nearest.dist ASC", main_src)
        self.assertIn(".data()", main_src.split("def _run_cypher", 1)[1].split("\n", 3)[2])
        # 4. Neo4j Multi-Hop timeout and memory cap
        self.assertIn("Neo4jQuery(cypher_text, timeout=timeout_s)", main_src)
        self.assertIn("left(coalesce(version.text, provision.text, ''), 700)", main_src)
        # 5. Preserve temporal validity filter is_effective_on()
        self.assertGreaterEqual(main_src.count("is_effective_on("), 5)

    def test_2025_2026_digital_transformation_and_related_laws_registered(self):
        import main
        from legal_rules import VALID_DOC_CODES, analyze_question

        expected_laws = {
            "148/2025/QH15": ("luat-148-2025-qh15.docx", "2026-07-01"),
            "131/2025/QH15": ("luat-131-2025-qh15.txt", "2026-04-01"),
            "07/2017/QH14": ("luat-07-2017-qh14.pdf", "2018-07-01"),
            "115/2025/QH15": ("luat-115-2025-qh15.pdf", "2026-04-01"),
            "75/2025/QH15": ("luat-75-2025-qh15.docx", "2026-01-01"),
            "126/2025/QH15": ("luat-126-2025-qh15.pdf", "2026-07-01"),
            "117/2025/QH15": ("luat-117-2025-qh15.docx", "2026-03-01"),
            "01/2026/QH16": ("luat-01-2026-qh16.docx", "2026-09-01"),
            "49/2010/QH12": ("luat-49-2010-qh12.txt", "2011-01-01"),
            "26/2023/QH15": ("luat-26-2023-qh15.txt", "2024-07-01"),
            "15/2012/QH13": ("vbhn-luat-15-2012-qh13.docx", "2013-07-01"),
        }
        for code, (filename, eff_from) in expected_laws.items():
            info = identify_document_by_name(filename)
            self.assertIsNotNone(info, f"Missing registry match for {filename}")
            self.assertEqual(info["code"], code)
            self.assertEqual(info.get("effective_from"), eff_from)
            self.assertIn(code, VALID_DOC_CODES)

        for current_code in ("148/2025/QH15", "131/2025/QH15", "115/2025/QH15", "75/2025/QH15", "126/2025/QH15", "117/2025/QH15", "01/2026/QH16", "26/2023/QH15"):
            self.assertIn(current_code, main._CURRENT_DOC_CODES)

        facts_cds = analyze_question("Luật Chuyển đổi số quy định những hành vi nào bị nghiêm cấm?")
        self.assertIn("148/2025/QH15", facts_cds.doc_hints)
        self.assertEqual(facts_cds.invalid_docs, [])

        facts_tctt = analyze_question("Luật Tiếp cận thông tin 2026 hiệu lực từ khi nào?")
        self.assertIn("01/2026/QH16", facts_tctt.doc_hints)

        facts_cc = analyze_question("Luật Căn cước 2023 quy định về định danh điện tử như thế nào?")
        self.assertIn("26/2023/QH15", facts_cc.doc_hints)

    def test_read_pages_docx_falls_back_to_word_xml_on_linux_opc_keyerror(self):
        import legal_parser

        data_dir = Path(__file__).resolve().parents[2] / "data"
        required_files = ["174-2026-ndcp.docx", "330-2026-ndcp.docx"]
        if not all((data_dir / fn).exists() for fn in required_files):
            self.skipTest("Bỏ qua test vì thiếu tệp nhị phân trong data/")

        with patch.object(
            legal_parser,
            "WordDocument",
            side_effect=KeyError("There is no item named 'docProps/app.xml' in the archive"),
        ):
            pages = legal_parser._read_pages(data_dir / "174-2026-ndcp.docx")
            self.assertTrue(pages and len(pages[0]) > 5000)
            documents = {
                doc.code: doc
                for doc in load_corpus(
                    data_dir,
                    only_sources={"174-2026-ndcp.docx", "330-2026-ndcp.docx"},
                )
            }

        self.assertEqual(len(documents["174/2026/NĐ-CP"].articles), 117)
        self.assertEqual(len(documents["330/2026/NĐ-CP"].articles), 82)
        article_174 = next(a for a in documents["174/2026/NĐ-CP"].articles if a.number == 95)
        article_330 = next(a for a in documents["330/2026/NĐ-CP"].articles if a.number == 50)
        self.assertEqual(
            (article_174.clauses[0].fine_min, article_174.clauses[0].fine_max),
            (20_000_000, 30_000_000),
        )
        self.assertEqual(
            (article_330.clauses[1].fine_min, article_330.clauses[1].fine_max),
            (30_000_000, 50_000_000),
        )

    def test_read_docx_xml_fallback_handles_backslash_entry_names_on_python312(self):
        import legal_parser

        sample_xml = (
            b'<?xml version="1.0" encoding="UTF-8"?>'
            b'<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">'
            b"<w:body><w:p><w:r><w:t>"
            + "Điều 95. Phạt tiền từ 20.000.000 đồng đến 30.000.000 đồng.".encode("utf-8")
            + b"</w:t></w:r></w:p></w:body></w:document>"
        )

        class _BackslashZipArchive:
            def __enter__(self):
                return self

            def __exit__(self, exc_type, exc, tb):
                return False

            def namelist(self):
                return ["[Content_Types].xml", r"docProps\app.xml", r"word\document.xml"]

            def read(self, member):
                if member != r"word\document.xml":
                    raise KeyError(f"There is no item named '{member}' in the archive")
                return sample_xml

        with patch("legal_parser.zipfile.ZipFile", return_value=_BackslashZipArchive()):
            text = legal_parser._read_docx_xml_fallback(Path("dummy.docx"))

        self.assertIn("Điều 95", text)
        self.assertIn("20.000.000", text)


if __name__ == "__main__":
    unittest.main()

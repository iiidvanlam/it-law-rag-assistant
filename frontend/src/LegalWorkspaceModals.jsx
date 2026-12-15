import React, { useEffect, useRef, useState } from 'react';
import axios from 'axios';
import { MarkdownContent } from './components/Common/MarkdownContent';
import {
  AlertTriangle,
  BookOpen,
  Calendar,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Copy,
  Download,
  ExternalLink,
  FileSignature,
  Loader2,
  Printer,
  Send,
  Shield,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Upload,
  X,
} from 'lucide-react';
import {
  escapeHtml,
  safeCopyToClipboard,
  extractBase64FromDataUrl,
} from './utils/legalHelpers';
export { UserAvatar } from './components/Common/UserAvatar';

function useModalFocusManagement(isOpen, focusTargetRef) {
  const previousFocusRef = useRef(null);
  const wasOpenRef = useRef(false);

  useEffect(() => {
    if (isOpen && !wasOpenRef.current) {
      wasOpenRef.current = true;
      previousFocusRef.current =
        document.activeElement instanceof HTMLElement ? document.activeElement : null;
      const timer = window.setTimeout(() => {
        focusTargetRef.current?.focus?.();
      }, 0);
      return () => window.clearTimeout(timer);
    }
    if (!isOpen && wasOpenRef.current) {
      wasOpenRef.current = false;
      previousFocusRef.current?.focus?.();
      previousFocusRef.current = null;
    }
    return undefined;
  }, [isOpen, focusTargetRef]);

  useEffect(
    () => () => {
      if (wasOpenRef.current) {
        previousFocusRef.current?.focus?.();
      }
    },
    []
  );
}

function getAuthHeaders(apiHeaders, userToken) {
  return {
    ...(apiHeaders || {}),
    ...(userToken ? { 'X-User-Token': userToken } : {}),
  };
}

// ============================================================================
// 1. ComplianceReviewModal: Rà soát Tuân thủ Hợp đồng / Chính sách CNTT
// ============================================================================
const SAMPLE_POLICY_TEXT = `CHÍNH SÁCH BẢO MẬT ỨNG DỤNG CÔNG NGHỆ
Chúng tôi thu thập họ tên, số điện thoại và nhật ký sử dụng ứng dụng để cung cấp dịch vụ.
Dữ liệu có thể được gửi kèm email quảng cáo sản phẩm mới cho khách hàng.
Máy chủ lưu trữ hiện đặt trên nền tảng điện toán đám mây tại nước ngoài.`;

export function ComplianceReviewModal({
  isOpen,
  onClose,
  apiBaseUrl,
  apiHeaders,
  userToken,
  defaultAsOfDate,
  onSendResultToChat,
}) {
  const [docType, setDocType] = useState('PRIVACY_POLICY');
  const [subject, setSubject] = useState('ORGANIZATION');
  const [asOfDate, setAsOfDate] = useState(defaultAsOfDate || '');
  const [docText, setDocText] = useState(SAMPLE_POLICY_TEXT);
  const [internalPolicyText, setInternalPolicyText] = useState('');
  const [uploadedFile, setUploadedFile] = useState(null);
  const [useLlm, setUseLlm] = useState(false);

  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [report, setReport] = useState(null);
  const [copiedId, setCopiedId] = useState('');
  const closeBtnRef = useRef(null);
  const wasOpenSyncRef = useRef(false);

  useModalFocusManagement(isOpen, closeBtnRef);

  useEffect(() => {
    if (isOpen && !wasOpenSyncRef.current) {
      wasOpenSyncRef.current = true;
      setAsOfDate(defaultAsOfDate || '');
    } else if (!isOpen && wasOpenSyncRef.current) {
      wasOpenSyncRef.current = false;
    }
  }, [isOpen, defaultAsOfDate]);

  useEffect(() => {
    if (!isOpen) return undefined;
    const onKey = (e) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const handleFilePick = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    e.target.value = '';
    const reader = new FileReader();
    reader.onload = () => {
      const base64Part = extractBase64FromDataUrl(reader.result);
      setUploadedFile({ filename: file.name, base64: base64Part });
      setErrorMsg('');
    };
    reader.onerror = () => {
      setUploadedFile(null);
      setErrorMsg('Không đọc được tệp đã chọn. Vui lòng thử lại hoặc chọn tệp khác.');
    };
    reader.readAsDataURL(file);
  };

  const handleRunReview = async (e) => {
    e.preventDefault();
    setLoading(true);
    setErrorMsg('');
    try {
      const res = await axios.post(
        `${apiBaseUrl}/compliance/review`,
        {
          document_text: uploadedFile ? null : docText,
          file_base64: uploadedFile ? uploadedFile.base64 : null,
          filename: uploadedFile ? uploadedFile.filename : 'policy.txt',
          doc_type: docType,
          subject,
          as_of_date: asOfDate || null,
          use_llm: useLlm,
          internal_policy_text: internalPolicyText.trim() || null,
        },
        { headers: getAuthHeaders(apiHeaders, userToken) }
      );
      setReport(res.data);
    } catch (err) {
      setErrorMsg(err?.response?.data?.detail || 'Không thể thực hiện rà soát tuân thủ.');
    } finally {
      setLoading(false);
    }
  };

  const handleCopyClause = (ruleId, clauseText) => {
    safeCopyToClipboard(clauseText);
    setCopiedId(ruleId);
    setTimeout(() => setCopiedId(''), 1800);
  };

  return (
    <div
      className="workspace-modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="Rà soát Tuân thủ Pháp luật CNTT"
      onClick={onClose}
    >
      <div className="workspace-modal-card wide" onClick={(e) => e.stopPropagation()}>
        <div className="workspace-modal-header">
          <div className="workspace-modal-title-group">
            <div className="workspace-modal-icon emerald">
              <Shield size={18} />
            </div>
            <div>
              <h3>Rà soát Tuân thủ Hợp đồng & Chính sách CNTT</h3>
              <p>Đối chiếu đồng thời 8 chốt chặn luật CNTT Việt Nam (Luật 91/2025, NĐ 13/2023, NĐ 174 & NĐ 330/2026) và Quy chế CNTT nội bộ doanh nghiệp</p>
            </div>
          </div>
          <button
            ref={closeBtnRef}
            type="button"
            className="workspace-close-btn"
            onClick={onClose}
            aria-label="Đóng cửa sổ rà soát tuân thủ"
          >
            <X size={18} />
          </button>
        </div>

        <form className="workspace-form" onSubmit={handleRunReview}>
          <div className="form-grid-3">
            <div className="form-field">
              <label htmlFor="comp-type">Loại tài liệu</label>
              <select id="comp-type" value={docType} onChange={(e) => setDocType(e.target.value)}>
                <option value="PRIVACY_POLICY">Chính sách Bảo mật (Privacy Policy)</option>
                <option value="SOFTWARE_CONTRACT">Hợp đồng Phần mềm / SaaS / DPA</option>
                <option value="TOS">Điều khoản Sử dụng Nền tảng (ToS)</option>
                <option value="DATA_BREACH_PLAN">Quy trình Ứng cứu Sự cố An toàn mạng</option>
              </select>
            </div>
            <div className="form-field">
              <label htmlFor="comp-subject">Chủ thể áp dụng chế tài</label>
              <select id="comp-subject" value={subject} onChange={(e) => setSubject(e.target.value)}>
                <option value="ORGANIZATION">Tổ chức / Doanh nghiệp</option>
                <option value="INDIVIDUAL">Cá nhân / Hộ kinh doanh</option>
              </select>
            </div>
            <div className="form-field">
              <label htmlFor="comp-date">Mốc ngày đánh giá</label>
              <input
                id="comp-date"
                type="date"
                value={asOfDate}
                onChange={(e) => setAsOfDate(e.target.value)}
              />
            </div>
          </div>

          <div className="form-field">
            <div className="field-header-inline">
              <label htmlFor="comp-textarea">Nội dung hợp đồng / chính sách cần rà soát</label>
              <label className="upload-inline-btn">
                <Upload size={13} />
                <span>{uploadedFile ? uploadedFile.filename : 'Tải tệp (.pdf / .docx / .txt)'}</span>
                <input
                  type="file"
                  accept=".txt,.md,.pdf,.docx"
                  className="sr-only"
                  onChange={handleFilePick}
                />
              </label>
            </div>
            {uploadedFile ? (
              <div className="uploaded-pill">
                <span>Đã chọn tệp: <b>{uploadedFile.filename}</b></span>
                <button
                  type="button"
                  onClick={() => setUploadedFile(null)}
                  aria-label="Xóa tệp đã chọn"
                >
                  <X size={14} />
                </button>
              </div>
            ) : (
              <textarea
                id="comp-textarea"
                rows={5}
                value={docText}
                onChange={(e) => setDocText(e.target.value)}
                placeholder="Dán nội dung điều khoản hợp đồng, chính sách bảo mật..."
              />
            )}
          </div>

          <div className="form-field">
            <label htmlFor="comp-internal-policy">
              Quy chế / Tiêu chuẩn CNTT nội bộ doanh nghiệp (tuỳ chọn — mỗi yêu cầu một dòng)
            </label>
            <textarea
              id="comp-internal-policy"
              rows={3}
              value={internalPolicyText}
              onChange={(e) => setInternalPolicyText(e.target.value)}
              placeholder="VD:&#10;1. Lưu trữ nhật ký hệ thống tối thiểu 12 tháng tại Việt Nam&#10;2. Bắt buộc mã hóa cơ sở dữ liệu khách hàng bằng chuẩn AES-256"
            />
          </div>

          <div className="workspace-modal-actions between">
            <label className="inline-checkbox">
              <input
                type="checkbox"
                checked={useLlm}
                onChange={(e) => setUseLlm(e.target.checked)}
              />
              <span>Bổ sung nhận xét tổng hợp bằng LLM</span>
            </label>
            <button type="submit" className="workspace-btn primary" disabled={loading}>
              {loading ? <Loader2 size={15} className="spin-icon" /> : <ShieldCheck size={15} />}
              <span>Phân tích Rủi ro & Chế tài</span>
            </button>
          </div>
        </form>

        {errorMsg && (
          <div className="workspace-alert error" role="alert">
            <AlertTriangle size={15} />
            <span>{errorMsg}</span>
          </div>
        )}

        {report && (
          <div className="compliance-report-panel">
            <div className="compliance-score-header">
              <div className={`score-circle ${String(report.risk_level || '').toLowerCase()}`}>
                <strong>{report.compliance_score}</strong>
                <span>/100</span>
              </div>
              <div className="score-meta">
                <div className="score-badges">
                  <span className={`risk-badge ${String(report.risk_level || '').toLowerCase()}`}>
                    Rủi ro: {report.risk_level}
                  </span>
                  <span className="count-pill pass">Đạt: {report.counts?.pass ?? 0}</span>
                  <span className="count-pill partial">Bổ sung: {report.counts?.partial ?? 0}</span>
                  <span className="count-pill missing">Thiếu: {report.counts?.missing ?? 0}</span>
                  {report.pii_protection?.redacted_count > 0 && (
                    <span className="count-pill pass">
                      Đã ẩn danh PII: {report.pii_protection.redacted_count}
                    </span>
                  )}
                  {report.internal_rules_evaluated > 0 && (
                    <span className="count-pill internal">
                      Quy chế nội bộ: {report.internal_rules_evaluated}
                    </span>
                  )}
                </div>
                <p>{report.summary}</p>
                {report.llm_advisory && <p className="llm-note">{report.llm_advisory}</p>}
              </div>
              <button
                type="button"
                className="workspace-btn secondary"
                onClick={() => {
                  const missing = (report.findings || [])
                    .filter((f) => f.status !== 'PASS')
                    .map((f) => `- ${f.title} (${f.referenced_statute})`)
                    .join('\n');
                  onSendResultToChat(
                    `Tôi vừa rà soát tuân thủ ${report.doc_type} (điểm ${report.compliance_score}/100, mức ${report.risk_level}). Hãy phân tích chi tiết các hạng mục còn thiếu sau:\n${missing}`
                  );
                  onClose();
                }}
              >
                <Send size={14} />
                <span>Hỏi sâu trong Chat</span>
              </button>
            </div>

            <div className="compliance-findings-list">
              {(report.findings || []).map((item) => (
                <div key={item.rule_id} className={`finding-card ${item.status.toLowerCase()}`}>
                  <div className="finding-top">
                    <span className={`finding-status ${item.status.toLowerCase()}`}>
                      {item.status === 'PASS' ? (
                        <CheckCircle2 size={14} />
                      ) : (
                        <ShieldAlert size={14} />
                      )}
                      {item.status}
                    </span>
                    <strong>{item.title}</strong>
                    {item.is_internal_rule && (
                      <span className="finding-internal-badge">Nội bộ</span>
                    )}
                    <span className="finding-statute">{item.referenced_statute}</span>
                  </div>
                  <div className="finding-basis">
                    Căn cứ: {item.legal_basis}
                    {item.matched_clause_ref ? ` • Vị trí khớp: ${item.matched_clause_ref}` : ''}
                  </div>
                  <p className="finding-detail">{item.risk_detail}</p>
                  {item.redline?.current_excerpt && (
                    <div className="finding-basis">
                      <b>Đoạn hiện tại ({item.redline.target_location}):</b> &ldquo;{item.redline.current_excerpt}&rdquo;
                    </div>
                  )}
                  {item.penalty_reference && (
                    <div className="finding-penalty">
                      <b>Chế tài tham chiếu:</b> {item.penalty_reference}
                    </div>
                  )}
                  {item.recommended_clause && (
                    <div className="finding-suggestion">
                      <div className="suggestion-head">
                        <span>{item.redline?.action_label || 'Điều khoản đề xuất bổ sung'}:</span>
                        <button
                          type="button"
                          onClick={() => handleCopyClause(item.rule_id, item.recommended_clause)}
                        >
                          {copiedId === item.rule_id ? <Check size={12} /> : <Copy size={12} />}
                          <span>{copiedId === item.rule_id ? 'Đã chép' : 'Chép điều khoản'}</span>
                        </button>
                      </div>
                      <p>{item.recommended_clause}</p>
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

// ============================================================================
// 3. LegalDraftingModal: Wizard 3 bước Soạn thảo Văn bản & Hợp đồng CNTT
// ============================================================================
const DRAFT_TEMPLATES = [
  {
    id: 'DATA_BREACH_72H',
    title: 'Thông báo sự cố lộ/lọt dữ liệu cá nhân (Trong 72 giờ)',
    desc: 'Gửi Cục An ninh mạng & chủ thể dữ liệu theo Điều 23 NĐ 13/2023/NĐ-CP & Luật 91/2025/QH15.',
    defaultPartyA: 'Công ty Công nghệ ABC',
    defaultPartyB: 'Cục An ninh mạng và PCTP sử dụng CNC (A05) / Chủ thể dữ liệu',
    defaultScope: 'Phát hiện truy cập trái phép vào cơ sở dữ liệu tài khoản khách hàng qua API chưa xác thực.',
  },
  {
    id: 'PRIVACY_POLICY',
    title: 'Chính sách Bảo mật & Xử lý Dữ liệu Cá nhân (Website / Hệ thống CNTT)',
    desc: 'Chuẩn Opt-in, Opt-out, DPIA/TIA theo Luật 91/2025/QH15, NĐ 356/2025/NĐ-CP & Luật 20/2023/QH15.',
    defaultPartyA: 'Công ty Công nghệ ABC',
    defaultPartyB: 'Người dùng dịch vụ & Đối tác hạ tầng đám mây',
    defaultScope: 'Thu thập, lưu trữ và xử lý dữ liệu cá nhân của khách hàng đăng ký tài khoản trên website và hệ thống phần mềm.',
  },
  {
    id: 'CYBERCRIME_REPORT',
    title: 'Đơn trình báo Tấn công mạng / Giả mạo / Lừa đảo CNC',
    desc: 'Trình báo hành vi xâm nhập, ransomware, DDoS, giả mạo website kèm nhật ký chứng cứ số.',
    defaultPartyA: 'Công ty Công nghệ ABC',
    defaultPartyB: 'Phòng An ninh mạng và PCTP sử dụng CNC (PA05 / A05)',
    defaultScope: 'Hệ thống máy chủ web bị tấn công DDoS và phát hiện tên miền giả mạo lừa đảo khách hàng.',
  },
  {
    id: 'SOFTWARE_DPA_CLAUSE',
    title: 'Phụ lục Điều khoản Bảo vệ Dữ liệu (DPA) cho Hợp đồng Phần mềm',
    desc: 'Ràng buộc Bên xử lý dữ liệu phần mềm/SaaS không mua bán data & báo cáo sự cố 72h.',
    defaultPartyA: 'Công ty Công nghệ ABC (Bên Kiểm soát dữ liệu)',
    defaultPartyB: 'Công ty Phần mềm Đối tác XYZ (Bên Xử lý dữ liệu / SaaS)',
    defaultScope: 'Cung cấp dịch vụ phần mềm quản trị khách hàng (CRM/SaaS), lưu trữ và bảo mật dữ liệu người dùng tại Việt Nam.',
  },
  {
    id: 'ADMIN_PENALTY_EXPLANATION',
    title: 'Văn bản Giải trình Vi phạm Hành chính lĩnh vực CNTT',
    desc: 'Giải trình tình tiết giảm nhẹ và khắc phục hậu quả theo NĐ 15/2020 / NĐ 174/2026 / NĐ 330/2026.',
    defaultPartyA: 'Công ty Công nghệ ABC',
    defaultPartyB: 'Thanh tra Bộ Khoa học và Công nghệ / Sở chuyên ngành',
    defaultScope: 'Giải trình biên bản làm việc về nội dung đăng tải thông tin trên trang thông tin điện tử và cam kết khắc phục.',
  },
];

export function LegalDraftingModal({
  isOpen,
  onClose,
  apiBaseUrl,
  apiHeaders,
  userToken,
  defaultAsOfDate,
  onSendDraftToChat,
}) {
  const [step, setStep] = useState(1);
  const [templateType, setTemplateType] = useState('DATA_BREACH_72H');
  const [partyA, setPartyA] = useState(DRAFT_TEMPLATES[0].defaultPartyA);
  const [partyB, setPartyB] = useState(DRAFT_TEMPLATES[0].defaultPartyB);
  const [scope, setScope] = useState(DRAFT_TEMPLATES[0].defaultScope);

  const handleSelectTemplate = (tpl) => {
    setTemplateType(tpl.id);
    setPartyA(tpl.defaultPartyA);
    setPartyB(tpl.defaultPartyB);
    setScope(tpl.defaultScope);
  };
  const [language, setLanguage] = useState('vi');
  const [asOfDate, setAsOfDate] = useState(defaultAsOfDate || '');
  const [useLlm, setUseLlm] = useState(false);

  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [draftResult, setDraftResult] = useState(null);
  const [editableMarkdown, setEditableMarkdown] = useState('');
  const [copied, setCopied] = useState(false);
  const closeBtnRef = useRef(null);
  const wasOpenSyncRef = useRef(false);

  useModalFocusManagement(isOpen, closeBtnRef);

  useEffect(() => {
    if (isOpen && !wasOpenSyncRef.current) {
      wasOpenSyncRef.current = true;
      setAsOfDate(defaultAsOfDate || '');
    } else if (!isOpen && wasOpenSyncRef.current) {
      wasOpenSyncRef.current = false;
    }
  }, [isOpen, defaultAsOfDate]);

  useEffect(() => {
    if (!isOpen) return undefined;
    const onKey = (e) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const handleGenerate = async () => {
    setLoading(true);
    setErrorMsg('');
    try {
      const res = await axios.post(
        `${apiBaseUrl}/drafting/generate`,
        {
          template_type: templateType,
          party_a: partyA,
          party_b: partyB,
          incident_or_scope: scope,
          as_of_date: asOfDate || null,
          language,
          use_llm: useLlm,
        },
        { headers: getAuthHeaders(apiHeaders, userToken) }
      );
      setDraftResult(res.data);
      setEditableMarkdown(res.data.draft_markdown || '');
      setStep(3);
    } catch (err) {
      setErrorMsg(err?.response?.data?.detail || 'Không thể khởi tạo bản thảo văn bản.');
    } finally {
      setLoading(false);
    }
  };

  const handleDownloadDoc = () => {
    const htmlContent = `<!DOCTYPE html><html lang="vi"><head><meta charset="utf-8"><title>${escapeHtml(
      draftResult?.title || 'Van_ban_phap_ly_LexIT'
    )}</title><style>body{font-family:'Times New Roman',serif;line-height:1.55;margin:32px;white-space:pre-wrap;}</style></head><body>${escapeHtml(
      editableMarkdown
    )}</body></html>`;
    const blob = new Blob([htmlContent], { type: 'application/msword;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `${templateType.toLowerCase()}_lexit.doc`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const handlePrint = () => {
    const htmlDoc = `<!DOCTYPE html><html lang="vi"><head><meta charset="utf-8"><title>${escapeHtml(
      draftResult?.title || 'Bản thảo LexIT'
    )}</title><style>body{font-family:'Times New Roman',serif;max-width:780px;margin:36px auto;line-height:1.6;white-space:pre-wrap;}</style></head><body>${escapeHtml(
      editableMarkdown
    )}<script>window.print();</script></body></html>`;
    const win = window.open('', '_blank', 'width=860,height=760');
    if (win) {
      win.document.write(htmlDoc);
      win.document.close();
    }
  };

  return (
    <div
      className="workspace-modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="Soạn thảo Văn bản & Hợp đồng CNTT"
      onClick={onClose}
    >
      <div className="workspace-modal-card wide" onClick={(e) => e.stopPropagation()}>
        <div className="workspace-modal-header">
          <div className="workspace-modal-title-group">
            <div className="workspace-modal-icon">
              <FileSignature size={18} />
            </div>
            <div>
              <h3>Soạn thảo Văn bản & Hợp đồng Pháp lý CNTT</h3>
              <p>Quy trình 3 bước theo khung điều khoản chuẩn — gắn sẵn số hiệu văn bản luật hiện hành</p>
            </div>
          </div>
          <button
            ref={closeBtnRef}
            type="button"
            className="workspace-close-btn"
            onClick={onClose}
            aria-label="Đóng trình soạn thảo văn bản"
          >
            <X size={18} />
          </button>
        </div>

        <div className="wizard-steps-bar" aria-label="Tiến trình soạn thảo">
          {[1, 2, 3].map((num) => (
            <button
              key={num}
              type="button"
              className={`wizard-step-pill ${step === num ? 'active' : step > num ? 'done' : ''}`}
              onClick={() => {
                if (num < 3 || draftResult) setStep(num);
              }}
            >
              <span>{num}</span>
              <b>{num === 1 ? 'Chọn Mẫu văn bản' : num === 2 ? 'Điền Thông số' : 'Xem trước & Xuất file'}</b>
            </button>
          ))}
        </div>

        {errorMsg && (
          <div className="workspace-alert error" role="alert">
            <AlertTriangle size={15} />
            <span>{errorMsg}</span>
          </div>
        )}

        {step === 1 && (
          <div className="wizard-body">
            <div className="template-grid">
              {DRAFT_TEMPLATES.map((tpl) => (
                <button
                  key={tpl.id}
                  type="button"
                  className={`template-card ${templateType === tpl.id ? 'selected' : ''}`}
                  onClick={() => handleSelectTemplate(tpl)}
                >
                  <strong>{tpl.title}</strong>
                  <span>{tpl.desc}</span>
                </button>
              ))}
            </div>
            <div className="workspace-modal-actions end">
              <button type="button" className="workspace-btn primary" onClick={() => setStep(2)}>
                <span>Tiếp theo: Điền thông tin</span>
                <ChevronRight size={15} />
              </button>
            </div>
          </div>
        )}

        {step === 2 && (
          <div className="wizard-body workspace-form">
            <div className="form-grid-2">
              <div className="form-field">
                <label htmlFor="draft-partya">Bên A / Đơn vị lập văn bản</label>
                <input
                  id="draft-partya"
                  type="text"
                  value={partyA}
                  onChange={(e) => setPartyA(e.target.value)}
                />
              </div>
              <div className="form-field">
                <label htmlFor="draft-partyb">Bên B / Cơ quan tiếp nhận</label>
                <input
                  id="draft-partyb"
                  type="text"
                  value={partyB}
                  onChange={(e) => setPartyB(e.target.value)}
                />
              </div>
            </div>
            <div className="form-grid-2">
              <div className="form-field">
                <label htmlFor="draft-lang">Ngôn ngữ / Chú giải</label>
                <select id="draft-lang" value={language} onChange={(e) => setLanguage(e.target.value)}>
                  <option value="vi">Tiếng Việt (Chuẩn hành chính - tư pháp)</option>
                  <option value="en">Song ngữ tham chiếu (English + Vietnamese Statutes)</option>
                </select>
              </div>
              <div className="form-field">
                <label htmlFor="draft-date">Ngày hiệu lực / Ngày lập</label>
                <input
                  id="draft-date"
                  type="date"
                  value={asOfDate}
                  onChange={(e) => setAsOfDate(e.target.value)}
                />
              </div>
            </div>
            <div className="form-field">
              <label htmlFor="draft-scope">Nội dung sự việc / Phạm vi dịch vụ / Yêu cầu chính</label>
              <textarea
                id="draft-scope"
                rows={4}
                value={scope}
                onChange={(e) => setScope(e.target.value)}
              />
            </div>
            <div className="workspace-modal-actions between">
              <button type="button" className="workspace-btn secondary" onClick={() => setStep(1)}>
                <ChevronLeft size={15} />
                <span>Quay lại</span>
              </button>
              <div className="actions-cluster">
                <label className="inline-checkbox">
                  <input
                    type="checkbox"
                    checked={useLlm}
                    onChange={(e) => setUseLlm(e.target.checked)}
                  />
                  <span>Chuẩn hóa văn phong bằng LLM</span>
                </label>
                <button
                  type="button"
                  className="workspace-btn primary"
                  disabled={loading}
                  onClick={handleGenerate}
                >
                  {loading ? <Loader2 size={15} className="spin-icon" /> : <Sparkles size={15} />}
                  <span>Khởi tạo Bản thảo</span>
                </button>
              </div>
            </div>
          </div>
        )}

        {step === 3 && draftResult && (
          <div className="wizard-body">
            <div className="draft-statute-chips">
              {(draftResult.cited_statutes || []).map((st) => (
                <span key={st} className="statute-chip">{st}</span>
              ))}
            </div>
            <div className="draft-split-preview">
              <textarea
                className="draft-editor-area"
                aria-label="Chỉnh sửa nội dung bản thảo Markdown"
                value={editableMarkdown}
                onChange={(e) => setEditableMarkdown(e.target.value)}
              />
              <div className="draft-rendered-preview">
                <MarkdownContent>{editableMarkdown}</MarkdownContent>
              </div>
            </div>
            <div className="workspace-modal-actions between">
              <button type="button" className="workspace-btn secondary" onClick={() => setStep(2)}>
                <ChevronLeft size={15} />
                <span>Sửa thông số</span>
              </button>
              <div className="actions-cluster">
                <button
                  type="button"
                  className="workspace-btn secondary"
                  onClick={() => {
                    safeCopyToClipboard(editableMarkdown);
                    setCopied(true);
                    setTimeout(() => setCopied(false), 1800);
                  }}
                >
                  {copied ? <Check size={14} /> : <Copy size={14} />}
                  <span>{copied ? 'Đã chép' : 'Sao chép'}</span>
                </button>
                <button type="button" className="workspace-btn secondary" onClick={handlePrint}>
                  <Printer size={14} />
                  <span>In / PDF</span>
                </button>
                <button type="button" className="workspace-btn secondary" onClick={handleDownloadDoc}>
                  <Download size={14} />
                  <span>Tải .DOC</span>
                </button>
                <button
                  type="button"
                  className="workspace-btn primary"
                  onClick={() => {
                    onSendDraftToChat(
                      `Hãy rà soát rủi ro pháp lý và hoàn thiện thêm căn cứ cho bản thảo "${draftResult.title}" sau:\n\n${editableMarkdown.slice(0, 2200)}`
                    );
                    onClose();
                  }}
                >
                  <Send size={14} />
                  <span>Phân tích thêm</span>
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

// ============================================================================
// 3. ArticleDetailDrawer: Ngăn kéo Toàn văn Điều luật & Lược đồ Hiệu lực
// ============================================================================
export function ArticleDetailDrawer({
  target,
  onClose,
  apiBaseUrl,
  apiHeaders,
  onNavigateArticle,
  onAskAboutArticle,
}) {
  const [detail, setDetail] = useState(null);
  const [loading, setLoading] = useState(false);
  const closeBtnRef = useRef(null);
  const onCloseRef = useRef(onClose);

  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  useModalFocusManagement(Boolean(target), closeBtnRef);

  const targetDocCode = target?.docCode || '';
  const targetArticleNumber = target?.articleNumber || '';
  const targetAsOf = target?.asOf || '';

  useEffect(() => {
    if (!targetDocCode || !targetArticleNumber) return undefined;
    let cancelled = false;
    const fetchDetail = async () => {
      setLoading(true);
      try {
        const res = await axios.get(`${apiBaseUrl}/legal/article-detail`, {
          params: {
            doc_code: targetDocCode,
            article_number: targetArticleNumber,
            as_of_date: targetAsOf || undefined,
          },
          headers: apiHeaders,
        });
        if (!cancelled) setDetail(res.data);
      } catch {
        if (!cancelled) setDetail(null);
      } finally {
        if (!cancelled) setLoading(false);
      }
    };
    fetchDetail();
    const onKey = (e) => {
      if (e.key === 'Escape') onCloseRef.current?.();
    };
    window.addEventListener('keydown', onKey);
    return () => {
      cancelled = true;
      window.removeEventListener('keydown', onKey);
    };
  }, [targetDocCode, targetArticleNumber, targetAsOf, apiBaseUrl, apiHeaders]);

  if (!target) return null;

  return (
    <div
      className="article-drawer-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="Toàn văn điều luật và lược đồ hiệu lực"
      onClick={onClose}
    >
      <aside className="article-drawer-panel" onClick={(e) => e.stopPropagation()}>
        <div className="drawer-header">
          <div>
            <span className="drawer-doc-code">{target.docCode}</span>
            <h3>
              Điều {target.articleNumber}
              {detail?.article_title ? `: ${detail.article_title}` : ''}
            </h3>
          </div>
          <button
            ref={closeBtnRef}
            type="button"
            className="workspace-close-btn"
            onClick={onClose}
            aria-label="Đóng toàn văn điều luật"
          >
            <X size={18} />
          </button>
        </div>

        {loading ? (
          <div className="drawer-loading">
            <Loader2 size={20} className="spin-icon" />
            <span>Đang tải toàn văn điều luật và lược đồ hiệu lực...</span>
          </div>
        ) : detail ? (
          <div className="drawer-body">
            <div className="drawer-doc-title">{detail.doc_title}</div>

            {/* 3 mốc thời gian hiệu lực */}
            <div className="drawer-dates-grid">
              <div className="date-badge-card">
                <Calendar size={14} />
                <div>
                  <span>Hiệu lực từ</span>
                  <b>{detail.effective_from || 'Chưa ghi nhận'}</b>
                </div>
              </div>
              <div className="date-badge-card">
                <Calendar size={14} />
                <div>
                  <span>Hết hiệu lực</span>
                  <b>{detail.effective_to || 'Đang có hiệu lực'}</b>
                </div>
              </div>
              <div className={`date-badge-card status-${String(detail.status_badge || 'unknown').toLowerCase()}`}>
                <Shield size={14} />
                <div>
                  <span>Tại {detail.evaluated_as_of}</span>
                  <b>{detail.status_label}</b>
                </div>
              </div>
            </div>

            {detail.transition && (
              <div className="drawer-transition-box">
                <div className="transition-head">
                  <Sparkles size={14} />
                  <span>Lược đồ Chuyển tiếp / Kế thừa quy định</span>
                </div>
                <p>{detail.transition.note}</p>
                {detail.transition.successor_doc && (
                  <button
                    type="button"
                    className="workspace-btn secondary sm"
                    onClick={() =>
                      onNavigateArticle(
                        detail.transition.successor_doc,
                        detail.transition.successor_article
                      )
                    }
                  >
                    <span>
                      Xem Điều {detail.transition.successor_article} ({detail.transition.successor_doc})
                    </span>
                    <ChevronRight size={14} />
                  </button>
                )}
                {detail.transition.predecessor_doc && (
                  <button
                    type="button"
                    className="workspace-btn secondary sm"
                    onClick={() =>
                      onNavigateArticle(
                        detail.transition.predecessor_doc,
                        detail.transition.predecessor_article
                      )
                    }
                  >
                    <span>
                      Xem Điều tiền thân: Điều {detail.transition.predecessor_article} (
                      {detail.transition.predecessor_doc})
                    </span>
                    <ChevronRight size={14} />
                  </button>
                )}
              </div>
            )}

            <div className="drawer-fulltext-box">
              <div className="fulltext-label">
                <BookOpen size={14} />
                <span>Nội dung Điều luật (Nguyên văn kho dữ liệu)</span>
                {detail.page != null && <span className="page-tag">Trang {detail.page}</span>}
              </div>
              <pre className="drawer-fulltext-pre">{detail.full_text}</pre>
            </div>

            {detail.related_documents?.length > 0 && (
              <div className="drawer-related-section">
                <div className="related-label">Văn bản sửa đổi / liên quan:</div>
                <div className="related-chips">
                  {detail.related_documents.map((d) => (
                    <span key={d} className="statute-chip">{d}</span>
                  ))}
                </div>
              </div>
            )}

            {detail.precedents?.length > 0 && (
              <div className="drawer-related-section">
                <div className="related-label">Án lệ / Bản án dẫn chiếu:</div>
                {detail.precedents.map((p) => (
                  <div key={p.id} className="mini-precedent-card">
                    <b>{p.decision_number}</b> — {p.title}
                    <p>{p.holding}</p>
                  </div>
                ))}
              </div>
            )}

            <div className="drawer-footer-actions">
              {detail.source_url && (
                <a href={detail.source_url} target="_blank" rel="noreferrer" className="workspace-btn secondary">
                  <span>Mở nguồn gốc</span>
                  <ExternalLink size={14} />
                </a>
              )}
              <button
                type="button"
                className="workspace-btn primary"
                onClick={() => {
                  const hasPenalties =
                    Array.isArray(detail.penalties) && detail.penalties.length > 0;
                  const prompt = hasPenalties
                    ? `Phân tích chi tiết điều kiện áp dụng và mức xử phạt theo Điều ${target.articleNumber} ${target.docCode}`
                    : `Phân tích chi tiết nội dung, phạm vi áp dụng và nghĩa vụ pháp lý tại Điều ${target.articleNumber} ${target.docCode}`;
                  onAskAboutArticle(prompt);
                  onClose();
                }}
              >
                <Send size={14} />
                <span>Hỏi sâu về Điều này</span>
              </button>
            </div>
          </div>
        ) : (
          <div className="empty-state">
            <BookOpen size={28} />
            <p>Không tải được chi tiết Điều luật.</p>
          </div>
        )}
      </aside>
    </div>
  );
}

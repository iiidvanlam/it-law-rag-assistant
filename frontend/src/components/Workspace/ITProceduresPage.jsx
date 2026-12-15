import React, { useCallback, useEffect, useState } from 'react';
import axios from 'axios';
import {
  AlertTriangle,
  BookOpen,
  Building2,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  ClipboardCheck,
  Clock,
  FileText,
  Loader2,
  MessageSquare,
  Search,
  Sparkles,
} from 'lucide-react';

export function ITProceduresPage({
  apiBaseUrl,
  apiHeaders,
  defaultAsOfDate,
  onOpenArticleDetail,
  onAskAboutProcedure,
}) {
  const [query, setQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('ALL');
  const [categories, setCategories] = useState([]);
  const [items, setItems] = useState([]);
  const [total, setTotal] = useState(0);
  const [expandedId, setExpandedId] = useState('PROC_DLP_BREACH_72H');
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState('');

  const runSearch = useCallback(
    async (qValue, catValue) => {
      setLoading(true);
      setErrorMsg('');
      try {
        const res = await axios.get(`${apiBaseUrl}/legal/procedures/search`, {
          params: {
            q: String(qValue || '').trim(),
            category: catValue || 'ALL',
            limit: 30,
          },
          headers: apiHeaders,
        });
        const nextItems = res.data?.items || [];
        setItems(nextItems);
        setTotal(res.data?.total ?? nextItems.length);
        if (Array.isArray(res.data?.categories)) {
          setCategories(res.data.categories);
        }
      } catch (err) {
        setErrorMsg(
          err?.response?.data?.detail ||
            'Không thể tải danh mục thủ tục hành chính CNTT từ máy chủ.'
        );
      } finally {
        setLoading(false);
      }
    },
    [apiBaseUrl, apiHeaders]
  );

  useEffect(() => {
    let cancelled = false;
    axios
      .get(`${apiBaseUrl}/legal/procedures/search`, {
        params: { q: '', category: 'ALL', limit: 30 },
        headers: apiHeaders,
      })
      .then((res) => {
        if (cancelled) return;
        const nextItems = res.data?.items || [];
        setItems(nextItems);
        setTotal(res.data?.total ?? nextItems.length);
        if (Array.isArray(res.data?.categories)) {
          setCategories(res.data.categories);
        }
        setErrorMsg('');
      })
      .catch((err) => {
        if (!cancelled) {
          setErrorMsg(
            err?.response?.data?.detail ||
              'Không thể tải danh mục thủ tục hành chính CNTT từ máy chủ.'
          );
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [apiBaseUrl, apiHeaders]);

  const handleSubmit = (e) => {
    e.preventDefault();
    runSearch(query, selectedCategory);
  };

  const handleCategoryClick = (catId) => {
    setSelectedCategory(catId);
    runSearch(query, catId);
  };

  return (
    <div className="lx-ws-search-page">
      <div className="lx-ws-search-container">
        <header className="lx-ws-search-hero">
          <h1>Thủ tục hành chính &amp; Cấp phép CNTT</h1>
          <p>
            Tra cứu nhanh thành phần hồ sơ, biểu mẫu, thời hạn giải quyết và cơ quan tiếp nhận đối
            với các thủ tục pháp lý chuyên ngành Dữ liệu cá nhân, Mạng xã hội, Trò chơi G1, An toàn
            thông tin mạng và Chữ ký số.
          </p>
        </header>

        <form className="lx-ws-search-form" onSubmit={handleSubmit}>
          <div className="lx-ws-pill-bar">
            <div className="lx-ws-pill-input-wrap">
              <Search size={18} className="lx-ws-pill-icon" aria-hidden="true" />
              <input
                id="lexit-proc-search"
                name="procedureQuery"
                type="search"
                className="lx-ws-pill-input"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Tìm thủ tục (VD: 72 giờ, DPIA, mạng xã hội, game G1, chữ ký số, A05)..."
                aria-label="Từ khóa tìm kiếm thủ tục hành chính CNTT"
              />
            </div>

            <button type="submit" className="lx-ws-sparkle-btn" disabled={loading}>
              {loading ? <Loader2 size={16} className="spin-icon" /> : <Sparkles size={16} />}
              <span>Tra cứu</span>
            </button>
          </div>

          <div className="lx-ws-tag-row" role="group" aria-label="Lọc nhóm thủ tục hành chính CNTT">
            <button
              type="button"
              className={`lx-ws-tag-pill ${selectedCategory === 'ALL' ? 'active' : ''}`}
              onClick={() => handleCategoryClick('ALL')}
              aria-pressed={selectedCategory === 'ALL'}
            >
              Tất cả lĩnh vực CNTT
            </button>
            {categories.map((cat) => (
              <button
                key={cat.id}
                type="button"
                className={`lx-ws-tag-pill ${selectedCategory === cat.id ? 'active' : ''}`}
                onClick={() => handleCategoryClick(cat.id)}
                aria-pressed={selectedCategory === cat.id}
              >
                {cat.label} ({cat.count})
              </button>
            ))}
          </div>
        </form>

        {errorMsg && (
          <div className="lexit-auth-alert error" role="alert">
            <AlertTriangle size={16} aria-hidden="true" />
            <span>{errorMsg}</span>
          </div>
        )}

        <div className="lx-ws-results-meta">
          <span>
            Tìm thấy <strong>{total}</strong> thủ tục hành chính chuyên ngành CNTT
          </span>
        </div>

        {loading && items.length === 0 ? (
          <div className="lx-ws-loading-state" role="status" aria-busy="true">
            <Loader2 size={22} className="spin-icon" />
            <span>Đang tải danh mục thủ tục hành chính CNTT...</span>
          </div>
        ) : items.length === 0 ? (
          <div className="lx-ws-empty-results">
            <ClipboardCheck size={28} aria-hidden="true" />
            <h3>Không tìm thấy thủ tục phù hợp</h3>
            <p>Hãy thử từ khóa khác như DPIA, 72 giờ, mạng xã hội, ICP hoặc chọn Tất cả lĩnh vực.</p>
          </div>
        ) : (
          <div className="lx-ws-doc-grid">
            {items.map((proc) => {
              const isExpanded = expandedId === proc.id;
              return (
                <article key={proc.id} className="lx-ws-doc-card lx-proc-card">
                  <div className="lx-ws-doc-top">
                    <span className="lx-ws-doc-code">{proc.category_label}</span>
                    <span className="lx-ws-status-badge active">
                      {proc.doc_code} • Điều {proc.article_number}
                    </span>
                  </div>

                  <h2 className="lx-ws-doc-title">{proc.title}</h2>
                  <p className="lx-ws-prec-summary">{proc.summary}</p>

                  <div className="lx-proc-meta-grid">
                    <div className="lx-proc-meta-item">
                      <Building2 size={14} aria-hidden="true" />
                      <div>
                        <span>Cơ quan tiếp nhận</span>
                        <strong>{proc.authority}</strong>
                      </div>
                    </div>
                    <div className="lx-proc-meta-item">
                      <Clock size={14} aria-hidden="true" />
                      <div>
                        <span>Thời hạn giải quyết / nộp hồ sơ</span>
                        <strong>{proc.processing_time}</strong>
                      </div>
                    </div>
                    <div className="lx-proc-meta-item">
                      <FileText size={14} aria-hidden="true" />
                      <div>
                        <span>Biểu mẫu &amp; Lệ phí</span>
                        <strong>
                          {proc.form_code} • {proc.fee}
                        </strong>
                      </div>
                    </div>
                  </div>

                  {isExpanded && (
                    <div className="lx-proc-detail-panel">
                      <div className="lx-proc-section">
                        <h3>Thành phần hồ sơ bắt buộc ({proc.required_dossier?.length || 0} mục)</h3>
                        <ul className="lx-proc-checklist">
                          {(proc.required_dossier || []).map((docItem, idx) => (
                            <li key={idx}>
                              <CheckCircle2 size={14} aria-hidden="true" />
                              <span>{docItem}</span>
                            </li>
                          ))}
                        </ul>
                      </div>

                      <div className="lx-proc-section">
                        <h3>Trình tự thực hiện</h3>
                        <ol className="lx-proc-steps">
                          {(proc.steps || []).map((stepText, idx) => (
                            <li key={idx}>{stepText}</li>
                          ))}
                        </ol>
                      </div>

                      {proc.penalty_if_skipped && (
                        <div className="lx-proc-warning">
                          <AlertTriangle size={14} aria-hidden="true" />
                          <span>
                            <strong>Rủi ro nếu không thực hiện:</strong> {proc.penalty_if_skipped}
                          </span>
                        </div>
                      )}
                    </div>
                  )}

                  <div className="lx-ws-doc-actions">
                    <button
                      type="button"
                      className="lx-ws-action-chip primary"
                      onClick={() =>
                        onAskAboutProcedure(
                          `Hãy hướng dẫn chi tiết hồ sơ, biểu mẫu và lưu ý quan trọng khi thực hiện thủ tục "${proc.title}" theo căn cứ ${proc.legal_basis}.`
                        )
                      }
                    >
                      <MessageSquare size={13} />
                      <span>Hỏi AI hướng dẫn hồ sơ</span>
                    </button>

                    <button
                      type="button"
                      className="lx-ws-action-chip"
                      onClick={() =>
                        onOpenArticleDetail({
                          docCode: proc.doc_code,
                          articleNumber: proc.article_number,
                          asOfDate: defaultAsOfDate || '2026-11-19',
                        })
                      }
                    >
                      <BookOpen size={13} />
                      <span>Xem Điều luật gốc</span>
                    </button>

                    <button
                      type="button"
                      className="lx-ws-action-chip"
                      onClick={() => setExpandedId(isExpanded ? '' : proc.id)}
                      aria-expanded={isExpanded}
                    >
                      {isExpanded ? <ChevronUp size={13} /> : <ChevronDown size={13} />}
                      <span>{isExpanded ? 'Thu gọn hồ sơ & quy trình' : 'Xem thành phần hồ sơ'}</span>
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}

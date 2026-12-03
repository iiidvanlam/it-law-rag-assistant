import React, { useEffect, useRef } from 'react';
import { BarChart3, Loader2, RefreshCw, X } from 'lucide-react';
import { getBenchmarkBannerInfo } from '../../utils/legalHelpers';

export function BenchmarkModal({ isOpen, onClose, data, isLoading, error, onRunBenchmark }) {
  const closeBtnRef = useRef(null);
  const previousFocusRef = useRef(null);
  const wasOpenRef = useRef(false);

  useEffect(() => {
    if (isOpen && !wasOpenRef.current) {
      wasOpenRef.current = true;
      previousFocusRef.current =
        document.activeElement instanceof HTMLElement ? document.activeElement : null;
      const timer = window.setTimeout(() => closeBtnRef.current?.focus(), 0);
      return () => window.clearTimeout(timer);
    }
    if (!isOpen && wasOpenRef.current) {
      wasOpenRef.current = false;
      previousFocusRef.current?.focus?.();
      previousFocusRef.current = null;
    }
    return undefined;
  }, [isOpen]);

  useEffect(
    () => () => {
      if (wasOpenRef.current) {
        previousFocusRef.current?.focus?.();
      }
    },
    []
  );

  useEffect(() => {
    if (!isOpen) return undefined;
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const bannerInfo = getBenchmarkBannerInfo(data);
  const hasAnswerDetails = (data?.cases || []).some(
    (c) => Boolean(c.hybrid_answer || c.naive_answer)
  );

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div
        className="modal-card benchmark-modal-card"
        role="dialog"
        aria-modal="true"
        aria-labelledby="benchmark-modal-title"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="modal-header">
          <div className="modal-header-left">
            <div className="modal-icon" aria-hidden="true">
              <BarChart3 size={18} />
            </div>
            <div>
              <h3 id="benchmark-modal-title">
                Thực nghiệm Định lượng: Naive RAG vs. Neuro-Symbolic Hybrid RAG
              </h3>
              <p>
                Đánh giá khoa học trên <b>{data?.total_cases || 40} ca chuẩn vàng do chuyên gia gán nhãn</b> (5 thước đo độc lập)
              </p>
            </div>
          </div>
          <button
            ref={closeBtnRef}
            type="button"
            onClick={onClose}
            className="modal-close-btn"
            aria-label="Đóng bảng thực nghiệm định lượng"
          >
            <X size={18} />
          </button>
        </div>

        <div className="modal-body">
          {!isLoading && error && (
            <div className="benchmark-error-box" role="alert">
              <p>{error}</p>
              <button
                type="button"
                className="workspace-btn secondary"
                onClick={() => onRunBenchmark(false)}
              >
                <RefreshCw size={14} aria-hidden="true" />
                <span>Thử lại</span>
              </button>
            </div>
          )}

          {isLoading ? (
            <div className="benchmark-loading" role="status" aria-busy="true">
              <Loader2 size={24} className="spin-icon" aria-hidden="true" />
              <span>Đang chạy thực nghiệm định lượng trên bộ kịch bản chuẩn vàng...</span>
              <div className="skeleton-lines" style={{ width: '100%', maxWidth: '520px' }}>
                <div className="skeleton-bar w-90" />
                <div className="skeleton-bar w-75" />
                <div className="skeleton-bar w-55" />
              </div>
            </div>
          ) : data ? (
            <>
              {bannerInfo && (
                <div className={`benchmark-note ${bannerInfo.variant}`}>
                  {bannerInfo.text}
                </div>
              )}
              {data.evaluation_note && (
                <div className="benchmark-note">{data.evaluation_note}</div>
              )}
              <div className="benchmark-metrics-grid">
                {(data.metrics || []).map((m, idx) => (
                  <div key={idx} className="bench-metric-card">
                    <div className="bench-metric-title">{m.name}</div>
                    <div className="bench-bars">
                      <div className="bench-bar-row">
                        <span className="bench-bar-label">Naive RAG:</span>
                        <div className="bench-bar-track">
                          <div className="bench-bar-fill naive" style={{ width: `${m.naive}%` }} />
                        </div>
                        <span className="bench-bar-val">{m.naive}%</span>
                      </div>
                      <div className="bench-bar-row">
                        <span className="bench-bar-label">Neuro-Symbolic:</span>
                        <div className="bench-bar-track">
                          <div className="bench-bar-fill hybrid" style={{ width: `${m.hybrid}%` }} />
                        </div>
                        <span className="bench-bar-val highlight">{m.hybrid}%</span>
                      </div>
                    </div>
                  </div>
                ))}
              </div>

              <div className="bench-table-wrap">
                <table className="bench-table">
                  <thead>
                    <tr>
                      <th>Mã Ca</th>
                      <th>Kịch bản Kiểm thử Pháp lý</th>
                      <th>Căn cứ Luật (N / H)</th>
                      <th>Mức phạt (N / H)</th>
                      <th>Guardrail (N / H)</th>
                      <th>Hiệu lực Ngày (N / H)</th>
                      <th>Bằng chứng (N / H)</th>
                      <th>Tốc độ</th>
                    </tr>
                  </thead>
                  <tbody>
                    {(data.cases || []).map((c) => (
                      <tr key={c.id}>
                        <td><b>{c.id}</b></td>
                        <td>{c.category}</td>
                        <td className="center-cell">
                          {c.n_citation ? '✅' : '❌'} / <b>{c.h_citation ? '✅' : '❌'}</b>
                        </td>
                        <td className="center-cell">
                          {c.n_fine_age ? '✅' : '❌'} / <b>{c.h_fine_age ? '✅' : '❌'}</b>
                        </td>
                        <td className="center-cell">
                          {c.n_subject_guardrail ? '✅' : '❌'} / <b>{c.h_subject_guardrail ? '✅' : '❌'}</b>
                        </td>
                        <td className="center-cell">
                          {c.n_temporal ? '✅' : '❌'} / <b>{c.h_temporal ? '✅' : '❌'}</b>
                        </td>
                        <td className="center-cell">
                          {c.n_grounded ? '✅' : '❌'} / <b>{c.h_grounded ? '✅' : '❌'}</b>
                        </td>
                        <td className="center-cell">{c.elapsed_seconds}s</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {hasAnswerDetails && (
                <details className="benchmark-answers">
                  <summary>Xem câu trả lời gốc để rà soát từng ca</summary>
                  {data.cases.map((c) => (
                    <section key={`${c.id}-answers`}>
                      <b>{c.id}: {c.category}</b>
                      <p><b>Naive RAG</b><br />{c.naive_answer}</p>
                      <p><b>Hybrid RAG</b><br />{c.hybrid_answer}</p>
                    </section>
                  ))}
                </details>
              )}
            </>
          ) : null}

          <div className="modal-actions space-between">
            <button
              type="button"
              className="open-neo4j-web-btn"
              onClick={() => onRunBenchmark(true)}
              disabled={isLoading}
            >
              <RefreshCw size={14} aria-hidden="true" />
              <span>Chạy kiểm thử LLM thực tế (có thể tính phí)</span>
            </button>
            <button type="button" onClick={onClose} className="close-modal-secondary">
              Đóng bảng
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

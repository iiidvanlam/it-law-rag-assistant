import React, { useEffect, useState } from 'react';
import axios from 'axios';
import {
  AlertTriangle,
  CheckCircle2,
  Loader2,
  RefreshCw,
  RotateCcw,
  Server,
  Smartphone,
  Wifi,
  X,
} from 'lucide-react';
import {
  DEFAULT_ANDROID_API_URL,
  DEFAULT_WEB_API_URL,
  normalizeServerUrl,
} from '../../utils/mobileRuntime';
import './ServerConfigModal.css';

const PRESET_SERVERS = [
  {
    id: 'emulator',
    label: 'Máy ảo Android (AVD)',
    url: DEFAULT_ANDROID_API_URL,
    icon: Smartphone,
  },
  {
    id: 'localhost',
    label: 'Máy tính Localhost',
    url: DEFAULT_WEB_API_URL,
    icon: Server,
  },
];

export function ServerConfigModal({
  isOpen,
  onClose,
  currentApiUrl,
  apiHeaders,
  isNative,
  onSaveApiUrl,
  onResetDefault,
}) {
  const [draftUrl, setDraftUrl] = useState(currentApiUrl || '');
  const [testing, setTesting] = useState(false);
  const [status, setStatus] = useState({ type: '', text: '' });

  useEffect(() => {
    if (!isOpen) return undefined;
    const onKeyDown = (e) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const handleTestConnection = async (targetRaw = draftUrl) => {
    const normalized = normalizeServerUrl(targetRaw);
    if (!normalized) {
      setStatus({
        type: 'error',
        text: 'Địa chỉ máy chủ không hợp lệ. Ví dụ đúng: http://192.168.1.10:8000',
      });
      return;
    }

    setTesting(true);
    setStatus({ type: '', text: '' });
    try {
      const res = await axios.get(`${normalized}/health`, {
        headers: apiHeaders,
        timeout: 5000,
      });
      const pgReady = Boolean(res.data?.pgvector_ready);
      const vectors =
        typeof res.data?.vector_count === 'number'
          ? ` (${res.data.vector_count.toLocaleString('vi-VN')} vectors)`
          : '';
      setStatus({
        type: 'success',
        text: pgReady
          ? `Kết nối thành công tới ${normalized} • PGVector sẵn sàng${vectors}`
          : `Máy chủ phản hồi tại ${normalized} (PGVector đang đồng bộ)`,
      });
    } catch (err) {
      const code = err?.response?.status;
      setStatus({
        type: 'error',
        text: code
          ? `Máy chủ phản hồi mã HTTP ${code}. Hãy kiểm tra API key hoặc cấu hình backend.`
          : `Không thể kết nối tới ${normalized}. Đảm bảo máy tính đang chạy "python main.py" và điện thoại dùng chung Wi-Fi.`,
      });
    } finally {
      setTesting(false);
    }
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    const normalized = normalizeServerUrl(draftUrl);
    if (!normalized) {
      setStatus({
        type: 'error',
        text: 'Vui lòng nhập URL hợp lệ bắt đầu bằng http:// hoặc https://',
      });
      return;
    }
    onSaveApiUrl(normalized);
    onClose();
  };

  const handleReset = () => {
    const fallbackUrl = onResetDefault();
    setDraftUrl(fallbackUrl);
    setStatus({
      type: 'success',
      text: `Đã khôi phục mặc định: ${fallbackUrl}`,
    });
  };

  return (
    <div
      className="lx-srv-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="lx-srv-modal-title"
      onClick={onClose}
    >
      <div className="lx-srv-card" onClick={(e) => e.stopPropagation()}>
        <div className="lx-srv-header">
          <div className="lx-srv-title-wrap">
            <span className="lx-srv-icon" aria-hidden="true">
              <Wifi size={18} />
            </span>
            <div>
              <h2 id="lx-srv-modal-title">Cấu hình Máy chủ API Backend</h2>
              <p>
                {isNative
                  ? 'Đang chạy trên ứng dụng Android LexIT. Chọn địa chỉ máy chủ FastAPI để kết nối.'
                  : 'Tùy chỉnh địa chỉ máy chủ FastAPI nếu bạn chạy backend trên cổng hoặc máy khác.'}
              </p>
            </div>
          </div>
          <button
            type="button"
            className="lx-srv-close"
            onClick={onClose}
            aria-label="Đóng hộp thoại cấu hình máy chủ"
          >
            <X size={18} />
          </button>
        </div>

        <div className="lx-srv-presets" role="group" aria-label="Cấu hình máy chủ nhanh">
          {PRESET_SERVERS.map((preset) => {
            const Icon = preset.icon;
            const active = normalizeServerUrl(draftUrl) === preset.url;
            return (
              <button
                key={preset.id}
                type="button"
                className={`lx-srv-preset-btn ${active ? 'active' : ''}`}
                onClick={() => {
                  setDraftUrl(preset.url);
                  setStatus({ type: '', text: '' });
                }}
              >
                <Icon size={14} aria-hidden="true" />
                <div>
                  <strong>{preset.label}</strong>
                  <span>{preset.url}</span>
                </div>
              </button>
            );
          })}
        </div>

        <form className="lx-srv-form" onSubmit={handleSubmit}>
          <div className="lx-srv-field">
            <label htmlFor="lx-srv-url-input">Địa chỉ Backend API (HTTP / HTTPS)</label>
            <input
              id="lx-srv-url-input"
              type="url"
              value={draftUrl}
              onChange={(e) => setDraftUrl(e.target.value)}
              placeholder="http://192.168.1.10:8000"
              required
            />
            <small className="lx-srv-hint">
              • Dùng <code>http://10.0.2.2:8000</code> trên máy ảo Android (AVD).
              <br />
              • Dùng <code>http://&lt;IPv4-máy-tính&gt;:8000</code> khi cài trên điện thoại thật cùng Wi-Fi (xem bằng lệnh <code>ipconfig</code>).
            </small>
          </div>

          {status.text && (
            <div
              className={`lx-srv-alert ${status.type}`}
              role={status.type === 'error' ? 'alert' : 'status'}
            >
              {status.type === 'error' ? (
                <AlertTriangle size={16} aria-hidden="true" />
              ) : (
                <CheckCircle2 size={16} aria-hidden="true" />
              )}
              <span>{status.text}</span>
            </div>
          )}

          <div className="lx-srv-actions">
            <button
              type="button"
              className="lx-srv-btn secondary"
              onClick={handleReset}
              disabled={testing}
            >
              <RotateCcw size={14} aria-hidden="true" />
              <span>Mặc định</span>
            </button>

            <div className="lx-srv-actions-right">
              <button
                type="button"
                className="lx-srv-btn secondary"
                onClick={() => handleTestConnection(draftUrl)}
                disabled={testing}
              >
                {testing ? (
                  <Loader2 size={14} className="spin-icon" aria-hidden="true" />
                ) : (
                  <RefreshCw size={14} aria-hidden="true" />
                )}
                <span>Kiểm tra kết nối</span>
              </button>

              <button type="submit" className="lx-srv-btn primary" disabled={testing}>
                <span>Lưu máy chủ</span>
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}

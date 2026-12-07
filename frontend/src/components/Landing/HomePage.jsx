import React, { Suspense, lazy, useEffect, useRef, useState } from 'react';
import {
  ArrowRight,
  ArrowUp,
  BookOpen,
  CheckCircle2,
  ChevronRight,
  FileSignature,
  FileText,
  KeyRound,
  Lock,
  LogOut,
  Mail,
  Menu,
  MessageSquare,
  Scale,
  Send,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  User,
  X,
} from 'lucide-react';
import { UserAvatar } from '../Common/UserAvatar';
import { AuthWireframeBackdrop } from '../Auth/AuthWireframeBackdrop';
import './HomePage.css';

const ContactInquiryModal = lazy(() =>
  import('./ContactInquiryModal').then((m) => ({ default: m.ContactInquiryModal }))
);

const CORE_LEGAL_CORPUS = [
  'Luật An ninh mạng 2018',
  'Luật Giao dịch điện tử 2023',
  'Luật Bảo vệ dữ liệu cá nhân 2025',
  'Luật Công nghiệp công nghệ số 2025',
  'Nghị định 13/2023/NĐ-CP',
  'Nghị định 147/2024/NĐ-CP',
  'Nghị định 174/2026/NĐ-CP',
  'Nghị định 330/2026/NĐ-CP',
  'Bộ luật Hình sự 2015',
];

const SECURITY_THREATS = [
  'Truy cập trái phép',
  'Rò rỉ tài liệu',
  'Trích dẫn không nguồn',
  'Giả mạo phiên làm việc',
];

const SECURITY_VERIFIED = [
  'Xác thực tài khoản an toàn',
  'Kiểm soát phiên truy cập',
  'Đối chiếu văn bản gốc',
  'Bảo mật dữ liệu trao đổi',
];

export function HomePage({
  apiBaseUrl,
  apiHeaders,
  currentUser,
  onNavigate,
  onLogout,
}) {
  const [avatarMenuOpen, setAvatarMenuOpen] = useState(false);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [showContactModal, setShowContactModal] = useState(false);
  const menuRef = useRef(null);

  useEffect(() => {
    if (!avatarMenuOpen) return undefined;
    const onOutsideClick = (e) => {
      if (menuRef.current && !menuRef.current.contains(e.target)) {
        setAvatarMenuOpen(false);
      }
    };
    window.addEventListener('mousedown', onOutsideClick);
    return () => window.removeEventListener('mousedown', onOutsideClick);
  }, [avatarMenuOpen]);

  const scrollToTop = () => {
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleMobileNav = (action) => {
    setMobileNavOpen(false);
    action();
  };

  return (
    <div className="lx-home-root">
      <AuthWireframeBackdrop />

      {/* 1. STICKY DARK NAVBAR */}
      <header className="lx-home-navbar">
        <div className="lx-home-nav-inner">
          <a
            href="/home"
            className="lx-brand-logo"
            onClick={(e) => {
              e.preventDefault();
              scrollToTop();
            }}
            aria-label="LexIT — Trang chủ"
          >
            <span className="lx-brand-emblem" aria-hidden="true">
              <Scale size={18} strokeWidth={2.3} />
            </span>
            <span className="lx-brand-word">
              <strong>LEX</strong>
              <span>IT</span>
            </span>
          </a>

          <div className="lx-home-nav-right">
            <nav className="lx-home-nav-links" aria-label="Điều hướng chính">
              <a href="#features" className="lx-nav-link">
                Tính năng
              </a>
              <button
                type="button"
                className="lx-nav-link"
                onClick={() => onNavigate('/assistant/legal-document')}
              >
                Tra cứu văn bản
              </button>
              <button
                type="button"
                className="lx-nav-link"
                onClick={() => onNavigate('/assistant/it-procedures')}
              >
                Thủ tục CNTT
              </button>
              <button
                type="button"
                className="lx-nav-link"
                onClick={() => onNavigate('/assistant/judgement')}
              >
                Bản án &amp; Án lệ
              </button>
              <button
                type="button"
                className="lx-nav-link"
                onClick={() => setShowContactModal(true)}
              >
                Liên hệ
              </button>
            </nav>

            <div className="lx-home-nav-actions">
              {currentUser ? (
                <div className="lx-avatar-dropdown-wrap" ref={menuRef}>
                  <button
                    type="button"
                    className="lx-home-enter-pill"
                    onClick={() => onNavigate('/assistant/lexit/new')}
                  >
                    <Sparkles size={14} aria-hidden="true" />
                    <span>Trợ lý LexIT</span>
                  </button>
                  <button
                    type="button"
                    className="lx-avatar-trigger"
                    onClick={() => setAvatarMenuOpen((prev) => !prev)}
                    aria-expanded={avatarMenuOpen}
                    aria-label={`Tài khoản ${currentUser.full_name}`}
                  >
                    <UserAvatar user={currentUser} className="lx-avatar-circle" />
                  </button>

                  {avatarMenuOpen && (
                    <div className="lx-avatar-menu" role="menu">
                      <div className="lx-avatar-menu-head">
                        <strong>{currentUser.full_name}</strong>
                        <span>{currentUser.email}</span>
                      </div>
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          setAvatarMenuOpen(false);
                          onNavigate('/profile/info');
                        }}
                      >
                        <User size={15} />
                        <span>Hồ sơ cá nhân</span>
                      </button>
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          setAvatarMenuOpen(false);
                          onNavigate('/profile/change-password');
                        }}
                      >
                        <KeyRound size={15} />
                        <span>Đổi mật khẩu</span>
                      </button>
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          setAvatarMenuOpen(false);
                          onNavigate('/profile/receive-newsletters');
                        }}
                      >
                        <Mail size={15} />
                        <span>Nhận bản tin pháp lý</span>
                      </button>
                      <button
                        type="button"
                        role="menuitem"
                        className="danger"
                        onClick={() => {
                          setAvatarMenuOpen(false);
                          onLogout();
                        }}
                      >
                        <LogOut size={15} />
                        <span>Đăng xuất</span>
                      </button>
                    </div>
                  )}
                </div>
              ) : (
                <div className="lx-guest-actions">
                  <button
                    type="button"
                    className="lx-nav-link"
                    onClick={() => onNavigate('/auth/login')}
                  >
                    Đăng nhập
                  </button>
                  <button
                    type="button"
                    className="lx-nav-register-btn"
                    onClick={() => onNavigate('/auth/register')}
                  >
                    Đăng ký
                  </button>
                </div>
              )}

              <button
                type="button"
                className="lx-mobile-menu-btn"
                onClick={() => setMobileNavOpen((prev) => !prev)}
                aria-expanded={mobileNavOpen}
                aria-label={mobileNavOpen ? 'Đóng menu điều hướng' : 'Mở menu điều hướng'}
              >
                {mobileNavOpen ? <X size={20} /> : <Menu size={20} />}
              </button>
            </div>
          </div>
        </div>

        {mobileNavOpen && (
          <nav className="lx-mobile-nav-drawer" aria-label="Menu di động">
            <a
              href="#features"
              className="lx-mobile-nav-item"
              onClick={() => setMobileNavOpen(false)}
            >
              Tính năng
            </a>
            <button
              type="button"
              className="lx-mobile-nav-item"
              onClick={() => handleMobileNav(() => onNavigate('/assistant/legal-document'))}
            >
              Tra cứu văn bản
            </button>
            <button
              type="button"
              className="lx-mobile-nav-item"
              onClick={() => handleMobileNav(() => onNavigate('/assistant/it-procedures'))}
            >
              Thủ tục hành chính CNTT
            </button>
            <button
              type="button"
              className="lx-mobile-nav-item"
              onClick={() => handleMobileNav(() => onNavigate('/assistant/judgement'))}
            >
              Bản án &amp; Án lệ
            </button>
            <button
              type="button"
              className="lx-mobile-nav-item"
              onClick={() => handleMobileNav(() => setShowContactModal(true))}
            >
              Liên hệ hỗ trợ
            </button>
            {!currentUser && (
              <div className="lx-mobile-nav-auth">
                <button
                  type="button"
                  className="lx-mobile-auth-secondary"
                  onClick={() => handleMobileNav(() => onNavigate('/auth/login'))}
                >
                  Đăng nhập
                </button>
                <button
                  type="button"
                  className="lx-mobile-auth-primary"
                  onClick={() => handleMobileNav(() => onNavigate('/auth/register'))}
                >
                  Đăng ký tài khoản
                </button>
              </div>
            )}
          </nav>
        )}
      </header>

      <main className="lx-home-main">
        {/* 2. HERO SECTION (2-COLUMN SPLIT) */}
        <section className="lx-hero-section">
          <div className="lx-hero-grid">
            <div className="lx-hero-copy">
              <h1 className="lx-hero-title">
                <span className="lx-hero-title-top">Trợ lý AI cho</span>
                <span className="lx-hero-title-accent">
                  Công việc pháp lý và tuân thủ
                </span>
              </h1>

              <p className="lx-hero-subtitle">
                Giải pháp tra cứu văn bản luật, rà soát tài liệu và soạn thảo hợp đồng chuyên biệt
                cho lĩnh vực Công nghệ thông tin, An toàn mạng và Dữ liệu cá nhân tại Việt Nam.
              </p>

              <div className="lx-hero-cta-stack">
                <button
                  type="button"
                  className="lx-hero-primary-btn"
                  onClick={() => onNavigate('/assistant/lexit/new')}
                >
                  <Sparkles size={18} aria-hidden="true" />
                  <span>Khám phá LexIT</span>
                  <ChevronRight size={19} aria-hidden="true" />
                </button>

                <button
                  type="button"
                  className="lx-hero-secondary-btn"
                  onClick={() =>
                    onNavigate(currentUser ? '/assistant/legal-document' : '/auth/register')
                  }
                >
                  <span>
                    {currentUser ? 'Tra cứu văn bản pháp luật' : 'Đăng ký tài khoản ngay'}
                  </span>
                </button>
              </div>
            </div>

            {/* Layered Dark Browser Product Preview */}
            <div className="lx-hero-preview" aria-label="Giao diện làm việc của Trợ lý LexIT">
              <div className="lx-preview-backplate" aria-hidden="true">
                <div className="lx-preview-chrome">
                  <span className="dot red" />
                  <span className="dot yellow" />
                  <span className="dot green" />
                </div>
              </div>

              <div className="lx-preview-frame">
                <div className="lx-preview-chrome">
                  <span className="dot red" />
                  <span className="dot yellow" />
                  <span className="dot green" />
                  <span className="lx-preview-url">
                    <Lock size={10} aria-hidden="true" />
                    <span>lexit.vn</span>
                  </span>
                </div>

                <div className="lx-preview-body">
                  <aside className="lx-preview-sidebar" aria-hidden="true">
                    <div className="lx-pv-brand">
                      <strong>LEX</strong>
                      <span>IT</span>
                    </div>
                    <div className="lx-pv-pill">+ Trợ lý LexIT</div>
                    <div className="lx-pv-group">Tính năng gợi ý</div>
                    <div className="lx-pv-item">Soạn thảo văn bản</div>
                    <div className="lx-pv-item">Rà soát tài liệu</div>
                    <div className="lx-pv-item">Tra cứu bản án/án lệ</div>
                    <div className="lx-pv-item">Tra cứu văn bản pháp luật</div>
                    <div className="lx-pv-item">Cập nhật pháp lý</div>
                  </aside>

                  <div className="lx-preview-chat">
                    <div className="lx-pv-greeting">
                      ✦ Chào bạn, LexIT hỗ trợ giải đáp câu hỏi pháp luật Công nghệ thông tin,
                      soạn thảo và rà soát tài liệu pháp lý Việt Nam.
                    </div>

                    <div className="lx-pv-msg user">
                      Doanh nghiệp phát hiện sự cố lộ dữ liệu cá nhân của khách hàng thì phải thông
                      báo cho cơ quan chức năng trong thời hạn bao lâu?
                    </div>

                    <div className="lx-pv-msg bot">
                      <p>
                        Theo quy định tại <strong>Điều 23 Nghị định 13/2023/NĐ-CP</strong> và{' '}
                        <strong>Luật Bảo vệ dữ liệu cá nhân</strong>, trường hợp phát hiện xảy ra vi
                        phạm quy định bảo vệ dữ liệu cá nhân, Bên Kiểm soát dữ liệu cá nhân phải
                        thông báo cho Cục An ninh mạng và phòng, chống tội phạm sử dụng công nghệ
                        cao chậm nhất <strong>72 giờ</strong> sau khi xảy ra hành vi vi phạm.
                      </p>
                      <p className="lx-pv-subnote">
                        Nếu thông báo sau 72 giờ thì phải kèm theo lý do chậm thông báo và biên bản
                        ghi nhận biện pháp khắc phục ban đầu.
                      </p>
                    </div>

                    <div className="lx-pv-composer" aria-hidden="true">
                      <span>Đặt câu hỏi bất kỳ...</span>
                      <span className="lx-pv-send">
                        <Send size={11} />
                      </span>
                    </div>
                  </div>

                  <aside className="lx-preview-drawer" aria-hidden="true">
                    <div className="lx-pv-drawer-head">
                      <BookOpen size={13} />
                      <span>Văn bản liên quan</span>
                    </div>
                    <div className="lx-pv-citation">
                      <strong>Nghị định 13/2023/NĐ-CP</strong>
                      <span>Điều 23. Thông báo vi phạm quy định về bảo vệ dữ liệu cá nhân</span>
                      <p>
                        1. Trường hợp phát hiện xảy ra vi phạm quy định bảo vệ dữ liệu cá nhân, Bên
                        Kiểm soát dữ liệu thông báo chậm nhất 72 giờ...
                      </p>
                    </div>
                    <div className="lx-pv-citation">
                      <strong>Luật số 91/2025/QH15</strong>
                      <span>Luật Bảo vệ dữ liệu cá nhân</span>
                      <p>
                        Quy định quyền của chủ thể dữ liệu và trách nhiệm bảo vệ dữ liệu cá nhân của
                        cơ quan, tổ chức, cá nhân có liên quan.
                      </p>
                    </div>
                  </aside>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* 3. SMOOTH LEGAL CORPUS MARQUEE */}
        <section className="lx-corpus-section" aria-label="Hệ thống văn bản pháp luật trọng tâm">
          <h2 className="lx-corpus-heading">
            Hệ thống văn bản pháp luật trọng tâm trên LexIT
          </h2>

          <div className="lx-marquee-viewport">
            <div className="lx-marquee-track">
              {[...CORE_LEGAL_CORPUS, ...CORE_LEGAL_CORPUS].map((law, idx) => (
                <button
                  key={`${law}-${idx}`}
                  type="button"
                  className="lx-corpus-pill"
                  onClick={() => onNavigate('/assistant/legal-document')}
                  tabIndex={idx >= CORE_LEGAL_CORPUS.length ? -1 : 0}
                  aria-hidden={idx >= CORE_LEGAL_CORPUS.length ? 'true' : undefined}
                >
                  <BookOpen size={15} aria-hidden="true" />
                  <span>{law}</span>
                </button>
              ))}
            </div>
          </div>
        </section>

        {/* 4. FEATURE 1 — HỎI ĐÁP & TRA CỨU */}
        <section id="features" className="lx-feature-block">
          <div className="lx-block-header">
            <h2 className="lx-block-title">
              Trợ lý <span className="lx-cyan-text">AI</span>
              <br />
              tra cứu hệ thống pháp luật Việt Nam
            </h2>
            <p className="lx-block-subtitle">
              Ứng dụng trí tuệ nhân tạo giúp tìm kiếm thông tin pháp luật CNTT hiệu quả và nhanh chóng
            </p>
          </div>

          <article className="lx-showcase-card">
            <div className="lx-showcase-copy">
              <h3>
                Hỏi đáp pháp lý <span className="lx-cyan-text">24/7</span>
              </h3>
              <p>
                LexIT tổng hợp hệ thống luật, nghị định xử phạt vi phạm hành chính, bản án và án lệ
                chuyên ngành Công nghệ thông tin &amp; An toàn mạng. Được thiết kế để hỗ trợ chuyên
                viên pháp chế, luật sư, doanh nghiệp công nghệ và sinh viên luật tra cứu nhanh quy
                định kèm căn cứ trích dẫn rõ ràng.
              </p>
              <button
                type="button"
                className="lx-showcase-link"
                onClick={() => onNavigate('/assistant/lexit/new')}
              >
                <span>Trò chuyện cùng Trợ lý LexIT</span>
                <ArrowRight size={16} aria-hidden="true" />
              </button>
            </div>

            <div className="lx-showcase-visual" aria-hidden="true">
              <div className="lx-mock-window">
                <div className="lx-mock-bot-pill">
                  ✦ Xin chào, hôm nay LexIT có thể giải đáp gì cho bạn?
                </div>
                <div className="lx-mock-user-bubble">
                  Tổ chức chia sẻ thông tin sai sự thật gây hoang mang dư luận trên mạng xã hội bị
                  xử lý thế nào theo quy định hiện hành?
                </div>
                <div className="lx-mock-bot-reply">
                  <span>✦</span>
                  <div>
                    Căn cứ <strong>Điều 95 Nghị định 174/2026/NĐ-CP</strong>, tổ chức vi phạm bị
                    phạt tiền từ <strong>20.000.000 đồng đến 30.000.000 đồng</strong> và buộc gỡ bỏ
                    thông tin sai sự thật...
                  </div>
                </div>
                <div className="lx-mock-inputbar">
                  <span>Nhập câu hỏi pháp lý...</span>
                  <span className="lx-mock-send-tag">
                    <Send size={11} /> Gửi
                  </span>
                </div>
              </div>
            </div>
          </article>
        </section>

        {/* 5. FEATURE 2 — RÀ SOÁT VĂN BẢN */}
        <section className="lx-feature-block">
          <div className="lx-block-header">
            <h2 className="lx-block-title lx-cyan-gradient-heading">Rà soát văn bản</h2>
            <p className="lx-block-subtitle">
              dựa trên cơ sở luật pháp Việt Nam và các quy chế nội bộ
            </p>
          </div>

          <article className="lx-showcase-card">
            <div className="lx-showcase-copy">
              <h3 className="lx-card-cyan-title">Rà soát</h3>
              <p>
                Hỗ trợ rà soát, kiểm tra hợp đồng phần mềm, điều khoản dịch vụ và chính sách bảo vệ
                dữ liệu cá nhân để đảm bảo chặt chẽ, logic và tuân thủ pháp luật Việt Nam cũng như
                các quy định nội bộ của doanh nghiệp.
              </p>
              <button
                type="button"
                className="lx-showcase-link"
                onClick={() => onNavigate('/assistant/lexit/new')}
              >
                <span>Mở công cụ Rà soát</span>
                <ArrowRight size={16} aria-hidden="true" />
              </button>
            </div>

            <div className="lx-showcase-visual" aria-hidden="true">
              <div className="lx-mock-window lx-review-mock">
                <div className="lx-review-head">
                  <FileText size={15} />
                  <strong>Chính sách Bảo mật &amp; Xử lý Dữ liệu.docx</strong>
                  <span className="lx-review-badge">Đang rà soát</span>
                </div>
                <div className="lx-review-items">
                  <div className="lx-review-item warn">
                    <span className="dot" />
                    <div>
                      <strong>Điều 4. Thời hạn thông báo sự cố</strong>
                      <p>Cần bổ sung cam kết thông báo trong vòng 72 giờ khi phát sinh lộ lọt dữ liệu.</p>
                    </div>
                  </div>
                  <div className="lx-review-item warn">
                    <span className="dot" />
                    <div>
                      <strong>Điều 6. Quyền của chủ thể dữ liệu</strong>
                      <p>Đề xuất làm rõ cơ chế rút lại sự đồng ý và yêu cầu xóa dữ liệu cá nhân.</p>
                    </div>
                  </div>
                  <div className="lx-review-item pass">
                    <span className="dot" />
                    <div>
                      <strong>Điều 2. Mục đích thu thập thông tin</strong>
                      <p>Nội dung phù hợp quy định về sự đồng ý tự nguyện, rõ ràng của người dùng.</p>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </article>
        </section>

        {/* 6. FEATURE 3 — SOẠN THẢO HỢP ĐỒNG & VĂN BẢN (REVERSED LAYOUT) */}
        <section className="lx-feature-block">
          <div className="lx-block-header">
            <h2 className="lx-block-title lx-cyan-gradient-heading">
              Soạn thảo văn bản pháp lý hoàn chỉnh
            </h2>
            <p className="lx-block-subtitle">dựa trên cơ sở luật pháp Việt Nam</p>
          </div>

          <article className="lx-showcase-card reverse">
            <div className="lx-showcase-visual" aria-hidden="true">
              <div className="lx-mock-window lx-draft-mock">
                <div className="lx-draft-toolbar">
                  <span className="lx-draft-doc-tag">
                    <FileSignature size={14} /> Phụ lục Thỏa thuận Bảo vệ Dữ liệu (DPA)
                  </span>
                  <span className="lx-draft-export-pill">Xuất .DOC / PDF</span>
                </div>
                <div className="lx-draft-sheet">
                  <div className="lx-draft-republic">CỘNG HÒA XÃ HỘI CHỦ NGHĨA VIỆT NAM</div>
                  <div className="lx-draft-motto">Độc lập - Tự do - Hạnh phúc</div>
                  <div className="lx-draft-doc-heading">
                    PHỤ LỤC THỎA THUẬN XỬ LÝ VÀ BẢO VỆ DỮ LIỆU CÁ NHÂN
                  </div>
                  <p>
                    <strong>Điều 1. Phạm vi và mục đích xử lý dữ liệu:</strong> Bên Xử lý dữ liệu cam
                    kết chỉ xử lý dữ liệu cá nhân theo đúng mục đích đã thỏa thuận tại Hợp đồng dịch
                    vụ phần mềm...
                  </p>
                  <p>
                    <strong>Điều 2. Biện pháp bảo vệ và thông báo sự cố:</strong> Áp dụng biện pháp
                    kỹ thuật an toàn thông tin và phối hợp thông báo kịp thời theo quy định pháp luật.
                  </p>
                </div>
              </div>
            </div>

            <div className="lx-showcase-copy">
              <h3 className="lx-card-cyan-title">Soạn thảo</h3>
              <p>
                Hỗ trợ khởi tạo nhanh hợp đồng công nghệ, phụ lục bảo vệ dữ liệu cá nhân, chính sách
                quyền riêng tư, thông báo sự cố an toàn mạng và văn bản giải trình dựa trên quy định
                pháp luật cùng thông lệ pháp chế tại Việt Nam.
              </p>
              <button
                type="button"
                className="lx-showcase-link"
                onClick={() => onNavigate('/assistant/lexit/new')}
              >
                <span>Soạn thảo văn bản ngay</span>
                <ArrowRight size={16} aria-hidden="true" />
              </button>
            </div>
          </article>
        </section>

        {/* 7. ENTERPRISE SECURITY SECTION */}
        <section className="lx-security-section" aria-labelledby="lx-security-title">
          <h2 id="lx-security-title" className="lx-security-heading">
            Bảo mật cấp <span>Doanh nghiệp</span>
          </h2>
          <p className="lx-security-sub">
            Bảo vệ tài liệu và nội dung tra cứu của người dùng với tiêu chuẩn kiểm soát truy cập chặt chẽ.
            <br />
            Xác thực tài khoản an toàn, giữ kín thông tin nhạy cảm trong suốt quá trình làm việc.
          </p>

          <div className="lx-shield-stage" aria-label="Cơ chế bảo vệ dữ liệu và kiểm soát truy cập">
            <div className="lx-shield-badges left">
              {SECURITY_THREATS.map((item) => (
                <div key={item} className="lx-floating-badge threat">
                  <ShieldAlert size={14} aria-hidden="true" />
                  <span>{item}</span>
                </div>
              ))}
            </div>

            <div className="lx-shield-emblem" aria-hidden="true">
              <div className="lx-shield-outer-ring">
                <div className="lx-shield-core">
                  <ShieldCheck size={64} strokeWidth={1.8} />
                </div>
              </div>
            </div>

            <div className="lx-shield-badges right">
              {SECURITY_VERIFIED.map((item) => (
                <div key={item} className="lx-floating-badge verified">
                  <CheckCircle2 size={14} aria-hidden="true" />
                  <span>{item}</span>
                </div>
              ))}
            </div>
          </div>

          <p className="lx-security-tagline">BẢO MẬT. HIỆU QUẢ. TIN CẬY.</p>
        </section>
      </main>

      {/* 8. CLEAN 3-COLUMN DARK FOOTER */}
      <footer className="lx-home-footer">
        <div className="lx-footer-grid">
          <div className="lx-footer-col">
            <div className="lx-brand-logo lx-footer-logo">
              <span className="lx-brand-emblem" aria-hidden="true">
                <Scale size={16} />
              </span>
              <span className="lx-brand-word">
                <strong>LEX</strong>
                <span>IT</span>
              </span>
            </div>
            <p>
              Trợ lý AI hỗ trợ tra cứu văn bản pháp luật, rà soát tài liệu và soạn thảo hợp đồng
              trong lĩnh vực Công nghệ thông tin &amp; An toàn mạng Việt Nam.
            </p>
          </div>

          <div className="lx-footer-col">
            <h4>Sản phẩm &amp; Tra cứu</h4>
            <button type="button" onClick={() => onNavigate('/assistant/lexit/new')}>
              Trợ lý hỏi đáp LexIT
            </button>
            <button type="button" onClick={() => onNavigate('/assistant/legal-document')}>
              Tra cứu văn bản pháp luật
            </button>
            <button type="button" onClick={() => onNavigate('/assistant/it-procedures')}>
              Thủ tục hành chính CNTT
            </button>
            <button type="button" onClick={() => onNavigate('/assistant/judgement')}>
              Tra cứu bản án &amp; án lệ
            </button>
            <button type="button" onClick={() => onNavigate('/assistant/legal-update')}>
              Cập nhật pháp lý mới
            </button>
          </div>

          <div className="lx-footer-col">
            <h4>Tài khoản &amp; Hỗ trợ</h4>
            <button
              type="button"
              onClick={() => onNavigate(currentUser ? '/profile/info' : '/auth/login')}
            >
              {currentUser ? 'Hồ sơ & Cài đặt tài khoản' : 'Đăng nhập / Đăng ký'}
            </button>
            <button type="button" onClick={() => setShowContactModal(true)}>
              Liên hệ &amp; Hỗ trợ
            </button>
          </div>
        </div>

        <div className="lx-footer-bottom">
          <span>© 2026 LexIT — Trợ lý AI Pháp luật Công nghệ thông tin Việt Nam</span>
        </div>
      </footer>

      {/* Floating Contact & Scroll-to-Top Controls */}
      <div className="lx-floating-widgets">
        <button
          type="button"
          className="lx-contact-fab"
          onClick={() => setShowContactModal(true)}
        >
          <MessageSquare size={15} aria-hidden="true" />
          <span>Liên hệ</span>
        </button>
        <button
          type="button"
          className="lx-scrolltop-fab"
          onClick={scrollToTop}
          aria-label="Cuộn lên đầu trang"
          title="Lên đầu trang"
        >
          <ArrowUp size={16} />
        </button>
      </div>

      {showContactModal && (
        <Suspense fallback={null}>
          <ContactInquiryModal
            isOpen={showContactModal}
            onClose={() => setShowContactModal(false)}
            apiBaseUrl={apiBaseUrl}
            apiHeaders={apiHeaders}
            currentUser={currentUser}
          />
        </Suspense>
      )}
    </div>
  );
}

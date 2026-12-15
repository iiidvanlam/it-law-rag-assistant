import React, { Suspense, lazy, useState, useEffect, useRef, useMemo, useCallback } from 'react';
import axios from 'axios';
import {
  Send, Loader2, Scale,
  ChevronRight,
  BookOpen, X,
  PanelLeftOpen, Maximize2, Minimize2,
  Copy, Check,
  Paperclip,
  Mic, MicOff, Volume2, VolumeX, Eye,
  Globe, ThumbsUp, ThumbsDown,
} from 'lucide-react';
import './App.css';
import './components/Workspace/WorkspaceShell.css';
import { MarkdownContent } from './components/Common/MarkdownContent';
import { AuthWireframeBackdrop } from './components/Auth/AuthWireframeBackdrop';
import {
  readStoredAuth,
  persistStoredAuth,
  clearStoredAuth,
} from './components/Auth/authHelpers';
import {
  parseAppRoute,
  isProtectedShell,
  buildLoginRedirectPath,
  sanitizeNextPath,
} from './utils/appRouter';
import {
  parseStatuteTarget,
  cleanLegalMarkdown,
  safeCopyToClipboard,
  buildSymbolicState,
  resolveArticleDrawerAsOf,
  canSubmitMessage,
  buildChatSubmissionPayload,
  extractBase64FromDataUrl,
  formatSpeechErrorMessage,
  getSpeechRecognitionConstructor,
  countComposerWords,
  formatPrecedentStatusLabel,
  redactPiiForTitle,
} from './utils/legalHelpers';

const HomePage = lazy(() =>
  import('./components/Landing/HomePage').then((m) => ({ default: m.HomePage }))
);
const AuthPage = lazy(() =>
  import('./components/Auth/AuthPage').then((m) => ({ default: m.AuthPage }))
);
const ProfileLayout = lazy(() =>
  import('./components/Profile/ProfileLayout').then((m) => ({ default: m.ProfileLayout }))
);
const WorkspaceSidebar = lazy(() =>
  import('./components/Workspace/WorkspaceSidebar').then((m) => ({ default: m.WorkspaceSidebar }))
);
const LegalDocumentSearchPage = lazy(() =>
  import('./components/Workspace/LegalDocumentSearchPage').then((m) => ({
    default: m.LegalDocumentSearchPage,
  }))
);
const ITProceduresPage = lazy(() =>
  import('./components/Workspace/ITProceduresPage').then((m) => ({
    default: m.ITProceduresPage,
  }))
);
const PrecedentSearchPage = lazy(() =>
  import('./components/Workspace/PrecedentSearchPage').then((m) => ({
    default: m.PrecedentSearchPage,
  }))
);
const LegalUpdatePage = lazy(() =>
  import('./components/Workspace/LegalUpdatePage').then((m) => ({ default: m.LegalUpdatePage }))
);
const ComplianceReviewModal = lazy(() =>
  import('./LegalWorkspaceModals').then((m) => ({ default: m.ComplianceReviewModal }))
);
const LegalDraftingModal = lazy(() =>
  import('./LegalWorkspaceModals').then((m) => ({ default: m.LegalDraftingModal }))
);
const ArticleDetailDrawer = lazy(() =>
  import('./LegalWorkspaceModals').then((m) => ({ default: m.ArticleDetailDrawer }))
);

function ShellSuspenseFallback({ light = false }) {
  return (
    <div
      role="status"
      aria-live="polite"
      style={{
        minHeight: '100dvh',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        gap: '0.625rem',
        background: light ? '#f8fafc' : '#030a18',
        color: light ? '#334155' : '#cbd5e1',
        fontSize: '0.9rem',
        fontWeight: 600,
      }}
    >
      <Loader2 size={18} className="spin-icon" aria-hidden="true" />
      <span>Đang tải giao diện...</span>
    </div>
  );
}

const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL || 'http://127.0.0.1:8000').replace(/\/+$/, '');
const API_HEADERS = import.meta.env.VITE_LAW_API_KEY
  ? { 'X-API-Key': import.meta.env.VITE_LAW_API_KEY }
  : {};
const EMPTY_MESSAGES = Object.freeze([]);
const TOPIC_FILTERS = [
  { id: 'ALL', label: 'Tất cả lĩnh vực', promptHint: '' },
  { id: 'DLP', label: 'Dữ liệu cá nhân', promptHint: 'Bảo vệ dữ liệu cá nhân (Luật 91/2025/QH15, NĐ 13/2023, NĐ 330/2026)' },
  { id: 'SNS', label: 'Mạng xã hội & MXH', promptHint: 'Mạng xã hội và thông tin trên mạng (NĐ 15/2020, NĐ 174/2026)' },
  { id: 'ETX', label: 'Giao dịch điện tử', promptHint: 'Giao dịch điện tử và thông điệp dữ liệu (Luật 20/2023/QH15)' },
  { id: 'CYBER', label: 'An ninh mạng & BLHS', promptHint: 'An ninh mạng và tội phạm công nghệ cao (Điều 285-290 BLHS)' },
];

let fallbackMessageIdCounter = 0;

function createMessageId() {
  const randomId = globalThis.crypto?.randomUUID?.();
  return `bot-${randomId || `${Date.now()}-${++fallbackMessageIdCounter}`}`;
}

const SAMPLE_QUESTIONS = [
  {
    title: 'Xử phạt theo quy định hiện hành',
    tag: 'Nghị định 174/2026',
    text: 'Theo Nghị định 174/2026/NĐ-CP, tổ chức chia sẻ thông tin sai sự thật gây hoang mang dư luận trên mạng xã hội bị xử lý thế nào?'
  },
  {
    title: 'Độ tuổi vị thành niên (15 tuổi)',
    tag: 'Luật XLVPHC & NĐ 15/2020',
    text: 'Theo quy định có hiệu lực đến hết ngày 30/06/2026, một học sinh 15 tuổi đăng thông tin sai sự thật trên mạng xã hội có bị phạt tiền theo Nghị định 15/2020/NĐ-CP không?'
  },
  {
    title: 'Bảo vệ dữ liệu cá nhân',
    tag: 'Nghị định 13/2023 & Luật 91/2025',
    text: 'Theo Nghị định 13/2023/NĐ-CP và Luật Bảo vệ dữ liệu cá nhân, quyền của chủ thể dữ liệu và nghĩa vụ khi xử lý dữ liệu cá nhân nhạy cảm là gì?'
  },
  {
    title: 'Quy định lịch sử Điều 106',
    tag: 'NĐ 15/2020 đến 30/06/2026',
    text: 'Theo Điều 106 Nghị định 15/2020/NĐ-CP, có hiệu lực đến hết ngày 30/06/2026, người chơi game online lợi dụng trò chơi điện tử để thực hiện hành vi vi phạm pháp luật bị phạt bao nhiêu?'
  },
  {
    title: 'Văn bản không có trong kho',
    tag: 'Kiểm tra văn bản',
    text: 'Theo Nghị định 9999/2025/NĐ-CP thì hành vi bình luận xúc phạm người khác trên Facebook bị phạt bao nhiêu tiền?'
  },
  {
    title: 'An ninh mạng & Hành vi nghiêm cấm',
    tag: 'Điều 8 Luật An ninh mạng 2018',
    text: 'Theo Điều 8 Luật An ninh mạng 2018, những hành vi nào bị nghiêm cấm trên không gian mạng?'
  }
];

// ============================================================================
// MAIN APP: KIẾN TRÚC 3 SHELL LEXIT (PUBLIC LANDING / DARK AI WORKSPACE / LIGHT PROFILE)
// ============================================================================
function createBlankConversation() {
  return {
    id: `conv-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    title: 'Cuộc trò chuyện mới',
    pinned: false,
    updatedAt: Date.now(),
    messages: [],
  };
}

function getConversationSignature(conv) {
  if (!conv) return '';
  return `${conv.id}|${conv.title || ''}|${Boolean(conv.pinned)}|${conv.messages?.length || 0}|${conv.updatedAt || 0}`;
}

function App() {
  const [sidebarOpen, setSidebarOpen] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth > 768 : true
  );

  // Toàn bộ định tuyến ứng dụng 3 Shell (/home, /auth/*, /assistant/*, /profile/*)
  const [appRoute, setAppRoute] = useState(() =>
    parseAppRoute(window.location.pathname, window.location.search)
  );

  const navigateTo = useCallback((targetPath, { replace = false } = {}) => {
    const rawTarget = String(targetPath || '/home');
    const url = new URL(rawTarget, window.location.origin);
    const fullTarget = `${url.pathname}${url.search}`;
    const currentFull = `${window.location.pathname}${window.location.search}`;
    if (fullTarget !== currentFull) {
      if (replace) {
        window.history.replaceState({}, '', fullTarget);
      } else {
        window.history.pushState({}, '', fullTarget);
      }
    }
    setAppRoute(parseAppRoute(url.pathname, url.search));
    if (typeof window !== 'undefined' && window.innerWidth <= 768) {
      setSidebarOpen(false);
    }
  }, []);

  // Chuẩn hóa URL "/" -> "/home" và đồng bộ nút Back/Forward của trình duyệt
  useEffect(() => {
    if (window.location.pathname === '/' || window.location.pathname === '') {
      window.history.replaceState({}, '', '/home');
    }
    const onPopState = () => {
      setAppRoute(parseAppRoute(window.location.pathname, window.location.search));
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  // Đặt data-theme phù hợp cho từng shell (Light cho /profile/*, Dark cho /home, /auth/*, /assistant/*)
  useEffect(() => {
    const isLightShell = appRoute.shell === 'profile';
    document.documentElement.setAttribute('data-theme', isLightShell ? 'light' : 'dark');
  }, [appRoute.shell]);

  // Quản lý danh sách cuộc trò chuyện (đồng bộ PostgreSQL + bộ nhớ đệm localStorage)
  const [conversations, setConversations] = useState(() => {
    try {
      const saved = localStorage.getItem('lexit_conversations_v2');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) {
          return parsed.map((c) => ({
            ...c,
            messages: Array.isArray(c.messages)
              ? c.messages.map((m) => (m && m.streaming ? { ...m, streaming: false } : m))
              : [],
          }));
        }
      }
    } catch {
      // ignore
    }
    return [createBlankConversation()];
  });

  const [activeConvId, setActiveConvId] = useState(() => conversations[0]?.id || 'conv-default');
  const [input, setInput] = useState('');
  const [showSymbolicPanel, setShowSymbolicPanel] = useState(false);
  const [isGraphFullscreen, setIsGraphFullscreen] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [currentSymbolicData, setCurrentSymbolicData] = useState(null);
  const [copiedMsgIdx, setCopiedMsgIdx] = useState(null);
  const [responseLanguage, setResponseLanguage] = useState('vi');
  const [messageFeedback, setMessageFeedback] = useState({});
  const composerWordCount = useMemo(() => countComposerWords(input), [input]);

  // Bằng chứng Ảnh chụp màn hình / PDF đính kèm (OCR & Vision Evidence)
  const [evidenceAttachment, setEvidenceAttachment] = useState(null);
  const [isUploadingEvidence, setIsUploadingEvidence] = useState(false);
  const evidenceInputRef = useRef(null);

  // Tài khoản & Bộ công cụ LegalTech
  const [userToken, setUserToken] = useState(() => readStoredAuth().token);
  const [currentUser, setCurrentUser] = useState(() => readStoredAuth().user);
  const [showComplianceModal, setShowComplianceModal] = useState(false);
  const [showDraftingModal, setShowDraftingModal] = useState(false);
  const [articleDetailTarget, setArticleDetailTarget] = useState(null);

  // Tìm kiếm / Ghim / Đổi tên lịch sử & Lọc chủ đề + Giọng nói (Mic / TTS)
  const [historySearch, setHistorySearch] = useState('');
  const [renamingConvId, setRenamingConvId] = useState(null);
  const [renameDraft, setRenameDraft] = useState('');
  const [selectedTopicFilter, setSelectedTopicFilter] = useState('ALL');
  const [isListening, setIsListening] = useState(false);
  const [voiceNotice, setVoiceNotice] = useState('');
  const [speakingMsgIdx, setSpeakingMsgIdx] = useState(null);
  const recognitionRef = useRef(null);
  const voiceNoticeTimerRef = useRef(null);
  const speechSupported = useMemo(
    () => Boolean(getSpeechRecognitionConstructor()),
    []
  );

  const showVoiceNotice = useCallback((msg) => {
    if (voiceNoticeTimerRef.current) {
      window.clearTimeout(voiceNoticeTimerRef.current);
      voiceNoticeTimerRef.current = null;
    }
    setVoiceNotice(msg);
    if (msg) {
      voiceNoticeTimerRef.current = window.setTimeout(() => {
        setVoiceNotice('');
        voiceNoticeTimerRef.current = null;
      }, 4500);
    }
  }, []);

  const chatEndRef = useRef(null);
  const scrollViewportRef = useRef(null);
  const isNearBottomRef = useRef(true);
  const textareaRef = useRef(null);
  const abortControllerRef = useRef(null);
  const syncedSignaturesRef = useRef(new Map());

  const activeConversation = useMemo(
    () => conversations.find((c) => c.id === activeConvId) || conversations[0],
    [conversations, activeConvId]
  );
  const messages = activeConversation?.messages ?? EMPTY_MESSAGES;

  // Lưu bản sao dự phòng hội thoại vào localStorage
  useEffect(() => {
    try {
      localStorage.setItem('lexit_conversations_v2', JSON.stringify(conversations));
    } catch {
      // ignore
    }
  }, [conversations]);

  const persistConversationToBackend = useCallback(
    (conv, tokenOverride) => {
      const token = tokenOverride || userToken;
      if (!token || !conv?.id || !(conv.messages?.length > 0)) return;
      if (conv.messages.some((m) => m?.streaming)) return;
      const sig = getConversationSignature(conv);
      if (syncedSignaturesRef.current.get(conv.id) === sig) return;
      syncedSignaturesRef.current.set(conv.id, sig);
      axios
        .put(
          `${API_BASE_URL}/conversations/${encodeURIComponent(conv.id)}`,
          {
            id: conv.id,
            title: conv.title || 'Cuộc trò chuyện mới',
            pinned: Boolean(conv.pinned),
            messages: conv.messages,
            updatedAt: conv.updatedAt || Date.now(),
          },
          { headers: { ...API_HEADERS, 'X-User-Token': token } }
        )
        .catch(() => {
          syncedSignaturesRef.current.delete(conv.id);
        });
    },
    [userToken]
  );

  // Tự động đồng bộ hội thoại đang mở về PostgreSQL khi AI trả lời xong
  useEffect(() => {
    if (!userToken || isLoading || !activeConversation) return;
    if ((activeConversation.messages?.length || 0) === 0) return;
    persistConversationToBackend(activeConversation, userToken);
  }, [userToken, isLoading, activeConversation, persistConversationToBackend]);

  // Xác thực lại phiên đăng nhập & tải lịch sử hội thoại thật từ PostgreSQL
  useEffect(() => {
    if (!userToken) return undefined;
    let cancelled = false;
    const headers = { ...API_HEADERS, 'X-User-Token': userToken };

    axios
      .get(`${API_BASE_URL}/auth/me`, { headers })
      .then((res) => {
        if (!cancelled && res.data?.user) {
          setCurrentUser(res.data.user);
          let persistedInLocal = true;
          try {
            persistedInLocal = Boolean(localStorage.getItem('lexit_user_token_v1'));
          } catch {
            persistedInLocal = true;
          }
          persistStoredAuth({
            user: res.data.user,
            token: userToken,
            rememberMe: persistedInLocal,
          });
        }
      })
      .catch((err) => {
        if (!cancelled && err?.response?.status === 401) {
          setUserToken('');
          setCurrentUser(null);
          clearStoredAuth();
        }
      });

    axios
      .get(`${API_BASE_URL}/conversations`, { headers, params: { limit: 50 } })
      .then((res) => {
        if (cancelled) return;
        const serverItems = Array.isArray(res.data?.items) ? res.data.items : [];
        if (serverItems.length === 0) return;
        const normalized = serverItems.map((c) => {
          const cleanConv = {
            id: c.id,
            title: c.title || 'Cuộc trò chuyện mới',
            pinned: Boolean(c.pinned),
            updatedAt: c.updatedAt || Date.now(),
            messages: Array.isArray(c.messages)
              ? c.messages.map((m) => (m && m.streaming ? { ...m, streaming: false } : m))
              : [],
          };
          syncedSignaturesRef.current.set(cleanConv.id, getConversationSignature(cleanConv));
          return cleanConv;
        });

        setConversations((prev) => {
          const blankLocal = prev.find((c) => (c.messages?.length || 0) === 0);
          const fresh = blankLocal || createBlankConversation();
          const merged = [fresh, ...normalized.filter((c) => c.id !== fresh.id)];
          return merged;
        });
      })
      .catch(() => {
        // Giữ nguyên bộ nhớ đệm nếu backend tạm thời chưa kết nối
      });

    return () => {
      cancelled = true;
    };
  }, [userToken]);

  useEffect(() => {
    return () => {
      if (voiceNoticeTimerRef.current) {
        window.clearTimeout(voiceNoticeTimerRef.current);
      }
      try {
        recognitionRef.current?.stop?.();
        window.speechSynthesis?.cancel?.();
      } catch {
        // ignore
      }
    };
  }, []);

  const handleAuthSuccess = useCallback((userObj, tokenStr, rememberMe = true) => {
    setCurrentUser(userObj);
    setUserToken(tokenStr || '');
    persistStoredAuth({ user: userObj, token: tokenStr || '', rememberMe });
  }, []);

  const handleLogout = useCallback(() => {
    abortControllerRef.current?.abort();
    setUserToken('');
    setCurrentUser(null);
    clearStoredAuth();
    syncedSignaturesRef.current.clear();
    const fresh = createBlankConversation();
    setConversations([fresh]);
    setActiveConvId(fresh.id);
    setCurrentSymbolicData(null);
  }, []);

  const togglePinConversation = (e, id) => {
    e.stopPropagation();
    const target = conversations.find((c) => c.id === id);
    const nextConv = target ? { ...target, pinned: !target.pinned } : null;
    setConversations((prev) =>
      prev.map((c) => (c.id === id ? { ...c, pinned: !c.pinned } : c))
    );
    if (nextConv) {
      persistConversationToBackend(nextConv);
    }
  };

  const startRenameConversation = (e, conv) => {
    e.stopPropagation();
    setRenamingConvId(conv.id);
    setRenameDraft(conv.title || '');
  };

  const commitRenameConversation = (id) => {
    const trimmed = renameDraft.trim();
    if (trimmed) {
      const target = conversations.find((c) => c.id === id);
      const nextConv = target ? { ...target, title: trimmed } : null;
      setConversations((prev) =>
        prev.map((c) => (c.id === id ? { ...c, title: trimmed } : c))
      );
      if (nextConv) {
        persistConversationToBackend(nextConv);
      }
    }
    setRenamingConvId(null);
    setRenameDraft('');
  };

  const selectConversationById = useCallback(
    (convId) => {
      if (convId !== activeConvId) {
        abortControllerRef.current?.abort();
        setIsLoading(false);
      }
      setActiveConvId(convId);
      const found = conversations.find((c) => c.id === convId);
      const lastSym = found?.messages
        ?.slice()
        .reverse()
        .find((m) => m.symbolicData)?.symbolicData;
      setCurrentSymbolicData(lastSym || null);
      if (typeof window !== 'undefined' && window.innerWidth <= 768) {
        setSidebarOpen(false);
      }
    },
    [activeConvId, conversations]
  );

  const toggleVoiceInput = () => {
    const SpeechRecognitionCtor = getSpeechRecognitionConstructor();
    if (!SpeechRecognitionCtor) {
      showVoiceNotice(formatSpeechErrorMessage('unsupported'));
      return;
    }
    if (isListening) {
      recognitionRef.current?.stop?.();
      setIsListening(false);
      return;
    }
    showVoiceNotice('');
    try {
      const recognition = new SpeechRecognitionCtor();
      recognition.lang = 'vi-VN';
      recognition.interimResults = false;
      recognition.maxAlternatives = 1;
      recognition.onresult = (event) => {
        const transcript = event.results?.[0]?.[0]?.transcript || '';
        if (transcript.trim()) {
          setInput((prev) => (prev ? `${prev} ${transcript.trim()}` : transcript.trim()));
        }
      };
      recognition.onerror = (event) => {
        setIsListening(false);
        const msg = formatSpeechErrorMessage(event?.error);
        if (msg) showVoiceNotice(msg);
      };
      recognition.onend = () => setIsListening(false);
      recognitionRef.current = recognition;
      setIsListening(true);
      recognition.start();
    } catch {
      setIsListening(false);
      showVoiceNotice(formatSpeechErrorMessage('service-not-allowed'));
    }
  };

  const toggleReadAloud = (idx, rawText) => {
    if (!window.speechSynthesis) return;
    if (speakingMsgIdx === idx) {
      window.speechSynthesis.cancel();
      setSpeakingMsgIdx(null);
      return;
    }
    window.speechSynthesis.cancel();
    const plainText = String(rawText || '')
      .replace(/[#*`>_~|]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 1500);
    if (!plainText) return;
    const utter = new SpeechSynthesisUtterance(plainText);
    utter.lang = 'vi-VN';
    utter.rate = 1.02;
    utter.onend = () => setSpeakingMsgIdx(null);
    utter.onerror = () => setSpeakingMsgIdx(null);
    setSpeakingMsgIdx(idx);
    window.speechSynthesis.speak(utter);
  };

  useEffect(() => {
    if (isNearBottomRef.current) {
      chatEndRef.current?.scrollIntoView({ behavior: isLoading ? 'auto' : 'smooth' });
    }
  }, [messages, isLoading]);

  const handleViewportScroll = useCallback((e) => {
    const el = e.currentTarget;
    isNearBottomRef.current = el.scrollHeight - el.scrollTop - el.clientHeight < 120;
  }, []);

  // Tự động co giãn chiều cao ô nhập giống ChatGPT
  useEffect(() => {
    if (textareaRef.current) {
      textareaRef.current.style.height = '24px';
      textareaRef.current.style.height = `${Math.min(textareaRef.current.scrollHeight, 160)}px`;
    }
  }, [input]);

  // Tạo cuộc trò chuyện mới
  const createNewChat = useCallback(() => {
    abortControllerRef.current?.abort();
    setIsLoading(false);
    const existingBlank = conversations.find((c) => (c.messages?.length || 0) === 0);
    if (existingBlank) {
      setActiveConvId(existingBlank.id);
      setCurrentSymbolicData(null);
      setInput('');
      return;
    }
    const newConv = createBlankConversation();
    setConversations((prev) => [newConv, ...prev]);
    setActiveConvId(newConv.id);
    setCurrentSymbolicData(null);
    setInput('');
  }, [conversations]);

  const deleteConversation = useCallback(
    (e, id) => {
      e?.stopPropagation?.();
      if (id === activeConvId) {
        abortControllerRef.current?.abort();
        setIsLoading(false);
      }
      syncedSignaturesRef.current.delete(id);
      if (userToken) {
        axios
          .delete(`${API_BASE_URL}/conversations/${encodeURIComponent(id)}`, {
            headers: { ...API_HEADERS, 'X-User-Token': userToken },
          })
          .catch(() => {
            // ignore network errors on delete
          });
      }
      setConversations((prev) => {
        const remaining = prev.filter((c) => c.id !== id);
        if (remaining.length === 0) {
          const fallback = createBlankConversation();
          setActiveConvId(fallback.id);
          return [fallback];
        }
        if (id === activeConvId) {
          setActiveConvId(remaining[0].id);
        }
        return remaining;
      });
    },
    [activeConvId, userToken]
  );

  // Vũ khí 1: Xử lý tải lên ảnh chụp màn hình / PDF bằng chứng để OCR tự động
  const handleEvidenceUpload = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    e.target.value = '';
    if (file.size > 10 * 1024 * 1024) {
      setEvidenceAttachment({
        filename: file.name,
        char_count: 0,
        word_count: 0,
        extracted_text: '',
        is_valid_evidence: false,
        rejection_reason: 'Tệp vượt giới hạn 10 MB.',
      });
      return;
    }
    setIsUploadingEvidence(true);

    const reader = new FileReader();
    reader.onload = async () => {
      try {
        const base64Part = extractBase64FromDataUrl(reader.result);
        const res = await axios.post(`${API_BASE_URL}/analyze-evidence`, {
          filename: file.name,
          content_base64: base64Part,
        }, { headers: API_HEADERS });
        setEvidenceAttachment(res.data);
      } catch (err) {
        console.error('Lỗi phân tích bằng chứng:', err);
        setEvidenceAttachment({
          filename: file.name,
          char_count: 0,
          word_count: 0,
          extracted_text: '',
          is_valid_evidence: false,
          rejection_reason: 'Không thể trích xuất văn bản hợp lệ từ tệp đính kèm.',
        });
      } finally {
        setIsUploadingEvidence(false);
      }
    };
    reader.onerror = () => {
      setIsUploadingEvidence(false);
      setEvidenceAttachment({
        filename: file.name,
        char_count: 0,
        word_count: 0,
        extracted_text: '',
        is_valid_evidence: false,
        rejection_reason: 'Không đọc được tệp từ thiết bị. Vui lòng thử lại hoặc chọn tệp khác.',
      });
    };
    reader.readAsDataURL(file);
  };

  // Gửi câu hỏi với luồng Streaming thời gian thực
  const sendMessage = async (questionText, options = {}) => {
    const startNewConversation = Boolean(options?.startNewConversation);
    const hasExplicitQuestion = typeof questionText === 'string' && questionText.trim().length > 0;
    const rawTyped = (hasExplicitQuestion ? questionText : input).trim();
    if (!canSubmitMessage({ rawTyped, evidenceAttachment, isLoading, hasExplicitQuestion })) return;

    const {
      textToSend,
      asOfDateToSend,
      displayUserText,
      shouldClearInput,
      shouldClearEvidence,
    } = buildChatSubmissionPayload({
      rawTyped,
      evidenceAttachment,
      selectedTopicFilter,
      topicFilters: TOPIC_FILTERS,
      asOfDate: '',
      hasExplicitQuestion,
    });

    abortControllerRef.current?.abort();
    const controller = new AbortController();
    abortControllerRef.current = controller;
    isNearBottomRef.current = true;

    let targetConvId = activeConvId;
    let baseMessages = messages;
    let baseTitle = activeConversation.title;
    let freshConversation = null;
    if (startNewConversation && messages.length > 0) {
      freshConversation = createBlankConversation();
      targetConvId = freshConversation.id;
      baseMessages = [];
      baseTitle = freshConversation.title;
    }

    const historyPayload = baseMessages
      .filter((m) => !m.streaming && m.text && !String(m.text).startsWith('⚠️'))
      .slice(-4)
      .map((m) => ({
        role: m.role === 'user' ? 'user' : 'assistant',
        text: String(m.text || '').slice(0, 1800),
      }));

    const userMessage = { id: createMessageId(), role: 'user', text: displayUserText };
    const safeTitleSource = redactPiiForTitle(displayUserText) || 'Tư vấn pháp luật CNTT';
    const updatedTitle =
      baseMessages.length === 0
        ? safeTitleSource.slice(0, 38) + (safeTitleSource.length > 38 ? '…' : '')
        : baseTitle;

    const botMsgId = createMessageId();
    const initialBotMessage = {
      id: botMsgId,
      role: 'bot',
      text: '',
      naiveText: null,
      symbolicData: null,
      streaming: true,
    };

    if (freshConversation) {
      setConversations((prev) => [
        {
          ...freshConversation,
          title: updatedTitle,
          updatedAt: Date.now(),
          messages: [userMessage, initialBotMessage],
        },
        ...prev,
      ]);
      setActiveConvId(targetConvId);
    } else {
      setConversations((prev) =>
        prev.map((c) =>
          c.id === targetConvId
            ? {
                ...c,
                title: updatedTitle,
                updatedAt: Date.now(),
                messages: [...c.messages, userMessage, initialBotMessage],
              }
            : c
        )
      );
    }

    if (shouldClearInput) setInput('');
    if (shouldClearEvidence) setEvidenceAttachment(null);
    setIsLoading(true);

    try {
      const res = await fetch(`${API_BASE_URL}/chat/stream`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...API_HEADERS },
        signal: controller.signal,
        body: JSON.stringify({
          question: textToSend,
          as_of_date: asOfDateToSend,
          comparison_mode: false,
          history: historyPayload,
          response_language: responseLanguage,
        }),
      });

      if (!res.ok || !res.body) {
        let detailMsg = '';
        try {
          const errPayload = await res.json();
          if (typeof errPayload?.detail === 'string') {
            detailMsg = errPayload.detail;
          } else if (Array.isArray(errPayload?.detail)) {
            detailMsg = errPayload.detail.map((d) => d.msg || JSON.stringify(d)).join('; ');
          }
        } catch {
          // ignore non-JSON error body
        }
        const httpErr = new Error(detailMsg || `HTTP ${res.status}`);
        httpErr.status = res.status;
        httpErr.detail = detailMsg;
        throw httpErr;
      }

      const reader = res.body.getReader();
      const decoder = new TextDecoder('utf-8');
      let buffer = '';
      let accumulatedText = '';

      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split('\n');
        buffer = lines.pop() || '';

        for (const rawLine of lines) {
          const line = rawLine.trim();
          if (!line) continue;
          let evt;
          try {
            evt = JSON.parse(line);
          } catch {
            continue;
          }

          if (evt.type === 'meta') {
            const latestSymbolic = buildSymbolicState(evt);
            setCurrentSymbolicData(latestSymbolic);
            setConversations((prev) =>
              prev.map((c) =>
                c.id === targetConvId
                  ? {
                      ...c,
                      messages: c.messages.map((m) =>
                        m.id === botMsgId
                          ? {
                              ...m,
                              symbolicData: latestSymbolic,
                              suggestedFollowups: evt.suggested_followups || m.suggestedFollowups || [],
                            }
                          : m
                      ),
                    }
                  : c
              )
            );
          } else if (evt.type === 'reset') {
            accumulatedText = '';
            setConversations((prev) =>
              prev.map((c) =>
                c.id === targetConvId
                  ? {
                      ...c,
                      messages: c.messages.map((m) =>
                        m.id === botMsgId ? { ...m, text: '' } : m
                      ),
                    }
                  : c
              )
            );
          } else if (evt.type === 'token') {
            accumulatedText += evt.content || '';
            const snapshot = accumulatedText;
            setConversations((prev) =>
              prev.map((c) =>
                c.id === targetConvId
                  ? {
                      ...c,
                      messages: c.messages.map((m) =>
                        m.id === botMsgId ? { ...m, text: snapshot } : m
                      ),
                    }
                  : c
              )
            );
          } else if (evt.type === 'done') {
            const finalText = evt.answer || accumulatedText;
            setConversations((prev) =>
              prev.map((c) =>
                c.id === targetConvId
                  ? {
                      ...c,
                      updatedAt: Date.now(),
                      messages: c.messages.map((m) =>
                        m.id === botMsgId
                          ? {
                              ...m,
                              text: finalText,
                              naiveText: evt.naive_answer,
                              suggestedFollowups: evt.suggested_followups || m.suggestedFollowups || [],
                              streaming: false,
                            }
                          : m
                      ),
                    }
                  : c
              )
            );
          }
        }
      }

      if (buffer.trim()) {
        try {
          const evt = JSON.parse(buffer.trim());
          if (evt.type === 'token') {
            accumulatedText += evt.content || '';
            const snapshot = accumulatedText;
            setConversations((prev) =>
              prev.map((c) =>
                c.id === targetConvId
                  ? {
                      ...c,
                      messages: c.messages.map((m) =>
                        m.id === botMsgId ? { ...m, text: snapshot } : m
                      ),
                    }
                  : c
              )
            );
          } else if (evt.type === 'done') {
            const finalText = evt.answer || accumulatedText;
            setConversations((prev) =>
              prev.map((c) =>
                c.id === targetConvId
                  ? {
                      ...c,
                      updatedAt: Date.now(),
                      messages: c.messages.map((m) =>
                        m.id === botMsgId
                          ? {
                              ...m,
                              text: finalText,
                              naiveText: evt.naive_answer,
                              suggestedFollowups: evt.suggested_followups || m.suggestedFollowups || [],
                              streaming: false,
                            }
                          : m
                      ),
                    }
                  : c
              )
            );
          }
        } catch {
          // ignore trailing incomplete JSON
        }
      }
    } catch (error) {
      if (error?.name === 'AbortError') return;
      console.error('Lỗi gọi API:', error);
      let recovered = false;
      if (error?.status !== 401 && error?.status !== 413 && error?.status !== 429) {
        try {
          const fallbackRes = await fetch(`${API_BASE_URL}/chat`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', ...API_HEADERS },
            signal: controller.signal,
            body: JSON.stringify({
              question: textToSend,
              as_of_date: asOfDateToSend,
              comparison_mode: false,
              history: historyPayload,
              response_language: responseLanguage,
            }),
          });
          if (fallbackRes.ok) {
            const data = await fallbackRes.json();
            const latestSymbolic = buildSymbolicState(data);
            setCurrentSymbolicData(latestSymbolic);
            setConversations((prev) =>
              prev.map((c) =>
                c.id === targetConvId
                  ? {
                      ...c,
                      updatedAt: Date.now(),
                      messages: c.messages.map((m) =>
                        m.id === botMsgId
                          ? {
                              ...m,
                              text: data.answer || '',
                              naiveText: data.naive_answer,
                              symbolicData: latestSymbolic,
                              suggestedFollowups: data.suggested_followups || [],
                              streaming: false,
                            }
                          : m
                      ),
                    }
                  : c
              )
            );
            recovered = true;
          }
        } catch {
          // fallback also failed
        }
      }
      if (!recovered) {
        const errText = error?.status
          ? `⚠️ **Yêu cầu không thành công (HTTP ${error.status}):** ${error.detail || 'Máy chủ từ chối yêu cầu hoặc quá tải tạm thời. Vui lòng thử lại.'}`
          : `⚠️ **Không thể kết nối tới máy chủ Backend (\`${API_BASE_URL}\`).**\n\nHãy đảm bảo máy chủ đang chạy \`python main.py\` trong thư mục \`backend/\` và PostgreSQL Docker (\`law_postgres_graph\`) đang bật.`;
        setConversations((prev) =>
          prev.map((c) =>
            c.id === targetConvId
              ? {
                  ...c,
                  messages: c.messages.map((m) =>
                    m.id === botMsgId ? { ...m, text: errText, streaming: false } : m
                  ),
                }
              : c
          )
        );
      }
    } finally {
      setIsLoading(false);
      setConversations((prev) =>
        prev.map((c) =>
          c.id === targetConvId
            ? {
                ...c,
                messages: c.messages.map((m) =>
                  m.id === botMsgId && m.streaming ? { ...m, streaming: false } : m
                ),
              }
            : c
        )
      );
    }
  };

  const handleKeyDown = (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      sendMessage();
    }
  };

  const copyMessage = (idx, text) => {
    safeCopyToClipboard(text);
    setCopiedMsgIdx(idx);
    setTimeout(() => setCopiedMsgIdx(null), 1800);
  };

  const activeSymbolic =
    currentSymbolicData ||
    messages
      .slice()
      .reverse()
      .find((m) => m.symbolicData)?.symbolicData;

  const openArticleDetail = useCallback(
    (payload) => {
      if (!payload?.docCode || !payload?.articleNumber) return;
      setArticleDetailTarget({
        docCode: payload.docCode,
        articleNumber: String(payload.articleNumber),
        asOf: payload.asOf || payload.asOfDate || resolveArticleDrawerAsOf(activeSymbolic, ''),
      });
    },
    [activeSymbolic]
  );

  const askInWorkspaceChat = (promptText) => {
    if (appRoute.shell !== 'workspace' || appRoute.page !== 'chat') {
      navigateTo('/assistant/lexit/new');
    }
    sendMessage(promptText, { startNewConversation: true });
  };

  // ====================================================================
  // SHELL 1: PUBLIC DARK MARKETING LANDING (/home)
  // ====================================================================
  if (appRoute.shell === 'home') {
    return (
      <div className="lx-home-shell-wrap dark-theme">
        <Suspense fallback={<ShellSuspenseFallback />}>
          <HomePage
            apiBaseUrl={API_BASE_URL}
            apiHeaders={API_HEADERS}
            currentUser={currentUser}
            onNavigate={navigateTo}
            onLogout={() => {
              handleLogout();
              navigateTo('/home');
            }}
          />
        </Suspense>
      </div>
    );
  }

  // ====================================================================
  // AUTH SHELL (/auth/login, /auth/register) & PROTECTED ROUTE GUARD
  // ====================================================================
  if (appRoute.shell === 'auth' || (isProtectedShell(appRoute.shell) && !currentUser)) {
    const isGuardRedirect = appRoute.shell !== 'auth';
    const authMode = isGuardRedirect ? 'login' : appRoute.page;
    const redirectDestination = sanitizeNextPath(
      isGuardRedirect ? appRoute.path : appRoute.next || '/assistant/lexit/new'
    );

    return (
      <Suspense fallback={<ShellSuspenseFallback />}>
        <AuthPage
          mode={authMode}
          onChangeMode={(nextMode) => {
            const targetAuthPath =
              nextMode === 'register'
                ? `/auth/register?next=${encodeURIComponent(redirectDestination)}`
                : buildLoginRedirectPath(redirectDestination);
            navigateTo(targetAuthPath);
          }}
          onClose={() => navigateTo('/home')}
          onAuthComplete={() => navigateTo(redirectDestination, { replace: true })}
          apiBaseUrl={API_BASE_URL}
          apiHeaders={API_HEADERS}
          currentUser={currentUser}
          onAuthSuccess={handleAuthSuccess}
          onLogout={() => {
            handleLogout();
            navigateTo('/home');
          }}
        />
      </Suspense>
    );
  }

  // ====================================================================
  // SHELL 3: CRISP LIGHT-MODE ACCOUNT & SETTINGS SHELL (/profile/*)
  // ====================================================================
  if (appRoute.shell === 'profile') {
    return (
      <Suspense fallback={<ShellSuspenseFallback light />}>
        <ProfileLayout
          key={`${appRoute.page}-${currentUser?.id || 'user'}`}
          activeTab={appRoute.page}
          currentUser={currentUser}
          userToken={userToken}
          apiBaseUrl={API_BASE_URL}
          apiHeaders={API_HEADERS}
          conversations={conversations}
          onNavigate={navigateTo}
          onAuthSuccess={handleAuthSuccess}
          onLogout={() => {
            handleLogout();
            navigateTo('/home');
          }}
          onSelectConversation={selectConversationById}
          onDeleteConversation={deleteConversation}
          onNewChat={createNewChat}
        />
      </Suspense>
    );
  }

  // ====================================================================
  // SHELL 2: FULL-HEIGHT DARK AI WORKSPACE (/assistant/*)
  // ====================================================================
  return (
    <div className="lx-ws-root chatgpt-app dark-theme">
      <AuthWireframeBackdrop />

      {/* Lớp phủ mờ đóng sidebar khi bấm ra ngoài trên thiết bị di động */}
      {sidebarOpen && (
        <div
          className="sidebar-mobile-backdrop"
          onClick={() => setSidebarOpen(false)}
          aria-hidden="true"
        />
      )}

      {/* 1. LEFT DARK WORKSPACE SIDEBAR */}
      <Suspense fallback={null}>
        <WorkspaceSidebar
          sidebarOpen={sidebarOpen}
          onCloseSidebar={() => setSidebarOpen(false)}
          activePage={appRoute.page}
          currentUser={currentUser}
          conversations={conversations}
          activeConvId={activeConvId}
          historySearch={historySearch}
          onHistorySearchChange={setHistorySearch}
          renamingConvId={renamingConvId}
          renameDraft={renameDraft}
          onRenameDraftChange={setRenameDraft}
          onStartRename={startRenameConversation}
          onCommitRename={commitRenameConversation}
          onCancelRename={() => {
            setRenamingConvId(null);
            setRenameDraft('');
          }}
          onSelectConversation={selectConversationById}
          onTogglePin={togglePinConversation}
          onDeleteConversation={deleteConversation}
          onNewChat={createNewChat}
          onNavigate={navigateTo}
          onOpenDrafting={() => setShowDraftingModal(true)}
          onOpenCompliance={() => setShowComplianceModal(true)}
          onLogout={() => {
            handleLogout();
            navigateTo('/home');
          }}
        />
      </Suspense>

      {/* 2. MAIN WORKSPACE STAGE */}
      <div className="lx-ws-stage">
        {!sidebarOpen && (
          <button
            type="button"
            className="lx-ws-floating-open-sidebar"
            onClick={() => setSidebarOpen(true)}
            title="Mở thanh bên"
            aria-label="Mở thanh bên điều hướng"
          >
            <PanelLeftOpen size={17} />
          </button>
        )}

        {appRoute.page === 'legal-document' ? (
          <Suspense fallback={<ShellSuspenseFallback />}>
            <LegalDocumentSearchPage
              apiBaseUrl={API_BASE_URL}
              apiHeaders={API_HEADERS}
              defaultAsOfDate="2026-11-19"
              onOpenArticleDetail={openArticleDetail}
              onAskAboutDocument={askInWorkspaceChat}
            />
          </Suspense>
        ) : appRoute.page === 'it-procedures' ? (
          <Suspense fallback={<ShellSuspenseFallback />}>
            <ITProceduresPage
              apiBaseUrl={API_BASE_URL}
              apiHeaders={API_HEADERS}
              defaultAsOfDate="2026-11-19"
              onOpenArticleDetail={openArticleDetail}
              onAskAboutProcedure={askInWorkspaceChat}
            />
          </Suspense>
        ) : appRoute.page === 'judgement' ? (
          <Suspense fallback={<ShellSuspenseFallback />}>
            <PrecedentSearchPage
              apiBaseUrl={API_BASE_URL}
              apiHeaders={API_HEADERS}
              defaultAsOfDate="2026-11-19"
              onOpenArticleDetail={openArticleDetail}
              onAskAboutPrecedent={askInWorkspaceChat}
            />
          </Suspense>
        ) : appRoute.page === 'legal-update' ? (
          <Suspense fallback={<ShellSuspenseFallback />}>
            <LegalUpdatePage
              apiBaseUrl={API_BASE_URL}
              apiHeaders={API_HEADERS}
              defaultAsOfDate="2026-11-19"
              onNavigate={navigateTo}
              onOpenArticleDetail={openArticleDetail}
              onAskAboutDocument={askInWorkspaceChat}
            />
          </Suspense>
        ) : (
          <div className="lx-ws-chat-wrap">
            {/* KHU VỰC HỎI ĐÁP AI TRUNG TÂM */}
            <main className="chatgpt-main lx-ws-chat-main">
              <header className="chatgpt-topbar lx-ws-chat-topbar">
                <div className="topbar-left" style={!sidebarOpen ? { paddingLeft: '2.75rem' } : undefined}>
                  <div className="model-selector-pill">
                    <Scale size={16} className="model-icon" />
                    <span className="model-name">LexIT Neuro-Symbolic</span>
                    <span className="model-version">2.2 Hybrid</span>
                  </div>
                </div>
              </header>

              {/* Nội dung cuộc trò chuyện hoặc Màn hình Chào mừng Dark LexIT */}
              <div
                ref={scrollViewportRef}
                className="chatgpt-scroll-viewport"
                onScroll={handleViewportScroll}
              >
                {messages.length === 0 ? (
                  <div className="chatgpt-welcome lx-ws-welcome">
                    <div className="welcome-badge-hero lx-ws-welcome-badge">
                      <Scale size={28} />
                    </div>
                    <h1 className="welcome-heading">
                      Chào {currentUser?.full_name?.split(' ').slice(-1)[0] || 'bạn'}! LexIT có thể giúp gì về Pháp luật CNTT hôm nay?
                    </h1>
                    <p className="lx-ws-welcome-sub">
                      Tra cứu nhanh quy định chuyên ngành, tính khung phạt theo chủ thể và mốc hiệu lực,
                      đối chiếu trích dẫn văn bản gốc và rà soát tài liệu chứng cứ.
                    </p>

                    <div className="starter-grid">
                      {SAMPLE_QUESTIONS.map((item, idx) => (
                        <button
                          key={idx}
                          type="button"
                          className="starter-card"
                          onClick={() => sendMessage(item.text)}
                        >
                          <div className="starter-card-top">
                            <span className="starter-card-title">{item.title}</span>
                            <span className="starter-card-tag">{item.tag}</span>
                          </div>
                          <p className="starter-card-desc">{item.text}</p>
                        </button>
                      ))}
                    </div>
                  </div>
                ) : (
                  <div className="chatgpt-thread">
                    {messages.map((msg, index) => {
                      if (msg.role === 'user') {
                        return (
                          <div key={msg.id || `user-${index}`} className="chatgpt-user-turn">
                            <div className="chatgpt-user-bubble">{msg.text}</div>
                          </div>
                        );
                      }

                      const srcCount = msg.symbolicData?.sources?.length || 0;

                      return (
                        <div key={msg.id || `bot-${index}`} className="chatgpt-bot-turn">
                          <div className="chatgpt-bot-avatar">
                            <Scale size={16} />
                          </div>
                          <div className="chatgpt-bot-content">
                            <div className="bot-author-line">
                              <span className="bot-author-name">LexIT Neuro-Symbolic</span>
                              <span className="bot-author-badge">Hybrid AI</span>
                            </div>

                            {msg.streaming && !msg.text ? (
                              <div
                                className="chatgpt-loading-box"
                                role="status"
                                aria-live="polite"
                                aria-busy="true"
                              >
                                <div className="loading-title">
                                  Đang tra cứu văn bản pháp luật và tổng hợp câu trả lời...
                                </div>
                                <div className="skeleton-lines" aria-hidden="true">
                                  <div className="skeleton-bar w-90" />
                                  <div className="skeleton-bar w-75" />
                                  <div className="skeleton-bar w-55" />
                                </div>
                              </div>
                            ) : (
                              <div className="markdown-prose">
                                <MarkdownContent>{cleanLegalMarkdown(msg.text)}</MarkdownContent>
                              </div>
                            )}

                            {msg.text && (
                              <div className="bot-message-actions">
                                <button
                                  type="button"
                                  className="msg-action-btn"
                                  onClick={() => copyMessage(index, msg.text)}
                                  title="Sao chép câu trả lời"
                                >
                                  {copiedMsgIdx === index ? <Check size={14} /> : <Copy size={14} />}
                                  <span>{copiedMsgIdx === index ? 'Đã chép' : 'Sao chép'}</span>
                                </button>

                                {msg.symbolicData && (
                                  <button
                                    type="button"
                                    className="msg-action-chip"
                                    onClick={() => {
                                      setCurrentSymbolicData(msg.symbolicData);
                                      setShowSymbolicPanel(true);
                                    }}
                                  >
                                    <BookOpen size={13} />
                                    <span>Văn bản liên quan ({srcCount})</span>
                                  </button>
                                )}

                                <button
                                  type="button"
                                  className={`msg-action-btn ${speakingMsgIdx === index ? 'active-tts' : ''}`}
                                  onClick={() => toggleReadAloud(index, msg.text)}
                                  title={speakingMsgIdx === index ? 'Dừng đọc giọng nói' : 'Nghe đọc câu trả lời (TTS)'}
                                  aria-label={speakingMsgIdx === index ? 'Dừng đọc câu trả lời' : 'Nghe đọc câu trả lời'}
                                >
                                  {speakingMsgIdx === index ? <VolumeX size={14} /> : <Volume2 size={14} />}
                                  <span>{speakingMsgIdx === index ? 'Dừng đọc' : 'Nghe đọc'}</span>
                                </button>

                                {!msg.streaming && (
                                  <div className="msg-feedback-group" role="group" aria-label="Đánh giá câu trả lời">
                                    <button
                                      type="button"
                                      className={`msg-action-btn msg-feedback-btn ${
                                        messageFeedback[msg.id || index] === 'up' ? 'active-up' : ''
                                      }`}
                                      onClick={() => {
                                        const fbKey = msg.id || index;
                                        setMessageFeedback((prev) => ({
                                          ...prev,
                                          [fbKey]: prev[fbKey] === 'up' ? null : 'up',
                                        }));
                                      }}
                                      aria-label="Câu trả lời hữu ích"
                                      aria-pressed={messageFeedback[msg.id || index] === 'up'}
                                      title="Câu trả lời hữu ích"
                                    >
                                      <ThumbsUp size={13} />
                                    </button>
                                    <button
                                      type="button"
                                      className={`msg-action-btn msg-feedback-btn ${
                                        messageFeedback[msg.id || index] === 'down' ? 'active-down' : ''
                                      }`}
                                      onClick={() => {
                                        const fbKey = msg.id || index;
                                        setMessageFeedback((prev) => ({
                                          ...prev,
                                          [fbKey]: prev[fbKey] === 'down' ? null : 'down',
                                        }));
                                      }}
                                      aria-label="Câu trả lời cần cải thiện"
                                      aria-pressed={messageFeedback[msg.id || index] === 'down'}
                                      title="Cần cải thiện"
                                    >
                                      <ThumbsDown size={13} />
                                    </button>
                                  </div>
                                )}
                              </div>
                            )}

                            {!msg.streaming && msg.suggestedFollowups?.length > 0 && (
                              <div className="followup-chips-container" aria-label="Câu hỏi gợi ý tiếp theo">
                                <span className="followup-label">Hỏi tiếp:</span>
                                <div className="followup-chips-list">
                                  {msg.suggestedFollowups.map((q, qIdx) => (
                                    <button
                                      key={qIdx}
                                      type="button"
                                      className="followup-chip-btn"
                                      onClick={() => sendMessage(q)}
                                      disabled={isLoading}
                                    >
                                      <span>{q}</span>
                                      <ChevronRight size={12} />
                                    </button>
                                  ))}
                                </div>
                              </div>
                            )}
                          </div>
                        </div>
                      );
                    })}

                    <div ref={chatEndRef} />
                  </div>
                )}
              </div>

              {/* Ô nhập câu hỏi nổi ở đáy phong cách Dark Navy Workspace */}
              <div className="chatgpt-composer-zone lx-ws-composer-zone">
                <input
                  id="lexit-evidence-file"
                  name="evidenceFile"
                  ref={evidenceInputRef}
                  type="file"
                  accept=".png,.jpg,.jpeg,.webp,.bmp,.pdf,.docx,.txt,.md"
                  className="sr-only"
                  aria-label="Chọn tệp bằng chứng để tải lên"
                  onChange={handleEvidenceUpload}
                />
                <form
                  className="chatgpt-composer-box lx-ws-composer-box"
                  onSubmit={(e) => {
                    e.preventDefault();
                    sendMessage();
                  }}
                >
                  {evidenceAttachment && (
                    <div
                      className={`evidence-attachment-banner ${
                        evidenceAttachment.is_valid_evidence === false ? 'invalid' : ''
                      }`}
                      role="status"
                      aria-live="polite"
                    >
                      <div className="evidence-banner-left">
                        <Paperclip size={14} className="evidence-icon" />
                        <div className="evidence-info">
                          <span className="evidence-name">
                            {evidenceAttachment.is_valid_evidence === false ? '⚠️ Ảnh/Tệp không hợp lệ: ' : 'Bằng chứng: '}
                            <b>{evidenceAttachment.filename}</b> ({evidenceAttachment.char_count} ký tự OCR)
                          </span>
                          <span className="evidence-preview">
                            {evidenceAttachment.is_valid_evidence === false
                              ? evidenceAttachment.rejection_reason || 'Không tìm thấy văn bản pháp lý hoặc hành vi vi phạm trong ảnh.'
                              : `${evidenceAttachment.extracted_text.slice(0, 140)}...`}
                          </span>
                        </div>
                      </div>
                      <button
                        type="button"
                        className="evidence-remove-btn"
                        onClick={() => setEvidenceAttachment(null)}
                        title="Gỡ bằng chứng đính kèm"
                        aria-label="Gỡ bằng chứng đính kèm"
                      >
                        <X size={14} />
                      </button>
                    </div>
                  )}

                  <div className="topic-filter-bar" role="group" aria-label="Lọc lĩnh vực pháp luật CNTT">
                    {TOPIC_FILTERS.map((t) => (
                      <button
                        key={t.id}
                        type="button"
                        className={`topic-filter-chip ${selectedTopicFilter === t.id ? 'active' : ''}`}
                        onClick={() => setSelectedTopicFilter(t.id)}
                        aria-pressed={selectedTopicFilter === t.id}
                      >
                        {t.label}
                      </button>
                    ))}
                  </div>

                  <textarea
                    id="lexit-chat-input"
                    name="chatQuestion"
                    ref={textareaRef}
                    rows={1}
                    value={input}
                    onChange={(e) => setInput(e.target.value)}
                    onKeyDown={handleKeyDown}
                    placeholder="Hỏi bất kỳ quy định, mức xử phạt, hoặc đính kèm ảnh chụp bằng chứng / PDF..."
                    aria-label="Nhập câu hỏi tư vấn pháp luật CNTT"
                    disabled={isLoading}
                    className="chatgpt-textarea"
                  />

                  {voiceNotice && (
                    <div className="voice-inline-notice" role="status" aria-live="polite">
                      <span>{voiceNotice}</span>
                      <button
                        type="button"
                        onClick={() => showVoiceNotice('')}
                        aria-label="Đóng thông báo giọng nói"
                      >
                        <X size={13} />
                      </button>
                    </div>
                  )}

                  <div className="composer-bottom-row">
                    <div className="composer-tags">
                      <button
                        type="button"
                        className={`composer-chip ${evidenceAttachment ? 'active' : ''}`}
                        onClick={() => evidenceInputRef.current?.click()}
                        disabled={isUploadingEvidence || isLoading}
                        title="Đính kèm ảnh chụp màn hình tin nhắn/bài đăng vi phạm hoặc hợp đồng PDF/DOCX để OCR tự động"
                      >
                        {isUploadingEvidence ? <Loader2 size={13} className="spin-icon" /> : <Paperclip size={13} />}
                        <span>
                          {isUploadingEvidence
                            ? 'Đang OCR bằng chứng...'
                            : evidenceAttachment
                              ? 'Đã đính kèm Bằng chứng'
                              : 'Đính kèm Bằng chứng (Ảnh/PDF)'}
                        </span>
                      </button>

                      <button
                        type="button"
                        className={`composer-chip ${responseLanguage === 'en' ? 'active' : ''}`}
                        onClick={() => setResponseLanguage((prev) => (prev === 'vi' ? 'en' : 'vi'))}
                        disabled={isLoading}
                        aria-pressed={responseLanguage === 'en'}
                        title="Chuyển đổi ngôn ngữ phản hồi pháp lý CNTT giữa Tiếng Việt và Tiếng Anh"
                      >
                        <Globe size={13} />
                        <span>{responseLanguage === 'en' ? 'Ngôn ngữ: English' : 'Ngôn ngữ: Tiếng Việt'}</span>
                      </button>
                    </div>

                    <div className="composer-right-controls">
                      <span
                        className={`composer-word-counter ${composerWordCount > 500 ? 'over-limit' : ''}`}
                        aria-live="polite"
                      >
                        {composerWordCount}/500 từ
                      </span>
                      {speechSupported && (
                        <button
                          type="button"
                          className={`voice-mic-btn ${isListening ? 'listening' : ''}`}
                          onClick={toggleVoiceInput}
                          disabled={isLoading}
                          title={isListening ? 'Dừng thu âm giọng nói' : 'Nhập câu hỏi bằng giọng nói tiếng Việt'}
                          aria-label={isListening ? 'Dừng thu âm giọng nói' : 'Nhập câu hỏi bằng giọng nói'}
                        >
                          {isListening ? <MicOff size={15} /> : <Mic size={15} />}
                        </button>
                      )}

                      <button
                        type="submit"
                        disabled={!canSubmitMessage({ rawTyped: input, evidenceAttachment, isLoading, hasExplicitQuestion: false })}
                        className="chatgpt-send-btn lx-ws-send-btn"
                        title={
                          evidenceAttachment?.is_valid_evidence === false
                            ? 'Tệp đính kèm không hợp lệ. Vui lòng gỡ tệp trước khi gửi câu hỏi.'
                            : 'Gửi câu hỏi (Enter)'
                        }
                        aria-label="Gửi câu hỏi"
                      >
                        {isLoading ? <Loader2 size={16} className="spin-icon" /> : <Send size={15} />}
                      </button>
                    </div>
                  </div>
                </form>
                <div className="legal-disclaimer">
                  Thông tin tra cứu tự động kèm trích dẫn văn bản gốc; không thay thế ý kiến tư vấn pháp lý chính thức.
                </div>
              </div>
            </main>

            {/* 3. NGĂN KÉO PHẢI: VĂN BẢN LIÊN QUAN */}
            {showSymbolicPanel && (
              <aside
                className={`symbolic-panel lx-ws-right-drawer ${isGraphFullscreen ? 'fullscreen-panel' : ''}`}
                aria-label="Bảng Văn bản liên quan"
              >
                <div className="panel-header">
                  <div className="panel-title-group">
                    <BookOpen size={18} className="panel-header-icon" />
                    <div>
                      <h3 className="panel-title">Văn bản liên quan</h3>
                      <span className="panel-sub">
                        Danh sách điều luật và tài liệu trích dẫn
                      </span>
                    </div>
                  </div>
                  <div className="panel-header-actions">
                    <button
                      type="button"
                      className="panel-close-btn"
                      onClick={() => setIsGraphFullscreen(!isGraphFullscreen)}
                      title={isGraphFullscreen ? 'Thu nhỏ' : 'Mở rộng toàn màn hình'}
                      aria-label={isGraphFullscreen ? 'Thu nhỏ bảng văn bản liên quan' : 'Mở rộng bảng văn bản liên quan toàn màn hình'}
                    >
                      {isGraphFullscreen ? <Minimize2 size={15} /> : <Maximize2 size={15} />}
                    </button>
                    <button
                      type="button"
                      className="panel-close-btn"
                      onClick={() => {
                        setIsGraphFullscreen(false);
                        setShowSymbolicPanel(false);
                      }}
                      title="Đóng bảng"
                      aria-label="Đóng bảng Văn bản liên quan"
                    >
                      <X size={16} />
                    </button>
                  </div>
                </div>

                <div className="panel-content">
                  <div className="sources-view">
                    <div className="card-box-title">
                      <BookOpen size={14} className="icon-primary" />
                      <span>Nguồn luật và án lệ đã truy xuất</span>
                    </div>
                    {activeSymbolic?.sources?.length > 0 ? (
                      activeSymbolic.sources.map((src, i) => (
                        <div key={i} className="source-card">
                          <div className="source-header">
                            <span className="source-title">{src.title}</span>
                            {src.page != null && <span className="source-page">Trang {src.page}</span>}
                          </div>
                          <div className="source-article">{src.article}</div>
                          {src.source_type === 'PRECEDENT' && (
                            <div className="source-effective-date">
                              Quyết định ngày {src.decision_date || 'không rõ'} • {formatPrecedentStatusLabel(src.status)}
                            </div>
                          )}
                          {(src.effective_from || src.effective_to) && (
                            <div className="source-effective-date">
                              Hiệu lực: {src.effective_from || 'không rõ'} đến {src.effective_to || 'chưa ghi nhận ngày kết thúc'}
                            </div>
                          )}
                          <p className="source-snippet">{src.snippet}</p>
                          <div className="source-card-actions">
                            {src.source_type !== 'PRECEDENT' && parseStatuteTarget(src) && (
                              <button
                                type="button"
                                className="source-detail-btn"
                                onClick={() => {
                                  const parsed = parseStatuteTarget(src);
                                  if (parsed) {
                                    openArticleDetail({
                                      ...parsed,
                                      asOf: resolveArticleDrawerAsOf(activeSymbolic, ''),
                                    });
                                  }
                                }}
                              >
                                <Eye size={13} />
                                <span>Xem toàn văn &amp; Lược đồ hiệu lực</span>
                              </button>
                            )}
                            {src.source_url && (
                              <a className="source-official-link" href={src.source_url} target="_blank" rel="noreferrer">
                                Mở nguồn chính thức
                              </a>
                            )}
                          </div>
                        </div>
                      ))
                    ) : (
                      <div className="empty-state">
                        <BookOpen size={28} className="empty-icon" />
                        <p>Chưa có đoạn trích dẫn cho câu hỏi hiện tại.</p>
                      </div>
                    )}
                  </div>
                </div>
              </aside>
            )}
          </div>
        )}
      </div>

      {/* Modals & Drawers dùng chung trong không gian làm việc */}
      {showComplianceModal && (
        <Suspense fallback={null}>
          <ComplianceReviewModal
            isOpen={showComplianceModal}
            onClose={() => setShowComplianceModal(false)}
            apiBaseUrl={API_BASE_URL}
            apiHeaders={API_HEADERS}
            userToken={userToken}
            defaultAsOfDate=""
            onSendResultToChat={askInWorkspaceChat}
          />
        </Suspense>
      )}

      {showDraftingModal && (
        <Suspense fallback={null}>
          <LegalDraftingModal
            isOpen={showDraftingModal}
            onClose={() => setShowDraftingModal(false)}
            apiBaseUrl={API_BASE_URL}
            apiHeaders={API_HEADERS}
            userToken={userToken}
            defaultAsOfDate=""
            onSendDraftToChat={askInWorkspaceChat}
          />
        </Suspense>
      )}

      {articleDetailTarget && (
        <Suspense fallback={null}>
          <ArticleDetailDrawer
            target={articleDetailTarget}
            onClose={() => setArticleDetailTarget(null)}
            apiBaseUrl={API_BASE_URL}
            apiHeaders={API_HEADERS}
            onNavigateArticle={(docCode, articleNumber) =>
              openArticleDetail({
                docCode,
                articleNumber,
                asOf: articleDetailTarget?.asOf || resolveArticleDrawerAsOf(activeSymbolic, ''),
              })
            }
            onAskAboutArticle={askInWorkspaceChat}
          />
        </Suspense>
      )}
    </div>
  );
}

export default App;

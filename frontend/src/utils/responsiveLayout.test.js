import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const appCssPath = path.resolve(__dirname, '..', 'App.css');
const appJsxPath = path.resolve(__dirname, '..', 'App.jsx');
const homePageJsxPath = path.resolve(__dirname, '..', 'components', 'Landing', 'HomePage.jsx');
const backdropJsxPath = path.resolve(
  __dirname,
  '..',
  'components',
  'Auth',
  'AuthWireframeBackdrop.jsx'
);
const backdropCssPath = path.resolve(
  __dirname,
  '..',
  'components',
  'Auth',
  'AuthWireframeBackdrop.css'
);
const indexCssPath = path.resolve(__dirname, '..', 'index.css');
const workspaceShellCssPath = path.resolve(
  __dirname,
  '..',
  'components',
  'Workspace',
  'WorkspaceShell.css'
);
const appCss = fs.readFileSync(appCssPath, 'utf8');
const appJsx = fs.readFileSync(appJsxPath, 'utf8');
const homePageJsx = fs.readFileSync(homePageJsxPath, 'utf8');
const backdropJsx = fs.readFileSync(backdropJsxPath, 'utf8');
const backdropCss = fs.readFileSync(backdropCssPath, 'utf8');
const indexCss = fs.readFileSync(indexCssPath, 'utf8');
const workspaceShellCss = fs.readFileSync(workspaceShellCssPath, 'utf8');

test('index.css allows vertical document scrolling so landing, auth, and profile pages are never clipped', () => {
  const htmlBodyMatch = indexCss.match(/html,\s*body\s*\{[^}]*\}/s);
  assert.ok(htmlBodyMatch, 'Expected html, body rule in index.css');
  assert.match(htmlBodyMatch[0], /overflow-y:\s*auto/);
  assert.doesNotMatch(htmlBodyMatch[0], /(?<![-\w])overflow:\s*hidden/);
  assert.doesNotMatch(htmlBodyMatch[0], /(?<![-\w])height:\s*100(?:d?vh|%)/);
});

test('mobile 768px media query wraps topbar instead of clipping action buttons off-screen', () => {
  const mediaMatch = appCss.match(/@media\s*\(max-width:\s*768px\)\s*\{[\s\S]*?\n\}/);
  assert.ok(mediaMatch, 'Expected @media (max-width: 768px) block in App.css');
  const mobileBlock = mediaMatch[0];

  assert.match(mobileBlock, /\.chatgpt-topbar\s*\{[^}]*flex-wrap:\s*wrap/s);
  assert.match(mobileBlock, /\.chatgpt-topbar\s*\{[^}]*height:\s*auto/s);
  assert.match(mobileBlock, /\.topbar-right\s*\{[^}]*margin-left:\s*auto/s);
  assert.match(mobileBlock, /\.model-name\s*\{[^}]*white-space:\s*nowrap/s);
});

test('modal-card uses solid --bg-panel background so dark theme modals stay opaque', () => {
  const modalCardMatch = appCss.match(/\.modal-card\s*\{[^}]*\}/s);
  assert.ok(modalCardMatch, 'Expected .modal-card rule in App.css');
  assert.match(modalCardMatch[0], /background:\s*var\(--bg-panel\)/);
});

test('App.jsx does not use blocking window.alert for speech recognition feedback', () => {
  assert.doesNotMatch(appJsx, /window\.alert\s*\(/);
});

test('HomePage.jsx stays free of internal tech jargon and demo placeholders', () => {
  assert.doesNotMatch(
    homePageJsx,
    /PGVector|Neuro-Symbolic|HNSW|PBKDF2|Rule Engine|What-If Sandbox|Output Verifier|dev_preview|Đăng ký demo/i
  );
});

test('AuthWireframeBackdrop imports its own fixed-position stylesheet so lazy-loading AuthPage never pushes /home down', () => {
  assert.match(backdropJsx, /import\s+['"]\.\/AuthWireframeBackdrop\.css['"]/);
  const backdropRule = backdropCss.match(/\.lexit-auth-backdrop\s*\{[^}]*\}/s);
  assert.ok(backdropRule, 'Expected .lexit-auth-backdrop rule in AuthWireframeBackdrop.css');
  assert.match(backdropRule[0], /position:\s*fixed/);
  assert.match(backdropRule[0], /inset:\s*0/);
  assert.match(backdropRule[0], /pointer-events:\s*none/);
});

test('WorkspaceShell.css defines sidebar brand emblem and standalone alert styles for direct /assistant/* entry', () => {
  const emblemRule = workspaceShellCss.match(/\.lx-brand-emblem\s*\{[^}]*\}/s);
  assert.ok(emblemRule, 'Expected .lx-brand-emblem rule in WorkspaceShell.css');
  assert.match(emblemRule[0], /border-radius:/);

  const errorAlertRule = workspaceShellCss.match(/\.lexit-auth-alert\.error\s*\{[^}]*\}/s);
  assert.ok(errorAlertRule, 'Expected .lexit-auth-alert.error rule in WorkspaceShell.css');
  assert.match(errorAlertRule[0], /background:\s*var\(--auth-error-bg,\s*rgba\(/);
  assert.match(errorAlertRule[0], /color:\s*var\(--auth-error-text,\s*#/);
});

test('removed circled frontend elements do not reappear across App, Sidebar, Profile, and HomePage', () => {
  const sidebarJsx = fs.readFileSync(
    path.resolve(__dirname, '..', 'components', 'Workspace', 'WorkspaceSidebar.jsx'),
    'utf8'
  );
  const profileJsx = fs.readFileSync(
    path.resolve(__dirname, '..', 'components', 'Profile', 'ProfileLayout.jsx'),
    'utf8'
  );
  const combined = [appJsx, sidebarJsx, profileJsx, homePageJsx].join('\n');
  const forbiddenStrings = [
    'Kiểm chứng 40 ca',
    'So sánh A/B',
    'Văn bản & Dấu vết',
    'Xuất Phiếu Tư vấn',
    'Dấu vết Logic',
    'Áp dụng quy định theo ngày',
    'Đối chứng A/B',
    'PGVector Sẵn sàng',
    '1. PGVector Hybrid',
    'Cấu hình kết nối máy chủ',
    'đồng bộ trực tiếp với PostgreSQL',
    'phục vụ tham khảo chuyên môn',
  ];
  for (const label of forbiddenStrings) {
    assert.equal(
      combined.includes(label),
      false,
      `Expected removed UI string "${label}" to be absent`
    );
  }
});

test('frontend has no Capacitor or Android mobile app dependencies, scripts, or project folder', () => {
  const pkgPath = path.resolve(__dirname, '..', '..', 'package.json');
  const pkgRaw = fs.readFileSync(pkgPath, 'utf8');
  assert.doesNotMatch(pkgRaw, /@capacitor\//);
  assert.doesNotMatch(pkgRaw, /"android:/);
  assert.doesNotMatch(pkgRaw, /"cap:/);
  assert.equal(fs.existsSync(path.resolve(__dirname, '..', '..', 'android')), false);
  assert.equal(fs.existsSync(path.resolve(__dirname, '..', '..', 'capacitor.config.json')), false);
});

test('App.css defines distinct high-contrast bold and heading rules inside .markdown-prose', () => {
  assert.match(appCss, /\.markdown-prose\s+strong\s*\{[^}]*font-weight:\s*[78]00/s);
  assert.match(appCss, /\.dark-theme\s+\.markdown-prose\s+strong\s*\{[^}]*color:/s);
  assert.match(appCss, /html\[data-theme=['"]light['"]\]\s+\.markdown-prose\s+strong\s*\{[^}]*color:/s);
});

test('Chat welcome screen avoids internal tech jargon, stacks suggestion card headers, and formats precedent status cleanly', () => {
  assert.equal(appJsx.includes('PGVector 3072'), false, 'Welcome subtitle should not expose PGVector 3072 jargon');
  assert.equal(appJsx.includes('Rule Engine tất định'), false, 'Welcome subtitle should not expose Rule Engine jargon');
  assert.equal(appJsx.includes('Symbolic Guardrail'), false, 'Sample card tag should not expose Symbolic Guardrail jargon');
  assert.equal(appJsx.includes('formatPrecedentStatusLabel('), true, 'Sources drawer should format precedent status via helper');
  assert.match(appCss, /\.starter-card-top\s*\{[^}]*flex-direction:\s*column/s);
});

test('frontend has zero mobile-app safe-area CSS hacks, zero PGVector UI copy, PII-redacted titles, and template-specific draft defaults', () => {
  const homeCss = fs.readFileSync(path.resolve(__dirname, '..', 'components', 'Landing', 'HomePage.css'), 'utf8');
  const profileCss = fs.readFileSync(path.resolve(__dirname, '..', 'components', 'Profile', 'ProfileLayout.css'), 'utf8');
  const workspaceShellCss = fs.readFileSync(path.resolve(__dirname, '..', 'components', 'Workspace', 'WorkspaceShell.css'), 'utf8');
  const modalsJsx = fs.readFileSync(path.resolve(__dirname, '..', 'LegalWorkspaceModals.jsx'), 'utf8');
  const docSearchJsx = fs.readFileSync(path.resolve(__dirname, '..', 'components', 'Workspace', 'LegalDocumentSearchPage.jsx'), 'utf8');

  const allCss = [indexCss, appCss, homeCss, profileCss, workspaceShellCss].join('\n');
  assert.doesNotMatch(allCss, /safe-area-inset|--safe-top|--safe-bottom/i);
  assert.equal(modalsJsx.includes('(App / Website)'), false, 'Draft template should not mention mobile App');
  assert.equal(modalsJsx.includes('PGVector'), false, 'Article drawer should not expose PGVector jargon');
  assert.equal(docSearchJsx.includes('PGVector'), false, 'Legal document page should not expose PGVector jargon');
  assert.equal(appJsx.includes('redactPiiForTitle('), true, 'Conversation titles must redact PII before saving');
  assert.equal(modalsJsx.includes('defaultScope:'), true, 'DRAFT_TEMPLATES should define per-template defaults');
  assert.equal(appJsx.includes('createNewConversation'), false, 'App.jsx must not reference undefined createNewConversation');
  assert.equal(appJsx.includes('createBlankConversation()'), true, 'App.jsx must use createBlankConversation() for fresh threads');
  assert.equal(appJsx.includes("evt.type === 'reset'"), true, 'Stream reader must reset partial text on mid-stream failover');
});

test('user-facing frontend chrome omits Neuro-Symbolic branding across App, AuthPage, and index.html', () => {
  const authPageJsx = fs.readFileSync(
    path.resolve(__dirname, '..', 'components', 'Auth', 'AuthPage.jsx'),
    'utf8'
  );
  const indexHtml = fs.readFileSync(
    path.resolve(__dirname, '..', '..', 'index.html'),
    'utf8'
  );
  assert.equal(appJsx.includes('Neuro-Symbolic'), false, 'App.jsx must not display Neuro-Symbolic');
  assert.equal(authPageJsx.includes('Neuro-Symbolic'), false, 'AuthPage.jsx must not display Neuro-Symbolic');
  assert.equal(indexHtml.includes('Neuro-Symbolic'), false, 'index.html must not display Neuro-Symbolic');
});

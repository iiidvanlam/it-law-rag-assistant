import React, { Suspense, lazy } from 'react';

const LazyReactMarkdown = lazy(() => import('react-markdown'));

export function MarkdownContent({ children }) {
  const content = String(children || '');
  return (
    <Suspense fallback={<div style={{ whiteSpace: 'pre-wrap' }}>{content}</div>}>
      <LazyReactMarkdown>{content}</LazyReactMarkdown>
    </Suspense>
  );
}

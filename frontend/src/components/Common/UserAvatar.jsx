import React, { useState } from 'react';

export function UserAvatar({ user, className = 'user-avatar-sm' }) {
  const avatarUrl = String(user?.preferences?.avatar_url || '').trim();
  const [failedUrl, setFailedUrl] = useState('');
  const initial = (user?.full_name || user?.email || 'U').charAt(0).toUpperCase();
  const canShowImg = Boolean(avatarUrl && failedUrl !== avatarUrl);

  return (
    <span className={className}>
      {canShowImg ? (
        <img
          src={avatarUrl}
          alt=""
          referrerPolicy="no-referrer"
          className="avatar-img-fill"
          onError={() => setFailedUrl(avatarUrl)}
        />
      ) : (
        initial
      )}
    </span>
  );
}

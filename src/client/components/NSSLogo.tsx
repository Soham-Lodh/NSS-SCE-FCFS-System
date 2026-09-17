import React from 'react';

interface NSSLogoProps {
  className?: string;
  size?: number;
}

export const NSSLogo: React.FC<NSSLogoProps> = ({ className = '', size = 44 }) => {
  return (
    <img
      src="/nss-logo.png"
      alt="National Service Scheme Emblem"
      width={size}
      height={size}
      className={`inline-block select-none rounded-full object-contain shadow-xs ${className}`}
      style={{ width: `${size}px`, height: `${size}px` }}
      referrerPolicy="no-referrer"
      onError={(e) => {
        // Graceful fallback to SVG if image fails to load
        e.currentTarget.style.display = 'none';
      }}
    />
  );
};

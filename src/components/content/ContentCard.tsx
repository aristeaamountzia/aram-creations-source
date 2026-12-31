import React from 'react';

interface ContentCardProps extends React.HTMLAttributes<HTMLDivElement> {
  muted?: boolean;
}

/**
 * Shared card frame; Shop and Portfolio supply their own content and actions.
 * Presentation hooks for the coordinator's CSS: `.content-card`,
 * `.content-card--muted`, `[data-muted]`, `[data-interactive]`. Photo, copy
 * and footer alignment live in the views' `.catalog-product-media` /
 * `.portfolio-card-media`, `.catalog-card-copy`, `.catalog-card-title`,
 * `.catalog-card-footer` and `.catalog-card-favorite` classes.
 */
export function ContentCard({ className = '', muted = false, children, onClick, ...props }: ContentCardProps) {
  return (
    <div
      {...props}
      onClick={onClick}
      data-card=""
      data-muted={muted || undefined}
      data-interactive={onClick ? true : undefined}
      className={`catalog-card content-card group flex flex-col justify-between overflow-hidden border bg-white transition-colors duration-200 ${onClick ? 'cursor-pointer' : ''} ${muted ? 'content-card--muted opacity-85' : ''} ${className}`}
    >
      {children}
    </div>
  );
}

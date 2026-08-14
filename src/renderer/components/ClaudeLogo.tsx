import React from 'react';

/** Claude / Anthropic-style starburst logo */
const ClaudeLogo: React.FC<{ size?: number }> = ({ size = 60 }) => {
  const rays = Array.from({ length: 12 }, (_, i) => i * 30);
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" aria-label="Claude Code">
      <g transform="translate(24 24)">
        {rays.map((deg) => (
          <rect
            key={deg}
            x="-1.6"
            y="-22"
            width="3.2"
            height="22"
            rx="1.4"
            fill="#d97757"
            transform={`rotate(${deg})`}
          />
        ))}
        <circle r="4.4" fill="#d97757" />
      </g>
    </svg>
  );
};

export default ClaudeLogo;

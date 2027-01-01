import React from 'react';
import { CLAN_EMBLEM_SVG_PATHS } from '../game/clanEmblems';
import { ClanEmblemId } from '../game/types';

interface ClanEmblemProps {
  emblem: ClanEmblemId;
  color: string;
  size?: number;
  className?: string;
  title?: string;
}

export const ClanEmblem: React.FC<ClanEmblemProps> = ({
  emblem,
  color,
  size = 20,
  className = '',
  title,
}) => {
  const path = CLAN_EMBLEM_SVG_PATHS[emblem] || CLAN_EMBLEM_SVG_PATHS.wolf;
  return (
    <span
      title={title}
      className={`inline-flex items-center justify-center shrink-0 border border-black/45 shadow-sm ${className}`}
      style={{
        width: size,
        height: size,
        backgroundColor: color,
        clipPath: 'polygon(12% 0%, 88% 0%, 100% 18%, 100% 62%, 50% 100%, 0% 62%, 0% 18%)',
      }}
    >
      <svg
        viewBox="0 0 24 24"
        width={Math.round(size * 0.72)}
        height={Math.round(size * 0.72)}
        fill="#fff7e3"
        aria-hidden="true"
      >
        <path d={path} />
      </svg>
    </span>
  );
};

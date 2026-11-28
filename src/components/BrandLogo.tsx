import {resolveAssetUrl} from '../utils/assets';

interface BrandLogoProps {
  className?: string;
  alt?: string;
}

export function BrandLogo({
  className = 'w-8 h-8 rounded-lg p-0.5',
  alt = '5ive7even',
}: BrandLogoProps) {
  return (
    <div
      className={`inline-flex items-center justify-center overflow-hidden bg-white dark:bg-zinc-950 border border-zinc-900/10 dark:border-white/15 shadow-xs transition-colors duration-200 ${className}`}
    >
      <img
        src={resolveAssetUrl('/assets/5ive7even-logo.png')}
        alt={alt}
        decoding="async"
        className="w-full h-full object-contain dark:invert dark:hue-rotate-180 dark:contrast-125 transition-all duration-200"
        referrerPolicy="no-referrer"
      />
    </div>
  );
}

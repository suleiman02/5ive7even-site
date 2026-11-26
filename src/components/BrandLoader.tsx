import {motion} from 'motion/react';
import {BrandLogo} from './BrandLogo';

interface BrandLoaderProps {
  fullscreen?: boolean;
  label?: string;
}

export function BrandLoader({fullscreen = false, label = 'Firing up the kitchen'}: BrandLoaderProps) {
  const icon = (
    <div className="flex flex-col items-center justify-center gap-5">
      <div className="relative flex items-center justify-center w-24 h-24">
        <motion.div
          aria-hidden="true"
          className="absolute inset-0 rounded-2xl border-2 border-amber-500/40"
          animate={{scale: [1, 1.14, 1], opacity: [0.65, 0.15, 0.65]}}
          transition={{duration: 1.5, repeat: Infinity, ease: 'easeInOut'}}
        />
        <motion.div
          animate={{scale: [0.97, 1.03, 0.97]}}
          transition={{duration: 1.4, repeat: Infinity, ease: 'easeInOut'}}
        >
          <BrandLogo
            className="w-20 h-20 rounded-2xl p-2 shadow-2xl"
            alt="5ive7even logo loading"
          />
        </motion.div>
      </div>
      {label && (
        <p className="text-xs font-medium tracking-wide text-zinc-600 dark:text-zinc-400 tabular-nums">
          {label}
        </p>
      )}
    </div>
  );

  if (fullscreen) {
    return (
      <motion.div
        role="status"
        aria-label="Loading 5ive7even"
        initial={{opacity: 1}}
        exit={{opacity: 0}}
        transition={{duration: 0.35, ease: [0.16, 1, 0.3, 1]}}
        className="fixed inset-0 z-[100] flex items-center justify-center bg-[#FAF9F7] dark:bg-[#0A0A0B]"
      >
        {icon}
      </motion.div>
    );
  }

  return (
    <div role="status" aria-label={label} className="flex items-center justify-center py-12">
      {icon}
    </div>
  );
}

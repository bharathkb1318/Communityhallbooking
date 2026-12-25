import { useState, useEffect } from 'react';
import { ChevronLeft, ChevronRight, ImageOff } from 'lucide-react';
import type { HallPhoto } from '../types';

interface HallPhotoFrameProps {
  hallName: string;
  photos: HallPhoto[];
  aspectClass?: string;
  showControls?: boolean;
  onImageClick?: (index: number) => void;
}

export function HallPhotoFrame({
  hallName,
  photos,
  aspectClass = 'aspect-[16/10]',
  showControls = true,
  onImageClick,
}: HallPhotoFrameProps) {
  const [activeIndex, setActiveIndex] = useState(0);
  const [failedIds, setFailedIds] = useState<Set<string>>(new Set());

  useEffect(() => {
    if (activeIndex >= photos.length) {
      setActiveIndex(0);
    }
  }, [photos.length, activeIndex]);

  const validPhotos = photos.filter((p) => !failedIds.has(p.id));

  if (validPhotos.length === 0) {
    return (
      <div
        className={`relative w-full ${aspectClass} bg-slate-100 border-b border-slate-200 flex flex-col items-center justify-center px-6 text-center select-none`}
      >
        <div className="w-12 h-12 rounded-md border border-slate-200 bg-white flex items-center justify-center mb-3 text-slate-400">
          <ImageOff className="w-5 h-5" />
        </div>
        <p className="text-sm font-medium text-slate-700">No photograph uploaded yet</p>
        <p className="text-xs text-slate-500 mt-1 max-w-xs">
          Photos for {hallName} can be uploaded by the administrator in the Admin Panel.
        </p>
      </div>
    );
  }

  const currentPhoto = validPhotos[Math.min(activeIndex, validPhotos.length - 1)];

  const handlePrev = (e: React.MouseEvent) => {
    e.stopPropagation();
    setActiveIndex((prev) => (prev - 1 + validPhotos.length) % validPhotos.length);
  };

  const handleNext = (e: React.MouseEvent) => {
    e.stopPropagation();
    setActiveIndex((prev) => (prev + 1) % validPhotos.length);
  };

  return (
    <div
      className={`relative w-full ${aspectClass} bg-slate-100 overflow-hidden group ${
        onImageClick ? 'cursor-pointer' : ''
      }`}
      onClick={() => onImageClick?.(Math.min(activeIndex, validPhotos.length - 1))}
    >
      <img
        src={currentPhoto.dataUrl}
        alt={currentPhoto.caption || `${hallName} photograph ${activeIndex + 1}`}
        referrerPolicy="no-referrer"
        onError={() =>
          setFailedIds((prev) => {
            const next = new Set(prev);
            next.add(currentPhoto.id);
            return next;
          })
        }
        className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.015]"
      />

      {/* Subtle contrast scrim for photo count / caption */}
      <div className="pointer-events-none absolute inset-x-0 bottom-0 h-20 bg-gradient-to-t from-slate-950/65 via-slate-950/20 to-transparent" />

      <div className="absolute inset-x-0 bottom-0 px-4 py-3 flex items-end justify-between gap-3 text-white">
        <p className="text-xs font-medium truncate">
          {currentPhoto.caption || hallName}
        </p>
        <span className="font-mono text-xs tabular-nums shrink-0 opacity-90">
          {Math.min(activeIndex, validPhotos.length - 1) + 1} / {validPhotos.length}
        </span>
      </div>

      {showControls && validPhotos.length > 1 && (
        <>
          <button
            type="button"
            onClick={handlePrev}
            aria-label="Previous photo"
            className="absolute left-3 top-1/2 -translate-y-1/2 w-9 h-9 rounded-md bg-white/90 hover:bg-white text-slate-900 flex items-center justify-center border border-slate-200 transition-opacity opacity-90 sm:opacity-0 sm:group-hover:opacity-100 focus:opacity-100"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={handleNext}
            aria-label="Next photo"
            className="absolute right-3 top-1/2 -translate-y-1/2 w-9 h-9 rounded-md bg-white/90 hover:bg-white text-slate-900 flex items-center justify-center border border-slate-200 transition-opacity opacity-90 sm:opacity-0 sm:group-hover:opacity-100 focus:opacity-100"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </>
      )}
    </div>
  );
}

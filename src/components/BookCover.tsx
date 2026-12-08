import React, { useState } from 'react';
import { BookOpen } from 'lucide-react';
import { Book } from '../types/book';

interface BookCoverProps {
  book: Book;
  className?: string;
}

export const BookCover: React.FC<BookCoverProps> = ({ book, className = '' }) => {
  const [imgError, setImgError] = useState(false);

  if (book.coverImage && !imgError) {
    return (
      <div className={`relative overflow-hidden bg-[#EBE8E1] ${className}`}>
        <img
          src={book.coverImage}
          alt={`غلاف كتاب ${book.title}`}
          referrerPolicy="no-referrer"
          loading="lazy"
          onError={() => setImgError(true)}
          className="h-full w-full object-cover transition-transform duration-300 ease-out group-hover:scale-[1.03]"
        />
      </div>
    );
  }

  const design = book.svgCover || {
    bgHex: '#1E293B',
    accentHex: '#C8A96A',
    textHex: '#F8FAFC',
    motif: 'arch' as const,
    subtitle: book.category,
  };

  return (
    <div
      className={`relative overflow-hidden flex flex-col justify-between p-5 select-none ${className}`}
      style={{ backgroundColor: design.bgHex, color: design.textHex }}
    >
      {/* Subtle spine shadow */}
      <div
        aria-hidden="true"
        className="absolute inset-y-0 right-0 w-3 bg-gradient-to-l from-black/25 to-transparent pointer-events-none"
      />
      {/* Editorial border */}
      <div
        aria-hidden="true"
        className="absolute inset-3 border pointer-events-none"
        style={{ borderColor: `${design.accentHex}44` }}
      />

      <div className="relative z-10 flex items-center justify-between text-[11px] opacity-80">
        <span>{book.category}</span>
        <span className="font-mono-tabular">{book.year}</span>
      </div>

      {/* Geometric SVG Motif */}
      <div className="relative z-10 my-auto flex flex-col items-center text-center px-2">
        <div className="mb-4 opacity-90">
          {design.motif === 'arch' && (
            <svg width="64" height="64" viewBox="0 0 64 64" fill="none">
              <path
                d="M16 52V28C16 19.163 23.163 12 32 12C40.837 12 48 19.163 48 28V52"
                stroke={design.accentHex}
                strokeWidth="1.75"
              />
              <path
                d="M24 52V30C24 25.582 27.582 22 32 22C36.418 22 40 25.582 40 30V52"
                stroke={design.accentHex}
                strokeWidth="1.25"
                strokeOpacity="0.65"
              />
              <line x1="12" y1="52" x2="52" y2="52" stroke={design.accentHex} strokeWidth="1.5" />
            </svg>
          )}
          {design.motif === 'compass' && (
            <svg width="64" height="64" viewBox="0 0 64 64" fill="none">
              <circle cx="32" cy="32" r="20" stroke={design.accentHex} strokeWidth="1.5" />
              <circle cx="32" cy="32" r="12" stroke={design.accentHex} strokeWidth="1" strokeDasharray="3 3" />
              <path d="M32 8V56M8 32H56" stroke={design.accentHex} strokeWidth="1.2" strokeOpacity="0.6" />
              <circle cx="32" cy="32" r="3" fill={design.accentHex} />
            </svg>
          )}
          {design.motif === 'waves' && (
            <svg width="64" height="64" viewBox="0 0 64 64" fill="none">
              <path d="M10 24C16 18 24 18 30 24C36 30 44 30 54 24" stroke={design.accentHex} strokeWidth="1.75" />
              <path d="M10 34C16 28 24 28 30 34C36 40 44 40 54 34" stroke={design.accentHex} strokeWidth="1.5" strokeOpacity="0.7" />
              <path d="M10 44C16 38 24 38 30 44C36 50 44 50 54 44" stroke={design.accentHex} strokeWidth="1.25" strokeOpacity="0.45" />
            </svg>
          )}
          {!book.svgCover && <BookOpen className="w-10 h-10 opacity-75" />}
        </div>

        <h3 className="font-serif-editorial text-lg font-bold leading-snug line-clamp-2">
          {book.title}
        </h3>
        <p className="mt-1.5 text-[11px] opacity-75 line-clamp-2 leading-relaxed">
          {design.subtitle}
        </p>
      </div>

      <div className="relative z-10 text-center text-xs font-medium opacity-85 border-t pt-2.5" style={{ borderColor: `${design.accentHex}33` }}>
        {book.author}
      </div>
    </div>
  );
};

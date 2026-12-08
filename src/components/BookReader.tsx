import React, { useState } from 'react';
import {
  ArrowRight,
  Bookmark,
  ChevronLeft,
  ChevronRight,
  List,
  ShoppingBag,
  Type,
  X,
} from 'lucide-react';
import { Book, ReaderTheme } from '../types/book';

interface BookReaderProps {
  book: Book;
  previewOnly: boolean;
  initialChapter: number;
  bookmarkedChapters: number[];
  theme: ReaderTheme;
  fontSize: number;
  onChangeTheme: (theme: ReaderTheme) => void;
  onChangeFontSize: (size: number) => void;
  onProgressChange: (chapterIndex: number, progressPercent: number) => void;
  onToggleBookmark: (chapterIndex: number) => void;
  onBuyFullBook: (book: Book) => void;
  onClose: () => void;
}

export const BookReader: React.FC<BookReaderProps> = ({
  book,
  previewOnly,
  initialChapter,
  bookmarkedChapters,
  theme,
  fontSize,
  onChangeTheme,
  onChangeFontSize,
  onProgressChange,
  onToggleBookmark,
  onBuyFullBook,
  onClose,
}) => {
  const [chapterIdx, setChapterIdx] = useState(
    Math.min(Math.max(initialChapter, 0), Math.max(book.chapters.length - 1, 0))
  );
  const [showChapters, setShowChapters] = useState(false);
  const [showTypography, setShowTypography] = useState(false);

  const availableChapters = previewOnly ? book.chapters.slice(0, 1) : book.chapters;
  const activeChapter = availableChapters[chapterIdx] || book.chapters[0];
  const isBookmarked = bookmarkedChapters.includes(chapterIdx);
  const progressPercent = Math.round(((chapterIdx + 1) / book.chapters.length) * 100);

  const handleGoToChapter = (nextIdx: number) => {
    if (nextIdx < 0 || nextIdx >= availableChapters.length) return;
    setChapterIdx(nextIdx);
    const pct = Math.round(((nextIdx + 1) / book.chapters.length) * 100);
    onProgressChange(nextIdx, pct);
    setShowChapters(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const themeClasses: Record<ReaderTheme, string> = {
    paper: 'bg-[#F8F3E8] text-[#1D1B18]',
    light: 'bg-[#FFFFFF] text-[#14181F]',
    dark: 'bg-[#14181F] text-[#E6E4DE]',
  };

  const borderClass = theme === 'dark' ? 'border-white/10' : 'border-[#E5E0D5]';
  const mutedTextClass = theme === 'dark' ? 'text-[#A0A6B1]' : 'text-[#5A606B]';

  return (
    <div
      className={`fixed inset-0 z-50 flex flex-col overflow-y-auto transition-colors duration-200 ${themeClasses[theme]}`}
    >
      {/* Top Reader Toolbar */}
      <header
        className={`sticky top-0 z-30 border-b ${borderClass} backdrop-blur-md ${
          theme === 'dark'
            ? 'bg-[#14181F]/90'
            : theme === 'paper'
            ? 'bg-[#F8F3E8]/90'
            : 'bg-white/90'
        }`}
      >
        <div className="max-w-3xl mx-auto px-4 h-14 flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] px-2 flex items-center gap-1.5 text-sm font-medium hover:opacity-75 transition-opacity whitespace-nowrap"
          >
            <ArrowRight className="w-4 h-4 shrink-0" />
            <span>العودة</span>
          </button>

          <div className="min-w-0 text-center">
            <p className="font-serif-editorial text-sm sm:text-base font-bold truncate">
              {book.title}
            </p>
            <p className={`text-[11px] font-mono-tabular ${mutedTextClass}`}>
              {progressPercent}% مقروء
            </p>
          </div>

          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={() => onToggleBookmark(chapterIdx)}
              aria-label={isBookmarked ? 'إزالة العلامة المرجعية' : 'إضافة علامة مرجعية'}
              className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl hover:bg-black/5 transition-colors"
            >
              <Bookmark
                className={`w-4 h-4 ${
                  isBookmarked ? 'fill-[#9A6B2F] text-[#9A6B2F]' : ''
                }`}
              />
            </button>
            <button
              type="button"
              onClick={() => {
                setShowTypography((prev) => !prev);
                setShowChapters(false);
              }}
              aria-label="إعدادات الخط والإضاءة"
              className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl hover:bg-black/5 transition-colors"
            >
              <Type className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => {
                setShowChapters((prev) => !prev);
                setShowTypography(false);
              }}
              aria-label="فهرس الفصول"
              className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl hover:bg-black/5 transition-colors"
            >
              <List className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Reading Progress Thin Hairline */}
        <div className={`h-0.5 w-full ${theme === 'dark' ? 'bg-white/10' : 'bg-black/5'}`}>
          <div
            className="h-full bg-[#172A3D] transition-all duration-300"
            style={{ width: `${progressPercent}%` }}
          />
        </div>
      </header>

      {/* Typography & Theme Sheet */}
      {showTypography && (
        <div
          className={`border-b ${borderClass} ${
            theme === 'dark' ? 'bg-[#1B212B]' : 'bg-white/95'
          } px-4 py-4`}
        >
          <div className="max-w-3xl mx-auto flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-2">
              <span className={`text-xs ${mutedTextClass}`}>لون الصفحة</span>
              <div className="flex items-center gap-1.5">
                {(
                  [
                    { id: 'paper', label: 'ورقي' },
                    { id: 'light', label: 'نهاري' },
                    { id: 'dark', label: 'ليلي' },
                  ] as const
                ).map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => onChangeTheme(item.id)}
                    className={`min-h-[36px] px-3 rounded-lg text-xs font-medium border transition-colors ${
                      theme === item.id
                        ? 'border-[#172A3D] bg-[#172A3D] text-white'
                        : `${borderClass} ${mutedTextClass}`
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex items-center gap-2">
              <span className={`text-xs ${mutedTextClass}`}>حجم الخط</span>
              <button
                type="button"
                onClick={() => onChangeFontSize(Math.max(15, fontSize - 2))}
                className={`min-h-[36px] min-w-[36px] rounded-lg border ${borderClass} text-xs font-bold`}
              >
                أ-
              </button>
              <span className="font-mono-tabular text-xs w-8 text-center">{fontSize}</span>
              <button
                type="button"
                onClick={() => onChangeFontSize(Math.min(26, fontSize + 2))}
                className={`min-h-[36px] min-w-[36px] rounded-lg border ${borderClass} text-sm font-bold`}
              >
                أ+
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Chapters Drawer */}
      {showChapters && (
        <div
          className={`border-b ${borderClass} ${
            theme === 'dark' ? 'bg-[#1B212B]' : 'bg-white'
          } px-4 py-4`}
        >
          <div className="max-w-3xl mx-auto">
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-sm font-semibold">فصول الكتاب</h3>
              <button
                type="button"
                onClick={() => setShowChapters(false)}
                className="min-h-[36px] min-w-[36px] flex items-center justify-center"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="space-y-1.5">
              {book.chapters.map((ch, idx) => {
                const locked = previewOnly && idx > 0;
                const marked = bookmarkedChapters.includes(idx);
                return (
                  <button
                    key={ch.index}
                    type="button"
                    disabled={locked}
                    onClick={() => handleGoToChapter(idx)}
                    className={`w-full min-h-[44px] px-3 py-2 rounded-xl flex items-center justify-between text-right text-sm transition-colors ${
                      idx === chapterIdx
                        ? 'bg-[#172A3D] text-white'
                        : locked
                        ? 'opacity-45 cursor-not-allowed'
                        : 'hover:bg-black/5'
                    }`}
                  >
                    <span className="truncate">
                      {ch.title} {locked ? '(متاح بعد الشراء)' : ''}
                    </span>
                    {marked && <Bookmark className="w-3.5 h-3.5 fill-[#9A6B2F] text-[#9A6B2F] shrink-0" />}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* Main Reading Canvas */}
      <main className="flex-1 max-w-2xl w-full mx-auto px-5 sm:px-8 py-10 sm:py-14">
        <div className={`text-xs mb-3 flex items-center gap-2 ${mutedTextClass}`}>
          <span>{book.author}</span>
          <span aria-hidden="true">·</span>
          <span className="font-mono-tabular">{activeChapter.readMinutes} دقائق للقراءة</span>
        </div>

        <h1 className="font-serif-editorial text-2xl sm:text-3xl font-bold leading-snug mb-8">
          {activeChapter.title}
        </h1>

        <article
          className="space-y-6 font-serif-editorial leading-[1.95]"
          style={{ fontSize: `${fontSize}px` }}
        >
          {activeChapter.paragraphs.map((paragraph, i) => (
            <p key={i}>{paragraph}</p>
          ))}
        </article>

        {/* Preview Upgrade CTA */}
        {previewOnly && (
          <div
            className={`mt-12 p-6 rounded-2xl border ${borderClass} ${
              theme === 'dark' ? 'bg-white/5' : 'bg-white'
            }`}
          >
            <h3 className="font-serif-editorial text-xl font-bold">
              نهاية المعاينة المجانية
            </h3>
            <p className={`mt-2 text-sm leading-relaxed ${mutedTextClass}`}>
              اقتنِ النسخة الإلكترونية الكاملة لفتح جميع فصول «{book.title}» ومواصلة القراءة حتى بدون اتصال بالإنترنت.
            </p>
            <button
              type="button"
              onClick={() => onBuyFullBook(book)}
              className="mt-4 min-h-[44px] px-5 py-2.5 rounded-xl bg-[#172A3D] text-[#FAF8F3] text-sm font-semibold hover:bg-[#11202F] transition-colors inline-flex items-center gap-2"
            >
              <ShoppingBag className="w-4 h-4" />
              <span>أضف النسخة الكاملة للسلة ({book.ebookPrice} ج.م)</span>
            </button>
          </div>
        )}
      </main>

      {/* Bottom Chapter Navigation */}
      <footer
        className={`sticky bottom-0 border-t ${borderClass} ${
          theme === 'dark'
            ? 'bg-[#14181F]/95'
            : theme === 'paper'
            ? 'bg-[#F8F3E8]/95'
            : 'bg-white/95'
        } backdrop-blur-md pb-safe`}
      >
        <div className="max-w-3xl mx-auto px-4 h-16 flex items-center justify-between gap-4">
          <button
            type="button"
            disabled={chapterIdx === 0}
            onClick={() => handleGoToChapter(chapterIdx - 1)}
            className="min-h-[44px] px-4 rounded-xl flex items-center gap-1.5 text-sm font-medium disabled:opacity-35 hover:bg-black/5 transition-colors whitespace-nowrap"
          >
            <ChevronRight className="w-4 h-4" />
            <span>الفصل السابق</span>
          </button>

          <span className={`font-mono-tabular text-xs ${mutedTextClass}`}>
            {chapterIdx + 1} / {book.chapters.length}
          </span>

          <button
            type="button"
            disabled={chapterIdx >= availableChapters.length - 1}
            onClick={() => handleGoToChapter(chapterIdx + 1)}
            className="min-h-[44px] px-4 rounded-xl flex items-center gap-1.5 text-sm font-medium disabled:opacity-35 hover:bg-black/5 transition-colors whitespace-nowrap"
          >
            <span>الفصل التالي</span>
            <ChevronLeft className="w-4 h-4" />
          </button>
        </div>
      </footer>
    </div>
  );
};

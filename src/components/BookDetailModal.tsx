import React, { useState } from 'react';
import { BookOpen, Check, ShoppingBag, X } from 'lucide-react';
import { getFormatLabel, getFormatPrice } from '../data/books';
import { Book, BookFormat } from '../types/book';
import { BookCover } from './BookCover';

interface BookDetailModalProps {
  book: Book | null;
  isOwnedInLibrary: boolean;
  onClose: () => void;
  onAddToCart: (book: Book, format: BookFormat) => void;
  onOpenReader: (book: Book, previewOnly: boolean) => void;
  onClaimFreeBook: (book: Book) => void;
}

export const BookDetailModal: React.FC<BookDetailModalProps> = ({
  book,
  isOwnedInLibrary,
  onClose,
  onAddToCart,
  onOpenReader,
  onClaimFreeBook,
}) => {
  const [selectedFormat, setSelectedFormat] = useState<BookFormat>('ebook');
  const [justAdded, setJustAdded] = useState(false);

  if (!book) return null;

  const activePrice = getFormatPrice(book, selectedFormat);
  const canReadFull = isOwnedInLibrary || (book.isFreeEbook && selectedFormat === 'ebook');

  const handlePrimaryAction = () => {
    if (book.isFreeEbook && selectedFormat === 'ebook') {
      onClaimFreeBook(book);
      onOpenReader(book, false);
      onClose();
      return;
    }
    onAddToCart(book, selectedFormat);
    setJustAdded(true);
    setTimeout(() => setJustAdded(false), 1600);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end lg:items-center justify-center bg-black/55 backdrop-blur-xs p-0 lg:p-6"
      role="dialog"
      aria-modal="true"
      aria-labelledby="book-detail-title"
    >
      <div className="w-full lg:max-w-4xl max-h-[92vh] overflow-y-auto bg-white border border-[#EBE8E1] rounded-t-3xl lg:rounded-2xl shadow-2xl">
        {/* Mobile grab handle */}
        <div className="sticky top-0 z-20 bg-white/95 backdrop-blur-md border-b border-[#EBE8E1] px-6 py-3 flex items-center justify-between">
          <div className="flex items-center gap-2 text-xs text-[#5A606B]">
            <span>{book.category}</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono-tabular">{book.pages} صفحة</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono-tabular">{book.year}</span>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="إغلاق تفاصيل الكتاب"
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-[#5A606B] hover:bg-[#F6F5F2] hover:text-[#14181F] transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 lg:p-8 grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          {/* Sticky Cover Column */}
          <div className="lg:col-span-5 lg:sticky lg:top-20">
            <div className="aspect-[3/4] w-full max-w-[260px] lg:max-w-none mx-auto rounded-xl overflow-hidden border border-[#EBE8E1]">
              <BookCover book={book} className="w-full h-full" />
            </div>
            <div className="mt-4 flex items-center justify-between text-xs text-[#5A606B] px-1">
              <span>ردمك (ISBN)</span>
              <span className="font-mono-tabular" dir="ltr">
                {book.isbn}
              </span>
            </div>
          </div>

          {/* Contiguous Purchase & Content Column */}
          <div className="lg:col-span-7 flex flex-col">
            <h2
              id="book-detail-title"
              className="font-serif-editorial text-2xl sm:text-3xl font-bold text-[#14181F] leading-snug text-balance"
            >
              {book.title}
            </h2>
            <p className="mt-1.5 text-sm font-medium text-[#5A606B]">{book.author}</p>

            <p className="mt-5 text-[15px] text-[#2A303B] leading-relaxed">{book.synopsis}</p>

            {/* Format Selector */}
            <div className="mt-6 pt-6 border-t border-[#EBE8E1]">
              <p className="text-xs font-semibold text-[#5A606B] mb-3">اختر صيغة الاقتناء</p>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                {(['ebook', 'print', 'both'] as BookFormat[]).map((fmt) => {
                  const price = getFormatPrice(book, fmt);
                  const active = selectedFormat === fmt;
                  return (
                    <button
                      key={fmt}
                      type="button"
                      onClick={() => setSelectedFormat(fmt)}
                      className={`text-right p-3.5 rounded-xl border transition-colors min-h-[44px] ${
                        active
                          ? 'border-[#172A3D] bg-[#172A3D]/5 text-[#14181F]'
                          : 'border-[#EBE8E1] bg-[#F6F5F2]/60 text-[#5A606B] hover:border-[#CBC5B9]'
                      }`}
                    >
                      <div className="text-xs font-semibold text-[#14181F] whitespace-nowrap">
                        {getFormatLabel(fmt)}
                      </div>
                      <div className="mt-1 font-mono-tabular text-sm font-bold text-[#172A3D]">
                        {price === 0 ? 'مجاني' : `${price} ج.م`}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Primary Actions */}
            <div className="mt-6 flex flex-col sm:flex-row gap-3">
              {isOwnedInLibrary ? (
                <button
                  type="button"
                  onClick={() => {
                    onOpenReader(book, false);
                    onClose();
                  }}
                  className="flex-1 min-h-[48px] px-5 py-3 rounded-xl bg-[#172A3D] text-white text-sm font-semibold hover:bg-[#162C49] transition-colors flex items-center justify-center gap-2 whitespace-nowrap"
                >
                  <BookOpen className="w-4 h-4 shrink-0" />
                  <span>موجود في مكتبتك — اقرأ الآن</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={handlePrimaryAction}
                  className="flex-1 min-h-[48px] px-5 py-3 rounded-xl bg-[#172A3D] text-white text-sm font-semibold hover:bg-[#162C49] transition-colors flex items-center justify-center gap-2 whitespace-nowrap"
                >
                  {justAdded ? (
                    <>
                      <Check className="w-4 h-4 shrink-0" />
                      <span>تمت الإضافة للسلة</span>
                    </>
                  ) : canReadFull ? (
                    <>
                      <BookOpen className="w-4 h-4 shrink-0" />
                      <span>أضف لمكتبتك واقرأ مجاناً</span>
                    </>
                  ) : (
                    <>
                      <ShoppingBag className="w-4 h-4 shrink-0" />
                      <span>
                        أضف للسلة — <span className="font-mono-tabular">{activePrice} ج.م</span>
                      </span>
                    </>
                  )}
                </button>
              )}

              {!isOwnedInLibrary && (
                <button
                  type="button"
                  onClick={() => {
                    onOpenReader(book, !book.isFreeEbook);
                    onClose();
                  }}
                  className="min-h-[48px] px-5 py-3 rounded-xl border border-[#DBD6CC] bg-white text-[#14181F] text-sm font-medium hover:bg-[#F6F5F2] transition-colors flex items-center justify-center gap-2 whitespace-nowrap"
                >
                  <BookOpen className="w-4 h-4 shrink-0" />
                  <span>{book.isFreeEbook ? 'قراءة مباشرة' : 'معاينة الفصل الأول'}</span>
                </button>
              )}
            </div>

            {/* Chapters Preview */}
            <div className="mt-8 pt-6 border-t border-[#EBE8E1]">
              <h3 className="text-sm font-semibold text-[#14181F] mb-3">فهرس الفصول المتاحة</h3>
              <ul className="divide-y divide-[#EBE8E1]">
                {book.chapters.map((chapter, idx) => (
                  <li key={chapter.index} className="py-3 flex items-center justify-between gap-4 text-sm">
                    <span className="text-[#14181F]">
                      <span className="font-mono-tabular text-[#5A606B] ml-2">
                        {String(idx + 1).padStart(2, '0')}.
                      </span>
                      {chapter.title}
                    </span>
                    <span className="text-xs text-[#5A606B] font-mono-tabular whitespace-nowrap shrink-0">
                      {chapter.readMinutes} د قراءة
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

import React, { useState } from 'react';
import { Check, ShoppingBag, Truck, X } from 'lucide-react';
import { CURRENCY_LABEL } from '../data/books';
import { Book, BookFormat } from '../types/book';
import { BookCover } from './BookCover';

interface BookDetailModalProps {
  book: Book | null;
  onClose: () => void;
  onAddToCart: (book: Book, format: BookFormat) => void;
}

export const BookDetailModal: React.FC<BookDetailModalProps> = ({
  book,
  onClose,
  onAddToCart,
}) => {
  const [justAdded, setJustAdded] = useState(false);

  if (!book) return null;

  const printPrice = book.printPrice > 0 ? book.printPrice : 150;

  const handleAddPrintBook = () => {
    onAddToCart(book, 'print');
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
        {/* Top Bar */}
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
          {/* Cover Column */}
          <div className="lg:col-span-5 lg:sticky lg:top-20">
            <div className="aspect-[3/4] w-full max-w-[260px] lg:max-w-none mx-auto rounded-xl overflow-hidden border border-[#EBE8E1]">
              <BookCover book={book} className="w-full h-full" />
            </div>
            {book.isbn && (
              <div className="mt-4 flex items-center justify-between text-xs text-[#5A606B] px-1">
                <span>ردمك (ISBN)</span>
                <span className="font-mono-tabular" dir="ltr">
                  {book.isbn}
                </span>
              </div>
            )}
          </div>

          {/* Physical Purchase Column */}
          <div className="lg:col-span-7 flex flex-col">
            <h2
              id="book-detail-title"
              className="font-serif-editorial text-2xl sm:text-3xl font-bold text-[#14181F] leading-snug text-balance"
            >
              {book.title}
            </h2>
            <p className="mt-1.5 text-sm font-medium text-[#5A606B]">{book.author}</p>

            <p className="mt-5 text-[15px] text-[#2A303B] leading-relaxed">{book.synopsis}</p>

            {/* Physical Book Price Card */}
            <div className="mt-6 pt-6 border-t border-[#EBE8E1]">
              <div className="p-4 rounded-xl border border-[#172A3D]/20 bg-[#FAF8F3] flex items-center justify-between gap-4">
                <div>
                  <div className="text-xs font-semibold text-[#172A3D]">
                    كتاب ورقي مطبوع (شحن لجميع المحافظات)
                  </div>
                  <div className="text-[11px] text-[#5A606B] mt-1 inline-flex items-center gap-1.5">
                    <Truck className="w-3.5 h-3.5 text-[#C45127]" />
                    <span>توصيل لباب المنزل — والدفع عند الاستلام متاح</span>
                  </div>
                </div>
                <div className="font-mono-tabular text-xl font-bold text-[#C45127] whitespace-nowrap">
                  {printPrice} {CURRENCY_LABEL}
                </div>
              </div>
            </div>

            {/* Primary Add to Cart Action */}
            <div className="mt-6">
              <button
                type="button"
                onClick={handleAddPrintBook}
                className="w-full min-h-[50px] px-6 py-3 rounded-xl bg-[#172A3D] text-white text-sm font-semibold hover:bg-[#162C49] transition-colors flex items-center justify-center gap-2 whitespace-nowrap"
              >
                {justAdded ? (
                  <>
                    <Check className="w-4 h-4 text-[#D89A34] shrink-0" />
                    <span>تمت الإضافة إلى السلة</span>
                  </>
                ) : (
                  <>
                    <ShoppingBag className="w-4 h-4 text-[#D89A34] shrink-0" />
                    <span>
                      أضف الكتاب للسلة —{' '}
                      <span className="font-mono-tabular">
                        {printPrice} {CURRENCY_LABEL}
                      </span>
                    </span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

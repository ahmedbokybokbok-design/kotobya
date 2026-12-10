import React from 'react';
import {
  BookOpen,
  Edit3,
  LogIn,
  LogOut,
  Receipt,
  ShieldCheck,
  Smartphone,
} from 'lucide-react';
import { User } from 'firebase/auth';
import { CURRENCY_LABEL } from '../data/books';
import { Book, BookOrder, LibraryItem, UserProfile } from '../types/book';
import { BookCover } from './BookCover';

interface LibraryViewProps {
  user: User | null;
  authReady: boolean;
  userProfile: UserProfile | null;
  books: Book[];
  libraryItems: LibraryItem[];
  orders: BookOrder[];
  onSignIn: () => void;
  onSignOut: () => void;
  onEditProfile: () => void;
  onOpenAdmin: () => void;
  onOpenReader: (book: Book, initialChapter: number) => void;
  onBrowseStore: () => void;
}

export const LibraryView: React.FC<LibraryViewProps> = ({
  user,
  authReady,
  userProfile,
  books,
  libraryItems,
  orders,
  onSignIn,
  onSignOut,
  onEditProfile,
  onOpenAdmin,
  onOpenReader,
  onBrowseStore,
}) => {
  const ownedBooks = libraryItems
    .map((item) => {
      const book = books.find((b) => b.id === item.bookId);
      return book ? { book, item } : null;
    })
    .filter((entry): entry is { book: Book; item: LibraryItem } => entry !== null);

  return (
    <section className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-8 lg:py-12 space-y-10">
      {/* Account & Customer Info Header */}
      <div className="bg-white border border-[#E7E1D6] rounded-2xl p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-5">
        <div>
          <h1 className="font-serif-editorial text-2xl sm:text-3xl font-bold text-[#172A3D]">
            مكتبتي الرقمية وحسابي
          </h1>
          <p className="mt-1 text-sm text-[#515C69]">
            {user
              ? `مرحباً ${userProfile?.displayName || user.displayName || user.email} — كتبك وتقدم القراءة متزامنة تلقائياً عبر أجهزتك.`
              : 'سجّل دخولك بحساب Google لاستكمال بيانات التوصيل، حفظ طلباتك، ومزامنة مكتبتك.'}
          </p>
          {user && userProfile && (
            <div className="mt-2.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[#515C69]">
              <span>
                الهاتف:{' '}
                <strong className="font-mono-tabular text-[#172A3D]" dir="ltr">
                  {userProfile.phone || 'غير مسجل'}
                </strong>
              </span>
              {userProfile.secondaryPhone && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>
                    الاحتياطي:{' '}
                    <strong className="font-mono-tabular text-[#172A3D]" dir="ltr">
                      {userProfile.secondaryPhone}
                    </strong>
                  </span>
                </>
              )}
              <span aria-hidden="true">·</span>
              <span>
                المحافظة: <strong className="text-[#172A3D]">{userProfile.governorate || 'غير محددة'}</strong>
              </span>
            </div>
          )}
        </div>

        {authReady && (
          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            {user ? (
              <>
                <button
                  type="button"
                  onClick={onEditProfile}
                  className="min-h-[44px] px-4 py-2 rounded-xl bg-[#172A3D] text-[#FAF8F3] text-xs font-semibold hover:bg-[#11202F] transition-colors inline-flex items-center gap-1.5 whitespace-nowrap"
                >
                  <Edit3 className="w-4 h-4 text-[#D89A34]" />
                  <span>{userProfile?.profileCompleted ? 'تعديل بياناتي' : 'استكمال بيانات العميل'}</span>
                </button>
                <button
                  type="button"
                  onClick={onOpenAdmin}
                  className="min-h-[44px] px-4 py-2 rounded-xl border border-[#D4CCC0] bg-[#FAF8F3] text-xs font-semibold text-[#172A3D] hover:bg-[#EFECE5] transition-colors inline-flex items-center gap-1.5 whitespace-nowrap"
                >
                  <ShieldCheck className="w-4 h-4 text-[#C45127]" />
                  <span>لوحة الإدارة</span>
                </button>
                <button
                  type="button"
                  onClick={onSignOut}
                  className="min-h-[44px] px-4 py-2 rounded-xl border border-[#E7E1D6] bg-white text-xs font-medium text-[#515C69] hover:text-[#172A3D] transition-colors inline-flex items-center gap-1.5 whitespace-nowrap"
                >
                  <LogOut className="w-4 h-4" />
                  <span>خروج</span>
                </button>
              </>
            ) : (
              <>
                <button
                  type="button"
                  onClick={onSignIn}
                  className="min-h-[44px] px-5 py-2.5 rounded-xl bg-[#172A3D] text-[#FAF8F3] text-sm font-semibold hover:bg-[#11202F] transition-colors inline-flex items-center gap-2 whitespace-nowrap"
                >
                  <LogIn className="w-4 h-4 text-[#D89A34]" />
                  <span>الدخول بحساب Google</span>
                </button>
                <button
                  type="button"
                  onClick={onOpenAdmin}
                  className="min-h-[44px] px-4 py-2.5 rounded-xl border border-[#D4CCC0] bg-[#FAF8F3] text-xs font-semibold text-[#172A3D] hover:bg-[#EFECE5] transition-colors inline-flex items-center gap-1.5 whitespace-nowrap"
                >
                  <ShieldCheck className="w-4 h-4 text-[#C45127]" />
                  <span>دخول الإدارة</span>
                </button>
              </>
            )}
          </div>
        )}
      </div>

      {/* Owned Books Grid */}
      <div>
        <div className="flex items-center justify-between mb-6">
          <h2 className="font-serif-editorial text-xl font-bold text-[#172A3D]">
            الكتب الجاهزة للقراءة ({ownedBooks.length})
          </h2>
          <span className="text-xs text-[#515C69] inline-flex items-center gap-1.5">
            <Smartphone className="w-3.5 h-3.5 text-[#C45127]" />
            <span>متاحة للقراءة دون اتصال</span>
          </span>
        </div>

        {ownedBooks.length === 0 ? (
          <div className="bg-white border border-[#E7E1D6] rounded-2xl p-10 text-center">
            <BookOpen className="w-10 h-10 mx-auto text-[#B5AFA4] mb-3" />
            <p className="font-serif-editorial text-xl font-bold text-[#172A3D]">
              مكتبتك بانتظار كتابك الأول
            </p>
            <p className="mt-2 text-sm text-[#515C69]">
              تصفح المتجر واقتنِ الكتب الورقية والإلكترونية أو أضف الكتب المجانية مباشرة.
            </p>
            <button
              type="button"
              onClick={onBrowseStore}
              className="mt-5 min-h-[44px] px-6 py-2.5 rounded-xl bg-[#172A3D] text-[#FAF8F3] text-sm font-semibold hover:bg-[#11202F] transition-colors"
            >
              استكشاف المتجر
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {ownedBooks.map(({ book, item }) => (
              <div
                key={book.id}
                className="bg-white border border-[#E7E1D6] rounded-2xl p-5 flex gap-4 items-stretch hover:border-[#C9C1B3] transition-colors"
              >
                <div className="w-24 aspect-[3/4] rounded-xl overflow-hidden border border-[#E7E1D6] shrink-0">
                  <BookCover book={book} className="w-full h-full" />
                </div>
                <div className="flex-1 min-w-0 flex flex-col justify-between">
                  <div>
                    <p className="text-xs text-[#515C69]">{book.category}</p>
                    <h3 className="font-serif-editorial text-lg font-bold text-[#172A3D] leading-snug mt-0.5 line-clamp-2">
                      {book.title}
                    </h3>
                    <p className="text-xs text-[#515C69] mt-1">{book.author}</p>
                  </div>

                  <div className="mt-4 space-y-2.5">
                    <div>
                      <div className="flex items-center justify-between text-[11px] text-[#515C69] mb-1">
                        <span>تقدم القراءة</span>
                        <span className="font-mono-tabular font-semibold text-[#172A3D]">
                          {item.progressPercent}%
                        </span>
                      </div>
                      <div className="h-1.5 w-full bg-[#E7E1D6] rounded-full overflow-hidden">
                        <div
                          className="h-full bg-[#172A3D] rounded-full transition-all"
                          style={{ width: `${item.progressPercent}%` }}
                        />
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => onOpenReader(book, item.currentChapter)}
                      className="w-full min-h-[40px] py-2 px-3 rounded-xl bg-[#172A3D] text-[#FAF8F3] text-xs font-semibold hover:bg-[#11202F] transition-colors flex items-center justify-center gap-1.5"
                    >
                      <BookOpen className="w-3.5 h-3.5 text-[#D89A34]" />
                      <span>
                        {item.progressPercent > 0 ? 'متابعة القراءة' : 'ابدأ القراءة'}
                      </span>
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Order History with WhatsApp re-send */}
      {orders.length > 0 && (
        <div className="pt-4 border-t border-[#E7E1D6]">
          <h2 className="font-serif-editorial text-xl font-bold text-[#172A3D] mb-4 flex items-center gap-2">
            <Receipt className="w-5 h-5 text-[#C45127]" />
            <span>سجل الطلبات ({orders.length})</span>
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {orders.map((order) => (
              <div
                key={order.orderId}
                className="bg-white border border-[#E7E1D6] rounded-xl p-4 flex flex-col justify-between gap-3"
              >
                <div className="flex items-start justify-between gap-4">
                  <div>
                    <div className="text-sm font-semibold text-[#172A3D]">
                      طلب{' '}
                      <span className="font-mono-tabular" dir="ltr">
                        #{order.orderId}
                      </span>
                    </div>
                    <div className="text-xs text-[#515C69] mt-1">
                      <span className="font-mono-tabular">{order.itemCount}</span> كتاب ·{' '}
                      {order.paymentMethod === 'cod' ? 'الدفع عند الاستلام' : 'بطاقة إلكترونية'} ·{' '}
                      {order.status === 'delivered'
                        ? 'تم التوصيل'
                        : order.status === 'preparing'
                        ? 'قيد التجهيز'
                        : 'تم التأكيد'}
                    </div>
                  </div>
                  <div className="font-mono-tabular text-sm font-bold text-[#C45127] whitespace-nowrap">
                    {order.totalAmount} {CURRENCY_LABEL}
                  </div>
                </div>

                <div className="pt-2 border-t border-[#E7E1D6] text-[11px] text-[#515C69] space-y-1">
                  <p className="truncate">{order.itemsSummary}</p>
                  <p className="truncate text-[#8B8F96]">
                    {order.governorate} — {order.address}
                    {order.landmark ? ` (${order.landmark})` : ''}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </section>
  );
};

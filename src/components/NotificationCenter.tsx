import React from 'react';
import {
  Bell,
  BellRing,
  CheckCheck,
  PackageCheck,
  Sparkles,
  X,
} from 'lucide-react';
import { CURRENCY_LABEL, getFormatPrice } from '../data/books';
import { Book } from '../types/book';
import { NotificationPermissionStatus } from '../utils/notifications';
import { BookCover } from './BookCover';

export interface LiveToastItem {
  id: string;
  kind: 'order' | 'book';
  title: string;
  subtitle: string;
  detailLines?: string[];
  actionLabel: string;
  onAction: () => void;
}

interface LiveNotificationToastProps {
  toast: LiveToastItem | null;
  onDismiss: () => void;
}

export const LiveNotificationToast: React.FC<LiveNotificationToastProps> = ({
  toast,
  onDismiss,
}) => {
  if (!toast) return null;

  const isOrder = toast.kind === 'order';

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed top-14 lg:top-20 left-3 right-3 sm:left-auto sm:right-6 sm:w-[400px] z-50 animate-in fade-in slide-in-from-top-3 duration-200"
    >
      <div
        className={`rounded-2xl border shadow-xl p-4 ${
          isOrder
            ? 'bg-[#172A3D] text-[#FAF8F3] border-[#D89A34]'
            : 'bg-white text-[#172A3D] border-[#D89A34]'
        }`}
      >
        <div className="flex items-start gap-3">
          <div
            className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
              isOrder
                ? 'bg-[#D89A34] text-[#172A3D]'
                : 'bg-[#C45127]/10 text-[#C45127]'
            }`}
          >
            {isOrder ? (
              <PackageCheck className="w-5 h-5" />
            ) : (
              <Sparkles className="w-5 h-5" />
            )}
          </div>

          <div className="flex-1 min-w-0">
            <div className="flex items-start justify-between gap-2">
              <p className="text-sm font-bold leading-snug">{toast.title}</p>
              <button
                type="button"
                onClick={onDismiss}
                aria-label="إغلاق التنبيه"
                className={`p-1 rounded-lg transition-colors shrink-0 ${
                  isOrder
                    ? 'text-[#D6D9DF] hover:bg-white/10'
                    : 'text-[#515C69] hover:bg-[#FAF8F3]'
                }`}
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <p
              className={`text-xs mt-1 leading-relaxed ${
                isOrder ? 'text-[#D6D9DF]' : 'text-[#515C69]'
              }`}
            >
              {toast.subtitle}
            </p>

            {toast.detailLines && toast.detailLines.length > 0 && (
              <ul
                className={`mt-2 space-y-1 rounded-xl p-2.5 text-[11px] leading-snug ${
                  isOrder
                    ? 'bg-white/10 text-[#FAF8F3]'
                    : 'bg-[#FAF8F3] border border-[#E7E1D6] text-[#172A3D]'
                }`}
              >
                {toast.detailLines.slice(0, 4).map((line, idx) => (
                  <li key={idx} className="truncate">
                    {line}
                  </li>
                ))}
                {toast.detailLines.length > 4 && (
                  <li className="opacity-80">
                    + {toast.detailLines.length - 4} كتب أخرى...
                  </li>
                )}
              </ul>
            )}

            <div className="mt-3 flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  toast.onAction();
                  onDismiss();
                }}
                className={`min-h-[36px] px-3.5 py-1.5 rounded-xl text-xs font-bold transition-colors ${
                  isOrder
                    ? 'bg-[#D89A34] text-[#172A3D] hover:bg-[#E5A942]'
                    : 'bg-[#172A3D] text-[#FAF8F3] hover:bg-[#11202F]'
                }`}
              >
                {toast.actionLabel}
              </button>
              <button
                type="button"
                onClick={onDismiss}
                className={`min-h-[36px] px-3 py-1.5 rounded-xl text-xs font-medium ${
                  isOrder
                    ? 'text-[#D6D9DF] hover:text-white'
                    : 'text-[#515C69] hover:text-[#172A3D]'
                }`}
              >
                إخفاء
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

interface CustomerUpdatesModalProps {
  isOpen: boolean;
  onClose: () => void;
  latestBooks: Book[];
  unreadBookIds: Set<string>;
  permissionStatus: NotificationPermissionStatus;
  onEnableNotifications: () => Promise<void>;
  onSelectBook: (book: Book) => void;
  onMarkAllRead: () => void;
}

export const CustomerUpdatesModal: React.FC<CustomerUpdatesModalProps> = ({
  isOpen,
  onClose,
  latestBooks,
  unreadBookIds,
  permissionStatus,
  onEnableNotifications,
  onSelectBook,
  onMarkAllRead,
}) => {
  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 backdrop-blur-xs p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="customer-updates-title"
    >
      <div className="w-full sm:max-w-lg max-h-[88vh] flex flex-col bg-[#FAF8F3] border border-[#E7E1D6] rounded-t-3xl sm:rounded-2xl shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="px-5 py-4 bg-white border-b border-[#E7E1D6] flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-[#172A3D] text-[#D89A34] flex items-center justify-center shrink-0">
              <Bell className="w-4 h-4" />
            </div>
            <div>
              <h2
                id="customer-updates-title"
                className="font-serif-editorial text-lg font-bold text-[#172A3D]"
              >
                إشعارات الكتب الجديدة
              </h2>
              <p className="text-[11px] text-[#515C69]">
                تابع أحدث الإصدارات والكتب المضافة لمتجر كتبيا فور وصولها
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="إغلاق الإشعارات"
            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-[#515C69] hover:bg-[#FAF8F3]"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Mobile Push Permission Card */}
        <div className="p-4 border-b border-[#E7E1D6] bg-white/70">
          {permissionStatus === 'granted' ? (
            <div className="flex items-center justify-between gap-3 rounded-xl bg-[#16A34A]/10 border border-[#16A34A]/30 px-3.5 py-2.5">
              <div className="flex items-center gap-2 text-xs font-bold text-[#15803D]">
                <BellRing className="w-4 h-4 shrink-0" />
                <span>إشعارات الموبايل مفعّلة — ستصلك التنبيهات فور إضافة كتب جديدة</span>
              </div>
            </div>
          ) : permissionStatus === 'denied' ? (
            <div className="rounded-xl bg-amber-50 border border-amber-200 px-3.5 py-2.5 text-xs text-amber-900 leading-relaxed">
              إشعارات المتصفح محظورة حالياً على هذا الجهاز. لتفعيلها افتح إعدادات الموقع في المتصفح واسمح بالإشعارات.
            </div>
          ) : permissionStatus === 'unsupported' ? (
            <div className="rounded-xl bg-[#EFECE5] px-3.5 py-2.5 text-xs text-[#515C69] leading-relaxed">
              ثبّت تطبيق كتبيا على الشاشة الرئيسية بهاتفك لمتابعة التنبيهات، أو تصفح أحدث الإصدارات هنا مباشرة.
            </div>
          ) : (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-[#172A3D] text-[#FAF8F3] px-4 py-3">
              <div className="text-xs leading-relaxed">
                <p className="font-bold text-[#D89A34]">فعّل إشعارات الجديد على موبايلك</p>
                <p className="text-[#D6D9DF] mt-0.5">
                  احصل على تنبيه فوري عند طرح أي كتاب أو رواية جديدة
                </p>
              </div>
              <button
                type="button"
                onClick={onEnableNotifications}
                className="min-h-[38px] px-4 py-1.5 rounded-xl bg-[#D89A34] text-[#172A3D] text-xs font-bold hover:bg-[#E5A942] transition-colors whitespace-nowrap"
              >
                تفعيل الإشعارات
              </button>
            </div>
          )}
        </div>

        {/* Latest Books Feed */}
        <div className="flex-1 overflow-y-auto p-4 space-y-2.5">
          {latestBooks.length === 0 ? (
            <div className="py-10 text-center text-sm text-[#515C69]">
              لا توجد إصدارات جديدة مضافة حالياً.
            </div>
          ) : (
            latestBooks.map((book) => {
              const isUnread = unreadBookIds.has(book.id);
              const price = getFormatPrice(book, 'print');
              return (
                <button
                  key={book.id}
                  type="button"
                  onClick={() => {
                    onSelectBook(book);
                    onClose();
                  }}
                  className={`w-full text-right p-3 rounded-2xl border transition-colors flex items-center gap-3 ${
                    isUnread
                      ? 'bg-white border-[#D89A34] shadow-xs'
                      : 'bg-white/80 border-[#E7E1D6] hover:bg-white'
                  }`}
                >
                  <div className="w-12 h-16 rounded-lg overflow-hidden border border-[#E7E1D6] shrink-0">
                    <BookCover book={book} className="w-full h-full" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2">
                      {isUnread && (
                        <span className="px-2 py-0.5 rounded-md bg-[#C45127] text-white text-[10px] font-bold shrink-0">
                          جديد
                        </span>
                      )}
                      <span className="text-[11px] text-[#515C69] truncate">
                        {book.category}
                      </span>
                    </div>
                    <h3 className="font-serif-editorial text-sm font-bold text-[#172A3D] truncate mt-0.5">
                      {book.title}
                    </h3>
                    <p className="text-xs text-[#515C69] truncate">{book.author}</p>
                  </div>
                  <div className="text-left shrink-0">
                    <div className="font-mono-tabular text-xs font-bold text-[#C45127]">
                      {price} {CURRENCY_LABEL}
                    </div>
                    <span className="text-[10px] text-[#515C69]">عرض الكتاب</span>
                  </div>
                </button>
              );
            })
          )}
        </div>

        {/* Footer */}
        {unreadBookIds.size > 0 && (
          <div className="px-5 py-3 bg-white border-t border-[#E7E1D6] flex justify-end">
            <button
              type="button"
              onClick={onMarkAllRead}
              className="min-h-[38px] px-4 py-1.5 rounded-xl border border-[#D4CCC0] text-xs font-semibold text-[#172A3D] hover:bg-[#FAF8F3] inline-flex items-center gap-1.5"
            >
              <CheckCheck className="w-4 h-4 text-[#16A34A]" />
              <span>تحديد الكل كمقروء</span>
            </button>
          </div>
        )}
      </div>
    </div>
  );
};

import React, { useState } from 'react';
import { Download, Smartphone, Share, X, WifiOff, CheckCircle2 } from 'lucide-react';
import { KOTOBYA_APP_ICON_IMAGE, KOTOBYA_SITE_URL } from '../data/books';
import { useOnlineStatus, usePWAInstall } from '../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  variant?: 'primary' | 'compact' | 'card';
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({ variant = 'primary' }) => {
  const {
    isInstallable,
    isInstalled,
    isIOS,
    isInIframe,
    isInstalling,
    directInstallUrl,
    install,
  } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);

  if (isInstalled) {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#172A3D] whitespace-nowrap shrink-0">
        <Smartphone className="w-4 h-4 text-[#D89A34]" />
        <span>مثبّت كتطبيق</span>
      </span>
    );
  }

  const handleClick = async () => {
    // 1. Direct native install when prompt is ready
    if (isInstallable || (typeof window !== 'undefined' && window.__kotobyaDeferredPrompt)) {
      const outcome = await install();
      if (outcome !== 'unavailable') {
        return;
      }
    }

    // 2. If Service Worker is finishing activation, wait briefly for beforeinstallprompt
    if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator && !isIOS) {
      try {
        await Promise.race([
          navigator.serviceWorker.ready,
          new Promise((resolve) => setTimeout(resolve, 350)),
        ]);
        if (typeof window !== 'undefined' && window.__kotobyaDeferredPrompt) {
          const outcome = await install();
          if (outcome !== 'unavailable') {
            return;
          }
        }
      } catch {
        // fallback to guide
      }
    }

    setShowGuide(true);
  };

  const buttonClasses =
    variant === 'compact'
      ? 'inline-flex items-center justify-center gap-1.5 px-3 py-1.5 min-h-[38px] rounded-lg border border-[#D89A34] bg-[#172A3D] text-[#FAF8F3] text-xs font-medium hover:bg-[#11202F] transition-colors whitespace-nowrap shrink-0'
      : 'inline-flex items-center justify-center gap-2 px-5 py-3 min-h-[46px] rounded-xl border border-[#172A3D] bg-white text-[#172A3D] text-sm font-semibold hover:bg-[#172A3D] hover:text-[#FAF8F3] transition-colors whitespace-nowrap shrink-0';

  const label = isInstalling
    ? 'جاري التنزيل...'
    : variant === 'compact'
      ? 'تنزيل التطبيق'
      : 'تنزيل وتثبيت تطبيق كتبيا';

  return (
    <>
      {isInIframe && !isInstallable ? (
        <a
          href={directInstallUrl}
          target="_blank"
          rel="noopener noreferrer"
          className={buttonClasses}
          title="فتح صفحة التثبيت المباشر للتطبيق"
        >
          <Download className="w-4 h-4 shrink-0" />
          <span>{label}</span>
        </a>
      ) : (
        <button
          type="button"
          onClick={handleClick}
          disabled={isInstalling}
          className={buttonClasses}
        >
          <Download className="w-4 h-4 shrink-0" />
          <span>{label}</span>
        </button>
      )}

      {showGuide && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/55 backdrop-blur-xs p-0 sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="pwa-guide-title"
        >
          <div className="w-full sm:max-w-md bg-[#FAF8F3] border border-[#E7E1D6] rounded-t-3xl sm:rounded-2xl p-6 shadow-xl">
            <div className="w-10 h-1.5 bg-[#D4CCC0] rounded-full mx-auto mb-4 sm:hidden" />
            <div className="flex items-start justify-between gap-4">
              <div className="flex items-center gap-3">
                <img
                  src={KOTOBYA_APP_ICON_IMAGE}
                  alt="أيقونة تطبيق كتبيا"
                  referrerPolicy="no-referrer"
                  className="w-12 h-12 rounded-xl object-cover border border-[#E7E1D6] shrink-0"
                />
                <div>
                  <h3
                    id="pwa-guide-title"
                    className="font-serif-editorial text-xl font-bold text-[#172A3D]"
                  >
                    {isIOS ? 'تثبيت كتبيا على iPhone و iPad' : 'تثبيت كتبيا كتطبيق جوال'}
                  </h3>
                  <p className="text-xs text-[#515C69] mt-0.5">
                    متاح على الجوال والموقع الرسمي kotobya.web.app
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                aria-label="إغلاق نافذة التثبيت"
                className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-[#515C69] hover:bg-[#EFECE5] transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {isInstallable && (
              <div className="mt-4 p-3 rounded-xl bg-[#D89A34]/15 border border-[#D89A34] flex items-center justify-between gap-3">
                <span className="text-xs font-bold text-[#172A3D]">
                  التطبيق جاهز للتثبيت المباشر الآن
                </span>
                <button
                  type="button"
                  onClick={async () => {
                    const outcome = await install();
                    if (outcome === 'accepted') {
                      setShowGuide(false);
                    }
                  }}
                  className="min-h-[40px] px-4 py-2 rounded-lg bg-[#172A3D] text-[#FAF8F3] text-xs font-bold hover:bg-[#11202F] transition-colors inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
                >
                  <Download className="w-4 h-4 text-[#D89A34]" />
                  <span>تنزيل مباشر</span>
                </button>
              </div>
            )}

            {isIOS ? (
              <ol className="mt-5 space-y-3 text-sm text-[#172A3D] bg-white p-4 rounded-xl border border-[#E7E1D6]">
                <li className="flex items-start gap-3">
                  <span className="font-mono-tabular font-semibold text-[#C45127]">01.</span>
                  <span>
                    اضغط على زر{' '}
                    <strong className="inline-flex items-center gap-1">
                      المشاركة <Share className="w-3.5 h-3.5 inline" />
                    </strong>{' '}
                    في شريط متصفح Safari بالأسفل.
                  </span>
                </li>
                <li className="flex items-start gap-3">
                  <span className="font-mono-tabular font-semibold text-[#C45127]">02.</span>
                  <span>
                    اسحب القائمة للأسفل واختر{' '}
                    <strong>إضافة إلى الشاشة الرئيسية (Add to Home Screen)</strong>.
                  </span>
                </li>
                <li className="flex items-start gap-3">
                  <span className="font-mono-tabular font-semibold text-[#C45127]">03.</span>
                  <span>
                    اضغط <strong>إضافة (Add)</strong> ليظهر تطبيق كتبيا على شاشة هاتفك فوراً.
                  </span>
                </li>
              </ol>
            ) : (
              <ol className="mt-5 space-y-3 text-sm text-[#172A3D] bg-white p-4 rounded-xl border border-[#E7E1D6]">
                <li className="flex items-start gap-3">
                  <span className="font-mono-tabular font-semibold text-[#C45127]">01.</span>
                  <span>افتح قائمة المتصفح (النقاط الثلاث أعلى الشاشة في Chrome أو Edge).</span>
                </li>
                <li className="flex items-start gap-3">
                  <span className="font-mono-tabular font-semibold text-[#C45127]">02.</span>
                  <span>
                    اختر <strong>تثبيت التطبيق (Install App)</strong> أو{' '}
                    <strong>الإضافة للشاشة الرئيسية</strong>.
                  </span>
                </li>
                <li className="flex items-start gap-3">
                  <span className="font-mono-tabular font-semibold text-[#C45127]">03.</span>
                  <span>استمتع بمتجر كتبيا وقارئ الكتب بملء الشاشة وحتى دون اتصال.</span>
                </li>
              </ol>
            )}

            <div className="mt-5 flex items-center gap-2.5">
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                className="flex-1 min-h-[44px] py-2.5 bg-[#172A3D] text-[#FAF8F3] text-sm font-semibold rounded-xl hover:bg-[#11202F] transition-colors"
              >
                فهمت، المتابعة
              </button>
              <a
                href={KOTOBYA_SITE_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="min-h-[44px] px-4 py-2.5 rounded-xl border border-[#D89A34] bg-[#D89A34]/15 text-[#172A3D] text-xs font-semibold flex items-center justify-center whitespace-nowrap"
              >
                فتح الموقع الرسمي
              </a>
            </div>
          </div>
        </div>
      )}
    </>
  );
};

export const DirectInstallBanner: React.FC = () => {
  const { isInstallable, isInstalled, isInIframe, isInstallQuery, isInstalling, install } =
    usePWAInstall();
  const [dismissed, setDismissed] = useState(false);

  if (dismissed || isInstalled || isInIframe || !isInstallQuery || !isInstallable) {
    return null;
  }

  return (
    <div className="bg-[#D89A34] text-[#172A3D] border-b border-[#C48520]">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-2.5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 text-sm font-bold">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>تطبيق كتبيا جاهز للتنزيل والتثبيت المباشر على جهازك</span>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={isInstalling}
            onClick={async () => {
              const res = await install();
              if (res === 'accepted') {
                setDismissed(true);
              }
            }}
            className="min-h-[38px] px-4 py-1.5 rounded-lg bg-[#172A3D] text-[#FAF8F3] text-xs font-bold hover:bg-[#11202F] transition-colors inline-flex items-center gap-1.5 whitespace-nowrap"
          >
            <Download className="w-4 h-4 text-[#D89A34]" />
            <span>{isInstalling ? 'جاري التنزيل...' : 'تنزيل وتثبيت الآن'}</span>
          </button>
          <button
            type="button"
            onClick={() => setDismissed(true)}
            aria-label="إغلاق شريط التثبيت"
            className="p-1.5 rounded-lg hover:bg-[#172A3D]/10"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );
};

export const OfflineIndicator: React.FC = () => {
  const isOnline = useOnlineStatus();

  if (isOnline) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed bottom-16 lg:bottom-4 right-4 z-50 flex items-center gap-2 rounded-xl bg-[#172A3D] text-[#FAF8F3] px-4 py-2.5 text-xs font-medium shadow-lg border border-[#D89A34]/40"
    >
      <WifiOff className="w-4 h-4 text-[#E29B35] shrink-0" />
      <span>وضع عدم الاتصال — كتب كتبيا المحفوظة متاحة للقراءة</span>
    </div>
  );
};

import React from 'react';

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      message: error.message || 'حدث خطأ غير متوقع أثناء تشغيل التطبيق.',
    };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo) {
    console.error('Application ErrorBoundary:', error, info);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div
          dir="rtl"
          className="min-h-screen bg-[#FAF8F3] text-[#172A3D] flex items-center justify-center p-6"
        >
          <div className="max-w-md w-full bg-white border border-[#E7E1D6] rounded-2xl p-8 text-center">
            <h1 className="font-serif-editorial text-2xl font-bold mb-3">
              تعذر عرض هذه الصفحة مؤقتاً
            </h1>
            <p className="text-sm text-[#515C69] leading-relaxed mb-6">
              واجه تطبيق كتبيا مشكلة في الاتصال أو الصلاحيات. يمكنك إعادة تحميل التطبيق للمتابعة.
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="px-6 py-2.5 bg-[#172A3D] text-[#FAF8F3] text-sm font-medium rounded-xl hover:bg-[#11202F] transition-colors min-h-[44px]"
            >
              إعادة تحميل التطبيق
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}

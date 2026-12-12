import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  Bell,
  BellRing,
  BookPlus,
  Check,
  CheckCheck,
  CheckCircle2,
  Copy,
  Download,
  FileSpreadsheet,
  KeyRound,
  Library,
  LogOut,
  MapPin,
  MessageCircle,
  PackageCheck,
  Phone,
  Search,
  ShieldAlert,
  Trash2,
  Upload,
} from 'lucide-react';
import {
  User,
  sendEmailVerification,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
} from 'firebase/auth';
import {
  deleteDoc,
  doc,
  serverTimestamp,
  setDoc,
  updateDoc,
  writeBatch,
} from 'firebase/firestore';
import * as XLSX from 'xlsx';
import {
  auth,
  db,
  googleProvider,
  handleFirestoreError,
  OperationType,
} from '../firebase';
import {
  ADMIN_EMAIL,
  BOOKS_CATALOG,
  BOOK_CATEGORIES,
  CURRENCY_LABEL,
  KOTOBYA_LOGO_IMAGE,
  buildCustomerConfirmationWhatsAppMessage,
  buildCustomerWhatsAppConfirmUrl,
  buildOrderWhatsAppUrl,
  getOrderBreakdown,
} from '../data/books';
import { Book, BookCategory, BookOrder } from '../types/book';
import { NotificationPermissionStatus } from '../utils/notifications';

type AdminTab = 'single' | 'excel' | 'catalog' | 'orders';

interface ParsedExcelRow {
  rowNumber: number;
  id: string;
  title: string;
  author: string;
  category: BookCategory;
  year: number;
  pages: number;
  isbn: string;
  ebookPrice: number;
  printPrice: number;
  bundlePrice: number;
  isFreeEbook: boolean;
  editorialNote: string;
  coverUrl: string;
  synopsis: string;
  sampleChapterTitle: string;
  sampleChapterBody: string;
  valid: boolean;
  errorReason?: string;
}

interface AdminDashboardProps {
  user: User | null;
  isAuthorizedAdmin: boolean;
  cloudBooks: Book[];
  adminOrders: BookOrder[];
  ordersLoading: boolean;
  requestedTab?: AdminTab;
  unseenOrderIds: Set<string>;
  notificationPermission: NotificationPermissionStatus;
  onEnableAdminNotifications: () => Promise<void>;
  onTestAdminNotification: () => Promise<void>;
  onMarkOrdersSeen: () => void;
  onClose: () => void;
}

const VALID_CATEGORIES: BookCategory[] = [
  'روايات',
  'كتب علمية',
  'كتب أطفال',
  'تاريخ',
  'تنمية ذاتية',
];

function sanitizeBookId(raw: string, fallbackIndex: number): string {
  const cleaned = raw
    .toLowerCase()
    .replace(/[^a-z0-9_\-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
  if (cleaned.length >= 3) return cleaned;
  return `book_${Date.now().toString(36)}_${fallbackIndex}`;
}

function normalizeCategory(raw: unknown): BookCategory {
  const text = String(raw || '').trim();
  if (VALID_CATEGORIES.includes(text as BookCategory)) {
    return text as BookCategory;
  }
  if (text.includes('علم')) return 'كتب علمية';
  if (text.includes('طفل') || text.includes('أطفال')) return 'كتب أطفال';
  if (text.includes('تاريخ')) return 'تاريخ';
  if (text.includes('تنم') || text.includes('ذات')) return 'تنمية ذاتية';
  return 'روايات';
}

export const AdminDashboard: React.FC<AdminDashboardProps> = ({
  user,
  isAuthorizedAdmin,
  cloudBooks,
  adminOrders,
  ordersLoading,
  requestedTab,
  unseenOrderIds,
  notificationPermission,
  onEnableAdminNotifications,
  onTestAdminNotification,
  onMarkOrdersSeen,
  onClose,
}) => {
  const [activeTab, setActiveTab] = useState<AdminTab>(requestedTab || 'orders');

  const allLookupBooks = useMemo(
    () => [...cloudBooks, ...BOOKS_CATALOG],
    [cloudBooks]
  );

  // Sync external tab request (e.g. clicking an order notification toast)
  useEffect(() => {
    if (requestedTab) {
      setActiveTab(requestedTab);
    }
  }, [requestedTab]);

  // Login form state (User/Email + Password)
  const [loginEmail, setLoginEmail] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [authLoading, setAuthLoading] = useState(false);
  const [authError, setAuthError] = useState('');
  const [verificationSent, setVerificationSent] = useState(false);

  // Single book form state
  const [title, setTitle] = useState('');
  const [author, setAuthor] = useState('');
  const [category, setCategory] = useState<BookCategory>('روايات');
  const [year, setYear] = useState(2026);
  const [pages, setPages] = useState(240);
  const [isbn, setIsbn] = useState('');
  const [printPrice, setPrintPrice] = useState(200);
  const [editorialNote, setEditorialNote] = useState('');
  const [coverUrl, setCoverUrl] = useState('');
  const [synopsis, setSynopsis] = useState('');
  const [singleSaving, setSingleSaving] = useState(false);
  const [singleFeedback, setSingleFeedback] = useState('');

  // Excel batch import state
  const [excelRows, setExcelRows] = useState<ParsedExcelRow[]>([]);
  const [excelFileName, setExcelFileName] = useState('');
  const [excelUploading, setExcelUploading] = useState(false);
  const [excelFeedback, setExcelFeedback] = useState('');

  // Catalog & Orders state
  const [catalogSearch, setCatalogSearch] = useState('');
  const [copiedOrderId, setCopiedOrderId] = useState<string | null>(null);
  const [deletingOrderId, setDeletingOrderId] = useState<string | null>(null);

  const pendingOrdersCount = useMemo(
    () => adminOrders.filter((ord) => ord.status !== 'delivered').length,
    [adminOrders]
  );

  const handleEmailLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError('');
    setAuthLoading(true);
    try {
      await signInWithEmailAndPassword(auth, loginEmail.trim(), loginPassword);
    } catch {
      setAuthError(
        'تعذر تسجيل الدخول. تأكد من صحة البريد وكلمة المرور وتفعيل خيار Email/Password في Firebase Console.'
      );
    } finally {
      setAuthLoading(false);
    }
  };

  const handleGoogleLogin = async () => {
    setAuthError('');
    setAuthLoading(true);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch {
      setAuthError('لم يكتمل تسجيل الدخول عبر Google.');
    } finally {
      setAuthLoading(false);
    }
  };

  const handleSingleBookSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !isAuthorizedAdmin) return;

    const cleanTitle = title.trim().slice(0, 160);
    const cleanAuthor = author.trim().slice(0, 100);
    const cleanSynopsis = synopsis.trim().slice(0, 1500);

    if (!cleanTitle || !cleanAuthor || !cleanSynopsis) {
      setSingleFeedback('يرجى إدخال عنوان الكتاب واسم المؤلف والنبذة.');
      return;
    }

    const bookId = sanitizeBookId(isbn || cleanTitle, 1);
    const bookPath = `books/${bookId}`;

    setSingleSaving(true);
    setSingleFeedback('');
    try {
      await setDoc(doc(db, 'books', bookId), {
        id: bookId,
        title: cleanTitle,
        author: cleanAuthor,
        category,
        year: Math.min(2100, Math.max(1900, Math.round(Number(year) || 2026))),
        pages: Math.min(5000, Math.max(1, Math.round(Number(pages) || 200))),
        isbn: isbn.trim().slice(0, 40),
        ebookPrice: 0,
        printPrice: Math.min(10000, Math.max(0, Number(printPrice) || 0)),
        bundlePrice: Math.min(10000, Math.max(0, Number(printPrice) || 0)),
        isFreeEbook: false,
        editorialNote: editorialNote.trim().slice(0, 60),
        coverUrl: coverUrl.trim().slice(0, 500),
        synopsis: cleanSynopsis,
        sampleChapterTitle: 'نبذة عن الكتاب',
        sampleChapterBody: cleanSynopsis,
        createdBy: user.uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      setSingleFeedback(`تم نشر الكتاب «${cleanTitle}» في المتجر بنجاح.`);
      setTitle('');
      setAuthor('');
      setIsbn('');
      setEditorialNote('');
      setCoverUrl('');
      setSynopsis('');
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, bookPath);
    } finally {
      setSingleSaving(false);
    }
  };

  const handleDownloadTemplate = () => {
    const sampleRows = [
      {
        id: 'sample-book-101',
        title: 'أيام في قرطبة',
        author: 'د. أحمد شوقي',
        category: 'تاريخ',
        year: 2026,
        pages: 280,
        isbn: '978-977-00-101-2',
        printPrice: 210,
        editorialNote: 'إصدار جديد',
        coverUrl: '',
        synopsis: 'دراسة تاريخية مشوقة عن الحياة الثقافية والمكتبات في الأندلس.',
      },
    ];
    const ws = XLSX.utils.json_to_sheet(sampleRows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Kotobya_Books');
    XLSX.writeFile(wb, 'kotobya_books_template.xlsx');
  };

  const handleExcelFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setExcelFeedback('');
    setExcelFileName(file.name);

    try {
      const buffer = await file.arrayBuffer();
      const workbook = XLSX.read(buffer, { type: 'array' });
      const firstSheet = workbook.SheetNames[0];
      if (!firstSheet) {
        setExcelFeedback('الملف لا يحتوي على أي أوراق بيانات.');
        return;
      }

      const rawJson = XLSX.utils.sheet_to_json<Record<string, unknown>>(
        workbook.Sheets[firstSheet],
        { defval: '' }
      );

      if (rawJson.length === 0) {
        setExcelFeedback('شيت الإكسل فارغ. يرجى إضافة صفوف الكتب ثم المحاولة.');
        return;
      }

      const parsed: ParsedExcelRow[] = rawJson.slice(0, 200).map((row, idx) => {
        const rawTitle = String(
          row.title ?? row['العنوان'] ?? row['اسم الكتاب'] ?? ''
        ).trim();
        const rawAuthor = String(
          row.author ?? row['المؤلف'] ?? row['الكاتب'] ?? ''
        ).trim();
        const rawCat = row.category ?? row['التصنيف'] ?? row['القسم'];
        const rawYear = Number(row.year ?? row['السنة'] ?? 2026);
        const rawPages = Number(row.pages ?? row['الصفحات'] ?? 200);
        const rawIsbn = String(row.isbn ?? row['ردمك'] ?? '').trim();
        const rawPrint = Number(
          row.printPrice ?? row['السعر_الورقي'] ?? row['السعر'] ?? row['سعر ورقي'] ?? 150
        );
        const cleanPrint = Math.min(10000, Math.max(1, rawPrint || 150));
        const rawNote = String(row.editorialNote ?? row['ملاحظة'] ?? '').trim();
        const rawCover = String(
          row.coverUrl ?? row['رابط_الغلاف'] ?? ''
        ).trim();
        const rawSynopsis = String(
          row.synopsis ?? row['النبذة'] ?? row['الوصف'] ?? ''
        ).trim();
        const rawChapTitle = String(
          row.sampleChapterTitle ?? row['عنوان_الفصل'] ?? 'الفصل الأول'
        ).trim();
        const rawChapBody = String(
          row.sampleChapterBody ?? row['نص_الفصل'] ?? rawSynopsis
        ).trim();

        const rawId = String(row.id ?? row.isbn ?? `excel_${idx + 1}_${rawTitle}`);
        const id = sanitizeBookId(rawId, idx + 1);

        let valid = true;
        let errorReason = '';
        if (!rawTitle) {
          valid = false;
          errorReason = 'اسم الكتاب مفقود';
        } else if (!rawAuthor) {
          valid = false;
          errorReason = 'اسم المؤلف مفقود';
        } else if (!rawSynopsis) {
          valid = false;
          errorReason = 'نبذة الكتاب مفقودة';
        }

        return {
          rowNumber: idx + 1,
          id,
          title: rawTitle.slice(0, 160),
          author: rawAuthor.slice(0, 100),
          category: normalizeCategory(rawCat),
          year: Math.min(2100, Math.max(1900, Math.round(rawYear || 2026))),
          pages: Math.min(5000, Math.max(1, Math.round(rawPages || 200))),
          isbn: rawIsbn.slice(0, 40),
          ebookPrice: 0,
          printPrice: cleanPrint,
          bundlePrice: cleanPrint,
          isFreeEbook: false,
          editorialNote: rawNote.slice(0, 60),
          coverUrl: rawCover.slice(0, 500),
          synopsis: rawSynopsis.slice(0, 1500),
          sampleChapterTitle: (rawChapTitle || 'الفصل الأول').slice(0, 160),
          sampleChapterBody: (rawChapBody || rawSynopsis || 'معاينة الكتاب').slice(0, 8000),
          valid,
          errorReason,
        };
      });

      setExcelRows(parsed);
    } catch {
      setExcelFeedback('تعذر قراءة ملف الإكسل. تأكد أن الصيغة .xlsx أو .xls أو .csv صالحة.');
    }
  };

  const validExcelRows = useMemo(() => excelRows.filter((r) => r.valid), [excelRows]);

  const handleImportValidExcelRows = async () => {
    if (!user || !isAuthorizedAdmin || validExcelRows.length === 0) return;

    setExcelUploading(true);
    setExcelFeedback('');
    try {
      const batch = writeBatch(db);
      for (const row of validExcelRows) {
        const ref = doc(db, 'books', row.id);
        batch.set(ref, {
          id: row.id,
          title: row.title,
          author: row.author,
          category: row.category,
          year: row.year,
          pages: row.pages,
          isbn: row.isbn,
          ebookPrice: row.ebookPrice,
          printPrice: row.printPrice,
          bundlePrice: row.bundlePrice,
          isFreeEbook: row.isFreeEbook,
          editorialNote: row.editorialNote,
          coverUrl: row.coverUrl,
          synopsis: row.synopsis,
          sampleChapterTitle: row.sampleChapterTitle,
          sampleChapterBody: row.sampleChapterBody,
          createdBy: user.uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      await batch.commit();
      setExcelFeedback(`تم رفع ${validExcelRows.length} كتاب إلى قاعدة البيانات بنجاح.`);
      setExcelRows([]);
      setExcelFileName('');
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'books');
    } finally {
      setExcelUploading(false);
    }
  };

  const handleDeleteCloudBook = async (bookId: string) => {
    if (!isAuthorizedAdmin) return;
    const bookPath = `books/${bookId}`;
    try {
      await deleteDoc(doc(db, 'books', bookId));
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, bookPath);
    }
  };

  const handleOrderStatusChange = async (
    orderId: string,
    status: BookOrder['status']
  ) => {
    if (!isAuthorizedAdmin) return;
    const orderPath = `orders/${orderId}`;
    try {
      await updateDoc(doc(db, 'orders', orderId), { status });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, orderPath);
    }
  };

  const handleDeleteOrder = async (orderId: string) => {
    if (!isAuthorizedAdmin) return;
    const orderPath = `orders/${orderId}`;
    setDeletingOrderId(orderId);
    try {
      await deleteDoc(doc(db, 'orders', orderId));
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, orderPath);
    } finally {
      setDeletingOrderId(null);
    }
  };

  const filteredCloudBooks = useMemo(() => {
    const q = catalogSearch.trim().toLowerCase();
    if (!q) return cloudBooks;
    return cloudBooks.filter(
      (b) =>
        b.title.toLowerCase().includes(q) ||
        b.author.toLowerCase().includes(q) ||
        b.category.toLowerCase().includes(q)
    );
  }, [cloudBooks, catalogSearch]);

  // 1. Auth Login Screen (Email/Password OR Google)
  if (!user) {
    return (
      <div className="min-h-[85vh] flex items-center justify-center px-4 py-10">
        <div className="w-full max-w-md bg-white border border-[#E7E1D6] rounded-2xl p-6 sm:p-8 shadow-sm">
          <div className="flex items-center justify-between mb-6">
            <div className="flex items-center gap-3">
              <img
                src={KOTOBYA_LOGO_IMAGE}
                alt="كتبيا"
                referrerPolicy="no-referrer"
                className="w-11 h-11 rounded-xl object-cover border border-[#E7E1D6]"
              />
              <div>
                <h1 className="font-serif-editorial text-2xl font-bold text-[#172A3D]">
                  لوحة إدارة كتبيا
                </h1>
                <p className="text-xs text-[#515C69]">رفع الكتب وإدارة الطلبات</p>
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="min-h-[40px] px-3 rounded-lg text-xs font-medium text-[#515C69] hover:bg-[#FAF8F3]"
            >
              العودة للمتجر
            </button>
          </div>

          <button
            type="button"
            disabled={authLoading}
            onClick={handleGoogleLogin}
            className="w-full min-h-[46px] px-4 py-2.5 rounded-xl bg-[#172A3D] text-[#FAF8F3] text-sm font-semibold hover:bg-[#11202F] transition-colors flex items-center justify-center gap-2"
          >
            <KeyRound className="w-4 h-4 text-[#D89A34]" />
            <span>دخول الإدارة بحساب Google</span>
          </button>

          <div className="my-5 flex items-center gap-3 text-xs text-[#8B8F96]">
            <div className="h-px flex-1 bg-[#E7E1D6]" />
            <span>أو بالبريد وكلمة المرور</span>
            <div className="h-px flex-1 bg-[#E7E1D6]" />
          </div>

          <form onSubmit={handleEmailLogin} className="space-y-4">
            <div>
              <label htmlFor="admin-email" className="block text-xs text-[#515C69] mb-1">
                البريد الإلكتروني (اليوزر)
              </label>
              <input
                id="admin-email"
                type="email"
                required
                dir="ltr"
                value={loginEmail}
                onChange={(e) => setLoginEmail(e.target.value)}
                placeholder="ahmedbokybokbok@gmail.com"
                className="w-full min-h-[44px] px-3.5 rounded-xl border border-[#D4CCC0] bg-[#FAF8F3] text-sm text-right text-[#172A3D] focus:outline-none focus:border-[#172A3D]"
              />
            </div>

            <div>
              <label htmlFor="admin-pass" className="block text-xs text-[#515C69] mb-1">
                كلمة المرور (الباسورد)
              </label>
              <input
                id="admin-pass"
                type="password"
                required
                dir="ltr"
                value={loginPassword}
                onChange={(e) => setLoginPassword(e.target.value)}
                placeholder="••••••••"
                className="w-full min-h-[44px] px-3.5 rounded-xl border border-[#D4CCC0] bg-[#FAF8F3] text-sm text-right text-[#172A3D] focus:outline-none focus:border-[#172A3D]"
              />
            </div>

            {authError && (
              <p className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2">
                {authError}
              </p>
            )}

            <button
              type="submit"
              disabled={authLoading}
              className="w-full min-h-[46px] py-2.5 rounded-xl border border-[#172A3D] bg-white text-[#172A3D] text-sm font-semibold hover:bg-[#FAF8F3] transition-colors disabled:opacity-60"
            >
              {authLoading ? 'جاري التحقق...' : 'تسجيل الدخول باليوزر والباسورد'}
            </button>
          </form>
        </div>
      </div>
    );
  }

  // 2. Signed in, but email not verified or not authorized admin
  if (!isAuthorizedAdmin) {
    return (
      <div className="min-h-[80vh] flex items-center justify-center px-4 py-10">
        <div className="w-full max-w-md bg-white border border-[#E7E1D6] rounded-2xl p-8 text-center">
          <ShieldAlert className="w-10 h-10 mx-auto text-[#C45127] mb-3" />
          <h2 className="font-serif-editorial text-2xl font-bold text-[#172A3D]">
            {!user.emailVerified
              ? 'يرجى تأكيد بريدك الإلكتروني أولاً'
              : 'هذا الحساب غير مصرح له بالإدارة'}
          </h2>
          <p className="mt-2 text-sm text-[#515C69] leading-relaxed">
            {!user.emailVerified
              ? `الحساب الحالي (${user.email}) يحتاج تأكيد البريد الإلكتروني لحماية قاعدة البيانات.`
              : `أنت مسجل حالياً بحساب (${user.email}). الدخول للوحة التحكم مخصص لحساب الإدارة (${ADMIN_EMAIL}).`}
          </p>

          <div className="mt-6 flex flex-col gap-2.5">
            {!user.emailVerified && (
              <button
                type="button"
                onClick={async () => {
                  await sendEmailVerification(user);
                  setVerificationSent(true);
                }}
                className="min-h-[44px] px-5 py-2.5 rounded-xl bg-[#172A3D] text-[#FAF8F3] text-sm font-semibold"
              >
                {verificationSent ? 'تم إرسال رابط التأكيد لبريدك' : 'إرسال رابط تأكيد البريد'}
              </button>
            )}
            <button
              type="button"
              onClick={() => signOut(auth)}
              className="min-h-[44px] px-5 py-2.5 rounded-xl border border-[#D4CCC0] text-sm font-semibold text-[#172A3D]"
            >
              تسجيل الخروج والدخول بحساب آخر
            </button>
            <button
              type="button"
              onClick={onClose}
              className="min-h-[40px] text-xs font-medium text-[#515C69]"
            >
              العودة للمتجر
            </button>
          </div>
        </div>
      </div>
    );
  }

  // 3. Full SaaS Admin Workspace
  const tabTitle: Record<AdminTab, string> = {
    single: 'إضافة كتاب واحد',
    excel: 'استيراد شيت إكسل',
    catalog: 'الكتب المرفوعة',
    orders: 'الطلبات والعملاء',
  };

  return (
    <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 lg:py-8">
      {/* Top Breadcrumb Bar */}
      <div className="bg-white border border-[#E7E1D6] rounded-2xl px-4 sm:px-5 py-3.5 mb-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2 text-sm">
          <span className="font-serif-editorial font-bold text-[#172A3D]">لوحة إدارة كتبيا</span>
          <span className="text-[#8B8F96]">/</span>
          <span className="font-semibold text-[#C45127]">{tabTitle[activeTab]}</span>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <span className="hidden sm:inline text-xs text-[#515C69] font-mono-tabular">
            {user.email}
          </span>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[40px] px-3.5 py-1.5 rounded-xl bg-[#172A3D] text-[#FAF8F3] text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap"
          >
            <ArrowRight className="w-3.5 h-3.5" />
            <span>عرض المتجر</span>
          </button>
          <button
            type="button"
            onClick={() => signOut(auth)}
            aria-label="خروج من الإدارة"
            className="min-h-[40px] px-3 py-1.5 rounded-xl border border-[#E7E1D6] text-xs font-medium text-[#515C69] hover:text-[#172A3D] inline-flex items-center gap-1"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>خروج</span>
          </button>
        </div>
      </div>

      {/* Admin Mobile Order Notifications Banner */}
      <div className="bg-[#172A3D] text-[#FAF8F3] rounded-2xl px-4 sm:px-5 py-3.5 mb-6 flex flex-wrap items-center justify-between gap-3 border border-[#D89A34]/40">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-[#D89A34] text-[#172A3D] flex items-center justify-center shrink-0">
            {notificationPermission === 'granted' ? (
              <BellRing className="w-5 h-5" />
            ) : (
              <Bell className="w-5 h-5" />
            )}
          </div>
          <div>
            <p className="text-xs sm:text-sm font-bold text-[#FAF8F3]">
              {notificationPermission === 'granted'
                ? 'إشعارات الموبايل للطلبات مفعّلة'
                : 'فعّل إشعارات الموبايل لتنبيهات الطلبات الجديدة'}
            </p>
            <p className="text-[11px] text-[#D6D9DF] mt-0.5">
              {pendingOrdersCount > 0
                ? `يوجد حالياً ${pendingOrdersCount} ${
                    pendingOrdersCount === 1 ? 'طلب بانتظار التوصيل' : 'طلبات بانتظار التوصيل'
                  }`
                : 'ستصلك إشعارات فورية بصوت وتنبيه على الهاتف فور تسجيل أي طلب جديد'}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {unseenOrderIds.size > 0 && (
            <button
              type="button"
              onClick={onMarkOrdersSeen}
              className="min-h-[38px] px-3.5 py-1.5 rounded-xl bg-white/10 text-[#FAF8F3] text-xs font-semibold hover:bg-white/20 transition-colors inline-flex items-center gap-1.5 whitespace-nowrap"
            >
              <CheckCheck className="w-4 h-4 text-[#D89A34]" />
              <span>تحديد الجديد كمقروء ({unseenOrderIds.size})</span>
            </button>
          )}

          {notificationPermission === 'granted' ? (
            <button
              type="button"
              onClick={onTestAdminNotification}
              className="min-h-[38px] px-4 py-1.5 rounded-xl bg-[#D89A34] text-[#172A3D] text-xs font-bold hover:bg-[#E5A942] transition-colors inline-flex items-center gap-1.5 whitespace-nowrap"
            >
              <BellRing className="w-4 h-4 shrink-0" />
              <span>تجربة إشعار الموبايل</span>
            </button>
          ) : notificationPermission === 'denied' ? (
            <span className="text-[11px] px-3 py-1.5 rounded-lg bg-amber-500/20 text-amber-200 border border-amber-400/30">
              اسمح بالإشعارات من إعدادات المتصفح
            </span>
          ) : (
            <button
              type="button"
              onClick={onEnableAdminNotifications}
              className="min-h-[38px] px-4 py-1.5 rounded-xl bg-[#D89A34] text-[#172A3D] text-xs font-bold hover:bg-[#E5A942] transition-colors inline-flex items-center gap-1.5 whitespace-nowrap"
            >
              <Bell className="w-4 h-4 shrink-0" />
              <span>تفعيل إشعارات الموبايل الآن</span>
            </button>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Sidebar Navigation (240px feel) */}
        <aside className="lg:col-span-3 bg-white border border-[#E7E1D6] rounded-2xl p-3 flex lg:flex-col gap-1.5 overflow-x-auto">
          <button
            type="button"
            onClick={() => setActiveTab('single')}
            className={`min-h-[44px] px-3.5 py-2.5 rounded-xl text-xs font-semibold flex items-center gap-2.5 whitespace-nowrap shrink-0 transition-colors ${
              activeTab === 'single'
                ? 'bg-[#172A3D] text-[#FAF8F3]'
                : 'text-[#515C69] hover:bg-[#FAF8F3] hover:text-[#172A3D]'
            }`}
          >
            <BookPlus className="w-4 h-4 shrink-0" />
            <span>رفع كتاب واحد</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('excel')}
            className={`min-h-[44px] px-3.5 py-2.5 rounded-xl text-xs font-semibold flex items-center gap-2.5 whitespace-nowrap shrink-0 transition-colors ${
              activeTab === 'excel'
                ? 'bg-[#172A3D] text-[#FAF8F3]'
                : 'text-[#515C69] hover:bg-[#FAF8F3] hover:text-[#172A3D]'
            }`}
          >
            <FileSpreadsheet className="w-4 h-4 shrink-0" />
            <span>استيراد شيت إكسل</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('catalog')}
            className={`min-h-[44px] px-3.5 py-2.5 rounded-xl text-xs font-semibold flex items-center justify-between gap-2.5 whitespace-nowrap shrink-0 transition-colors ${
              activeTab === 'catalog'
                ? 'bg-[#172A3D] text-[#FAF8F3]'
                : 'text-[#515C69] hover:bg-[#FAF8F3] hover:text-[#172A3D]'
            }`}
          >
            <span className="flex items-center gap-2.5">
              <Library className="w-4 h-4 shrink-0" />
              <span>الكتب المرفوعة</span>
            </span>
            <span className="font-mono-tabular text-[11px] opacity-80">{cloudBooks.length}</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('orders')}
            className={`min-h-[44px] px-3.5 py-2.5 rounded-xl text-xs font-semibold flex items-center justify-between gap-2.5 whitespace-nowrap shrink-0 transition-colors ${
              activeTab === 'orders'
                ? 'bg-[#172A3D] text-[#FAF8F3]'
                : 'text-[#515C69] hover:bg-[#FAF8F3] hover:text-[#172A3D]'
            }`}
          >
            <span className="flex items-center gap-2.5">
              <PackageCheck className="w-4 h-4 shrink-0" />
              <span>الطلبات الواردة</span>
            </span>
            <span className="flex items-center gap-1.5">
              {unseenOrderIds.size > 0 && (
                <span className="px-1.5 py-0.5 rounded-md bg-[#C45127] text-white font-mono-tabular text-[10px] font-bold">
                  جديد {unseenOrderIds.size}
                </span>
              )}
              <span className="font-mono-tabular text-[11px] opacity-80">{adminOrders.length}</span>
            </span>
          </button>
        </aside>

        {/* Main Workspace Viewport */}
        <div className="lg:col-span-9 bg-white border border-[#E7E1D6] rounded-2xl p-6">
          {/* TAB 1: Single Book Upload */}
          {activeTab === 'single' && (
            <form onSubmit={handleSingleBookSubmit} className="space-y-5">
              <div>
                <h2 className="font-serif-editorial text-xl font-bold text-[#172A3D]">
                  إضافة كتاب جديد للمتجر
                </h2>
                <p className="text-xs text-[#515C69] mt-1">
                  يُحفظ الكتاب مباشرة في قاعدة بيانات Firebase ويظهر فوراً للمستخدمين.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs text-[#515C69] mb-1">اسم الكتاب *</label>
                  <input
                    type="text"
                    required
                    maxLength={160}
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="مثال: ليالي الحلمية"
                    className="w-full min-h-[44px] px-3.5 rounded-xl border border-[#D4CCC0] bg-[#FAF8F3] text-sm text-[#172A3D] focus:outline-none focus:border-[#172A3D]"
                  />
                </div>
                <div>
                  <label className="block text-xs text-[#515C69] mb-1">اسم المؤلف *</label>
                  <input
                    type="text"
                    required
                    maxLength={100}
                    value={author}
                    onChange={(e) => setAuthor(e.target.value)}
                    placeholder="مثال: أسامة أنور عكاشة"
                    className="w-full min-h-[44px] px-3.5 rounded-xl border border-[#D4CCC0] bg-[#FAF8F3] text-sm text-[#172A3D] focus:outline-none focus:border-[#172A3D]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div>
                  <label className="block text-xs text-[#515C69] mb-1">التصنيف *</label>
                  <select
                    value={category}
                    onChange={(e) => setCategory(e.target.value as BookCategory)}
                    className="w-full min-h-[44px] px-3 rounded-xl border border-[#D4CCC0] bg-[#FAF8F3] text-sm text-[#172A3D]"
                  >
                    {BOOK_CATEGORIES.filter((c) => c !== 'الكل').map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs text-[#515C69] mb-1">سنة النشر</label>
                  <input
                    type="number"
                    min={1900}
                    max={2100}
                    value={year}
                    onChange={(e) => setYear(Number(e.target.value))}
                    className="w-full min-h-[44px] px-3 rounded-xl border border-[#D4CCC0] bg-[#FAF8F3] text-sm font-mono-tabular"
                  />
                </div>
                <div>
                  <label className="block text-xs text-[#515C69] mb-1">عدد الصفحات</label>
                  <input
                    type="number"
                    min={1}
                    max={5000}
                    value={pages}
                    onChange={(e) => setPages(Number(e.target.value))}
                    className="w-full min-h-[44px] px-3 rounded-xl border border-[#D4CCC0] bg-[#FAF8F3] text-sm font-mono-tabular"
                  />
                </div>
                <div>
                  <label className="block text-xs text-[#515C69] mb-1">ISBN (اختياري)</label>
                  <input
                    type="text"
                    maxLength={40}
                    dir="ltr"
                    value={isbn}
                    onChange={(e) => setIsbn(e.target.value)}
                    placeholder="978-977-..."
                    className="w-full min-h-[44px] px-3 rounded-xl border border-[#D4CCC0] bg-[#FAF8F3] text-sm font-mono-tabular text-right"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs text-[#515C69] mb-1">
                    سعر الكتاب الورقي ({CURRENCY_LABEL}) *
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={10000}
                    required
                    value={printPrice}
                    onChange={(e) => setPrintPrice(Number(e.target.value))}
                    className="w-full min-h-[44px] px-3 rounded-xl border border-[#D4CCC0] bg-[#FAF8F3] text-sm font-mono-tabular"
                  />
                </div>
                <div>
                  <label className="block text-xs text-[#515C69] mb-1">
                    وسم اختياري (مثال: الأكثر مبيعاً / طبعة خاصة)
                  </label>
                  <input
                    type="text"
                    maxLength={60}
                    value={editorialNote}
                    onChange={(e) => setEditorialNote(e.target.value)}
                    placeholder="الأكثر مبيعاً / إصدار جديد"
                    className="w-full min-h-[44px] px-3 rounded-xl border border-[#D4CCC0] bg-[#FAF8F3] text-xs"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs text-[#515C69] mb-1">
                  رابط صورة الغلاف (اختياري — إذا تُرك فارغاً يُولد غلاف فني تلقائي)
                </label>
                <input
                  type="url"
                  maxLength={500}
                  dir="ltr"
                  value={coverUrl}
                  onChange={(e) => setCoverUrl(e.target.value)}
                  placeholder="https://..."
                  className="w-full min-h-[44px] px-3.5 rounded-xl border border-[#D4CCC0] bg-[#FAF8F3] text-sm text-right"
                />
              </div>

              <div>
                <label className="block text-xs text-[#515C69] mb-1">نبذة عن الكتاب *</label>
                <textarea
                  rows={3}
                  required
                  maxLength={1500}
                  value={synopsis}
                  onChange={(e) => setSynopsis(e.target.value)}
                  placeholder="اكتب وصفاً مختصراً لمحتوى الكتاب..."
                  className="w-full p-3.5 rounded-xl border border-[#D4CCC0] bg-[#FAF8F3] text-sm"
                />
              </div>

              {singleFeedback && (
                <div className="p-3 rounded-xl bg-[#172A3D]/5 border border-[#172A3D]/20 text-xs font-semibold text-[#172A3D] flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-[#16A34A] shrink-0" />
                  <span>{singleFeedback}</span>
                </div>
              )}

              <button
                type="submit"
                disabled={singleSaving}
                className="min-h-[48px] px-6 py-3 rounded-xl bg-[#172A3D] text-[#FAF8F3] text-sm font-semibold hover:bg-[#11202F] transition-colors inline-flex items-center gap-2 disabled:opacity-60"
              >
                <BookPlus className="w-4 h-4 text-[#D89A34]" />
                <span>{singleSaving ? 'جاري النشر...' : 'نشر الكتاب في المتجر'}</span>
              </button>
            </form>
          )}

          {/* TAB 2: Excel Sheet Importer */}
          {activeTab === 'excel' && (
            <div className="space-y-6">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                  <h2 className="font-serif-editorial text-xl font-bold text-[#172A3D]">
                    استيراد الكتب من شيت Excel
                  </h2>
                  <p className="text-xs text-[#515C69] mt-1">
                    ارفع ملف (.xlsx أو .xls أو .csv) لإضافة عشرات الكتب دفعة واحدة إلى Firebase.
                  </p>
                </div>

                <button
                  type="button"
                  onClick={handleDownloadTemplate}
                  className="min-h-[42px] px-4 py-2 rounded-xl border border-[#D4CCC0] bg-[#FAF8F3] text-xs font-semibold text-[#172A3D] hover:bg-[#EFECE5] inline-flex items-center gap-2 whitespace-nowrap shrink-0"
                >
                  <Download className="w-4 h-4 text-[#C45127]" />
                  <span>تحميل نموذج شيت إكسل جاهز</span>
                </button>
              </div>

              <label className="block border-2 border-dashed border-[#D4CCC0] hover:border-[#172A3D] rounded-2xl p-8 text-center bg-[#FAF8F3] cursor-pointer transition-colors">
                <Upload className="w-8 h-8 mx-auto text-[#172A3D] mb-2" />
                <span className="block text-sm font-semibold text-[#172A3D]">
                  {excelFileName || 'اضغط لاختيار ملف Excel (.xlsx / .xls / .csv)'}
                </span>
                <span className="block text-xs text-[#515C69] mt-1">
                  يدعم الأعمدة بالعربية أو الإنجليزية (العنوان، المؤلف، التصنيف، الأسعار، النبذة)
                </span>
                <input
                  type="file"
                  accept=".xlsx,.xls,.csv"
                  onChange={handleExcelFileChange}
                  className="hidden"
                />
              </label>

              {excelFeedback && (
                <div className="p-3.5 rounded-xl bg-[#FAF8F3] border border-[#D89A34] text-xs font-semibold text-[#172A3D]">
                  {excelFeedback}
                </div>
              )}

              {excelRows.length > 0 && (
                <div className="space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="text-xs text-[#515C69]">
                      تمت قراءة{' '}
                      <strong className="font-mono-tabular text-[#172A3D]">{excelRows.length}</strong>{' '}
                      صف · جاهز للرفع:{' '}
                      <strong className="font-mono-tabular text-[#16A34A]">
                        {validExcelRows.length}
                      </strong>
                    </div>
                    <button
                      type="button"
                      disabled={excelUploading || validExcelRows.length === 0}
                      onClick={handleImportValidExcelRows}
                      className="min-h-[44px] px-5 py-2 rounded-xl bg-[#172A3D] text-[#FAF8F3] text-xs font-semibold hover:bg-[#11202F] disabled:opacity-50"
                    >
                      {excelUploading
                        ? 'جاري الرفع إلى Firebase...'
                        : `رفع الكتب الصالحة (${validExcelRows.length})`}
                    </button>
                  </div>

                  <div className="overflow-x-auto border border-[#E7E1D6] rounded-xl">
                    <table className="w-full text-right text-xs">
                      <thead className="bg-[#FAF8F3] text-[#515C69] border-b border-[#E7E1D6]">
                        <tr>
                          <th className="py-2.5 px-3 font-semibold">#</th>
                          <th className="py-2.5 px-3 font-semibold">الكتاب</th>
                          <th className="py-2.5 px-3 font-semibold">المؤلف</th>
                          <th className="py-2.5 px-3 font-semibold">التصنيف</th>
                          <th className="py-2.5 px-3 font-semibold">سعر الكتاب الورقي</th>
                          <th className="py-2.5 px-3 font-semibold">الحالة</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#E7E1D6]">
                        {excelRows.map((row) => (
                          <tr key={row.rowNumber} className="hover:bg-[#FAF8F3]/60">
                            <td className="py-2.5 px-3 font-mono-tabular text-[#515C69]">
                              {row.rowNumber}
                            </td>
                            <td className="py-2.5 px-3 font-semibold text-[#172A3D] max-w-[180px] truncate">
                              {row.title || '—'}
                            </td>
                            <td className="py-2.5 px-3 text-[#515C69]">{row.author || '—'}</td>
                            <td className="py-2.5 px-3 text-[#515C69]">{row.category}</td>
                            <td className="py-2.5 px-3 font-mono-tabular">
                              {row.printPrice} {CURRENCY_LABEL}
                            </td>
                            <td className="py-2.5 px-3 font-semibold">
                              {row.valid ? (
                                <span className="text-[#16A34A]">جاهز للرفع</span>
                              ) : (
                                <span className="text-red-600">{row.errorReason}</span>
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* TAB 3: Cloud Catalog Management */}
          {activeTab === 'catalog' && (
            <div className="space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                  <h2 className="font-serif-editorial text-xl font-bold text-[#172A3D]">
                    الكتب المرفوعة عبر لوحة التحكم ({cloudBooks.length})
                  </h2>
                  <p className="text-xs text-[#515C69] mt-0.5">
                    هذه الكتب مخزنة في Firebase وتظهر تلقائياً لجميع زوار المتجر.
                  </p>
                </div>

                <div className="relative w-full sm:w-64">
                  <Search className="w-4 h-4 text-[#515C69] absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="search"
                    value={catalogSearch}
                    onChange={(e) => setCatalogSearch(e.target.value)}
                    placeholder="بحث في الكتب..."
                    className="w-full min-h-[40px] pr-9 pl-3 rounded-xl border border-[#D4CCC0] bg-[#FAF8F3] text-xs"
                  />
                </div>
              </div>

              {filteredCloudBooks.length === 0 ? (
                <div className="py-12 text-center bg-[#FAF8F3] rounded-xl border border-[#E7E1D6]">
                  <p className="text-sm font-semibold text-[#172A3D]">
                    لا توجد كتب مرفوعة بعد في قاعدة البيانات السحابية
                  </p>
                  <p className="text-xs text-[#515C69] mt-1">
                    ابدأ برفع كتاب واحد أو استيراد شيت Excel من التبويبات الجانبية.
                  </p>
                </div>
              ) : (
                <div className="overflow-x-auto border border-[#E7E1D6] rounded-xl">
                  <table className="w-full text-right text-xs">
                    <thead className="bg-[#FAF8F3] text-[#515C69] border-b border-[#E7E1D6]">
                      <tr>
                        <th className="py-2.5 px-3 font-semibold">الكتاب</th>
                        <th className="py-2.5 px-3 font-semibold">المؤلف</th>
                        <th className="py-2.5 px-3 font-semibold">التصنيف</th>
                        <th className="py-2.5 px-3 font-semibold">سعر الكتاب الورقي</th>
                        <th className="py-2.5 px-3 font-semibold">إجراء</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E7E1D6]">
                      {filteredCloudBooks.map((book) => (
                        <tr key={book.id} className="hover:bg-[#FAF8F3]/60">
                          <td className="py-3 px-3 font-semibold text-[#172A3D]">{book.title}</td>
                          <td className="py-3 px-3 text-[#515C69]">{book.author}</td>
                          <td className="py-3 px-3 text-[#515C69]">{book.category}</td>
                          <td className="py-3 px-3 font-mono-tabular">
                            {book.printPrice} {CURRENCY_LABEL}
                          </td>
                          <td className="py-3 px-3">
                            <button
                              type="button"
                              onClick={() => handleDeleteCloudBook(book.id)}
                              aria-label={`حذف ${book.title}`}
                              className="min-h-[34px] px-2.5 rounded-lg text-red-600 hover:bg-red-50 inline-flex items-center gap-1"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                              <span>حذف</span>
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}

          {/* TAB 4: Orders, Customer Info & 1-Click WhatsApp Confirmation */}
          {activeTab === 'orders' && (
            <div className="space-y-5">
              <div>
                <h2 className="font-serif-editorial text-xl font-bold text-[#172A3D]">
                  الطلبات الواردة وبيانات العملاء ({adminOrders.length})
                </h2>
                <p className="text-xs text-[#515C69] mt-0.5">
                  تظهر هنا جميع طلبات العملاء كاملة مع رسالة تأكيد الأوردر الجاهزة للإرسال الفوري على واتساب العميل.
                </p>
              </div>

              {ordersLoading ? (
                <div className="space-y-3">
                  {[1, 2, 3].map((i) => (
                    <div key={i} className="h-28 rounded-xl bg-[#FAF8F3] animate-pulse" />
                  ))}
                </div>
              ) : adminOrders.length === 0 ? (
                <div className="py-12 text-center bg-[#FAF8F3] rounded-xl border border-[#E7E1D6]">
                  <p className="text-sm font-semibold text-[#172A3D]">لا توجد طلبات واردة حتى الآن</p>
                </div>
              ) : (
                <div className="space-y-4">
                  {adminOrders.map((ord) => {
                    const breakdown = getOrderBreakdown(ord, allLookupBooks);
                    const confirmMessage = buildCustomerConfirmationWhatsAppMessage(
                      ord,
                      allLookupBooks
                    );
                    const isCopied = copiedOrderId === ord.orderId;
                    const isUnseen = unseenOrderIds.has(ord.orderId);
                    return (
                      <div
                        key={ord.orderId}
                        className={`border rounded-2xl p-4 sm:p-5 space-y-4 ${
                          isUnseen
                            ? 'border-[#C45127] bg-[#C45127]/[0.03] shadow-xs'
                            : 'border-[#E7E1D6] bg-[#FAF8F3]/60'
                        }`}
                      >
                        {/* Order Header Row */}
                        <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-[#E7E1D6]">
                          <div className="flex flex-wrap items-center gap-2.5">
                            {isUnseen && (
                              <span className="px-2 py-0.5 rounded-md bg-[#C45127] text-white text-[11px] font-bold">
                                طلب جديد
                              </span>
                            )}
                            <span
                              className="px-2.5 py-1 rounded-lg bg-[#172A3D] text-[#FAF8F3] font-mono-tabular text-xs font-bold"
                              dir="ltr"
                            >
                              #{ord.orderId}
                            </span>
                            <span className="font-serif-editorial text-base font-bold text-[#172A3D]">
                              {ord.customerName}
                            </span>
                            <span className="text-xs px-2.5 py-1 rounded-lg bg-white border border-[#E7E1D6] text-[#515C69]">
                              {ord.paymentMethod === 'cod' ? 'الدفع عند الاستلام' : 'بطاقة / محفظة'}
                            </span>
                          </div>

                          <div className="flex flex-wrap items-center gap-2.5">
                            <span className="font-mono-tabular text-base font-bold text-[#C45127]">
                              {ord.totalAmount} {CURRENCY_LABEL}
                            </span>
                            <select
                              value={ord.status}
                              onChange={(e) =>
                                handleOrderStatusChange(
                                  ord.orderId,
                                  e.target.value as BookOrder['status']
                                )
                              }
                              className="min-h-[36px] px-2.5 rounded-lg border border-[#D4CCC0] bg-white text-xs font-semibold text-[#172A3D]"
                            >
                              <option value="confirmed">تم التأكيد</option>
                              <option value="preparing">قيد التجهيز</option>
                              <option value="delivered">تم التوصيل</option>
                            </select>
                            {ord.status === 'delivered' && (
                              <button
                                type="button"
                                disabled={deletingOrderId === ord.orderId}
                                onClick={() => handleDeleteOrder(ord.orderId)}
                                className="min-h-[36px] px-3 py-1.5 rounded-lg bg-red-600 text-white text-xs font-bold hover:bg-red-700 transition-colors inline-flex items-center gap-1.5 disabled:opacity-60 whitespace-nowrap"
                              >
                                <Trash2 className="w-3.5 h-3.5 shrink-0" />
                                <span>
                                  {deletingOrderId === ord.orderId ? 'جاري الحذف...' : 'حذف الطلب'}
                                </span>
                              </button>
                            )}
                          </div>
                        </div>

                        {/* Customer Info + Delivery Address + Ready WhatsApp Confirmation */}
                        <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 items-stretch">
                          {/* Left/Right Info Columns */}
                          <div className="xl:col-span-6 bg-white border border-[#E7E1D6] rounded-xl p-4 space-y-3 text-xs">
                            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                              <div>
                                <span className="text-[#515C69] block mb-0.5">الهاتف الأساسي</span>
                                <span className="font-mono-tabular font-bold text-[#172A3D] inline-flex items-center gap-1" dir="ltr">
                                  <Phone className="w-3 h-3 text-[#C45127]" />
                                  {ord.phone}
                                </span>
                              </div>
                              <div>
                                <span className="text-[#515C69] block mb-0.5">الهاتف الاحتياطي</span>
                                <span className="font-mono-tabular font-semibold text-[#172A3D]" dir="ltr">
                                  {ord.secondaryPhone || '—'}
                                </span>
                              </div>
                              <div>
                                <span className="text-[#515C69] block mb-0.5">رقم الواتساب</span>
                                <span className="font-mono-tabular font-bold text-[#15803D]" dir="ltr">
                                  {ord.whatsappNumber || ord.phone}
                                </span>
                              </div>
                            </div>

                            <div className="pt-2.5 border-t border-[#EFECE5] space-y-1">
                              <div className="flex items-center gap-1.5 font-semibold text-[#172A3D]">
                                <MapPin className="w-3.5 h-3.5 text-[#C45127] shrink-0" />
                                <span>{ord.governorate}</span>
                              </div>
                              <p className="text-[#515C69] leading-relaxed">{ord.address}</p>
                              {ord.landmark && (
                                <p className="text-[#C45127] font-medium">
                                  علامة مميزة: {ord.landmark}
                                </p>
                              )}
                            </div>

                            <div className="pt-2.5 border-t border-[#EFECE5]">
                              <div className="flex items-center justify-between gap-2 mb-2">
                                <span className="text-[#515C69] font-semibold">
                                  الكتب المطلوبة ({ord.itemCount} {ord.itemCount === 1 ? 'كتاب' : 'كتب'}):
                                </span>
                              </div>

                              <ol className="space-y-2">
                                {breakdown.items.map((item) => (
                                  <li
                                    key={`${ord.orderId}-item-${item.number}-${item.title}`}
                                    className="flex items-start justify-between gap-3 rounded-lg bg-[#FAF8F3] border border-[#EFECE5] px-3 py-2"
                                  >
                                    <div className="flex items-start gap-2.5 min-w-0">
                                      <span className="w-5 h-5 rounded-md bg-[#172A3D] text-[#FAF8F3] font-mono-tabular text-[11px] font-bold flex items-center justify-center shrink-0 mt-0.5">
                                        {item.number}
                                      </span>
                                      <div className="min-w-0">
                                        <p className="font-bold text-[#172A3D] leading-snug">
                                          {item.title}
                                        </p>
                                        <p className="text-[11px] text-[#515C69] mt-0.5 font-mono-tabular">
                                          الكمية: {item.quantity}
                                          {item.unitPrice !== null && (
                                            <> · سعر الكتاب: {item.unitPrice} {CURRENCY_LABEL}</>
                                          )}
                                        </p>
                                      </div>
                                    </div>

                                    <div className="shrink-0 text-left font-mono-tabular font-bold text-[#172A3D] whitespace-nowrap pt-0.5">
                                      {item.lineTotal !== null
                                        ? `${item.lineTotal} ${CURRENCY_LABEL}`
                                        : '—'}
                                    </div>
                                  </li>
                                ))}
                              </ol>

                              <div className="mt-2.5 rounded-lg bg-[#FAF8F3] border border-[#E7E1D6] px-3 py-2 space-y-1">
                                {breakdown.booksSubtotal !== null && (
                                  <>
                                    <div className="flex items-center justify-between text-[11px] text-[#515C69]">
                                      <span>مجموع الكتب</span>
                                      <span className="font-mono-tabular font-semibold text-[#172A3D]">
                                        {breakdown.booksSubtotal} {CURRENCY_LABEL}
                                      </span>
                                    </div>
                                    <div className="flex items-center justify-between text-[11px] text-[#515C69]">
                                      <span>مصاريف الشحن</span>
                                      <span className="font-mono-tabular font-semibold text-[#172A3D]">
                                        {breakdown.shippingFee === 0
                                          ? 'مجاني'
                                          : `${breakdown.shippingFee} ${CURRENCY_LABEL}`}
                                      </span>
                                    </div>
                                  </>
                                )}
                                <div className="flex items-center justify-between text-xs font-bold text-[#172A3D] pt-1 border-t border-[#E7E1D6]">
                                  <span>الإجمالي الكلي</span>
                                  <span className="font-mono-tabular text-sm text-[#C45127]">
                                    {breakdown.totalAmount} {CURRENCY_LABEL}
                                  </span>
                                </div>
                              </div>
                            </div>
                          </div>

                          {/* Ready Order Confirmation Message + 1-Click Send to Customer WhatsApp */}
                          <div className="xl:col-span-6 bg-white border border-[#16A34A]/35 rounded-xl p-4 flex flex-col justify-between gap-3">
                            <div>
                              <div className="flex items-center justify-between gap-2 mb-2">
                                <span className="text-xs font-bold text-[#15803D] inline-flex items-center gap-1.5">
                                  <MessageCircle className="w-4 h-4" />
                                  <span>رسالة تأكيد الأوردر الجاهزة للعميل</span>
                                </span>
                                <button
                                  type="button"
                                  onClick={async () => {
                                    try {
                                      await navigator.clipboard.writeText(confirmMessage);
                                      setCopiedOrderId(ord.orderId);
                                      setTimeout(() => setCopiedOrderId(null), 1600);
                                    } catch {
                                      // ignore
                                    }
                                  }}
                                  className="px-2.5 py-1 rounded-lg border border-[#E7E1D6] bg-[#FAF8F3] text-[11px] font-semibold text-[#172A3D] hover:bg-[#EFECE5] inline-flex items-center gap-1"
                                >
                                  {isCopied ? (
                                    <>
                                      <Check className="w-3 h-3 text-[#16A34A]" />
                                      <span>تم النسخ</span>
                                    </>
                                  ) : (
                                    <>
                                      <Copy className="w-3 h-3" />
                                      <span>نسخ الرسالة</span>
                                    </>
                                  )}
                                </button>
                              </div>
                              <pre className="whitespace-pre-wrap font-sans text-[11px] leading-relaxed text-[#2A303B] bg-[#FAF8F3] border border-[#EFECE5] rounded-lg p-3 max-h-36 overflow-y-auto">
                                {confirmMessage}
                              </pre>
                            </div>

                            <div className="flex flex-wrap items-center gap-2">
                              <a
                                href={buildCustomerWhatsAppConfirmUrl(ord, allLookupBooks)}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="flex-1 min-h-[42px] px-4 py-2 rounded-xl bg-[#16A34A] text-white text-xs font-bold hover:bg-[#15803D] transition-colors inline-flex items-center justify-center gap-2 whitespace-nowrap"
                              >
                                <MessageCircle className="w-4 h-4 shrink-0" />
                                <span>إرسال رسالة التأكيد للعميل الآن</span>
                              </a>
                              <a
                                href={buildOrderWhatsAppUrl(ord, allLookupBooks)}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="min-h-[42px] px-3 py-2 rounded-xl border border-[#D4CCC0] bg-[#FAF8F3] text-[#172A3D] text-xs font-semibold hover:bg-[#EFECE5] transition-colors inline-flex items-center justify-center whitespace-nowrap"
                              >
                                حفظ لواتساب المتجر
                              </a>
                            </div>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </section>
  );
};

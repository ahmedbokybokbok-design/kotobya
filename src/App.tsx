/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Bell,
  BookOpen,
  Check,
  ExternalLink,
  Search,
  ShieldCheck,
  ShoppingBag,
  ShoppingCart,
  Smartphone,
  Store,
} from 'lucide-react';
import { User, onAuthStateChanged } from 'firebase/auth';
import {
  collection,
  doc,
  getDoc,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
} from 'firebase/firestore';
import {
  auth,
  db,
  handleFirestoreError,
  OperationType,
} from './firebase';
import {
  ADMIN_EMAIL,
  BOOK_CATEGORIES,
  BOOKS_CATALOG,
  CURRENCY_LABEL,
  KOTOBYA_APP_ICON_IMAGE,
  KOTOBYA_COVER_IMAGE,
  KOTOBYA_LOGO_IMAGE,
  KOTOBYA_SITE_URL,
  getFormatPrice,
  getOrderBreakdown,
} from './data/books';
import {
  Book,
  BookCategory,
  BookFormat,
  BookOrder,
  CartItem,
} from './types/book';
import { AdminDashboard } from './components/AdminDashboard';
import { BookCover } from './components/BookCover';
import { BookDetailModal } from './components/BookDetailModal';
import { CartDrawer } from './components/CartDrawer';
import {
  CustomerUpdatesModal,
  LiveNotificationToast,
  LiveToastItem,
} from './components/NotificationCenter';
import {
  DirectInstallBanner,
  OfflineIndicator,
  PWAInstallButton,
} from './components/PWAInstallButton';
import {
  getNotificationStatus,
  NotificationPermissionStatus,
  requestSystemNotificationPermission,
  triggerMobileSystemNotification,
} from './utils/notifications';

type ActiveTab = 'store' | 'admin';
type AdminPanelTab = 'single' | 'excel' | 'catalog' | 'orders';

const CUSTOMER_SEEN_BOOKS_KEY = 'kotobya_customer_seen_books';
const ADMIN_SEEN_ORDERS_KEY = 'kotobya_admin_seen_orders';

function readStoredIdSet(key: string): Set<string> | null {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      return new Set(parsed.map((id) => String(id)));
    }
  } catch {
    // ignore storage errors
  }
  return null;
}

function writeStoredIdSet(key: string, ids: Iterable<string>): void {
  try {
    const arr = Array.from(new Set(ids)).slice(-300);
    localStorage.setItem(key, JSON.stringify(arr));
  } catch {
    // ignore storage errors
  }
}

export default function App() {
  const [activeTab, setActiveTab] = useState<ActiveTab>('store');
  const [selectedCategory, setSelectedCategory] = useState<'الكل' | BookCategory>('الكل');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedBook, setSelectedBook] = useState<Book | null>(null);
  const [isCartOpen, setIsCartOpen] = useState(false);
  const [cart, setCart] = useState<CartItem[]>([]);
  const [justAddedBookId, setJustAddedBookId] = useState<string | null>(null);

  // Firebase Auth state (used exclusively for Admin Dashboard login)
  const [user, setUser] = useState<User | null>(null);
  const [isAdminDoc, setIsAdminDoc] = useState(false);

  // Cloud uploaded books from Firestore
  const [cloudBooks, setCloudBooks] = useState<Book[]>([]);
  const [coverImgError, setCoverImgError] = useState(false);

  // Admin orders state (subscribed only for authorized admin)
  const [adminOrders, setAdminOrders] = useState<BookOrder[]>([]);
  const [ordersLoading, setOrdersLoading] = useState(false);
  const [adminRequestedTab, setAdminRequestedTab] = useState<AdminPanelTab>('orders');
  const [unseenAdminOrderIds, setUnseenAdminOrderIds] = useState<Set<string>>(new Set());

  // Customer & Admin Notification states
  const [unreadBookIds, setUnreadBookIds] = useState<Set<string>>(new Set());
  const [isCustomerNotificationsOpen, setIsCustomerNotificationsOpen] = useState(false);
  const [liveToast, setLiveToast] = useState<LiveToastItem | null>(null);
  const [notificationPermission, setNotificationPermission] =
    useState<NotificationPermissionStatus>(() => getNotificationStatus());

  const activeTabRef = useRef<ActiveTab>(activeTab);
  activeTabRef.current = activeTab;
  const booksInitialLoadedRef = useRef(false);
  const knownBookIdsRef = useRef<Set<string>>(new Set());
  const ordersInitialLoadedRef = useRef(false);
  const knownOrderIdsRef = useRef<Set<string>>(new Set());

  const allCatalogBooks = useMemo(() => {
    const map = new Map<string, Book>();
    cloudBooks.forEach((b) => map.set(b.id, b));
    BOOKS_CATALOG.forEach((b) => {
      if (!map.has(b.id)) map.set(b.id, b);
    });
    return Array.from(map.values());
  }, [cloudBooks]);

  const allCatalogBooksRef = useRef<Book[]>(allCatalogBooks);
  allCatalogBooksRef.current = allCatalogBooks;

  const markCustomerBooksRead = useCallback(
    (bookIdsToMark?: string[]) => {
      const targetIds = bookIdsToMark || cloudBooks.map((b) => b.id);
      const stored = readStoredIdSet(CUSTOMER_SEEN_BOOKS_KEY) || new Set<string>();
      targetIds.forEach((id) => stored.add(id));
      writeStoredIdSet(CUSTOMER_SEEN_BOOKS_KEY, stored);
      setUnreadBookIds((prev) => {
        const next = new Set(prev);
        targetIds.forEach((id) => next.delete(id));
        return next;
      });
    },
    [cloudBooks]
  );

  const handleOpenBookFromAlert = useCallback(
    (book: Book) => {
      markCustomerBooksRead([book.id]);
      setActiveTab('store');
      setSelectedBook(book);
    },
    [markCustomerBooksRead]
  );

  // Public Storefront Cloud Books Subscription (from Admin Dashboard)
  useEffect(() => {
    const booksPath = 'books';
    const q = query(collection(db, booksPath), limit(100));
    const unsub = onSnapshot(
      q,
      (snapshot) => {
        const mapped: Book[] = snapshot.docs.map((d) => {
          const data = d.data();
          const paragraphs = String(data.sampleChapterBody || data.synopsis || '')
            .split(/\n+/)
            .map((p) => p.trim())
            .filter(Boolean);
          const rawCreated = data.createdAt as { toMillis?: () => number } | undefined;
          const createdAtMs =
            rawCreated && typeof rawCreated.toMillis === 'function'
              ? rawCreated.toMillis()
              : 0;

          return {
            id: String(data.id || d.id),
            title: String(data.title || ''),
            author: String(data.author || ''),
            category: (data.category as BookCategory) || 'روايات',
            year: Number(data.year || 2026),
            pages: Number(data.pages || 200),
            isbn: String(data.isbn || ''),
            ebookPrice: Number(data.ebookPrice ?? 0),
            printPrice: Number(data.printPrice ?? 0),
            bundlePrice: Number(data.bundlePrice ?? 0),
            isFreeEbook: Boolean(data.isFreeEbook),
            editorialNote: data.editorialNote ? String(data.editorialNote) : undefined,
            coverImage: data.coverUrl ? String(data.coverUrl) : undefined,
            svgCover: !data.coverUrl
              ? {
                  bgHex: '#172A3D',
                  accentHex: '#D89A34',
                  textHex: '#FAF8F3',
                  motif: 'arch',
                  subtitle: String(data.category || 'إصدار كتبيا'),
                }
              : undefined,
            synopsis: String(data.synopsis || ''),
            chapters: [
              {
                index: 0,
                title: String(data.sampleChapterTitle || 'نبذة عن الكتاب'),
                readMinutes: Math.max(2, Math.ceil(paragraphs.join(' ').length / 600)),
                paragraphs: paragraphs.length > 0 ? paragraphs : [String(data.synopsis || '')],
              },
            ],
            isFromCloud: true,
            createdAtMs,
          };
        });

        mapped.sort((a, b) => (b.createdAtMs || 0) - (a.createdAtMs || 0));
        setCloudBooks(mapped);

        const storedSeen = readStoredIdSet(CUSTOMER_SEEN_BOOKS_KEY);

        if (!booksInitialLoadedRef.current) {
          booksInitialLoadedRef.current = true;
          knownBookIdsRef.current = new Set(mapped.map((b) => b.id));

          if (!storedSeen) {
            // Very first visit: seed older items as seen, highlight up to 2 latest cloud books in bell quietly
            const latestIds = new Set(mapped.slice(0, 2).map((b) => b.id));
            const initialSeen = mapped.filter((b) => !latestIds.has(b.id)).map((b) => b.id);
            writeStoredIdSet(CUSTOMER_SEEN_BOOKS_KEY, initialSeen);
            setUnreadBookIds(latestIds);
          } else {
            const unseen = mapped.filter((b) => !storedSeen.has(b.id));
            setUnreadBookIds(new Set(unseen.map((b) => b.id)));

            if (unseen.length > 0 && activeTabRef.current !== 'admin') {
              const newest = unseen[0];
              const price = getFormatPrice(newest, 'print');
              setLiveToast({
                id: `book-return-${newest.id}`,
                kind: 'book',
                title:
                  unseen.length === 1
                    ? `إصدار جديد في كتبيا: ${newest.title}`
                    : `توفر ${unseen.length} كتب جديدة في كتبيا`,
                subtitle: `${newest.author} · ${price} ${CURRENCY_LABEL}`,
                actionLabel: 'عرض الكتاب',
                onAction: () => {
                  setActiveTab('store');
                  setSelectedBook(newest);
                  const nextSeen = readStoredIdSet(CUSTOMER_SEEN_BOOKS_KEY) || new Set<string>();
                  nextSeen.add(newest.id);
                  writeStoredIdSet(CUSTOMER_SEEN_BOOKS_KEY, nextSeen);
                  setUnreadBookIds((prev) => {
                    const next = new Set(prev);
                    next.delete(newest.id);
                    return next;
                  });
                },
              });

              triggerMobileSystemNotification({
                title: `جديد متجر كتبيا 📚`,
                body:
                  unseen.length === 1
                    ? `${newest.title} — ${price} ${CURRENCY_LABEL}`
                    : `تمت إضافة ${unseen.length} كتب جديدة، أحدثها: ${newest.title}`,
                tag: `kotobya-new-book-${newest.id}`,
                kind: 'book',
                withSound: false,
              });
            }
          }
          return;
        }

        // Live update while customer has the app open
        const newlyAdded = mapped.filter((b) => !knownBookIdsRef.current.has(b.id));
        mapped.forEach((b) => knownBookIdsRef.current.add(b.id));

        if (newlyAdded.length > 0) {
          setUnreadBookIds((prev) => {
            const next = new Set(prev);
            newlyAdded.forEach((b) => next.add(b.id));
            return next;
          });

          if (activeTabRef.current !== 'admin') {
            const newest = newlyAdded[0];
            const price = getFormatPrice(newest, 'print');
            setLiveToast({
              id: `book-live-${newest.id}`,
              kind: 'book',
              title: `وصل الآن كتاب جديد: ${newest.title}`,
              subtitle: `${newest.author} · ${price} ${CURRENCY_LABEL}`,
              actionLabel: 'عرض الكتاب',
              onAction: () => {
                setActiveTab('store');
                setSelectedBook(newest);
                const nextSeen = readStoredIdSet(CUSTOMER_SEEN_BOOKS_KEY) || new Set<string>();
                nextSeen.add(newest.id);
                writeStoredIdSet(CUSTOMER_SEEN_BOOKS_KEY, nextSeen);
                setUnreadBookIds((prev) => {
                  const next = new Set(prev);
                  next.delete(newest.id);
                  return next;
                });
              },
            });

            triggerMobileSystemNotification({
              title: 'وصل الآن كتاب جديد في كتبيا 📚',
              body: `${newest.title} (${newest.author}) — ${price} ${CURRENCY_LABEL}`,
              tag: `kotobya-new-book-${newest.id}`,
              kind: 'book',
            });
          }
        }
      },
      (err) => {
        console.error('Failed loading books catalog:', err);
      }
    );
    return unsub;
  }, []);

  // Firebase Auth Subscription
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (nextUser) => {
      setUser(nextUser);
    });
    return unsub;
  }, []);

  // Verify admin doc if signed-in user email != ADMIN_EMAIL
  useEffect(() => {
    if (!user) {
      setIsAdminDoc(false);
      return;
    }
    if (user.email === ADMIN_EMAIL) {
      setIsAdminDoc(true);
      return;
    }
    let active = true;
    getDoc(doc(db, 'admins', user.uid))
      .then((snap) => {
        if (active) setIsAdminDoc(snap.exists());
      })
      .catch(() => {
        if (active) setIsAdminDoc(false);
      });
    return () => {
      active = false;
    };
  }, [user?.uid, user?.email]);

  const isAuthorizedAdmin =
    !!user && user.emailVerified && (user.email === ADMIN_EMAIL || isAdminDoc);

  const handleMarkOrdersSeen = useCallback(() => {
    const stored = readStoredIdSet(ADMIN_SEEN_ORDERS_KEY) || new Set<string>();
    adminOrders.forEach((o) => stored.add(o.orderId));
    writeStoredIdSet(ADMIN_SEEN_ORDERS_KEY, stored);
    setUnseenAdminOrderIds(new Set());
  }, [adminOrders]);

  // Single Real-Time Orders Listener for Authorized Admin (Mobile & Desktop Alerts)
  useEffect(() => {
    if (!isAuthorizedAdmin) {
      setAdminOrders([]);
      setOrdersLoading(false);
      setUnseenAdminOrderIds(new Set());
      ordersInitialLoadedRef.current = false;
      knownOrderIdsRef.current = new Set();
      return;
    }

    setOrdersLoading(true);
    const ordersPath = 'orders';
    const q = query(
      collection(db, ordersPath),
      orderBy('createdAt', 'desc'),
      limit(50)
    );

    const unsub = onSnapshot(
      q,
      (snap) => {
        const fetchedOrders = snap.docs.map((d) => d.data() as BookOrder);
        setAdminOrders(fetchedOrders);
        setOrdersLoading(false);

        const storedSeen = readStoredIdSet(ADMIN_SEEN_ORDERS_KEY) || new Set<string>();

        if (!ordersInitialLoadedRef.current) {
          ordersInitialLoadedRef.current = true;
          knownOrderIdsRef.current = new Set(fetchedOrders.map((o) => o.orderId));

          const unseenPending = fetchedOrders.filter(
            (o) => o.status !== 'delivered' && !storedSeen.has(o.orderId)
          );
          const pendingToShow =
            unseenPending.length > 0
              ? unseenPending
              : fetchedOrders.filter((o) => o.status !== 'delivered');

          setUnseenAdminOrderIds(new Set(unseenPending.map((o) => o.orderId)));

          if (pendingToShow.length > 0) {
            const first = pendingToShow[0];
            const breakdown = getOrderBreakdown(first, allCatalogBooksRef.current);
            const detailLines = breakdown.items.map((it) =>
              it.unitPrice !== null
                ? `${it.number}. ${it.title} (${it.quantity} × ${it.unitPrice} ${CURRENCY_LABEL})`
                : `${it.number}. ${it.title} (الكمية: ${it.quantity})`
            );

            setLiveToast({
              id: `admin-init-${first.orderId}`,
              kind: 'order',
              title:
                pendingToShow.length === 1
                  ? `لديك طلب مطلوب #${first.orderId}`
                  : `لديك ${pendingToShow.length} طلبات مطلوبة`,
              subtitle: `العميل: ${first.customerName} · الإجمالي: ${first.totalAmount} ${CURRENCY_LABEL}`,
              detailLines,
              actionLabel: 'عرض الطلبات',
              onAction: () => {
                setAdminRequestedTab('orders');
                setActiveTab('admin');
              },
            });

            if (unseenPending.length > 0) {
              triggerMobileSystemNotification({
                title:
                  unseenPending.length === 1
                    ? `طلب جديد من ${first.customerName} (#${first.orderId})`
                    : `لديك ${unseenPending.length} طلبات جديدة في كتبيا`,
                body: `${detailLines.slice(0, 3).join(' | ')} — الإجمالي: ${first.totalAmount} ${CURRENCY_LABEL}`,
                tag: `kotobya-admin-init-${first.orderId}`,
                kind: 'order',
              });
            }
          }
          return;
        }

        // Live new orders arriving while Admin has the app open
        const newlyArrived = fetchedOrders.filter(
          (o) => !knownOrderIdsRef.current.has(o.orderId)
        );
        fetchedOrders.forEach((o) => knownOrderIdsRef.current.add(o.orderId));

        if (newlyArrived.length > 0) {
          setUnseenAdminOrderIds((prev) => {
            const next = new Set(prev);
            newlyArrived.forEach((o) => next.add(o.orderId));
            return next;
          });

          const latestOrder = newlyArrived[0];
          const breakdown = getOrderBreakdown(latestOrder, allCatalogBooksRef.current);
          const detailLines = breakdown.items.map((it) =>
            it.unitPrice !== null
              ? `${it.number}. ${it.title} (${it.quantity} × ${it.unitPrice} ${CURRENCY_LABEL})`
              : `${it.number}. ${it.title} (الكمية: ${it.quantity})`
          );

          setLiveToast({
            id: `admin-live-${latestOrder.orderId}`,
            kind: 'order',
            title: `وصل طلب جديد #${latestOrder.orderId}`,
            subtitle: `العميل: ${latestOrder.customerName} (${latestOrder.governorate}) · الإجمالي: ${latestOrder.totalAmount} ${CURRENCY_LABEL}`,
            detailLines,
            actionLabel: 'فتح الطلب الآن',
            onAction: () => {
              setAdminRequestedTab('orders');
              setActiveTab('admin');
            },
          });

          triggerMobileSystemNotification({
            title: `طلب جديد من ${latestOrder.customerName} 📦`,
            body: `${detailLines.slice(0, 3).join('\n')}\nالإجمالي: ${latestOrder.totalAmount} ${CURRENCY_LABEL}`,
            tag: `kotobya-order-${latestOrder.orderId}`,
            kind: 'order',
          });
        }
      },
      (err) => {
        setOrdersLoading(false);
        handleFirestoreError(err, OperationType.LIST, ordersPath);
      }
    );

    return unsub;
  }, [isAuthorizedAdmin]);

  const handleEnableCustomerNotifications = async () => {
    const status = await requestSystemNotificationPermission();
    setNotificationPermission(status);
    if (status === 'granted') {
      await triggerMobileSystemNotification({
        title: 'تم تفعيل إشعارات كتبيا 📚',
        body: 'سنرسل لك تنبيهاً فور إضافة كتب أو روايات جديدة في المتجر.',
        tag: 'kotobya-customer-subscribed',
        kind: 'book',
      });
    }
  };

  const handleEnableAdminNotifications = async () => {
    const status = await requestSystemNotificationPermission();
    setNotificationPermission(status);
    if (status === 'granted') {
      await triggerMobileSystemNotification({
        title: 'تم تفعيل إشعارات طلبات كتبيا 🔔',
        body: 'ستصلك تنبيهات الموبايل فور تسجيل أي طلب جديد من العملاء.',
        tag: 'kotobya-admin-subscribed',
        kind: 'order',
      });
    }
  };

  const handleTestAdminNotification = async () => {
    const pending = adminOrders.filter((o) => o.status !== 'delivered');
    if (pending.length > 0) {
      const sample = pending[0];
      const breakdown = getOrderBreakdown(sample, allCatalogBooks);
      const summary = breakdown.items
        .slice(0, 3)
        .map((it) => `${it.number}. ${it.title} (${it.quantity})`)
        .join(' | ');
      await triggerMobileSystemNotification({
        title: `تذكير: ${pending.length} ${
          pending.length === 1 ? 'طلب بانتظار التجهيز' : 'طلبات بانتظار التجهيز'
        }`,
        body: `${sample.customerName}: ${summary} — ${sample.totalAmount} ${CURRENCY_LABEL}`,
        tag: 'kotobya-admin-test',
        kind: 'order',
      });
    } else {
      await triggerMobileSystemNotification({
        title: 'تنبيهات الإدارة تعمل بنجاح 🔔',
        body: 'أنت جاهز لاستقبال إشعارات الطلبات المطلوبة على موبايلك.',
        tag: 'kotobya-admin-test',
        kind: 'order',
      });
    }
  };

  const filteredBooks = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return allCatalogBooks.filter((book) => {
      const matchesCat =
        selectedCategory === 'الكل' || book.category === selectedCategory;
      const matchesSearch =
        !q ||
        book.title.toLowerCase().includes(q) ||
        book.author.toLowerCase().includes(q) ||
        book.category.toLowerCase().includes(q);
      return matchesCat && matchesSearch;
    });
  }, [allCatalogBooks, selectedCategory, searchQuery]);

  const totalCartCount = useMemo(
    () => cart.reduce((sum, item) => sum + item.quantity, 0),
    [cart]
  );

  const handleAddToCart = (book: Book, format: BookFormat = 'print') => {
    setCart((prev) => {
      const idx = prev.findIndex(
        (item) => item.book.id === book.id && item.format === format
      );
      if (idx >= 0) {
        return prev.map((item, i) =>
          i === idx ? { ...item, quantity: Math.min(10, item.quantity + 1) } : item
        );
      }
      return [...prev, { book, format, quantity: 1 }];
    });
    setJustAddedBookId(book.id);
    setTimeout(() => setJustAddedBookId(null), 1400);
  };

  const handleUpdateQuantity = (bookId: string, format: BookFormat, delta: number) => {
    setCart((prev) =>
      prev
        .map((item) =>
          item.book.id === bookId && item.format === format
            ? { ...item, quantity: item.quantity + delta }
            : item
        )
        .filter((item) => item.quantity > 0)
    );
  };

  const handleRemoveItem = (bookId: string, format: BookFormat) => {
    setCart((prev) =>
      prev.filter((item) => !(item.book.id === bookId && item.format === format))
    );
  };

  const handleSubmitOrder = async (payload: {
    customerName: string;
    phone: string;
    secondaryPhone: string;
    whatsappNumber: string;
    governorate: string;
    address: string;
    landmark: string;
    paymentMethod: 'cod' | 'card';
  }): Promise<BookOrder | null> => {
    if (cart.length === 0) return null;

    const effectiveUserId =
      user?.uid ||
      `guest_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;

    const subtotal = cart.reduce(
      (sum, item) => sum + getFormatPrice(item.book, item.format) * item.quantity,
      0
    );
    const shippingFee = subtotal > 0 && subtotal < 500 ? 45 : 0;
    const totalAmount = Math.max(1, subtotal + shippingFee);
    const itemCount = Math.min(
      50,
      cart.reduce((sum, item) => sum + item.quantity, 0)
    );
    const bookIds = Array.from(new Set(cart.map((item) => item.book.id))).slice(0, 50);
    const formattedLines = cart.map((item, idx) => {
      const unitPrice = getFormatPrice(item.book, item.format);
      const lineTotal = unitPrice * item.quantity;
      return `${idx + 1}. ${item.book.title} — الكمية: ${item.quantity} × ${unitPrice} ${CURRENCY_LABEL} = ${lineTotal} ${CURRENCY_LABEL}`;
    });
    let itemsSummary = '';
    for (const line of formattedLines) {
      const candidate = itemsSummary ? `${itemsSummary}\n${line}` : line;
      if (candidate.length <= 2000) {
        itemsSummary = candidate;
      } else {
        break;
      }
    }
    if (!itemsSummary) {
      itemsSummary = formattedLines[0]?.slice(0, 2000) || 'طلب كتب';
    }
    const orderId = `KTB_${Date.now().toString(36).toUpperCase()}`;

    const newOrder: BookOrder = {
      orderId,
      userId: effectiveUserId,
      customerName: payload.customerName,
      customerEmail: (user?.email || '').slice(0, 200),
      phone: payload.phone,
      secondaryPhone: payload.secondaryPhone,
      whatsappNumber: payload.whatsappNumber,
      governorate: payload.governorate,
      address: payload.address,
      landmark: payload.landmark,
      paymentMethod: payload.paymentMethod,
      itemCount,
      totalAmount,
      status: 'confirmed',
      itemsSummary,
      bookIds,
      localDate: new Date().toLocaleDateString('ar-EG'),
    };

    const firestoreOrderPayload = {
      orderId,
      userId: effectiveUserId,
      customerName: payload.customerName,
      customerEmail: (user?.email || '').slice(0, 200),
      phone: payload.phone,
      secondaryPhone: payload.secondaryPhone,
      whatsappNumber: payload.whatsappNumber,
      governorate: payload.governorate,
      address: payload.address,
      landmark: payload.landmark,
      paymentMethod: payload.paymentMethod,
      itemCount,
      totalAmount,
      status: 'confirmed',
      itemsSummary,
      bookIds,
      createdAt: serverTimestamp(),
    };

    // Write strictly to Admin-only /orders/{orderId} collection
    const globalOrderPath = `orders/${orderId}`;
    try {
      await setDoc(doc(db, 'orders', orderId), firestoreOrderPayload);
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, globalOrderPath);
    }

    setCart([]);
    return newOrder;
  };

  return (
    <div dir="rtl" className="min-h-screen bg-[#FAF8F3] text-[#172A3D] pb-20 lg:pb-0">
      {/* Desktop Top Bar — Strictly 3 Zones */}
      <header className="hidden lg:block sticky top-0 z-40 bg-[#172A3D] text-[#FAF8F3] border-b border-[#253D56]">
        <div className="max-w-7xl mx-auto px-8 h-16 flex items-center justify-between gap-8">
          {/* Zone 1: Brand Logo & Wordmark */}
          <a
            href="#top"
            onClick={(e) => {
              e.preventDefault();
              setActiveTab('store');
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            className="inline-flex items-center gap-2.5 whitespace-nowrap shrink-0"
          >
            <img
              src={KOTOBYA_LOGO_IMAGE}
              alt="شعار كتبيا KOTOBYA"
              referrerPolicy="no-referrer"
              className="w-10 h-10 rounded-xl object-cover bg-[#FAF8F3] border border-[#D89A34]/40 shrink-0"
            />
            <span className="font-serif-editorial text-2xl font-bold tracking-tight text-[#FAF8F3]">
              كُتبيا
            </span>
          </a>

          {/* Zone 2: Clean Single-Line Nav Links */}
          <nav className="flex items-center gap-8 text-sm font-medium text-[#D6D9DF]">
            <button
              type="button"
              onClick={() => setActiveTab('store')}
              className={`hover:text-white transition-colors whitespace-nowrap shrink-0 py-1 border-b-2 ${
                activeTab === 'store'
                  ? 'border-[#D89A34] text-white font-semibold'
                  : 'border-transparent'
              }`}
            >
              المتجر
            </button>
            <a
              href="#catalog"
              onClick={() => setActiveTab('store')}
              className="hover:text-white transition-colors whitespace-nowrap shrink-0 py-1 border-b-2 border-transparent"
            >
              الأقسام
            </a>
            <button
              type="button"
              onClick={() => {
                if (unseenAdminOrderIds.size > 0) {
                  setAdminRequestedTab('orders');
                }
                setActiveTab('admin');
              }}
              className={`hover:text-white transition-colors whitespace-nowrap shrink-0 py-1 border-b-2 inline-flex items-center gap-1.5 ${
                activeTab === 'admin'
                  ? 'border-[#D89A34] text-white font-semibold'
                  : 'border-transparent'
              }`}
            >
              <span>لوحة الإدارة</span>
              {unseenAdminOrderIds.size > 0 && (
                <span className="min-w-[20px] h-5 px-1.5 rounded-md bg-[#C45127] text-white font-mono-tabular text-[11px] font-bold inline-flex items-center justify-center">
                  {unseenAdminOrderIds.size}
                </span>
              )}
            </button>
          </nav>

          {/* Zone 3: Customer Updates Bell + Cart */}
          <div className="flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => setIsCustomerNotificationsOpen(true)}
              aria-label="إشعارات الكتب الجديدة"
              className="relative min-h-[42px] min-w-[42px] px-3 rounded-xl bg-white/10 text-[#FAF8F3] hover:bg-white/20 transition-colors inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0"
            >
              <Bell className="w-4 h-4 text-[#D89A34]" />
              <span className="text-xs font-medium">الجديد</span>
              {unreadBookIds.size > 0 && (
                <span className="min-w-[18px] h-[18px] px-1 rounded-full bg-[#C45127] text-white font-mono-tabular text-[10px] font-bold inline-flex items-center justify-center">
                  {unreadBookIds.size}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => setIsCartOpen(true)}
              aria-label="فتح سلة المشتريات"
              className="min-h-[42px] px-5 py-2 rounded-xl bg-[#D89A34] text-[#172A3D] text-sm font-bold hover:bg-[#E5A942] transition-colors inline-flex items-center gap-2 whitespace-nowrap shrink-0"
            >
              <ShoppingCart className="w-4 h-4 shrink-0" />
              <span>السلة</span>
              <span className="font-mono-tabular min-w-[22px] h-[22px] px-1.5 rounded-md bg-[#172A3D] text-[#FAF8F3] text-xs font-bold inline-flex items-center justify-center">
                {totalCartCount}
              </span>
            </button>
          </div>
        </div>
      </header>

      {/* Mobile Top App Bar (48px) */}
      <header className="lg:hidden sticky top-0 z-40 h-12 bg-[#172A3D] text-[#FAF8F3] border-b border-[#253D56] px-3 flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => setActiveTab('store')}
          className="inline-flex items-center gap-2 whitespace-nowrap shrink-0"
        >
          <img
            src={KOTOBYA_LOGO_IMAGE}
            alt="شعار كتبيا"
            referrerPolicy="no-referrer"
            className="w-8 h-8 rounded-lg object-cover bg-[#FAF8F3] border border-[#D89A34]/40 shrink-0"
          />
          <span className="font-serif-editorial text-xl font-bold text-[#FAF8F3]">
            كُتبيا
          </span>
        </button>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => setIsCustomerNotificationsOpen(true)}
            aria-label="إشعارات الكتب الجديدة"
            className="relative min-h-[38px] min-w-[38px] px-2 rounded-lg bg-white/10 text-[#FAF8F3] hover:bg-white/20 transition-colors inline-flex items-center justify-center shrink-0"
          >
            <Bell className="w-4 h-4 text-[#D89A34]" />
            {unreadBookIds.size > 0 && (
              <span className="absolute -top-1 -left-1 min-w-[17px] h-[17px] px-1 rounded-full bg-[#C45127] text-white font-mono-tabular text-[10px] font-bold flex items-center justify-center">
                {unreadBookIds.size}
              </span>
            )}
          </button>

          <PWAInstallButton variant="compact" />
          <button
            type="button"
            onClick={() => setIsCartOpen(true)}
            aria-label="فتح سلة المشتريات"
            className="min-h-[38px] px-2.5 py-1.5 rounded-lg bg-[#D89A34] text-[#172A3D] text-xs font-bold hover:bg-[#E5A942] transition-colors inline-flex items-center gap-1 whitespace-nowrap shrink-0"
          >
            <ShoppingCart className="w-4 h-4 shrink-0" />
            <span>السلة</span>
            <span className="font-mono-tabular min-w-[18px] h-[18px] px-1 rounded bg-[#172A3D] text-[#FAF8F3] text-[11px] font-bold inline-flex items-center justify-center">
              {totalCartCount}
            </span>
          </button>
        </div>
      </header>

      <DirectInstallBanner />

      {/* Main View Switch */}
      {activeTab === 'admin' ? (
        <AdminDashboard
          user={user}
          isAuthorizedAdmin={isAuthorizedAdmin}
          cloudBooks={cloudBooks}
          adminOrders={adminOrders}
          ordersLoading={ordersLoading}
          requestedTab={adminRequestedTab}
          unseenOrderIds={unseenAdminOrderIds}
          notificationPermission={notificationPermission}
          onEnableAdminNotifications={handleEnableAdminNotifications}
          onTestAdminNotification={handleTestAdminNotification}
          onMarkOrdersSeen={handleMarkOrdersSeen}
          onClose={() => setActiveTab('store')}
        />
      ) : (
        <main id="top">
          {/* Editorial Split Hero featuring Official Cover, Logo & Brand Colors */}
          <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-6 lg:pt-10 pb-10">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-stretch">
              <div className="lg:col-span-6 flex flex-col justify-center py-2 lg:py-4">
                <div className="flex items-center gap-4 mb-5">
                  <img
                    src={KOTOBYA_LOGO_IMAGE}
                    alt="شعار كتبيا KOTOBYA"
                    referrerPolicy="no-referrer"
                    className="w-20 h-20 rounded-2xl object-cover border border-[#E7E1D6] bg-[#FAF8F3] shrink-0"
                  />
                  <div>
                    <p className="text-xs font-semibold text-[#C45127]">
                      KOTOBYA · الموقع الرسمي وتطبيق الجوال
                    </p>
                    <a
                      href={KOTOBYA_SITE_URL}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="mt-1 inline-flex items-center gap-1.5 text-sm font-mono-tabular font-semibold text-[#172A3D] hover:text-[#C45127] underline underline-offset-4 transition-colors"
                      dir="ltr"
                    >
                      <span>kotobya.web.app</span>
                      <ExternalLink className="w-3.5 h-3.5" />
                    </a>
                  </div>
                </div>

                <h1 className="font-serif-editorial text-3xl sm:text-4xl lg:text-5xl font-bold text-[#172A3D] leading-[1.2] text-balance">
                  كل أنواع الكتب في مكان واحد
                </h1>
                <p className="mt-4 text-[15px] sm:text-base text-[#515C69] leading-relaxed max-w-xl">
                  روايات، كتب علمية، كتب أطفال، تاريخ، وتنمية ذاتية — متجر لبيع الكتب الورقية الأصلية مع توصيل سريع لجميع المحافظات. أضف كتبك للسلة وأكمل الطلب مباشرة دون الحاجة لتسجيل حساب.
                </p>

                <div className="mt-7 flex flex-wrap items-center gap-3">
                  <a
                    href="#catalog"
                    className="min-h-[46px] px-6 py-3 rounded-xl bg-[#172A3D] text-[#FAF8F3] text-sm font-semibold hover:bg-[#11202F] transition-colors inline-flex items-center gap-2 whitespace-nowrap"
                  >
                    <BookOpen className="w-4 h-4 shrink-0 text-[#D89A34]" />
                    <span>تصفح الكتب</span>
                  </a>

                  <PWAInstallButton variant="primary" />
                </div>
              </div>

              {/* Official Kotobya Cover Banner */}
              <div className="lg:col-span-6 flex items-stretch">
                <div className="relative w-full rounded-2xl overflow-hidden border border-[#E7E1D6] bg-[#C45127] shadow-sm flex items-center justify-center">
                  {!coverImgError ? (
                    <img
                      src={KOTOBYA_COVER_IMAGE}
                      alt="غلاف متجر كتبيا — كل أنواع الكتب في مكان واحد"
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                      onError={() => setCoverImgError(true)}
                    />
                  ) : (
                    <div className="w-full h-64 flex items-center justify-center p-8 text-center bg-[#172A3D] text-[#FAF8F3]">
                      <BookOpen className="w-12 h-12 text-[#D89A34]" />
                    </div>
                  )}
                </div>
              </div>
            </div>

            {/* 4-Column Storefront Summary Strip */}
            <div className="mt-8 pt-6 border-t border-[#E7E1D6] grid grid-cols-2 lg:grid-cols-4 gap-6">
              <div>
                <div className="font-mono-tabular text-xl font-bold text-[#172A3D]">
                  {allCatalogBooks.length} كتاب ورقي
                </div>
                <div className="text-xs text-[#515C69] mt-0.5">
                  روايات، علمي، أطفال، تاريخ وتنمية ذاتية
                </div>
              </div>
              <div>
                <div className="font-mono-tabular text-xl font-bold text-[#172A3D]">
                  كتب ورقية مطبوعة
                </div>
                <div className="text-xs text-[#515C69] mt-0.5">
                  نسخ أصلية ومجلدة بأعلى جودة طباعة
                </div>
              </div>
              <div>
                <div className="font-mono-tabular text-xl font-bold text-[#172A3D]">
                  طلب بدون حساب
                </div>
                <div className="text-xs text-[#515C69] mt-0.5">
                  أضف للسلة وأدخل بيانات الشحن مباشرة دون تسجيل
                </div>
              </div>
              <div>
                <div className="font-mono-tabular text-xl font-bold text-[#172A3D]">
                  توصيل لجميع المحافظات
                </div>
                <div className="text-xs text-[#515C69] mt-0.5">
                  مراجعة وتأكيد الطلبات عبر واتساب الإدارة
                </div>
              </div>
            </div>
          </section>

          {/* Featured Storefront Catalog */}
          <section
            id="catalog"
            className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 lg:py-14 border-t border-[#E7E1D6]"
          >
            <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 mb-8">
              <div>
                <h2 className="font-serif-editorial text-2xl sm:text-3xl font-bold text-[#172A3D]">
                  مكتبة كتبيا للكتب الورقية
                </h2>
                <p className="mt-1 text-sm text-[#515C69]">
                  تصفّح الكتب المتوفرة واضغط على أي كتاب لمعرفة التفاصيل أو إضافته للسلة مباشرة.
                </p>
              </div>

              {/* Search Input */}
              <div className="relative w-full md:w-72">
                <Search className="w-4 h-4 text-[#515C69] absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="ابحث عن كتاب أو مؤلف..."
                  aria-label="ابحث في متجر كتبيا"
                  className="w-full min-h-[44px] pr-10 pl-4 rounded-xl border border-[#D4CCC0] bg-white text-sm text-[#172A3D] placeholder:text-[#8B8F96] focus:outline-none focus:border-[#172A3D]"
                />
              </div>
            </div>

            {/* Interactive Category Filter Buttons */}
            <div className="flex items-center gap-2 overflow-x-auto pb-2 mb-8">
              {BOOK_CATEGORIES.map((category) => {
                const active = selectedCategory === category;
                return (
                  <button
                    key={category}
                    type="button"
                    onClick={() => setSelectedCategory(category)}
                    className={`min-h-[40px] px-4 py-2 rounded-xl text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                      active
                        ? 'bg-[#172A3D] text-[#FAF8F3]'
                        : 'bg-white border border-[#E7E1D6] text-[#515C69] hover:text-[#172A3D] hover:border-[#C9C1B3]'
                    }`}
                  >
                    {category}
                  </button>
                );
              })}
            </div>

            {/* 3-Column Book Grid */}
            {filteredBooks.length === 0 ? (
              <div className="bg-white border border-[#E7E1D6] rounded-2xl p-12 text-center">
                <p className="font-serif-editorial text-xl font-bold text-[#172A3D]">
                  لم نعثر على نتائج مطابقة
                </p>
                <p className="mt-2 text-sm text-[#515C69]">
                  جرّب البحث بكلمة أخرى أو تصفح جميع الأقسام.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setSelectedCategory('الكل');
                    setSearchQuery('');
                  }}
                  className="mt-4 min-h-[44px] px-5 py-2 rounded-xl bg-[#172A3D] text-[#FAF8F3] text-xs font-semibold"
                >
                  عرض جميع الكتب
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6 lg:gap-8">
                {filteredBooks.map((book) => {
                  const added = justAddedBookId === book.id;
                  const printPrice = book.printPrice > 0 ? book.printPrice : 150;

                  return (
                    <article
                      key={book.id}
                      className="group bg-white border border-[#E7E1D6] rounded-2xl p-5 flex flex-col justify-between transition-transform duration-200 hover:-translate-y-0.5"
                    >
                      <div>
                        <button
                          type="button"
                          onClick={() => setSelectedBook(book)}
                          className="block w-full aspect-[3/4] rounded-xl overflow-hidden border border-[#E7E1D6] text-right focus-visible:outline-2 focus-visible:outline-[#172A3D]"
                        >
                          <BookCover book={book} className="w-full h-full" />
                        </button>

                        <div className="mt-4 flex items-center justify-between gap-2 text-xs text-[#515C69]">
                          <div className="flex items-center gap-1.5 truncate">
                            <span>{book.category}</span>
                            <span aria-hidden="true">·</span>
                            <span className="font-mono-tabular">{book.pages} ص</span>
                          </div>
                          {book.editorialNote && (
                            <span className="text-[#C45127] font-semibold whitespace-nowrap shrink-0">
                              {book.editorialNote}
                            </span>
                          )}
                        </div>

                        <button
                          type="button"
                          onClick={() => setSelectedBook(book)}
                          className="mt-2 text-right block w-full"
                        >
                          <h3 className="font-serif-editorial text-xl font-bold text-[#172A3D] leading-snug group-hover:text-[#C45127] transition-colors">
                            {book.title}
                          </h3>
                        </button>
                        <p className="mt-1 text-sm text-[#515C69]">{book.author}</p>
                      </div>

                      <div className="mt-5 pt-4 border-t border-[#E7E1D6] flex items-center justify-between gap-2.5">
                        <div>
                          <div className="font-mono-tabular text-base font-bold text-[#172A3D]">
                            {printPrice} {CURRENCY_LABEL}
                          </div>
                          <div className="text-[11px] text-[#515C69]">
                            نسخة ورقية مطبوعة
                          </div>
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => setSelectedBook(book)}
                            className="min-h-[42px] px-3 py-2 rounded-xl border border-[#D4CCC0] text-xs font-medium text-[#172A3D] hover:bg-[#FAF8F3] transition-colors whitespace-nowrap"
                          >
                            التفاصيل
                          </button>

                          <button
                            type="button"
                            onClick={() => handleAddToCart(book, 'print')}
                            className="min-h-[42px] px-3.5 py-2 rounded-xl bg-[#172A3D] text-[#FAF8F3] text-xs font-semibold hover:bg-[#11202F] transition-colors inline-flex items-center gap-1.5 whitespace-nowrap"
                          >
                            {added ? (
                              <>
                                <Check className="w-3.5 h-3.5 shrink-0 text-[#D89A34]" />
                                <span>أُضيف</span>
                              </>
                            ) : (
                              <>
                                <ShoppingBag className="w-3.5 h-3.5 shrink-0 text-[#D89A34]" />
                                <span>أضف للسلة</span>
                              </>
                            )}
                          </button>
                        </div>
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </section>

          {/* Mobile App Showcase featuring Official Kotobya App Icon */}
          <section
            id="mobile-app"
            className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 lg:py-16 border-t border-[#E7E1D6]"
          >
            <div className="bg-[#172A3D] text-[#FAF8F3] rounded-3xl p-6 sm:p-10 grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
              <div className="lg:col-span-7">
                <div className="flex items-center gap-4 mb-5">
                  <img
                    src={KOTOBYA_APP_ICON_IMAGE}
                    alt="أيقونة تطبيق كتبيا للموبايل"
                    referrerPolicy="no-referrer"
                    className="w-16 h-16 sm:w-20 sm:h-20 rounded-2xl object-cover border border-[#D89A34]/40 shrink-0"
                  />
                  <div>
                    <p className="text-xs font-semibold text-[#D89A34]">
                      تطبيق كتبيا على الموبايلات
                    </p>
                    <h2 className="font-serif-editorial text-2xl sm:text-3xl font-bold text-[#FAF8F3] text-balance mt-1">
                      ثبّت متجر كتبيا على هاتفك واطلب كتبك الورقية بسهولة
                    </h2>
                  </div>
                </div>

                <p className="text-[15px] text-[#D6D9DF] leading-relaxed max-w-2xl">
                  تجربة موحدة لمتجر{' '}
                  <a
                    href={KOTOBYA_SITE_URL}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-[#E29B35] underline underline-offset-4 font-mono-tabular"
                    dir="ltr"
                  >
                    kotobya.web.app
                  </a>{' '}
                  تتيح لك تصفح أحدث الإصدارات والروايات وطلب نسختك الورقية مباشرة دون تسجيل حساب مع التوصيل لجميع المحافظات.
                </p>

                <div className="mt-6 flex flex-wrap items-center gap-3">
                  <PWAInstallButton variant="primary" />
                  <a
                    href="#catalog"
                    className="min-h-[46px] px-5 py-3 rounded-xl bg-[#D89A34] text-[#172A3D] text-sm font-bold hover:bg-[#E5A942] transition-colors inline-flex items-center gap-2 whitespace-nowrap"
                  >
                    <ShoppingBag className="w-4 h-4 shrink-0" />
                    <span>تصفح الكتب واطلب الآن</span>
                  </a>
                </div>
              </div>

              <div className="lg:col-span-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-1 gap-4">
                <div className="p-4 rounded-2xl bg-white/5 border border-white/10">
                  <div className="flex items-center gap-2 text-sm font-semibold text-[#FAF8F3]">
                    <Smartphone className="w-4 h-4 text-[#D89A34]" />
                    <span>تصفح وطلب سريع من هاتفك</span>
                  </div>
                  <p className="mt-1.5 text-xs text-[#D6D9DF] leading-relaxed">
                    ثبّت تطبيق كتبيا على جوالك وتابع أحدث الكتب المضافة وأسعارها في كل الأقسام.
                  </p>
                </div>
                <div className="p-4 rounded-2xl bg-white/5 border border-white/10">
                  <div className="flex items-center gap-2 text-sm font-semibold text-[#FAF8F3]">
                    <ShoppingBag className="w-4 h-4 text-[#D89A34]" />
                    <span>طلب مباشر دون حساب</span>
                  </div>
                  <p className="mt-1.5 text-xs text-[#D6D9DF] leading-relaxed">
                    أضف الكتب للسلة وأدخل عنوانك وأرقام التواصل لتصلك رسالة التأكيد عبر واتساب.
                  </p>
                </div>
              </div>
            </div>
          </section>
        </main>
      )}

      {/* Clean Editorial Footer */}
      <footer className="border-t border-[#E7E1D6] bg-white/80 mt-8">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-[#515C69]">
          <div className="flex items-center gap-3">
            <img
              src={KOTOBYA_LOGO_IMAGE}
              alt="شعار كتبيا"
              referrerPolicy="no-referrer"
              className="w-9 h-9 rounded-lg object-cover border border-[#E7E1D6]"
            />
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-serif-editorial text-base font-bold text-[#172A3D]">
                كتبيا | KOTOBYA
              </span>
              <span aria-hidden="true">·</span>
              <a
                href={KOTOBYA_SITE_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="font-mono-tabular font-semibold text-[#C45127] hover:underline inline-flex items-center gap-1"
                dir="ltr"
              >
                <span>https://kotobya.web.app/</span>
                <ExternalLink className="w-3 h-3" />
              </a>
            </div>
          </div>

          <div className="flex items-center gap-6">
            <button
              type="button"
              onClick={() => setActiveTab('store')}
              className="hover:text-[#172A3D] transition-colors"
            >
              المتجر
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('admin')}
              className="hover:text-[#172A3D] font-semibold text-[#C45127] transition-colors"
            >
              لوحة الإدارة
            </button>
            <button
              type="button"
              onClick={() => setIsCartOpen(true)}
              className="hover:text-[#172A3D] transition-colors"
            >
              السلة ({totalCartCount})
            </button>
          </div>
        </div>
      </footer>

      {/* Mobile Fixed Bottom Thumb Navigation Bar (56px) */}
      <nav
        aria-label="التنقل السفلي"
        className="lg:hidden fixed bottom-0 left-0 right-0 z-40 bg-[#FAF8F3]/95 backdrop-blur-md border-t border-[#E7E1D6] pb-safe"
      >
        <div className="grid grid-cols-3 h-14 items-center">
          <button
            type="button"
            onClick={() => setActiveTab('store')}
            className={`min-h-[44px] flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium transition-colors ${
              activeTab === 'store' ? 'text-[#172A3D] font-bold' : 'text-[#515C69]'
            }`}
          >
            <Store className={`w-5 h-5 ${activeTab === 'store' ? 'text-[#C45127]' : ''}`} />
            <span>المتجر</span>
          </button>

          <button
            type="button"
            onClick={() => setIsCartOpen(true)}
            className="min-h-[44px] relative flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium text-[#515C69] hover:text-[#172A3D] transition-colors"
          >
            <div className="relative">
              <ShoppingBag className="w-5 h-5" />
              {totalCartCount > 0 && (
                <span className="absolute -top-1.5 -left-2 min-w-[18px] h-[18px] px-1 rounded-full bg-[#C45127] text-white font-mono-tabular text-[10px] font-bold flex items-center justify-center">
                  {totalCartCount}
                </span>
              )}
            </div>
            <span>السلة</span>
          </button>

          <button
            type="button"
            onClick={() => {
              if (unseenAdminOrderIds.size > 0) {
                setAdminRequestedTab('orders');
              }
              setActiveTab('admin');
            }}
            className={`min-h-[44px] relative flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium transition-colors ${
              activeTab === 'admin' ? 'text-[#172A3D] font-bold' : 'text-[#515C69]'
            }`}
          >
            <div className="relative">
              <ShieldCheck className={`w-5 h-5 ${activeTab === 'admin' ? 'text-[#C45127]' : ''}`} />
              {unseenAdminOrderIds.size > 0 && (
                <span className="absolute -top-1.5 -left-2 min-w-[18px] h-[18px] px-1 rounded-full bg-[#C45127] text-white font-mono-tabular text-[10px] font-bold flex items-center justify-center">
                  {unseenAdminOrderIds.size}
                </span>
              )}
            </div>
            <span>الإدارة</span>
          </button>
        </div>
      </nav>

      {/* Modals, Drawers & Live Notifications */}
      <LiveNotificationToast
        toast={liveToast}
        onDismiss={() => setLiveToast(null)}
      />

      <CustomerUpdatesModal
        isOpen={isCustomerNotificationsOpen}
        onClose={() => setIsCustomerNotificationsOpen(false)}
        latestBooks={allCatalogBooks.slice(0, 12)}
        unreadBookIds={unreadBookIds}
        permissionStatus={notificationPermission}
        onEnableNotifications={handleEnableCustomerNotifications}
        onSelectBook={handleOpenBookFromAlert}
        onMarkAllRead={() => markCustomerBooksRead()}
      />

      <BookDetailModal
        book={selectedBook}
        onClose={() => setSelectedBook(null)}
        onAddToCart={handleAddToCart}
      />

      <CartDrawer
        isOpen={isCartOpen}
        items={cart}
        userProfile={null}
        onClose={() => setIsCartOpen(false)}
        onUpdateQuantity={handleUpdateQuantity}
        onRemoveItem={handleRemoveItem}
        onSubmitOrder={handleSubmitOrder}
      />

      <OfflineIndicator />
    </div>
  );
}

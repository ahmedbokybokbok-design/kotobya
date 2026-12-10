/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  BookOpen,
  Check,
  ExternalLink,
  Library,
  Search,
  ShoppingBag,
  ShoppingCart,
  Smartphone,
  Store,
  User as UserIcon,
} from 'lucide-react';
import {
  User,
  onAuthStateChanged,
  signInWithPopup,
  signOut,
} from 'firebase/auth';
import {
  collection,
  doc,
  getDoc,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import {
  auth,
  db,
  googleProvider,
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
  getFormatLabel,
  getFormatPrice,
} from './data/books';
import {
  Book,
  BookCategory,
  BookFormat,
  BookOrder,
  CartItem,
  LibraryItem,
  ReaderTheme,
  UserProfile,
} from './types/book';
import { AdminDashboard } from './components/AdminDashboard';
import { BookCover } from './components/BookCover';
import { BookDetailModal } from './components/BookDetailModal';
import { BookReader } from './components/BookReader';
import { CartDrawer } from './components/CartDrawer';
import { LibraryView } from './components/LibraryView';
import {
  DirectInstallBanner,
  OfflineIndicator,
  PWAInstallButton,
} from './components/PWAInstallButton';
import { UserProfileModal } from './components/UserProfileModal';

type ActiveTab = 'store' | 'library' | 'admin';

const LOCAL_LIBRARY_KEY = 'kotobya_local_library_v1';
const LOCAL_ORDERS_KEY = 'kotobya_local_orders_v1';
const LOCAL_PREFS_KEY = 'kotobya_reader_prefs_v1';

const INITIAL_FREE_LIBRARY: LibraryItem[] = [
  {
    bookId: 'quiet-mornings',
    userId: 'guest',
    format: 'ebook',
    currentChapter: 0,
    progressPercent: 35,
    bookmarkedChapters: [0],
  },
  {
    bookId: 'little-astronaut',
    userId: 'guest',
    format: 'ebook',
    currentChapter: 0,
    progressPercent: 0,
    bookmarkedChapters: [],
  },
];

export default function App() {
  const [activeTab, setActiveTab] = useState<ActiveTab>('store');
  const [selectedCategory, setSelectedCategory] = useState<'الكل' | BookCategory>('الكل');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedBook, setSelectedBook] = useState<Book | null>(null);
  const [isCartOpen, setIsCartOpen] = useState(false);
  const [isProfileModalOpen, setIsProfileModalOpen] = useState(false);
  const [cart, setCart] = useState<CartItem[]>([]);
  const [justAddedBookId, setJustAddedBookId] = useState<string | null>(null);

  // Auth & Firestore state
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [profileReady, setProfileReady] = useState(false);
  const [userProfile, setUserProfile] = useState<UserProfile | null>(null);

  // Cloud uploaded books from Firestore
  const [cloudBooks, setCloudBooks] = useState<Book[]>([]);

  // Library & Orders
  const [localLibrary, setLocalLibrary] = useState<LibraryItem[]>(() => {
    try {
      const saved = localStorage.getItem(LOCAL_LIBRARY_KEY);
      if (saved) {
        const parsed = JSON.parse(saved) as LibraryItem[];
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    } catch {
      // ignore storage errors
    }
    return INITIAL_FREE_LIBRARY;
  });

  const [cloudLibrary, setCloudLibrary] = useState<LibraryItem[]>([]);
  const [localOrders, setLocalOrders] = useState<BookOrder[]>(() => {
    try {
      const saved = localStorage.getItem(LOCAL_ORDERS_KEY);
      if (saved) return JSON.parse(saved) as BookOrder[];
    } catch {
      // ignore
    }
    return [];
  });
  const [cloudOrders, setCloudOrders] = useState<BookOrder[]>([]);

  // Reader state
  const [readerPrefs, setReaderPrefs] = useState<{ theme: ReaderTheme; fontSize: number }>(() => {
    try {
      const saved = localStorage.getItem(LOCAL_PREFS_KEY);
      if (saved) return JSON.parse(saved);
    } catch {
      // ignore
    }
    return { theme: 'paper', fontSize: 19 };
  });

  const [readerSession, setReaderSession] = useState<{
    book: Book;
    previewOnly: boolean;
    initialChapter: number;
  } | null>(null);

  const [coverImgError, setCoverImgError] = useState(false);
  const prefsSaveTimer = useRef<number | null>(null);
  const promptedProfileForUid = useRef<string | null>(null);
  const explicitUserSignInRef = useRef(false);

  // Persist local fallbacks for offline PWA usage
  useEffect(() => {
    try {
      localStorage.setItem(LOCAL_LIBRARY_KEY, JSON.stringify(localLibrary));
    } catch {
      // ignore
    }
  }, [localLibrary]);

  useEffect(() => {
    try {
      localStorage.setItem(LOCAL_ORDERS_KEY, JSON.stringify(localOrders));
    } catch {
      // ignore
    }
  }, [localOrders]);

  useEffect(() => {
    try {
      localStorage.setItem(LOCAL_PREFS_KEY, JSON.stringify(readerPrefs));
    } catch {
      // ignore
    }
  }, [readerPrefs]);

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
                title: String(data.sampleChapterTitle || 'الفصل الأول'),
                readMinutes: Math.max(2, Math.ceil(paragraphs.join(' ').length / 600)),
                paragraphs: paragraphs.length > 0 ? paragraphs : [String(data.synopsis || '')],
              },
            ],
            isFromCloud: true,
          };
        });
        setCloudBooks(mapped);
      },
      (err) => {
        console.error('Failed loading books catalog:', err);
      }
    );
    return unsub;
  }, []);

  // Combined Catalog (Cloud Books + Curated Built-in Books)
  const allCatalogBooks = useMemo(() => {
    const map = new Map<string, Book>();
    cloudBooks.forEach((b) => map.set(b.id, b));
    BOOKS_CATALOG.forEach((b) => {
      if (!map.has(b.id)) map.set(b.id, b);
    });
    return Array.from(map.values());
  }, [cloudBooks]);

  // Firebase Auth Subscription
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (nextUser) => {
      setUser(nextUser);
      setAuthReady(true);
      if (!nextUser) {
        setProfileReady(false);
        setUserProfile(null);
        setCloudLibrary([]);
        setCloudOrders([]);
      }
    });
    return unsub;
  }, []);

  // Ensure UserProfile document exists & load customer shipping data
  useEffect(() => {
    if (!authReady || !user) return;
    let cancelled = false;

    const ensureUserProfile = async () => {
      const userPath = `users/${user.uid}`;
      try {
        const userRef = doc(db, 'users', user.uid);
        const snap = await getDoc(userRef);
        if (!snap.exists()) {
          const initialProfile: UserProfile = {
            uid: user.uid,
            displayName: (user.displayName || 'عميل كتبيا').slice(0, 100),
            email: (user.email || 'reader@kotobya.web.app').slice(0, 200),
            phone: '',
            secondaryPhone: '',
            whatsappNumber: '',
            governorate: 'القاهرة',
            address: '',
            landmark: '',
            profileCompleted: false,
            readerTheme: readerPrefs.theme,
            readerFontSize: readerPrefs.fontSize,
          };
          await setDoc(userRef, {
            ...initialProfile,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
          if (!cancelled) {
            setUserProfile(initialProfile);
            const isAdminAccount =
              (user.email || '').toLowerCase() === ADMIN_EMAIL.toLowerCase();
            if (
              explicitUserSignInRef.current &&
              !isAdminAccount &&
              !isCartOpen &&
              activeTab !== 'admin' &&
              promptedProfileForUid.current !== user.uid
            ) {
              promptedProfileForUid.current = user.uid;
              setIsProfileModalOpen(true);
            }
            explicitUserSignInRef.current = false;
          }
        } else {
          const data = snap.data();
          const loadedProfile: UserProfile = {
            uid: user.uid,
            displayName: String(data.displayName || user.displayName || 'عميل كتبيا'),
            email: String(data.email || user.email || ''),
            phone: String(data.phone || ''),
            secondaryPhone: String(data.secondaryPhone || ''),
            whatsappNumber: String(data.whatsappNumber || ''),
            governorate: String(data.governorate || 'القاهرة'),
            address: String(data.address || ''),
            landmark: String(data.landmark || ''),
            profileCompleted: Boolean(data.profileCompleted),
            readerTheme:
              data.readerTheme === 'paper' ||
              data.readerTheme === 'light' ||
              data.readerTheme === 'dark'
                ? data.readerTheme
                : 'paper',
            readerFontSize:
              typeof data.readerFontSize === 'number'
                ? Math.min(28, Math.max(14, data.readerFontSize))
                : 19,
          };
          if (!cancelled) {
            setUserProfile(loadedProfile);
            setReaderPrefs({
              theme: loadedProfile.readerTheme,
              fontSize: loadedProfile.readerFontSize,
            });
            const isAdminAccount =
              (user.email || '').toLowerCase() === ADMIN_EMAIL.toLowerCase();
            if (
              explicitUserSignInRef.current &&
              !isAdminAccount &&
              !isCartOpen &&
              !loadedProfile.profileCompleted &&
              activeTab !== 'admin' &&
              promptedProfileForUid.current !== user.uid
            ) {
              promptedProfileForUid.current = user.uid;
              setIsProfileModalOpen(true);
            }
            explicitUserSignInRef.current = false;
          }
        }
        if (!cancelled) {
          setProfileReady(true);
        }
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, userPath);
      }
    };

    ensureUserProfile();
    return () => {
      cancelled = true;
    };
  }, [authReady, user?.uid]);

  // Live Firestore Library Subscription
  useEffect(() => {
    if (!authReady || !user || !profileReady) return;
    const uid = user.uid;
    const libraryPath = `users/${uid}/library`;
    const q = query(
      collection(db, libraryPath),
      where('userId', '==', uid),
      limit(50)
    );

    const unsubscribe = onSnapshot(
      q,
      (snapshot) => {
        const items: LibraryItem[] = snapshot.docs.map((d) => d.data() as LibraryItem);
        setCloudLibrary(items);
      },
      (err) => {
        handleFirestoreError(err, OperationType.LIST, libraryPath);
      }
    );

    return unsubscribe;
  }, [authReady, user?.uid, profileReady]);

  // Live Firestore Orders Subscription
  useEffect(() => {
    if (!authReady || !user || !profileReady) return;
    const uid = user.uid;
    const ordersPath = `users/${uid}/orders`;
    const q = query(
      collection(db, ordersPath),
      where('userId', '==', uid),
      limit(50)
    );

    const unsubscribe = onSnapshot(
      q,
      (snapshot) => {
        const items: BookOrder[] = snapshot.docs.map((d) => d.data() as BookOrder);
        setCloudOrders(items);
      },
      (err) => {
        handleFirestoreError(err, OperationType.LIST, ordersPath);
      }
    );

    return unsubscribe;
  }, [authReady, user?.uid, profileReady]);

  // Effective merged library & orders
  const effectiveLibrary = useMemo(() => {
    if (!user) return localLibrary;
    const map = new Map<string, LibraryItem>();
    localLibrary.forEach((item) => map.set(item.bookId, item));
    cloudLibrary.forEach((item) => map.set(item.bookId, item));
    return Array.from(map.values());
  }, [user, localLibrary, cloudLibrary]);

  const effectiveOrders = useMemo(() => {
    if (!user) return localOrders;
    const map = new Map<string, BookOrder>();
    localOrders.forEach((o) => map.set(o.orderId, o));
    cloudOrders.forEach((o) => map.set(o.orderId, o));
    return Array.from(map.values());
  }, [user, localOrders, cloudOrders]);

  const ownedBookIds = useMemo(
    () => new Set(effectiveLibrary.map((i) => i.bookId)),
    [effectiveLibrary]
  );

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

  // Actions
  const handleSignIn = async () => {
    setAuthError(null);
    explicitUserSignInRef.current = true;
    try {
      await signInWithPopup(auth, googleProvider);
    } catch {
      explicitUserSignInRef.current = false;
      setAuthError('لم يكتمل تسجيل الدخول. تأكد من السماح بالنوافذ المنبثقة وحاول مجدداً.');
    }
  };

  const handleSignOut = async () => {
    await signOut(auth);
  };

  const handleSaveUserProfile = async (payload: {
    displayName: string;
    phone: string;
    secondaryPhone: string;
    whatsappNumber: string;
    governorate: string;
    address: string;
    landmark: string;
  }) => {
    if (!user) return;
    const userPath = `users/${user.uid}`;
    try {
      await updateDoc(doc(db, 'users', user.uid), {
        displayName: payload.displayName,
        phone: payload.phone,
        secondaryPhone: payload.secondaryPhone,
        whatsappNumber: payload.whatsappNumber,
        governorate: payload.governorate,
        address: payload.address,
        landmark: payload.landmark,
        profileCompleted: true,
        updatedAt: serverTimestamp(),
      });
      setUserProfile((prev) =>
        prev
          ? {
              ...prev,
              ...payload,
              profileCompleted: true,
            }
          : null
      );
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, userPath);
    }
  };

  const addBookToLibrary = async (bookId: string, format: BookFormat) => {
    const existingLocal = localLibrary.find((i) => i.bookId === bookId);
    const nextItem: LibraryItem = existingLocal
      ? { ...existingLocal, format }
      : {
          bookId,
          userId: user?.uid || 'guest',
          format,
          currentChapter: 0,
          progressPercent: 0,
          bookmarkedChapters: [],
        };

    setLocalLibrary((prev) => {
      const filtered = prev.filter((i) => i.bookId !== bookId);
      return [nextItem, ...filtered];
    });

    if (user && profileReady) {
      const itemPath = `users/${user.uid}/library/${bookId}`;
      try {
        const ref = doc(db, 'users', user.uid, 'library', bookId);
        const snap = await getDoc(ref);
        if (!snap.exists()) {
          await setDoc(ref, {
            bookId,
            userId: user.uid,
            format,
            currentChapter: 0,
            progressPercent: 0,
            bookmarkedChapters: [],
            addedAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        } else {
          await updateDoc(ref, {
            format,
            updatedAt: serverTimestamp(),
          });
        }
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, itemPath);
      }
    }
  };

  const handleAddToCart = (book: Book, format: BookFormat = 'ebook') => {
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
    if (cart.length === 0 || !user) return null;

    const hasPrintItems = cart.some(
      (item) => item.format === 'print' || item.format === 'both'
    );
    const subtotal = cart.reduce(
      (sum, item) => sum + getFormatPrice(item.book, item.format) * item.quantity,
      0
    );
    const shippingFee = hasPrintItems && subtotal > 0 && subtotal < 500 ? 45 : 0;
    const totalAmount = Math.max(1, subtotal + shippingFee);
    const itemCount = Math.min(
      50,
      cart.reduce((sum, item) => sum + item.quantity, 0)
    );
    const bookIds = Array.from(new Set(cart.map((item) => item.book.id))).slice(0, 50);
    const itemsSummary = cart
      .map(
        (item) =>
          `${item.book.title} (${getFormatLabel(item.format)} × ${item.quantity})`
      )
      .join(' | ')
      .slice(0, 600);
    const orderId = `KTB_${Date.now().toString(36).toUpperCase()}`;

    const newOrder: BookOrder = {
      orderId,
      userId: user.uid,
      customerName: payload.customerName,
      customerEmail: (user.email || '').slice(0, 200),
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
      userId: user.uid,
      customerName: payload.customerName,
      customerEmail: (user.email || '').slice(0, 200),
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

    // Save to user orders & global orders for admin visibility + update saved profile
    if (profileReady) {
      const userOrderPath = `users/${user.uid}/orders/${orderId}`;
      try {
        await setDoc(doc(db, 'users', user.uid, 'orders', orderId), firestoreOrderPayload);
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, userOrderPath);
      }

      const globalOrderPath = `orders/${orderId}`;
      try {
        await setDoc(doc(db, 'orders', orderId), firestoreOrderPayload);
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, globalOrderPath);
      }

      try {
        await updateDoc(doc(db, 'users', user.uid), {
          displayName: payload.customerName,
          phone: payload.phone,
          secondaryPhone: payload.secondaryPhone,
          whatsappNumber: payload.whatsappNumber,
          governorate: payload.governorate,
          address: payload.address,
          landmark: payload.landmark,
          profileCompleted: true,
          updatedAt: serverTimestamp(),
        });
        setUserProfile((prev) =>
          prev
            ? {
                ...prev,
                displayName: payload.customerName,
                phone: payload.phone,
                secondaryPhone: payload.secondaryPhone,
                whatsappNumber: payload.whatsappNumber,
                governorate: payload.governorate,
                address: payload.address,
                landmark: payload.landmark,
                profileCompleted: true,
              }
            : null
        );
      } catch {
        // non-blocking profile sync
      }
    }

    setLocalOrders((prev) => [newOrder, ...prev]);

    for (const item of cart) {
      await addBookToLibrary(item.book.id, item.format);
    }

    setCart([]);
    return newOrder;
  };

  const handleOpenReader = (
    book: Book,
    previewOnly: boolean,
    initialChapter?: number
  ) => {
    const entry = effectiveLibrary.find((i) => i.bookId === book.id);
    setReaderSession({
      book,
      previewOnly: previewOnly && !ownedBookIds.has(book.id) && !book.isFreeEbook,
      initialChapter: initialChapter ?? entry?.currentChapter ?? 0,
    });
  };

  const handleReaderProgressChange = async (
    bookId: string,
    chapterIndex: number,
    progressPercent: number
  ) => {
    setLocalLibrary((prev) =>
      prev.map((item) =>
        item.bookId === bookId
          ? { ...item, currentChapter: chapterIndex, progressPercent }
          : item
      )
    );

    if (user && profileReady && ownedBookIds.has(bookId)) {
      const itemPath = `users/${user.uid}/library/${bookId}`;
      try {
        const ref = doc(db, 'users', user.uid, 'library', bookId);
        const snap = await getDoc(ref);
        if (snap.exists()) {
          const existingBookmarks = Array.isArray(snap.data().bookmarkedChapters)
            ? snap.data().bookmarkedChapters
            : [];
          await updateDoc(ref, {
            currentChapter: chapterIndex,
            progressPercent,
            bookmarkedChapters: existingBookmarks,
            updatedAt: serverTimestamp(),
          });
        }
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, itemPath);
      }
    }
  };

  const handleToggleBookmark = async (bookId: string, chapterIndex: number) => {
    const currentItem = effectiveLibrary.find((i) => i.bookId === bookId);
    const currentBookmarks = currentItem?.bookmarkedChapters || [];
    const nextBookmarks = currentBookmarks.includes(chapterIndex)
      ? currentBookmarks.filter((c) => c !== chapterIndex)
      : [...currentBookmarks, chapterIndex].slice(0, 50);

    setLocalLibrary((prev) =>
      prev.map((item) =>
        item.bookId === bookId ? { ...item, bookmarkedChapters: nextBookmarks } : item
      )
    );

    if (user && profileReady && ownedBookIds.has(bookId)) {
      const itemPath = `users/${user.uid}/library/${bookId}`;
      try {
        const ref = doc(db, 'users', user.uid, 'library', bookId);
        const snap = await getDoc(ref);
        if (snap.exists()) {
          await updateDoc(ref, {
            currentChapter: snap.data().currentChapter ?? 0,
            progressPercent: snap.data().progressPercent ?? 0,
            bookmarkedChapters: nextBookmarks,
            updatedAt: serverTimestamp(),
          });
        }
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, itemPath);
      }
    }
  };

  const syncReaderPrefs = (nextTheme: ReaderTheme, nextFontSize: number) => {
    setReaderPrefs({ theme: nextTheme, fontSize: nextFontSize });
    if (!user || !profileReady) return;
    if (prefsSaveTimer.current) {
      window.clearTimeout(prefsSaveTimer.current);
    }
    prefsSaveTimer.current = window.setTimeout(async () => {
      const userPath = `users/${user.uid}`;
      try {
        await updateDoc(doc(db, 'users', user.uid), {
          readerTheme: nextTheme,
          readerFontSize: nextFontSize,
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, userPath);
      }
    }, 1000);
  };

  const activeReaderBookmarks = readerSession
    ? effectiveLibrary.find((i) => i.bookId === readerSession.book.id)
        ?.bookmarkedChapters || []
    : [];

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

          {/* Zone 2: 4 Clean Single-Line Nav Links */}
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
            <button
              type="button"
              onClick={() => setActiveTab('library')}
              className={`hover:text-white transition-colors whitespace-nowrap shrink-0 py-1 border-b-2 ${
                activeTab === 'library'
                  ? 'border-[#D89A34] text-white font-semibold'
                  : 'border-transparent'
              }`}
            >
              مكتبتي ({effectiveLibrary.length})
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
              onClick={() => setActiveTab('admin')}
              className={`hover:text-white transition-colors whitespace-nowrap shrink-0 py-1 border-b-2 ${
                activeTab === 'admin'
                  ? 'border-[#D89A34] text-white font-semibold'
                  : 'border-transparent'
              }`}
            >
              لوحة الإدارة
            </button>
          </nav>

          {/* Zone 3: 1 Primary Action */}
          <div className="shrink-0">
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
      <header className="lg:hidden sticky top-0 z-40 h-12 bg-[#172A3D] text-[#FAF8F3] border-b border-[#253D56] px-4 flex items-center justify-between gap-2">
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

        <div className="flex items-center gap-2 shrink-0">
          <PWAInstallButton variant="compact" />
          <button
            type="button"
            onClick={() => setIsCartOpen(true)}
            aria-label="فتح سلة المشتريات"
            className="min-h-[38px] px-3 py-1.5 rounded-lg bg-[#D89A34] text-[#172A3D] text-xs font-bold hover:bg-[#E5A942] transition-colors inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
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
          cloudBooks={cloudBooks}
          onClose={() => setActiveTab('store')}
        />
      ) : activeTab === 'library' ? (
        <LibraryView
          user={user}
          authReady={authReady}
          userProfile={userProfile}
          books={allCatalogBooks}
          libraryItems={effectiveLibrary}
          orders={effectiveOrders}
          onSignIn={handleSignIn}
          onSignOut={handleSignOut}
          onEditProfile={() => setIsProfileModalOpen(true)}
          onOpenAdmin={() => setActiveTab('admin')}
          onOpenReader={(book, chapter) => handleOpenReader(book, false, chapter)}
          onBrowseStore={() => setActiveTab('store')}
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
                  روايات، كتب علمية، كتب أطفال، تاريخ، وتنمية ذاتية — اطلب نسختك الورقية مع توصيل لجميع المحافظات، أو اقرأ النسخ الإلكترونية مباشرة داخل تطبيق كتبيا على جوالك.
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

                  {authReady && !user && (
                    <button
                      type="button"
                      onClick={handleSignIn}
                      className="min-h-[46px] px-4 py-3 rounded-xl text-sm font-medium text-[#172A3D] hover:bg-[#EFECE5] transition-colors inline-flex items-center gap-1.5 whitespace-nowrap"
                    >
                      <UserIcon className="w-4 h-4 shrink-0 text-[#C45127]" />
                      <span>دخول بحساب Google</span>
                    </button>
                  )}

                  {user && (
                    <button
                      type="button"
                      onClick={() => setActiveTab('library')}
                      className="min-h-[46px] px-4 py-3 rounded-xl text-sm font-medium text-[#172A3D] hover:bg-[#EFECE5] transition-colors inline-flex items-center gap-1.5 whitespace-nowrap"
                    >
                      <Library className="w-4 h-4 shrink-0 text-[#C45127]" />
                      <span>مكتبتي ({effectiveLibrary.length})</span>
                    </button>
                  )}
                </div>

                {authError && (
                  <p className="mt-3 text-xs text-red-700">{authError}</p>
                )}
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
                  {allCatalogBooks.length} إصدارات
                </div>
                <div className="text-xs text-[#515C69] mt-0.5">
                  روايات، علمي، أطفال، تاريخ وتنمية ذاتية
                </div>
              </div>
              <div>
                <div className="font-mono-tabular text-xl font-bold text-[#172A3D]">
                  قراءة فورية
                </div>
                <div className="text-xs text-[#515C69] mt-0.5">
                  تفتح الفصول الرقمية مباشرة داخل التطبيق
                </div>
              </div>
              <div>
                <div className="font-mono-tabular text-xl font-bold text-[#172A3D]">
                  توصيل شامل
                </div>
                <div className="text-xs text-[#515C69] mt-0.5">
                  شحن الكتب الورقية لجميع المحافظات
                </div>
              </div>
              <div>
                <div className="font-mono-tabular text-xl font-bold text-[#172A3D]">
                  طلب عبر واتساب
                </div>
                <div className="text-xs text-[#515C69] mt-0.5">
                  تأكيد فوري لكل الطلبات على 01016798717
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
                  مكتبة كتبيا المختارة
                </h2>
                <p className="mt-1 text-sm text-[#515C69]">
                  اختر بين النسخة الإلكترونية الفورية أو النسخة الورقية المجلدة.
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
                  const isOwned = ownedBookIds.has(book.id);
                  const added = justAddedBookId === book.id;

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

                      <div className="mt-5 pt-4 border-t border-[#E7E1D6] flex items-center justify-between gap-3">
                        <div>
                          <div className="font-mono-tabular text-base font-bold text-[#172A3D]">
                            {book.isFreeEbook
                              ? 'مجاني رقمياً'
                              : `${book.ebookPrice} ${CURRENCY_LABEL}`}
                          </div>
                          <div className="text-[11px] text-[#515C69] font-mono-tabular">
                            الورقي {book.printPrice} {CURRENCY_LABEL}
                          </div>
                        </div>

                        <div className="flex items-center gap-2 shrink-0">
                          <button
                            type="button"
                            onClick={() => setSelectedBook(book)}
                            className="min-h-[42px] px-3.5 py-2 rounded-xl border border-[#D4CCC0] text-xs font-medium text-[#172A3D] hover:bg-[#FAF8F3] transition-colors whitespace-nowrap"
                          >
                            التفاصيل
                          </button>

                          {isOwned || book.isFreeEbook ? (
                            <button
                              type="button"
                              onClick={() => {
                                if (!isOwned) {
                                  addBookToLibrary(book.id, 'ebook');
                                }
                                handleOpenReader(book, false);
                              }}
                              className="min-h-[42px] px-4 py-2 rounded-xl bg-[#172A3D] text-[#FAF8F3] text-xs font-semibold hover:bg-[#11202F] transition-colors inline-flex items-center gap-1.5 whitespace-nowrap"
                            >
                              <BookOpen className="w-3.5 h-3.5 shrink-0 text-[#D89A34]" />
                              <span>اقرأ الآن</span>
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => handleAddToCart(book, 'ebook')}
                              className="min-h-[42px] px-4 py-2 rounded-xl bg-[#172A3D] text-[#FAF8F3] text-xs font-semibold hover:bg-[#11202F] transition-colors inline-flex items-center gap-1.5 whitespace-nowrap"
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
                          )}
                        </div>
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </section>

          {/* Mobile App & Offline Reader Showcase featuring Official Kotobya App Icon */}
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
                      ثبّت متجر كتبيا على هاتفك واقرأ دون إنترنت
                    </h2>
                  </div>
                </div>

                <p className="text-[15px] text-[#D6D9DF] leading-relaxed max-w-2xl">
                  تجربة موحدة تجمع متجر{' '}
                  <a
                    href={KOTOBYA_SITE_URL}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-[#E29B35] underline underline-offset-4 font-mono-tabular"
                    dir="ltr"
                  >
                    kotobya.web.app
                  </a>{' '}
                  مع تطبيق قراءة محمول يحفظ تقدمك، علاماتك المرجعية، والكتب التي اقتنيتها للعمل في أي وقت.
                </p>

                <div className="mt-6 flex flex-wrap items-center gap-3">
                  <PWAInstallButton variant="primary" />
                  <button
                    type="button"
                    onClick={() => handleOpenReader(allCatalogBooks[4] || BOOKS_CATALOG[0], false)}
                    className="min-h-[46px] px-5 py-3 rounded-xl bg-[#D89A34] text-[#172A3D] text-sm font-bold hover:bg-[#E5A942] transition-colors inline-flex items-center gap-2 whitespace-nowrap"
                  >
                    <BookOpen className="w-4 h-4 shrink-0" />
                    <span>جرّب القارئ التفاعلي الآن</span>
                  </button>
                </div>
              </div>

              <div className="lg:col-span-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-1 gap-4">
                <div className="p-4 rounded-2xl bg-white/5 border border-white/10">
                  <div className="flex items-center gap-2 text-sm font-semibold text-[#FAF8F3]">
                    <Smartphone className="w-4 h-4 text-[#D89A34]" />
                    <span>ثلاثة أوضاع للقراءة المريحة</span>
                  </div>
                  <p className="mt-1.5 text-xs text-[#D6D9DF] leading-relaxed">
                    بدّل بين الورقي الدافئ والنهاري والليلي مع تكبير الخط وحفظ موضع الفصول.
                  </p>
                </div>
                <div className="p-4 rounded-2xl bg-white/5 border border-white/10">
                  <div className="flex items-center gap-2 text-sm font-semibold text-[#FAF8F3]">
                    <Library className="w-4 h-4 text-[#D89A34]" />
                    <span>النسخ الورقية والرقمية معاً</span>
                  </div>
                  <p className="mt-1.5 text-xs text-[#D6D9DF] leading-relaxed">
                    توصيل للنسخ الورقية لجميع المحافظات، وفتح فوري للنسخ الرقمية في مكتبتك.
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
              onClick={() => setActiveTab('library')}
              className="hover:text-[#172A3D] transition-colors"
            >
              مكتبتي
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
        <div className="grid grid-cols-4 h-14 items-center">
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
            onClick={() => setActiveTab('library')}
            className={`min-h-[44px] flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium transition-colors ${
              activeTab === 'library' ? 'text-[#172A3D] font-bold' : 'text-[#515C69]'
            }`}
          >
            <Library className={`w-5 h-5 ${activeTab === 'library' ? 'text-[#C45127]' : ''}`} />
            <span>مكتبتي</span>
          </button>

          <button
            type="button"
            onClick={() => {
              const firstOwnedId = effectiveLibrary[0]?.bookId;
              const targetBook =
                allCatalogBooks.find((b) => b.id === firstOwnedId) || allCatalogBooks[0];
              handleOpenReader(targetBook, false);
            }}
            className="min-h-[44px] flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium text-[#515C69] hover:text-[#172A3D] transition-colors"
          >
            <BookOpen className="w-5 h-5" />
            <span>القارئ</span>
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
        </div>
      </nav>

      {/* Modals & Drawers */}
      <BookDetailModal
        book={selectedBook}
        isOwnedInLibrary={selectedBook ? ownedBookIds.has(selectedBook.id) : false}
        onClose={() => setSelectedBook(null)}
        onAddToCart={handleAddToCart}
        onOpenReader={(book, previewOnly) => handleOpenReader(book, previewOnly)}
        onClaimFreeBook={(book) => addBookToLibrary(book.id, 'ebook')}
      />

      <CartDrawer
        isOpen={isCartOpen}
        items={cart}
        isSignedIn={!!user}
        userProfile={userProfile}
        onClose={() => setIsCartOpen(false)}
        onUpdateQuantity={handleUpdateQuantity}
        onRemoveItem={handleRemoveItem}
        onSubmitOrder={handleSubmitOrder}
        onOpenLibrary={() => setActiveTab('library')}
        onRequestSignIn={handleSignIn}
      />

      <UserProfileModal
        isOpen={isProfileModalOpen}
        profile={userProfile}
        onClose={() => setIsProfileModalOpen(false)}
        onSave={handleSaveUserProfile}
      />

      {readerSession && (
        <BookReader
          book={readerSession.book}
          previewOnly={readerSession.previewOnly}
          initialChapter={readerSession.initialChapter}
          bookmarkedChapters={activeReaderBookmarks}
          theme={readerPrefs.theme}
          fontSize={readerPrefs.fontSize}
          onChangeTheme={(theme) => syncReaderPrefs(theme, readerPrefs.fontSize)}
          onChangeFontSize={(size) => syncReaderPrefs(readerPrefs.theme, size)}
          onProgressChange={(chapterIdx, pct) =>
            handleReaderProgressChange(readerSession.book.id, chapterIdx, pct)
          }
          onToggleBookmark={(chapterIdx) =>
            handleToggleBookmark(readerSession.book.id, chapterIdx)
          }
          onBuyFullBook={(book) => {
            setReaderSession(null);
            handleAddToCart(book, 'ebook');
            setIsCartOpen(true);
          }}
          onClose={() => setReaderSession(null)}
        />
      )}

      <OfflineIndicator />
    </div>
  );
}

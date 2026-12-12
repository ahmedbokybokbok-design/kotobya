export type BookCategory =
  | 'روايات'
  | 'كتب علمية'
  | 'كتب أطفال'
  | 'تاريخ'
  | 'تنمية ذاتية';

export type BookFormat = 'ebook' | 'print' | 'both';

export type ReaderTheme = 'paper' | 'light' | 'dark';

export interface BookChapter {
  index: number;
  title: string;
  readMinutes: number;
  paragraphs: string[];
}

export interface SvgCoverDesign {
  bgHex: string;
  accentHex: string;
  textHex: string;
  motif: 'arch' | 'compass' | 'waves';
  subtitle: string;
}

export interface Book {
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
  isFreeEbook?: boolean;
  editorialNote?: string;
  coverImage?: string;
  svgCover?: SvgCoverDesign;
  synopsis: string;
  chapters: BookChapter[];
  isFromCloud?: boolean;
  createdAtMs?: number;
}

export interface CartItem {
  book: Book;
  format: BookFormat;
  quantity: number;
}

export interface LibraryItem {
  bookId: string;
  userId: string;
  format: BookFormat;
  currentChapter: number;
  progressPercent: number;
  bookmarkedChapters: number[];
  addedAt?: unknown;
  updatedAt?: unknown;
}

export interface BookOrder {
  orderId: string;
  userId: string;
  customerName: string;
  customerEmail: string;
  phone: string;
  secondaryPhone?: string;
  whatsappNumber?: string;
  governorate: string;
  address: string;
  landmark?: string;
  paymentMethod: 'cod' | 'card';
  itemCount: number;
  totalAmount: number;
  status: 'confirmed' | 'preparing' | 'delivered';
  itemsSummary: string;
  bookIds: string[];
  createdAt?: unknown;
  localDate?: string;
}

export interface UserProfile {
  uid: string;
  displayName: string;
  email: string;
  phone: string;
  secondaryPhone?: string;
  whatsappNumber?: string;
  governorate: string;
  address: string;
  landmark?: string;
  profileCompleted: boolean;
  readerTheme: ReaderTheme;
  readerFontSize: number;
}

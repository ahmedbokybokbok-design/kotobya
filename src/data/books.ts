import { Book, BookOrder } from '../types/book';

export const KOTOBYA_SITE_URL = 'https://kotobya.web.app/';
export const KOTOBYA_WHATSAPP_INTL = '201016798717';
export const KOTOBYA_WHATSAPP_DISPLAY = '01016798717';
export const ADMIN_EMAIL = 'ahmedbokybokbok@gmail.com';
export const CURRENCY_LABEL = 'ج.م';

export const EGYPT_GOVERNORATES = [
  'القاهرة',
  'الجيزة',
  'الإسكندرية',
  'القليوبية',
  'الدقهلية',
  'الشرقية',
  'الغربية',
  'المنوفية',
  'البحيرة',
  'كفر الشيخ',
  'دمياط',
  'بورسعيد',
  'الإسماعيلية',
  'السويس',
  'الفيوم',
  'بني سويف',
  'المنيا',
  'أسيوط',
  'سوهاج',
  'قنا',
  'الأقصر',
  'أسوان',
  'البحر الأحمر',
  'مطروح',
  'الوادي الجديد',
  'شمال سيناء',
  'جنوب سيناء',
];

export const KOTOBYA_COVER_IMAGE =
  '/assets/aistudio/Gemini_Generated_Image_drb9mrdrb9mrdrb9__1__7b1dd8ad.jpeg';

export const KOTOBYA_APP_ICON_IMAGE =
  '/assets/aistudio/Gemini_Generated_Image_drb9mrdrb9mrdrb9__2__a270d896.jpeg';

export const KOTOBYA_LOGO_IMAGE =
  '/assets/aistudio/Gemini_Generated_Image_drb9mrdrb9mrdrb9_a2c75919.jpeg';

export interface ParsedOrderItem {
  number: number;
  title: string;
  quantity: number;
  unitPrice: number | null;
  lineTotal: number | null;
}

export interface OrderPriceBreakdown {
  items: ParsedOrderItem[];
  booksSubtotal: number | null;
  shippingFee: number | null;
  totalAmount: number;
}

function findBookPriceInCatalog(
  title: string,
  catalogBooks: Book[]
): number | null {
  const normalized = title.trim().toLowerCase();
  if (!normalized) return null;
  const matched = catalogBooks.find(
    (b) => b.title.trim().toLowerCase() === normalized
  );
  if (!matched) return null;
  return matched.printPrice > 0 ? matched.printPrice : 150;
}

export function parseOrderItems(
  order: BookOrder,
  catalogBooks: Book[] = BOOKS_CATALOG
): ParsedOrderItem[] {
  const raw = (order.itemsSummary || '').trim();
  if (!raw) return [];

  // Prefer newline-separated numbered format, fallback to legacy ' | ' delimiter
  const segments = raw.includes('\n')
    ? raw
        .split('\n')
        .map((s) => s.trim())
        .filter(Boolean)
    : raw
        .split(' | ')
        .map((s) => s.trim())
        .filter(Boolean);

  return segments.map((segment, index) => {
    // Pattern 1: "1. عنوان الكتاب — الكمية: 2 × 210 ج.م = 420 ج.م"
    const richMatch = segment.match(
      /^\s*(\d+)\.\s*(.+?)\s*(?:—|-)\s*الكمية:\s*(\d+)\s*×\s*(\d+(?:\.\d+)?)\s*(?:ج\.م|EGP)?\s*=\s*(\d+(?:\.\d+)?)\s*(?:ج\.م|EGP)?\s*$/
    );
    if (richMatch) {
      const num = Number(richMatch[1]) || index + 1;
      const title = richMatch[2].trim();
      const quantity = Math.max(1, Number(richMatch[3]) || 1);
      const unitPrice = Number(richMatch[4]);
      const lineTotal = Number(richMatch[5]);
      return {
        number: num,
        title,
        quantity,
        unitPrice: Number.isFinite(unitPrice) ? unitPrice : null,
        lineTotal: Number.isFinite(lineTotal) ? lineTotal : null,
      };
    }

    // Pattern 2: optional leading "1. " + optional trailing "(نسخة ورقية × 2)" or "(× 2)"
    const withoutIndex = segment.replace(/^\s*\d+\.\s*/, '').trim();
    const legacyMatch = withoutIndex.match(
      /^(.*?)\s*\((?:[^×)]*×\s*)?(\d+)\)\s*$/
    );
    const title = (legacyMatch ? legacyMatch[1] : withoutIndex).trim();
    const quantity = legacyMatch ? Math.max(1, Number(legacyMatch[2]) || 1) : 1;
    const lookedUpPrice = findBookPriceInCatalog(title, catalogBooks);

    return {
      number: index + 1,
      title: title || withoutIndex,
      quantity,
      unitPrice: lookedUpPrice,
      lineTotal: lookedUpPrice !== null ? lookedUpPrice * quantity : null,
    };
  });
}

export function getOrderBreakdown(
  order: BookOrder,
  catalogBooks: Book[] = BOOKS_CATALOG
): OrderPriceBreakdown {
  const items = parseOrderItems(order, catalogBooks);
  const allPriced =
    items.length > 0 && items.every((item) => item.lineTotal !== null);

  if (!allPriced) {
    return {
      items,
      booksSubtotal: null,
      shippingFee: null,
      totalAmount: order.totalAmount,
    };
  }

  const booksSubtotal = items.reduce(
    (sum, item) => sum + (item.lineTotal ?? 0),
    0
  );
  const shippingFee = Math.max(0, order.totalAmount - booksSubtotal);

  return {
    items,
    booksSubtotal,
    shippingFee,
    totalAmount: order.totalAmount,
  };
}

export function formatOrderItemsForWhatsApp(
  order: BookOrder,
  catalogBooks: Book[] = BOOKS_CATALOG
): string {
  const { items } = getOrderBreakdown(order, catalogBooks);
  if (items.length === 0) return order.itemsSummary;

  return items
    .map((item) => {
      if (item.unitPrice !== null && item.lineTotal !== null) {
        return `${item.number}. ${item.title} (${item.quantity} × ${item.unitPrice} ${CURRENCY_LABEL} = ${item.lineTotal} ${CURRENCY_LABEL})`;
      }
      return `${item.number}. ${item.title} (الكمية: ${item.quantity})`;
    })
    .join('\n');
}

export function buildOrderWhatsAppMessage(
  order: BookOrder,
  catalogBooks: Book[] = BOOKS_CATALOG
): string {
  const paymentText =
    order.paymentMethod === 'cod' ? 'الدفع عند الاستلام' : 'بطاقة إلكترونية';
  const breakdown = getOrderBreakdown(order, catalogBooks);
  const formattedItems = formatOrderItemsForWhatsApp(order, catalogBooks);

  return [
    '📚 *طلب جديد من متجر كتبيا (KOTOBYA)*',
    `رقم الطلب: #${order.orderId}`,
    `──────────────────`,
    `👤 *بيانات العميل والتواصل:*`,
    `الاسم: ${order.customerName}`,
    order.customerEmail ? `البريد: ${order.customerEmail}` : null,
    `الهاتف الأساسي: ${order.phone}`,
    order.secondaryPhone ? `الهاتف الاحتياطي: ${order.secondaryPhone}` : null,
    order.whatsappNumber ? `رقم الواتساب: ${order.whatsappNumber}` : null,
    order.governorate ? `المحافظة: ${order.governorate}` : null,
    `العنوان بالكامل: ${order.address}`,
    order.landmark ? `علامة مميزة للمنزل: ${order.landmark}` : null,
    `──────────────────`,
    `📖 *الكتب المطلوبة (${order.itemCount}):*`,
    formattedItems,
    `──────────────────`,
    `💳 وسيلة الدفع: ${paymentText}`,
    breakdown.booksSubtotal !== null
      ? `💵 مجموع الكتب: ${breakdown.booksSubtotal} ${CURRENCY_LABEL}`
      : null,
    breakdown.shippingFee !== null
      ? `🚚 الشحن: ${
          breakdown.shippingFee === 0
            ? 'مجاني'
            : `${breakdown.shippingFee} ${CURRENCY_LABEL}`
        }`
      : null,
    `💰 *الإجمالي النهائي: ${order.totalAmount} ${CURRENCY_LABEL}*`,
    `🌐 ${KOTOBYA_SITE_URL}`,
  ]
    .filter(Boolean)
    .join('\n');
}

export function normalizeEgyptWhatsApp(rawPhone: string): string {
  const digits = rawPhone.replace(/[^0-9]/g, '');
  if (!digits) return KOTOBYA_WHATSAPP_INTL;
  if (digits.startsWith('20')) return digits;
  if (digits.startsWith('0')) return `2${digits}`;
  return digits;
}

export function buildOrderWhatsAppUrl(
  order: BookOrder,
  catalogBooks: Book[] = BOOKS_CATALOG
): string {
  const text = encodeURIComponent(
    buildOrderWhatsAppMessage(order, catalogBooks)
  );
  return `https://wa.me/${KOTOBYA_WHATSAPP_INTL}?text=${text}`;
}

export function buildCustomerConfirmationWhatsAppMessage(
  order: BookOrder,
  catalogBooks: Book[] = BOOKS_CATALOG
): string {
  const paymentText =
    order.paymentMethod === 'cod'
      ? 'الدفع عند الاستلام'
      : 'بطاقة / محفظة إلكترونية';
  const breakdown = getOrderBreakdown(order, catalogBooks);
  const formattedItems = formatOrderItemsForWhatsApp(order, catalogBooks);

  return [
    `أهلاً بك يا أ/ *${order.customerName}* في متجر *كتبيا (KOTOBYA)* 📚`,
    `تم تأكيد طلبك بنجاح برقم: *#${order.orderId}*`,
    `──────────────────`,
    `📖 *الكتب المطلوبة:*`,
    formattedItems,
    breakdown.booksSubtotal !== null
      ? `💵 مجموع الكتب: ${breakdown.booksSubtotal} ${CURRENCY_LABEL}`
      : null,
    breakdown.shippingFee !== null
      ? `🚚 الشحن: ${
          breakdown.shippingFee === 0
            ? 'مجاني'
            : `${breakdown.shippingFee} ${CURRENCY_LABEL}`
        }`
      : null,
    `💰 *الإجمالي النهائي:* ${order.totalAmount} ${CURRENCY_LABEL}`,
    `💳 *وسيلة الدفع:* ${paymentText}`,
    `──────────────────`,
    `📍 *بيانات التوصيل المسجلة:*`,
    `المحافظة: ${order.governorate}`,
    `العنوان: ${order.address}`,
    order.landmark ? `علامة مميزة: ${order.landmark}` : null,
    `الهاتف: ${order.phone}${order.secondaryPhone ? ` / ${order.secondaryPhone}` : ''}`,
    `──────────────────`,
    `شكراً لاختيارك كتبيا — سيتواصل معك مندوب الشحن قبل الوصول.`,
    `${KOTOBYA_SITE_URL}`,
  ]
    .filter(Boolean)
    .join('\n');
}

export function buildCustomerWhatsAppConfirmUrl(
  order: BookOrder,
  catalogBooks: Book[] = BOOKS_CATALOG
): string {
  const targetNumber = normalizeEgyptWhatsApp(
    order.whatsappNumber || order.phone
  );
  const text = encodeURIComponent(
    buildCustomerConfirmationWhatsAppMessage(order, catalogBooks)
  );
  return `https://wa.me/${targetNumber}?text=${text}`;
}

export const BOOKS_CATALOG: Book[] = [
  {
    id: 'desert-mirrors',
    title: 'سكون الكثبان: مرايا الصحراء',
    author: 'د. سلمى المنصور',
    category: 'روايات',
    year: 2025,
    pages: 312,
    isbn: '978-9953-42-104-8',
    ebookPrice: 95,
    printPrice: 210,
    bundlePrice: 260,
    editorialNote: 'الأكثر قراءة',
    coverImage: '/src/assets/images/book_cover_desert_mirrors_1796690976924.jpg',
    synopsis:
      'رواية أدبية هادئة تتتبع رحلة رسام خرائط يعود إلى واحة قديمة بحثاً عن مخطوطة مفقودة، في تأمل عميق حول الذاكرة والزمان وتحولات المكان العربي الحديث.',
    chapters: [
      {
        index: 0,
        title: 'الفصل الأول: خط الأفق الأول',
        readMinutes: 4,
        paragraphs: [
          'حين تبلغ القافلة أطراف الرمال الحمراء قبيل الغروب، يتغير إيقاع الصوت في الفضاء المفتوح؛ تصبح الخطوات أكثر اتزاناً، ويستعيد السمع قدرته على التقاط همس الريح وهي تعيد رسم التلال الصامتة.',
          'كان طارق يحمل معه حقيبة جلدية صغيرة تضم عدسات مساحية ودفتر ملاحظات مشمعاً. لم يأتِ إلى هذه الواحة ليرسم حدوداً جديدة على الورق، بل ليطابق بين خريطة رسمها جده قبل سبعين عاماً وبين ما تبقى من الآبار القديمة.',
          'في المقاهي الحجرية المحاذية لسور النخيل، لا يسأل الناس عن الساعة، بل عن اتجاه الظل وعن موعد وصول البريد الأسبوعي. هناك أدرك أن الزمن في المدن الكبرى يُقاس بالسرعة، أما هنا فيُقاس بالبقاء.'
        ]
      },
      {
        index: 1,
        title: 'الفصل الثاني: دفاتر الحبر الكحلي',
        readMinutes: 5,
        paragraphs: [
          'في الغرفة العليا من الدار الطينية، فتح الصندوق الخشبي الذي لم يُمس منذ ربع قرن. كانت الأوراق تفوح برائحة خشب الأرز والحبر المعدني، وعلى هوامشها تعليقات بخط رقيق يصف منازل القمر ومواسم المطر.',
          'كل صفحة كانت تشير إلى محطة مفقودة بين الجبل والوادي. لم تكن مجرد إحداثيات جغرافية، بل كانت سجلاً لحوارات طويلة مع رعاة النجوم وبناة القنوات المائية الذين حفظوا توازن الحياة في أصعب التضاريس.'
        ]
      },
      {
        index: 2,
        title: 'الفصل الثالث: ما بعد السراب',
        readMinutes: 4,
        paragraphs: [
          'مع انبلاج الفجر الثالث، بدت الكثبان كأنها أمواج بحر تجمدت في لحظة صفاء نادرة. سار بمحاذاة الوادي الجاف حتى ظهرت بقايا الأقواس الحجرية التي تشبه بوابة مفتوحة على السماء.',
          'أدرك حينها أن البحث عن المخطوطة لم يكن غاية في ذاته، بل كان ذريعة ليصغي من جديد إلى إيقاع داخلي غاب عنه وسط صخب الشاشات والمواعيد المتلاحقة.'
        ]
      }
    ]
  },
  {
    id: 'architecture-light',
    title: 'هندسة الإدراك: الضوء والمادة',
    author: 'م. طارق الشهابي',
    category: 'كتب علمية',
    year: 2026,
    pages: 264,
    isbn: '978-9953-42-218-2',
    ebookPrice: 115,
    printPrice: 250,
    bundlePrice: 310,
    editorialNote: 'إصدار حديث',
    coverImage: '/src/assets/images/book_cover_architecture_light_1796690976901.jpg',
    synopsis:
      'دراسة علمية وهندسية تستكشف فيزياء الضوء الطبيعي وتفاعل الكتل الحجرية والمواد المستدامة في العمارة الحديثة.',
    chapters: [
      {
        index: 0,
        title: 'الفصل الأول: الضوء بوصفه مادة إنشائية',
        readMinutes: 5,
        paragraphs: [
          'غالباً ما نفكر في الهندسة باعتبارها فن ترتيب الحجر والخرسانة والخشب، لكن الباحث الحقيقي يدرك أن العنصر الحاسم في كل فراغ هو الضوء الساقط داخله والظلال التي تتنقل على جدرانه.',
          'عندما يدخل شعاع الشمس عبر فتحة علوية ضيقة في قاعة هادئة، فإنه لا ينير المكان فحسب، بل يمنح الزمن شكلاً مرئياً يتحرك ببطء عبر الأرضية الحجرية من الصباح حتى المساء.'
        ]
      },
      {
        index: 1,
        title: 'الفصل الثاني: العتبات والأقواس الصامتة',
        readMinutes: 4,
        paragraphs: [
          'الأقواس المتكررة ليست زخرفة بصرية، بل هي إيقاع هندسي يوزع الأحمال الميكانيكية بأناقة ويمنح البصر مساراً متدرجاً نحو العمق.'
        ]
      }
    ]
  },
  {
    id: 'andalus-chronicles',
    title: 'أسطرلاب الراصد: تاريخ السماء القديمة',
    author: 'أ. عبد الله الغرناطي',
    category: 'تاريخ',
    year: 2024,
    pages: 390,
    isbn: '978-9953-42-089-8',
    ebookPrice: 130,
    printPrice: 280,
    bundlePrice: 350,
    editorialNote: 'طبعة محققة',
    coverImage: '/src/assets/images/book_cover_andalus_chronicles_1796690977387.jpg',
    synopsis:
      'سرد تاريخي موثق لتطور علوم الفلك والملاحة البحرية وصناعة الأسطرلاب بين قرطبة وبغداد وسمرقند، مع شروح مبسطة للآلات الفلكية القديمة.',
    chapters: [
      {
        index: 0,
        title: 'الفصل الأول: النحاس الذي يقرأ النجوم',
        readMinutes: 5,
        paragraphs: [
          'في دكاكين الصاغة والفلكيين بقرطبة وطليطلة، لم يكن الأسطرلاب مجرد أداة نحاسية مصقولة، بل كان حاسوباً تناظرياً محمولاً يختزل حركة القبة السماوية في راحة اليد.',
          'كان الصانع يبدأ بصفيحة مستوية، ثم يحفر عليها إسقاطات دوائر الأفق وخطوط الارتفاع بدقة رياضية مدهشة، ليتمكن المسافر في البر والبحر من معرفة وقته وموقعه بمجرد رصد نجم واحد.'
        ]
      },
      {
        index: 1,
        title: 'الفصل الثاني: ملاحو البحار المفتوحة',
        readMinutes: 4,
        paragraphs: [
          'عندما أبحر الملاحون عبر المحيط الهندي، اعتمدوا على قياس ارتفاع القطب الشمالي وطوروا جداول للرياح الموسمية مكنتهم من عبور آلاف الأميال والعودة في الموعد المحدد.'
        ]
      }
    ]
  },
  {
    id: 'future-systems',
    title: 'الشبكة والمنطق: مقدمة في الأنظمة العلمية',
    author: 'نورة القحطاني',
    category: 'كتب علمية',
    year: 2026,
    pages: 228,
    isbn: '978-9953-42-312-7',
    ebookPrice: 105,
    printPrice: 220,
    bundlePrice: 280,
    coverImage: '/src/assets/images/book_cover_future_systems_1796690977980.jpg',
    synopsis:
      'مرجع علمي مبسط يشرح التفكير المنظومي، النمذجة الرياضية، وتصميم الأنظمة الرقمية الدقيقة بلغة واضحة للطلاب والمهتمين.',
    chapters: [
      {
        index: 0,
        title: 'الفصل الأول: النظام تحت الفوضى البصرية',
        readMinutes: 4,
        paragraphs: [
          'البنية العلمية الجيدة لا تبدأ من التعقيد، بل من فهم العلاقات الأساسية التي تربط أجزاء النظام ببعضها وتمنحها توازناً قابلاً للقياس.',
          'المساحات الواضحة بين المعطيات تساعد العقل على إدراك الأنماط المتكررة بسرعة أكبر وبنسبة خطأ أقل.'
        ]
      }
    ]
  },
  {
    id: 'quiet-mornings',
    title: 'حقول الهدوء: خطوات لبناء العادات اليومية',
    author: 'ليلى عبد الرحمن',
    category: 'تنمية ذاتية',
    year: 2025,
    pages: 176,
    isbn: '978-9953-42-199-4',
    ebookPrice: 0,
    printPrice: 150,
    bundlePrice: 150,
    isFreeEbook: false,
    editorialNote: 'اختيار القراء',
    coverImage: '/src/assets/images/book_cover_quiet_mornings_1796690978376.jpg',
    synopsis:
      'دليل عملي هادئ لإدارة الوقت، استعادة التركيز العميق، وبناء روتين صباحي متوازن بعيداً عن تشتت الإشعارات.',
    chapters: [
      {
        index: 0,
        title: 'الصباح الأول: قبل أن يستيقظ الشارع',
        readMinutes: 3,
        paragraphs: [
          'ثمة ساعة واحدة في اليوم لا تطلب منك شيئاً: الساعة التي تسبق ضجيج الإشعارات ورسائل العمل. في تلك الدقائق، يمكنك أن تستعيد صفاء ذهنك وترتب أولوياتك بهدوء.',
          'الكتب التي نقرؤها في الصباح الباكر تترك أثراً مختلفاً؛ لأن الذهن يكون صفحة صافية لم تزدحم بعد بضوضاء اليوم.',
          'احتفظ لنفسك بربع ساعة من القراءة اليومية المنتظمة، وستكتشف خلال أشهر قليلة كيف يتغير عمق تفكيرك وقراراتك.'
        ]
      },
      {
        index: 1,
        title: 'الصباح الثاني: قاعدة الخطوة الصغيرة',
        readMinutes: 3,
        paragraphs: [
          'العادات المستدامة لا تُبنى بالاندفاع المؤقت، بل بالالتزام اليومي البسيط الذي يسهل تكراره حتى في الأيام المزدحمة.'
        ]
      }
    ]
  },
  {
    id: 'little-astronaut',
    title: 'رحلة زيد إلى كوكب الحكايات',
    author: 'سارة التميمي',
    category: 'كتب أطفال',
    year: 2026,
    pages: 64,
    isbn: '978-9953-42-350-9',
    ebookPrice: 0,
    printPrice: 120,
    bundlePrice: 120,
    isFreeEbook: false,
    editorialNote: 'الأكثر مبيعاً للأطفال',
    svgCover: {
      bgHex: '#172A3D',
      accentHex: '#E29B35',
      textHex: '#FAF8F3',
      motif: 'compass',
      subtitle: 'قصة مصورة تنمي حب الاستطلاع والفضول العلمي'
    },
    synopsis:
      'قصة ممتعة ومناسبة للأطفال واليافعين عن الطفل زيد الذي يبني تلسكوباً صغيراً من الورق المقوى ويكتشف أسرار النجوم والكواكب.',
    chapters: [
      {
        index: 0,
        title: 'الحكاية الأولى: المنظار الورقي العجيب',
        readMinutes: 3,
        paragraphs: [
          'في ليلة صافية من ليالي الصيف، صعد زيد إلى سطح المنزل حاملاً منظاره الصغير الذي صنعه بمساعدة والده. كانت السماء تبدو مثل بساط أزرق داكن تتلألأ فوقه آلاف النقاط الذهبية.',
          'همس زيد بدهشة: هل لكل نجمة اسم وحكاية؟ فأجابه والده بابتسامة: نعم، والكتب هي السفينة التي تأخذنا في رحلة بين النجوم كلما فتحنا صفحاتها.'
        ]
      },
      {
        index: 1,
        title: 'الحكاية الثانية: القمر يبتسم للقرّاء',
        readMinutes: 3,
        paragraphs: [
          'في الليلة التالية، رسم زيد خريطة لقمره الفضي في دفتره، ووعد نفسه أن يقرأ كتاباً جديداً كل أسبوع ليجمع أكبر مكتبة صغيرة في غرفته.'
        ]
      }
    ]
  },
  {
    id: 'cairo-notebooks',
    title: 'دفاتر القاهرة: سيرة المقاهي والوراقين',
    author: 'جمال الغيطاني الابن',
    category: 'تاريخ',
    year: 2024,
    pages: 340,
    isbn: '978-9953-42-144-4',
    ebookPrice: 98,
    printPrice: 230,
    bundlePrice: 280,
    svgCover: {
      bgHex: '#2B231E',
      accentHex: '#C45127',
      textHex: '#FAF8F3',
      motif: 'arch',
      subtitle: 'وثائق وحكايات من قلب وسط البلد والأزهر'
    },
    synopsis:
      'جولة أدبية وتاريخية في أزقة الكتب القديمة والمقاهي الثقافية التي شهدت ولادة أهم المجلات والروايات العربية في القرن العشرين.',
    chapters: [
      {
        index: 0,
        title: 'الفصل الأول: رائحة الورق المعتّق في سور الأزبكية',
        readMinutes: 5,
        paragraphs: [
          'في الممرات الضيقة المظللة بأغطية القماش، تتجاور الطبعات الأولى المجلدة بالجلد مع المجلات الأدبية التي طُبعت في الأربعينيات. كل بائع هنا يحفظ خريطة الكتب بذاكرته لا بفهرس إلكتروني.',
          'البحث عن كتاب نادر يشبه التنقيب عن لؤلؤة هادئة؛ قد تدخل بحثاً عن عنوان معين فتخرج بدفتر مخطوط يغير مسار بحثك كله.'
        ]
      }
    ]
  },
  {
    id: 'maritime-routes',
    title: 'موانئ الذاكرة: قصص من ضفاف البحر',
    author: 'هدى السعيد',
    category: 'روايات',
    year: 2025,
    pages: 245,
    isbn: '978-9953-42-290-8',
    ebookPrice: 89,
    printPrice: 185,
    bundlePrice: 230,
    svgCover: {
      bgHex: '#172A3D',
      accentHex: '#D89A34',
      textHex: '#FAF8F3',
      motif: 'waves',
      subtitle: 'رواية قصصية عن السفر والانتظار'
    },
    synopsis:
      'اثنتا عشرة قصة مترابطة تدور في مدن ساحلية عتيقة، حيث تتقاطع مصائر البحارة والكتّاب والمسافرين العابرين.',
    chapters: [
      {
        index: 0,
        title: 'القصة الأولى: المنارة التي لم تنطفئ',
        readMinutes: 4,
        paragraphs: [
          'على الرصيف الحجري المبلل برذاذ الفجر، كانت القوارب الخشبية تتأرجح في إيقاع رتيب يشبه نبض ساعة قديمة. كان حارس المنارة يدوّن في سجلّه اليومي أسماء السفن العابرة واتجاه الرياح.',
          'قال لي وهو يغلق الدفتر الجلدي: البحر لا ينسى من يبحرون فيه باحترام، لكنه لا يرحم من يظنون أنهم أسياده.'
        ]
      }
    ]
  }
];

export const BOOK_CATEGORIES: Array<'الكل' | Book['category']> = [
  'الكل',
  'روايات',
  'كتب علمية',
  'كتب أطفال',
  'تاريخ',
  'تنمية ذاتية',
];

export function getFormatPrice(book: Book, format: 'ebook' | 'print' | 'both'): number {
  if (format === 'ebook') return book.ebookPrice;
  if (format === 'print') return book.printPrice > 0 ? book.printPrice : 150;
  return book.bundlePrice > 0 ? book.bundlePrice : 150;
}

export function getFormatLabel(format: 'ebook' | 'print' | 'both'): string {
  if (format === 'ebook') return 'نسخة إلكترونية';
  if (format === 'print') return 'نسخة ورقية';
  return 'ورقي + إلكتروني';
}

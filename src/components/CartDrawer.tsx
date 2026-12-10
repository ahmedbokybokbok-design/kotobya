import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  MapPin,
  Minus,
  Phone,
  Plus,
  ShoppingBag,
  Trash2,
  UserCheck,
  X,
} from 'lucide-react';
import {
  CURRENCY_LABEL,
  EGYPT_GOVERNORATES,
  getFormatLabel,
  getFormatPrice,
} from '../data/books';
import { BookOrder, CartItem, UserProfile } from '../types/book';
import { BookCover } from './BookCover';

interface CartDrawerProps {
  isOpen: boolean;
  items: CartItem[];
  isSignedIn: boolean;
  userProfile: UserProfile | null;
  onClose: () => void;
  onUpdateQuantity: (bookId: string, format: CartItem['format'], delta: number) => void;
  onRemoveItem: (bookId: string, format: CartItem['format']) => void;
  onSubmitOrder: (payload: {
    customerName: string;
    phone: string;
    secondaryPhone: string;
    whatsappNumber: string;
    governorate: string;
    address: string;
    landmark: string;
    paymentMethod: 'cod' | 'card';
  }) => Promise<BookOrder | null>;
  onOpenLibrary: () => void;
  onRequestSignIn: () => void;
}

export const CartDrawer: React.FC<CartDrawerProps> = ({
  isOpen,
  items,
  isSignedIn,
  userProfile,
  onClose,
  onUpdateQuantity,
  onRemoveItem,
  onSubmitOrder,
  onOpenLibrary,
  onRequestSignIn,
}) => {
  const [customerName, setCustomerName] = useState('');
  const [phone, setPhone] = useState('');
  const [secondaryPhone, setSecondaryPhone] = useState('');
  const [whatsappNumber, setWhatsappNumber] = useState('');
  const [governorate, setGovernorate] = useState('القاهرة');
  const [address, setAddress] = useState('');
  const [landmark, setLandmark] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<'cod' | 'card'>('cod');
  const [formError, setFormError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [confirmedOrder, setConfirmedOrder] = useState<BookOrder | null>(null);

  useEffect(() => {
    if (userProfile) {
      if (!customerName && userProfile.displayName) {
        setCustomerName(userProfile.displayName);
      }
      if (!phone && userProfile.phone) {
        setPhone(userProfile.phone);
      }
      if (!secondaryPhone && userProfile.secondaryPhone) {
        setSecondaryPhone(userProfile.secondaryPhone);
      }
      if (!whatsappNumber && userProfile.whatsappNumber) {
        setWhatsappNumber(userProfile.whatsappNumber);
      }
      if (userProfile.governorate) {
        setGovernorate(userProfile.governorate);
      }
      if (!address && userProfile.address) {
        setAddress(userProfile.address);
      }
      if (!landmark && userProfile.landmark) {
        setLandmark(userProfile.landmark);
      }
    }
  }, [userProfile, isOpen]);

  if (!isOpen) return null;

  const hasPrintItems = items.some(
    (item) => item.format === 'print' || item.format === 'both'
  );
  const subtotal = items.reduce(
    (sum, item) => sum + getFormatPrice(item.book, item.format) * item.quantity,
    0
  );
  const shippingFee = hasPrintItems && subtotal > 0 && subtotal < 500 ? 45 : 0;
  const totalAmount = subtotal + shippingFee;

  const handleCheckout = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');

    const trimmedName = customerName.trim();
    const trimmedPhone = phone.trim();
    const trimmedSecondaryPhone = secondaryPhone.trim();
    const trimmedWhatsapp = whatsappNumber.trim();
    const trimmedAddress = address.trim();
    const trimmedLandmark = landmark.trim();

    if (!isSignedIn) {
      setFormError('يرجى تسجيل الدخول بحساب Google أولاً لإتمام الطلب وحفظه في حسابك.');
      return;
    }

    if (trimmedName.length < 2 || trimmedName.length > 100) {
      setFormError('يرجى إدخال الاسم الكامل (حرفين على الأقل).');
      return;
    }
    if (trimmedPhone.length < 8 || trimmedPhone.length > 30) {
      setFormError('يرجى إدخال رقم الهاتف الأساسي بشكل صحيح.');
      return;
    }
    if (trimmedSecondaryPhone.length < 8 || trimmedSecondaryPhone.length > 30) {
      setFormError('يرجى إدخال رقم الهاتف الاحتياطي بشكل صحيح (رقمين مختلفين أو رقم بديل).');
      return;
    }
    if (trimmedWhatsapp.length < 8 || trimmedWhatsapp.length > 30) {
      setFormError('يرجى إدخال رقم الواتساب بشكل صحيح للتواصل معك.');
      return;
    }
    if (trimmedAddress.length < 8 || trimmedAddress.length > 300) {
      setFormError('يرجى كتابة العنوان بالكامل (المنطقة، الشارع، رقم العمارة والشقة).');
      return;
    }
    if (trimmedLandmark.length < 3 || trimmedLandmark.length > 160) {
      setFormError('يرجى كتابة علامة مميزة قريبة من المنزل لتسهيل التوصيل.');
      return;
    }

    setSubmitting(true);
    try {
      const order = await onSubmitOrder({
        customerName: trimmedName,
        phone: trimmedPhone,
        secondaryPhone: trimmedSecondaryPhone,
        whatsappNumber: trimmedWhatsapp,
        governorate,
        address: trimmedAddress.slice(0, 300),
        landmark: trimmedLandmark.slice(0, 160),
        paymentMethod: hasPrintItems ? paymentMethod : 'card',
      });
      if (order) {
        setConfirmedOrder(order);
      }
    } catch {
      setFormError('تعذر إتمام الطلب حالياً. يرجى المحاولة مرة أخرى.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleClose = () => {
    setConfirmedOrder(null);
    setFormError('');
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-black/55 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="cart-drawer-title"
    >
      <div className="w-full max-w-md bg-[#FAF8F3] h-full flex flex-col border-r border-[#E7E1D6] shadow-2xl">
        {/* Drawer Header */}
        <div className="px-6 py-4 bg-[#172A3D] text-[#FAF8F3] flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <ShoppingBag className="w-5 h-5 text-[#D89A34]" />
            <h2 id="cart-drawer-title" className="font-serif-editorial text-xl font-bold">
              سلة المشتريات
            </h2>
          </div>
          <button
            type="button"
            onClick={handleClose}
            aria-label="إغلاق السلة"
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-[#D6D9DF] hover:bg-white/10 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Drawer Body */}
        <div className="flex-1 overflow-y-auto p-6">
          {confirmedOrder ? (
            <div className="py-4 text-center">
              <div className="w-14 h-14 mx-auto rounded-2xl bg-[#172A3D] text-[#D89A34] flex items-center justify-center mb-4">
                <CheckCircle2 className="w-8 h-8" />
              </div>
              <h3 className="font-serif-editorial text-2xl font-bold text-[#172A3D]">
                تم تأكيد طلبك بنجاح
              </h3>
              <p className="mt-2 text-sm text-[#515C69] leading-relaxed">
                تم استلام طلبك رقم{' '}
                <span className="font-mono-tabular font-semibold text-[#172A3D]" dir="ltr">
                  #{confirmedOrder.orderId}
                </span>{' '}
                بنجاح، وسيتواصل معك فريق كتبيا لتأكيد موعد الشحن والتسليم.
              </p>

              <div className="mt-6 bg-white border border-[#E7E1D6] rounded-2xl p-4 text-right text-xs space-y-2.5 shadow-2xs">
                <div className="flex justify-between">
                  <span className="text-[#515C69]">العميل</span>
                  <span className="font-semibold text-[#172A3D]">{confirmedOrder.customerName}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#515C69]">الهاتف الأساسي</span>
                  <span className="font-mono-tabular text-[#172A3D]" dir="ltr">
                    {confirmedOrder.phone}
                  </span>
                </div>
                {confirmedOrder.secondaryPhone && (
                  <div className="flex justify-between">
                    <span className="text-[#515C69]">الهاتف الاحتياطي</span>
                    <span className="font-mono-tabular text-[#172A3D]" dir="ltr">
                      {confirmedOrder.secondaryPhone}
                    </span>
                  </div>
                )}
                {confirmedOrder.whatsappNumber && (
                  <div className="flex justify-between">
                    <span className="text-[#515C69]">رقم الواتساب</span>
                    <span className="font-mono-tabular text-[#172A3D]" dir="ltr">
                      {confirmedOrder.whatsappNumber}
                    </span>
                  </div>
                )}
                <div className="flex justify-between">
                  <span className="text-[#515C69]">المحافظة</span>
                  <span className="font-medium text-[#172A3D]">{confirmedOrder.governorate}</span>
                </div>
                <div className="flex justify-between gap-4">
                  <span className="text-[#515C69] shrink-0">العنوان بالكامل</span>
                  <span className="text-[#172A3D] text-left">{confirmedOrder.address}</span>
                </div>
                {confirmedOrder.landmark && (
                  <div className="flex justify-between gap-4">
                    <span className="text-[#515C69] shrink-0">علامة مميزة</span>
                    <span className="text-[#172A3D] text-left">{confirmedOrder.landmark}</span>
                  </div>
                )}
                <div className="pt-2.5 border-t border-[#E7E1D6] text-[#172A3D]">
                  <span className="text-[#515C69] block mb-1">الكتب المطلوبة:</span>
                  <p className="leading-relaxed font-medium">{confirmedOrder.itemsSummary}</p>
                </div>
                <div className="flex justify-between pt-2.5 border-t border-[#E7E1D6] text-sm">
                  <span className="font-semibold text-[#172A3D]">الإجمالي</span>
                  <span className="font-mono-tabular font-bold text-[#C45127]">
                    {confirmedOrder.totalAmount} {CURRENCY_LABEL}
                  </span>
                </div>
              </div>

              <button
                type="button"
                onClick={() => {
                  handleClose();
                  onOpenLibrary();
                }}
                className="mt-5 w-full min-h-[46px] py-3 bg-[#172A3D] text-[#FAF8F3] text-sm font-semibold rounded-xl hover:bg-[#11202F] transition-colors"
              >
                انتقل إلى مكتبتي للقراءة
              </button>
            </div>
          ) : items.length === 0 ? (
            <div className="py-16 text-center">
              <ShoppingBag className="w-10 h-10 mx-auto text-[#B5AFA4] mb-3" />
              <p className="font-serif-editorial text-xl font-bold text-[#172A3D]">
                سلة المشتريات فارغة
              </p>
              <p className="mt-2 text-sm text-[#515C69]">
                أضف كتباً ورقية أو إلكترونية من المتجر للبدء في القراءة أو الشحن.
              </p>
            </div>
          ) : (
            <div className="space-y-5">
              {/* Itemized List */}
              <ul className="divide-y divide-[#E7E1D6] bg-white border border-[#E7E1D6] rounded-2xl px-4">
                {items.map((item) => {
                  const unitPrice = getFormatPrice(item.book, item.format);
                  return (
                    <li key={`${item.book.id}-${item.format}`} className="py-4 flex gap-4">
                      <div className="w-16 h-22 rounded-lg overflow-hidden border border-[#E7E1D6] shrink-0">
                        <BookCover book={item.book} className="w-full h-full" />
                      </div>
                      <div className="flex-1 min-w-0">
                        <h3 className="font-serif-editorial text-base font-bold text-[#172A3D] truncate">
                          {item.book.title}
                        </h3>
                        <p className="text-xs text-[#515C69] mt-0.5">
                          {getFormatLabel(item.format)} ·{' '}
                          <span className="font-mono-tabular font-semibold text-[#172A3D]">
                            {unitPrice} {CURRENCY_LABEL}
                          </span>
                        </p>

                        <div className="mt-3 flex items-center justify-between">
                          <div className="inline-flex items-center border border-[#E7E1D6] rounded-lg bg-[#FAF8F3]">
                            <button
                              type="button"
                              aria-label="إنقاص الكمية"
                              onClick={() => onUpdateQuantity(item.book.id, item.format, -1)}
                              className="min-h-[36px] min-w-[36px] flex items-center justify-center text-[#172A3D] hover:bg-white rounded-r-lg transition-colors"
                            >
                              <Minus className="w-3.5 h-3.5" />
                            </button>
                            <span className="px-2.5 text-xs font-mono-tabular font-semibold">
                              {item.quantity}
                            </span>
                            <button
                              type="button"
                              aria-label="زيادة الكمية"
                              onClick={() => onUpdateQuantity(item.book.id, item.format, 1)}
                              className="min-h-[36px] min-w-[36px] flex items-center justify-center text-[#172A3D] hover:bg-white rounded-l-lg transition-colors"
                            >
                              <Plus className="w-3.5 h-3.5" />
                            </button>
                          </div>

                          <button
                            type="button"
                            aria-label="حذف الكتاب"
                            onClick={() => onRemoveItem(item.book.id, item.format)}
                            className="min-h-[36px] min-w-[36px] flex items-center justify-center text-[#515C69] hover:text-red-700 transition-colors"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    </li>
                  );
                })}
              </ul>

              {/* Google Sign-In Gate */}
              {!isSignedIn && (
                <div className="p-4 rounded-xl bg-white border border-[#D89A34] flex items-center justify-between gap-3">
                  <p className="text-xs text-[#172A3D] font-medium">
                    سجّل دخولك بحساب Google لحفظ بياناتك وإتمام الطلب بسهولة.
                  </p>
                  <button
                    type="button"
                    onClick={onRequestSignIn}
                    className="px-3.5 py-2 min-h-[40px] rounded-lg bg-[#172A3D] text-[#FAF8F3] text-xs font-semibold hover:bg-[#11202F] whitespace-nowrap shrink-0"
                  >
                    دخول بجوجل
                  </button>
                </div>
              )}

              {/* Professional Structured Customer Info & Delivery Form */}
              <form id="checkout-form" onSubmit={handleCheckout} className="space-y-4">
                {/* Card 1: Personal & Contact Numbers */}
                <div className="bg-white border border-[#E7E1D6] rounded-2xl p-4 space-y-3.5">
                  <div className="flex items-center gap-2 pb-2 border-b border-[#EFECE5]">
                    <div className="w-7 h-7 rounded-lg bg-[#172A3D] text-[#D89A34] flex items-center justify-center shrink-0">
                      <UserCheck className="w-4 h-4" />
                    </div>
                    <div>
                      <h3 className="text-xs font-bold text-[#172A3D]">بيانات العميل والتواصل</h3>
                      <p className="text-[11px] text-[#515C69]">
                        يرجى إدخال رقمين للتواصل ورقم الواتساب لضمان سرعة التسليم
                      </p>
                    </div>
                  </div>

                  <div>
                    <label htmlFor="checkout-name" className="block text-xs font-medium text-[#515C69] mb-1">
                      الاسم الكامل *
                    </label>
                    <input
                      id="checkout-name"
                      type="text"
                      required
                      maxLength={100}
                      value={customerName}
                      onChange={(e) => setCustomerName(e.target.value)}
                      placeholder="الاسم الثلاثي كما في البطاقة"
                      className="w-full min-h-[42px] px-3.5 rounded-xl border border-[#D4CCC0] bg-[#FAF8F3] text-sm text-[#172A3D] focus:outline-none focus:border-[#172A3D]"
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label htmlFor="checkout-phone" className="block text-xs font-medium text-[#515C69] mb-1">
                        رقم الهاتف الأساسي *
                      </label>
                      <div className="relative">
                        <Phone className="w-3.5 h-3.5 text-[#8B8F96] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                        <input
                          id="checkout-phone"
                          type="tel"
                          required
                          maxLength={30}
                          dir="ltr"
                          value={phone}
                          onChange={(e) => setPhone(e.target.value)}
                          placeholder="010XXXXXXXX"
                          className="w-full min-h-[42px] pl-9 pr-3 rounded-xl border border-[#D4CCC0] bg-[#FAF8F3] text-sm text-right font-mono-tabular text-[#172A3D] focus:outline-none focus:border-[#172A3D]"
                        />
                      </div>
                    </div>

                    <div>
                      <label htmlFor="checkout-phone2" className="block text-xs font-medium text-[#515C69] mb-1">
                        رقم هاتف احتياطي *
                      </label>
                      <div className="relative">
                        <Phone className="w-3.5 h-3.5 text-[#8B8F96] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                        <input
                          id="checkout-phone2"
                          type="tel"
                          required
                          maxLength={30}
                          dir="ltr"
                          value={secondaryPhone}
                          onChange={(e) => setSecondaryPhone(e.target.value)}
                          placeholder="011XXXXXXXX"
                          className="w-full min-h-[42px] pl-9 pr-3 rounded-xl border border-[#D4CCC0] bg-[#FAF8F3] text-sm text-right font-mono-tabular text-[#172A3D] focus:outline-none focus:border-[#172A3D]"
                        />
                      </div>
                    </div>
                  </div>

                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <label htmlFor="checkout-whatsapp" className="text-xs font-medium text-[#515C69]">
                        رقم الواتساب *
                      </label>
                      {phone.trim().length >= 8 && whatsappNumber !== phone && (
                        <button
                          type="button"
                          onClick={() => setWhatsappNumber(phone.trim())}
                          className="text-[11px] font-semibold text-[#C45127] hover:underline"
                        >
                          نفس الرقم الأساسي
                        </button>
                      )}
                    </div>
                    <input
                      id="checkout-whatsapp"
                      type="tel"
                      required
                      maxLength={30}
                      dir="ltr"
                      value={whatsappNumber}
                      onChange={(e) => setWhatsappNumber(e.target.value)}
                      placeholder="010XXXXXXXX"
                      className="w-full min-h-[42px] px-3.5 rounded-xl border border-[#D4CCC0] bg-[#FAF8F3] text-sm text-right font-mono-tabular text-[#172A3D] focus:outline-none focus:border-[#172A3D]"
                    />
                  </div>
                </div>

                {/* Card 2: Full Delivery Address & Landmark */}
                <div className="bg-white border border-[#E7E1D6] rounded-2xl p-4 space-y-3.5">
                  <div className="flex items-center gap-2 pb-2 border-b border-[#EFECE5]">
                    <div className="w-7 h-7 rounded-lg bg-[#C45127]/12 text-[#C45127] flex items-center justify-center shrink-0">
                      <MapPin className="w-4 h-4" />
                    </div>
                    <div>
                      <h3 className="text-xs font-bold text-[#172A3D]">عنوان التوصيل بالتفصيل</h3>
                      <p className="text-[11px] text-[#515C69]">
                        اكتب العنوان كاملاً مع أقرب علامة مميزة لمندوب الشحن
                      </p>
                    </div>
                  </div>

                  <div>
                    <label htmlFor="checkout-gov" className="block text-xs font-medium text-[#515C69] mb-1">
                      المحافظة *
                    </label>
                    <select
                      id="checkout-gov"
                      value={governorate}
                      onChange={(e) => setGovernorate(e.target.value)}
                      className="w-full min-h-[42px] px-3 rounded-xl border border-[#D4CCC0] bg-[#FAF8F3] text-sm text-[#172A3D] focus:outline-none focus:border-[#172A3D]"
                    >
                      {EGYPT_GOVERNORATES.map((gov) => (
                        <option key={gov} value={gov}>
                          {gov}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label htmlFor="checkout-address" className="block text-xs font-medium text-[#515C69] mb-1">
                      العنوان بالكامل *
                    </label>
                    <textarea
                      id="checkout-address"
                      rows={2}
                      required
                      maxLength={300}
                      value={address}
                      onChange={(e) => setAddress(e.target.value)}
                      placeholder="المدينة / الحي / المركز، اسم الشارع، رقم العقار، الدور والشقة..."
                      className="w-full p-3 rounded-xl border border-[#D4CCC0] bg-[#FAF8F3] text-sm text-[#172A3D] focus:outline-none focus:border-[#172A3D]"
                    />
                  </div>

                  <div>
                    <label htmlFor="checkout-landmark" className="block text-xs font-medium text-[#515C69] mb-1">
                      علامة مميزة للمنزل *
                    </label>
                    <input
                      id="checkout-landmark"
                      type="text"
                      required
                      maxLength={160}
                      value={landmark}
                      onChange={(e) => setLandmark(e.target.value)}
                      placeholder="مثال: بجوار مسجد / أمام صيدلية / ناصية شارع..."
                      className="w-full min-h-[42px] px-3.5 rounded-xl border border-[#D4CCC0] bg-[#FAF8F3] text-sm text-[#172A3D] focus:outline-none focus:border-[#172A3D]"
                    />
                  </div>
                </div>

                {/* Card 3: Payment Method */}
                <div>
                  <span className="block text-xs font-medium text-[#515C69] mb-2">وسيلة الدفع</span>
                  <div className="grid grid-cols-2 gap-2.5">
                    <button
                      type="button"
                      onClick={() => setPaymentMethod('cod')}
                      disabled={!hasPrintItems}
                      className={`min-h-[44px] px-3 py-2 rounded-xl border text-xs font-semibold transition-colors ${
                        !hasPrintItems
                          ? 'border-[#E7E1D6] text-[#B5AFA4] opacity-50 cursor-not-allowed'
                          : paymentMethod === 'cod'
                          ? 'border-[#172A3D] bg-[#172A3D] text-[#FAF8F3]'
                          : 'border-[#E7E1D6] bg-white text-[#515C69]'
                      }`}
                    >
                      الدفع عند الاستلام
                    </button>
                    <button
                      type="button"
                      onClick={() => setPaymentMethod('card')}
                      className={`min-h-[44px] px-3 py-2 rounded-xl border text-xs font-semibold transition-colors ${
                        paymentMethod === 'card' || !hasPrintItems
                          ? 'border-[#172A3D] bg-[#172A3D] text-[#FAF8F3]'
                          : 'border-[#E7E1D6] bg-white text-[#515C69]'
                      }`}
                    >
                      بطاقة / محفظة إلكترونية
                    </button>
                  </div>
                </div>

                {formError && (
                  <p className="text-xs font-medium text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2">
                    {formError}
                  </p>
                )}
              </form>
            </div>
          )}
        </div>

        {/* Footer Totals */}
        {!confirmedOrder && items.length > 0 && (
          <div className="p-6 border-t border-[#E7E1D6] bg-white space-y-3">
            <div className="flex justify-between text-xs text-[#515C69]">
              <span>المجموع الفرعي</span>
              <span className="font-mono-tabular">
                {subtotal} {CURRENCY_LABEL}
              </span>
            </div>
            <div className="flex justify-between text-xs text-[#515C69]">
              <span>الشحن الورقي {hasPrintItems && subtotal < 500 ? '(مجاني فوق 500 ج.م)' : ''}</span>
              <span className="font-mono-tabular">
                {shippingFee === 0 ? 'مجاني' : `${shippingFee} ${CURRENCY_LABEL}`}
              </span>
            </div>
            <div className="flex justify-between text-base font-bold text-[#172A3D] pt-2 border-t border-[#E7E1D6]">
              <span>الإجمالي</span>
              <span className="font-mono-tabular text-[#C45127]">
                {totalAmount} {CURRENCY_LABEL}
              </span>
            </div>

            <button
              type="submit"
              form="checkout-form"
              disabled={submitting}
              className="w-full min-h-[48px] py-3 bg-[#172A3D] text-[#FAF8F3] text-sm font-semibold rounded-xl hover:bg-[#11202F] transition-colors disabled:opacity-60"
            >
              {submitting ? 'جاري تأكيد الطلب...' : 'تأكيد وإتمام الطلب'}
            </button>
          </div>
        )}
      </div>
    </div>
  );
};

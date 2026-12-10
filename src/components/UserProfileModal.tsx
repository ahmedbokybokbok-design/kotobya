import React, { useEffect, useState } from 'react';
import { Check, MapPin, Phone, UserCheck, X } from 'lucide-react';
import { EGYPT_GOVERNORATES } from '../data/books';
import { UserProfile } from '../types/book';

interface UserProfileModalProps {
  isOpen: boolean;
  profile: UserProfile | null;
  onClose: () => void;
  onSave: (data: {
    displayName: string;
    phone: string;
    secondaryPhone: string;
    whatsappNumber: string;
    governorate: string;
    address: string;
    landmark: string;
  }) => Promise<void>;
}

export const UserProfileModal: React.FC<UserProfileModalProps> = ({
  isOpen,
  profile,
  onClose,
  onSave,
}) => {
  const [displayName, setDisplayName] = useState('');
  const [phone, setPhone] = useState('');
  const [secondaryPhone, setSecondaryPhone] = useState('');
  const [whatsappNumber, setWhatsappNumber] = useState('');
  const [governorate, setGovernorate] = useState('القاهرة');
  const [address, setAddress] = useState('');
  const [landmark, setLandmark] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [savedSuccess, setSavedSuccess] = useState(false);

  useEffect(() => {
    if (profile) {
      setDisplayName(profile.displayName || '');
      setPhone(profile.phone || '');
      setSecondaryPhone(profile.secondaryPhone || '');
      setWhatsappNumber(profile.whatsappNumber || '');
      setGovernorate(profile.governorate || 'القاهرة');
      setAddress(profile.address || '');
      setLandmark(profile.landmark || '');
    }
  }, [profile, isOpen]);

  if (!isOpen || !profile) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    const cleanName = displayName.trim();
    const cleanPhone = phone.trim();
    const cleanSecondary = secondaryPhone.trim();
    const cleanWhatsapp = whatsappNumber.trim();
    const cleanAddress = address.trim();
    const cleanLandmark = landmark.trim();

    if (cleanName.length < 2 || cleanName.length > 100) {
      setError('يرجى إدخال الاسم الكامل بشكل صحيح.');
      return;
    }
    if (cleanPhone.length < 8 || cleanPhone.length > 30) {
      setError('يرجى إدخال رقم الهاتف الأساسي بشكل صحيح.');
      return;
    }
    if (cleanSecondary.length < 8 || cleanSecondary.length > 30) {
      setError('يرجى إدخال رقم الهاتف الاحتياطي بشكل صحيح.');
      return;
    }
    if (cleanWhatsapp.length < 8 || cleanWhatsapp.length > 30) {
      setError('يرجى إدخال رقم الواتساب بشكل صحيح.');
      return;
    }
    if (cleanAddress.length < 8 || cleanAddress.length > 300) {
      setError('يرجى كتابة العنوان بالكامل (المنطقة، الشارع، العمارة والشقة).');
      return;
    }
    if (cleanLandmark.length < 3 || cleanLandmark.length > 160) {
      setError('يرجى كتابة علامة مميزة قريبة من المنزل.');
      return;
    }

    setSaving(true);
    try {
      await onSave({
        displayName: cleanName,
        phone: cleanPhone,
        secondaryPhone: cleanSecondary,
        whatsappNumber: cleanWhatsapp,
        governorate,
        address: cleanAddress,
        landmark: cleanLandmark,
      });
      setSavedSuccess(true);
      setTimeout(() => {
        setSavedSuccess(false);
        onClose();
      }, 900);
    } catch {
      setError('تعذر حفظ البيانات حالياً. يرجى المحاولة مجدداً.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/55 backdrop-blur-xs p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="profile-modal-title"
    >
      <div className="w-full sm:max-w-lg max-h-[92vh] overflow-y-auto bg-[#FAF8F3] border border-[#E7E1D6] rounded-t-3xl sm:rounded-2xl p-6 shadow-2xl">
        <div className="w-10 h-1.5 bg-[#D4CCC0] rounded-full mx-auto mb-4 sm:hidden" />

        <div className="flex items-start justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-xl bg-[#172A3D] text-[#D89A34] flex items-center justify-center shrink-0">
              <UserCheck className="w-5 h-5" />
            </div>
            <div>
              <h2
                id="profile-modal-title"
                className="font-serif-editorial text-xl font-bold text-[#172A3D]"
              >
                بيانات العميل والتوصيل
              </h2>
              <p className="text-xs text-[#515C69] mt-0.5">{profile.email}</p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="إغلاق نافذة البيانات"
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-[#515C69] hover:bg-[#EFECE5]"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
          <div className="bg-white border border-[#E7E1D6] rounded-xl p-4 space-y-3">
            <div className="flex items-center gap-2 text-xs font-bold text-[#172A3D]">
              <Phone className="w-3.5 h-3.5 text-[#D89A34]" />
              <span>الاسم وأرقام التواصل</span>
            </div>

            <div>
              <label htmlFor="prof-name" className="block text-xs font-medium text-[#515C69] mb-1">
                الاسم الكامل *
              </label>
              <input
                id="prof-name"
                type="text"
                required
                maxLength={100}
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                placeholder="الاسم الثلاثي"
                className="w-full min-h-[42px] px-3.5 rounded-xl border border-[#D4CCC0] bg-[#FAF8F3] text-sm text-[#172A3D] focus:outline-none focus:border-[#172A3D]"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label htmlFor="prof-phone" className="block text-xs font-medium text-[#515C69] mb-1">
                  الهاتف الأساسي *
                </label>
                <input
                  id="prof-phone"
                  type="tel"
                  required
                  maxLength={30}
                  dir="ltr"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="010XXXXXXXX"
                  className="w-full min-h-[42px] px-3.5 rounded-xl border border-[#D4CCC0] bg-[#FAF8F3] text-sm text-right font-mono-tabular text-[#172A3D] focus:outline-none focus:border-[#172A3D]"
                />
              </div>

              <div>
                <label htmlFor="prof-phone2" className="block text-xs font-medium text-[#515C69] mb-1">
                  هاتف احتياطي *
                </label>
                <input
                  id="prof-phone2"
                  type="tel"
                  required
                  maxLength={30}
                  dir="ltr"
                  value={secondaryPhone}
                  onChange={(e) => setSecondaryPhone(e.target.value)}
                  placeholder="011XXXXXXXX"
                  className="w-full min-h-[42px] px-3.5 rounded-xl border border-[#D4CCC0] bg-[#FAF8F3] text-sm text-right font-mono-tabular text-[#172A3D] focus:outline-none focus:border-[#172A3D]"
                />
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between mb-1">
                <label htmlFor="prof-whatsapp" className="text-xs font-medium text-[#515C69]">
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
                id="prof-whatsapp"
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

          <div className="bg-white border border-[#E7E1D6] rounded-xl p-4 space-y-3">
            <div className="flex items-center gap-2 text-xs font-bold text-[#172A3D]">
              <MapPin className="w-3.5 h-3.5 text-[#C45127]" />
              <span>عنوان التوصيل والعلامة المميزة</span>
            </div>

            <div>
              <label htmlFor="prof-gov" className="block text-xs font-medium text-[#515C69] mb-1">
                المحافظة *
              </label>
              <select
                id="prof-gov"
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
              <label htmlFor="prof-address" className="block text-xs font-medium text-[#515C69] mb-1">
                العنوان بالكامل *
              </label>
              <textarea
                id="prof-address"
                rows={2}
                required
                maxLength={300}
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                placeholder="المدينة / المركز / الحي، اسم الشارع، رقم العمارة والدور والشقة..."
                className="w-full p-3 rounded-xl border border-[#D4CCC0] bg-[#FAF8F3] text-sm text-[#172A3D] focus:outline-none focus:border-[#172A3D]"
              />
            </div>

            <div>
              <label htmlFor="prof-landmark" className="block text-xs font-medium text-[#515C69] mb-1">
                علامة مميزة للمنزل *
              </label>
              <input
                id="prof-landmark"
                type="text"
                required
                maxLength={160}
                value={landmark}
                onChange={(e) => setLandmark(e.target.value)}
                placeholder="مثال: بجوار مسجد / صيدلية / مدرسة..."
                className="w-full min-h-[42px] px-3.5 rounded-xl border border-[#D4CCC0] bg-[#FAF8F3] text-sm text-[#172A3D] focus:outline-none focus:border-[#172A3D]"
              />
            </div>
          </div>

          {error && (
            <p className="text-xs font-medium text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2">
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={saving}
            className="w-full min-h-[48px] py-3 rounded-xl bg-[#172A3D] text-[#FAF8F3] text-sm font-semibold hover:bg-[#11202F] transition-colors flex items-center justify-center gap-2 disabled:opacity-60"
          >
            {savedSuccess ? (
              <>
                <Check className="w-4 h-4 text-[#D89A34]" />
                <span>تم حفظ بياناتك بنجاح</span>
              </>
            ) : saving ? (
              <span>جاري الحفظ...</span>
            ) : (
              <span>حفظ البيانات واستكمال التسوق</span>
            )}
          </button>
        </form>
      </div>
    </div>
  );
};

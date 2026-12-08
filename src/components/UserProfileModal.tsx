import React, { useEffect, useState } from 'react';
import { Check, UserCheck, X } from 'lucide-react';
import { EGYPT_GOVERNORATES } from '../data/books';
import { UserProfile } from '../types/book';

interface UserProfileModalProps {
  isOpen: boolean;
  profile: UserProfile | null;
  onClose: () => void;
  onSave: (data: {
    displayName: string;
    phone: string;
    governorate: string;
    address: string;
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
  const [governorate, setGovernorate] = useState('القاهرة');
  const [address, setAddress] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [savedSuccess, setSavedSuccess] = useState(false);

  useEffect(() => {
    if (profile) {
      setDisplayName(profile.displayName || '');
      setPhone(profile.phone || '');
      setGovernorate(profile.governorate || 'القاهرة');
      setAddress(profile.address || '');
    }
  }, [profile, isOpen]);

  if (!isOpen || !profile) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    const cleanName = displayName.trim();
    const cleanPhone = phone.trim();
    const cleanAddress = address.trim();

    if (cleanName.length < 2 || cleanName.length > 100) {
      setError('يرجى إدخال الاسم الكامل بشكل صحيح.');
      return;
    }
    if (cleanPhone.length < 8 || cleanPhone.length > 30) {
      setError('يرجى إدخال رقم موبايل صحيح للتواصل عند الشحن.');
      return;
    }
    if (cleanAddress.length < 5 || cleanAddress.length > 300) {
      setError('يرجى كتابة العنوان التفصيلي (5 أحرف على الأقل).');
      return;
    }

    setSaving(true);
    try {
      await onSave({
        displayName: cleanName,
        phone: cleanPhone,
        governorate,
        address: cleanAddress,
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
      <div className="w-full sm:max-w-lg bg-[#FAF8F3] border border-[#E7E1D6] rounded-t-3xl sm:rounded-2xl p-6 shadow-2xl">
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
          <div>
            <label htmlFor="prof-name" className="block text-xs font-medium text-[#515C69] mb-1">
              الاسم الكامل
            </label>
            <input
              id="prof-name"
              type="text"
              required
              maxLength={100}
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              placeholder="الاسم الثلاثي"
              className="w-full min-h-[44px] px-3.5 rounded-xl border border-[#D4CCC0] bg-white text-sm text-[#172A3D] focus:outline-none focus:border-[#172A3D]"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label htmlFor="prof-phone" className="block text-xs font-medium text-[#515C69] mb-1">
                رقم الموبايل (واتساب / اتصال)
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
                className="w-full min-h-[44px] px-3.5 rounded-xl border border-[#D4CCC0] bg-white text-sm text-right text-[#172A3D] focus:outline-none focus:border-[#172A3D]"
              />
            </div>

            <div>
              <label htmlFor="prof-gov" className="block text-xs font-medium text-[#515C69] mb-1">
                المحافظة
              </label>
              <select
                id="prof-gov"
                value={governorate}
                onChange={(e) => setGovernorate(e.target.value)}
                className="w-full min-h-[44px] px-3 rounded-xl border border-[#D4CCC0] bg-white text-sm text-[#172A3D] focus:outline-none focus:border-[#172A3D]"
              >
                {EGYPT_GOVERNORATES.map((gov) => (
                  <option key={gov} value={gov}>
                    {gov}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label htmlFor="prof-address" className="block text-xs font-medium text-[#515C69] mb-1">
              العنوان التفصيلي للشحن
            </label>
            <textarea
              id="prof-address"
              rows={2}
              required
              maxLength={300}
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              placeholder="المركز / الحي، اسم الشارع، رقم العمارة والشقة..."
              className="w-full p-3.5 rounded-xl border border-[#D4CCC0] bg-white text-sm text-[#172A3D] focus:outline-none focus:border-[#172A3D]"
            />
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

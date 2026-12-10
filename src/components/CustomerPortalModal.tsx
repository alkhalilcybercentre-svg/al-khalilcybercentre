import React, { useState, useEffect } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import {
  X,
  UserCheck,
  Mail,
  Phone,
  ShieldCheck,
  FileText,
  Wallet,
  QrCode,
  Download,
  Lock,
  MessageCircle,
  LogOut,
  RefreshCw,
  CheckCircle2,
  Clock,
  AlertCircle,
  Copy,
  Check,
  Briefcase,
  FolderLock,
  Ticket,
  KeyRound,
  Eye,
  EyeOff,
  UploadCloud,
  Trash2,
  CalendarClock,
  Info
} from 'lucide-react';
import { CustomerPortalData, JobStatus, LockerDocumentItem, SiteInfo, WorkJob } from '../types';
import {
  clearCustomerBrowserStorage,
  customerLogin,
  customerLogout,
  deleteCustomerLockerDocument,
  downloadCustomerDocument,
  downloadCustomerLockerDocument,
  fetchCustomerPortalData,
  uploadCustomerLockerDocument
} from '../lib/api';

interface CustomerPortalModalProps {
  isOpen: boolean;
  onClose: () => void;
  siteInfo: SiteInfo;
  portalData: CustomerPortalData | null;
  onPortalDataChange: (data: CustomerPortalData | null) => void;
  onNavigateToTokenTracker?: () => void;
}

const MAX_LOCKER_UPLOAD_BYTES = 5 * 1024 * 1024; // 5 MB
const ALLOWED_LOCKER_MIMES = ['application/pdf', 'image/jpeg', 'image/png'];
const ALLOWED_LOCKER_EXT_RE = /\.(pdf|jpe?g|png)$/i;

export const CustomerPortalModal: React.FC<CustomerPortalModalProps> = ({
  isOpen,
  onClose,
  siteInfo,
  portalData,
  onPortalDataChange,
  onNavigateToTokenTracker
}) => {
  const [mobileNumber, setMobileNumber] = useState('');
  const [tokenNumber, setTokenNumber] = useState('');
  const [lockerPin, setLockerPin] = useState('');
  const [showLockerPin, setShowLockerPin] = useState(false);
  const [authLoading, setAuthLoading] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [sessionExpiredNotice, setSessionExpiredNotice] = useState<string | null>(null);

  const [activeTab, setActiveTab] = useState<'history' | 'locker'>('history');
  const [refreshing, setRefreshing] = useState(false);
  const [downloadingJobId, setDownloadingJobId] = useState<string | null>(null);
  const [downloadingLockerDocId, setDownloadingLockerDocId] = useState<string | null>(null);
  const [deletingLockerDocId, setDeletingLockerDocId] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [actionSuccess, setActionSuccess] = useState<string | null>(null);

  // Customer Locker Document Upload state
  const [uploadJobId, setUploadJobId] = useState<string>('');
  const [uploadTitle, setUploadTitle] = useState<string>('');
  const [uploadFile, setUploadFile] = useState<File | null>(null);
  const [uploadingLockerDoc, setUploadingLockerDoc] = useState(false);

  // Inactivity Session Auto-Logout Countdown (seconds)
  const defaultTimeoutSec = portalData?.customer?.sessionTimeoutSeconds || 600;
  const [secondsLeft, setSecondsLeft] = useState<number>(defaultTimeoutSec);

  const [upiPaymentTarget, setUpiPaymentTarget] = useState<{
    amount: number;
    title: string;
    tokenCode?: string;
  } | null>(null);
  const [copiedUpi, setCopiedUpi] = useState(false);

  // Strict privacy: wipe any residual storage keys and reset fields on initial page load / reload
  useEffect(() => {
    clearCustomerBrowserStorage();
    setMobileNumber('');
    setTokenNumber('');
    setLockerPin('');
  }, []);

  // Ensure login inputs are always empty whenever modal closes or session is cleared
  useEffect(() => {
    if (!isOpen || !portalData) {
      setMobileNumber('');
      setTokenNumber('');
      setLockerPin('');
      setShowLockerPin(false);
      setAuthError(null);
      setUploadFile(null);
      setUploadTitle('');
    } else {
      setSecondsLeft(portalData.customer.sessionTimeoutSeconds || 600);
      const firstActiveJob =
        portalData.jobs.find((j) => j.digitalLockerPassState === 'ACTIVE') || portalData.jobs[0];
      if (firstActiveJob) {
        setUploadJobId((prev) =>
          prev && portalData.jobs.some((j) => j.id === prev) ? prev : firstActiveJob.id
        );
      }
    }
  }, [isOpen, portalData]);

  // Auto-logout inactivity timer when logged into Customer Portal / Locker
  useEffect(() => {
    if (!isOpen || !portalData) return;

    const timeoutDuration = portalData.customer.sessionTimeoutSeconds || 600;
    let remaining = timeoutDuration;
    setSecondsLeft(remaining);

    const resetActivity = () => {
      remaining = timeoutDuration;
      setSecondsLeft(timeoutDuration);
    };

    const events: Array<keyof WindowEventMap> = ['mousedown', 'keydown', 'touchstart', 'scroll'];
    events.forEach((ev) => window.addEventListener(ev, resetActivity, { passive: true }));

    const intervalId = window.setInterval(async () => {
      remaining -= 1;
      setSecondsLeft(Math.max(0, remaining));
      if (remaining <= 0) {
        window.clearInterval(intervalId);
        setMobileNumber('');
        setTokenNumber('');
        setLockerPin('');
        setUpiPaymentTarget(null);
        setActionError(null);
        setActionSuccess(null);
        setActiveTab('history');
        onPortalDataChange(null);
        await customerLogout();
        setSessionExpiredNotice(
          'सुरक्षा के लिए निष्क्रियता के कारण आपका सत्र स्वतः लॉगआउट हो गया है (Session Timeout)। कृपया पुनः लॉगिन करें।'
        );
      }
    }, 1000);

    return () => {
      window.clearInterval(intervalId);
      events.forEach((ev) => window.removeEventListener(ev, resetActivity));
    };
  }, [isOpen, portalData, onPortalDataChange]);

  if (!isOpen) return null;

  const centreWhatsappDigits = (siteInfo.whatsapp || '9259837361').replace(/\D/g, '').slice(-10) || '9259837361';
  const upiId = (siteInfo.upiId || '9259837361@upi').trim();

  const clearLocalPortalState = () => {
    setMobileNumber('');
    setTokenNumber('');
    setLockerPin('');
    setShowLockerPin(false);
    setUpiPaymentTarget(null);
    setActionError(null);
    setActionSuccess(null);
    setAuthError(null);
    setUploadFile(null);
    setUploadTitle('');
    setActiveTab('history');
  };

  const formatCountdown = (sec: number) => {
    const mins = Math.floor(sec / 60);
    const rem = sec % 60;
    return `${String(mins).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
  };

  const formatDateTime = (iso?: string) => {
    if (!iso) return 'अभी तक एक्सेस नहीं हुआ';
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return iso;
    return d.toLocaleString('en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    });
  };

  const formatDateOnly = (dateStr?: string) => {
    if (!dateStr) return 'Not Set';
    const parsed = /^\d{4}-\d{2}-\d{2}$/.test(dateStr.trim())
      ? new Date(`${dateStr.trim()}T12:00:00`)
      : new Date(dateStr);
    if (Number.isNaN(parsed.getTime())) return dateStr;
    return parsed.toLocaleDateString('en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric'
    });
  };

  const formatFileSize = (bytes?: number) => {
    if (!bytes || bytes <= 0) return '0 KB';
    if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  };

  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    setSessionExpiredNotice(null);

    if (!/^\d{4,6}$/.test(lockerPin.trim())) {
      setAuthError('कृपया अपना 4 से 6 अंकों का Locker PIN दर्ज करें।');
      return;
    }

    setAuthLoading(true);
    try {
      const result = await customerLogin(mobileNumber, tokenNumber, lockerPin);
      onPortalDataChange(result.data);
      // Immediately clear login form state once authenticated so credentials never linger in DOM/state
      setMobileNumber('');
      setTokenNumber('');
      setLockerPin('');
      setShowLockerPin(false);
      setActionError(null);
      setActionSuccess(null);
    } catch (err: any) {
      setAuthError(
        err.message || 'लॉगिन असफल रहा। कृपया सही मोबाइल नंबर, टोकन नंबर और Locker PIN दर्ज करें।'
      );
    } finally {
      setAuthLoading(false);
    }
  };

  const handleRefresh = async () => {
    if (!portalData) return;
    setRefreshing(true);
    setActionError(null);
    setActionSuccess(null);
    try {
      const fresh = await fetchCustomerPortalData();
      onPortalDataChange(fresh);
    } catch (err: any) {
      setActionError(err.message || 'डेटा अपडेट करने में समस्या आई।');
      if (
        err.message?.toLowerCase().includes('sign in') ||
        err.message?.includes('सत्र') ||
        err.message?.includes('Timeout')
      ) {
        await customerLogout();
        clearLocalPortalState();
        onPortalDataChange(null);
      }
    } finally {
      setRefreshing(false);
    }
  };

  const handleLogout = async () => {
    clearLocalPortalState();
    setSessionExpiredNotice(null);
    onPortalDataChange(null);
    await customerLogout();
  };

  const handleCloseModal = async () => {
    clearLocalPortalState();
    setSessionExpiredNotice(null);
    onPortalDataChange(null);
    await customerLogout();
    onClose();
  };

  const handleDownloadPdf = async (job: WorkJob) => {
    setActionError(null);
    setActionSuccess(null);
    setDownloadingJobId(job.id);
    try {
      const { blob, filename } = await downloadCustomerDocument(
        job.id,
        job.completedDocOriginalName || `${job.trackingCode}-document.pdf`
      );
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      // Refresh portal data to reflect updated Last Accessed / Downloaded timestamp
      const fresh = await fetchCustomerPortalData().catch(() => null);
      if (fresh) onPortalDataChange(fresh);
    } catch (err: any) {
      setActionError(err.message || 'दस्तावेज़ डाउनलोड करने में समस्या आई।');
      if (err.message?.includes('सत्र') || err.message?.includes('Timeout')) {
        await customerLogout();
        clearLocalPortalState();
        onPortalDataChange(null);
      }
    } finally {
      setDownloadingJobId(null);
    }
  };

  const handleLockerFileSelect = (file: File | null) => {
    setActionError(null);
    setActionSuccess(null);
    if (!file) {
      setUploadFile(null);
      return;
    }
    const validType =
      ALLOWED_LOCKER_MIMES.includes(file.type) && ALLOWED_LOCKER_EXT_RE.test(file.name);
    if (!validType) {
      setActionError('केवल PDF, JPG और PNG फ़ाइलें ही अपलोड की जा सकती हैं (Allowed: PDF, JPG, PNG)।');
      setUploadFile(null);
      return;
    }
    if (file.size > MAX_LOCKER_UPLOAD_BYTES) {
      setActionError('फ़ाइल का आकार 5 MB से अधिक नहीं होना चाहिए (Max size: 5 MB)।');
      setUploadFile(null);
      return;
    }
    setUploadFile(file);
    if (!uploadTitle.trim()) {
      setUploadTitle(file.name.replace(/\.[^.]+$/, ''));
    }
  };

  const handleLockerUploadSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!portalData) return;
    setActionError(null);
    setActionSuccess(null);

    const targetJob =
      portalData.jobs.find((j) => j.id === uploadJobId) ||
      portalData.jobs.find((j) => j.digitalLockerPassState === 'ACTIVE') ||
      portalData.jobs[0];

    if (!targetJob) {
      setActionError('कोई वैध टोकन नहीं मिला।');
      return;
    }

    if (targetJob.digitalLockerPassState === 'EXPIRED') {
      setActionError(
        'आपका Digital Kagaz Suraksha Pass (₹49/वर्ष) समाप्त (Expired) हो चुका है। नया दस्तावेज़ अपलोड करने के लिए कृपया ₹49/वर्ष का नवीनीकरण (Renewal) करवाएं।'
      );
      return;
    }

    if (targetJob.digitalLockerPassState !== 'ACTIVE') {
      setActionError(
        'इस टोकन पर Digital Kagaz Suraksha Pass सक्रिय नहीं है। अपलोड करने के लिए ₹49/वर्ष पास सक्रिय करवाएं।'
      );
      return;
    }

    if (!uploadFile) {
      setActionError('कृपया अपलोड करने के लिए PDF, JPG या PNG फ़ाइल चुनें (अधिकतम 5 MB)।');
      return;
    }

    setUploadingLockerDoc(true);
    try {
      const updated = await uploadCustomerLockerDocument(targetJob.id, uploadFile, uploadTitle);
      onPortalDataChange(updated);
      setUploadFile(null);
      setUploadTitle('');
      setActionSuccess('दस्तावेज़ आपके डिजिटल लॉकर में सुरक्षित रूप से अपलोड हो गया है।');
    } catch (err: any) {
      setActionError(err.message || 'दस्तावेज़ अपलोड करने में त्रुटि हुई।');
      if (err.message?.includes('सत्र') || err.message?.includes('Timeout')) {
        await customerLogout();
        clearLocalPortalState();
        onPortalDataChange(null);
      }
    } finally {
      setUploadingLockerDoc(false);
    }
  };

  const handleDownloadLockerDoc = async (doc: LockerDocumentItem, mode: 'download' | 'view' = 'download') => {
    setActionError(null);
    setActionSuccess(null);
    setDownloadingLockerDocId(doc.id);
    try {
      const { blob, filename } = await downloadCustomerLockerDocument(
        doc.id,
        doc.originalName || `${doc.trackingCode}-doc`,
        mode
      );
      const url = URL.createObjectURL(blob);
      if (mode === 'view') {
        const win = window.open(url, '_blank', 'noopener,noreferrer');
        if (!win) {
          const a = document.createElement('a');
          a.href = url;
          a.download = filename;
          document.body.appendChild(a);
          a.click();
          a.remove();
        }
        setTimeout(() => URL.revokeObjectURL(url), 60_000);
      } else {
        const a = document.createElement('a');
        a.href = url;
        a.download = filename;
        document.body.appendChild(a);
        a.click();
        a.remove();
        URL.revokeObjectURL(url);
      }
      const fresh = await fetchCustomerPortalData().catch(() => null);
      if (fresh) onPortalDataChange(fresh);
    } catch (err: any) {
      setActionError(err.message || 'दस्तावेज़ खोलने में समस्या आई।');
      if (err.message?.includes('सत्र') || err.message?.includes('Timeout')) {
        await customerLogout();
        clearLocalPortalState();
        onPortalDataChange(null);
      }
    } finally {
      setDownloadingLockerDocId(null);
    }
  };

  const handleDeleteLockerDoc = async (doc: LockerDocumentItem) => {
    setActionError(null);
    setActionSuccess(null);
    setDeletingLockerDocId(doc.id);
    try {
      const updated = await deleteCustomerLockerDocument(doc.id);
      onPortalDataChange(updated);
      setActionSuccess('दस्तावेज़ लॉकर से हटा दिया गया है।');
    } catch (err: any) {
      setActionError(err.message || 'दस्तावेज़ हटाने में त्रुटि हुई।');
    } finally {
      setDeletingLockerDocId(null);
    }
  };

  const getStatusBadge = (status: JobStatus) => {
    switch (status) {
      case 'Ready':
        return {
          cls: 'bg-emerald-950/80 text-emerald-300 border-emerald-700/70',
          labelHi: 'तैयार है'
        };
      case 'Completed':
        return {
          cls: 'bg-teal-950/80 text-teal-300 border-teal-700/70',
          labelHi: 'पूरा हुआ'
        };
      case 'On Hold':
        return {
          cls: 'bg-rose-950/80 text-rose-300 border-rose-700/70',
          labelHi: 'रोका गया'
        };
      case 'Received':
        return {
          cls: 'bg-blue-950/80 text-blue-300 border-blue-700/70',
          labelHi: 'प्राप्त हुआ'
        };
      default:
        return {
          cls: 'bg-amber-950/80 text-amber-300 border-amber-700/70',
          labelHi: 'प्रोसेसिंग'
        };
    }
  };

  const buildUpiUri = (amount: number, note: string) => {
    const cleanAmt = Math.max(1, Math.round(amount));
    return `upi://pay?pa=${encodeURIComponent(upiId)}&pn=${encodeURIComponent(
      siteInfo.businessName || 'AL KHALIL CYBER CENTRE'
    )}&am=${cleanAmt}&cu=INR&tn=${encodeURIComponent(note)}`;
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/85 backdrop-blur-md flex items-center justify-center p-3 sm:p-5 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-label="Customer Portal / मेरा खाता"
    >
      <div className="bg-slate-900 border border-slate-700/80 rounded-3xl w-full max-w-4xl shadow-2xl overflow-hidden my-auto max-h-[92vh] flex flex-col text-slate-100">
        {/* Modal Header */}
        <div className="px-5 sm:px-7 py-4 bg-gradient-to-r from-indigo-950 via-slate-900 to-slate-900 border-b border-slate-800 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-indigo-600/20 border border-indigo-500/40 flex items-center justify-center text-indigo-400 shrink-0">
              <FolderLock className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base sm:text-lg font-black tracking-tight text-white">
                Customer Portal / मेरा खाता
              </h2>
              <p className="text-[11px] text-slate-400">
                AL KHALIL CYBER CENTRE • Work History, Udhar Khata &amp; Digital Document Locker
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={handleCloseModal}
            className="p-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white transition-colors cursor-pointer"
            aria-label="Close Customer Portal"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Modal Body */}
        <div className="p-5 sm:p-7 overflow-y-auto space-y-6 flex-1">
          {!portalData ? (
            /* =====================================================================
               CUSTOMER LOGIN SCREEN (MOBILE + TOKEN + 4-6 DIGIT LOCKER PIN, NO OTP)
               ===================================================================== */
            <div className="max-w-lg mx-auto space-y-5 py-2">
              <div className="text-center space-y-2">
                <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-indigo-500/15 border border-indigo-500/30 text-indigo-300 text-[11px] font-black uppercase tracking-wider">
                  <UserCheck className="w-3.5 h-3.5" />
                  <span>ग्राहक लॉगिन (MOBILE + TOKEN + LOCKER PIN • NO OTP)</span>
                </div>
                <h3 className="text-xl sm:text-2xl font-black text-white">
                  अपने सभी काम, उधार खाता और डिजिटल डॉक्यूमेंट देखें
                </h3>
                <p className="text-xs sm:text-sm text-slate-400 leading-relaxed">
                  सेंटर पर दर्ज अपना <strong className="text-slate-200">10 अंकों का मोबाइल नंबर</strong>,{' '}
                  <strong className="text-slate-200">टोकन नंबर</strong> और{' '}
                  <strong className="text-amber-300">4–6 अंकों का Locker PIN</strong> डालकर सुरक्षित लॉगिन करें।
                </p>
              </div>

              {sessionExpiredNotice && (
                <div className="p-3.5 rounded-2xl bg-amber-950/70 border border-amber-800 text-amber-200 text-xs flex items-start gap-2.5">
                  <Clock className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                  <span>{sessionExpiredNotice}</span>
                </div>
              )}

              {authError && (
                <div className="p-3.5 rounded-2xl bg-rose-950/70 border border-rose-800 text-rose-200 text-xs flex items-start gap-2.5">
                  <AlertCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
                  <span>{authError}</span>
                </div>
              )}

              <form
                onSubmit={handleLoginSubmit}
                autoComplete="off"
                className="space-y-4 bg-slate-950/80 border border-slate-800 rounded-2xl p-5"
              >
                <div>
                  <label
                    htmlFor="customer-portal-mobile"
                    className="block text-xs font-bold text-slate-300 mb-1.5"
                  >
                    Registered Mobile Number (10 अंकों का मोबाइल नंबर) *
                  </label>
                  <div className="relative">
                    <Phone className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      id="customer-portal-mobile"
                      name="customer_portal_mobile_nocache"
                      type="tel"
                      inputMode="numeric"
                      autoComplete="off"
                      autoCorrect="off"
                      spellCheck={false}
                      required
                      maxLength={10}
                      value={mobileNumber}
                      onChange={(e) => setMobileNumber(e.target.value.replace(/\D/g, '').slice(0, 10))}
                      placeholder="98XXXXXXXX"
                      className="w-full pl-10 pr-4 py-3 rounded-xl bg-slate-900 border border-slate-700 text-white font-mono text-sm focus:outline-hidden focus:ring-2 focus:ring-indigo-500"
                    />
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="customer-portal-token"
                    className="block text-xs font-bold text-slate-300 mb-1.5"
                  >
                    Token Number / Work ID (टोकन नंबर) *
                  </label>
                  <div className="relative">
                    <Ticket className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      id="customer-portal-token"
                      name="customer_portal_token_nocache"
                      type="text"
                      autoComplete="off"
                      autoCorrect="off"
                      autoCapitalize="characters"
                      spellCheck={false}
                      required
                      maxLength={24}
                      value={tokenNumber}
                      onChange={(e) => setTokenNumber(e.target.value.toUpperCase())}
                      placeholder="AK-58229"
                      className="w-full pl-10 pr-4 py-3 rounded-xl bg-slate-900 border border-slate-700 text-white font-mono uppercase text-sm focus:outline-hidden focus:ring-2 focus:ring-indigo-500"
                    />
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="customer-portal-pin"
                    className="block text-xs font-bold text-slate-300 mb-1.5"
                  >
                    Locker PIN / Passcode (4–6 अंकों का लॉकर पिन) *
                  </label>
                  <div className="relative">
                    <KeyRound className="w-4 h-4 text-amber-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      id="customer-portal-pin"
                      name="customer_portal_locker_pin_nocache"
                      type={showLockerPin ? 'text' : 'password'}
                      inputMode="numeric"
                      autoComplete="new-password"
                      autoCorrect="off"
                      spellCheck={false}
                      required
                      minLength={4}
                      maxLength={6}
                      value={lockerPin}
                      onChange={(e) => setLockerPin(e.target.value.replace(/\D/g, '').slice(0, 6))}
                      placeholder="4 से 6 अंकों का Locker PIN (e.g. 4829)"
                      className="w-full pl-10 pr-11 py-3 rounded-xl bg-slate-900 border border-slate-700 text-amber-300 font-mono tracking-widest text-sm focus:outline-hidden focus:ring-2 focus:ring-indigo-500"
                    />
                    <button
                      type="button"
                      onClick={() => setShowLockerPin(!showLockerPin)}
                      aria-label={showLockerPin ? 'Hide Locker PIN' : 'Show Locker PIN'}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white p-1 cursor-pointer"
                    >
                      {showLockerPin ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                  <p className="text-[11px] text-slate-400 mt-1.5">
                    बिना OTP के सुरक्षित लॉगिन: आपका Locker PIN सेंटर स्टाफ द्वारा आपके टोकन पर सेट किया जाता है।
                  </p>
                </div>

                <button
                  type="submit"
                  disabled={authLoading}
                  className="w-full py-3.5 px-5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-black text-xs sm:text-sm uppercase tracking-wider shadow-lg shadow-indigo-600/25 transition-all cursor-pointer disabled:opacity-50 flex items-center justify-center gap-2"
                >
                  {authLoading ? (
                    <>
                      <RefreshCw className="w-4 h-4 animate-spin" />
                      <span>Verifying...</span>
                    </>
                  ) : (
                    <>
                      <UserCheck className="w-4 h-4" />
                      <span>Login to My Account / मेरा खाता खोलें</span>
                    </>
                  )}
                </button>
              </form>

              <div className="p-4 rounded-2xl bg-slate-950/60 border border-slate-800/80 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs">
                <span className="text-slate-400">
                  केवल एक टोकन का स्टेटस देखना है? बिना लॉगिन किए सीधे Token Tracker उपयोग करें।
                </span>
                {onNavigateToTokenTracker && (
                  <button
                    type="button"
                    onClick={() => {
                      handleCloseModal();
                      onNavigateToTokenTracker();
                    }}
                    className="shrink-0 px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-indigo-300 font-bold border border-slate-700 cursor-pointer"
                  >
                    Quick Token Tracker →
                  </button>
                )}
              </div>
            </div>
          ) : (
            /* =====================================================================
               LOGGED-IN BILINGUAL CUSTOMER DASHBOARD
               ===================================================================== */
            <>
              {/* Customer Profile & Quick Session Controls */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-slate-950/80 border border-slate-800 rounded-2xl p-4">
                <div className="space-y-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-sm sm:text-base font-black text-white">
                      नमस्ते, {portalData.customer.name}
                    </span>
                    <span className="px-2 py-0.5 rounded bg-emerald-950/70 text-emerald-300 border border-emerald-800 text-[10px] font-bold">
                      PIN Verified Account
                    </span>
                    <span
                      className={`px-2 py-0.5 rounded text-[10px] font-mono font-bold border inline-flex items-center gap-1 ${
                        secondsLeft <= 60
                          ? 'bg-rose-950/70 text-rose-300 border-rose-800'
                          : 'bg-slate-900 text-amber-300 border-slate-700'
                      }`}
                      title="Inactivity auto-logout timer for locker security"
                    >
                      <Clock className="w-3 h-3" />
                      Auto-logout: {formatCountdown(secondsLeft)}
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center gap-3 text-xs text-slate-400">
                    <span className="flex items-center gap-1 font-mono">
                      <Phone className="w-3.5 h-3.5 text-emerald-400" />
                      +91 {portalData.customer.mobile}
                    </span>
                    {portalData.customer.tokenNumber && (
                      <span className="flex items-center gap-1 font-mono text-indigo-300">
                        <Ticket className="w-3.5 h-3.5 text-indigo-400" />
                        Verified Token: {portalData.customer.tokenNumber}
                      </span>
                    )}
                    {portalData.customer.email && (
                      <span className="flex items-center gap-1">
                        <Mail className="w-3.5 h-3.5 text-indigo-400" />
                        {portalData.customer.email}
                      </span>
                    )}
                  </div>
                  {portalData.customer.lastAccessedAt && (
                    <div className="text-[11px] text-slate-400 flex items-center gap-1.5">
                      <CalendarClock className="w-3.5 h-3.5 text-sky-400 shrink-0" />
                      <span>
                        Last Accessed / Downloaded:{' '}
                        <strong className="text-slate-200">{formatDateTime(portalData.customer.lastAccessedAt)}</strong>
                      </span>
                    </div>
                  )}
                </div>

                <div className="flex items-center gap-2 self-end sm:self-auto">
                  <button
                    type="button"
                    onClick={handleRefresh}
                    disabled={refreshing}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-bold border border-slate-700 cursor-pointer disabled:opacity-50"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} />
                    <span>Refresh</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleLogout}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-rose-950/70 hover:bg-rose-900 text-rose-300 text-xs font-bold border border-rose-800/80 cursor-pointer"
                  >
                    <LogOut className="w-3.5 h-3.5" />
                    <span>Logout</span>
                  </button>
                </div>
              </div>

              {actionSuccess && (
                <div className="p-3.5 rounded-2xl bg-emerald-950/70 border border-emerald-800 text-emerald-200 text-xs flex items-start gap-2.5">
                  <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                  <span>{actionSuccess}</span>
                </div>
              )}

              {actionError && (
                <div className="p-3.5 rounded-2xl bg-rose-950/70 border border-rose-800 text-rose-200 text-xs flex items-start gap-2.5">
                  <AlertCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
                  <span>{actionError}</span>
                </div>
              )}

              {/* My Payment & Udhar Khata (मेरा पेमेंट व उधार खाता) */}
              <div className="bg-slate-950/90 border border-slate-800 rounded-2xl p-4 sm:p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h3 className="text-xs sm:text-sm font-black uppercase tracking-wider text-emerald-300 flex items-center gap-1.5">
                      <Wallet className="w-4 h-4" />
                      <span>My Payment &amp; Udhar Khata (मेरा पेमेंट व उधार खाता)</span>
                    </h3>
                    <p className="text-[11px] text-slate-400 mt-0.5">
                      आपके सभी ऑर्डर्स का कुल बिल, जमा राशि और बकाया (उधार) विवरण
                    </p>
                  </div>

                  {portalData.summary.totalDue > 0 && (
                    <button
                      type="button"
                      onClick={() =>
                        setUpiPaymentTarget({
                          amount: portalData.summary.totalDue,
                          title: 'Total Pending Udhar Balance Payment'
                        })
                      }
                      className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-black text-xs uppercase tracking-wider shadow-lg shadow-emerald-600/25 cursor-pointer transition-all"
                    >
                      <QrCode className="w-4 h-4" />
                      <span>Pay Due via UPI QR (₹{portalData.summary.totalDue.toLocaleString('en-IN')})</span>
                    </button>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div className="p-3.5 rounded-xl bg-slate-900 border border-slate-800">
                    <span className="block text-[11px] text-slate-400 font-bold uppercase">
                      Total Amount (कुल बिल)
                    </span>
                    <span className="text-xl font-black text-white font-mono mt-1 block">
                      ₹{portalData.summary.totalAmount.toLocaleString('en-IN')}
                    </span>
                  </div>
                  <div className="p-3.5 rounded-xl bg-slate-900 border border-slate-800">
                    <span className="block text-[11px] text-emerald-400 font-bold uppercase">
                      Total Paid (कुल जमा)
                    </span>
                    <span className="text-xl font-black text-emerald-400 font-mono mt-1 block">
                      ₹{portalData.summary.totalPaid.toLocaleString('en-IN')}
                    </span>
                  </div>
                  <div className="p-3.5 rounded-xl bg-slate-900 border border-slate-800">
                    <span className="block text-[11px] text-amber-400 font-bold uppercase">
                      Remaining Due (उधार बाकी)
                    </span>
                    <span
                      className={`text-xl font-black font-mono mt-1 block ${
                        portalData.summary.totalDue > 0 ? 'text-rose-400' : 'text-emerald-400'
                      }`}
                    >
                      ₹{portalData.summary.totalDue.toLocaleString('en-IN')}
                    </span>
                  </div>
                </div>
              </div>

              {/* Inline UPI QR Code Modal / Panel when "Pay Due via UPI QR" is clicked */}
              {upiPaymentTarget && (
                <div className="p-5 rounded-2xl bg-gradient-to-br from-emerald-950/70 via-slate-950 to-indigo-950/60 border border-emerald-700/70 space-y-4">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <span className="text-[10px] font-black uppercase tracking-widest text-emerald-300">
                        Instant UPI QR Payment • {siteInfo.businessName}
                      </span>
                      <h4 className="text-base font-black text-white mt-0.5">
                        {upiPaymentTarget.title} — ₹{upiPaymentTarget.amount.toLocaleString('en-IN')}
                      </h4>
                    </div>
                    <button
                      type="button"
                      onClick={() => setUpiPaymentTarget(null)}
                      className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 cursor-pointer"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>

                  <div className="flex flex-col sm:flex-row items-center gap-5">
                    <div className="p-3 bg-white rounded-2xl shadow-lg shrink-0">
                      <QRCodeSVG
                        value={buildUpiUri(
                          upiPaymentTarget.amount,
                          upiPaymentTarget.tokenCode
                            ? `Token ${upiPaymentTarget.tokenCode} Payment`
                            : 'Al Khalil Cyber Centre Due Payment'
                        )}
                        size={156}
                        level="M"
                      />
                    </div>

                    <div className="space-y-3 text-xs flex-1">
                      <p className="text-slate-300 leading-relaxed">
                        किसी भी UPI ऐप (PhonePe, Google Pay, Paytm, BHIM) से यह QR कोड स्कैन करके{' '}
                        <strong className="text-emerald-300">₹{upiPaymentTarget.amount.toLocaleString('en-IN')}</strong>{' '}
                        का भुगतान करें और स्क्रीनशॉट सेंटर के WhatsApp पर भेजें।
                      </p>

                      <div className="flex flex-wrap items-center gap-2">
                        <span className="px-3 py-1.5 rounded-lg bg-slate-900 border border-slate-700 font-mono text-emerald-300 font-bold">
                          UPI ID: {upiId}
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            navigator.clipboard?.writeText(upiId);
                            setCopiedUpi(true);
                            setTimeout(() => setCopiedUpi(false), 2000);
                          }}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 font-bold cursor-pointer"
                        >
                          {copiedUpi ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                          <span>{copiedUpi ? 'Copied' : 'Copy UPI ID'}</span>
                        </button>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 pt-1">
                        <a
                          href={buildUpiUri(
                            upiPaymentTarget.amount,
                            upiPaymentTarget.tokenCode
                              ? `Token ${upiPaymentTarget.tokenCode}`
                              : 'Udhar Balance Payment'
                          )}
                          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-black uppercase tracking-wider text-[11px]"
                        >
                          <QrCode className="w-3.5 h-3.5" />
                          <span>Open UPI App</span>
                        </a>
                        <a
                          href={`https://wa.me/91${centreWhatsappDigits}?text=${encodeURIComponent(
                            `नमस्ते AL KHALIL CYBER CENTRE, मैंने अपने खाता (${portalData.customer.name} / ${portalData.customer.mobile}) के बकाया ₹${upiPaymentTarget.amount} का UPI पेमेंट कर दिया है। कृपया रिकॉर्ड अपडेट करें।`
                          )}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-black uppercase tracking-wider text-[11px]"
                        >
                          <MessageCircle className="w-3.5 h-3.5" />
                          <span>Send Payment Screenshot on WhatsApp</span>
                        </a>
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* Dashboard Navigation Tabs */}
              <div className="flex flex-wrap items-center gap-2 border-b border-slate-800 pb-3">
                <button
                  type="button"
                  onClick={() => setActiveTab('history')}
                  className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-black tracking-wide transition-all cursor-pointer border ${
                    activeTab === 'history'
                      ? 'bg-indigo-600 text-white border-indigo-400 shadow-lg shadow-indigo-600/20'
                      : 'bg-slate-950 text-slate-300 border-slate-800 hover:bg-slate-800'
                  }`}
                >
                  <Briefcase className="w-4 h-4" />
                  <span>My Work History (मेरे सभी काम) • {portalData.jobs.length}</span>
                </button>

                <button
                  type="button"
                  onClick={() => setActiveTab('locker')}
                  className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-black tracking-wide transition-all cursor-pointer border ${
                    activeTab === 'locker'
                      ? 'bg-emerald-600 text-white border-emerald-400 shadow-lg shadow-emerald-600/20'
                      : 'bg-slate-950 text-slate-300 border-slate-800 hover:bg-slate-800'
                  }`}
                >
                  <ShieldCheck className="w-4 h-4" />
                  <span>My Safe Documents / डिजिटल डॉक्यूमेंट लॉकर</span>
                </button>
              </div>

              {/* =================================================================
                  TAB 1: MY WORK HISTORY (मेरे सभी काम)
                  ================================================================= */}
              {activeTab === 'history' && (
                <div className="space-y-3">
                  {portalData.jobs.map((job) => {
                    const st = getStatusBadge(job.status);
                    const totalAmt = Number(job.totalAmount || 0);
                    const paidAmt = Number(job.paidAmount || 0);
                    const pendingAmt = Number(job.pendingAmount ?? Math.max(0, totalAmt - paidAmt));

                    return (
                      <div
                        key={job.id || job.trackingCode}
                        className="p-4 sm:p-5 rounded-2xl bg-slate-950 border border-slate-800 space-y-3"
                      >
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="px-2.5 py-1 rounded-md bg-indigo-950 text-indigo-300 border border-indigo-800 font-mono font-black text-xs">
                              {job.trackingCode}
                            </span>
                            <h4 className="text-sm sm:text-base font-black text-white">
                              {job.serviceName}
                            </h4>
                          </div>
                          <span
                            className={`self-start sm:self-auto px-3 py-1 rounded-full text-[11px] font-black uppercase border ${st.cls}`}
                          >
                            {job.status} • {st.labelHi}
                          </span>
                        </div>

                        <div className="p-3 rounded-xl bg-slate-900/90 border border-slate-800/80 text-xs space-y-1">
                          <span className="text-[10px] font-black uppercase tracking-wider text-indigo-300 block">
                            सरल हिंदी अपडेट (Status Remark):
                          </span>
                          <p className="text-slate-100 font-semibold leading-relaxed">
                            {job.statusNotes || 'आपके दस्तावेज़ प्रक्रिया में हैं।'}
                          </p>
                        </div>

                        <div className="flex flex-wrap items-center justify-between gap-3 text-xs pt-1">
                          <div className="flex flex-wrap items-center gap-3 text-slate-300">
                            {job.estimatedDelivery && (
                              <span className="flex items-center gap-1 text-slate-400">
                                <Clock className="w-3.5 h-3.5 text-amber-400" />
                                Est. Delivery: <strong className="text-slate-200">{job.estimatedDelivery}</strong>
                              </span>
                            )}
                            <span className="font-mono bg-slate-900 px-2.5 py-1 rounded-lg border border-slate-800">
                              Total: ₹{totalAmt.toLocaleString('en-IN')} | Paid:{' '}
                              <span className="text-emerald-400">₹{paidAmt.toLocaleString('en-IN')}</span> | Due:{' '}
                              <span className={pendingAmt > 0 ? 'text-rose-400 font-bold' : 'text-emerald-400'}>
                                ₹{pendingAmt.toLocaleString('en-IN')}
                              </span>
                            </span>
                          </div>

                          {pendingAmt > 0 && (
                            <button
                              type="button"
                              onClick={() =>
                                setUpiPaymentTarget({
                                  amount: pendingAmt,
                                  title: `${job.trackingCode} Due Payment`,
                                  tokenCode: job.trackingCode
                                })
                              }
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600/90 hover:bg-emerald-500 text-white font-bold text-[11px] cursor-pointer"
                            >
                              <QrCode className="w-3.5 h-3.5" />
                              <span>Pay ₹{pendingAmt.toLocaleString('en-IN')} UPI QR</span>
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              {/* =================================================================
                  TAB 2: MY SAFE DOCUMENTS / डिजिटल डॉक्यूमेंट लॉकर
                  ================================================================= */}
              {activeTab === 'locker' && (() => {
                const selectedUploadJob =
                  portalData.jobs.find((j) => j.id === uploadJobId) ||
                  portalData.jobs.find((j) => j.digitalLockerPassState === 'ACTIVE') ||
                  portalData.jobs[0];

                const selectedPassState = selectedUploadJob?.digitalLockerPassState || 'NOT_ACTIVE';
                const hasAnyActivePass = portalData.jobs.some((j) => j.digitalLockerPassState === 'ACTIVE');
                const hasAnyExpiredPass = portalData.jobs.some((j) => j.digitalLockerPassState === 'EXPIRED');
                const canUploadToSelected = selectedPassState === 'ACTIVE';

                return (
                  <div className="space-y-4">
                    {/* Required Hindi Explanation Banner & Annual Pass Summary */}
                    <div className="p-4 sm:p-5 rounded-2xl bg-gradient-to-r from-indigo-950/70 via-slate-950 to-emerald-950/50 border border-indigo-700/60 space-y-2.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2 text-emerald-300 font-black text-xs uppercase tracking-wider">
                          <ShieldCheck className="w-4 h-4 shrink-0" />
                          <span>Digital Kagaz Suraksha Pass (₹49/वर्ष • डिजिटल कागज़ सुरक्षा पास)</span>
                        </div>
                        <span
                          className={`px-3 py-1 rounded-full text-[10px] font-black uppercase tracking-wider border ${
                            hasAnyActivePass
                              ? 'bg-emerald-950/80 text-emerald-300 border-emerald-700'
                              : hasAnyExpiredPass
                              ? 'bg-rose-950/80 text-rose-300 border-rose-700'
                              : 'bg-slate-900 text-slate-300 border-slate-700'
                          }`}
                        >
                          {hasAnyActivePass
                            ? 'Pass Status: Active'
                            : hasAnyExpiredPass
                            ? 'Pass Status: Expired (Renewal ₹49/Yr)'
                            : 'Pass Status: Not Active'}
                        </span>
                      </div>
                      <p className="text-xs sm:text-sm text-slate-100 font-medium leading-relaxed">
                        यदि आपका असली कागज़ गुम हो जाए, जल जाए या फट जाए, तो डिजिटल सुरक्षा पास के माध्यम से आप अपना प्रमाण पत्र यहाँ से कभी भी डाउनलोड कर सकते हैं या सेंटर से निःशुल्क री-प्रिंट करवा सकते हैं।
                      </p>
                      <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-300 pt-1">
                        <span className="inline-flex items-center gap-1.5 bg-slate-900/90 px-2.5 py-1 rounded-lg border border-slate-800">
                          <Lock className="w-3.5 h-3.5 text-emerald-400" />
                          <span>PIN &amp; Token Protected Access (No Public URL)</span>
                        </span>
                        <span className="inline-flex items-center gap-1.5 bg-slate-900/90 px-2.5 py-1 rounded-lg border border-slate-800">
                          <CalendarClock className="w-3.5 h-3.5 text-sky-400" />
                          <span>
                            Last Accessed / Downloaded:{' '}
                            <strong className="text-white">
                              {formatDateTime(portalData.customer.lastAccessedAt)}
                            </strong>
                          </span>
                        </span>
                      </div>
                    </div>

                    {/* Customer Safe Document Upload Panel (Strictly Enforces Active Non-Expired Pass, PDF/JPG/PNG, Max 5MB) */}
                    <div className="p-4 sm:p-5 rounded-2xl bg-slate-950 border border-slate-800 space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <h4 className="text-xs sm:text-sm font-black text-white flex items-center gap-2">
                            <UploadCloud className="w-4 h-4 text-sky-400" />
                            <span>Upload Document to Digital Locker (सुरक्षित दस्तावेज़ अपलोड करें)</span>
                          </h4>
                          <p className="text-[11px] text-slate-400 mt-0.5">
                            Allowed File Types: <strong className="text-slate-200">PDF, JPG, PNG</strong> • Max File Size:{' '}
                            <strong className="text-slate-200">5 MB</strong>
                          </p>
                        </div>

                        {portalData.jobs.length > 1 && (
                          <select
                            value={selectedUploadJob?.id || ''}
                            onChange={(e) => setUploadJobId(e.target.value)}
                            className="px-3 py-1.5 rounded-xl bg-slate-900 border border-slate-700 text-xs text-white font-mono"
                          >
                            {portalData.jobs.map((j) => (
                              <option key={j.id} value={j.id}>
                                {j.trackingCode} ({j.digitalLockerPassState || 'NOT_ACTIVE'})
                              </option>
                            ))}
                          </select>
                        )}
                      </div>

                      {selectedPassState === 'EXPIRED' ? (
                        <div className="p-3.5 rounded-xl bg-rose-950/50 border border-rose-800/80 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                          <div className="text-xs text-rose-200 space-y-1">
                            <strong className="text-rose-300 flex items-center gap-1.5">
                              <Lock className="w-4 h-4 shrink-0" />
                              <span>
                                Digital Kagaz Suraksha Pass Expired (समाप्त तिथि:{' '}
                                {formatDateOnly(selectedUploadJob?.digitalLockerExpiresAt)})
                              </span>
                            </strong>
                            <p className="leading-relaxed">
                              आपका वार्षिक सुरक्षा पास समाप्त (Expired) हो चुका है। नया दस्तावेज़ अपलोड और डाउनलोड करने के लिए कृपया{' '}
                              <strong className="text-white">₹49/वर्ष</strong> का नवीनीकरण (Renewal) करवाएं।
                            </p>
                          </div>
                          <div className="flex flex-wrap items-center gap-2 shrink-0">
                            <button
                              type="button"
                              onClick={() =>
                                setUpiPaymentTarget({
                                  amount: selectedUploadJob?.digitalLockerFee ?? 49,
                                  title: `Digital Kagaz Pass Renewal (${selectedUploadJob?.trackingCode || ''})`,
                                  tokenCode: selectedUploadJob?.trackingCode
                                })
                              }
                              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-black text-xs cursor-pointer"
                            >
                              <QrCode className="w-3.5 h-3.5" />
                              <span>Renew ₹{selectedUploadJob?.digitalLockerFee ?? 49}/Yr</span>
                            </button>
                            <a
                              href={`https://wa.me/91${centreWhatsappDigits}?text=${encodeURIComponent(
                                `नमस्ते AL KHALIL CYBER CENTRE, मेरा Token *${selectedUploadJob?.trackingCode || ''}* का Digital Kagaz Suraksha Pass (₹49/वर्ष) समाप्त (Expired) हो गया है। कृपया इसे नवीनीकरण (Renew) कर दें।`
                              )}`}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-bold text-xs"
                            >
                              <MessageCircle className="w-3.5 h-3.5" />
                              <span>WhatsApp Renewal</span>
                            </a>
                          </div>
                        </div>
                      ) : !canUploadToSelected ? (
                        <div className="p-3.5 rounded-xl bg-amber-950/40 border border-amber-800/70 text-xs text-amber-200 flex items-center gap-2.5">
                          <Lock className="w-4 h-4 text-amber-400 shrink-0" />
                          <span>
                            नया दस्तावेज़ अपलोड करने के लिए Active Digital Kagaz Suraksha Pass (₹49/वर्ष) होना अनिवार्य है। कृपया नीचे अपने टोकन पर पास सक्रिय करवाएं।
                          </span>
                        </div>
                      ) : (
                        <form onSubmit={handleLockerUploadSubmit} className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end">
                          <div className="sm:col-span-4">
                            <label className="block text-[11px] font-bold text-slate-300 mb-1">
                              Document Name / Title
                            </label>
                            <input
                              type="text"
                              maxLength={80}
                              value={uploadTitle}
                              onChange={(e) => setUploadTitle(e.target.value)}
                              placeholder="जैसे: Aadhaar / Income Certificate"
                              className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-xs text-white focus:outline-hidden focus:ring-2 focus:ring-indigo-500"
                            />
                          </div>

                          <div className="sm:col-span-5">
                            <label className="block text-[11px] font-bold text-slate-300 mb-1">
                              Select File (PDF, JPG, PNG • Max 5 MB)
                            </label>
                            <input
                              type="file"
                              accept=".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png"
                              onChange={(e) => handleLockerFileSelect(e.target.files?.[0] || null)}
                              className="w-full text-[11px] text-slate-300 file:mr-2.5 file:py-1.5 file:px-3 file:rounded-lg file:border-0 file:text-[11px] file:font-bold file:bg-indigo-600 file:text-white hover:file:bg-indigo-500 cursor-pointer"
                            />
                          </div>

                          <div className="sm:col-span-3">
                            <button
                              type="submit"
                              disabled={uploadingLockerDoc || !uploadFile}
                              className="w-full py-2.5 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-black text-xs uppercase tracking-wider cursor-pointer disabled:opacity-50 flex items-center justify-center gap-1.5"
                            >
                              {uploadingLockerDoc ? (
                                <>
                                  <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                                  <span>Uploading...</span>
                                </>
                              ) : (
                                <>
                                  <UploadCloud className="w-3.5 h-3.5" />
                                  <span>Save to Locker</span>
                                </>
                              )}
                            </button>
                          </div>
                        </form>
                      )}
                    </div>

                    {/* Locker Cards for Each Work Order */}
                    <div className="space-y-3">
                      {portalData.jobs.map((job) => {
                        const passState = job.digitalLockerPassState || (
                          job.digitalLockerShieldActive || job.digitalLockerStatus === 'Active Shield'
                            ? 'ACTIVE'
                            : 'NOT_ACTIVE'
                        );
                        const isPassActive = passState === 'ACTIVE';
                        const isPassExpired = passState === 'EXPIRED';
                        const lockerFee = job.digitalLockerFee ?? 49;
                        const pendingDue = Number(
                          job.pendingAmount ?? Math.max(0, (job.totalAmount || 0) - (job.paidAmount || 0))
                        );
                        const hasDoc = Boolean(job.completedDocAvailable);
                        const canDownload = isPassActive && pendingDue <= 0 && hasDoc;
                        const lockerDocs = Array.isArray(job.lockerDocuments) ? job.lockerDocuments : [];

                        const passRequestWaText = isPassExpired
                          ? `नमस्ते AL KHALIL CYBER CENTRE, मेरा Token *${job.trackingCode}* (${job.serviceName}) - ग्राहक: ${portalData.customer.name} का *Digital Kagaz Suraksha Pass (₹${lockerFee}/वर्ष)* समाप्त (Expired) हो गया है। कृपया इसे नवीनीकरण (Renew) कर दें।`
                          : `नमस्ते AL KHALIL CYBER CENTRE, मैं अपने Token *${job.trackingCode}* (${job.serviceName}) - ग्राहक: ${portalData.customer.name} के लिए *Digital Document Locker & Re-Print Shield (₹${lockerFee}/वर्ष)* पास सक्रिय करवाना चाहता/चाहती हूँ।`;

                        return (
                          <div
                            key={job.id || job.trackingCode}
                            className="p-4 sm:p-5 rounded-2xl bg-slate-950 border border-slate-800 space-y-3"
                          >
                            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                              <div>
                                <div className="flex flex-wrap items-center gap-2">
                                  <span className="px-2 py-0.5 rounded bg-indigo-950 text-indigo-300 border border-indigo-800 font-mono font-bold text-xs">
                                    {job.trackingCode}
                                  </span>
                                  <h4 className="text-sm font-black text-white">{job.serviceName}</h4>
                                </div>
                                {job.completedDocOriginalName && (
                                  <p className="text-[11px] text-slate-400 mt-1 flex items-center gap-1.5">
                                    <FileText className="w-3.5 h-3.5 text-sky-400" />
                                    <span>Centre Completed Document: {job.completedDocOriginalName}</span>
                                  </p>
                                )}
                                <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-400 mt-1">
                                  {job.digitalLockerExpiresAt && (
                                    <span>
                                      {isPassExpired ? 'Expired On:' : 'Valid Till:'}{' '}
                                      <strong className={isPassExpired ? 'text-rose-300' : 'text-emerald-300'}>
                                        {formatDateOnly(job.digitalLockerExpiresAt)}
                                      </strong>
                                    </span>
                                  )}
                                  <span>
                                    Last Accessed / Downloaded:{' '}
                                    <strong className="text-slate-200">
                                      {formatDateTime(
                                        job.completedDocLastDownloadedAt ||
                                          job.completedDocLastAccessedAt ||
                                          job.lastLockerAccessAt
                                      )}
                                    </strong>
                                  </span>
                                </div>
                              </div>

                              <span
                                className={`self-start sm:self-auto px-3 py-1 rounded-full text-[10px] font-black uppercase tracking-wider border ${
                                  isPassActive
                                    ? 'bg-emerald-950/70 text-emerald-300 border-emerald-700/70'
                                    : isPassExpired
                                    ? 'bg-rose-950/80 text-rose-300 border-rose-700/80'
                                    : 'bg-slate-900 text-slate-400 border-slate-700'
                                }`}
                              >
                                {isPassActive
                                  ? `Active Pass (₹${lockerFee}/वर्ष)`
                                  : isPassExpired
                                  ? `Expired Pass (Renewal ₹${lockerFee}/वर्ष)`
                                  : 'Pass Not Active'}
                              </span>
                            </div>

                            {/* Smart Download, Pass Expiry & Udhar Lock Rule UI */}
                            {isPassExpired ? (
                              <div className="p-3.5 rounded-xl bg-rose-950/45 border border-rose-800/80 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                                <div className="text-xs text-rose-200 leading-relaxed space-y-1">
                                  <strong className="text-rose-300 flex items-center gap-1.5">
                                    <Lock className="w-4 h-4 shrink-0" />
                                    <span>
                                      Digital Kagaz Suraksha Pass Expired ({formatDateOnly(job.digitalLockerExpiresAt)})
                                    </span>
                                  </strong>
                                  <span>
                                    पास समाप्त होने के कारण दस्तावेज़ अपलोड और डाउनलोड रोक दिए गए हैं। जारी रखने के लिए{' '}
                                    <strong className="text-white">₹{lockerFee}/वर्ष</strong> में पास नवीनीकरण (Renew) करवाएं।
                                  </span>
                                </div>
                                <div className="flex flex-wrap items-center gap-2 shrink-0">
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setUpiPaymentTarget({
                                        amount: lockerFee,
                                        title: `${job.trackingCode} Pass Renewal (₹${lockerFee}/Yr)`,
                                        tokenCode: job.trackingCode
                                      })
                                    }
                                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-black text-xs cursor-pointer"
                                  >
                                    <QrCode className="w-3.5 h-3.5" />
                                    <span>Renew ₹{lockerFee}/Year</span>
                                  </button>
                                  <a
                                    href={`https://wa.me/91${centreWhatsappDigits}?text=${encodeURIComponent(passRequestWaText)}`}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-bold text-xs"
                                  >
                                    <MessageCircle className="w-3.5 h-3.5" />
                                    <span>Request Renewal</span>
                                  </a>
                                </div>
                              </div>
                            ) : canDownload ? (
                              <div className="p-3.5 rounded-xl bg-emerald-950/35 border border-emerald-800/60 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                                <div className="flex items-center gap-2 text-xs text-emerald-200">
                                  <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                                  <span>
                                    आपका सुरक्षा पास सक्रिय है (Valid Till: {formatDateOnly(job.digitalLockerExpiresAt)}) और बकाया ₹0 है। आप अपना दस्तावेज़ डाउनलोड कर सकते हैं।
                                  </span>
                                </div>
                                <button
                                  type="button"
                                  onClick={() => handleDownloadPdf(job)}
                                  disabled={downloadingJobId === job.id}
                                  className="shrink-0 inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-black text-xs uppercase tracking-wider shadow-lg shadow-emerald-600/25 cursor-pointer disabled:opacity-50"
                                >
                                  {downloadingJobId === job.id ? (
                                    <>
                                      <RefreshCw className="w-4 h-4 animate-spin" />
                                      <span>Downloading...</span>
                                    </>
                                  ) : (
                                    <>
                                      <Download className="w-4 h-4" />
                                      <span>Download Document (PDF)</span>
                                    </>
                                  )}
                                </button>
                              </div>
                            ) : pendingDue > 0 ? (
                              <div className="p-3.5 rounded-xl bg-rose-950/40 border border-rose-800/70 space-y-2.5">
                                <div className="flex items-start gap-2.5 text-xs text-rose-200">
                                  <Lock className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
                                  <span className="font-semibold leading-relaxed">
                                    आपका ₹{pendingDue.toLocaleString('en-IN')} उधार बकाया है। कृपया बकाया जमा करें, जिसके तुरंत बाद आप अपना कागज़ डाउनलोड कर सकेंगे।
                                  </span>
                                </div>
                                <div className="flex flex-wrap items-center gap-2">
                                  <button
                                    type="button"
                                    disabled
                                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-800 text-slate-400 border border-slate-700 text-xs font-bold cursor-not-allowed opacity-75"
                                  >
                                    <Lock className="w-3.5 h-3.5" />
                                    <span>Download Locked (Due ₹{pendingDue.toLocaleString('en-IN')})</span>
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setUpiPaymentTarget({
                                        amount: pendingDue,
                                        title: `${job.trackingCode} Udhar Balance`,
                                        tokenCode: job.trackingCode
                                      })
                                    }
                                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-black text-xs cursor-pointer"
                                  >
                                    <QrCode className="w-3.5 h-3.5" />
                                    <span>Pay Due via UPI QR</span>
                                  </button>
                                  {!isPassActive && (
                                    <a
                                      href={`https://wa.me/91${centreWhatsappDigits}?text=${encodeURIComponent(passRequestWaText)}`}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-bold text-xs"
                                    >
                                      <MessageCircle className="w-3.5 h-3.5" />
                                      <span>Request Digital Locker Pass (₹49/वर्ष)</span>
                                    </a>
                                  )}
                                </div>
                              </div>
                            ) : !isPassActive ? (
                              <div className="p-3.5 rounded-xl bg-amber-950/35 border border-amber-800/60 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                                <div className="text-xs text-amber-200 leading-relaxed">
                                  <strong className="text-amber-300 block">
                                    डिजिटल कागज़ सुरक्षा पास सक्रिय नहीं है
                                  </strong>
                                  <span>
                                    अपने दस्तावेज़ को हमेशा के लिए सुरक्षित लॉकर में रखने और कभी भी डाउनलोड/निःशुल्क री-प्रिंट सुविधा के लिए ₹49/वर्ष सुरक्षा पास लें।
                                  </span>
                                </div>
                                <a
                                  href={`https://wa.me/91${centreWhatsappDigits}?text=${encodeURIComponent(passRequestWaText)}`}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="shrink-0 inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-black text-xs shadow-lg shadow-emerald-600/20"
                                >
                                  <MessageCircle className="w-4 h-4" />
                                  <span>Request Digital Locker Pass (₹49/वर्ष)</span>
                                </a>
                              </div>
                            ) : (
                              <div className="p-3 rounded-xl bg-slate-900 border border-slate-800 text-xs text-slate-300 flex items-center gap-2">
                                <Clock className="w-4 h-4 text-indigo-400 shrink-0" />
                                <span>
                                  आपका सुरक्षा पास सक्रिय है (Valid Till: {formatDateOnly(job.digitalLockerExpiresAt)} • बकाया ₹0)। सेंटर द्वारा फाइनल दस्तावेज़ (PDF) अपलोड होते ही डाउनलोड बटन यहाँ सक्रिय हो जाएगा।
                                </span>
                              </div>
                            )}

                            {/* Customer Uploaded Locker Documents List for this Work Order */}
                            {lockerDocs.length > 0 && (
                              <div className="pt-2 border-t border-slate-800/80 space-y-2">
                                <div className="text-[11px] font-black uppercase tracking-wider text-sky-300 flex items-center gap-1.5">
                                  <FolderLock className="w-3.5 h-3.5" />
                                  <span>My Uploaded Safe Documents ({lockerDocs.length})</span>
                                </div>
                                <div className="space-y-2">
                                  {lockerDocs.map((doc) => (
                                    <div
                                      key={doc.id}
                                      className="p-3 rounded-xl bg-slate-900/90 border border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 text-xs"
                                    >
                                      <div className="space-y-0.5 min-w-0">
                                        <div className="font-bold text-white truncate">{doc.title || doc.originalName}</div>
                                        <div className="text-[11px] text-slate-400 flex flex-wrap items-center gap-2">
                                          <span className="truncate max-w-[200px]">{doc.originalName}</span>
                                          <span>•</span>
                                          <span>{formatFileSize(doc.fileSize)}</span>
                                          <span>•</span>
                                          <span>
                                            Last Accessed / Downloaded:{' '}
                                            <strong className="text-slate-200">
                                              {formatDateTime(doc.lastDownloadedAt || doc.lastAccessedAt || doc.uploadedAt)}
                                            </strong>
                                          </span>
                                        </div>
                                      </div>

                                      <div className="flex items-center gap-1.5 shrink-0">
                                        {isPassActive ? (
                                          <>
                                            <button
                                              type="button"
                                              onClick={() => handleDownloadLockerDoc(doc, 'view')}
                                              disabled={downloadingLockerDocId === doc.id}
                                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-sky-300 border border-slate-700 font-bold text-[11px] cursor-pointer disabled:opacity-50"
                                            >
                                              <Eye className="w-3.5 h-3.5" />
                                              <span>View</span>
                                            </button>
                                            <button
                                              type="button"
                                              onClick={() => handleDownloadLockerDoc(doc, 'download')}
                                              disabled={downloadingLockerDocId === doc.id}
                                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-[11px] cursor-pointer disabled:opacity-50"
                                            >
                                              <Download className="w-3.5 h-3.5" />
                                              <span>Download</span>
                                            </button>
                                          </>
                                        ) : (
                                          <span className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-rose-950/60 text-rose-300 border border-rose-800 text-[11px] font-bold">
                                            <Lock className="w-3 h-3" />
                                            <span>Locked (Pass Expired)</span>
                                          </span>
                                        )}
                                        <button
                                          type="button"
                                          onClick={() => handleDeleteLockerDoc(doc)}
                                          disabled={deletingLockerDocId === doc.id}
                                          title="Remove from locker"
                                          className="p-1.5 rounded-lg bg-rose-950/70 hover:bg-rose-900 text-rose-300 border border-rose-800/80 cursor-pointer disabled:opacity-50"
                                        >
                                          <Trash2 className="w-3.5 h-3.5" />
                                        </button>
                                      </div>
                                    </div>
                                  ))}
                                </div>
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>

                    {/* Clear Disclaimer: Digital Copy Locker for Customer Convenience */}
                    <div className="p-3.5 rounded-2xl bg-slate-950/90 border border-slate-800 text-[11px] text-slate-300 flex items-start gap-2.5 leading-relaxed">
                      <Info className="w-4 h-4 text-sky-400 shrink-0 mt-0.5" />
                      <div>
                        <strong className="text-slate-100">अस्वीकरण / Disclaimer:</strong> यह Digital Document Locker केवल ग्राहक की सुविधा के लिए एक{' '}
                        <strong className="text-white">डिजिटल कॉपी लॉकर (Digital Copy Locker)</strong> है। कृपया अपने मूल (Original) प्रमाण पत्र व दस्तावेज़ हमेशा सुरक्षित रखें; यह सुविधा त्वरित डिजिटल कॉपी डाउनलोड और सेंटर पर री-प्रिंट सहायता के लिए है।
                      </div>
                    </div>
                  </div>
                );
              })()}
            </>
          )}
        </div>
      </div>
    </div>
  );
};

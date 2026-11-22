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
  Ticket
} from 'lucide-react';
import { CustomerPortalData, JobStatus, SiteInfo, WorkJob } from '../types';
import {
  clearCustomerBrowserStorage,
  customerLogin,
  customerLogout,
  downloadCustomerDocument,
  fetchCustomerPortalData
} from '../lib/api';

interface CustomerPortalModalProps {
  isOpen: boolean;
  onClose: () => void;
  siteInfo: SiteInfo;
  portalData: CustomerPortalData | null;
  onPortalDataChange: (data: CustomerPortalData | null) => void;
  onNavigateToTokenTracker?: () => void;
}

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
  const [authLoading, setAuthLoading] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  const [activeTab, setActiveTab] = useState<'history' | 'locker'>('history');
  const [refreshing, setRefreshing] = useState(false);
  const [downloadingJobId, setDownloadingJobId] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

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
  }, []);

  // Ensure login inputs are always empty whenever modal closes or session is cleared
  useEffect(() => {
    if (!isOpen || !portalData) {
      setMobileNumber('');
      setTokenNumber('');
      setAuthError(null);
    }
  }, [isOpen, portalData]);

  if (!isOpen) return null;

  const centreWhatsappDigits = (siteInfo.whatsapp || '9259837361').replace(/\D/g, '').slice(-10) || '9259837361';
  const upiId = (siteInfo.upiId || '9259837361@upi').trim();

  const clearLocalPortalState = () => {
    setMobileNumber('');
    setTokenNumber('');
    setUpiPaymentTarget(null);
    setActionError(null);
    setAuthError(null);
    setActiveTab('history');
  };

  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    setAuthLoading(true);
    try {
      const result = await customerLogin(mobileNumber, tokenNumber);
      onPortalDataChange(result.data);
      // Immediately clear login form state once authenticated so credentials never linger in DOM/state
      setMobileNumber('');
      setTokenNumber('');
      setActionError(null);
    } catch (err: any) {
      setAuthError(err.message || 'लॉगिन असफल रहा। कृपया सही मोबाइल नंबर और टोकन नंबर दर्ज करें।');
    } finally {
      setAuthLoading(false);
    }
  };

  const handleRefresh = async () => {
    if (!portalData) return;
    setRefreshing(true);
    setActionError(null);
    try {
      const fresh = await fetchCustomerPortalData();
      onPortalDataChange(fresh);
    } catch (err: any) {
      setActionError(err.message || 'डेटा अपडेट करने में समस्या आई।');
      if (err.message?.toLowerCase().includes('sign in') || err.message?.includes('सत्र')) {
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
    onPortalDataChange(null);
    await customerLogout();
  };

  const handleCloseModal = async () => {
    clearLocalPortalState();
    onPortalDataChange(null);
    await customerLogout();
    onClose();
  };

  const handleDownloadPdf = async (job: WorkJob) => {
    setActionError(null);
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
    } catch (err: any) {
      setActionError(err.message || 'दस्तावेज़ डाउनलोड करने में समस्या आई।');
    } finally {
      setDownloadingJobId(null);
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
               CUSTOMER LOGIN SCREEN (MOBILE NUMBER + TOKEN NUMBER VERIFICATION)
               ===================================================================== */
            <div className="max-w-lg mx-auto space-y-5 py-2">
              <div className="text-center space-y-2">
                <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-indigo-500/15 border border-indigo-500/30 text-indigo-300 text-[11px] font-black uppercase tracking-wider">
                  <UserCheck className="w-3.5 h-3.5" />
                  <span>ग्राहक लॉगिन (SECURE MOBILE + TOKEN VERIFICATION)</span>
                </div>
                <h3 className="text-xl sm:text-2xl font-black text-white">
                  अपने सभी काम, उधार खाता और डिजिटल डॉक्यूमेंट देखें
                </h3>
                <p className="text-xs sm:text-sm text-slate-400 leading-relaxed">
                  सेंटर पर दर्ज अपना <strong className="text-slate-200">10 अंकों का मोबाइल नंबर</strong> और{' '}
                  <strong className="text-slate-200">टोकन नंबर</strong> डालकर तुरंत लॉगिन करें।
                </p>
              </div>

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
                <div className="space-y-0.5">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-sm sm:text-base font-black text-white">
                      नमस्ते, {portalData.customer.name}
                    </span>
                    <span className="px-2 py-0.5 rounded bg-emerald-950/70 text-emerald-300 border border-emerald-800 text-[10px] font-bold">
                      Verified Account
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
              {activeTab === 'locker' && (
                <div className="space-y-4">
                  {/* Required Hindi Explanation Banner (Strictly uses Digital Document Locker & Re-Print Shield) */}
                  <div className="p-4 sm:p-5 rounded-2xl bg-gradient-to-r from-indigo-950/70 via-slate-950 to-emerald-950/50 border border-indigo-700/60 space-y-1.5">
                    <div className="flex items-center gap-2 text-emerald-300 font-black text-xs uppercase tracking-wider">
                      <ShieldCheck className="w-4 h-4 shrink-0" />
                      <span>Digital Document Locker &amp; Re-Print Shield (डिजिटल कागज़ सुरक्षा पास)</span>
                    </div>
                    <p className="text-xs sm:text-sm text-slate-100 font-medium leading-relaxed">
                      यदि आपका असली कागज़ गुम हो जाए, जल जाए या फट जाए, तो डिजिटल सुरक्षा पास के माध्यम से आप अपना प्रमाण पत्र यहाँ से कभी भी डाउनलोड कर सकते हैं या सेंटर से निःशुल्क री-प्रिंट करवा सकते हैं।
                    </p>
                  </div>

                  {/* Locker Cards for Each Work Order */}
                  <div className="space-y-3">
                    {portalData.jobs.map((job) => {
                      const shieldActive = Boolean(
                        job.digitalLockerShieldActive || job.digitalLockerStatus === 'Active Shield'
                      );
                      const lockerFee = job.digitalLockerFee ?? 49;
                      const pendingDue = Number(
                        job.pendingAmount ?? Math.max(0, (job.totalAmount || 0) - (job.paidAmount || 0))
                      );
                      const hasDoc = Boolean(job.completedDocAvailable);
                      const canDownload = shieldActive && pendingDue <= 0 && hasDoc;

                      const passRequestWaText = `नमस्ते AL KHALIL CYBER CENTRE, मैं अपने Token *${job.trackingCode}* (${job.serviceName}) - ग्राहक: ${portalData.customer.name} के लिए *Digital Document Locker & Re-Print Shield (₹${lockerFee}/वर्ष)* पास सक्रिय करवाना चाहता/चाहती हूँ।`;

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
                                  <span>Document File: {job.completedDocOriginalName}</span>
                                </p>
                              )}
                            </div>

                            <span
                              className={`self-start sm:self-auto px-3 py-1 rounded-full text-[10px] font-black uppercase tracking-wider border ${
                                shieldActive
                                  ? 'bg-emerald-950/70 text-emerald-300 border-emerald-700/70'
                                  : 'bg-slate-900 text-slate-400 border-slate-700'
                              }`}
                            >
                              {shieldActive
                                ? `Active Shield (₹${lockerFee}/वर्ष)`
                                : 'Shield Not Active'}
                            </span>
                          </div>

                          {/* Smart Download & Udhar Lock Rule UI */}
                          {canDownload ? (
                            <div className="p-3.5 rounded-xl bg-emerald-950/35 border border-emerald-800/60 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                              <div className="flex items-center gap-2 text-xs text-emerald-200">
                                <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                                <span>
                                  आपका सुरक्षा पास सक्रिय है और बकाया ₹0 है। आप अपना दस्तावेज़ डाउनलोड कर सकते हैं।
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
                                {!shieldActive && (
                                  <a
                                    href={`https://wa.me/919259837361?text=${encodeURIComponent(passRequestWaText)}`}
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
                          ) : !shieldActive ? (
                            <div className="p-3.5 rounded-xl bg-amber-950/35 border border-amber-800/60 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                              <div className="text-xs text-amber-200 leading-relaxed">
                                <strong className="text-amber-300 block">
                                  डिजिटल कागज़ सुरक्षा पास सक्रिय नहीं है
                                </strong>
                                <span>
                                  अपने दस्तावेज़ को हमेशा के लिए सुरक्षित लॉकर में रखने और कभी भी डाउनलोड/निःशुल्क री-प्रिंट सुविधा के लिए सुरक्षा पास लें।
                                </span>
                              </div>
                              <a
                                href={`https://wa.me/919259837361?text=${encodeURIComponent(passRequestWaText)}`}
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
                                आपका सुरक्षा पास सक्रिय है (बकाया ₹0)। सेंटर द्वारा फाइनल दस्तावेज़ (PDF) अपलोड होते ही डाउनलोड बटन यहाँ सक्रिय हो जाएगा।
                              </span>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
};

import { useState, useEffect, useRef } from 'react';
import { API_BASE } from '@/lib/api';
import { SplineScene } from '@/components/ui/spline';
import { Spotlight } from '@/components/ui/spotlight';
import { Card } from '@/components/ui/card';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Smartphone,
  Monitor,
  Tv,
  Download,
  Shield,
  Zap,
  Globe,
  ChevronRight,
  Menu,
  X,
  Github,
  Twitter,
  Linkedin,
  Instagram,
  Youtube,
  Loader2,
  AlertCircle,
  CheckCircle,
  XCircle,
  Upload,
  ArrowLeft,
  Clock,
  RefreshCw,
  Check,
  QrCode,
  Star,
  ChevronDown,
  ShoppingCart,
  Laptop,
  ExternalLink,
} from 'lucide-react';

// ─────────────────────────────────────────────
// DEVICE TYPE CONFIG (must match server)
// ─────────────────────────────────────────────
const deviceTypeConfig = {
  android: {
    label: 'Android Mobile',
    description: 'Take Lightinmotion everywhere. Optimised for all Android phones and tablets.',
    icon: Smartphone,
    color: 'from-emerald-500 to-teal-600',
    bgColor: 'bg-emerald-500/10',
    borderColor: 'border-emerald-500/20',
    textColor: 'text-emerald-400',
  },
  iphone: {
    label: 'iPhone / iOS',
    description: 'Beautifully crafted for iPhone and iPad. Smooth, fast, and native.',
    icon: Smartphone,
    color: 'from-indigo-500 to-blue-600',
    bgColor: 'bg-indigo-500/10',
    borderColor: 'border-indigo-500/20',
    textColor: 'text-indigo-400',
  },
  tv: {
    label: 'TV App',
    description: 'Optimised for the big screen. Android TV, Fire TV, and more.',
    icon: Tv,
    color: 'from-violet-500 to-purple-600',
    bgColor: 'bg-violet-500/10',
    borderColor: 'border-violet-500/20',
    textColor: 'text-violet-400',
  },
  desktop: {
    label: 'Desktop App',
    description: 'Full-featured experience for Windows, macOS, and Linux.',
    icon: Monitor,
    color: 'from-sky-500 to-blue-600',
    bgColor: 'bg-sky-500/10',
    borderColor: 'border-sky-500/20',
    textColor: 'text-sky-400',
  },
  macbook: {
    label: 'MacBook App',
    description: 'Beautifully native experience optimized for MacBook & Apple macOS.',
    icon: Laptop,
    color: 'from-rose-500 to-pink-600',
    bgColor: 'bg-rose-500/10',
    borderColor: 'border-rose-500/20',
    textColor: 'text-rose-400',
  },
  trial: {
    label: 'Trial App',
    description: 'Experience Lightinmotion before subscribing. Supported on PC and mobile.',
    icon: Zap,
    color: 'from-amber-500 to-orange-600',
    bgColor: 'bg-amber-500/10',
    borderColor: 'border-amber-500/20',
    textColor: 'text-amber-400',
  },
} as const;

type DeviceType = keyof typeof deviceTypeConfig;

interface ApiFile {
  id: string;
  name: string;
  originalName: string;
  filename: string;
  deviceType: DeviceType;
  size: number;
  sizeFormatted: string;
  uploadedAt: string;
  externalUrl?: string | null;
  storagePath?: string | null;
}

const features = [
  {
    icon: Zap,
    title: 'Lightning Fast',
    description: 'Optimised performance across all platforms with minimal resource usage.',
  },
  {
    icon: Shield,
    title: 'Secure by Design',
    description: 'End-to-end encryption and secure download channels for your safety.',
  },
  {
    icon: Globe,
    title: 'Cross Platform',
    description: 'One seamless experience across mobile, TV, and desktop devices.',
  },
];

const navLinks = [
  { label: 'Home', href: '#hero' },
  { label: 'Downloads', href: '#downloads' },
  { label: 'Firmware', href: '/firmware' },
  { label: 'Features', href: '#features' },
];

interface ApiStats {
  totalDownloads: number;
  totalFiles: number;
  platforms: number;
}

// Animated number counter — counts up smoothly to the target value
function useCountUp(target: number, duration = 1800) {
  const [count, setCount] = useState(0);
  const rafRef = useRef<number>(0);
  useEffect(() => {
    if (target === 0) return;
    const start = performance.now();
    const animate = (now: number) => {
      const elapsed = now - start;
      const progress = Math.min(elapsed / duration, 1);
      const eased = 1 - Math.pow(1 - progress, 3); // ease-out cubic
      setCount(Math.floor(eased * target));
      if (progress < 1) rafRef.current = requestAnimationFrame(animate);
      else setCount(target);
    };
    rafRef.current = requestAnimationFrame(animate);
    return () => cancelAnimationFrame(rafRef.current);
  }, [target, duration]);
  return count;
}

// Format large numbers: 1500 → "1.5K", 1200000 → "1.2M"
function formatDownloadCount(n: number): string {
  if (n >= 1_000_000) return (n / 1_000_000).toFixed(1).replace(/\.0$/, '') + 'M+';
  if (n >= 1_000) return (n / 1_000).toFixed(1).replace(/\.0$/, '') + 'K+';
  return n.toString();
}

export default function Home() {
  const [scrolled, setScrolled] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [files, setFiles] = useState<ApiFile[]>(() => {
    try {
      const cached = localStorage.getItem('lim_files');
      return cached ? JSON.parse(cached) : [];
    } catch {
      return [];
    }
  });
  const [loadingFiles, setLoadingFiles] = useState(() => {
    try {
      const cached = localStorage.getItem('lim_files');
      return cached ? false : true;
    } catch {
      return true;
    }
  });
  const [fetchError, setFetchError] = useState(false);
  const [downloadingId, setDownloadingId] = useState<string | null>(null);
  const [stats, setStats] = useState<ApiStats>(() => {
    try {
      const cached = localStorage.getItem('lim_stats');
      return cached ? JSON.parse(cached) : { totalDownloads: 0, totalFiles: 0, platforms: 0 };
    } catch {
      return { totalDownloads: 0, totalFiles: 0, platforms: 0 };
    }
  });

  const [verifiedEmail, setVerifiedEmail] = useState<string | null>(() => {
    try {
      return localStorage.getItem('lim_user_email');
    } catch {
      return null;
    }
  });
  const [subscriptionStatus, setSubscriptionStatus] = useState<'approved' | 'pending' | 'rejected' | 'none' | null>(() => {
    try {
      const email = localStorage.getItem('lim_user_email');
      const plan = localStorage.getItem('lim_user_plan');
      if (email && plan) return 'approved';
      return email ? null : 'none';
    } catch {
      return 'none';
    }
  });
  const [userPlan, setUserPlan] = useState<number | null>(() => {
    try {
      const plan = localStorage.getItem('lim_user_plan');
      return plan ? Number(plan) : null;
    } catch {
      return null;
    }
  });
  const [checkingSubscription, setCheckingSubscription] = useState(false);

  // Checkout states
  const [checkoutPlan, setCheckoutPlan] = useState<number | null>(null);
  const [checkoutStep, setCheckoutStep] = useState<'plans' | 'details' | 'payment' | 'submitting' | 'done' | 'code'>('plans');
  const [checkoutName, setCheckoutName] = useState('');
  const [checkoutEmail, setCheckoutEmail] = useState('');
  const [checkoutScreenshot, setCheckoutScreenshot] = useState<File | null>(null);
  const [uploadingScreenshotProgress, setUploadingScreenshotProgress] = useState(0);
  const [plansQrs, setPlansQrs] = useState<Record<number, string | null>>({ 79: null });
  const [subGateTab, setSubGateTab] = useState<'subscribe' | 'access'>('subscribe');
  const [accessEmailInput, setAccessEmailInput] = useState('');

  // Product Code states
  const [productCodeInput, setProductCodeInput] = useState('');
  const [productCodeEmail, setProductCodeEmail] = useState('');
  const [verifyingProductCode, setVerifyingProductCode] = useState(false);

  // iPhone Web App Guide states
  const [isIphoneGuideOpen, setIsIphoneGuideOpen] = useState(false);
  const [iphoneGuideFile, setIphoneGuideFile] = useState<ApiFile | null>(null);

  // Reviews states
  const [reviews, setReviews] = useState<any[]>(() => {
    try {
      const cached = localStorage.getItem('lim_reviews_cache');
      if (cached) {
        const parsed = JSON.parse(cached);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    } catch {}
    return [
      {
        id: 'default-1',
        name: 'Sarah Miller',
        rating: 5,
        content: 'Absolutely incredible setups and templates! The installation was super simple on my MacBook, and the performance is butter-smooth. Highly recommend Lightinmotion.',
        createdAt: new Date(Date.now() - 3 * 24 * 60 * 60 * 1000).toISOString(),
      },
      {
        id: 'default-2',
        name: 'David K.',
        rating: 5,
        content: 'Perfect cross-platform experience. I use the TV app at home and mobile app on the go. The sync is instantaneous and the content quality is top tier.',
        createdAt: new Date(Date.now() - 5 * 24 * 60 * 60 * 1000).toISOString(),
      },
      {
        id: 'default-3',
        name: 'Alex Rivera',
        rating: 5,
        content: 'Saved me hours of configuring. The interface is clean, dark mode is beautiful, and everything works exactly as advertised. Best purchase this year.',
        createdAt: new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString(),
      }
    ];
  });
  const [loadingReviews, setLoadingReviews] = useState(false);
  const [visibleReviewsCount, setVisibleReviewsCount] = useState(3);
  const [reviewName, setReviewName] = useState('');
  const [reviewEmail, setReviewEmail] = useState('');
  const [reviewRating, setReviewRating] = useState(5);
  const [reviewContent, setReviewContent] = useState('');
  const [reviewImage, setReviewImage] = useState<File | null>(null);
  const [submittingReview, setSubmittingReview] = useState(false);
  const [reviewUploadProgress, setReviewUploadProgress] = useState(0);
  const [selectedReviewZoomImage, setSelectedReviewZoomImage] = useState<string | null>(null);
  const [useSupabase, setUseSupabase] = useState<boolean>(() => {
    try {
      return localStorage.getItem('lim_use_supabase') === 'true';
    } catch {
      return false;
    }
  });
  const [isReviewModalOpen, setIsReviewModalOpen] = useState(false);

  // Animate the download count
  const animatedDownloads = useCountUp(stats.totalDownloads);

  useEffect(() => {
    const handleScroll = () => setScrolled(window.scrollY > 50);
    window.addEventListener('scroll', handleScroll);
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  // Fetch available files from backend
  useEffect(() => {
    fetch(`${API_BASE}/api/files`)
      .then((r) => r.json())
      .then((data: ApiFile[]) => {
        if (Array.isArray(data)) {
          setFiles(data);
          localStorage.setItem('lim_files', JSON.stringify(data));
        }
        setFetchError(false);
      })
      .catch(() => setFetchError(true))
      .finally(() => setLoadingFiles(false));
  }, []);

  // Fetch live download stats
  useEffect(() => {
    const load = () =>
      fetch(`${API_BASE}/api/stats`)
        .then((r) => r.json())
        .then((s: ApiStats) => {
          if (s && typeof s.totalDownloads === 'number') {
            setStats(s);
            localStorage.setItem('lim_stats', JSON.stringify(s));
          }
        })
        .catch(() => {});
    load();
    // Refresh every 30 seconds so the count stays live
    const timer = setInterval(load, 30_000);
    return () => clearInterval(timer);
  }, []);

  // Fetch plan QRs
  useEffect(() => {
    fetch(`${API_BASE}/api/plans`)
      .then((res) => {
        if (res.ok) return res.json();
        throw new Error();
      })
      .then((data) => setPlansQrs(data))
      .catch(() => {});
  }, []);

  const checkSubscription = async (emailToCheck: string, showNotificationError = false) => {
    if (!emailToCheck.trim()) {
      alert('Please enter a valid email address.');
      return;
    }
    const cachedEmail = localStorage.getItem('lim_user_email');
    const cachedPlan = localStorage.getItem('lim_user_plan');
    const hasCache = cachedEmail === emailToCheck.trim() && cachedPlan;

    if (!hasCache) {
      setCheckingSubscription(true);
    }
    try {
      const res = await fetch(`${API_BASE}/api/subscription/check?email=${encodeURIComponent(emailToCheck.trim())}`);
      if (res.ok) {
        const data = await res.json();
        setSubscriptionStatus(data.status);
        if (data.status === 'approved') {
          setUserPlan(data.plan);
          localStorage.setItem('lim_user_email', emailToCheck.trim());
          localStorage.setItem('lim_user_plan', data.plan.toString());
        } else {
          setUserPlan(null);
          localStorage.removeItem('lim_user_plan');
          if (data.status === 'none') {
            if (showNotificationError) alert('No subscription found for this email.');
          } else {
            localStorage.setItem('lim_user_email', emailToCheck.trim());
          }
        }
      } else {
        if (showNotificationError) alert('Failed to check subscription status.');
      }
    } catch {
      if (showNotificationError) alert('Failed to check subscription status.');
    }
    setCheckingSubscription(false);
  };

  useEffect(() => {
    if (verifiedEmail) {
      checkSubscription(verifiedEmail);
    } else {
      setSubscriptionStatus('none');
    }
  }, [verifiedEmail]);

  const fetchReviews = async () => {
    if (reviews.length === 0) {
      setLoadingReviews(true);
    }
    try {
      const res = await fetch(`${API_BASE}/api/reviews`);
      if (res.ok) {
        const data = await res.json();
        setReviews(data);
        localStorage.setItem('lim_reviews_cache', JSON.stringify(data));
      }
    } catch (err) {
      console.error('Failed to load reviews:', err);
    }
    setLoadingReviews(false);
  };

  const fetchStatus = async () => {
    try {
      const res = await fetch(`${API_BASE}/api/status`);
      if (res.ok) {
        const data = await res.json();
        const useSup = !!data.useSupabase;
        setUseSupabase(useSup);
        localStorage.setItem('lim_use_supabase', useSup.toString());
      }
    } catch (err) {
      console.error('Failed to fetch status:', err);
    }
  };

  useEffect(() => {
    fetchReviews();
    fetchStatus();
  }, []);

  const handleSubmitReview = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reviewName || !reviewEmail || !reviewContent) {
      alert('Name, Email, and Content are required!');
      return;
    }

    setSubmittingReview(true);
    setReviewUploadProgress(0);

    let storagePath: string | null = null;

    try {
      if (reviewImage) {
        if (useSupabase) {
          const initRes = await fetch(`${API_BASE}/api/reviews/init`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              filename: reviewImage.name,
              contentType: reviewImage.type,
            }),
          });

          if (!initRes.ok) throw new Error('Failed to initialize review image upload');
          const initData = await initRes.json();
          storagePath = initData.storagePath;

          const xhr = new XMLHttpRequest();
          xhr.open('PUT', initData.uploadUrl, true);
          xhr.setRequestHeader('Content-Type', reviewImage.type);
          
          xhr.upload.onprogress = (event) => {
            if (event.lengthComputable) {
              setReviewUploadProgress((event.loaded / event.total) * 100);
            }
          };

          const uploadPromise = new Promise((resolve, reject) => {
            xhr.onload = () => {
              if (xhr.status >= 200 && xhr.status < 300) resolve(true);
              else reject(new Error('B2 upload failed'));
            };
            xhr.onerror = () => reject(new Error('Network error during B2 upload'));
          });

          xhr.send(reviewImage);
          await uploadPromise;
        } else {
          const formData = new FormData();
          formData.append('file', reviewImage);

          const xhr = new XMLHttpRequest();
          xhr.open('POST', `${API_BASE}/api/reviews/upload-local`, true);
          
          xhr.upload.onprogress = (event) => {
            if (event.lengthComputable) {
              setReviewUploadProgress((event.loaded / event.total) * 100);
            }
          };

          const uploadPromise = new Promise<string>((resolve, reject) => {
            xhr.onload = () => {
              if (xhr.status >= 200 && xhr.status < 300) {
                try {
                  const resData = JSON.parse(xhr.responseText);
                  resolve(resData.storagePath);
                } catch {
                  reject(new Error('Failed to parse local upload response'));
                }
              } else {
                reject(new Error('Local upload failed'));
              }
            };
            xhr.onerror = () => reject(new Error('Network error during local upload'));
          });

          xhr.send(formData);
          storagePath = await uploadPromise;
        }
      }

      const finalizeRes = await fetch(`${API_BASE}/api/reviews/finalize`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: reviewName.trim(),
          email: reviewEmail.trim().toLowerCase(),
          rating: reviewRating,
          content: reviewContent.trim(),
          storagePath,
        }),
      });

      if (finalizeRes.ok) {
        alert('Thank you for your review!');
        setReviewName('');
        setReviewEmail('');
        setReviewRating(5);
        setReviewContent('');
        setReviewImage(null);
        setIsReviewModalOpen(false);
        fetchReviews();
      } else {
        const errData = await finalizeRes.json();
        alert(errData.error || 'Failed to save review.');
      }
    } catch (err: any) {
      alert(err.message || 'An error occurred during review submission.');
    }
    setSubmittingReview(false);
  };

  const handleCheckoutSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!checkoutName || !checkoutEmail || !checkoutScreenshot || !checkoutPlan) {
      alert('All fields and the payment screenshot are required!');
      return;
    }
    setCheckoutStep('submitting');
    setUploadingScreenshotProgress(0);

    try {
      // Step 1: Init screenshot upload
      const initRes = await fetch(`${API_BASE}/api/subscription/init`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ fileName: checkoutScreenshot.name }),
      });

      if (!initRes.ok) {
        throw new Error('Failed to initialize upload');
      }

      const initData = await initRes.json();

      if (initData.useSupabase) {
        // Direct upload to B2 via signed URL
        const xhr = new XMLHttpRequest();
        xhr.open('PUT', initData.signedUrl);
        xhr.setRequestHeader('Content-Type', 'image/jpeg');

        xhr.upload.onprogress = (e) => {
          if (e.lengthComputable) {
            setUploadingScreenshotProgress((e.loaded / e.total) * 100);
          }
        };

        xhr.onload = async () => {
          if (xhr.status >= 200 && xhr.status < 300) {
            // Step 3: Finalize
            const finRes = await fetch(`${API_BASE}/api/subscription/finalize`, {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                name: checkoutName,
                email: checkoutEmail.trim().toLowerCase(),
                planPrice: checkoutPlan,
                storagePath: initData.storagePath,
              }),
            });
            if (finRes.ok) {
              setCheckoutStep('done');
              setVerifiedEmail(checkoutEmail.trim());
              setSubscriptionStatus('pending');
              localStorage.setItem('lim_user_email', checkoutEmail.trim());
            } else {
              const errData = await finRes.json();
              alert(errData.error || 'Failed to submit payment details.');
              setCheckoutStep('payment');
            }
          } else {
            alert('Failed to upload screenshot to server.');
            setCheckoutStep('payment');
          }
        };

        xhr.onerror = () => {
          alert('Network error during upload.');
          setCheckoutStep('payment');
        };

        xhr.send(checkoutScreenshot);
      } else {
        // Local mode fallback
        const formData = new FormData();
        formData.append('file', checkoutScreenshot);
        formData.append('name', checkoutName);
        formData.append('email', checkoutEmail.trim().toLowerCase());
        formData.append('planPrice', checkoutPlan.toString());

        const xhr = new XMLHttpRequest();
        xhr.open('POST', `${API_BASE}/api/subscription/upload-local`);

        xhr.upload.onprogress = (e) => {
          if (e.lengthComputable) {
            setUploadingScreenshotProgress((e.loaded / e.total) * 100);
          }
        };

        xhr.onload = () => {
          if (xhr.status === 200) {
            setCheckoutStep('done');
            setVerifiedEmail(checkoutEmail.trim());
            setSubscriptionStatus('pending');
            localStorage.setItem('lim_user_email', checkoutEmail.trim());
          } else {
            alert('Upload failed. Check server console.');
            setCheckoutStep('payment');
          }
        };

        xhr.onerror = () => {
          alert('Network error during upload.');
          setCheckoutStep('payment');
        };

        xhr.send(formData);
      }
    } catch (err: any) {
      alert(err.message || 'An error occurred during submission.');
      setCheckoutStep('payment');
    }
  };

  const handleLogoutSubscription = () => {
    localStorage.removeItem('lim_user_email');
    localStorage.removeItem('lim_user_plan');
    setVerifiedEmail(null);
    setUserPlan(null);
    setSubscriptionStatus('none');
    setCheckoutStep('plans');
    setCheckoutPlan(null);
  };

  const handleVerifyProductCode = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!productCodeEmail || !productCodeInput) {
      alert('Email and Product Code are required!');
      return;
    }
    setVerifyingProductCode(true);
    try {
      const res = await fetch(`${API_BASE}/api/subscription/verify-code`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: productCodeEmail.trim().toLowerCase(),
          code: productCodeInput.trim().toUpperCase(),
        }),
      });

      if (res.ok) {
        await res.json();
        alert('Product Code Verified successfully! Unlocked all downloads.');
        setVerifiedEmail(productCodeEmail.trim().toLowerCase());
        setSubscriptionStatus('approved');
        setUserPlan(79);
        localStorage.setItem('lim_user_email', productCodeEmail.trim().toLowerCase());
        localStorage.setItem('lim_user_plan', '79');
      } else {
        const errData = await res.json();
        alert(errData.error || 'Failed to verify product code.');
      }
    } catch {
      alert('Network error while verifying product code.');
    }
    setVerifyingProductCode(false);
  };

  // Get the latest file for each device type that has at least one file, filtered by plan
  const allowedTypesByPlan = (() => {
    if (subscriptionStatus !== 'approved' || userPlan === null) return [];
    if (userPlan === 79 || userPlan === 49 || userPlan === 30 || userPlan >= 599 || userPlan === 149) return ['android', 'iphone', 'tv', 'desktop', 'macbook'];
    if (userPlan >= 399 || userPlan === 109) return ['android', 'iphone', 'desktop', 'macbook'];
    if (userPlan >= 99) return ['desktop', 'macbook'];
    return [];
  })();

  const availableDeviceTypes = (Object.keys(deviceTypeConfig) as DeviceType[])
    .filter((type) => allowedTypesByPlan.includes(type))
    .filter((type) => files.some((f) => f.deviceType === type));

  const getLatestFile = (type: DeviceType) =>
    files.find((f) => f.deviceType === type) ?? null;

  const getTrialFile = () => {
    const isMobile = typeof window !== 'undefined' && /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(navigator.userAgent);
    const trialFiles = files.filter((f) => f && f.deviceType === 'trial');
    if (trialFiles.length === 0) return null;

    if (isMobile) {
      const apk = trialFiles.find((f) => 
        f.originalName?.toLowerCase()?.endsWith('.apk') || 
        f.filename?.toLowerCase()?.endsWith('.apk') ||
        f.name?.toLowerCase()?.endsWith('.apk')
      );
      if (apk) return apk;
    }
    const pc = trialFiles.find((f) => 
      !(f.originalName?.toLowerCase()?.endsWith('.apk')) && 
      !(f.filename?.toLowerCase()?.endsWith('.apk')) &&
      !(f.name?.toLowerCase()?.endsWith('.apk'))
    );
    return pc || trialFiles[0];
  };

  const handleDownload = (file: ApiFile) => {
    setDownloadingId(file.id);
    // Use programmatically clicked anchor to trigger download directly in current tab,
    // avoiding browser pop-up blocker blocking redirect chains
    const link = document.createElement('a');
    link.href = `${API_BASE}/api/download/${file.id}`;
    link.style.display = 'none';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    setTimeout(() => setDownloadingId(null), 2000);
  };

  // Stats derived from real data
  const platformCount = availableDeviceTypes.length || 4;
  const trialFile = getTrialFile();

  return (
    <div className="min-h-screen bg-black text-white">
      {/* ── Navigation ── */}
      <nav
        className={`fixed top-0 left-0 right-0 z-50 transition-all duration-300 ${
          scrolled ? 'bg-black/80 backdrop-blur-xl border-b border-white/5' : 'bg-transparent'
        }`}
      >
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex items-center justify-between h-16">
            <motion.div
              initial={{ opacity: 0, x: -20 }}
              animate={{ opacity: 1, x: 0 }}
              className="flex items-center gap-2"
            >
              <a href="/" className="flex items-center gap-3 hover:opacity-80 transition-opacity">
                <img src="/logo.png" alt="Lightinmotion Logo" className="h-10 w-auto object-contain" />
                <span className="text-xl font-bold tracking-tight">Lightinmotion</span>
              </a>
            </motion.div>

            {/* Desktop Nav */}
            <motion.div
              initial={{ opacity: 0, y: -10 }}
              animate={{ opacity: 1, y: 0 }}
              className="hidden md:flex items-center gap-8"
            >
              {navLinks.map((link) => (
                <a
                  key={link.label}
                  href={link.href}
                  className="text-sm text-neutral-400 hover:text-white transition-colors duration-200"
                >
                  {link.label}
                </a>
              ))}
              <a
                href="https://lightinmotionofficial.com/"
                target="_blank"
                rel="noopener noreferrer"
                className="text-sm px-4 py-2 rounded-lg bg-white/10 hover:bg-white/20 text-white transition-all duration-200"
              >
                Visit Store
              </a>
            </motion.div>

            {/* Mobile Menu Button */}
            <button
              id="mobile-menu-toggle"
              onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
              className="md:hidden p-2 text-white"
            >
              {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          </div>
        </div>

        {/* Mobile Menu */}
        <AnimatePresence>
          {mobileMenuOpen && (
            <motion.div
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: 'auto' }}
              exit={{ opacity: 0, height: 0 }}
              className="md:hidden bg-black/95 backdrop-blur-xl border-b border-white/5"
            >
              <div className="px-4 py-4 space-y-3">
                {navLinks.map((link) => (
                  <a
                    key={link.label}
                    href={link.href}
                    onClick={() => setMobileMenuOpen(false)}
                    className="block text-sm text-neutral-400 hover:text-white py-2 transition-colors"
                  >
                    {link.label}
                  </a>
                ))}
                <a
                  href="https://lightinmotionofficial.com/"
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={() => setMobileMenuOpen(false)}
                  className="block text-sm px-4 py-2 rounded-lg bg-white/10 text-white text-center"
                >
                  Visit Store
                </a>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </nav>

      {/* ── Hero Section ── */}
      <section id="hero" className="relative min-h-screen pt-16">
        <Card className="w-full h-[calc(100vh-64px)] bg-black/[0.96] relative overflow-hidden border-0 rounded-none">
          <Spotlight className="-top-40 left-0 md:left-60 md:-top-20" fill="white" />

          <div className="flex h-full flex-col md:flex-row">
            {/* Left content */}
            <div className="flex-1 p-6 md:p-12 relative z-10 flex flex-col justify-center">
              <motion.div
                initial={{ opacity: 0, y: 30 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.8, ease: 'easeOut' }}
              >
                <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/5 border border-white/10 mb-6">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                  <span className="text-xs text-neutral-400">Available on All Platforms</span>
                </div>

                <h1 className="text-4xl sm:text-5xl md:text-6xl lg:text-7xl font-bold leading-tight tracking-tight">
                  <span className="bg-clip-text text-transparent bg-gradient-to-b from-white via-neutral-100 to-neutral-400">
                    Lightin
                  </span>
                  <span className="bg-clip-text text-transparent bg-gradient-to-b from-neutral-200 to-neutral-500">
                    motion
                  </span>
                </h1>

                <p className="mt-4 md:mt-6 text-neutral-400 max-w-lg text-base md:text-lg leading-relaxed font-light">
                  Your ambient lighting ecosystem, everywhere you need it. Download our apps for mobile, iPhone, TV, and
                  desktop — engineered for zero-lag performance.
                </p>

                <div className="mt-8 md:mt-10 flex flex-wrap items-center gap-2.5">
                  <a
                    href="#downloads"
                    className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-white text-black text-sm font-semibold hover:bg-neutral-200 transition-colors duration-200 whitespace-nowrap"
                  >
                    <Download className="w-4 h-4 flex-shrink-0" />
                    Download Now
                  </a>
                  <a
                    href="#features"
                    className="inline-flex items-center justify-center gap-1.5 px-5 py-2.5 rounded-xl bg-white/[0.04] text-neutral-200 text-sm font-medium border border-white/10 hover:bg-white/[0.08] transition-colors duration-200 whitespace-nowrap"
                  >
                    Learn More
                    <ChevronRight className="w-4 h-4 flex-shrink-0" />
                  </a>
                  <a
                    href="https://lightinmotionofficial.com/"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-white/[0.06] hover:bg-white/[0.12] text-white text-sm font-medium border border-white/15 transition-all duration-200 whitespace-nowrap"
                  >
                    <ShoppingCart className="w-4 h-4 flex-shrink-0" />
                    Visit Store
                  </a>
                  {trialFile ? (
                    <a
                      href={`${API_BASE}/api/download/${trialFile.id}`}
                      className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-white/[0.04] hover:bg-white/[0.1] text-amber-300 border border-amber-500/30 text-sm font-medium transition-all duration-200 whitespace-nowrap"
                    >
                      <Zap className="w-4 h-4 flex-shrink-0" />
                      Trial App
                    </a>
                  ) : (
                    <button
                      onClick={() => alert('Trial version is currently being prepared. Check back shortly!')}
                      className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-white/[0.04] hover:bg-white/[0.1] text-amber-300 border border-amber-500/30 text-sm font-medium transition-all duration-200 whitespace-nowrap"
                    >
                      <Zap className="w-4 h-4 flex-shrink-0" />
                      Trial App
                    </button>
                  )}
                  <a
                    href="/firmware"
                    className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-white/[0.04] hover:bg-white/[0.1] text-neutral-300 border border-white/10 text-sm font-medium transition-all duration-200 whitespace-nowrap"
                  >
                    <Zap className="w-4 h-4 flex-shrink-0" />
                    Flash Firmware
                  </a>
                </div>

                {/* Stats */}
                <div className="mt-10 md:mt-14 grid grid-cols-3 gap-4 md:gap-8 max-w-md">
                  {[
                    {
                      value: stats.totalDownloads > 0 ? formatDownloadCount(animatedDownloads) : '—',
                      label: 'Downloads',
                      live: stats.totalDownloads > 0,
                    },
                    { value: platformCount.toString(), label: 'Platforms', live: false },
                    { value: '4.8', label: 'Rating', live: false },
                  ].map((stat) => (
                    <div key={stat.label}>
                      <div className="flex items-end gap-1">
                        <div className="text-xl md:text-2xl font-bold text-white tabular-nums">
                          {stat.value}
                        </div>
                        {stat.live && (
                          <span className="mb-0.5 flex items-center gap-1">
                            <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                          </span>
                        )}
                      </div>
                      <div className="text-xs text-neutral-500 mt-1">{stat.label}</div>
                    </div>
                  ))}
                </div>
              </motion.div>
            </div>

            {/* Right content - Spline 3D */}
            <div className="flex-1 relative min-h-[300px] md:min-h-0">
              <SplineScene
                scene="https://prod.spline.design/kZDDjO5HuC9GJUM2/scene.splinecode"
                className="w-full h-full"
              />
            </div>
          </div>
        </Card>
      </section>

      {/* ── Downloads Section ── */}
      <section id="downloads" className="relative py-24 md:py-32 bg-black">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            transition={{ duration: 0.6 }}
            className="text-center mb-16"
          >
            <h2 className="text-3xl md:text-4xl lg:text-5xl font-bold bg-clip-text text-transparent bg-gradient-to-b from-white to-neutral-400">
              Choose Your Platform
            </h2>
            <p className="mt-4 text-neutral-400 max-w-2xl mx-auto">
              Download Lightinmotion for your preferred device. All platforms are kept up to date with
              the latest features and security patches.
            </p>
          </motion.div>

          {/* ── Subscriptions Check Loader ── */}
          {checkingSubscription && (
            <div className="flex flex-col items-center justify-center py-20 gap-4">
              <Loader2 className="w-8 h-8 text-sky-400 animate-spin" />
              <p className="text-sm text-neutral-500">Verifying your subscription status...</p>
            </div>
          )}

          {/* ── Approved subscriber view: show actual downloads list ── */}
          {!checkingSubscription && subscriptionStatus === 'approved' && (
            <>
              {/* Subscriber Banner */}
              <div className="flex flex-col sm:flex-row items-center justify-between gap-4 p-4 rounded-xl border border-emerald-500/20 bg-emerald-500/5 mb-8 max-w-2xl mx-auto">
                <div className="flex items-center gap-3">
                  <div className="w-8 h-8 rounded-lg bg-emerald-500/10 flex items-center justify-center">
                    <CheckCircle className="w-4 h-4 text-emerald-400" />
                  </div>
                  <div className="text-left">
                    <p className="text-xs text-neutral-500">Active Approved Subscriber</p>
                    <p className="text-sm font-semibold text-white truncate max-w-[200px] sm:max-w-[300px]">
                      {verifiedEmail} <span className="text-emerald-400 font-medium">· Plan {userPlan}/-</span>
                    </p>
                  </div>
                </div>
                <button
                  onClick={handleLogoutSubscription}
                  className="px-3 py-1.5 rounded-lg bg-white/5 hover:bg-white/10 text-xs font-semibold text-neutral-400 hover:text-white transition-all"
                >
                  Change Account
                </button>
              </div>

              {/* Loading state */}
              {loadingFiles && (
                <div className="flex flex-col items-center justify-center py-20 gap-4">
                  <Loader2 className="w-8 h-8 text-sky-400 animate-spin" />
                  <p className="text-sm text-neutral-500">Loading available downloads...</p>
                </div>
              )}

              {/* Error state */}
              {!loadingFiles && fetchError && files.length === 0 && (
                <motion.div
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  className="flex flex-col items-center justify-center py-20 gap-3"
                >
                  <div className="w-12 h-12 rounded-full bg-red-500/10 flex items-center justify-center">
                    <AlertCircle className="w-6 h-6 text-red-400" />
                  </div>
                  <p className="text-sm text-neutral-400">Could not reach the server</p>
                  <p className="text-xs text-neutral-600">The backend server is waking up. Please refresh in a few seconds.</p>
                </motion.div>
              )}

              {/* No files state */}
              {!loadingFiles && files.length === 0 && !fetchError && (
                <motion.div
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  className="flex flex-col items-center justify-center py-20 gap-3"
                >
                  <div className="w-12 h-12 rounded-full bg-white/5 flex items-center justify-center">
                    <Download className="w-6 h-6 text-neutral-600" />
                  </div>
                  <p className="text-sm text-neutral-500">No downloads available yet</p>
                  <p className="text-xs text-neutral-700">Check back soon for new releases</p>
                </motion.div>
              )}
            </>
          )}

          {/* ── Pending Verification View ── */}
          {!checkingSubscription && subscriptionStatus === 'pending' && (
            <motion.div
              initial={{ opacity: 0, y: 15 }}
              animate={{ opacity: 1, y: 0 }}
              className="max-w-md mx-auto p-6 rounded-2xl border border-amber-500/20 bg-amber-500/5 text-center space-y-4"
            >
              <div className="w-12 h-12 rounded-full bg-amber-500/10 flex items-center justify-center mx-auto">
                <Clock className="w-6 h-6 text-amber-400 animate-pulse" />
              </div>
              <h3 className="text-lg font-bold text-white">Subscription Verification Pending</h3>
              <p className="text-sm text-neutral-400 leading-relaxed">
                Your payment screenshot for <span className="text-white font-medium">{verifiedEmail}</span> is being verified by our administrators. 
                This usually takes a few minutes.
              </p>
              <div className="flex flex-col gap-2.5 pt-2">
                <button
                  onClick={() => checkSubscription(verifiedEmail!)}
                  className="w-full py-2.5 rounded-xl bg-amber-500 hover:bg-amber-600 text-black font-semibold flex items-center justify-center gap-1.5 transition-all text-sm"
                >
                  <RefreshCw className="w-4 h-4" />
                  Refresh / Check Status
                </button>
                <button
                  onClick={handleLogoutSubscription}
                  className="w-full py-2.5 rounded-xl bg-white/5 hover:bg-white/10 text-neutral-400 hover:text-white transition-all text-xs font-semibold"
                >
                  Change Email / Re-subscribe
                </button>
              </div>
            </motion.div>
          )}

          {/* ── Rejected Subscription View ── */}
          {!checkingSubscription && subscriptionStatus === 'rejected' && (
            <motion.div
              initial={{ opacity: 0, y: 15 }}
              animate={{ opacity: 1, y: 0 }}
              className="max-w-md mx-auto p-6 rounded-2xl border border-red-500/20 bg-red-500/5 text-center space-y-4"
            >
              <div className="w-12 h-12 rounded-full bg-red-500/10 flex items-center justify-center mx-auto">
                <XCircle className="w-6 h-6 text-red-400" />
              </div>
              <h3 className="text-lg font-bold text-white">Payment Verification Failed</h3>
              <p className="text-sm text-neutral-400 leading-relaxed">
                We were unable to confirm the payment screenshot for <span className="text-white font-medium">{verifiedEmail}</span>. 
                Please try subscribing again with a valid transaction receipt.
              </p>
              <div className="flex flex-col gap-2.5 pt-2">
                <button
                  onClick={handleLogoutSubscription}
                  className="w-full py-2.5 rounded-xl bg-red-500 hover:bg-red-600 text-white font-semibold transition-all text-sm animate-pulse"
                >
                  Try Again / Re-subscribe
                </button>
                <button
                  onClick={handleLogoutSubscription}
                  className="w-full py-2.5 rounded-xl bg-white/5 hover:bg-white/10 text-neutral-400 hover:text-white transition-all text-xs font-semibold"
                >
                  Switch Email
                </button>
              </div>
            </motion.div>
          )}

          {/* ── Checkout / Subscription Gate View ── */}
          {!checkingSubscription && subscriptionStatus === 'none' && (
            <div className="max-w-4xl mx-auto">
              {/* Tab Selector */}
              <div className="flex items-center gap-1 bg-white/5 p-1 rounded-xl border border-white/5 mb-8 max-w-xs mx-auto">
                <button
                  onClick={() => setSubGateTab('subscribe')}
                  className={`flex-1 py-1.5 rounded-lg text-xs font-semibold transition-all ${
                    subGateTab === 'subscribe'
                      ? 'bg-white/10 text-white shadow'
                      : 'text-neutral-400 hover:text-white'
                  }`}
                >
                  Subscribe
                </button>
                <button
                  onClick={() => setSubGateTab('access')}
                  className={`flex-1 py-1.5 rounded-lg text-xs font-semibold transition-all ${
                    subGateTab === 'access'
                      ? 'bg-white/10 text-white shadow'
                      : 'text-neutral-400 hover:text-white'
                  }`}
                >
                  Enter Email
                </button>
              </div>

              {subGateTab === 'access' ? (
                /* Already Subscribed Access Gate */
                <motion.div
                  initial={{ opacity: 0, scale: 0.95 }}
                  animate={{ opacity: 1, scale: 1 }}
                  className="max-w-md mx-auto p-6 rounded-2xl border border-white/5 bg-white/[0.01] space-y-4"
                >
                  <div className="text-center">
                    <h3 className="text-base font-bold text-white">Access Downloads</h3>
                    <p className="text-xs text-neutral-500 mt-1">Enter your registered email address to unlock downloads</p>
                  </div>
                  <div className="space-y-3.5 pt-2">
                    <input
                      type="email"
                      placeholder="Enter email address"
                      value={accessEmailInput}
                      onChange={(e) => setAccessEmailInput(e.target.value)}
                      className="w-full px-4 py-2.5 rounded-xl bg-white/5 border border-white/10 text-white text-sm focus:outline-none focus:border-sky-500 transition-colors"
                    />
                    <button
                      onClick={() => checkSubscription(accessEmailInput, true)}
                      className="w-full py-2.5 rounded-xl bg-white text-black font-semibold hover:bg-neutral-200 transition-colors text-sm"
                    >
                      Check Access
                    </button>
                  </div>
                </motion.div>
              ) : (
                /* Purchase Subscription Step-by-Step Checkout */
                <div className="space-y-8">
                  {checkoutStep === 'plans' && (
                    <motion.div
                      initial={{ opacity: 0 }}
                      animate={{ opacity: 1 }}
                      className="space-y-6"
                    >
                      <div className="max-w-md mx-auto">
                        {[
                          {
                            price: 79,
                            title: 'All Apps Lifetime Plan',
                            desc: 'All-inclusive lifetime access to every Lightinmotion app across all devices.',
                            benefits: [
                              'Access to Android Mobile App',
                              'Access to iPhone Web App',
                              'Access to Desktop & MacBook App',
                              'Access to TV App (Android TV, Fire TV)',
                              'Lifetime software updates & priority support',
                            ],
                          },
                        ].map((plan) => (
                          <Card
                            key={plan.price}
                            className="bg-white/[0.01] border-white/10 flex flex-col justify-between h-full p-6 hover:border-sky-500/40 transition-colors group cursor-pointer"
                            onClick={() => {
                              setCheckoutPlan(plan.price);
                              setCheckoutStep('details');
                            }}
                          >
                            <div className="space-y-4">
                              <div className="flex items-center justify-between gap-2">
                                <h3 className="text-lg font-bold text-white group-hover:text-sky-400 transition-colors">
                                  {plan.title}
                                </h3>
                                <span className="px-2.5 py-0.5 rounded-full bg-emerald-500/10 border border-emerald-500/20 text-[10px] font-semibold text-emerald-400">
                                  Lifetime
                                </span>
                              </div>
                              <p className="text-xs text-neutral-500 leading-relaxed">{plan.desc}</p>
                              <div className="text-3xl font-bold text-white pt-2">
                                ₹{plan.price} <span className="text-xs text-neutral-500 font-normal">/- one-time lifetime</span>
                              </div>
                              <ul className="space-y-2 pt-4 border-t border-white/5">
                                {plan.benefits.map((b, i) => (
                                  <li key={i} className="flex items-center gap-2 text-xs text-neutral-400">
                                    <Check className="w-3.5 h-3.5 text-emerald-400 flex-shrink-0" />
                                    <span>{b}</span>
                                  </li>
                                ))}
                              </ul>
                            </div>
                            <button className="w-full mt-6 py-2.5 rounded-xl bg-white text-black font-semibold hover:bg-neutral-200 transition-all text-xs">
                              Get Lifetime Access — ₹{plan.price}
                            </button>
                          </Card>
                        ))}
                      </div>

                      {/* Product Code link */}
                      <div className="text-center pt-4">
                        <button
                          onClick={() => setCheckoutStep('code')}
                          className="inline-flex items-center gap-1.5 text-xs text-neutral-400 hover:text-white transition-colors underline underline-offset-4"
                        >
                          Already have a Lightinmotion product? Enter product code
                        </button>
                      </div>
                    </motion.div>
                  )}

                  {checkoutStep === 'details' && (
                    <motion.div
                      initial={{ opacity: 0, scale: 0.95 }}
                      animate={{ opacity: 1, scale: 1 }}
                      className="max-w-md mx-auto p-6 rounded-2xl border border-white/5 bg-white/[0.01] space-y-4 text-left"
                    >
                      <div className="flex items-center gap-2 mb-2">
                        <button
                          onClick={() => setCheckoutStep('plans')}
                          className="p-1 rounded bg-white/5 text-neutral-400 hover:text-white transition-all"
                        >
                          <ArrowLeft className="w-3.5 h-3.5" />
                        </button>
                        <span className="text-sm font-semibold text-white">Back to Plans</span>
                      </div>
                      <h3 className="text-base font-bold text-white">Enter Subscription Details</h3>
                      <div className="space-y-4 pt-2">
                        <div>
                          <label className="text-xs text-neutral-500 block mb-1.5 font-medium">Your Name *</label>
                          <input
                            type="text"
                            required
                            placeholder="John Doe"
                            value={checkoutName}
                            onChange={(e) => setCheckoutName(e.target.value)}
                            className="w-full px-4 py-2.5 rounded-xl bg-white/5 border border-white/10 text-white text-sm focus:outline-none focus:border-sky-500 transition-colors"
                          />
                        </div>
                        <div>
                          <label className="text-xs text-neutral-500 block mb-1.5 font-medium">Email Address (for download access) *</label>
                          <input
                            type="email"
                            required
                            placeholder="johndoe@example.com"
                            value={checkoutEmail}
                            onChange={(e) => setCheckoutEmail(e.target.value)}
                            className="w-full px-4 py-2.5 rounded-xl bg-white/5 border border-white/10 text-white text-sm focus:outline-none focus:border-sky-500 transition-colors"
                          />
                        </div>
                        <button
                          onClick={() => {
                            if (!checkoutName || !checkoutEmail) {
                              alert('Please fill in all fields!');
                              return;
                            }
                            setCheckoutStep('payment');
                          }}
                          className="w-full py-2.5 rounded-xl bg-white text-black font-semibold hover:bg-neutral-200 transition-colors text-sm"
                        >
                          Continue to Payment
                        </button>
                      </div>
                    </motion.div>
                  )}

                  {checkoutStep === 'payment' && (
                    <motion.div
                      initial={{ opacity: 0, scale: 0.95 }}
                      animate={{ opacity: 1, scale: 1 }}
                      className="max-w-md mx-auto p-6 rounded-2xl border border-white/5 bg-white/[0.01] space-y-4 text-left"
                    >
                      <div className="flex items-center gap-2 mb-2">
                        <button
                          onClick={() => setCheckoutStep('details')}
                          className="p-1 rounded bg-white/5 text-neutral-400 hover:text-white transition-all"
                        >
                          <ArrowLeft className="w-3.5 h-3.5" />
                        </button>
                        <span className="text-sm font-semibold text-white">Back to Details</span>
                      </div>
                      
                      <div className="text-center space-y-2">
                        <h3 className="text-base font-bold text-white">Scan & Pay ₹{checkoutPlan}/-</h3>
                        <p className="text-xs text-neutral-500 leading-relaxed">
                          Scan the QR code below using any UPI app (Google Pay, PhonePe, Paytm, etc.) to complete payment.
                        </p>
                      </div>

                      <div className="w-44 h-44 bg-white border border-white/15 rounded-xl flex items-center justify-center overflow-hidden mx-auto mb-4 p-2">
                        {plansQrs[checkoutPlan!] ? (
                          <img
                            src={plansQrs[checkoutPlan!] || undefined}
                            alt={`Plan ${checkoutPlan} UPI QR`}
                            className="w-full h-full object-contain"
                          />
                        ) : (
                          <div className="text-center p-3">
                            <QrCode className="w-8 h-8 text-neutral-400 mx-auto mb-2" />
                            <span className="text-[10px] text-neutral-500 leading-tight block">
                              Waiting for Admin to upload QR code...
                            </span>
                          </div>
                        )}
                      </div>

                      <div className="space-y-4">
                        <div>
                          <label className="text-xs text-neutral-500 block mb-1.5 font-medium">
                            Upload Payment Screenshot *
                          </label>
                          <div className="relative border-2 border-dashed border-white/15 hover:border-white/25 rounded-xl p-4 text-center cursor-pointer bg-white/[0.01]">
                            <input
                              type="file"
                              required
                              accept="image/png, image/jpeg, image/jpg, image/webp"
                              className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
                              onChange={(e) => {
                                if (e.target.files && e.target.files[0]) {
                                  setCheckoutScreenshot(e.target.files[0]);
                                }
                              }}
                            />
                            <div className="space-y-1">
                              <Upload className="w-5 h-5 text-neutral-500 mx-auto" />
                              <p className="text-xs font-semibold text-white">
                                {checkoutScreenshot ? checkoutScreenshot.name : 'Select or drop payment screenshot'}
                              </p>
                              <p className="text-[10px] text-neutral-600">PNG, JPG, JPEG, WEBP up to 10MB</p>
                            </div>
                          </div>
                        </div>

                        <button
                          onClick={handleCheckoutSubmit}
                          disabled={!checkoutScreenshot}
                          className="w-full py-2.5 rounded-xl bg-white text-black font-semibold hover:bg-neutral-200 transition-colors text-sm disabled:opacity-50 disabled:cursor-not-allowed"
                        >
                          Submit Screenshot
                        </button>
                      </div>
                    </motion.div>
                  )}

                  {checkoutStep === 'submitting' && (
                    <motion.div
                      initial={{ opacity: 0 }}
                      animate={{ opacity: 1 }}
                      className="max-w-md mx-auto p-6 rounded-2xl border border-white/5 bg-white/[0.01] text-center space-y-4"
                    >
                      <Loader2 className="w-8 h-8 text-sky-400 animate-spin mx-auto" />
                      <h3 className="text-base font-bold text-white">Submitting Payment Verification</h3>
                      <div className="max-w-xs mx-auto bg-white/5 rounded-full h-1.5 overflow-hidden">
                        <div
                          className="h-full bg-gradient-to-r from-sky-500 to-blue-500 rounded-full transition-all duration-300"
                          style={{ width: `${uploadingScreenshotProgress}%` }}
                        />
                      </div>
                      <p className="text-xs text-neutral-500">Uploading screenshot... {Math.round(uploadingScreenshotProgress)}%</p>
                    </motion.div>
                  )}

                  {checkoutStep === 'done' && (
                    <motion.div
                      initial={{ opacity: 0, scale: 0.95 }}
                      animate={{ opacity: 1, scale: 1 }}
                      className="max-w-md mx-auto p-6 rounded-2xl border border-white/5 bg-white/[0.01] text-center space-y-4"
                    >
                      <div className="w-12 h-12 rounded-full bg-emerald-500/10 flex items-center justify-center mx-auto">
                        <CheckCircle className="w-6 h-6 text-emerald-400" />
                      </div>
                      <h3 className="text-lg font-bold text-white">Screenshot Uploaded Successfully!</h3>
                      <p className="text-xs text-neutral-400 leading-relaxed">
                        Your payment verification has been submitted. Our administrators are currently verifying your payment screenshot. 
                        Once approved, you will be able to access your downloads using <span className="text-white">{checkoutEmail}</span>.
                      </p>
                      <button
                        onClick={() => {
                          setCheckoutStep('plans');
                          setCheckoutPlan(null);
                        }}
                        className="w-full mt-4 py-2.5 rounded-xl bg-white text-black font-semibold hover:bg-neutral-200 transition-colors text-sm"
                      >
                        Okay, got it
                      </button>
                    </motion.div>
                  )}

                  {checkoutStep === 'code' && (
                    <motion.div
                      initial={{ opacity: 0, scale: 0.95 }}
                      animate={{ opacity: 1, scale: 1 }}
                      className="max-w-md mx-auto p-6 rounded-2xl border border-white/5 bg-white/[0.01] space-y-4 text-left"
                    >
                      <div className="flex items-center gap-2 mb-2">
                        <button
                          onClick={() => {
                            setCheckoutStep('plans');
                          }}
                          className="p-1 rounded bg-white/5 text-neutral-400 hover:text-white transition-all"
                        >
                          <ArrowLeft className="w-3.5 h-3.5" />
                        </button>
                        <span className="text-sm font-semibold text-white">Back to Plans</span>
                      </div>

                      <div className="text-center space-y-1">
                        <h3 className="text-base font-bold text-white">Enter Product Authorization Code</h3>
                        <p className="text-xs text-neutral-500">
                          Enter your registered email and your unique product code to verify ownership.
                        </p>
                      </div>

                      <form onSubmit={handleVerifyProductCode} className="space-y-4 pt-2">
                        <div>
                          <label className="text-xs text-neutral-500 block mb-1.5 font-medium">Email Address *</label>
                          <input
                            type="email"
                            required
                            placeholder="johndoe@example.com"
                            value={productCodeEmail}
                            onChange={(e) => setProductCodeEmail(e.target.value)}
                            className="w-full px-4 py-2.5 rounded-xl bg-white/5 border border-white/10 text-white text-sm focus:outline-none focus:border-sky-500 transition-colors"
                          />
                        </div>
                        <div>
                          <label className="text-xs text-neutral-500 block mb-1.5 font-medium">Product Code *</label>
                          <input
                            type="text"
                            required
                            placeholder="LIM-XXXX-XXXX"
                            value={productCodeInput}
                            onChange={(e) => setProductCodeInput(e.target.value)}
                            className="w-full px-4 py-2.5 rounded-xl bg-white/5 border border-white/10 text-white text-sm font-mono tracking-wider focus:outline-none focus:border-sky-500 transition-colors"
                          />
                        </div>
                        <button
                          type="submit"
                          disabled={verifyingProductCode}
                          className="w-full py-2.5 rounded-xl bg-white text-black font-semibold hover:bg-neutral-200 transition-colors text-sm flex items-center justify-center gap-1.5 disabled:opacity-50"
                        >
                          {verifyingProductCode ? (
                            <Loader2 className="w-4 h-4 animate-spin" />
                          ) : (
                            <Download className="w-4 h-4" />
                          )}
                          Verify & Access Downloads
                        </button>
                      </form>
                    </motion.div>
                  )}
                </div>
              )}
            </div>
          )}

          {/* Download cards */}
          {!loadingFiles && availableDeviceTypes.length > 0 && (
            <div
              className={`grid gap-6 ${
                availableDeviceTypes.length === 1
                  ? 'max-w-sm mx-auto'
                  : availableDeviceTypes.length === 2
                  ? 'md:grid-cols-2 max-w-2xl mx-auto'
                  : availableDeviceTypes.length === 3
                  ? 'md:grid-cols-3'
                  : availableDeviceTypes.length === 4
                  ? 'md:grid-cols-2 lg:grid-cols-4'
                  : 'md:grid-cols-2 lg:grid-cols-5'
              }`}
            >
              {availableDeviceTypes.map((type, index) => {
                const cfg = deviceTypeConfig[type];
                const latestFile = getLatestFile(type)!;
                const Icon = cfg.icon;
                const isDownloading = downloadingId === latestFile.id;

                return (
                  <motion.div
                    key={type}
                    initial={{ opacity: 0, y: 30 }}
                    whileInView={{ opacity: 1, y: 0 }}
                    viewport={{ once: true }}
                    transition={{ duration: 0.5, delay: index * 0.1 }}
                  >
                    <Card
                      className={`relative overflow-hidden bg-black/40 backdrop-blur-sm border ${cfg.borderColor} hover:border-white/20 transition-all duration-300 group h-full`}
                    >
                      <div
                        className={`absolute inset-0 ${cfg.bgColor} opacity-0 group-hover:opacity-100 transition-opacity duration-300`}
                      />
                      <div className="relative p-6 md:p-8 flex flex-col h-full">
                        {/* Icon */}
                        <div
                          className={`w-12 h-12 rounded-xl bg-gradient-to-br ${cfg.color} flex items-center justify-center mb-5 flex-shrink-0`}
                        >
                          <Icon className="w-6 h-6 text-white" />
                        </div>

                        {/* Title & description */}
                        <h3 className="text-xl font-semibold text-white mb-2">{cfg.label}</h3>
                        <p className="text-sm text-neutral-400 mb-5 leading-relaxed flex-1">
                          {cfg.description}
                        </p>

                        {/* File meta */}
                        <div className="flex items-center justify-between mb-5">
                          <span className="text-xs text-neutral-500 bg-white/5 px-2 py-1 rounded-md truncate max-w-[60%]">
                            {latestFile.originalName}
                          </span>
                          <span className="text-xs text-neutral-500">{latestFile.sizeFormatted}</span>
                        </div>

                        {/* Download / Access button */}
                        {type === 'iphone' ? (
                          <button
                            id={`download-${type}`}
                            onClick={() => {
                              setIphoneGuideFile(latestFile);
                              setIsIphoneGuideOpen(true);
                            }}
                            className={`w-full py-3 rounded-xl bg-gradient-to-r ${cfg.color} text-white font-medium flex items-center justify-center gap-2 hover:opacity-90 active:scale-[0.98] transition-all duration-200`}
                          >
                            <ExternalLink className="w-4 h-4" />
                            Open Web App & Guide
                          </button>
                        ) : (
                          <button
                            id={`download-${type}`}
                            onClick={() => handleDownload(latestFile)}
                            disabled={isDownloading}
                            className={`w-full py-3 rounded-xl bg-gradient-to-r ${cfg.color} text-white font-medium flex items-center justify-center gap-2 hover:opacity-90 active:scale-[0.98] transition-all duration-200 disabled:opacity-60`}
                          >
                            {isDownloading ? (
                              <>
                                <Loader2 className="w-4 h-4 animate-spin" />
                                Starting...
                              </>
                            ) : (
                              <>
                                <Download className="w-4 h-4" />
                                Download
                              </>
                            )}
                          </button>
                        )}

                        {/* Upload date */}
                        <p className="text-[10px] text-neutral-700 text-center mt-3">
                          Updated {new Date(latestFile.uploadedAt).toLocaleDateString()}
                        </p>
                      </div>
                    </Card>
                  </motion.div>
                );
              })}
            </div>
          )}
        </div>
      </section>

      {/* ── Reviews Section ── */}
      <section id="reviews" className="relative py-24 bg-black border-t border-white/5 animate-fade-in">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-6 mb-16">
            <div className="text-left">
              <h2 className="text-3xl md:text-4xl font-bold bg-clip-text text-transparent bg-gradient-to-b from-white to-neutral-400">
                Customer Feedback
              </h2>
              <p className="mt-2 text-neutral-400 max-w-2xl text-sm font-light">
                See what our community says about their Lightinmotion experience. Real reviews from real users.
              </p>
            </div>
            <button
              onClick={() => setIsReviewModalOpen(true)}
              className="px-6 py-3 rounded-xl bg-white text-black font-semibold hover:bg-neutral-200 transition-all text-xs flex items-center justify-center gap-1.5 self-start md:self-auto shrink-0 shadow-lg"
            >
              <Star className="w-4 h-4 fill-amber-400 text-amber-400" />
              Write a Review
            </button>
          </div>

          {/* Reviews list - Full Width */}
          <div className="w-full">
            {loadingReviews ? (
              <div className="grid gap-6 sm:grid-cols-3">
                {[1, 2, 3].map((i) => (
                  <div key={i} className="h-48 bg-white/[0.02] border border-white/5 rounded-2xl animate-pulse" />
                ))}
              </div>
            ) : reviews.length === 0 ? (
              <div className="text-center py-20 border border-white/5 bg-white/[0.01] rounded-2xl text-neutral-500 max-w-2xl mx-auto">
                <Star className="w-10 h-10 text-neutral-700 mx-auto mb-3" />
                <p className="text-sm font-medium">No reviews yet</p>
                <p className="text-xs text-neutral-600 mt-1 mb-6">Be the first to share your experience!</p>
                <button
                  onClick={() => setIsReviewModalOpen(true)}
                  className="px-5 py-2.5 rounded-xl border border-white/10 hover:border-white/20 hover:bg-white/5 text-white text-xs font-semibold transition-all inline-flex items-center gap-1.5"
                >
                  Write the First Review
                </button>
              </div>
            ) : (
              <div className="space-y-8">
                <div className="grid gap-6 sm:grid-cols-3">
                  {reviews.slice(0, visibleReviewsCount).map((item) => (
                    <Card
                      key={item.id}
                      className="bg-white/[0.01] border-white/5 p-6 flex flex-col justify-between hover:border-white/10 transition-colors h-full"
                    >
                      <div className="space-y-4">
                        <div className="flex items-center justify-between gap-3">
                          <div className="flex items-center gap-3">
                            <div className="w-9 h-9 rounded-full bg-gradient-to-br from-neutral-800 to-neutral-700 text-white flex items-center justify-center text-xs font-bold border border-white/5 uppercase">
                              {item.name.slice(0, 2)}
                            </div>
                            <div>
                              <h4 className="text-sm font-semibold text-white leading-tight">{item.name}</h4>
                              <span className="text-[10px] text-neutral-500">
                                {new Date(item.createdAt).toLocaleDateString()}
                              </span>
                            </div>
                          </div>
                          <div className="flex items-center gap-0.5">
                            {[1, 2, 3, 4, 5].map((s) => (
                              <Star
                                key={s}
                                className={`w-3.5 h-3.5 ${
                                  s <= item.rating ? 'text-amber-400 fill-amber-400' : 'text-neutral-700'
                                }`}
                              />
                            ))}
                          </div>
                        </div>

                        <p className="text-xs text-neutral-400 leading-relaxed font-light break-words whitespace-pre-line">
                          {item.content}
                        </p>
                      </div>

                      {item.imageUrl && (
                        <div className="mt-4 pt-4 border-t border-white/5">
                          <img
                            src={item.imageUrl}
                            alt="Review attachment"
                            onClick={() => setSelectedReviewZoomImage(item.imageUrl)}
                            className="w-full max-h-48 object-cover rounded-xl border border-white/5 cursor-zoom-in hover:brightness-110 transition-all"
                          />
                        </div>
                      )}
                    </Card>
                  ))}
                </div>

                {visibleReviewsCount < reviews.length && (
                  <div className="text-center pt-2">
                    <button
                      onClick={() => setVisibleReviewsCount(prev => prev + 3)}
                      className="px-6 py-2.5 rounded-xl border border-white/10 hover:border-white/20 hover:bg-white/5 text-white text-xs font-semibold transition-all inline-flex items-center gap-1.5"
                    >
                      <ChevronDown className="w-3.5 h-3.5 animate-bounce" />
                      Load More Reviews
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </section>

      {/* ── Features / Introduction & How It Works Section ── */}
      <section id="features" className="relative py-24 md:py-32 bg-black border-t border-white/5 overflow-hidden">
        <div className="pointer-events-none absolute inset-x-0 top-0 h-40 bg-[radial-gradient(ellipse_at_top,rgba(255,255,255,0.06),transparent_70%)]" />

        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 relative z-10 space-y-24">
          {/* Supported Platforms Strip */}
          <div className="flex flex-wrap items-center justify-center gap-x-10 gap-y-4 pb-8 border-b border-white/[0.06] text-xs font-medium text-neutral-500 tracking-wide">
            <span className="inline-flex items-center gap-2 text-neutral-300">
              <Monitor className="w-3.5 h-3.5 text-neutral-400" /> Windows
            </span>
            <span className="inline-flex items-center gap-2 text-neutral-300">
              <Laptop className="w-3.5 h-3.5 text-neutral-400" /> macOS
            </span>
            <span className="inline-flex items-center gap-2 text-neutral-300">
              <Smartphone className="w-3.5 h-3.5 text-neutral-400" /> Android
            </span>
            <span className="inline-flex items-center gap-2 text-neutral-300">
              <Smartphone className="w-3.5 h-3.5 text-neutral-400" /> iPhone
            </span>
            <span className="inline-flex items-center gap-2 text-neutral-300">
              <Tv className="w-3.5 h-3.5 text-neutral-400" /> Android TV
            </span>
            <span className="inline-flex items-center gap-2 text-neutral-300">
              <Zap className="w-3.5 h-3.5 text-neutral-400" /> ESP32-C3
            </span>
          </div>

          {/* ── What is Lightinmotion ? ── */}
          <div>
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              transition={{ duration: 0.6 }}
              className="text-center mb-12"
            >
              <div className="inline-flex items-center gap-2 px-3.5 py-1 rounded-full bg-white/[0.03] border border-white/10 text-[10px] font-semibold uppercase tracking-[0.2em] text-neutral-400 mb-5">
                <Globe className="w-3 h-3 text-neutral-300" />
                Introduction
              </div>
              <h2 className="text-3xl md:text-5xl font-bold tracking-tight bg-clip-text text-transparent bg-gradient-to-b from-white to-neutral-400">
                What is Lightinmotion ?
              </h2>
              <p className="mt-4 text-sm md:text-base text-neutral-400 max-w-xl mx-auto leading-relaxed">
                A real-time ambient lighting &amp; screen-sync ecosystem — bridging desktop, mobile, TV, and smart LED hardware with zero-lag control.
              </p>
            </motion.div>

            <div className="grid md:grid-cols-3 gap-4">
              {features.map((feature, index) => (
                <motion.div
                  key={feature.title}
                  initial={{ opacity: 0, y: 20 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true }}
                  transition={{ duration: 0.45, delay: index * 0.08 }}
                >
                  <div className="rounded-2xl border border-white/10 bg-[#080808] hover:border-white/20 transition-colors duration-300 p-5 flex items-center gap-4 h-full">
                    <div className="w-11 h-11 rounded-xl bg-white/[0.04] border border-white/10 flex items-center justify-center flex-shrink-0">
                      <feature.icon className="w-5 h-5 text-white" />
                    </div>
                    <div>
                      <h3 className="text-sm font-semibold text-neutral-100 leading-snug">{feature.title}</h3>
                      <p className="text-xs text-neutral-500 mt-1 leading-relaxed">{feature.description}</p>
                    </div>
                  </div>
                </motion.div>
              ))}
            </div>
          </div>

          {/* ── How it Works ── */}
          <div>
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              transition={{ duration: 0.6 }}
              className="text-center mb-12"
            >
              <div className="inline-flex items-center gap-2 px-3.5 py-1 rounded-full bg-white/[0.03] border border-white/10 text-[10px] font-semibold uppercase tracking-[0.2em] text-neutral-400 mb-5">
                <Zap className="w-3 h-3 text-neutral-300" />
                Choose · Install · Sync · Customize
              </div>
              <h2 className="text-3xl md:text-5xl font-bold tracking-tight bg-clip-text text-transparent bg-gradient-to-b from-white to-neutral-400">
                How it Works
              </h2>
              <p className="mt-4 text-sm md:text-base text-neutral-400 max-w-xl mx-auto">
                Get started across your desk, TV, and mobile setup in four simple steps.
              </p>
            </motion.div>

            <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
              {/* Step 1: Choose Device */}
              <div className="rounded-2xl border border-white/10 bg-gradient-to-b from-[#0c0c0c] to-[#050505] p-6 flex flex-col justify-between min-h-[300px] overflow-hidden">
                <div className="text-center space-y-2">
                  <h3 className="text-base font-semibold text-white">Choose Device</h3>
                  <p className="text-xs text-neutral-500 leading-relaxed">
                    Select your platform — Windows, macOS, Android, iPhone, or TV.
                  </p>
                </div>
                <div className="mt-8 flex items-center justify-center">
                  <div className="w-28 h-28 rounded-full bg-[radial-gradient(circle,rgba(255,255,255,0.14)_0%,rgba(255,255,255,0.03)_55%,transparent_75%)] flex items-center justify-center border border-white/10">
                    <div className="w-10 h-10 rounded-full bg-white text-black flex items-center justify-center shadow-lg">
                      <Monitor className="w-4 h-4" />
                    </div>
                  </div>
                </div>
              </div>

              {/* Step 2: Connect & Sync */}
              <div className="rounded-2xl border border-white/10 bg-gradient-to-b from-[#0c0c0c] to-[#050505] p-6 flex flex-col justify-between min-h-[300px] overflow-hidden">
                <div className="text-center space-y-2">
                  <h3 className="text-base font-semibold text-white">Connect &amp; Sync</h3>
                  <p className="text-xs text-neutral-500 leading-relaxed">
                    Pair your lights instantly over Wi-Fi or USB serial sync.
                  </p>
                </div>
                <div className="mt-6 space-y-1.5 text-[11px]">
                  {[
                    { label: 'Windows & macOS', active: false },
                    { label: 'Android Mobile', active: false },
                    { label: 'Screen & Audio Sync', active: true },
                    { label: 'Android TV / Fire TV', active: false },
                    { label: 'iPhone Web App', active: false },
                  ].map((item) => (
                    <div
                      key={item.label}
                      className={`px-3 py-1.5 rounded-lg border flex items-center gap-2 ${
                        item.active
                          ? 'bg-white/[0.08] border-white/20 text-white font-medium'
                          : 'bg-white/[0.02] border-white/5 text-neutral-500'
                      }`}
                    >
                      <span className={`w-1.5 h-1.5 rounded-full ${item.active ? 'bg-white' : 'bg-neutral-600'}`} />
                      <span>{item.label}</span>
                    </div>
                  ))}
                </div>
              </div>

              {/* Step 3: Unlock Lifetime */}
              <div className="rounded-2xl border border-white/10 bg-gradient-to-b from-[#0c0c0c] to-[#050505] p-6 flex flex-col justify-between min-h-[300px] overflow-hidden">
                <div className="text-center space-y-2">
                  <h3 className="text-base font-semibold text-white">Unlock Lifetime</h3>
                  <p className="text-xs text-neutral-500 leading-relaxed">
                    One ₹79 subscription unlocks every app across all devices.
                  </p>
                </div>
                <div className="mt-6 flex flex-col items-center gap-4">
                  <div className="w-16 h-16 rounded-2xl border border-white/15 bg-white/[0.04] flex items-center justify-center rotate-12 shadow-inner">
                    <Shield className="w-7 h-7 text-neutral-200 -rotate-12" />
                  </div>
                  <a
                    href="#downloads"
                    className="w-full rounded-xl border border-white/10 bg-white/[0.03] px-3 py-2 flex items-center justify-between text-[11px] text-neutral-400 hover:border-white/20 hover:text-white transition-colors"
                  >
                    <span>Unlock all apps · ₹79</span>
                    <span className="w-5 h-5 rounded-full bg-white/10 flex items-center justify-center text-white">
                      <ChevronRight className="w-3 h-3" />
                    </span>
                  </a>
                </div>
              </div>

              {/* Step 4: Customize Mode */}
              <div className="rounded-2xl border border-white/10 bg-gradient-to-b from-[#0c0c0c] to-[#050505] p-6 flex flex-col justify-between min-h-[300px] overflow-hidden">
                <div className="text-center space-y-2">
                  <h3 className="text-base font-semibold text-white">Customize Mode</h3>
                  <p className="text-xs text-neutral-500 leading-relaxed">
                    Fine-tune colors, brightness, zones, and music reactivity.
                  </p>
                </div>
                <div className="mt-6 rounded-xl border border-white/10 bg-black/80 p-3 font-mono text-[10px] text-neutral-400 space-y-1">
                  <div className="flex items-center gap-1.5 pb-1.5 border-b border-white/5">
                    <span className="w-1.5 h-1.5 rounded-full bg-neutral-600" />
                    <span className="w-1.5 h-1.5 rounded-full bg-neutral-600" />
                    <span className="w-1.5 h-1.5 rounded-full bg-neutral-600" />
                  </div>
                  <div className="text-neutral-300">{'{'}</div>
                  <div className="pl-2">"mode": <span className="text-white">"screen_sync"</span>,</div>
                  <div className="pl-2">"latency": <span className="text-white">"ultra_low"</span>,</div>
                  <div className="pl-2">"leds": <span className="text-white">160</span></div>
                  <div className="text-neutral-300">{'}'}</div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ── Footer ── */}
      <footer className="border-t border-white/5 py-12 bg-black">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex flex-col md:flex-row items-center justify-between gap-6">
            <div className="flex items-center gap-2 mb-4">
              <img src="/logo.png" alt="Lightinmotion Logo" className="h-6 w-auto object-contain" />
              <span className="text-sm font-semibold text-white">Lightinmotion</span>
            </div>

            <div className="flex items-center gap-6">
              {[
                { icon: Github, href: '#' },
                { icon: Twitter, href: '#' },
                { icon: Linkedin, href: '#' },
                { icon: Instagram, href: 'https://www.instagram.com/light_in__motion/' },
                { icon: Youtube, href: 'https://www.youtube.com/@lightinmotionrgb/shorts' },
              ].map((social, index) => (
                <a
                  key={index}
                  href={social.href}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-neutral-500 hover:text-white transition-colors duration-200"
                >
                  <social.icon className="w-4 h-4" />
                </a>
              ))}
            </div>

            <p className="text-xs text-neutral-600">
              &copy; {new Date().getFullYear()} Lightinmotion. All rights reserved.
            </p>
          </div>
        </div>
      </footer>

      {/* Floating Review button indicator on the bottom left viewport */}
      <div className="fixed bottom-6 left-6 z-40 flex items-center gap-3 group">
        <motion.div
          initial={{ opacity: 0, x: -10, scale: 0.9 }}
          animate={{ opacity: [0, 1, 1, 0], x: [-10, 0, 0, -10], scale: [0.9, 1, 1, 0.9] }}
          transition={{
            duration: 4,
            repeat: Infinity,
            repeatDelay: 8,
            ease: "easeInOut"
          }}
          className="bg-sky-500 text-white text-[11px] font-bold px-3 py-1.5 rounded-xl shadow-lg border border-sky-400/20 whitespace-nowrap pointer-events-none relative"
        >
          Give us review!
          <div className="absolute left-[-4px] top-1/2 -translate-y-1/2 w-2 h-2 bg-sky-500 rotate-45" />
        </motion.div>

        <button
          onClick={() => setIsReviewModalOpen(true)}
          className="w-12 h-12 rounded-full bg-neutral-900/80 backdrop-blur-md border border-white/10 flex items-center justify-center text-white hover:text-sky-400 hover:border-sky-500/50 shadow-2xl hover:scale-110 active:scale-95 transition-all duration-300 relative"
        >
          <div className="absolute inset-0 rounded-full border border-sky-500/30 animate-ping opacity-75" />
          <Star className="w-5 h-5 fill-amber-400 text-amber-400" />
        </button>
      </div>

      {/* Review Submission Modal Terminal */}
      <AnimatePresence>
        {isReviewModalOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setIsReviewModalOpen(false)}
              className="absolute inset-0 bg-black/80 backdrop-blur-sm"
            />
            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 20 }}
              transition={{ duration: 0.2 }}
              className="relative w-full max-w-lg bg-neutral-900 border border-white/10 rounded-2xl p-6 md:p-8 shadow-2xl space-y-6 overflow-y-auto max-h-[90vh]"
              onClick={(e) => e.stopPropagation()}
            >
              <button
                onClick={() => setIsReviewModalOpen(false)}
                className="absolute top-4 right-4 p-2 rounded-xl bg-white/5 text-neutral-400 hover:text-white transition-all"
              >
                <X className="w-4 h-4" />
              </button>

              <div>
                <h3 className="text-lg font-bold text-white flex items-center gap-2">
                  <Star className="w-5 h-5 text-amber-400 fill-amber-400 animate-pulse" /> Leave a Review
                </h3>
                <p className="text-xs text-neutral-400 mt-1">
                  Share your experience with the Lightinmotion community!
                </p>
              </div>

              <form onSubmit={handleSubmitReview} className="space-y-4">
                <div>
                  <label className="text-xs text-neutral-400 block mb-1.5 font-medium">Your Name *</label>
                  <input
                    type="text"
                    required
                    placeholder="Enter your name"
                    value={reviewName}
                    onChange={(e) => setReviewName(e.target.value)}
                    className="w-full px-4 py-2.5 rounded-xl bg-white/5 border border-white/10 text-white text-xs focus:outline-none focus:border-sky-500 transition-colors"
                  />
                </div>

                <div>
                  <label className="text-xs text-neutral-400 block mb-1.5 font-medium">Email Address *</label>
                  <input
                    type="email"
                    required
                    placeholder="johndoe@example.com"
                    value={reviewEmail}
                    onChange={(e) => setReviewEmail(e.target.value)}
                    className="w-full px-4 py-2.5 rounded-xl bg-white/5 border border-white/10 text-white text-xs focus:outline-none focus:border-sky-500 transition-colors"
                  />
                </div>

                <div>
                  <label className="text-xs text-neutral-400 block mb-1.5 font-medium">Rating *</label>
                  <div className="flex items-center gap-1.5">
                    {[1, 2, 3, 4, 5].map((star) => (
                      <button
                        key={star}
                        type="button"
                        onClick={() => setReviewRating(star)}
                        className="p-0.5 transition-all hover:scale-110"
                      >
                        <Star
                          className={`w-6 h-6 ${
                            star <= reviewRating ? 'text-amber-400 fill-amber-400' : 'text-neutral-600'
                          }`}
                        />
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <label className="text-xs text-neutral-400 block mb-1.5 font-medium">Review Content *</label>
                  <textarea
                    required
                    rows={4}
                    placeholder="Write your review here..."
                    value={reviewContent}
                    onChange={(e) => setReviewContent(e.target.value)}
                    className="w-full px-4 py-2.5 rounded-xl bg-white/5 border border-white/10 text-white text-xs focus:outline-none focus:border-sky-500 transition-colors resize-none"
                  />
                </div>

                <div>
                  <label className="text-xs text-neutral-400 block mb-1.5 font-medium">Product / Setup Image (Optional)</label>
                  <input
                    type="file"
                    accept="image/*"
                    onChange={(e) => {
                      if (e.target.files && e.target.files[0]) {
                        setReviewImage(e.target.files[0]);
                      }
                    }}
                    className="hidden"
                    id="review-image-file"
                  />
                  <button
                    type="button"
                    onClick={() => document.getElementById('review-image-file')?.click()}
                    className="w-full py-2.5 rounded-xl bg-white/5 border border-white/10 hover:border-white/20 text-neutral-300 hover:text-white transition-all text-xs font-semibold flex items-center justify-center gap-1.5"
                  >
                    <Upload className="w-3.5 h-3.5" />
                    {reviewImage ? reviewImage.name : 'Upload Image'}
                  </button>
                  {reviewImage && (
                    <div className="mt-3 relative rounded-xl overflow-hidden border border-white/10 bg-white/5 p-1">
                      <img
                        src={URL.createObjectURL(reviewImage)}
                        alt="Preview"
                        className="w-full max-h-32 object-cover rounded-lg"
                      />
                      <button
                        type="button"
                        onClick={() => setReviewImage(null)}
                        className="absolute top-2 right-2 p-1 rounded-full bg-black/75 text-white hover:bg-neutral-800 transition-colors"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  )}
                </div>

                {submittingReview && reviewUploadProgress > 0 && (
                  <div className="w-full bg-white/5 h-1 rounded-full overflow-hidden">
                    <div
                      className="bg-sky-500 h-full transition-all duration-300"
                      style={{ width: `${reviewUploadProgress}%` }}
                    />
                  </div>
                )}

                <button
                  type="submit"
                  disabled={submittingReview}
                  className="w-full py-3 rounded-xl bg-white text-black font-semibold hover:bg-neutral-200 transition-all text-xs flex items-center justify-center gap-1.5 disabled:opacity-50"
                >
                  {submittingReview ? (
                    <>
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      Submitting...
                    </>
                  ) : (
                    'Submit Review'
                  )}
                </button>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Lightbox modal for review attachment image zoom */}
      <AnimatePresence>
        {selectedReviewZoomImage && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setSelectedReviewZoomImage(null)}
            className="fixed inset-0 z-50 bg-black/90 flex items-center justify-center p-4 cursor-zoom-out"
          >
            <button
              onClick={() => setSelectedReviewZoomImage(null)}
              className="absolute top-4 right-4 p-2 rounded-full bg-white/10 text-white hover:bg-white/20 transition-all"
            >
              <X className="w-5 h-5" />
            </button>
            <motion.img
              initial={{ scale: 0.9 }}
              animate={{ scale: 1 }}
              exit={{ scale: 0.9 }}
              src={selectedReviewZoomImage}
              alt="Review Attachment Zoomed"
              className="max-w-full max-h-[90vh] object-contain rounded-lg border border-white/10 shadow-2xl"
              onClick={(e) => e.stopPropagation()}
            />
          </motion.div>
        )}
      </AnimatePresence>

      {/* ── iPhone Web App & Add to Home Screen Tutorial Guide Modal ── */}
      <AnimatePresence>
        {isIphoneGuideOpen && iphoneGuideFile && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setIsIphoneGuideOpen(false)}
              className="absolute inset-0 bg-black/85 backdrop-blur-md"
            />
            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 20 }}
              transition={{ duration: 0.2 }}
              className="relative w-full max-w-xl bg-neutral-900 border border-white/10 rounded-2xl p-6 md:p-8 shadow-2xl space-y-6 overflow-y-auto max-h-[90vh]"
              onClick={(e) => e.stopPropagation()}
            >
              <button
                onClick={() => setIsIphoneGuideOpen(false)}
                className="absolute top-4 right-4 p-2 rounded-xl bg-white/5 text-neutral-400 hover:text-white transition-all"
              >
                <X className="w-4 h-4" />
              </button>

              {/* Modal Header */}
              <div className="flex items-center gap-3.5 border-b border-white/5 pb-4">
                <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-indigo-500 to-blue-600 flex items-center justify-center shadow-lg shadow-indigo-500/25 flex-shrink-0">
                  <Smartphone className="w-6 h-6 text-white" />
                </div>
                <div>
                  <h3 className="text-lg font-bold text-white flex items-center gap-2">
                    iPhone Web App Access
                  </h3>
                  <p className="text-xs text-neutral-400 mt-0.5">
                    Add Lightinmotion directly to your iPhone Home Screen for a native app experience!
                  </p>
                </div>
              </div>

              {/* Action Button Card */}
              <div className="bg-indigo-500/10 border border-indigo-500/20 rounded-2xl p-5 text-center space-y-3">
                <p className="text-xs text-indigo-300 font-medium">
                  Tap below to open the official iPhone Web App:
                </p>
                <a
                  href={iphoneGuideFile.externalUrl || iphoneGuideFile.storagePath || iphoneGuideFile.originalName || '#'}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center justify-center gap-2.5 w-full py-3.5 px-6 rounded-xl bg-gradient-to-r from-indigo-500 to-blue-600 hover:from-indigo-600 hover:to-blue-700 text-white font-semibold text-sm transition-all duration-200 shadow-lg shadow-indigo-500/25 hover:scale-[1.01] active:scale-[0.99]"
                >
                  <ExternalLink className="w-4 h-4" />
                  Open iPhone Web App
                </a>
              </div>

              {/* Tutorial Step-by-Step Guide */}
              <div className="space-y-4 pt-2">
                <h4 className="text-xs font-bold uppercase tracking-wider text-neutral-400 flex items-center gap-2">
                  <Zap className="w-3.5 h-3.5 text-amber-400" />
                  How to Add to iPhone Home Screen
                </h4>

                <div className="grid gap-3">
                  {/* Step 1 */}
                  <div className="flex items-start gap-3.5 p-4 rounded-xl bg-white/[0.03] border border-white/5">
                    <div className="w-7 h-7 rounded-full bg-white/10 text-white text-xs font-bold flex items-center justify-center flex-shrink-0 mt-0.5">
                      1
                    </div>
                    <div>
                      <h5 className="text-xs font-semibold text-white">Open Link in Safari</h5>
                      <p className="text-xs text-neutral-400 mt-0.5 leading-relaxed">
                        Tap the blue <strong className="text-white">"Open iPhone Web App"</strong> button above to launch the web app in Safari on your iPhone.
                      </p>
                    </div>
                  </div>

                  {/* Step 2 */}
                  <div className="flex items-start gap-3.5 p-4 rounded-xl bg-white/[0.03] border border-white/5">
                    <div className="w-7 h-7 rounded-full bg-white/10 text-white text-xs font-bold flex items-center justify-center flex-shrink-0 mt-0.5">
                      2
                    </div>
                    <div>
                      <h5 className="text-xs font-semibold text-white">Tap the Share Button</h5>
                      <p className="text-xs text-neutral-400 mt-0.5 leading-relaxed">
                        At the bottom of Safari, tap the <strong className="text-white font-mono">Share</strong> button (the square icon with an arrow pointing up <span className="inline-block px-1.5 py-0.5 rounded bg-white/10 text-white font-sans text-[10px]">⎋ / [↑]</span>).
                      </p>
                    </div>
                  </div>

                  {/* Step 3 */}
                  <div className="flex items-start gap-3.5 p-4 rounded-xl bg-white/[0.03] border border-white/5">
                    <div className="w-7 h-7 rounded-full bg-white/10 text-white text-xs font-bold flex items-center justify-center flex-shrink-0 mt-0.5">
                      3
                    </div>
                    <div>
                      <h5 className="text-xs font-semibold text-white">Select "Add to Home Screen"</h5>
                      <p className="text-xs text-neutral-400 mt-0.5 leading-relaxed">
                        Scroll down the share options list and tap <strong className="text-white">"Add to Home Screen"</strong> (with the <span className="inline-block px-1.5 py-0.5 rounded bg-white/10 text-white font-sans text-[10px]">[+]</span> plus icon).
                      </p>
                    </div>
                  </div>

                  {/* Step 4 */}
                  <div className="flex items-start gap-3.5 p-4 rounded-xl bg-white/[0.03] border border-white/5">
                    <div className="w-7 h-7 rounded-full bg-emerald-500/20 text-emerald-400 text-xs font-bold flex items-center justify-center flex-shrink-0 mt-0.5">
                      4
                    </div>
                    <div>
                      <h5 className="text-xs font-semibold text-emerald-400">Tap "Add" & Launch</h5>
                      <p className="text-xs text-neutral-400 mt-0.5 leading-relaxed">
                        Tap <strong className="text-white">"Add"</strong> in the top-right corner. The Lightinmotion app icon will now appear on your iPhone Home Screen, ready to launch like a native app!
                      </p>
                    </div>
                  </div>
                </div>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}

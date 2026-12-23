import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, Cpu, Download, Info, Lock, LogOut, ShieldCheck, Usb, Zap } from 'lucide-react';
import { API_BASE } from '../lib/api';

interface FirmwareOption {
  id: string;
  label: string;
  version: string;
  board: string;
  chipFamily: string;
  offset: number;
  manifestUrl: string;
  downloadUrl: string;
  sizeLabel?: string;
}

const FW_TOKEN_STORAGE_KEY = 'lim_fw_token';

function detectChipFromName(name = ''): { chipFamily: string; board: string } {
  const s = name.toLowerCase();
  if (/esp32[-_]?s3|\bs3\b/.test(s)) return { chipFamily: 'ESP32-S3', board: 'ESP32-S3' };
  if (/esp32[-_]?s2|\bs2\b/.test(s)) return { chipFamily: 'ESP32-S2', board: 'ESP32-S2' };
  if (/esp32[-_]?c6|\bc6\b/.test(s)) return { chipFamily: 'ESP32-C6', board: 'ESP32-C6' };
  if (/esp32[-_]?c3|\bc3\b/.test(s)) return { chipFamily: 'ESP32-C3', board: 'ESP32-C3 Mini (160 LEDs · GPIO 2)' };
  if (/esp32/.test(s)) return { chipFamily: 'ESP32', board: 'ESP32' };
  return { chipFamily: 'ESP32-C3', board: 'ESP32-C3 Mini (160 LEDs · GPIO 2)' };
}

function buildBuiltinFirmware(token: string): FirmwareOption {
  const q = encodeURIComponent(token);
  return {
    id: 'builtin-1-0-4',
    label: '1.0.4-LIM — ESP32-C3 Mini (160 LEDs · GPIO 2) (Latest)',
    version: '1.0.4-LIM',
    board: 'ESP32-C3 Mini (160 LEDs · GPIO 2)',
    chipFamily: 'ESP32-C3',
    offset: 0,
    manifestUrl: `${API_BASE}/api/firmware/builtin/manifest.json?fwToken=${q}`,
    downloadUrl: `${API_BASE}/api/firmware/builtin/bin?fwToken=${q}`,
    sizeLabel: '906.3 KB',
  };
}

function GlowingEyes({ pupilOffset }: { pupilOffset: { x: number; y: number } }) {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 flex items-center justify-center overflow-hidden select-none"
    >
      <div className="relative w-full max-w-[980px] flex items-center justify-between px-2 sm:px-6">
        {/* Left Eye */}
        <svg
          viewBox="0 0 260 130"
          className="w-40 sm:w-64 md:w-72 h-auto -ml-8 sm:-ml-4 opacity-90 drop-shadow-[0_0_28px_rgba(34,197,94,0.22)]"
        >
          <defs>
            <radialGradient id="scleraLeft" cx="55%" cy="50%" r="60%">
              <stop offset="0%" stopColor="#1b4d38" />
              <stop offset="65%" stopColor="#0e2c1f" />
              <stop offset="100%" stopColor="#040d09" />
            </radialGradient>
            <radialGradient id="irisLeft" cx="45%" cy="45%" r="55%">
              <stop offset="0%" stopColor="#d4c23a" />
              <stop offset="70%" stopColor="#9d9122" />
              <stop offset="100%" stopColor="#585412" />
            </radialGradient>
            <clipPath id="eyeClipLeft">
              <path d="M 10 92 Q 115 8, 248 68 Q 140 125, 10 92 Z" />
            </clipPath>
          </defs>
          <g clipPath="url(#eyeClipLeft)">
            <rect x="0" y="0" width="260" height="130" fill="url(#scleraLeft)" />
            <g transform={`translate(${pupilOffset.x}, ${pupilOffset.y})`}>
              <circle cx="148" cy="68" r="46" fill="url(#irisLeft)" />
              <ellipse cx="148" cy="68" rx="18" ry="34" fill="#050505" />
              <circle cx="138" cy="54" r="5" fill="#ffffff" fillOpacity="0.45" />
            </g>
          </g>
          <path
            d="M 10 92 Q 115 8, 248 68 Q 140 125, 10 92 Z"
            fill="none"
            stroke="#2a6b4e"
            strokeOpacity="0.45"
            strokeWidth="2"
          />
        </svg>

        {/* Right Eye */}
        <svg
          viewBox="0 0 260 130"
          className="w-40 sm:w-64 md:w-72 h-auto -mr-8 sm:-mr-4 opacity-90 drop-shadow-[0_0_28px_rgba(34,197,94,0.22)]"
        >
          <defs>
            <radialGradient id="scleraRight" cx="45%" cy="50%" r="60%">
              <stop offset="0%" stopColor="#1b4d38" />
              <stop offset="65%" stopColor="#0e2c1f" />
              <stop offset="100%" stopColor="#040d09" />
            </radialGradient>
            <radialGradient id="irisRight" cx="55%" cy="45%" r="55%">
              <stop offset="0%" stopColor="#d4c23a" />
              <stop offset="70%" stopColor="#9d9122" />
              <stop offset="100%" stopColor="#585412" />
            </radialGradient>
            <clipPath id="eyeClipRight">
              <path d="M 250 92 Q 145 8, 12 68 Q 120 125, 250 92 Z" />
            </clipPath>
          </defs>
          <g clipPath="url(#eyeClipRight)">
            <rect x="0" y="0" width="260" height="130" fill="url(#scleraRight)" />
            <g transform={`translate(${pupilOffset.x}, ${pupilOffset.y})`}>
              <circle cx="112" cy="68" r="46" fill="url(#irisRight)" />
              <ellipse cx="112" cy="68" rx="18" ry="34" fill="#050505" />
              <circle cx="102" cy="54" r="5" fill="#ffffff" fillOpacity="0.45" />
            </g>
          </g>
          <path
            d="M 250 92 Q 145 8, 12 68 Q 120 125, 250 92 Z"
            fill="none"
            stroke="#2a6b4e"
            strokeOpacity="0.45"
            strokeWidth="2"
          />
        </svg>
      </div>
    </div>
  );
}

export default function Firmware() {
  const [fwToken, setFwToken] = useState<string>(() => {
    try {
      return sessionStorage.getItem(FW_TOKEN_STORAGE_KEY) || '';
    } catch {
      return '';
    }
  });
  const [passwordInput, setPasswordInput] = useState('');
  const [verifying, setVerifying] = useState(false);
  const [authError, setAuthError] = useState('');
  const [pupilOffset, setPupilOffset] = useState({ x: 0, y: 0 });

  const [mode, setMode] = useState<'basic' | 'advanced'>('basic');
  const [targetChip, setTargetChip] = useState<'auto' | 'ESP32-C3' | 'ESP32-S3' | 'ESP32'>('auto');
  const [options, setOptions] = useState<FirmwareOption[]>([]);
  const [selectedId, setSelectedId] = useState<string>('');
  const [loadingList, setLoadingList] = useState(false);

  useEffect(() => {
    const handleMove = (e: MouseEvent) => {
      const nx = (e.clientX / window.innerWidth - 0.5) * 14;
      const ny = (e.clientY / window.innerHeight - 0.5) * 8;
      setPupilOffset({ x: nx, y: ny });
    };
    window.addEventListener('mousemove', handleMove);
    return () => window.removeEventListener('mousemove', handleMove);
  }, []);

  const lockFirmware = (message = '') => {
    setFwToken('');
    setOptions([]);
    setSelectedId('');
    setAuthError(message);
    try {
      sessionStorage.removeItem(FW_TOKEN_STORAGE_KEY);
    } catch {}
  };

  useEffect(() => {
    if (!fwToken) return;
    let cancelled = false;
    setLoadingList(true);

    const builtin = buildBuiltinFirmware(fwToken);

    fetch(`${API_BASE}/api/firmware/list?fwToken=${encodeURIComponent(fwToken)}`)
      .then(async (res) => {
        if (res.status === 401) {
          throw new Error('UNAUTHORIZED');
        }
        return res.ok ? res.json() : [];
      })
      .then((files: any[]) => {
        if (cancelled) return;
        const q = encodeURIComponent(fwToken);
        const remoteFirmwares: FirmwareOption[] = (Array.isArray(files) ? files : [])
          .filter((f) => f.deviceType === 'firmware')
          .map((f) => {
            const rawName = f.name || f.originalName || 'Custom Firmware';
            const detected = detectChipFromName(`${f.name || ''} ${f.originalName || ''}`);
            return {
              id: String(f.id),
              label: `${rawName} — ${detected.chipFamily}`,
              version: rawName,
              board: detected.board,
              chipFamily: detected.chipFamily,
              offset: 0,
              manifestUrl: `${API_BASE}/api/firmware/manifest/${encodeURIComponent(f.id)}.json?fwToken=${q}`,
              downloadUrl: `${API_BASE}/api/download/${encodeURIComponent(f.id)}?fwToken=${q}`,
              sizeLabel: f.sizeFormatted || undefined,
            };
          });

        const merged = [...remoteFirmwares, builtin];
        setOptions(merged);
        setSelectedId(merged[0].id);
      })
      .catch((err) => {
        if (cancelled) return;
        if (err?.message === 'UNAUTHORIZED') {
          lockFirmware('Session expired. Please enter the password again.');
          return;
        }
        setOptions([builtin]);
        setSelectedId(builtin.id);
      })
      .finally(() => {
        if (!cancelled) setLoadingList(false);
      });

    return () => {
      cancelled = true;
    };
  }, [fwToken]);

  const handleUnlock = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!passwordInput.trim()) {
      setAuthError('Please enter the firmware password.');
      return;
    }

    setVerifying(true);
    setAuthError('');
    try {
      const res = await fetch(`${API_BASE}/api/firmware/verify`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password: passwordInput.trim() }),
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.token) {
        setAuthError(data.error || 'Incorrect password. Access denied.');
        return;
      }

      try {
        sessionStorage.setItem(FW_TOKEN_STORAGE_KEY, data.token);
      } catch {}
      setPasswordInput('');
      setFwToken(data.token);
    } catch {
      setAuthError('Unable to reach server. Please try again.');
    } finally {
      setVerifying(false);
    }
  };

  const selected = options.find((o) => o.id === selectedId) || options[0];
  const effectiveChip = targetChip === 'auto' ? (selected?.chipFamily || 'ESP32-C3') : targetChip;
  const effectiveManifestUrl = selected
    ? targetChip === 'auto'
      ? selected.manifestUrl
      : `${selected.manifestUrl}&chip=${encodeURIComponent(targetChip)}`
    : '';

  return (
    <div className="min-h-screen bg-black text-white flex flex-col items-center justify-center px-4 py-12 relative overflow-hidden">
      {/* Glowing Eyes Background */}
      <GlowingEyes pupilOffset={pupilOffset} />

      <div className={`w-full ${fwToken ? 'max-w-xl' : 'max-w-md'} relative z-10`}>
        <div className="flex items-center justify-between mb-5 px-1">
          <Link
            to="/"
            className="inline-flex items-center gap-2 text-xs sm:text-sm text-neutral-400 hover:text-white transition-colors"
          >
            <ArrowLeft className="w-4 h-4" />
            Back to Lightinmotion
          </Link>
          {fwToken && (
            <button
              type="button"
              onClick={() => lockFirmware()}
              className="inline-flex items-center gap-1.5 text-xs text-neutral-400 hover:text-red-400 transition-colors cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              Lock
            </button>
          )}
        </div>

        <div className="rounded-3xl border border-white/15 bg-[#050505]/90 backdrop-blur-md p-8 md:p-10 text-center shadow-[0_0_60px_rgba(0,0,0,0.95)]">
          {!fwToken ? (
            /* ── Password Gate (Minimal Dark + Glowing Eyes Theme) ── */
            <form onSubmit={handleUnlock} className="space-y-6">
              <div className="space-y-1.5">
                <h1 className="text-3xl font-bold tracking-tight text-white">
                  Firmware
                </h1>
                <p className="text-xs text-neutral-500">
                  Enter authorized password to continue
                </p>
              </div>

              {authError && (
                <div className="rounded-xl border border-red-500/30 bg-red-500/10 px-3.5 py-2.5 text-xs text-red-300">
                  {authError}
                </div>
              )}

              <div className="text-left space-y-2 pt-2">
                <label className="text-xs text-neutral-400 flex items-center gap-1.5">
                  <Lock className="w-3 h-3" />
                  Password
                </label>
                <input
                  type="password"
                  value={passwordInput}
                  onChange={(e) => setPasswordInput(e.target.value)}
                  placeholder="••••••••••"
                  autoFocus
                  className="w-full bg-transparent border-b border-white/25 focus:border-white py-2.5 text-sm text-white tracking-widest outline-none transition-colors placeholder:text-neutral-700"
                />
              </div>

              <div className="pt-2">
                <button
                  type="submit"
                  disabled={verifying}
                  className="w-full py-2.5 px-6 rounded-full border border-white/40 bg-transparent text-white font-semibold text-sm hover:bg-white hover:text-black transition-all duration-200 disabled:opacity-50 cursor-pointer"
                >
                  {verifying ? 'Verifying...' : 'Unlock'}
                </button>
              </div>
            </form>
          ) : (
            /* ── Unlocked Firmware Installer ── */
            <>
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/[0.04] border border-white/15 text-neutral-300 text-xs font-medium mb-4">
                <Cpu className="w-3.5 h-3.5 text-emerald-400" />
                ESP Web Tools Firmware Flasher
              </div>

              <h1 className="text-3xl font-bold tracking-tight text-white">
                Lightinmotion Web Installer
              </h1>
              <p className="mt-2 text-xs sm:text-sm text-neutral-400 max-w-md mx-auto">
                Flash official Lightinmotion firmware directly to your ESP32 / ESP32-C3 / ESP32-S3 controller from your browser.
              </p>

              {/* 3 Steps */}
              <div className="mt-6 text-left rounded-2xl border border-white/10 bg-black/70 p-5 text-xs sm:text-sm text-neutral-300 space-y-2">
                <div className="flex items-start gap-2.5">
                  <span className="text-emerald-400 font-semibold">1.</span>
                  <span>Plug your <strong>ESP32 controller</strong> into a USB port on your PC or Mac.</span>
                </div>
                <div className="flex items-start gap-2.5">
                  <span className="text-emerald-400 font-semibold">2.</span>
                  <span>Click <strong>Install</strong> below and select your <strong>USB / COM</strong> port.</span>
                </div>
                <div className="flex items-start gap-2.5">
                  <span className="text-emerald-400 font-semibold">3.</span>
                  <span>Wait for flashing to finish — your controller is ready!</span>
                </div>
              </div>

              {/* Basic / Advanced Switch */}
              <div className="mt-6 inline-flex rounded-full border border-white/15 bg-black p-1">
                <button
                  type="button"
                  onClick={() => setMode('basic')}
                  className={`px-4 py-1.5 rounded-full text-xs font-semibold transition-all cursor-pointer ${
                    mode === 'basic'
                      ? 'bg-white text-black'
                      : 'text-neutral-400 hover:text-white'
                  }`}
                >
                  Basic
                </button>
                <button
                  type="button"
                  onClick={() => setMode('advanced')}
                  className={`px-4 py-1.5 rounded-full text-xs font-semibold transition-all cursor-pointer ${
                    mode === 'advanced'
                      ? 'bg-white text-black'
                      : 'text-neutral-400 hover:text-white'
                  }`}
                >
                  Advanced
                </button>
              </div>

              {/* Target Chip Selector */}
              <div className="mt-4 flex flex-wrap items-center justify-center gap-1.5">
                {(['auto', 'ESP32-C3', 'ESP32-S3', 'ESP32'] as const).map((chip) => (
                  <button
                    key={chip}
                    type="button"
                    onClick={() => setTargetChip(chip)}
                    className={`px-3 py-1 rounded-full text-[11px] font-medium border transition-all cursor-pointer ${
                      targetChip === chip
                        ? 'border-white bg-white text-black'
                        : 'border-white/15 bg-black text-neutral-400 hover:text-white hover:border-white/30'
                    }`}
                  >
                    {chip === 'auto' ? 'Auto Chip' : chip}
                  </button>
                ))}
              </div>

              {/* Version Dropdown */}
              <div className="mt-4">
                <select
                  value={selectedId}
                  onChange={(e) => setSelectedId(e.target.value)}
                  disabled={loadingList || options.length === 0}
                  className="w-full rounded-full border border-white/20 bg-black px-5 py-3 text-xs sm:text-sm text-white outline-none focus:border-white disabled:opacity-50"
                >
                  {options.map((opt) => (
                    <option key={opt.id} value={opt.id}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>

              {selected && targetChip !== 'auto' && selected.chipFamily !== targetChip && (
                <p className="mt-2.5 text-[11px] text-amber-300/90">
                  Selected file is labeled <strong>{selected.chipFamily}</strong> — make sure this <code>.bin</code> is compiled for <strong>{targetChip}</strong> so it boots properly.
                </p>
              )}

              {/* Advanced Metadata */}
              {mode === 'advanced' && selected && (
                <div className="mt-4 rounded-2xl border border-white/15 bg-black/70 p-4 text-left text-xs text-neutral-300 space-y-1.5">
                  <div><strong>Version:</strong> {selected.version}</div>
                  <div><strong>Board:</strong> {selected.board}</div>
                  <div><strong>Chip Family:</strong> {effectiveChip}</div>
                  <div><strong>Flash Offset:</strong> 0x{selected.offset.toString(16)}</div>
                  {selected.sizeLabel && <div><strong>File Size:</strong> {selected.sizeLabel}</div>}
                  <div className="pt-1">
                    <a
                      href={selected.downloadUrl}
                      download
                      className="inline-flex items-center gap-1.5 text-emerald-400 hover:underline"
                    >
                      <Download className="w-3.5 h-3.5" />
                      Download raw .bin file
                    </a>
                  </div>
                </div>
              )}

              {/* ESP Web Tools Install Button */}
              {selected && (
                <div className="mt-7 flex justify-center">
                  {React.createElement(
                    'esp-web-install-button',
                    { key: effectiveManifestUrl, manifest: effectiveManifestUrl },
                    <button
                      slot="activate"
                      type="button"
                      className="inline-flex items-center gap-2 px-10 py-3 rounded-full border border-white/40 bg-transparent text-white font-semibold text-sm hover:bg-white hover:text-black transition-all duration-200 cursor-pointer"
                    >
                      <Zap className="w-4 h-4" />
                      Install Firmware
                    </button>,
                    <div
                      slot="unsupported"
                      className="rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-xs text-red-300 max-w-md"
                    >
                      Web Serial is not supported in this browser. Please open this page in{' '}
                      <strong>Google Chrome</strong>, <strong>Microsoft Edge</strong>, or <strong>Opera</strong> on desktop.
                    </div>,
                    <div
                      slot="not-allowed"
                      className="rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-xs text-red-300 max-w-md"
                    >
                      Web Serial requires HTTPS or localhost.
                    </div>
                  )}
                </div>
              )}

              <div className="mt-6 flex items-center justify-center gap-4 text-xs text-neutral-500 flex-wrap">
                <span className="inline-flex items-center gap-1">
                  <Usb className="w-3.5 h-3.5" /> Close desktop app before flashing
                </span>
                <span className="inline-flex items-center gap-1">
                  <ShieldCheck className="w-3.5 h-3.5" /> Official Lightinmotion Firmware
                </span>
                <span className="inline-flex items-center gap-1">
                  <Info className="w-3.5 h-3.5" /> Powered by ESP Web Tools
                </span>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

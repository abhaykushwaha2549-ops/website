import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, Cpu, Download, Info, ShieldCheck, Usb, Zap } from 'lucide-react';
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

const BUILTIN_FIRMWARES: FirmwareOption[] = [
  {
    id: 'builtin-1-0-4',
    label: '1.0.4-LIM — ESP32-C3 Mini (160 LEDs · GPIO 2) (Latest)',
    version: '1.0.4-LIM',
    board: 'ESP32-C3 Mini (160 LEDs · GPIO 2)',
    chipFamily: 'ESP32-C3',
    offset: 0,
    manifestUrl: '/firmware/manifest-1.0.4-LIM.json',
    downloadUrl: '/firmware/lightinmotion_esp32c3_mini_1.0.4-LIM.bin',
    sizeLabel: '906.3 KB',
  },
];

export default function Firmware() {
  const [mode, setMode] = useState<'basic' | 'advanced'>('basic');
  const [options, setOptions] = useState<FirmwareOption[]>(BUILTIN_FIRMWARES);
  const [selectedId, setSelectedId] = useState<string>(BUILTIN_FIRMWARES[0].id);

  useEffect(() => {
    fetch(`${API_BASE}/api/files`)
      .then((res) => (res.ok ? res.json() : []))
      .then((files: any[]) => {
        if (!Array.isArray(files)) return;
        const remoteFirmwares: FirmwareOption[] = files
          .filter((f) => f.deviceType === 'firmware')
          .map((f) => ({
            id: String(f.id),
            label: `${f.name || f.originalName} — ESP32-C3 Mini`,
            version: f.name || f.originalName || 'Custom Firmware',
            board: 'ESP32-C3 Mini (160 LEDs · GPIO 2)',
            chipFamily: 'ESP32-C3',
            offset: 0,
            manifestUrl: `${API_BASE}/api/firmware/manifest/${encodeURIComponent(f.id)}.json`,
            downloadUrl: `${API_BASE}/api/download/${encodeURIComponent(f.id)}`,
            sizeLabel: f.sizeFormatted || undefined,
          }));

        if (remoteFirmwares.length > 0) {
          const merged = [...remoteFirmwares, ...BUILTIN_FIRMWARES];
          setOptions(merged);
          setSelectedId(merged[0].id);
        }
      })
      .catch(() => {
        // Keep built-in 1.0.4-LIM firmware
      });
  }, []);

  const selected = options.find((o) => o.id === selectedId) || options[0];

  return (
    <div className="min-h-screen bg-black text-white flex flex-col items-center justify-center px-4 py-12 relative overflow-hidden">
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_top,rgba(56,189,248,0.14),transparent_55%)]" />

      <div className="w-full max-w-2xl relative z-10">
        <div className="flex items-center justify-between mb-6">
          <Link
            to="/"
            className="inline-flex items-center gap-2 text-sm text-neutral-400 hover:text-white transition-colors"
          >
            <ArrowLeft className="w-4 h-4" />
            Back to Lightinmotion
          </Link>
          <Link
            to="/admin"
            className="text-xs text-neutral-500 hover:text-sky-400 transition-colors"
          >
            Admin Upload
          </Link>
        </div>

        <div className="rounded-3xl border border-white/10 bg-neutral-950/90 backdrop-blur-xl p-8 md:p-10 text-center shadow-2xl">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-sky-500/10 border border-sky-500/20 text-sky-400 text-xs font-medium mb-4">
            <Cpu className="w-3.5 h-3.5" />
            ESP Web Tools Firmware Flasher
          </div>

          <h1 className="text-3xl md:text-4xl font-bold tracking-tight">
            Lightin<span className="text-sky-400">motion</span> Web Installer
          </h1>
          <p className="mt-2 text-sm text-neutral-400 max-w-lg mx-auto">
            Flash official Lightinmotion firmware directly to your ESP32-C3 controller from your browser in under 2 minutes.
          </p>

          {/* 3 Steps */}
          <div className="mt-6 text-left max-w-md mx-auto rounded-2xl border border-white/10 bg-white/[0.03] p-5 text-sm text-neutral-300 space-y-2">
            <div className="flex items-start gap-2.5">
              <span className="text-sky-400 font-semibold">1.</span>
              <span>Plug your <strong>ESP32-C3 Mini</strong> into a USB port on your PC or Mac.</span>
            </div>
            <div className="flex items-start gap-2.5">
              <span className="text-sky-400 font-semibold">2.</span>
              <span>Click <strong>Install</strong> below and select your <strong>USB / COM</strong> port.</span>
            </div>
            <div className="flex items-start gap-2.5">
              <span className="text-sky-400 font-semibold">3.</span>
              <span>Wait for flashing to finish — your controller is ready for Wi-Fi &amp; USB sync!</span>
            </div>
          </div>

          {/* Basic / Advanced Switch */}
          <div className="mt-6 inline-flex rounded-full border border-white/10 bg-black/60 p-1">
            <button
              type="button"
              onClick={() => setMode('basic')}
              className={`px-4 py-1.5 rounded-full text-xs font-semibold transition-all ${
                mode === 'basic'
                  ? 'bg-sky-500 text-black'
                  : 'text-neutral-400 hover:text-white'
              }`}
            >
              Basic
            </button>
            <button
              type="button"
              onClick={() => setMode('advanced')}
              className={`px-4 py-1.5 rounded-full text-xs font-semibold transition-all ${
                mode === 'advanced'
                  ? 'bg-sky-500 text-black'
                  : 'text-neutral-400 hover:text-white'
              }`}
            >
              Advanced
            </button>
          </div>

          {/* Version Dropdown */}
          <div className="mt-4 max-w-md mx-auto">
            <select
              value={selectedId}
              onChange={(e) => setSelectedId(e.target.value)}
              className="w-full rounded-xl border border-white/15 bg-black/80 px-4 py-3 text-sm text-white outline-none focus:border-sky-400"
            >
              {options.map((opt) => (
                <option key={opt.id} value={opt.id}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>

          {/* Advanced Metadata */}
          {mode === 'advanced' && selected && (
            <div className="mt-4 max-w-md mx-auto rounded-2xl border border-sky-500/20 bg-sky-500/5 p-4 text-left text-xs text-neutral-300 space-y-1.5">
              <div><strong>Version:</strong> {selected.version}</div>
              <div><strong>Board:</strong> {selected.board}</div>
              <div><strong>Chip Family:</strong> {selected.chipFamily}</div>
              <div><strong>Flash Offset:</strong> 0x{selected.offset.toString(16)}</div>
              {selected.sizeLabel && <div><strong>File Size:</strong> {selected.sizeLabel}</div>}
              <div className="pt-1">
                <a
                  href={selected.downloadUrl}
                  download
                  className="inline-flex items-center gap-1.5 text-sky-400 hover:underline"
                >
                  <Download className="w-3.5 h-3.5" />
                  Download raw .bin file
                </a>
              </div>
            </div>
          )}

          {/* ESP Web Tools Install Button */}
          <div className="mt-7 flex justify-center">
            {React.createElement(
              'esp-web-install-button',
              { manifest: selected.manifestUrl },
              <button
                slot="activate"
                type="button"
                className="inline-flex items-center gap-2 px-9 py-3.5 rounded-full bg-gradient-to-r from-sky-400 to-cyan-400 text-black font-bold text-sm hover:opacity-95 transition-opacity shadow-lg shadow-sky-500/25 cursor-pointer"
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

          <div className="mt-5 flex items-center justify-center gap-4 text-xs text-neutral-500 flex-wrap">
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
        </div>
      </div>
    </div>
  );
}

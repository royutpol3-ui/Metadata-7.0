import {
  ArrowUpRight,
  Check,
  Download,
  ExternalLink,
  HardDrive,
  Info,
  Layers,
  Monitor,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';

interface AlternativeTool {
  index: string;
  name: string;
  license: string;
  platforms: string;
  desc: string;
  href: string;
  websiteHref?: string;
}

const INSTALL_STEPS = [
  {
    step: '01',
    title: 'অ্যাপ ডাউনলোড ও ইনস্টল করুন',
    desc: 'উপরের Download বাটন থেকে Upscayl-এর অফিসিয়াল ওয়েবসাইট বা GitHub Releases-এ গিয়ে Windows (.exe), macOS (.dmg) বা Linux ফাইল নামিয়ে ইনস্টল করুন।',
  },
  {
    step: '02',
    title: 'ইমেজ বা ফোল্ডার সিলেক্ট করুন',
    desc: 'অ্যাপ খুলে একটি ছবি সিলেক্ট করুন, অথবা একসাথে অনেক ছবির জন্য Batch Upscayl অপশনটি চালু করুন।',
  },
  {
    step: '03',
    title: 'মডেল ও স্কেল সেট করুন',
    desc: 'ফটোর জন্য Real-ESRGAN / Remacri এবং ইলাস্ট্রেশন বা ভেক্টর রেন্ডারের জন্য Digital Art মডেল বেছে নিন। সাধারণত 4x স্কেল স্টক ছবির জন্য সেরা।',
  },
  {
    step: '04',
    title: 'SEO ও CSV তৈরি করুন',
    desc: 'আপস্কেল হওয়া হাই-রেজোলিউশন ছবিগুলো এখানে 01. AI Metadata & CSV বা 03. Offline SEO ট্যাবে এনে টাইটেল, কিওয়ার্ড ও XMP এম্বেড করুন।',
  },
];

const ALTERNATIVE_TOOLS: AlternativeTool[] = [
  {
    index: '01',
    name: 'chaiNNer',
    license: 'Free · Open Source (GPLv3)',
    platforms: 'Windows · macOS · Linux',
    desc: 'নোড-ভিত্তিক পাওয়ারফুল ডেস্কটপ টুল। বড় ব্যাচ প্রসেসিং, কাস্টম AI মডেল (PyTorch/ONNX/NCNN) এবং অটোমেটেড ইমেজ পাইপলাইনের জন্য উপযোগী।',
    href: 'https://github.com/chaiNNer-org/chaiNNer/releases',
    websiteHref: 'https://chainner.app/',
  },
  {
    index: '02',
    name: 'Real-ESRGAN (ncnn-vulkan)',
    license: 'Free · Open Source',
    platforms: 'Windows · macOS · Linux',
    desc: 'ইনস্টলেশন ছাড়াই চলা হালকা পোর্টেবল (CLI) ভার্সন। কম RAM বা পুরোনো পিসিতে দ্রুত Vulkan GPU আপস্কেলের জন্য ভালো বিকল্প।',
    href: 'https://github.com/xinntao/Real-ESRGAN-ncnn-vulkan/releases',
  },
];

export function UpscaleTab({ onRecordActivity }: { onRecordActivity?: () => void } = {}) {
  return (
    <div className="space-y-6 animate-fade-in">
      {/* Header Intro */}
      <section className="surface-card rounded-2xl p-6 sm:p-8">
        <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-6">
          <div className="max-w-2xl space-y-2.5">
            <p className="text-[11.5px] font-semibold tracking-[0.1em] uppercase text-ink-muted">
              Desktop AI Upscaler · Free &amp; Open Source
            </p>
            <h1 className="font-sans font-extrabold tracking-tight text-ink leading-[1.16] text-[clamp(1.65rem,3vw,2.3rem)]">
              কম্পিউটারে ইনস্টল করে ফ্রিতে AI আপস্কেল করুন
            </h1>
            <p className="text-sm text-ink-muted leading-relaxed">
              যেকোনো ছোট বা লো-রেজোলিউশন ছবি কোনো সাবস্ক্রিপশন বা ইন্টারনেট আপলোড ছাড়াই সরাসরি আপনার নিজের কম্পিউটারে 4x পর্যন্ত পরিষ্কার ও হাই-রেজোলিউশনে আপস্কেল করুন।
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0 text-xs text-ink-secondary">
            <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-line bg-surface-subtle">
              <Monitor className="w-3.5 h-3.5 text-ink-secondary" aria-hidden="true" />
              Windows · macOS · Linux
            </span>
            <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300">
              <ShieldCheck className="w-3.5 h-3.5" aria-hidden="true" />
              100% Free &amp; Offline
            </span>
          </div>
        </div>
      </section>

      {/* Primary Recommended Desktop App: Upscayl */}
      <section className="cosmic-dropzone rounded-2xl p-6 sm:p-8">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
          <div className="lg:col-span-7 space-y-4">
            <div className="flex items-center gap-3">
              <div className="cosmic-icon-glow w-11 h-11 rounded-lg text-ink-secondary flex items-center justify-center shrink-0">
                <Sparkles className="w-5 h-5" aria-hidden="true" />
              </div>
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-[0.1em] text-ink-muted">
                  সবচেয়ে সহজ ও রেকমেন্ডেড
                </p>
                <h2 className="text-xl sm:text-2xl font-bold tracking-tight text-ink">
                  Upscayl Desktop
                </h2>
              </div>
            </div>

            <p className="text-sm text-ink-secondary leading-relaxed">
              স্টক কন্ট্রিবিউটরদের জন্য সবচেয়ে জনপ্রিয় ফ্রি ওপেন-সোর্স AI আপস্কেলার। ইনস্টল করলেই কোনো লগইন বা ক্রেডিট লিমিট ছাড়া আনলিমিটেড ছবি 4x ও ডাবল আপস্কেল করতে পারবেন।
            </p>

            <ul className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-2.5 text-[13px] text-ink-secondary">
              {[
                'সম্পূর্ণ ফ্রি ও ওপেন সোর্স (FOSS)',
                'অফলাইনে আপনার পিসির GPU দিয়ে চলে',
                'একসাথে পুরো ফোল্ডার Batch Upscale',
                'ফটো ও Digital Art আলাদা AI মডেল',
                'JPG, PNG ও WebP সাপোর্ট',
                'Windows 10/11, macOS 12+, Linux',
              ].map((item) => (
                <li key={item} className="flex items-start gap-2">
                  <Check
                    className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5"
                    aria-hidden="true"
                  />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </div>

          <div className="lg:col-span-5 flex flex-col gap-3 lg:pl-6 lg:border-l border-line">
            <a
              href="https://upscayl.org/"
              target="_blank"
              rel="noopener noreferrer"
              onClick={() => onRecordActivity?.()}
              className="cosmic-cta w-full inline-flex items-center justify-center gap-2 h-12 px-5 rounded-xl text-white text-sm font-semibold transition-all"
            >
              <Download className="w-4 h-4" aria-hidden="true" />
              <span>Upscayl ডাউনলোড করুন (Official)</span>
              <ArrowUpRight className="w-4 h-4" aria-hidden="true" />
            </a>

            <a
              href="https://github.com/upscayl/upscayl/releases"
              target="_blank"
              rel="noopener noreferrer"
              onClick={() => onRecordActivity?.()}
              className="w-full inline-flex items-center justify-center gap-2 h-11 px-5 rounded-xl border border-line-strong bg-surface hover:bg-surface-subtle text-ink text-xs font-semibold transition-colors"
            >
              <ExternalLink className="w-3.5 h-3.5 text-ink-muted" aria-hidden="true" />
              <span>GitHub Releases (.exe / .dmg / .AppImage)</span>
            </a>

            <div className="rounded-xl border border-line bg-surface-subtle p-3.5 text-xs text-ink-muted space-y-1.5 leading-relaxed">
              <div className="flex items-center gap-1.5 font-semibold text-ink">
                <HardDrive className="w-3.5 h-3.5 text-accent-text" aria-hidden="true" />
                সিস্টেম প্রয়োজনীয়তা
              </div>
              <p>
                64-bit Windows 10/11, macOS 12+ অথবা Linux এবং Vulkan-সাপোর্টেড গ্রাফিক্স কার্ড (GPU) থাকলে সবচেয়ে দ্রুত আপস্কেল হবে।
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Hairline-divided 4-step guide */}
      <section className="surface-card rounded-2xl p-6 sm:p-8">
        <div className="flex items-center gap-2 mb-4">
          <Layers className="w-4 h-4 text-indigo-600 dark:text-indigo-400" aria-hidden="true" />
          <h2 className="text-base font-bold text-ink">ব্যবহারের নিয়ম (৪টি সহজ ধাপ)</h2>
        </div>

        <div className="divide-y divide-line border-t border-b border-line">
          {INSTALL_STEPS.map((item) => (
            <div
              key={item.step}
              className="py-4 flex flex-col sm:flex-row sm:items-baseline gap-1 sm:gap-6"
            >
              <span className="text-xs font-mono tabular-nums font-semibold text-indigo-700 dark:text-indigo-400 shrink-0">
                {item.step}.
              </span>
              <h3 className="text-sm font-semibold text-ink sm:w-56 shrink-0">
                {item.title}
              </h3>
              <p className="text-sm text-ink-muted leading-relaxed">{item.desc}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Alternative Free Desktop Apps */}
      <section className="surface-card rounded-2xl p-6 sm:p-8">
        <h2 className="text-base font-bold text-ink">
          অন্যান্য ফ্রি ডেস্কটপ বিকল্প
        </h2>
        <p className="text-xs text-ink-muted mt-1">
          আপনার পিসি কনফিগারেশন বা অ্যাডভান্সড ব্যাচ কাজের প্রয়োজন হলে নিচের ফ্রি ওপেন-সোর্স টুলগুলোও ব্যবহার করতে পারেন।
        </p>

        <div className="mt-5 divide-y divide-line border-t border-b border-line">
          {ALTERNATIVE_TOOLS.map((tool) => (
            <div
              key={tool.name}
              className="py-4 flex flex-col md:flex-row md:items-center justify-between gap-4"
            >
              <div className="space-y-1 max-w-2xl">
                <div className="flex flex-wrap items-baseline gap-2.5">
                  <span className="text-xs font-mono tabular-nums text-sky-700 dark:text-sky-400">
                    {tool.index}.
                  </span>
                  <h3 className="text-sm font-bold text-ink">{tool.name}</h3>
                  <span className="text-[11px] text-ink-muted">
                    {tool.license} · {tool.platforms}
                  </span>
                </div>
                <p className="text-xs sm:text-[13px] text-ink-muted leading-relaxed sm:pl-7">
                  {tool.desc}
                </p>
              </div>

              <div className="flex items-center gap-2 shrink-0 sm:pl-7 md:pl-0">
                {tool.websiteHref && (
                  <a
                    href={tool.websiteHref}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-lg border border-line bg-surface-subtle hover:bg-surface-hover text-xs font-medium text-ink transition-colors whitespace-nowrap"
                  >
                    <span>Website</span>
                    <ArrowUpRight className="w-3.5 h-3.5 text-ink-muted" aria-hidden="true" />
                  </a>
                )}
                <a
                  href={tool.href}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={() => onRecordActivity?.()}
                  className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-lg border border-line-strong bg-surface hover:bg-surface-subtle text-xs font-semibold text-sky-700 dark:text-sky-300 transition-colors whitespace-nowrap"
                >
                  <Download className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Releases</span>
                </a>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Stock Contributor Quality Note */}
      <div className="rounded-xl border border-line bg-surface-subtle px-4 py-3.5 flex items-start gap-3 text-xs text-ink-muted leading-relaxed">
        <Info className="w-4 h-4 text-accent-text shrink-0 mt-0.5" aria-hidden="true" />
        <p>
          <strong className="text-ink font-semibold">স্টক আপলোড টিপস:</strong>{' '}
          Adobe Stock ও Shutterstock-এ সাধারণত ন্যূনতম 4MP (যেমন 2000×2000 px বা বড়) রেজোলিউশন লাগে। আপস্কেল করার পর 100% জুমে নয়েজ বা আর্টিফ্যাক্ট আছে কি না চেক করে নিন। ডাউনলোড বাটনগুলো সরাসরি অফিসিয়াল ওয়েবসাইট/GitHub-এ নিয়ে যাবে।
        </p>
      </div>
    </div>
  );
}

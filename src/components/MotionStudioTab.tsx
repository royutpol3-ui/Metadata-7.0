import {
  AlertTriangle,
  ChevronDown,
  ChevronUp,
  Code2,
  Copy,
  Crown,
  Download,
  Eye,
  EyeOff,
  Film,
  FlipHorizontal2,
  FlipVertical2,
  Image as ImageIcon,
  KeyRound,
  Layers,
  Loader2,
  Lock,
  Palette,
  Pause,
  Play,
  RefreshCw,
  RotateCcw,
  Save,
  ShieldCheck,
  SkipBack,
  SkipForward,
  SlidersHorizontal,
  Sparkles,
  Square,
  Trash2,
  Type,
  Upload,
  X,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { getUserGeminiApiKeys, QuotaExceededError, type QuotaUpdate } from '../services/aiService';
import {
  exportMotionStillPng,
  exportMotionVideo,
  generateMotionScene,
  loadMotionDrafts,
  loadMotionFingerprints,
  loadRecentVectorSignatures,
  MotionApiError,
  saveMotionDrafts,
  saveMotionFingerprint,
  saveRecentVectorSignature,
  slugifyMotionTitle,
  supportsWebCodecsH264,
} from '../services/motionService';
import { downloadBlob } from '../utils/jpegMetadata';
import { analyzeImageVisuals } from '../utils/localFallback';
import {
  diversifyVectorScene,
  getVectorSceneLayers,
  getVectorSceneSignature,
  isValidVectorScene,
  MOTION_ART_STYLES,
  type MotionArtStyle,
  scoreVectorSceneSimilarity,
  type VectorCameraMode,
  type VectorSceneSignature,
} from '../utils/vectorSceneRenderer';
import { promptHasSemanticColorOrMood } from '../utils/motionQualityGate';
import {
  buildDiversificationBlueprint,
  generateMotionRequestId,
  type MotionStyleModeId,
  type MotionVectorId,
} from '../utils/motionDiversifier';
import {
  enforcePromptLocksOnVectorScene,
  extractPromptIntegritySpec,
} from '../utils/promptIntegrity';
import {
  ALL_HERO_SUBJECTS,
  ALL_MOTION_ARCHETYPES,
  ARCHETYPE_LABELS,
  buildLocalMotionSceneFromPrompt,
  COPY_SPACE_LABELS,
  type CopySpaceSide,
  countActiveSceneLayers,
  estimateExportSizeMb,
  getToggleableSceneLayers,
  GOLD_LED_TUNNEL_PRESET,
  HERO_SUBJECT_LABELS,
  hasExplicitPromptArchetype,
  type MotionArchetype,
  type MotionDraft,
  type MotionHeroSubject,
  type MotionImageCue,
  type MotionLayerKey,
  type MotionMode,
  type MotionQualityPreset,
  type MotionRenderOverrides,
  type MotionResolution,
  type MotionScene,
  type MotionStyle,
  type MotionVisualMatch,
  paletteFamilyKey,
  pickLuxuryCommercialPalette,
  QUALITY_PRESET_MAP,
  renderMotionFrame,
  renderMotionThumbnailDataUrl,
  RESOLUTION_MAP,
  STARTER_MOTION_SCENES,
} from '../utils/motionEngine';
import {
  assessStockUniqueness,
  computeCanvasDHash,
  diversifyMotionScene,
  type MotionFingerprintRecord,
} from '../utils/stockUniqueness';

interface MotionStudioTabProps {
  userApiKey: string;
  onOpenApiKeyModal?: () => void;
  remainingFreeVideos?: number;
  monthlyFreeVideoLimit?: number;
  isUnlimited?: boolean;
  onQuotaUpdate: (quota: QuotaUpdate) => void;
  onQuotaExceeded: (message: string) => void;
  onConsumeLocalVideo?: () => Promise<boolean>;
  onRecordActivity?: (count?: number) => void;
  onToast: (message: string, tone?: 'info' | 'success' | 'error') => void;
}

const STYLE_OPTIONS: Array<{ id: MotionStyle; label: string }> = [
  { id: 'auto', label: 'Auto Match' },
  { id: 'smooth', label: 'Smooth Flow' },
  { id: 'pulse', label: 'Dynamic Pulse' },
  { id: 'parallax', label: '3D Parallax' },
  { id: 'ambient', label: 'Clean Ambient' },
];

const QUICK_PROMPTS: Array<{ tag: string; text: string }> = [
  { tag: 'Gold Tunnel', text: 'Golden glowing LED particle bokeh rectangular frame tunnel zooming infinitely on pure black background for luxury awards stage' },
  { tag: '3D Tunnel', text: 'Infinite 3D glowing neon hexagon portal tunnel rushing forward in hyperspace' },
  { tag: 'Mandala', text: 'Rotating golden sacred geometry lotus mandala for Ramadan and luxury intros' },
  { tag: 'DNA Helix', text: 'Medical 3D rotating glowing cyan DNA double helix strand for science' },
  { tag: 'Neon Rain', text: 'Futuristic cyberpunk glowing diagonal rain streaks with bottom ripples' },
  { tag: 'Ocean', text: 'Deep underwater turquoise ocean sunlight caustics with rising crystal bubbles' },
  { tag: 'Fireworks', text: 'Vibrant golden and magenta celebratory night sky firework bursts with sparks' },
];

const CLIENT_ENTROPY_KEY = 'roy-metadata-pro:motion-entropy-v1';

function getMotionEntropySalt(): string {
  try {
    const existing = window.localStorage.getItem(CLIENT_ENTROPY_KEY);
    if (existing && existing.length >= 12) return existing;
    const bytes = new Uint32Array(4);
    if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
      crypto.getRandomValues(bytes);
    } else {
      for (let i = 0; i < 4; i++) bytes[i] = Math.floor(Math.random() * 0xffffffff);
    }
    const salt = Array.from(bytes, (b) => b.toString(36)).join('-');
    window.localStorage.setItem(CLIENT_ENTROPY_KEY, salt);
    return salt;
  } catch {
    return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
  }
}

function createCryptoNonce(): number {
  if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
    const buf = new Uint32Array(1);
    crypto.getRandomValues(buf);
    return (buf[0] % 899_000_000) + 1000;
  }
  return Math.floor(Math.random() * 899_000_000) + 1000;
}

function normalizeClientImageMime(file: File): string {
  const raw = (file.type || '').toLowerCase().split(';')[0].trim();
  if (raw === 'image/jpg' || raw === 'image/jpeg') return 'image/jpeg';
  if (raw === 'image/png') return 'image/png';
  if (raw === 'image/webp') return 'image/webp';
  const ext = file.name.toLowerCase().split('.').pop() || '';
  if (ext === 'png') return 'image/png';
  if (ext === 'webp') return 'image/webp';
  return 'image/jpeg';
}

function fileToBase64(file: File): Promise<{ base64: string; mimeType: string; dataUrl: string }> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = String(reader.result || '');
      const comma = dataUrl.indexOf(',');
      const base64 = comma >= 0 ? dataUrl.slice(comma + 1) : '';
      resolve({ base64, mimeType: normalizeClientImageMime(file), dataUrl });
    };
    reader.onerror = () => reject(new Error('ইমেজ পড়া যায়নি।'));
    reader.readAsDataURL(file);
  });
}

function compressImageForMotionApi(
  img: HTMLImageElement,
  fallback: { base64: string; mimeType: string }
): { base64: string; mimeType: string } {
  try {
    const natW = img.naturalWidth || 1024;
    const natH = img.naturalHeight || 1024;
    const attempts = [
      { maxDim: 1024, quality: 0.84 },
      { maxDim: 768, quality: 0.72 },
      { maxDim: 512, quality: 0.58 },
    ];
    for (const attempt of attempts) {
      const scale = Math.min(1, attempt.maxDim / Math.max(natW, natH));
      const w = Math.max(64, Math.round(natW * scale));
      const h = Math.max(64, Math.round(natH * scale));
      const canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext('2d');
      if (!ctx) return fallback;
      ctx.drawImage(img, 0, 0, w, h);
      const compressedUrl = canvas.toDataURL('image/jpeg', attempt.quality);
      const comma = compressedUrl.indexOf(',');
      if (comma < 0) continue;
      const base64 = compressedUrl.slice(comma + 1);
      if (base64.length > 50 && base64.length <= 2_600_000) {
        return { base64, mimeType: 'image/jpeg' };
      }
    }
    return fallback.base64.length <= 2_800_000 ? fallback : { base64: '', mimeType: 'image/jpeg' };
  } catch {
    return fallback;
  }
}

function loadHtmlImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('ইমেজ লোড হয়নি।'));
    img.src = src;
  });
}

export function MotionStudioTab({
  userApiKey,
  onOpenApiKeyModal,
  remainingFreeVideos,
  monthlyFreeVideoLimit = 3,
  isUnlimited = false,
  onQuotaUpdate,
  onQuotaExceeded,
  onConsumeLocalVideo,
  onRecordActivity,
  onToast,
}: MotionStudioTabProps) {
  const [batchMode, setBatchMode] = useState<'single' | 'bulk'>('single');
  const [mode, setMode] = useState<MotionMode>('text');
  const [visualMatch, setVisualMatch] = useState<MotionVisualMatch>('remix');
  const [motionStyle, setMotionStyle] = useState<MotionStyle>('auto');
  const [artStyle, setArtStyle] = useState<MotionArtStyle>('2d_vector');
  const [artStyleLocked, setArtStyleLocked] = useState(false);
  const [archetypePreference, setArchetypePreference] = useState<MotionArchetype | 'auto'>('auto');
  const [heroSubjectPreference, setHeroSubjectPreference] = useState<MotionHeroSubject | 'auto'>('auto');
  const [copySpacePreference, setCopySpacePreference] = useState<CopySpaceSide | 'auto'>('auto');
  const [prompt, setPrompt] = useState('');
  const [bulkPrompts, setBulkPrompts] = useState(
    'Infinite 3D glowing neon hexagon portal tunnel rushing forward\nRotating golden sacred geometry lotus mandala for Ramadan\nMedical 3D rotating glowing cyan DNA double helix strand'
  );
  const [bulkVariations, setBulkVariations] = useState(2);
  const [notes, setNotes] = useState('');

  // Studio export settings (Adobe Stock Pro defaults: 4K 8s 50 Mbps MP4)
  const [resolution, setResolution] = useState<MotionResolution>('4k');
  const [qualityPreset, setQualityPreset] = useState<MotionQualityPreset>('stock_pro');
  const [durationSec, setDurationSec] = useState(8);
  const [fps, setFps] = useState<30 | 60>(30);

  // Live visual tuning & bottom video editor dock state
  const [showTuning, setShowTuning] = useState(false);
  const [editorTab, setEditorTab] = useState<'layers' | 'motion' | 'color'>('layers');
  const [hiddenLayers, setHiddenLayers] = useState<MotionLayerKey[]>([]);
  const [hiddenVectorLayers, setHiddenVectorLayers] = useState<string[]>([]);
  const [showScriptModal, setShowScriptModal] = useState(false);
  const [reversePlayback, setReversePlayback] = useState(false);
  const [flipX, setFlipX] = useState(false);
  const [flipY, setFlipY] = useState(false);
  const [hueShiftDeg, setHueShiftDeg] = useState(0);
  const [saturationBoost, setSaturationBoost] = useState(1.0);
  const [brightnessBoost, setBrightnessBoost] = useState(1.0);
  const [contrastBoost, setContrastBoost] = useState(1.0);
  const [glowBoost, setGlowBoost] = useState(1.0);
  const [grainBoost, setGrainBoost] = useState(1.0);
  const [vignetteOverride, setVignetteOverride] = useState<number | null>(null);
  const [zoomBoost, setZoomBoost] = useState(1.0);

  // Reference image
  const [refFileInfo, setRefFileInfo] = useState<{
    name: string;
    mimeType: string;
    base64: string;
    dataUrl: string;
  } | null>(null);
  const [refHtmlImage, setRefHtmlImage] = useState<HTMLImageElement | null>(null);
  const [dragOver, setDragOver] = useState(false);

  // Active scene & playback state
  const [activeScene, setActiveScene] = useState<MotionScene | null>(null);
  const [activeDraftId, setActiveDraftId] = useState<string | null>(null);
  const [activeVisualMatch, setActiveVisualMatch] = useState<MotionVisualMatch>('remix');
  const [activeRefImage, setActiveRefImage] = useState<HTMLImageElement | null>(null);
  const [isPlaying, setIsPlaying] = useState(true);
  const [speed, setSpeed] = useState(1);
  const [progress, setProgress] = useState(0);

  // Generation & export busy states
  const [generating, setGenerating] = useState(false);
  const [generatingLabel, setGeneratingLabel] = useState('');
  const [exporting, setExporting] = useState(false);
  const [exportProgress, setExportProgress] = useState(0);
  const [exportLabel, setExportLabel] = useState('');
  const [exportSubLabel, setExportSubLabel] = useState('');
  const [lastExportInfo, setLastExportInfo] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const exportAbortRef = useRef<AbortController | null>(null);
  // Draft IDs that already consumed 1 server/local video credit and can be exported once without double-charging
  const entitledSceneIdsRef = useRef<Set<string>>(new Set());

  // Draft library & Stock Uniqueness fingerprint history
  const [drafts, setDrafts] = useState<MotionDraft[]>(() => loadMotionDrafts());
  const [fingerprints, setFingerprints] = useState<MotionFingerprintRecord[]>(() => loadMotionFingerprints());
  const [draftsExpanded, setDraftsExpanded] = useState(true);
  const [presetThumbs, setPresetThumbs] = useState<Record<string, string>>({});

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const phaseRef = useRef(0);
  const lastFrameTimeRef = useRef<number | null>(null);
  const scrubbingRef = useRef(false);

  const hasWebCodecs = useMemo(() => supportsWebCodecsH264(), []);
  const estimatedMb = useMemo(
    () => estimateExportSizeMb(resolution, durationSec, qualityPreset),
    [resolution, durationSec, qualityPreset]
  );

  const renderOverrides: MotionRenderOverrides = useMemo(
    () => ({
      glowBoost,
      grainBoost,
      vignetteOverride,
      zoomBoost,
      hiddenLayers,
      hiddenVectorLayers,
      reversePlayback,
      flipX,
      flipY,
      hueShiftDeg,
      saturationBoost,
      brightnessBoost,
      contrastBoost,
    }),
    [
      glowBoost,
      grainBoost,
      vignetteOverride,
      zoomBoost,
      hiddenLayers,
      hiddenVectorLayers,
      reversePlayback,
      flipX,
      flipY,
      hueShiftDeg,
      saturationBoost,
      brightnessBoost,
      contrastBoost,
    ]
  );

  const customVectorLayers = useMemo(
    () =>
      activeScene && !(activeRefImage && activeVisualMatch === 'exact') && isValidVectorScene(activeScene.vectorScene)
        ? getVectorSceneLayers(activeScene.vectorScene)
        : [],
    [activeScene, activeRefImage, activeVisualMatch]
  );

  const toggleableLayers = useMemo(
    () =>
      activeScene
        ? getToggleableSceneLayers(activeScene, Boolean(activeRefImage && activeVisualMatch === 'exact'))
        : [],
    [activeScene, activeRefImage, activeVisualMatch]
  );

  const visibleLayerCount = useMemo(
    () =>
      customVectorLayers.length > 0
        ? customVectorLayers.filter((name) => !hiddenVectorLayers.includes(name)).length
        : toggleableLayers.filter((l) => !hiddenLayers.includes(l.key)).length,
    [customVectorLayers, hiddenVectorLayers, toggleableLayers, hiddenLayers]
  );

  const totalLayerCount =
    customVectorLayers.length > 0 ? customVectorLayers.length : toggleableLayers.length;

  const handleToggleLayer = useCallback((key: MotionLayerKey) => {
    setHiddenLayers((prev) =>
      prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key]
    );
  }, []);

  const handleToggleVectorLayer = useCallback((name: string) => {
    setHiddenVectorLayers((prev) =>
      prev.includes(name) ? prev.filter((k) => k !== name) : [...prev, name]
    );
  }, []);

  const activeLayers = useMemo(
    () => (activeScene ? countActiveSceneLayers(activeScene) : []),
    [activeScene]
  );

  // Compute deterministic frame dHash for stock "Similar Content" checking
  const computeSceneDHash = useCallback(
    (
      scene: MotionScene,
      refImg: HTMLImageElement | null = null,
      vMatch: MotionVisualMatch = 'remix',
      overrides?: MotionRenderOverrides
    ): string => {
      try {
        const probe = document.createElement('canvas');
        probe.width = 160;
        probe.height = 90;
        const pCtx = probe.getContext('2d');
        if (!pCtx) return '0000000000000000';
        renderMotionFrame(pCtx, scene, 160, 90, 0.25, refImg, vMatch, overrides);
        return computeCanvasDHash(probe);
      } catch {
        return '0000000000000000';
      }
    },
    []
  );

  const activeDHash = useMemo(() => {
    if (!activeScene) return '';
    return computeSceneDHash(activeScene, activeRefImage, activeVisualMatch, renderOverrides);
  }, [activeScene, activeRefImage, activeVisualMatch, renderOverrides, computeSceneDHash]);

  const uniquenessReport = useMemo(() => {
    if (!activeScene || !activeDHash) return null;
    return assessStockUniqueness(activeScene, activeDHash, fingerprints, activeDraftId);
  }, [activeScene, activeDHash, fingerprints, activeDraftId]);

  useEffect(() => {
    const thumbs: Record<string, string> = {};
    for (const preset of STARTER_MOTION_SCENES) {
      try {
        thumbs[preset.id] = renderMotionThumbnailDataUrl(preset.scene, 280, 158);
      } catch {
        // ignore if canvas unavailable
      }
    }
    setPresetThumbs(thumbs);
  }, []);

  useEffect(() => {
    saveMotionDrafts(drafts);
  }, [drafts]);

  // Continuous smooth 60fps seamless loop preview renderer
  useEffect(() => {
    if (!activeScene || !canvasRef.current) return;
    const canvas = canvasRef.current;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let rafId = 0;
    lastFrameTimeRef.current = performance.now();

    const drawLoop = (now: number) => {
      if (isPlaying && !scrubbingRef.current) {
        const last = lastFrameTimeRef.current ?? now;
        const dtSec = Math.min(0.1, (now - last) / 1000);
        lastFrameTimeRef.current = now;
        phaseRef.current = (phaseRef.current + (dtSec * speed) / Math.max(2, durationSec)) % 1;
        setProgress(phaseRef.current);
      } else {
        lastFrameTimeRef.current = now;
      }

      renderMotionFrame(
        ctx,
        activeScene,
        canvas.width,
        canvas.height,
        phaseRef.current,
        activeRefImage,
        activeVisualMatch,
        renderOverrides
      );
      rafId = requestAnimationFrame(drawLoop);
    };

    rafId = requestAnimationFrame(drawLoop);
    return () => cancelAnimationFrame(rafId);
  }, [activeScene, isPlaying, speed, durationSec, activeRefImage, activeVisualMatch, renderOverrides]);

  const handleImageFile = useCallback(
    async (file: File) => {
      const extOk = /\.(png|jpe?g|webp)$/i.test(file.name || '');
      const mimeOk = /^image\/(png|jpe?g|webp)$/i.test(file.type || '');
      if (!mimeOk && !extOk) {
        onToast('শুধু PNG, JPG অথবা WebP ইমেজ আপলোড করুন।', 'error');
        return;
      }
      if (file.size > 15 * 1024 * 1024) {
        onToast('ইমেজটি ১৫ MB-এর কম হতে হবে।', 'error');
        return;
      }
      try {
        const raw = await fileToBase64(file);
        const img = await loadHtmlImage(raw.dataUrl);
        const apiImage = compressImageForMotionApi(img, raw);
        setRefFileInfo({
          name: file.name,
          mimeType: apiImage.mimeType,
          base64: apiImage.base64,
          dataUrl: raw.dataUrl,
        });
        setRefHtmlImage(img);
        setMode('image');
        setErrorMsg(null);
      } catch {
        onToast('ইমেজটি লোড করা যায়নি।', 'error');
      }
    },
    [onToast]
  );

  useEffect(() => {
    const onPaste = (e: ClipboardEvent) => {
      const items = e.clipboardData?.items;
      if (!items) return;
      for (const item of items) {
        if (item.type.startsWith('image/')) {
          const f = item.getAsFile();
          if (f) {
            void handleImageFile(f);
            onToast('ক্লিপবোর্ড থেকে রেফারেন্স ইমেজ নেওয়া হয়েছে।', 'info');
            break;
          }
        }
      }
    };
    window.addEventListener('paste', onPaste);
    return () => window.removeEventListener('paste', onPaste);
  }, [handleImageFile, onToast]);

  const pushDraft = useCallback(
    (
      scene: MotionScene,
      opts: {
        mode: MotionMode;
        visualMatch: MotionVisualMatch;
        prompt: string;
        notes: string;
        refImg?: HTMLImageElement | null;
      }
    ) => {
      const thumb = renderMotionThumbnailDataUrl(
        scene,
        280,
        158,
        opts.visualMatch === 'exact' ? opts.refImg : null,
        opts.visualMatch
      );
      const draft: MotionDraft = {
        id: `draft-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        title: scene.title,
        createdAt: new Date().toISOString(),
        mode: opts.mode,
        visualMatch: opts.visualMatch,
        prompt: opts.prompt,
        notes: opts.notes,
        thumbnailDataUrl: thumb,
        scene,
      };
      setDrafts((prev) => [draft, ...prev].slice(0, 16));
      return draft;
    },
    []
  );

  const resetTuning = () => {
    setGlowBoost(1.0);
    setGrainBoost(1.0);
    setVignetteOverride(null);
    setZoomBoost(1.0);
    setHiddenLayers([]);
    setHiddenVectorLayers([]);
    setReversePlayback(false);
    setFlipX(false);
    setFlipY(false);
    setHueShiftDeg(0);
    setSaturationBoost(1.0);
    setBrightnessBoost(1.0);
    setContrastBoost(1.0);
    setSpeed(1);
  };

  const handleClearReferenceImage = useCallback(
    (showMessage = true) => {
      const hadRefOnCanvas = Boolean(activeRefImage);
      setRefFileInfo(null);
      setRefHtmlImage(null);
      setActiveRefImage(null);
      setErrorMsg(null);
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
      if (hadRefOnCanvas) {
        setActiveScene(null);
        setActiveDraftId(null);
        setLastExportInfo(null);
        setProgress(0);
        phaseRef.current = 0;
      }
      if (showMessage) {
        onToast('রেফারেন্স ইমেজ ডিলিট করা হয়েছে। এখন নতুন ইমেজ আপলোড করতে পারবেন।', 'info');
      }
    },
    [activeRefImage, onToast]
  );

  const handleResetWorkspace = useCallback(
    (openFilePickerAfter = false) => {
      if (exporting) {
        exportAbortRef.current?.abort();
      }
      setRefFileInfo(null);
      setRefHtmlImage(null);
      setActiveRefImage(null);
      setActiveScene(null);
      setActiveDraftId(null);
      setActiveVisualMatch('remix');
      setPrompt('');
      setNotes('');
      setErrorMsg(null);
      setLastExportInfo(null);
      setProgress(0);
      phaseRef.current = 0;
      setIsPlaying(true);
      setShowTuning(false);
      resetTuning();
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
      if (openFilePickerAfter) {
        setMode('image');
        window.setTimeout(() => {
          fileInputRef.current?.click();
        }, 60);
      } else {
        onToast('মোশন স্টুডিও ক্লিয়ার করা হয়েছে! নতুন ইমেজ বা প্রম্পট দিন।', 'info');
      }
    },
    [exporting, onToast]
  );

  const hasWorkspaceData = Boolean(
    refFileInfo || activeScene || activeRefImage || prompt.trim() || notes.trim() || lastExportInfo || errorMsg
  );

  const handleGenerate = async () => {
    setErrorMsg(null);
    if (!isUnlimited && remainingFreeVideos !== undefined && remainingFreeVideos <= 0) {
      const msg = `এই মাসের ${monthlyFreeVideoLimit}টি ভিডিও লিমিট শেষ হয়ে গেছে! আনলিমিটেড ভিডিও বানাতে আলাদা ভিডিও প্রো সাবস্ক্রিপশন নিন।`;
      setErrorMsg(msg);
      onQuotaExceeded(msg);
      return;
    }
    if (mode === 'image' && !refFileInfo) {
      setErrorMsg('প্রথমে একটি রেফারেন্স ইমেজ আপলোড বা Ctrl+V করে পেস্ট করুন।');
      return;
    }
    if (mode === 'text' && batchMode === 'single' && !prompt.trim()) {
      setErrorMsg('মোশন ভিডিওর জন্য একটি প্রম্পট লিখুন।');
      return;
    }

    setGenerating(true);
    try {
      const entropySalt = getMotionEntropySalt();
      const recentFpArchetypes = fingerprints.slice(0, 6).map((f) => f.archetype as MotionArchetype);
      const avoidArchetypes = Array.from(
        new Set<MotionArchetype>([
          ...drafts.slice(0, 6).map((d) => d.scene.archetype),
          ...recentFpArchetypes,
        ])
      ).slice(0, 8);
      const recentTitles = drafts.slice(0, 8).map((d) => d.title);
      const storedVectorSigs = loadRecentVectorSignatures();
      const draftVectorSigs: VectorSceneSignature[] = drafts
        .slice(0, 12)
        .map((d) => (isValidVectorScene(d.scene.vectorScene) ? getVectorSceneSignature(d.scene.vectorScene) : null))
        .filter((s): s is VectorSceneSignature => Boolean(s));
      const baseVectorSigs: VectorSceneSignature[] = [...storedVectorSigs, ...draftVectorSigs].slice(0, 40);
      const baseAvoidCameraModes: VectorCameraMode[] = Array.from(
        new Set<VectorCameraMode>(baseVectorSigs.slice(0, 7).map((s) => s.cameraMode))
      );
      const baseAvoidArtStyles: MotionArtStyle[] = Array.from(
        new Set<MotionArtStyle>(baseVectorSigs.slice(0, 4).map((s) => s.artStyle))
      );

      let cachedImageVisual: { palette: string[]; cue: MotionImageCue } | null = null;
      const getRefImageVisual = async (): Promise<{ palette: string[]; cue: MotionImageCue } | null> => {
        if (mode !== 'image' || !refFileInfo?.dataUrl) return null;
        if (cachedImageVisual) return cachedImageVisual;
        const refBlob = await (await fetch(refFileInfo.dataUrl)).blob();
        const visual = await analyzeImageVisuals(refBlob);
        cachedImageVisual = {
          palette: visual.dominantHexes,
          cue: {
            focalX: visual.focalX,
            focalY: visual.focalY,
            orientationFlow: visual.orientationFlow,
            horizonRatio: visual.horizonRatio,
            brightnessMood: visual.brightnessMood,
            saturationMood: visual.saturationMood,
            colorTemp: visual.colorTemp,
            edgeDensity: visual.edgeDensity,
            suggestedArchetype: visual.suggestedArchetype as MotionArchetype | undefined,
            suggestedCopySpace: visual.suggestedCopySpace,
            motionEnergy: visual.motionEnergy,
          },
        };
        return cachedImageVisual;
      };

      const avoidPaletteKeys = Array.from(
        new Set<string>([
          ...drafts.slice(0, 8).map((d) => paletteFamilyKey(d.scene.palette)),
          ...fingerprints.slice(0, 12).map((f) => paletteFamilyKey(f.palette)),
        ])
      );
      const avoidLayoutVariants = Array.from(
        new Set<number>(
          drafts
            .slice(0, 6)
            .map((d) => d.scene.layoutVariant)
            .filter((v): v is number => typeof v === 'number')
        )
      );

      const buildFallbackScene = async (
        promptText: string,
        nonceVal: number,
        avoidList: MotionArchetype[],
        extraPaletteKeys: string[] = [],
        requestIdVal?: string
      ): Promise<MotionScene> => {
        const refVisual = await getRefImageVisual();
        const bp = buildDiversificationBlueprint({
          prompt: promptText,
          requestId: requestIdVal || generateMotionRequestId(),
          nonce: nonceVal,
          requestedArtStyle: artStyle,
          artStyleLocked,
          avoidCameraModes: baseAvoidCameraModes,
          avoidArtStyles: baseAvoidArtStyles,
          recentVectorSigs: baseVectorSigs,
        });
        const built = buildLocalMotionSceneFromPrompt({
          prompt:
            promptText ||
            refFileInfo?.name?.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ') ||
            'ambient luxury motion background',
          motionStyle,
          archetypePreference,
          heroSubjectPreference:
            mode === 'image' && visualMatch === 'exact' ? 'none' : heroSubjectPreference,
          copySpaceSide: copySpacePreference,
          avoidArchetypes: avoidList,
          avoidPaletteKeys: [...avoidPaletteKeys, ...extraPaletteKeys],
          avoidLayoutVariants,
          nonce: nonceVal,
          entropySalt: `${entropySalt}:${bp.request_id}`,
          customPalette: refVisual?.palette,
          imageCue: refVisual?.cue,
          isExactImageMatch: mode === 'image' && visualMatch === 'exact',
        });
        return {
          ...built,
          seed: bp.seed,
          backgroundAngleDeg: bp.bg_angle_deg,
          request_id: bp.request_id,
          applied_style_mode: bp.applied_style_mode,
          diversificationMeta: {
            request_id: bp.request_id,
            seed: bp.seed,
            applied_style_mode: bp.applied_style_mode,
            applied_style_label: bp.applied_style_label,
            art_style: bp.art_style,
            camera_mode: bp.camera_mode,
            lighting_profile: bp.lighting_profile,
            framing_profile: bp.framing_profile,
            color_grade: bp.color_grade,
            motion_vector: bp.motion_vector,
            bg_type: bp.bg_type,
            bg_angle_deg: bp.bg_angle_deg,
            prompt_hash: bp.prompt_hash,
            style_locked: artStyleLocked,
            attempt_count: 1,
            similarity_score: 0,
            generated_at: new Date().toISOString(),
            source: 'procedural_synthesizer',
          },
        };
      };

      const pickMostUniqueScene = (
        candidate: MotionScene,
        useRefImg: HTMLImageElement | null,
        vm: MotionVisualMatch,
        sourcePrompt: string,
        extraHistory: MotionFingerprintRecord[] = [],
        extraVectorSigs: VectorSceneSignature[] = [],
        extraAvoidCams: VectorCameraMode[] = [],
        extraAvoidStyles: MotionArtStyle[] = [],
        extraPaletteKeys: string[] = [],
        fromFreshServerVector = false
      ): MotionScene => {
        if (vm === 'exact') return candidate;
        if (isValidVectorScene(candidate.vectorScene)) {
          const promptSpec = extractPromptIntegritySpec(sourcePrompt);
          // Never mutate or mirror a verified prompt-faithful server scene!
          if (
            fromFreshServerVector &&
            (promptSpec.lockedAxes.camera ||
              promptSpec.lockedAxes.framing ||
              promptSpec.lockedAxes.style ||
              promptSpec.lockedAxes.color ||
              promptSpec.lockedAxes.speed ||
              promptSpec.lockedAxes.motionDirection ||
              (candidate.promptIntegrity && candidate.promptIntegrity.fidelity_score >= 80))
          ) {
            const lockedVs = enforcePromptLocksOnVectorScene(candidate.vectorScene, promptSpec);
            return {
              ...candidate,
              vectorScene: lockedVs,
              backgroundAngleDeg: lockedVs.bgAngleDeg,
            };
          }
          const sigPool = [...extraVectorSigs, ...baseVectorSigs].slice(0, 48);
          if (sigPool.length === 0) return candidate;
          const blockedCams = Array.from(
            new Set<VectorCameraMode>([
              ...extraAvoidCams.slice(0, 7),
              ...sigPool.slice(0, 7).map((s) => s.cameraMode),
            ])
          );
          const blockedStyles = Array.from(
            new Set<MotionArtStyle>([
              ...extraAvoidStyles.slice(0, 4),
              ...sigPool.slice(0, 4).map((s) => s.artStyle),
            ])
          );
          const recentAngles = sigPool.slice(0, 12).map((s) => s.bgAngleDeg);
          const evalVs = (vs: NonNullable<MotionScene['vectorScene']>): number => {
            const candSig = getVectorSceneSignature(vs);
            let worst = 0;
            for (const prev of sigPool) {
              const score = scoreVectorSceneSimilarity(candSig, prev);
              if (score > worst) worst = score;
            }
            return worst;
          };
          let bestVs = enforcePromptLocksOnVectorScene(candidate.vectorScene, promptSpec);
          let bestSim = evalVs(bestVs);
          const camCollision =
            !promptSpec.lockedAxes.camera && blockedCams.includes(bestVs.cameraMode ?? 'orbit');
          const styleCollision =
            !artStyleLocked &&
            !promptSpec.lockedAxes.style &&
            blockedStyles.slice(0, 2).includes(bestVs.artStyle);
          const preservePromptColors =
            mode === 'image' ||
            fromFreshServerVector ||
            promptSpec.lockedAxes.color ||
            promptHasSemanticColorOrMood(sourcePrompt);
          const triggerThreshold = fromFreshServerVector ? 56 : 40;
          if (bestSim >= triggerThreshold || camCollision || styleCollision) {
            const usedPalKeys = [
              ...extraPaletteKeys,
              ...avoidPaletteKeys,
              ...sigPool
                .slice(0, 10)
                .map((s) =>
                  paletteFamilyKey(
                    s.bgColors.length >= 4
                      ? s.bgColors
                      : [...s.bgColors, s.bgColors[0] || '#0b1220', s.bgColors[1] || '#1e293b']
                  )
                ),
            ];
            for (let attempt = 0; attempt < 6 && (bestSim >= triggerThreshold || attempt === 0); attempt++) {
              const trialSeed = createCryptoNonce() + attempt * 7919;
              const freshPalette = !preservePromptColors
                ? pickLuxuryCommercialPalette(attempt >= 2 ? '' : sourcePrompt, trialSeed, usedPalKeys)
                : undefined;
              const trial = enforcePromptLocksOnVectorScene(
                diversifyVectorScene(bestVs, trialSeed, {
                  cameraModes: promptSpec.lockedAxes.camera ? undefined : blockedCams,
                  bgAngles: recentAngles,
                  avoidArtStyles:
                    artStyleLocked || promptSpec.lockedAxes.style ? undefined : blockedStyles,
                  artStyle: promptSpec.lockedAxes.style
                    ? promptSpec.style.artStyle || undefined
                    : artStyleLocked
                      ? artStyle
                      : undefined,
                  paletteOverride: freshPalette,
                  preserveColors: preservePromptColors,
                  flipMirror: !promptSpec.lockedAxes.framing && attempt >= 1,
                }),
                promptSpec
              );
              if (freshPalette) usedPalKeys.unshift(paletteFamilyKey(freshPalette));
              const trialSim = evalVs(trial);
              if (attempt === 0 || trialSim < bestSim) {
                bestVs = trial;
                bestSim = trialSim;
              }
            }
          }
          bestVs = enforcePromptLocksOnVectorScene(bestVs, promptSpec);
          return {
            ...candidate,
            palette: bestVs.bgColors.length >= 3 ? bestVs.bgColors.slice(0, 4) : candidate.palette,
            vectorScene: bestVs,
            backgroundAngleDeg: bestVs.bgAngleDeg,
          };
        }
        const draftHistory: MotionFingerprintRecord[] = drafts.slice(0, 10).map((d) => ({
          id: `draft-${d.id}`,
          title: d.title,
          archetype: d.scene.archetype,
          heroSubject: d.scene.heroSubject,
          palette: d.scene.palette,
          copySpaceSide: d.scene.copySpaceSide,
          layoutVariant: d.scene.layoutVariant,
          dHash: '',
          exportedAt: d.createdAt,
        }));
        const comparisonPool = [...extraHistory, ...fingerprints, ...draftHistory];
        if (comparisonPool.length === 0) return candidate;
        const baseHash = computeSceneDHash(candidate, useRefImg, vm, renderOverrides);
        let bestScene = candidate;
        let bestSim = assessStockUniqueness(candidate, baseHash, comparisonPool, null).similarityPercent;
        if (bestSim <= 28) return candidate;
        const allowRotate =
          archetypePreference === 'auto' &&
          !hasExplicitPromptArchetype(sourcePrompt) &&
          !(mode === 'image' && cachedImageVisual?.cue.suggestedArchetype);
        const blockedPalettes = [
          ...avoidPaletteKeys,
          ...extraHistory.map((h) => paletteFamilyKey(h.palette)),
        ];
        for (let attempt = 0; attempt < 6 && bestSim > 28; attempt++) {
          const trial = diversifyMotionScene(bestScene, createCryptoNonce() + attempt * 997, {
            rotateArchetype: allowRotate && attempt >= 0,
            avoidArchetypes: [
              ...avoidArchetypes,
              ...extraHistory.map((h) => h.archetype as MotionArchetype),
            ],
            avoidPaletteKeys: blockedPalettes,
            useLuxuryPalette: true,
          });
          const trialHash = computeSceneDHash(trial, useRefImg, vm, renderOverrides);
          const trialSim = assessStockUniqueness(trial, trialHash, comparisonPool, null).similarityPercent;
          if (trialSim < bestSim) {
            bestSim = trialSim;
            bestScene = trial;
          }
        }
        return bestScene;
      };

      if (batchMode === 'single') {
        const nonce = createCryptoNonce();
        const requestId = generateMotionRequestId();
        setGeneratingLabel(
          mode === 'image'
            ? 'ইমেজ বিশ্লেষণ করে ইউনিক 4K স্টক সিন তৈরি হচ্ছে...'
            : 'প্রম্পট গভীরভাবে পড়ে ইউনিক 4K স্টক সিন তৈরি হচ্ছে...'
        );
        let scene: MotionScene;
        let usedLocalFallback = false;
        try {
          const result = await generateMotionScene({
            request_id: requestId,
            mode,
            visualMatch,
            motionStyle,
            archetypePreference,
            heroSubjectPreference,
            copySpaceSide: copySpacePreference,
            avoidArchetypes,
            avoidCameraModes: baseAvoidCameraModes,
            avoidArtStyles: baseAvoidArtStyles,
            avoidPaletteKeys,
            artStyleLocked,
            recentVectorSigs: baseVectorSigs.slice(0, 32),
            recentTitles,
            nonce,
            prompt: prompt.trim(),
            notes: notes.trim(),
            imageBase64: mode === 'image' ? refFileInfo?.base64 : undefined,
            mimeType: mode === 'image' ? refFileInfo?.mimeType : undefined,
            artStyle,
            userApiKey,
          });
          scene = result.scene;
          if (result.quota) {
            onQuotaUpdate(result.quota);
          } else if (!isUnlimited) {
            // Never grant an uncounted free video if server did not return a confirmed quota receipt
            if (!onConsumeLocalVideo || !(await onConsumeLocalVideo())) {
              throw new QuotaExceededError(
                `এই মাসের ${monthlyFreeVideoLimit}টি ফ্রি ভিডিও লিমিট শেষ হয়ে গেছে! আনলিমিটেড ভিডিও বানাতে আলাদা ভিডিও প্রো সাবস্ক্রিপশন নিন।`
              );
            }
          } else {
            onRecordActivity?.(1);
          }
        } catch (aiErr) {
          if (aiErr instanceof QuotaExceededError) {
            throw aiErr;
          }
          if (
            aiErr instanceof MotionApiError &&
            (aiErr.code === 'EMPTY_PROMPT' ||
              aiErr.code === 'FEATURE_DISABLED' ||
              aiErr.code === 'QUOTA_RECORD_FAILED' ||
              aiErr.code === 'QUOTA_COMMIT_NOT_VERIFIED' ||
              aiErr.code === 'CLIENT_COMMIT_FAILED' ||
              aiErr.code === 'QUOTA_EXCEEDED' ||
              aiErr.code === 'STRICT_FIDELITY_FAILED')
          ) {
            throw aiErr;
          }
          if (
            aiErr instanceof Error &&
            /DB_403_PERMISSION_DENIED|CLIENT_COMMIT_FAILED|QUOTA_COMMIT_NOT_VERIFIED|QUOTA_RECORD_FAILED|কোটা আপডেট করা যায়নি/i.test(
              aiErr.message
            )
          ) {
            throw aiErr;
          }
          if (hasOwnGeminiKey) {
            throw aiErr;
          }
          // Only fall back to local motion engine when user has remaining free quota
          if (!isUnlimited) {
            if (!onConsumeLocalVideo || !(await onConsumeLocalVideo())) {
              throw new QuotaExceededError(
                `এই মাসের ${monthlyFreeVideoLimit}টি ভিডিও লিমিট শেষ হয়ে গেছে! আনলিমিটেড ভিডিও বানাতে আলাদা ভিডিও প্রো সাবস্ক্রিপশন নিন।`
              );
            }
          } else {
            onRecordActivity?.(1);
          }
          scene = await buildFallbackScene(prompt.trim(), nonce, avoidArchetypes, [], requestId);
          usedLocalFallback = true;
        }
        const useRefImg = mode === 'image' && visualMatch === 'exact' ? refHtmlImage : null;
        const effectiveVm: MotionVisualMatch = mode === 'image' ? visualMatch : 'remix';
        scene = pickMostUniqueScene(
          scene,
          useRefImg,
          effectiveVm,
          prompt.trim(),
          [],
          [],
          [],
          [],
          [],
          !usedLocalFallback
        );
        if (isValidVectorScene(scene.vectorScene)) {
          saveRecentVectorSignature(getVectorSceneSignature(scene.vectorScene));
        }
        setActiveScene(scene);
        setActiveVisualMatch(effectiveVm);
        setActiveRefImage(useRefImg);
        setIsPlaying(true);
        phaseRef.current = 0;
        setProgress(0);
        setLastExportInfo(null);
        resetTuning();
        const draft = pushDraft(scene, {
          mode,
          visualMatch: effectiveVm,
          prompt: prompt.trim(),
          notes: notes.trim(),
          refImg: useRefImg,
        });
        if (!isUnlimited) {
          entitledSceneIdsRef.current.add(draft.id);
        }
        setActiveDraftId(draft.id);
        onToast(
          usedLocalFallback
            ? `"${scene.title}" লোকাল 4K ইঞ্জিনে তৈরি হয়েছে!`
            : `"${scene.title}" (${ARCHETYPE_LABELS[scene.archetype]}) তৈরি হয়েছে!`,
          usedLocalFallback ? 'info' : 'success'
        );
      } else {
        const tasks: Array<{ prompt: string; variationHint: string }> =
          mode === 'text'
            ? bulkPrompts
                .split('\n')
                .map((l) => l.trim())
                .filter(Boolean)
                .slice(0, 6)
                .map((p, idx) => ({ prompt: p, variationHint: `Unique concept & archetype #${idx + 1}` }))
            : Array.from({ length: bulkVariations }, (_, idx) => ({
                prompt: prompt.trim(),
                variationHint: `Completely different variation ${idx + 1} of ${bulkVariations} with distinct archetype, palette, geometry, and camera direction.`,
              }));

        if (tasks.length === 0) {
          setErrorMsg('অন্তত ১টি প্রম্পট লিখুন।');
          return;
        }
        if (!isUnlimited && remainingFreeVideos !== undefined && tasks.length > remainingFreeVideos) {
          const msg = `এই মাসে আর মাত্র ${remainingFreeVideos}টি ভিডিও বাকি আছে। একসাথে ${tasks.length}টি ভিডিও বানাতে আলাদা ভিডিও প্রো সাবস্ক্রিপশন নিন।`;
          setErrorMsg(msg);
          onQuotaExceeded(msg);
          return;
        }

        let lastScene: MotionScene | null = null;
        let lastDraftId: string | null = null;
        let usedLocalFallback = false;
        const useRefImg = mode === 'image' && visualMatch === 'exact' ? refHtmlImage : null;
        const batchAvoid: MotionArchetype[] = [...avoidArchetypes];
        const batchTitles: string[] = [...recentTitles];
        const batchFingerprints: MotionFingerprintRecord[] = [];
        const batchPaletteKeys: string[] = [];
        const batchVectorSigs: VectorSceneSignature[] = [];
        const batchCameraModes: VectorCameraMode[] = [...baseAvoidCameraModes];
        const batchArtStyles: MotionArtStyle[] = [...baseAvoidArtStyles];
        const batchStyleModes: MotionStyleModeId[] = [];
        const batchLightings: string[] = [];
        const batchFramings: string[] = [];
        const batchColorGrades: string[] = [];
        const batchMotionVectors: MotionVectorId[] = [];
        const batchBgAngles: number[] = [];
        let batchLastBgType: 'linear' | 'radial' | undefined;

        for (let i = 0; i < tasks.length; i++) {
          const nonce = createCryptoNonce() + i * 7919;
          const requestId = generateMotionRequestId();
          setGeneratingLabel(`বাল্ক স্টক-রেডি সিন তৈরি হচ্ছে (${i + 1}/${tasks.length})...`);
          let scene: MotionScene;
          if (usedLocalFallback) {
            if (!isUnlimited) {
              if (!onConsumeLocalVideo || !(await onConsumeLocalVideo())) {
                throw new QuotaExceededError(
                  `এই মাসের ${monthlyFreeVideoLimit}টি ভিডিও লিমিট শেষ হয়ে গেছে! আনলিমিটেড ভিডিও বানাতে আলাদা ভিডিও প্রো সাবস্ক্রিপশন নিন।`
                );
              }
            }
            scene = await buildFallbackScene(tasks[i].prompt, nonce, batchAvoid.slice(-8), batchPaletteKeys, requestId);
          } else {
            try {
              const result = await generateMotionScene({
                request_id: requestId,
                mode,
                visualMatch,
                motionStyle,
                archetypePreference,
                heroSubjectPreference,
                copySpaceSide: copySpacePreference,
                avoidArchetypes: batchAvoid.slice(-8),
                avoidCameraModes: batchCameraModes.slice(0, 7),
                avoidArtStyles: batchArtStyles.slice(0, 4),
                avoidStyleModes: batchStyleModes.slice(0, 8),
                avoidLightings: batchLightings.slice(0, 8),
                avoidFramings: batchFramings.slice(0, 8),
                avoidColorGrades: batchColorGrades.slice(0, 8),
                avoidMotionVectors: batchMotionVectors.slice(0, 7),
                avoidBgAngles: batchBgAngles.slice(0, 12),
                lastBgType: batchLastBgType,
                avoidPaletteKeys: [...batchPaletteKeys, ...avoidPaletteKeys].slice(0, 24),
                artStyleLocked,
                recentVectorSigs: [...batchVectorSigs, ...baseVectorSigs].slice(0, 32),
                recentTitles: batchTitles.slice(-6),
                nonce,
                prompt: tasks[i].prompt,
                notes: notes.trim(),
                imageBase64: mode === 'image' ? refFileInfo?.base64 : undefined,
                mimeType: mode === 'image' ? refFileInfo?.mimeType : undefined,
                variationHint: tasks[i].variationHint,
                artStyle,
                userApiKey,
              });
              scene = result.scene;
              if (result.diversificationMeta) {
                batchStyleModes.unshift(result.diversificationMeta.applied_style_mode);
                batchLightings.unshift(result.diversificationMeta.lighting_profile);
                batchFramings.unshift(result.diversificationMeta.framing_profile);
                batchColorGrades.unshift(result.diversificationMeta.color_grade);
                batchMotionVectors.unshift(result.diversificationMeta.motion_vector);
                batchBgAngles.unshift(result.diversificationMeta.bg_angle_deg);
                batchLastBgType = result.diversificationMeta.bg_type;
              }
              if (result.quota) {
                onQuotaUpdate(result.quota);
              } else if (!isUnlimited) {
                if (!onConsumeLocalVideo || !(await onConsumeLocalVideo())) {
                  throw new QuotaExceededError(
                    `এই মাসের ${monthlyFreeVideoLimit}টি ফ্রি ভিডিও লিমিট শেষ হয়ে গেছে! আনলিমিটেড ভিডিও বানাতে আলাদা ভিডিও প্রো সাবস্ক্রিপশন নিন।`
                  );
                }
              } else {
                onRecordActivity?.(1);
              }
            } catch (aiErr) {
              if (aiErr instanceof QuotaExceededError) {
                throw aiErr;
              }
              if (
                aiErr instanceof MotionApiError &&
                (aiErr.code === 'EMPTY_PROMPT' ||
                  aiErr.code === 'FEATURE_DISABLED' ||
                  aiErr.code === 'QUOTA_RECORD_FAILED' ||
                  aiErr.code === 'QUOTA_COMMIT_NOT_VERIFIED' ||
                  aiErr.code === 'CLIENT_COMMIT_FAILED' ||
                  aiErr.code === 'QUOTA_EXCEEDED')
              ) {
                throw aiErr;
              }
              if (
                aiErr instanceof Error &&
                /DB_403_PERMISSION_DENIED|CLIENT_COMMIT_FAILED|QUOTA_COMMIT_NOT_VERIFIED|QUOTA_RECORD_FAILED|কোটা আপডেট করা যায়নি/i.test(
                  aiErr.message
                )
              ) {
                throw aiErr;
              }
              if (hasOwnGeminiKey) {
                throw aiErr;
              }
              if (!isUnlimited) {
                if (!onConsumeLocalVideo || !(await onConsumeLocalVideo())) {
                  throw new QuotaExceededError(
                    `এই মাসের ${monthlyFreeVideoLimit}টি ভিডিও লিমিট শেষ হয়ে গেছে! আনলিমিটেড ভিডিও বানাতে আলাদা ভিডিও প্রো সাবস্ক্রিপশন নিন।`
                  );
                }
              } else {
                onRecordActivity?.(1);
              }
              usedLocalFallback = true;
              scene = await buildFallbackScene(tasks[i].prompt, nonce, batchAvoid.slice(-8), batchPaletteKeys, requestId);
            }
          }
          const effectiveVm: MotionVisualMatch = mode === 'image' ? visualMatch : 'remix';
          scene = pickMostUniqueScene(
            scene,
            useRefImg,
            effectiveVm,
            tasks[i].prompt,
            batchFingerprints,
            batchVectorSigs,
            batchCameraModes,
            batchArtStyles,
            batchPaletteKeys,
            !usedLocalFallback
          );
          if (isValidVectorScene(scene.vectorScene)) {
            const sig = getVectorSceneSignature(scene.vectorScene);
            batchVectorSigs.unshift(sig);
            batchCameraModes.unshift(sig.cameraMode);
            batchArtStyles.unshift(sig.artStyle);
            saveRecentVectorSignature(sig);
          }
          batchAvoid.push(scene.archetype);
          batchTitles.push(scene.title);
          batchPaletteKeys.push(paletteFamilyKey(scene.palette));
          batchFingerprints.unshift({
            id: `batch-${i}-${nonce}`,
            title: scene.title,
            archetype: scene.archetype,
            heroSubject: scene.heroSubject,
            palette: scene.palette,
            copySpaceSide: scene.copySpaceSide,
            layoutVariant: scene.layoutVariant,
            dHash: computeSceneDHash(scene, useRefImg, effectiveVm, renderOverrides),
            exportedAt: new Date().toISOString(),
          });
          const draft = pushDraft(scene, {
            mode,
            visualMatch: effectiveVm,
            prompt: tasks[i].prompt,
            notes: notes.trim(),
            refImg: useRefImg,
          });
          entitledSceneIdsRef.current.add(draft.id);
          lastScene = scene;
          lastDraftId = draft.id;
        }

        if (lastScene) {
          setActiveScene(lastScene);
          setActiveVisualMatch(mode === 'image' ? visualMatch : 'remix');
          setActiveRefImage(useRefImg);
          setActiveDraftId(lastDraftId);
          setIsPlaying(true);
          phaseRef.current = 0;
          setProgress(0);
          resetTuning();
          onToast(
            usedLocalFallback
              ? `${tasks.length}টি 4K মোশন লুপ লোকাল ইঞ্জিনে তৈরি হয়ে সেভ হয়েছে!`
              : `${tasks.length}টি 4K মোশন লুপ Recent Drafts-এ সেভ হয়েছে!`,
            usedLocalFallback ? 'info' : 'success'
          );
        }
      }
    } catch (err) {
      if (err instanceof QuotaExceededError) {
        onQuotaExceeded(err.message);
        setErrorMsg(err.message);
      } else {
        const msg = err instanceof Error ? err.message : 'মোশন তৈরি করা যায়নি।';
        setErrorMsg(msg);
        onToast(msg, 'error');
      }
    } finally {
      setGenerating(false);
      setGeneratingLabel('');
    }
  };

  const handleRestoreDraft = (draft: MotionDraft) => {
    setActiveScene(draft.scene);
    setActiveDraftId(draft.id);
    setActiveVisualMatch(draft.visualMatch === 'exact' && refHtmlImage ? 'exact' : 'remix');
    setActiveRefImage(draft.visualMatch === 'exact' && refHtmlImage ? refHtmlImage : null);
    setPrompt(draft.prompt || '');
    setIsPlaying(true);
    phaseRef.current = 0;
    setProgress(0);
    setLastExportInfo(null);
    setErrorMsg(null);
    resetTuning();
    onToast(`"${draft.title}" লোড হয়েছে।`, 'info');
  };

  const handleRestorePreset = (preset: (typeof STARTER_MOTION_SCENES)[number]) => {
    setActiveScene(preset.scene);
    setActiveDraftId(preset.id);
    setActiveVisualMatch('remix');
    setActiveRefImage(null);
    setPrompt(preset.prompt);
    setIsPlaying(true);
    phaseRef.current = 0;
    setProgress(0);
    setLastExportInfo(null);
    setErrorMsg(null);
    resetTuning();
  };

  const handleExportVideo = async () => {
    if (!activeScene || exporting) return;
    const isEntitled = Boolean(activeDraftId && entitledSceneIdsRef.current.has(activeDraftId));
    if (!isUnlimited && !isEntitled && remainingFreeVideos !== undefined && remainingFreeVideos <= 0) {
      const msg = `এই মাসের ${monthlyFreeVideoLimit}টি ফ্রি ভিডিও লিমিট শেষ হয়ে গেছে! আনলিমিটেড ভিডিও এক্সপোর্ট করতে ভিডিও প্রো পাস-কি নিন।`;
      setErrorMsg(msg);
      onQuotaExceeded(msg);
      return;
    }
    const ctrl = new AbortController();
    exportAbortRef.current = ctrl;
    setExporting(true);
    setExportProgress(0);
    setExportLabel(`${RESOLUTION_MAP[resolution].label} · ${QUALITY_PRESET_MAP[qualityPreset].shortLabel}`);
    setExportSubLabel('ফ্রেম-বাই-ফ্রেম হাই-বিটরেট এনকোডার শুরু হচ্ছে...');
    try {
      const res = await exportMotionVideo({
        scene: activeScene,
        resolution,
        quality: qualityPreset,
        durationSec,
        fps,
        referenceImage: activeRefImage,
        visualMatch: activeVisualMatch,
        overrides: renderOverrides,
        onProgress: (fraction, text) => {
          setExportProgress(fraction);
          if (text) setExportSubLabel(text);
        },
        signal: ctrl.signal,
      });
      // Enforce video credit for non-entitled scenes and record live export activity for unlimited presets/re-exports
      if (!isUnlimited) {
        if (isEntitled && activeDraftId) {
          entitledSceneIdsRef.current.delete(activeDraftId);
        } else if (!onConsumeLocalVideo || !(await onConsumeLocalVideo())) {
          const msg = `এই মাসের ${monthlyFreeVideoLimit}টি ফ্রি ভিডিও লিমিট শেষ হয়ে গেছে! আনলিমিটেড ভিডিও এক্সপোর্ট করতে ভিডিও প্রো পাস-কি নিন।`;
          setErrorMsg(msg);
          onQuotaExceeded(msg);
          return;
        }
      } else if (isEntitled && activeDraftId) {
        entitledSceneIdsRef.current.delete(activeDraftId);
      } else {
        onRecordActivity?.(1);
      }
      const filename = `${slugifyMotionTitle(activeScene.title)}-${resolution}-${res.bitrateMbps}mbps-${durationSec}s.${res.ext}`;
      downloadBlob(res.blob, filename);
      const exportHash = computeSceneDHash(activeScene, activeRefImage, activeVisualMatch, renderOverrides);
      const updatedPrints = saveMotionFingerprint({
        id: activeDraftId || `exp-${Date.now()}`,
        title: activeScene.title,
        archetype: activeScene.archetype,
        heroSubject: activeScene.heroSubject,
        palette: activeScene.palette,
        copySpaceSide: activeScene.copySpaceSide,
        layoutVariant: activeScene.layoutVariant,
        dHash: exportHash,
        exportedAt: new Date().toISOString(),
      });
      setFingerprints(updatedPrints);
      const mb = (res.blob.size / (1024 * 1024)).toFixed(1);
      const summary = `${res.width}×${res.height} · ${mb} MB · ${res.bitrateMbps} Mbps · ${res.frameCount} ফ্রেম · ${res.encoderName}`;
      setLastExportInfo(summary);
      onToast(`ডাউনলোড সম্পন্ন: ${mb} MB (.${res.ext}, ${res.bitrateMbps} Mbps)! ফিঙ্গারপ্রিন্ট সেভ হয়েছে।`, 'success');
    } catch (err) {
      if (!(err instanceof DOMException && err.name === 'AbortError')) {
        onToast(err instanceof Error ? err.message : 'ভিডিও এক্সপোর্ট ব্যর্থ হয়েছে।', 'error');
      }
    } finally {
      setExporting(false);
      setExportProgress(0);
      setExportLabel('');
      setExportSubLabel('');
      exportAbortRef.current = null;
    }
  };

  const handleBulkExport = async () => {
    if (drafts.length === 0 || exporting) return;
    const targets = drafts.slice(0, 5);
    if (!isUnlimited) {
      const unentitledCount = targets.filter((d) => !entitledSceneIdsRef.current.has(d.id)).length;
      if (remainingFreeVideos !== undefined && unentitledCount > remainingFreeVideos) {
        const msg = `এই মাসে আর মাত্র ${remainingFreeVideos}টি ফ্রি ভিডিও বাকি আছে। ${targets.length}টি একসাথে এক্সপোর্ট করতে ভিডিও প্রো পাস-কি নিন।`;
        setErrorMsg(msg);
        onQuotaExceeded(msg);
        return;
      }
    }
    const ctrl = new AbortController();
    exportAbortRef.current = ctrl;
    setExporting(true);
    try {
      let exportedCount = 0;
      let unlimitedActivityCount = 0;
      for (let i = 0; i < targets.length; i++) {
        const d = targets[i];
        const isEntitled = entitledSceneIdsRef.current.has(d.id);
        setExportLabel(`বাল্ক ভিডিও (${i + 1}/${targets.length}): ${d.title}`);
        setExportProgress(0);
        const res = await exportMotionVideo({
          scene: d.scene,
          resolution,
          quality: qualityPreset,
          durationSec,
          fps,
          onProgress: (fraction, text) => {
            setExportProgress(fraction);
            if (text) setExportSubLabel(text);
          },
          signal: ctrl.signal,
        });
        if (!isUnlimited) {
          if (isEntitled) {
            entitledSceneIdsRef.current.delete(d.id);
          } else if (!onConsumeLocalVideo || !(await onConsumeLocalVideo())) {
            const msg = `এই মাসের ${monthlyFreeVideoLimit}টি ফ্রি ভিডিও লিমিট শেষ হয়ে গেছে!`;
            setErrorMsg(msg);
            onQuotaExceeded(msg);
            break;
          }
        } else if (isEntitled) {
          entitledSceneIdsRef.current.delete(d.id);
        } else {
          unlimitedActivityCount += 1;
        }
        downloadBlob(res.blob, `${slugifyMotionTitle(d.title)}-${resolution}-${res.bitrateMbps}mbps.${res.ext}`);
        exportedCount++;
        const dHash = computeSceneDHash(d.scene);
        const updatedPrints = saveMotionFingerprint({
          id: d.id,
          title: d.scene.title,
          archetype: d.scene.archetype,
          heroSubject: d.scene.heroSubject,
          palette: d.scene.palette,
          copySpaceSide: d.scene.copySpaceSide,
          dHash,
          exportedAt: new Date().toISOString(),
        });
        setFingerprints(updatedPrints);
      }
      if (unlimitedActivityCount > 0) {
        onRecordActivity?.(unlimitedActivityCount);
      }
      if (exportedCount > 0) {
        onToast(`${exportedCount}টি স্টুডিও ভিডিও এক্সপোর্ট সম্পন্ন হয়েছে!`, 'success');
      }
    } catch (err) {
      if (!(err instanceof DOMException && err.name === 'AbortError')) {
        onToast(err instanceof Error ? err.message : 'বাল্ক এক্সপোর্ট ব্যর্থ হয়েছে।', 'error');
      }
    } finally {
      setExporting(false);
      setExportProgress(0);
      setExportLabel('');
      setExportSubLabel('');
      exportAbortRef.current = null;
    }
  };

  const handleExportStill = async () => {
    if (!activeScene) return;
    try {
      const blob = await exportMotionStillPng(
        activeScene,
        resolution,
        phaseRef.current,
        activeRefImage,
        activeVisualMatch,
        renderOverrides
      );
      downloadBlob(blob, `${slugifyMotionTitle(activeScene.title)}-${resolution}-still.png`);
      onRecordActivity?.(1);
      onToast(`${resolution.toUpperCase()} Still PNG ডাউনলোড হয়েছে!`, 'success');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'PNG এক্সপোর্ট ব্যর্থ হয়েছে।', 'error');
    }
  };

  const handleSaveCurrentDraft = () => {
    if (!activeScene) return;
    const draft = pushDraft(activeScene, {
      mode,
      visualMatch: activeVisualMatch,
      prompt: prompt.trim(),
      notes: notes.trim(),
      refImg: activeRefImage,
    });
    setActiveDraftId(draft.id);
    onToast('Recent Drafts-এ সেভ হয়েছে!', 'success');
  };

  const combinedDraftCount = drafts.length + STARTER_MOTION_SCENES.length;
  const hasOwnGeminiKey = useMemo(() => {
    if (userApiKey.trim().length >= 20) return true;
    try {
      return getUserGeminiApiKeys().activeKeys.length > 0;
    } catch {
      return false;
    }
  }, [userApiKey]);

  return (
    <div className="space-y-4">
      {/* Studio Top Bar */}
      <div className="surface-card rounded-2xl px-4 py-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <img
            src="/brand-icon.png"
            alt="Motion LOOM 4K"
            className="w-8 h-8 rounded-lg object-cover shrink-0 border border-emerald-500/45"
          />
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-sm font-bold tracking-tight text-emerald-700 dark:text-emerald-400">
              Motion LOOM
            </span>
            <span className="px-1.5 py-0.5 rounded bg-emerald-600 dark:bg-emerald-500 text-white text-[10px] font-bold">
              4K
            </span>
            <span
              className={`px-2 py-0.5 rounded-md border text-[11px] font-semibold ${
                hasWebCodecs
                  ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-700 dark:text-emerald-300'
                  : 'bg-surface-subtle border-line text-accent-text'
              }`}
            >
              {hasWebCodecs ? 'Studio H.264 MP4 (Frame-Accurate)' : '4K Seamless Motion'}
            </span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => onOpenApiKeyModal?.()}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-[11px] font-semibold cursor-pointer transition-colors whitespace-nowrap ${
              hasOwnGeminiKey
                ? 'bg-emerald-500/8 border-emerald-600/30 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-500/15'
                : 'border-amber-600/35 bg-amber-500/10 hover:bg-amber-500/18 text-amber-800 dark:text-amber-200'
            }`}
          >
            <KeyRound className="w-3.5 h-3.5" aria-hidden="true" />
            {hasOwnGeminiKey ? 'API Ready ✓' : 'Set API'}
          </button>
          <button
            type="button"
            disabled={drafts.length === 0 || exporting}
            onClick={() => void handleBulkExport()}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-surface hover:bg-surface-hover disabled:opacity-45 border border-line text-xs font-medium text-ink cursor-pointer transition-colors"
          >
            <Layers className="w-3.5 h-3.5 text-ink-secondary" />
            Bulk Export ({Math.min(drafts.length, 5)})
          </button>
          <button
            type="button"
            disabled={!hasWorkspaceData || generating}
            onClick={() => handleResetWorkspace(false)}
            title="ইমেজ, প্রম্পট ও বর্তমান ভিডিও ক্লিয়ার করে নতুন কাজ শুরু করুন"
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-rose-500/10 hover:bg-rose-500/20 disabled:opacity-40 border border-rose-500/35 text-xs font-semibold text-rose-700 dark:text-rose-300 cursor-pointer transition-colors"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            ক্লিয়ার / নতুন কাজ
          </button>
        </div>
      </div>

      {/* 3-Column Motion Studio Workspace */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 items-start">
        {/* LEFT PANEL: Controls */}
        <aside className="xl:col-span-3 space-y-3.5">
          <div className="surface-card rounded-2xl p-4 space-y-3.5">
            {/* Single / Bulk Switch */}
            <div className="grid grid-cols-2 rounded-lg bg-surface-subtle p-1 border border-line">
              {(['single', 'bulk'] as const).map((bm) => (
                <button
                  key={bm}
                  type="button"
                  onClick={() => setBatchMode(bm)}
                  className={`py-1.5 rounded-md text-xs font-semibold transition-colors cursor-pointer ${
                    batchMode === bm
                      ? 'cosmic-pill-violet'
                      : 'text-ink-muted hover:text-ink'
                  }`}
                >
                  {bm === 'single' ? 'Single' : 'Bulk'}
                </button>
              ))}
            </div>

            {/* Image to Motion / Text to Motion */}
            <div className="grid grid-cols-2 rounded-lg bg-surface-subtle p-1 border border-line gap-1">
              <button
                type="button"
                onClick={() => setMode('image')}
                className={`inline-flex items-center justify-center gap-1.5 py-1.5 px-2 rounded-md text-[11px] font-semibold cursor-pointer transition-colors ${
                  mode === 'image'
                    ? 'bg-surface text-ink border border-line-strong shadow-xs'
                    : 'text-ink-muted hover:text-ink border border-transparent'
                }`}
              >
                <ImageIcon className="w-3.5 h-3.5" />
                Image to Motion
              </button>
              <button
                type="button"
                onClick={() => setMode('text')}
                className={`inline-flex items-center justify-center gap-1.5 py-1.5 px-2 rounded-md text-[11px] font-semibold cursor-pointer transition-colors ${
                  mode === 'text'
                    ? 'bg-surface text-ink border border-line-strong shadow-xs'
                    : 'text-ink-muted hover:text-ink border border-transparent'
                }`}
              >
                <Type className="w-3.5 h-3.5" />
                Text to Motion
              </button>
            </div>

            {/* Image Dropzone */}
            {mode === 'image' && (
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <label className="block text-[11px] font-semibold text-ink-muted">
                    Reference Image
                  </label>
                  {refFileInfo && (
                    <button
                      type="button"
                      disabled={generating || exporting}
                      onClick={() => handleClearReferenceImage(true)}
                      className="inline-flex items-center gap-1 text-[10.5px] font-semibold text-rose-600 dark:text-rose-400 hover:underline disabled:opacity-45 cursor-pointer"
                    >
                      <Trash2 className="w-3 h-3" />
                      ইমেজ ডিলিট
                    </button>
                  )}
                </div>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) void handleImageFile(f);
                    e.target.value = '';
                  }}
                />
                {refFileInfo ? (
                  <div className="space-y-2">
                    <div className="relative rounded-lg overflow-hidden border border-accent/60 bg-surface-subtle">
                      <img
                        src={refFileInfo.dataUrl}
                        alt="Reference"
                        className="w-full h-32 object-cover"
                      />
                      <button
                        type="button"
                        disabled={generating || exporting}
                        onClick={() => handleClearReferenceImage(true)}
                        aria-label="Delete reference image"
                        title="ইমেজ ডিলিট করুন"
                        className="absolute top-1.5 right-1.5 p-1 rounded-md bg-black/75 hover:bg-rose-600 text-white disabled:opacity-45 cursor-pointer transition-colors"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                      <div className="absolute inset-x-0 bottom-0 bg-black/75 backdrop-blur-xs px-2.5 py-1.5 flex items-center justify-between gap-2">
                        <span className="text-[10.5px] font-medium text-white truncate">
                          {refFileInfo.name}
                        </span>
                      </div>
                    </div>
                    <div className="grid grid-cols-2 gap-1.5">
                      <button
                        type="button"
                        disabled={generating || exporting}
                        onClick={() => fileInputRef.current?.click()}
                        className="inline-flex items-center justify-center gap-1 py-1.5 px-2 rounded-lg border border-line bg-surface-subtle hover:border-accent hover:text-accent-text disabled:opacity-45 text-[11px] font-semibold text-ink cursor-pointer transition-colors"
                      >
                        <Upload className="w-3 h-3" />
                        ইমেজ বদলান
                      </button>
                      <button
                        type="button"
                        disabled={generating || exporting}
                        onClick={() => handleClearReferenceImage(true)}
                        className="inline-flex items-center justify-center gap-1 py-1.5 px-2 rounded-lg border border-rose-500/40 bg-rose-500/12 hover:bg-rose-600 hover:text-white disabled:opacity-45 text-[11px] font-semibold text-rose-700 dark:text-rose-300 cursor-pointer transition-colors"
                      >
                        <Trash2 className="w-3 h-3" />
                        ডিলিট করুন
                      </button>
                    </div>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    onDragOver={(e) => {
                      e.preventDefault();
                      setDragOver(true);
                    }}
                    onDragLeave={() => setDragOver(false)}
                    onDrop={(e) => {
                      e.preventDefault();
                      setDragOver(false);
                      const f = e.dataTransfer.files?.[0];
                      if (f) void handleImageFile(f);
                    }}
                    className={`w-full rounded-lg border-2 border-dashed px-3 py-6 text-center transition-colors cursor-pointer ${
                      dragOver
                        ? 'border-accent bg-accent-soft'
                        : 'border-line bg-surface-subtle hover:border-accent/70'
                    }`}
                  >
                    <Upload className="w-5 h-5 mx-auto text-accent-text mb-1.5" />
                    <p className="text-xs font-semibold text-ink">
                      Drop image, browse, or Ctrl+V
                    </p>
                    <p className="text-[10px] text-ink-muted mt-0.5">PNG, JPG, or WebP</p>
                  </button>
                )}

                {/* Visual Match */}
                <div className="space-y-1.5 pt-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-semibold text-ink-muted">Visual Match</span>
                    <div className="inline-flex rounded-md bg-surface-subtle border border-line p-0.5">
                      {(
                        [
                          { id: 'remix', label: 'Creative Remix' },
                          { id: 'exact', label: 'Exact Match' },
                        ] as const
                      ).map((vm) => (
                        <button
                          key={vm.id}
                          type="button"
                          onClick={() => setVisualMatch(vm.id)}
                          className={`px-2 py-1 rounded text-[10px] font-bold cursor-pointer ${
                            visualMatch === vm.id
                              ? 'bg-accent text-accent-ink'
                              : 'text-ink-muted hover:text-ink'
                          }`}
                        >
                          {vm.label}
                        </button>
                      ))}
                    </div>
                  </div>
                  <p className="text-[10px] leading-snug text-ink-muted">
                    {visualMatch === 'remix'
                      ? 'স্টক অ্যাপ্রুভালের জন্য সেরা: ইমেজের কালার, ফোকাল ও মুড ধরে একদম নতুন ইউনিক 4K ভিডিও তৈরি করে—Similar রিজেকশন আসে না।'
                      : 'মূল ইমেজের ওপর সিনেমাটিক লাইট-লিক, বোকেহ ও প্যারালাক্স মোশন যোগ করে (সতর্কতা: একই ছবি বারবার দিলে স্টক সাইটে Similar আসতে পারে)।'}
                  </p>
                </div>

                {batchMode === 'bulk' && (
                  <div className="flex items-center justify-between gap-2 pt-1">
                    <span className="text-[11px] font-semibold text-ink-muted">Variations</span>
                    <div className="inline-flex gap-1">
                      {[2, 3, 4].map((n) => (
                        <button
                          key={n}
                          type="button"
                          onClick={() => setBulkVariations(n)}
                          className={`w-7 h-7 rounded text-xs font-bold border cursor-pointer ${
                            bulkVariations === n
                              ? 'bg-accent border-accent text-accent-ink'
                              : 'bg-surface-subtle border-line text-ink-muted'
                          }`}
                        >
                          {n}
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* Text Prompt */}
            {mode === 'text' && (
              <div className="space-y-2.5">
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="block text-[11px] font-semibold text-ink-muted">
                      Motion Style
                    </span>
                    <span className="text-[10px] text-ink-muted">প্রম্পট অনুযায়ী কাস্টম ভেক্টর</span>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {MOTION_ART_STYLES.map((st) => {
                      const active = artStyle === st.id;
                      return (
                        <button
                          key={st.id}
                          type="button"
                          onClick={() => {
                            setArtStyle(st.id);
                            setArtStyleLocked(true);
                          }}
                          className={`px-2.5 py-1 rounded-lg border text-[11px] font-semibold transition-all cursor-pointer ${
                            active
                              ? 'bg-gradient-to-r from-sky-600 to-indigo-600 border-sky-400/60 text-white shadow-sm'
                              : 'bg-surface-subtle border-line text-ink-secondary hover:text-ink hover:border-accent/50'
                          }`}
                        >
                          {st.label}
                        </button>
                      );
                    })}
                  </div>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <label className="block text-[11px] font-semibold text-ink-muted">
                    {batchMode === 'bulk' ? 'Prompts (প্রতি লাইনে ১টি, সর্বোচ্চ ৬টি)' : 'Motion Prompt'}
                  </label>
                  {(batchMode === 'bulk' ? bulkPrompts : prompt).trim() && (
                    <button
                      type="button"
                      onClick={() => (batchMode === 'bulk' ? setBulkPrompts('') : setPrompt(''))}
                      className="text-[10px] font-semibold text-ink-muted hover:text-rose-600 dark:hover:text-rose-400 cursor-pointer"
                    >
                      ক্লিয়ার
                    </button>
                  )}
                </div>
                {batchMode === 'bulk' ? (
                  <textarea
                    rows={4}
                    value={bulkPrompts}
                    onChange={(e) => setBulkPrompts(e.target.value)}
                    placeholder="প্রতি লাইনে একটি করে মোশন ব্যাকগ্রাউন্ড প্রম্পট লিখুন..."
                    className="w-full rounded-lg border border-line bg-surface-subtle px-3 py-2 text-xs text-ink resize-none"
                  />
                ) : (
                  <>
                    <textarea
                      rows={3}
                      value={prompt}
                      onChange={(e) => setPrompt(e.target.value)}
                      placeholder="যেমন: Futuristic cyber AI network with glowing cyan neon ribbons, stars and rings..."
                      className="w-full rounded-lg border border-line bg-surface-subtle px-3 py-2 text-xs text-ink resize-none"
                    />
                    <div className="flex flex-wrap gap-1">
                      {QUICK_PROMPTS.map((qp) => (
                        <button
                          key={qp.tag}
                          type="button"
                          onClick={() => setPrompt(qp.text)}
                          className="text-[10px] font-semibold px-2 py-0.5 rounded bg-surface-subtle border border-line text-ink-muted hover:text-accent-text hover:border-accent/60 cursor-pointer"
                        >
                          {qp.tag}
                        </button>
                      ))}
                    </div>
                  </>
                )}
              </div>
            )}

            {/* Scene Type (12 Visual Archetypes) */}
            <div className="space-y-1">
              <label className="block text-[11px] font-semibold text-ink-muted">
                Scene Visual Type (12 Styles)
              </label>
              <select
                value={archetypePreference}
                onChange={(e) => setArchetypePreference(e.target.value as MotionArchetype | 'auto')}
                className="w-full rounded-lg border border-line bg-surface-subtle px-2.5 py-1.5 text-[11px] font-semibold text-ink"
              >
                <option value="auto">Auto — AI প্রম্পট অনুযায়ী বাছবে</option>
                {ALL_MOTION_ARCHETYPES.map((arch) => (
                  <option key={arch} value={arch}>
                    {ARCHETYPE_LABELS[arch]}
                  </option>
                ))}
              </select>
            </div>

            {/* Hero Focal Subject (boosts prompt match to ~90%) */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <div className="space-y-1">
                <label className="block text-[10px] font-semibold text-ink-muted">
                  Focal Hero Subject
                </label>
                <select
                  value={heroSubjectPreference}
                  onChange={(e) => setHeroSubjectPreference(e.target.value as MotionHeroSubject | 'auto')}
                  className="w-full rounded-lg border border-line bg-surface-subtle px-2 py-1.5 text-[10px] font-semibold text-ink"
                >
                  <option value="auto">Auto (AI Decides)</option>
                  {ALL_HERO_SUBJECTS.map((subj) => (
                    <option key={subj} value={subj}>
                      {HERO_SUBJECT_LABELS[subj]}
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-1">
                <label className="block text-[10px] font-semibold text-ink-muted">
                  Copy Space
                </label>
                <select
                  value={copySpacePreference}
                  onChange={(e) => setCopySpacePreference(e.target.value as CopySpaceSide | 'auto')}
                  className="w-full rounded-lg border border-line bg-surface-subtle px-2 py-1.5 text-[10px] font-semibold text-ink"
                >
                  <option value="auto">Auto / Prompt</option>
                  {(['none', 'left', 'right', 'center'] as CopySpaceSide[]).map((side) => (
                    <option key={side} value={side}>
                      {COPY_SPACE_LABELS[side]}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Motion Style Pills */}
            <div className="space-y-1.5">
              <span className="block text-[11px] font-semibold text-ink-muted">Motion Style</span>
              <div className="flex flex-wrap gap-1.5">
                {STYLE_OPTIONS.map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setMotionStyle(opt.id)}
                    className={`px-2.5 py-1 rounded-md text-[11px] font-semibold border cursor-pointer ${
                      motionStyle === opt.id
                        ? 'bg-accent border-accent text-accent-ink'
                        : 'bg-surface-subtle border-line text-ink-muted hover:text-ink'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Motion Notes */}
            <div className="space-y-1">
              <div className="flex items-center justify-between gap-2">
                <label className="block text-[11px] font-semibold text-ink-muted">
                  Motion Notes (Optional)
                </label>
                {notes && (
                  <button
                    type="button"
                    onClick={() => setNotes('')}
                    className="text-[10px] font-semibold text-ink-muted hover:text-rose-600 dark:hover:text-rose-400 cursor-pointer"
                  >
                    ক্লিয়ার
                  </button>
                )}
              </div>
              <input
                type="text"
                maxLength={250}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="যেমন: golden bokeh, rotating rings, glowing rays..."
                className="w-full rounded-lg border border-line bg-surface-subtle px-3 py-1.5 text-xs text-ink"
              />
            </div>

            {/* Studio Export Settings */}
            <div className="space-y-2.5 pt-2 border-t border-line">
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-[10px] font-semibold text-ink-muted">
                    Video Quality / Bitrate
                  </label>
                  <span className="text-[10px] font-mono text-emerald-700 dark:text-emerald-300 font-bold">
                    ~{estimatedMb} MB MP4
                  </span>
                </div>
                <select
                  value={qualityPreset}
                  onChange={(e) => setQualityPreset(e.target.value as MotionQualityPreset)}
                  className="w-full rounded-md border border-line bg-surface-subtle px-2 py-1.5 text-[11px] font-semibold text-ink"
                >
                  {(Object.keys(QUALITY_PRESET_MAP) as MotionQualityPreset[]).map((k) => (
                    <option key={k} value={k}>
                      {QUALITY_PRESET_MAP[k].label}
                    </option>
                  ))}
                </select>
                <p className="text-[10px] text-ink-muted mt-1">
                  {QUALITY_PRESET_MAP[qualityPreset].desc}
                </p>
              </div>

              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label className="block text-[10px] text-ink-muted mb-1">Resolution</label>
                  <select
                    value={resolution}
                    onChange={(e) => setResolution(e.target.value as MotionResolution)}
                    className="w-full rounded-md border border-line bg-surface-subtle px-1.5 py-1.5 text-[11px] font-semibold text-ink"
                  >
                    <option value="4k">4K UHD</option>
                    <option value="1080p">1080p HD</option>
                    <option value="720p">720p</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[10px] text-ink-muted mb-1">Duration</label>
                  <select
                    value={durationSec}
                    onChange={(e) => setDurationSec(Number(e.target.value))}
                    className="w-full rounded-md border border-line bg-surface-subtle px-1.5 py-1.5 text-[11px] font-semibold text-ink"
                  >
                    <option value={5}>5 sec</option>
                    <option value={6}>6 sec</option>
                    <option value={8}>8 sec</option>
                    <option value={10}>10 sec</option>
                    <option value={15}>15 sec</option>
                    <option value={20}>20 sec</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[10px] text-ink-muted mb-1">FPS</label>
                  <select
                    value={fps}
                    onChange={(e) => setFps(Number(e.target.value) === 60 ? 60 : 30)}
                    className="w-full rounded-md border border-line bg-surface-subtle px-1.5 py-1.5 text-[11px] font-semibold text-ink"
                  >
                    <option value={30}>30 FPS</option>
                    <option value={60}>60 FPS</option>
                  </select>
                </div>
              </div>
            </div>

            {errorMsg && (
              <div className="rounded-lg border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-[11px] text-rose-800 dark:text-rose-200">
                {errorMsg}
              </div>
            )}

            {!isUnlimited && remainingFreeVideos !== undefined && (
              <div className="space-y-2">
                <p className="text-[11px] text-ink-muted flex items-center justify-between gap-2 tabular-nums">
                  <span>মাসিক ফ্রি ভিডিও কোটা:</span>
                  <span className={remainingFreeVideos > 0 ? 'font-semibold text-ink' : 'font-semibold text-rose-600 dark:text-rose-400'}>
                    {remainingFreeVideos} / {monthlyFreeVideoLimit} বাকি
                  </span>
                </p>
                {remainingFreeVideos <= 0 && (
                  <div className="rounded-xl border border-amber-500/50 bg-amber-500/12 p-3 space-y-2">
                    <div className="flex items-start gap-2">
                      <Lock className="w-4 h-4 text-amber-700 dark:text-amber-300 shrink-0 mt-0.5" aria-hidden="true" />
                      <div className="min-w-0 space-y-0.5">
                        <p className="text-[11.5px] font-extrabold text-amber-900 dark:text-amber-200">
                          {monthlyFreeVideoLimit === 0
                            ? 'ফ্রি ভিডিও বন্ধ — প্রো প্রয়োজন'
                            : `এই মাসের ${monthlyFreeVideoLimit}টি ফ্রি ভিডিও শেষ!`}
                        </p>
                        <p className="text-[10.5px] text-ink-secondary leading-relaxed">
                          আরও 4K ভিডিও তৈরি ও এক্সপোর্ট করতে ভিডিও প্রো পাস-কি নিন।
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        onQuotaExceeded(
                          monthlyFreeVideoLimit === 0
                            ? 'ফ্রি অ্যাকাউন্টে ভিডিও তৈরি বন্ধ আছে। আনলিমিটেড 4K ভিডিও বানাতে ভিডিও প্রো নিন।'
                            : `এই মাসের ${monthlyFreeVideoLimit}টি ফ্রি ভিডিও লিমিট শেষ হয়ে গেছে! আনলিমিটেড 4K ভিডিও বানাতে ভিডিও প্রো নিন।`
                        )
                      }
                      className="w-full inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg bg-amber-500 hover:bg-amber-600 text-slate-950 text-[11.5px] font-extrabold cursor-pointer transition-colors"
                    >
                      <Crown className="w-3.5 h-3.5" aria-hidden="true" />
                      ভিডিও প্রো নিন (আনলিমিটেড)
                    </button>
                  </div>
                )}
              </div>
            )}

            {/* Primary Generate CTA */}
            <button
              type="button"
              disabled={generating || exporting}
              onClick={() => void handleGenerate()}
              className={`w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl disabled:opacity-50 text-xs font-bold cursor-pointer transition-colors ${
                !isUnlimited && remainingFreeVideos !== undefined && remainingFreeVideos <= 0
                  ? 'bg-amber-500 hover:bg-amber-600 text-slate-950'
                  : 'bg-emerald-600 hover:bg-emerald-700 active:bg-emerald-800 dark:bg-emerald-600 dark:hover:bg-emerald-500 text-white'
              }`}
            >
              {generating ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  {generatingLabel || 'তৈরি হচ্ছে...'}
                </>
              ) : !isUnlimited && remainingFreeVideos !== undefined && remainingFreeVideos <= 0 ? (
                <>
                  <Crown className="w-4 h-4" />
                  ভিডিও প্রো আনলক করুন
                </>
              ) : (
                <>
                  <Sparkles className="w-4 h-4" />
                  {mode === 'image' ? 'Generate Motion from Image' : 'Generate Motion from Prompt'}
                </>
              )}
            </button>

            {hasWorkspaceData && (
              <button
                type="button"
                disabled={generating || exporting}
                onClick={() => handleResetWorkspace(false)}
                className="w-full inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-xl border border-rose-500/35 bg-rose-500/10 hover:bg-rose-600 hover:text-white disabled:opacity-45 text-rose-700 dark:text-rose-300 text-xs font-semibold cursor-pointer transition-colors"
              >
                <Trash2 className="w-3.5 h-3.5" />
                সব ক্লিয়ার করে নতুন শুরু করুন
              </button>
            )}
          </div>
        </aside>

        {/* CENTER STAGE: Live 4K Motion Canvas */}
        <section className="xl:col-span-6 space-y-3.5">
          {!activeScene ? (
            <div className="cosmic-dropzone rounded-2xl aspect-video flex flex-col items-center justify-center p-8 text-center">
              <div className="cosmic-icon-glow w-14 h-14 rounded-2xl flex items-center justify-center text-cyan-600 dark:text-cyan-200 text-xl font-black mb-4">
                M
              </div>
              <h2 className="text-lg font-extrabold text-ink">Your motion canvas is ready</h2>
              <p className="text-xs text-ink-muted max-w-md mt-1.5">
                বাম পাশ থেকে প্রম্পট লিখে বা রেফারেন্স ইমেজ দিয়ে সাথে সাথে মাল্টি-লেয়ার{' '}
                <strong className="text-cyan-600 dark:text-cyan-300">4K H.264 MP4</strong> (~{estimatedMb} MB @{' '}
                {QUALITY_PRESET_MAP[qualityPreset].shortLabel}) স্টুডিও ভিডিও তৈরি করুন।
              </p>
              <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5">
                <button
                  type="button"
                  onClick={() => handleRestorePreset(GOLD_LED_TUNNEL_PRESET)}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-xs font-bold text-slate-950 bg-gradient-to-r from-amber-300 via-yellow-400 to-amber-500 hover:brightness-110 shadow-lg shadow-amber-500/25 cursor-pointer transition-all"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  গোল্ডেন LED টানেল দেখুন
                </button>
                <button
                  type="button"
                  onClick={() => handleRestorePreset(STARTER_MOTION_SCENES[1])}
                  className="cosmic-cta inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-xs font-bold text-white cursor-pointer transition-all"
                >
                  <Play className="w-3.5 h-3.5" />
                  ডেমো 4K সিন দেখুন
                </button>
              </div>
            </div>
          ) : (
            <div className="surface-card rounded-2xl overflow-hidden">
              {/* Live 16:9 Canvas Viewport */}
              <div className="relative aspect-video bg-black">
                <canvas
                  ref={canvasRef}
                  width={1280}
                  height={720}
                  className="w-full h-full block"
                />
                <div className="absolute top-2.5 left-2.5 flex flex-wrap items-center gap-1.5">
                  <span className="px-2 py-0.5 rounded bg-black/70 backdrop-blur-sm border border-white/15 text-[10px] font-bold text-teal-200">
                    SEAMLESS LOOP · {durationSec}s · {fps} FPS
                  </span>
                  <span className="px-2 py-0.5 rounded bg-black/70 backdrop-blur-sm border border-emerald-400/40 text-[10px] font-mono font-bold text-emerald-300">
                    {resolution.toUpperCase()} · {QUALITY_PRESET_MAP[qualityPreset].shortLabel} · ~{estimatedMb} MB
                  </span>
                </div>

                {exporting && (
                  <div className="absolute inset-0 bg-slate-950/85 backdrop-blur-xs flex flex-col items-center justify-center p-6 text-center gap-3">
                    <Loader2 className="w-7 h-7 text-teal-300 animate-spin" />
                    <div>
                      <p className="text-sm font-bold text-white">{exportLabel}</p>
                      {exportSubLabel && (
                        <p className="text-[11px] font-mono text-teal-200 mt-0.5">{exportSubLabel}</p>
                      )}
                    </div>
                    <div className="w-72 max-w-full h-2.5 rounded-full bg-white/15 overflow-hidden">
                      <div
                        className="h-full bg-teal-400 transition-all duration-150"
                        style={{ width: `${Math.round(exportProgress * 100)}%` }}
                      />
                    </div>
                    <span className="text-xs font-mono text-emerald-300 font-bold">
                      {Math.round(exportProgress * 100)}%
                    </span>
                    <button
                      type="button"
                      onClick={() => exportAbortRef.current?.abort()}
                      className="inline-flex items-center gap-1.5 px-3 py-1 rounded-md bg-rose-500/25 border border-rose-400/50 text-xs font-semibold text-rose-100 cursor-pointer"
                    >
                      <Square className="w-3 h-3" />
                      বাতিল করুন
                    </button>
                  </div>
                )}
              </div>

              {/* Player Controls */}
              <div className="p-3.5 border-t border-line space-y-3">
                <div className="space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          phaseRef.current = 0;
                          setProgress(0);
                        }}
                        className="w-7 h-7 rounded-lg bg-surface-subtle hover:bg-surface-hover border border-line text-ink-muted hover:text-ink flex items-center justify-center cursor-pointer shrink-0"
                        title="শুরুতে যান"
                        aria-label="Jump to start"
                      >
                        <SkipBack className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setIsPlaying((p) => !p)}
                        className="w-8 h-8 rounded-full bg-accent hover:bg-accent-hover text-accent-ink flex items-center justify-center cursor-pointer shrink-0"
                        title={isPlaying ? 'Pause' : 'Play'}
                        aria-label={isPlaying ? 'Pause video preview' : 'Play video preview'}
                      >
                        {isPlaying ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          phaseRef.current = 0.995;
                          setProgress(0.995);
                        }}
                        className="w-7 h-7 rounded-lg bg-surface-subtle hover:bg-surface-hover border border-line text-ink-muted hover:text-ink flex items-center justify-center cursor-pointer shrink-0"
                        title="শেষে যান"
                        aria-label="Jump to end"
                      >
                        <SkipForward className="w-3.5 h-3.5" />
                      </button>
                      <span className="ml-1 text-[11px] font-mono tabular-nums text-ink-muted shrink-0">
                        {(progress * durationSec).toFixed(2)}s / {durationSec}.00s
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="px-2 py-1 rounded-md bg-emerald-500/12 border border-emerald-500/35 text-[10px] font-mono font-bold text-emerald-700 dark:text-emerald-300">
                        {RESOLUTION_MAP[resolution].width}×{RESOLUTION_MAP[resolution].height} · {fps} FPS
                      </span>
                      <button
                        type="button"
                        disabled={exporting}
                        onClick={() => void handleExportStill()}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-surface-subtle hover:bg-surface-hover border border-line text-[11px] font-semibold text-ink cursor-pointer"
                      >
                        <Download className="w-3.5 h-3.5" />
                        Still PNG
                      </button>
                      {activeScene && (
                        <button
                          type="button"
                          onClick={() => setShowScriptModal(true)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-surface-subtle hover:bg-surface-hover border border-line text-[11px] font-semibold text-ink cursor-pointer"
                          title="সিন ব্লুপ্রিন্ট JSON দেখুন ও কপি করুন"
                        >
                          <Code2 className="w-3.5 h-3.5" />
                          Script
                        </button>
                      )}
                    </div>
                  </div>

                  <input
                    type="range"
                    min={0}
                    max={1}
                    step={0.005}
                    value={progress}
                    aria-label="Video timeline scrubber"
                    onMouseDown={() => {
                      scrubbingRef.current = true;
                    }}
                    onMouseUp={() => {
                      scrubbingRef.current = false;
                    }}
                    onTouchStart={() => {
                      scrubbingRef.current = true;
                    }}
                    onTouchEnd={() => {
                      scrubbingRef.current = false;
                    }}
                    onChange={(e) => {
                      const val = Number(e.target.value);
                      phaseRef.current = val;
                      setProgress(val);
                    }}
                    className="cosmic-slider w-full cursor-pointer"
                  />
                </div>

                {/* Bottom Video Editor Dock (Layers, Motion, Color & Texture) */}
                <div className="rounded-xl border border-line bg-surface-subtle/85 p-2.5 space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    {/* Editor Tab Switcher */}
                    <div className="inline-flex items-center rounded-lg bg-surface border border-line p-0.5 gap-0.5">
                      <button
                        type="button"
                        onClick={() => setEditorTab('layers')}
                        className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-[11px] font-bold cursor-pointer transition-colors ${
                          editorTab === 'layers'
                            ? 'bg-accent text-accent-ink'
                            : 'text-ink-muted hover:text-ink'
                        }`}
                      >
                        <Layers className="w-3.5 h-3.5" />
                        Layers ({visibleLayerCount}/{totalLayerCount})
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditorTab('motion')}
                        className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-[11px] font-bold cursor-pointer transition-colors ${
                          editorTab === 'motion'
                            ? 'bg-accent text-accent-ink'
                            : 'text-ink-muted hover:text-ink'
                        }`}
                      >
                        <SlidersHorizontal className="w-3.5 h-3.5" />
                        Motion
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditorTab('color')}
                        className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-[11px] font-bold cursor-pointer transition-colors ${
                          editorTab === 'color'
                            ? 'bg-accent text-accent-ink'
                            : 'text-ink-muted hover:text-ink'
                        }`}
                      >
                        <Palette className="w-3.5 h-3.5" />
                        Color &amp; Texture
                      </button>
                    </div>

                    {/* Quick Speed, Reverse, Flip & Reset Bar */}
                    <div className="flex flex-wrap items-center gap-1.5">
                      <div className="inline-flex items-center rounded-lg bg-surface border border-line p-0.5 gap-0.5">
                        {[0.25, 0.5, 0.75, 1, 2, 3].map((spd) => (
                          <button
                            key={spd}
                            type="button"
                            onClick={() => setSpeed(spd)}
                            className={`px-1.5 py-1 rounded text-[10px] font-mono font-bold cursor-pointer transition-colors ${
                              speed === spd
                                ? 'bg-accent text-accent-ink'
                                : 'text-ink-muted hover:text-ink'
                            }`}
                          >
                            {spd}×
                          </button>
                        ))}
                      </div>
                      <button
                        type="button"
                        onClick={() => setReversePlayback((r) => !r)}
                        className={`px-2 py-1 rounded-md border text-[10px] font-bold cursor-pointer transition-colors ${
                          reversePlayback
                            ? 'bg-accent border-accent text-accent-ink'
                            : 'bg-surface border-line text-ink-muted hover:text-ink'
                        }`}
                        title="উল্টো দিকে চালান ও এক্সপোর্ট করুন"
                      >
                        Reverse
                      </button>
                      <button
                        type="button"
                        onClick={() => setFlipX((v) => !v)}
                        aria-label="Flip Horizontal"
                        title="বাম-ডান উল্টান (Flip Horizontal)"
                        className={`p-1.5 rounded-md border cursor-pointer transition-colors ${
                          flipX
                            ? 'bg-accent border-accent text-accent-ink'
                            : 'bg-surface border-line text-ink-muted hover:text-ink'
                        }`}
                      >
                        <FlipHorizontal2 className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setFlipY((v) => !v)}
                        aria-label="Flip Vertical"
                        title="উপর-নিচ উল্টান (Flip Vertical)"
                        className={`p-1.5 rounded-md border cursor-pointer transition-colors ${
                          flipY
                            ? 'bg-accent border-accent text-accent-ink'
                            : 'bg-surface border-line text-ink-muted hover:text-ink'
                        }`}
                      >
                        <FlipVertical2 className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={resetTuning}
                        className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-surface hover:bg-surface-hover border border-line text-[10px] font-bold text-ink-muted hover:text-ink cursor-pointer"
                        title="সব লেয়ার, মোশন ও কালার রিসেট করুন"
                      >
                        <RotateCcw className="w-3 h-3" />
                        Reset
                      </button>
                    </div>
                  </div>

                  {/* Active Editor Tab Content */}
                  {editorTab === 'layers' && (
                    <div className="space-y-1.5 pt-0.5">
                      <div className="flex flex-wrap items-center gap-1.5">
                        {customVectorLayers.length > 0
                          ? customVectorLayers.map((name) => {
                              const isHidden = hiddenVectorLayers.includes(name);
                              return (
                                <button
                                  key={name}
                                  type="button"
                                  aria-pressed={!isHidden}
                                  onClick={() => handleToggleVectorLayer(name)}
                                  title={isHidden ? `${name} দেখান` : `${name} লুকান`}
                                  className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-[11px] font-semibold cursor-pointer transition-colors ${
                                    isHidden
                                      ? 'bg-surface border-line text-ink-muted line-through opacity-70 hover:opacity-100'
                                      : 'bg-accent border-accent text-accent-ink hover:bg-accent-hover'
                                  }`}
                                >
                                  {isHidden ? (
                                    <EyeOff className="w-3.5 h-3.5 shrink-0" />
                                  ) : (
                                    <Eye className="w-3.5 h-3.5 shrink-0" />
                                  )}
                                  <span>{name}</span>
                                </button>
                              );
                            })
                          : toggleableLayers.map((layer) => {
                              const isHidden = hiddenLayers.includes(layer.key);
                              return (
                                <button
                                  key={layer.key}
                                  type="button"
                                  aria-pressed={!isHidden}
                                  onClick={() => handleToggleLayer(layer.key)}
                                  title={isHidden ? `${layer.label} দেখান` : `${layer.label} লুকান`}
                                  className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-[11px] font-semibold cursor-pointer transition-colors ${
                                    isHidden
                                      ? 'bg-surface border-line text-ink-muted line-through opacity-70 hover:opacity-100'
                                      : 'bg-accent border-accent text-accent-ink hover:bg-accent-hover'
                                  }`}
                                >
                                  {isHidden ? (
                                    <EyeOff className="w-3.5 h-3.5 shrink-0" />
                                  ) : (
                                    <Eye className="w-3.5 h-3.5 shrink-0" />
                                  )}
                                  <span>{layer.label}</span>
                                </button>
                              );
                            })}
                        {(hiddenLayers.length > 0 || hiddenVectorLayers.length > 0) && (
                          <button
                            type="button"
                            onClick={() => {
                              setHiddenLayers([]);
                              setHiddenVectorLayers([]);
                            }}
                            className="px-2 py-1.5 rounded-lg border border-accent/35 bg-accent-soft text-[10px] font-bold text-accent-text hover:underline cursor-pointer"
                          >
                            সব দেখান
                          </button>
                        )}
                      </div>
                      <p className="text-[10px] text-ink-muted">
                        যেকোনো লেয়ারে ক্লিক করে রাখুন বা লুকান — প্রিভিউ, Still PNG ও 4K MP4 এক্সপোর্ট সব জায়গায় সরাসরি কাজ করবে।
                      </p>
                    </div>
                  )}

                  {editorTab === 'motion' && (
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-1 text-[10px]">
                      <label className="space-y-1">
                        <div className="flex justify-between text-ink-muted">
                          <span>Camera Zoom / Drift</span>
                          <span className="font-mono text-ink">{zoomBoost.toFixed(1)}×</span>
                        </div>
                        <input
                          type="range"
                          min={0.2}
                          max={2}
                          step={0.1}
                          value={zoomBoost}
                          onChange={(e) => setZoomBoost(Number(e.target.value))}
                          className="w-full accent-accent"
                        />
                      </label>
                      <label className="space-y-1">
                        <div className="flex justify-between text-ink-muted">
                          <span>Glow / Bloom</span>
                          <span className="font-mono text-ink">{glowBoost.toFixed(2)}×</span>
                        </div>
                        <input
                          type="range"
                          min={0.5}
                          max={1.8}
                          step={0.05}
                          value={glowBoost}
                          onChange={(e) => setGlowBoost(Number(e.target.value))}
                          className="w-full accent-accent"
                        />
                      </label>
                      <label className="space-y-1">
                        <div className="flex justify-between text-ink-muted">
                          <span>Playback Speed</span>
                          <span className="font-mono text-ink">{speed}× {reversePlayback ? '(Rev)' : ''}</span>
                        </div>
                        <input
                          type="range"
                          min={0.25}
                          max={3}
                          step={0.25}
                          value={speed}
                          onChange={(e) => setSpeed(Number(e.target.value))}
                          className="w-full accent-accent"
                        />
                      </label>
                    </div>
                  )}

                  {editorTab === 'color' && (
                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 pt-1 text-[10px]">
                      <label className="space-y-1">
                        <div className="flex justify-between text-ink-muted">
                          <span>Hue Shift</span>
                          <span className="font-mono text-ink">{hueShiftDeg > 0 ? `+${hueShiftDeg}°` : `${hueShiftDeg}°`}</span>
                        </div>
                        <input
                          type="range"
                          min={-180}
                          max={180}
                          step={2}
                          value={hueShiftDeg}
                          onChange={(e) => setHueShiftDeg(Number(e.target.value))}
                          className="w-full accent-accent"
                        />
                      </label>
                      <label className="space-y-1">
                        <div className="flex justify-between text-ink-muted">
                          <span>Saturation</span>
                          <span className="font-mono text-ink">{Math.round(saturationBoost * 100)}%</span>
                        </div>
                        <input
                          type="range"
                          min={0}
                          max={2}
                          step={0.05}
                          value={saturationBoost}
                          onChange={(e) => setSaturationBoost(Number(e.target.value))}
                          className="w-full accent-accent"
                        />
                      </label>
                      <label className="space-y-1">
                        <div className="flex justify-between text-ink-muted">
                          <span>Brightness</span>
                          <span className="font-mono text-ink">{Math.round(brightnessBoost * 100)}%</span>
                        </div>
                        <input
                          type="range"
                          min={0.6}
                          max={1.4}
                          step={0.02}
                          value={brightnessBoost}
                          onChange={(e) => setBrightnessBoost(Number(e.target.value))}
                          className="w-full accent-accent"
                        />
                      </label>
                      <label className="space-y-1">
                        <div className="flex justify-between text-ink-muted">
                          <span>Contrast</span>
                          <span className="font-mono text-ink">{Math.round(contrastBoost * 100)}%</span>
                        </div>
                        <input
                          type="range"
                          min={0.6}
                          max={1.5}
                          step={0.02}
                          value={contrastBoost}
                          onChange={(e) => setContrastBoost(Number(e.target.value))}
                          className="w-full accent-accent"
                        />
                      </label>
                      <label className="space-y-1">
                        <div className="flex justify-between text-ink-muted">
                          <span>4K Grain</span>
                          <span className="font-mono text-ink">{grainBoost.toFixed(1)}×</span>
                        </div>
                        <input
                          type="range"
                          min={0}
                          max={2.4}
                          step={0.1}
                          value={grainBoost}
                          onChange={(e) => setGrainBoost(Number(e.target.value))}
                          className="w-full accent-accent"
                        />
                      </label>
                      <label className="space-y-1">
                        <div className="flex justify-between text-ink-muted">
                          <span>Vignette</span>
                          <span className="font-mono text-ink">
                            {Math.round((vignetteOverride ?? activeScene.vignetteOpacity) * 100)}%
                          </span>
                        </div>
                        <input
                          type="range"
                          min={0}
                          max={0.8}
                          step={0.02}
                          value={vignetteOverride ?? activeScene.vignetteOpacity}
                          onChange={(e) => setVignetteOverride(Number(e.target.value))}
                          className="w-full accent-accent"
                        />
                      </label>
                    </div>
                  )}
                </div>

                {/* Title + Palette + Action Buttons */}
                <div className="space-y-2 pt-2 border-t border-line">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <h3 className="text-sm font-bold text-ink truncate">
                          {activeScene.title}
                        </h3>
                        <div className="flex items-center gap-1 shrink-0">
                          {activeScene.palette.map((hex, i) => (
                            <span
                              key={`${hex}-${i}`}
                              title={hex}
                              className="w-3 h-3 rounded-full border border-white/25"
                              style={{ backgroundColor: hex }}
                            />
                          ))}
                        </div>
                      </div>
                      {activeScene.description && (
                        <p className="text-[11px] text-ink-muted truncate">
                          {activeScene.description}
                        </p>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        disabled={exporting}
                        onClick={() => void handleExportVideo()}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-accent hover:bg-accent-hover disabled:opacity-50 text-accent-ink text-xs font-extrabold cursor-pointer"
                      >
                        <Film className="w-3.5 h-3.5" />
                        Export {resolution.toUpperCase()} MP4
                      </button>
                      <button
                        type="button"
                        disabled={exporting}
                        onClick={() => void handleExportStill()}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-surface-subtle hover:bg-surface-hover border border-line text-[11px] font-semibold text-ink cursor-pointer"
                      >
                        <Download className="w-3.5 h-3.5" />
                        PNG
                      </button>
                      <button
                        type="button"
                        onClick={() => setShowTuning((s) => !s)}
                        title="Pro Visual Tuning"
                        className={`p-1.5 rounded-lg border cursor-pointer ${
                          showTuning
                            ? 'bg-accent-soft border-accent text-accent-text'
                            : 'bg-surface-subtle hover:bg-surface-hover border-line text-ink-muted'
                        }`}
                      >
                        <SlidersHorizontal className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={handleSaveCurrentDraft}
                        title="Save to Drafts"
                        className="p-1.5 rounded-lg bg-surface-subtle hover:bg-surface-hover border border-line text-accent-text cursor-pointer"
                      >
                        <Save className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        disabled={generating}
                        onClick={() => void handleGenerate()}
                        title="Regenerate Variation"
                        className="p-1.5 rounded-lg bg-surface-subtle hover:bg-surface-hover border border-line text-ink-muted hover:text-ink cursor-pointer"
                      >
                        <RefreshCw className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        disabled={exporting || generating}
                        onClick={() => handleResetWorkspace(false)}
                        title="ভিডিও ও রেফারেন্স ইমেজ ক্লিয়ার করে নতুন কাজ শুরু করুন"
                        className="inline-flex items-center gap-1 px-2 py-1.5 rounded-lg bg-rose-500/12 hover:bg-rose-600 hover:text-white border border-rose-500/35 text-rose-700 dark:text-rose-300 text-[11px] font-semibold cursor-pointer transition-colors disabled:opacity-45"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        ক্লিয়ার
                      </button>
                    </div>
                  </div>

                  {/* Stock Similar-Content Shield & Prompt Match Report */}
                  <div className="flex flex-wrap items-center gap-2">
                    {uniquenessReport && (
                      <div
                        className={`inline-flex flex-wrap items-center gap-1.5 px-2.5 py-1 rounded-lg border text-[11px] font-bold ${
                          uniquenessReport.level === 'similar'
                            ? 'bg-rose-500/15 border-rose-500/50 text-rose-800 dark:text-rose-200'
                            : uniquenessReport.level === 'caution'
                              ? 'bg-amber-500/15 border-amber-500/50 text-amber-800 dark:text-amber-200'
                              : 'bg-emerald-500/15 border-emerald-500/45 text-emerald-800 dark:text-emerald-200'
                        }`}
                      >
                        {uniquenessReport.level === 'unique' ? (
                          <ShieldCheck className="w-3.5 h-3.5" />
                        ) : (
                          <AlertTriangle className="w-3.5 h-3.5" />
                        )}
                        <span>
                          {uniquenessReport.level === 'similar'
                            ? `SIMILAR RISK · ${uniquenessReport.uniquenessPercent}% আলাদা`
                            : uniquenessReport.level === 'caution'
                              ? `CAUTION · ${uniquenessReport.uniquenessPercent}% আলাদা`
                              : `UNIQUE · ${uniquenessReport.uniquenessPercent}% আলাদা`}
                        </span>
                        {uniquenessReport.closestTitle && uniquenessReport.level !== 'unique' && (
                          <span className="font-normal opacity-85">
                            (কাছাকাছি: {uniquenessReport.closestTitle})
                          </span>
                        )}
                      </div>
                    )}

                    {typeof activeScene.promptMatchScore === 'number' && (
                      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-sky-500/40 bg-sky-500/15 text-[11px] font-bold text-teal-800 dark:text-teal-200">
                        <Sparkles className="w-3 h-3" />
                        Prompt Match: {activeScene.promptMatchScore}%
                      </span>
                    )}

                    {fingerprints.length > 0 && (
                      <span className="text-[10px] text-ink-muted">
                        {fingerprints.length}টি পূর্বের এক্সপোর্টের সাথে চেক করা হয়েছে
                      </span>
                    )}
                  </div>

                  {uniquenessReport && uniquenessReport.level !== 'unique' && uniquenessReport.reasons.length > 0 && (
                    <div className="rounded-lg border border-amber-500/30 bg-amber-500/10 px-2.5 py-1.5 flex flex-wrap items-center justify-between gap-2 text-[10px] text-amber-900 dark:text-amber-100">
                      <span>সতর্কতার কারণ: {uniquenessReport.reasons.join(' · ')}</span>
                    </div>
                  )}

                  {activeScene.matchedElements && activeScene.matchedElements.length > 0 && (
                    <div className="flex flex-wrap items-center gap-1">
                      <span className="text-[10px] text-ink-muted mr-1">Matched:</span>
                      {activeScene.matchedElements.map((el) => (
                        <span
                          key={el}
                          className="px-2 py-0.5 rounded bg-sky-500/10 border border-sky-400/25 text-[10px] text-teal-800 dark:text-teal-200"
                        >
                          ✓ {el}
                        </span>
                      ))}
                    </div>
                  )}

                  {/* Layer Chips */}
                  {activeLayers.length > 0 && (
                    <div className="flex flex-wrap items-center gap-1.5">
                      {activeLayers.map((l) => (
                        <span
                          key={l.label}
                          className="px-2 py-0.5 rounded bg-surface-subtle border border-line text-[10px] font-mono text-accent-text"
                        >
                          {l.label}
                          {typeof l.count === 'number' ? ` · ${l.count}` : ''}
                        </span>
                      ))}
                    </div>
                  )}

                  {/* Collapsible Pro Tuning Sliders */}
                  {showTuning && (
                    <div className="rounded-lg border border-line bg-surface-subtle p-3 space-y-2.5">
                      <div className="flex items-center justify-between">
                        <span className="text-[11px] font-bold text-ink">
                          Pro Visual Tuning (Live Preview & Export)
                        </span>
                        <button
                          type="button"
                          onClick={resetTuning}
                          className="inline-flex items-center gap-1 text-[10px] font-semibold text-accent-text hover:underline cursor-pointer"
                        >
                          <RotateCcw className="w-3 h-3" />
                          রিসেট
                        </button>
                      </div>
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-[10px]">
                        <label className="space-y-1">
                          <div className="flex justify-between text-ink-muted">
                            <span>Glow / Bloom</span>
                            <span className="font-mono text-ink">{glowBoost.toFixed(1)}×</span>
                          </div>
                          <input
                            type="range"
                            min={0.5}
                            max={1.8}
                            step={0.05}
                            value={glowBoost}
                            onChange={(e) => setGlowBoost(Number(e.target.value))}
                            className="w-full accent-accent"
                          />
                        </label>
                        <label className="space-y-1">
                          <div className="flex justify-between text-ink-muted">
                            <span>4K Grain</span>
                            <span className="font-mono text-ink">{grainBoost.toFixed(1)}×</span>
                          </div>
                          <input
                            type="range"
                            min={0}
                            max={2.4}
                            step={0.1}
                            value={grainBoost}
                            onChange={(e) => setGrainBoost(Number(e.target.value))}
                            className="w-full accent-accent"
                          />
                        </label>
                        <label className="space-y-1">
                          <div className="flex justify-between text-ink-muted">
                            <span>Vignette</span>
                            <span className="font-mono text-ink">
                              {Math.round((vignetteOverride ?? activeScene.vignetteOpacity) * 100)}%
                            </span>
                          </div>
                          <input
                            type="range"
                            min={0}
                            max={0.85}
                            step={0.02}
                            value={vignetteOverride ?? activeScene.vignetteOpacity}
                            onChange={(e) => setVignetteOverride(Number(e.target.value))}
                            className="w-full accent-accent"
                          />
                        </label>
                        <label className="space-y-1">
                          <div className="flex justify-between text-ink-muted">
                            <span>Camera Drift</span>
                            <span className="font-mono text-ink">{zoomBoost.toFixed(1)}×</span>
                          </div>
                          <input
                            type="range"
                            min={0}
                            max={2.0}
                            step={0.1}
                            value={zoomBoost}
                            onChange={(e) => setZoomBoost(Number(e.target.value))}
                            className="w-full accent-accent"
                          />
                        </label>
                      </div>
                    </div>
                  )}

                  {lastExportInfo && (
                    <div className="rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-[11px] text-emerald-800 dark:text-emerald-200">
                      <span className="font-mono">সর্বশেষ এক্সপোর্ট: {lastExportInfo}</span>
                      <button
                        type="button"
                        onClick={() => handleResetWorkspace(mode === 'image')}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold cursor-pointer whitespace-nowrap"
                      >
                        <RotateCcw className="w-3 h-3" />
                        {mode === 'image' ? 'ক্লিয়ার ও নতুন ইমেজ দিন' : 'ক্লিয়ার করে নতুন কাজ'}
                      </button>
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* Export Info Strip */}
          <div className="rounded-xl border border-line bg-surface/80 px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-[11px] text-ink-muted">
            <span>
              <strong className="text-ink">কেন এখন বড় ও শার্প MP4 হবে?</strong> WebCodecs H.264 ফ্রেম-বাই-ফ্রেম{' '}
              <span className="text-emerald-700 dark:text-emerald-300 font-semibold">25 / 50 / 80 Mbps</span> কনস্ট্যান্ট বিটরেট ও অ্যান্টি-ব্যান্ডিং 4K ফিল্ম গ্রেইন ব্যবহার করা হয়েছে—একটি ফ্রেমও ড্রপ হয় না।
            </span>
          </div>
        </section>

        {/* RIGHT PANEL: Library / Recent Drafts */}
        <aside className="xl:col-span-3">
          <div className="surface-card rounded-2xl p-3.5 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-extrabold text-ink">
                Library ({drafts.length})
              </span>
              {drafts.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    setDrafts([]);
                    onToast('সব সেভ করা Draft মুছে ফেলা হয়েছে।', 'info');
                  }}
                  className="text-[11px] font-semibold text-amber-700 dark:text-amber-300 hover:underline cursor-pointer"
                >
                  Clear
                </button>
              )}
            </div>

            <div className="rounded-lg border border-amber-500/30 bg-amber-500/5 p-2.5 space-y-2.5">
              <button
                type="button"
                onClick={() => setDraftsExpanded((e) => !e)}
                className="w-full flex items-center justify-between text-xs font-bold text-amber-800 dark:text-amber-200 cursor-pointer"
              >
                <span className="inline-flex items-center gap-1.5">
                  Recent Drafts
                  <span className="px-1.5 py-0.5 rounded bg-amber-500/20 text-[10px] font-mono">
                    {combinedDraftCount}
                  </span>
                </span>
                {draftsExpanded ? (
                  <ChevronUp className="w-3.5 h-3.5" />
                ) : (
                  <ChevronDown className="w-3.5 h-3.5" />
                )}
              </button>

              {draftsExpanded && (
                <div className="grid grid-cols-2 gap-2 max-h-[540px] overflow-y-auto pr-0.5">
                  {drafts.map((draft) => {
                    const isActive = activeDraftId === draft.id;
                    return (
                      <div
                        key={draft.id}
                        className={`group relative rounded-lg overflow-hidden border bg-surface-subtle text-left transition-colors ${
                          isActive
                            ? 'border-accent'
                            : 'border-line hover:border-accent/60'
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => handleRestoreDraft(draft)}
                          className="w-full text-left cursor-pointer"
                        >
                          <div className="relative aspect-video bg-black">
                            {draft.thumbnailDataUrl && (
                              <img
                                src={draft.thumbnailDataUrl}
                                alt={draft.title}
                                className="w-full h-full object-cover"
                              />
                            )}
                            <span className="absolute bottom-1 left-1 px-1.5 py-0.5 rounded bg-amber-600/90 text-[8px] font-black text-white">
                              DRAFT
                            </span>
                          </div>
                          <div className="p-1.5">
                            <p className="text-[10px] font-bold text-ink truncate">
                              {draft.title}
                            </p>
                            <p className="text-[9px] text-ink-muted">Click to restore</p>
                          </div>
                        </button>
                        <button
                          type="button"
                          onClick={() => setDrafts((prev) => prev.filter((x) => x.id !== draft.id))}
                          title="মুছুন"
                          className="absolute top-1 right-1 p-1 rounded bg-black/75 hover:bg-rose-600 text-rose-200 hover:text-white opacity-90 sm:opacity-0 sm:group-hover:opacity-100 transition-opacity cursor-pointer"
                        >
                          <Trash2 className="w-2.5 h-2.5" />
                        </button>
                      </div>
                    );
                  })}

                  {STARTER_MOTION_SCENES.map((preset) => {
                    const isActive = activeDraftId === preset.id;
                    return (
                      <button
                        key={preset.id}
                        type="button"
                        onClick={() => handleRestorePreset(preset)}
                        className={`rounded-lg overflow-hidden border bg-surface-subtle text-left cursor-pointer transition-colors ${
                          isActive
                            ? 'border-accent'
                            : 'border-line hover:border-accent/60'
                        }`}
                      >
                        <div className="relative aspect-video bg-black">
                          {presetThumbs[preset.id] && (
                            <img
                              src={presetThumbs[preset.id]}
                              alt={preset.scene.title}
                              className="w-full h-full object-cover"
                            />
                          )}
                          <span className="absolute bottom-1 left-1 px-1.5 py-0.5 rounded bg-accent/90 text-[8px] font-black text-accent-ink">
                            PRESET
                          </span>
                        </div>
                        <div className="p-1.5">
                          <p className="text-[10px] font-bold text-ink truncate">
                            {preset.scene.title}
                          </p>
                          <p className="text-[9px] text-ink-muted">Click to preview</p>
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </aside>
      </div>

      {/* Scene Blueprint Script Modal */}
      {showScriptModal && activeScene && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 backdrop-blur-sm p-4"
          onClick={() => setShowScriptModal(false)}
        >
          <div
            className="w-full max-w-2xl max-h-[82vh] flex flex-col rounded-2xl border border-line bg-surface shadow-2xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-2 px-4 py-3 border-b border-line bg-surface-subtle">
              <div className="flex items-center gap-2">
                <Code2 className="w-4 h-4 text-accent" />
                <span className="text-sm font-bold text-ink">
                  Scene Blueprint — {activeScene.title}
                </span>
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    const text = JSON.stringify(
                      activeScene.vectorScene ?? activeScene,
                      null,
                      2
                    );
                    void navigator.clipboard.writeText(text).then(() => {
                      onToast('সিন স্ক্রিপ্ট কপি হয়েছে!', 'success');
                    });
                  }}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-accent text-accent-ink text-[11px] font-bold cursor-pointer"
                >
                  <Copy className="w-3.5 h-3.5" />
                  Copy JSON
                </button>
                <button
                  type="button"
                  onClick={() => setShowScriptModal(false)}
                  aria-label="Close script viewer"
                  className="p-1.5 rounded-md hover:bg-surface-hover text-ink-muted hover:text-ink cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>
            <pre className="flex-1 overflow-auto p-4 text-[11px] leading-relaxed font-mono text-ink bg-surface-subtle/40 whitespace-pre-wrap break-words">
              {JSON.stringify(activeScene.vectorScene ?? activeScene, null, 2)}
            </pre>
          </div>
        </div>
      )}
    </div>
  );
}

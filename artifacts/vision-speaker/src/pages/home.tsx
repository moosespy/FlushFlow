import { useState, useRef, useEffect, useCallback } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { useAnalyzeImage, useSpeakText } from "@workspace/api-client-react";
import {
  UploadCloud, Camera, Loader2, Play, Pause, RotateCcw,
  Volume2, X, RefreshCw, FlaskConical, Check, Download,
  ChevronRight, ChevronLeft, XCircle, Eye, EyeOff,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { useToast } from "@/hooks/use-toast";
import { addScan, rankColor, BRISTOL_INFO, FALLBACK_DIET, getSettings } from "@/lib/storage";
import { ParticleBurst } from "@/components/ParticleBurst";

// ── Bristol ring ───────────────────────────────────────────────────────────
const RADIUS = 52;
const CIRCUMFERENCE = 2 * Math.PI * RADIUS;

function BristolRing({ rank, animate: doAnimate }: { rank: number; animate: boolean }) {
  const [shown, setShown] = useState(false);
  const info = BRISTOL_INFO[rank] ?? BRISTOL_INFO[4];
  const color = rankColor(rank);

  useEffect(() => {
    if (!doAnimate) { setShown(false); return; }
    const t = setTimeout(() => setShown(true), 80);
    return () => clearTimeout(t);
  }, [rank, doAnimate]);

  const offset = CIRCUMFERENCE * (1 - (shown ? rank / 7 : 0));

  return (
    <div className="flex flex-col items-center gap-2">
      <div className="relative w-36 h-36">
        <svg className="absolute inset-0 w-full h-full -rotate-90" viewBox="0 0 120 120">
          <circle cx="60" cy="60" r={RADIUS} fill="none" stroke="rgba(128,128,128,0.15)" strokeWidth="10" />
          <circle cx="60" cy="60" r={RADIUS} fill="none" stroke={color} strokeWidth="10"
            strokeLinecap="round" strokeDasharray={CIRCUMFERENCE} strokeDashoffset={offset}
            style={{ transition: "stroke-dashoffset 1.2s cubic-bezier(0.34,1.56,0.64,1), stroke 0.4s" }}
          />
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center">
          <span className="text-4xl font-bold" style={{ color, transition: "color 0.4s" }}>{shown ? rank : "—"}</span>
          <span className="text-[10px] font-mono text-muted-foreground uppercase tracking-widest">/7</span>
        </div>
      </div>
      <div className="text-center">
        <p className="text-sm font-semibold text-foreground">{info.label}</p>
        <p className="text-xs text-muted-foreground mt-0.5">{info.health}</p>
      </div>
    </div>
  );
}

// ── Types ──────────────────────────────────────────────────────────────────
type AppState = "idle" | "imageSelected" | "analyzing" | "summaryReady" | "speaking" | "audioReady";
type ModalState = "closed" | "picker" | "camera" | "captured";

// ── Main ───────────────────────────────────────────────────────────────────
export default function Home() {
  const [appState, setAppState] = useState<AppState>("idle");
  const [file, setFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [summary, setSummary] = useState<string | null>(null);
  const [isPoop, setIsPoop] = useState<boolean | null>(null);
  const [bristolRank, setBristolRank] = useState<number | null>(null);
  const [dietaryAdvice, setDietaryAdvice] = useState<string[]>([]);
  const [audioUrl, setAudioUrl] = useState<string | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [audioProgress, setAudioProgress] = useState(0);
  const [activeSlide, setActiveSlide] = useState(0);
  const [modalState, setModalState] = useState<ModalState>("closed");
  const [capturedDataUrl, setCapturedDataUrl] = useState<string | null>(null);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [blurImage, setBlurImage] = useState(false);
  const [cooldownLeft, setCooldownLeft] = useState(0);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const audioRef = useRef<HTMLAudioElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const streamRef = useRef<MediaStream | null>(null);

  const { toast } = useToast();
  const analyzeMutation = useAnalyzeImage();
  const speakMutation = useSpeakText();

  useEffect(() => () => {
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    if (audioUrl) URL.revokeObjectURL(audioUrl);
    stopCamera();
  }, []);

  useEffect(() => {
    if (cooldownLeft <= 0) return;
    const t = setTimeout(() => setCooldownLeft((v) => Math.max(0, v - 1)), 1000);
    return () => clearTimeout(t);
  }, [cooldownLeft]);

  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;
    const onTime = () => setAudioProgress((audio.currentTime / (audio.duration || 1)) * 100);
    const onEnd = () => { setIsPlaying(false); setAudioProgress(100); };
    const onPlay = () => setIsPlaying(true);
    const onPause = () => setIsPlaying(false);
    audio.addEventListener("timeupdate", onTime);
    audio.addEventListener("ended", onEnd);
    audio.addEventListener("play", onPlay);
    audio.addEventListener("pause", onPause);
    return () => {
      audio.removeEventListener("timeupdate", onTime);
      audio.removeEventListener("ended", onEnd);
      audio.removeEventListener("play", onPlay);
      audio.removeEventListener("pause", onPause);
    };
  }, [audioUrl]);

  // ── Camera ────────────────────────────────────────────────────────────────
  const stopCamera = useCallback(() => {
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    if (videoRef.current) videoRef.current.srcObject = null;
  }, []);

  const openCamera = useCallback(async () => {
    setCameraError(null); setModalState("camera");
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: "environment" }, width: { ideal: 1280 }, height: { ideal: 720 } },
        audio: false,
      });
      streamRef.current = stream;
      await new Promise<void>((res) => { const c = () => { if (videoRef.current) res(); else requestAnimationFrame(c); }; c(); });
      if (videoRef.current) { videoRef.current.srcObject = stream; videoRef.current.play(); }
    } catch (err) {
      setCameraError(err instanceof Error && err.name === "NotAllowedError"
        ? "Camera access denied — please allow camera permission."
        : "Could not open camera.");
    }
  }, []);

  const capturePhoto = useCallback(() => {
    const v = videoRef.current, c = canvasRef.current;
    if (!v || !c) return;
    c.width = v.videoWidth || 640; c.height = v.videoHeight || 480;
    c.getContext("2d")?.drawImage(v, 0, 0);
    setCapturedDataUrl(c.toDataURL("image/jpeg", 0.92));
    setModalState("captured"); stopCamera();
  }, [stopCamera]);

  const closeModal = useCallback(() => {
    stopCamera(); setCapturedDataUrl(null); setCameraError(null); setModalState("closed");
  }, [stopCamera]);

  const useCapturedPhoto = useCallback(() => {
    if (!capturedDataUrl) return;
    const [h, b64] = capturedDataUrl.split(",");
    const mime = h.match(/:(.*?);/)?.[1] ?? "image/jpeg";
    const bytes = atob(b64), ab = new ArrayBuffer(bytes.length), ia = new Uint8Array(ab);
    for (let i = 0; i < bytes.length; i++) ia[i] = bytes.charCodeAt(i);
    const f = new File([new Blob([ab], { type: mime })], `cam-${Date.now()}.jpg`, { type: mime });
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setFile(f); setPreviewUrl(URL.createObjectURL(f));
    resetOutput(); setAppState("imageSelected"); closeModal();
  }, [capturedDataUrl, previewUrl, closeModal]);

  // ── Upload ────────────────────────────────────────────────────────────────
  const resetOutput = () => {
    setSummary(null); setIsPoop(null); setBristolRank(null); setDietaryAdvice([]);
    setAudioUrl(null); setAudioProgress(0); setIsPlaying(false); setActiveSlide(0);
  };

  const onFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0]; if (!f) return; e.target.value = "";
    if (!f.type.startsWith("image/")) { toast({ title: "Not an image", variant: "destructive" }); return; }
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setFile(f); setPreviewUrl(URL.createObjectURL(f)); resetOutput(); setAppState("imageSelected"); closeModal();
  };

  const onDrop = (e: React.DragEvent) => {
    e.preventDefault();
    const f = e.dataTransfer.files?.[0];
    if (!f?.type.startsWith("image/")) return;
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setFile(f); setPreviewUrl(URL.createObjectURL(f)); resetOutput(); setAppState("imageSelected");
  };

  // ── Speak ─────────────────────────────────────────────────────────────────
  const triggerSpeak = useCallback((text: string) => {
    setAppState("speaking");
    const voiceId = getSettings().voiceId;
    speakMutation.mutate({ data: { text, voiceId } }, {
      onSuccess: (data) => {
        try {
          const bytes = atob(data.audioBase64);
          const arr = new Uint8Array(bytes.length);
          for (let i = 0; i < bytes.length; i++) arr[i] = bytes.charCodeAt(i);
          const url = URL.createObjectURL(new Blob([arr], { type: data.mimeType || "audio/mpeg" }));
          if (audioUrl) URL.revokeObjectURL(audioUrl);
          setAudioUrl(url); setAudioProgress(0); setAppState("audioReady");
          setTimeout(() => audioRef.current?.play().catch(() =>
            toast({ title: "Tap play to hear the analysis." })), 150);
        } catch { setAppState("summaryReady"); toast({ title: "Audio error", variant: "destructive" }); }
      },
      onError: () => {
        setAppState("summaryReady");
        toast({ title: "Voice unavailable", description: "Check your ElevenLabs API key in settings.", variant: "destructive" });
      },
    });
  }, [audioUrl, speakMutation, toast]);

  // ── Analyse ───────────────────────────────────────────────────────────────
  const toBase64 = (f: File): Promise<{ base64: string; mimeType: string }> =>
    new Promise((res, rej) => {
      const r = new FileReader(); r.readAsDataURL(f);
      r.onload = () => { const [h, b] = (r.result as string).split(","); res({ base64: b, mimeType: h.match(/:(.*?);/)?.[1] ?? f.type }); };
      r.onerror = rej;
    });

  const handleAnalyze = async () => {
    if (!file) return;
    try {
      setAppState("analyzing");
      const { base64, mimeType } = await toBase64(file);
      analyzeMutation.mutate({ data: { imageBase64: base64, mimeType } }, {
        onSuccess: (data) => {
          setSummary(data.summary);
          setIsPoop(data.isPoop);
          setBristolRank(data.bristolRank ?? null);
          const advice = data.dietaryAdvice?.length
            ? data.dietaryAdvice
            : data.bristolRank ? FALLBACK_DIET[data.bristolRank] ?? [] : [];
          setDietaryAdvice(advice);
          setActiveSlide(0);
          setAppState("summaryReady");
          setCooldownLeft(12);

          if (data.isPoop && data.bristolRank) {
            addScan({ date: new Date().toISOString(), bristolRank: data.bristolRank, summary: data.summary, dietaryAdvice: advice, foodIndicators: data.foodIndicators ?? [] });
            triggerSpeak(data.summary);
          }
        },
        onError: (err) => {
          setAppState("imageSelected");
          const msg = err?.data && typeof err.data === "object" && "error" in err.data
            ? String((err.data as { error: string }).error)
            : "Could not analyse the image. Please try again.";
          toast({ title: "Analysis failed", description: msg, variant: "destructive" });
        },
      });
    } catch { setAppState("imageSelected"); toast({ title: "Error reading image.", variant: "destructive" }); }
  };

  const togglePlay = () => { if (!audioRef.current) return; isPlaying ? audioRef.current.pause() : audioRef.current.play(); };
  const replay = () => { if (!audioRef.current) return; audioRef.current.currentTime = 0; audioRef.current.play(); };

  const advice = dietaryAdvice.length && bristolRank ? dietaryAdvice : (bristolRank ? FALLBACK_DIET[bristolRank] ?? [] : []);
  const rankInfo = bristolRank ? BRISTOL_INFO[bristolRank] : null;
  const color = bristolRank ? rankColor(bristolRank) : "#fbbf24";

  // ── Render ────────────────────────────────────────────────────────────────
  return (
    <div className="min-h-[100dvh] flex flex-col items-center px-4 sm:px-8 pt-8 sm:pt-12 pb-40">

      {/* Ambient glow */}
      <div className="fixed inset-0 pointer-events-none -z-10">
        <div className="absolute top-[-20%] left-[-10%] w-[50%] h-[50%] blur-[120px] rounded-full transition-all duration-1000"
          style={{ background: `${color}12` }} />
        <div className="absolute bottom-[-20%] right-[-10%] w-[40%] h-[40%] blur-[100px] rounded-full"
          style={{ background: `${color}08` }} />
      </div>

      <input type="file" ref={fileInputRef} onChange={onFileSelect} accept="image/*" className="hidden" />
      <canvas ref={canvasRef} className="hidden" />

      <div className="w-full max-w-4xl grid grid-cols-1 lg:grid-cols-2 gap-6 lg:gap-10 pb-2">

        {/* LEFT: upload */}
        <div className="flex flex-col gap-6">
          <div>
            <h1 className="text-3xl sm:text-4xl font-semibold tracking-tight text-foreground flex items-center gap-3">
              <FlaskConical className="w-7 h-7 text-amber-400" />
              Flush Flow
            </h1>
            <p className="text-muted-foreground font-mono text-sm uppercase tracking-widest mt-1">
              Gut Health · Bristol Scale
            </p>
          </div>

          {/* Drop zone */}
          <div
            className={`relative group rounded-xl border-2 border-dashed transition-all duration-300 overflow-hidden
              ${!previewUrl ? "flex items-center justify-center" : ""}
              aspect-square sm:aspect-video lg:aspect-square
              ${appState === "idle" ? "border-border hover:border-amber-500/50 bg-card/50" : "border-border/50 bg-card"}`}
            onDragOver={(e) => e.preventDefault()} onDrop={onDrop}
          >
            {previewUrl ? (
              <div className="relative w-full h-full group/inner">
                <img
                  src={previewUrl}
                  alt="preview"
                  className="w-full h-full object-cover transition-all duration-300"
                  style={{ filter: blurImage ? "blur(14px)" : "none" }}
                />
                <button
                  onClick={() => setBlurImage((v) => !v)}
                  className="absolute top-2 right-2 z-10 w-8 h-8 rounded-full bg-black/60 flex items-center justify-center text-white/80 hover:text-white hover:bg-black/80 transition-all"
                  title={blurImage ? "Show image" : "Blur image"}
                >
                  {blurImage ? <Eye className="w-4 h-4" /> : <EyeOff className="w-4 h-4" />}
                </button>
                <div className="absolute inset-0 bg-black/50 opacity-0 group-hover/inner:opacity-100 transition-opacity flex items-center justify-center backdrop-blur-sm">
                  <Button variant="secondary" size="sm" className="font-mono" onClick={() => setModalState("picker")}>Change Image</Button>
                </div>
              </div>
            ) : (
              <motion.button whileTap={{ scale: 0.96 }} className="flex flex-col items-center justify-center p-6 w-full h-full" onClick={() => setModalState("picker")}>
                <div className="w-16 h-16 rounded-full bg-secondary/50 flex items-center justify-center mb-4 group-hover:scale-110 group-hover:bg-amber-500/20 transition-all">
                  <UploadCloud className="w-8 h-8 text-muted-foreground group-hover:text-amber-400 transition-colors" />
                </div>
                <h3 className="text-lg font-medium mb-1">Upload a Sample</h3>
                <p className="text-sm text-muted-foreground">Drop here, upload a file, or take a photo</p>
              </motion.button>
            )}

            {appState === "analyzing" && (
              <div className="absolute inset-0 bg-background/80 backdrop-blur-sm flex flex-col items-center justify-center z-10 gap-4">
                <Loader2 className="w-10 h-10 text-amber-400 animate-spin" />
                <p className="font-mono text-sm text-amber-400 tracking-widest uppercase">Scanning Sample…</p>
              </div>
            )}
          </div>

          <ParticleBurst color="#f59e0b" count={14} className="w-full">
            <motion.div whileTap={{ scale: appState === "idle" || appState === "analyzing" ? 1 : 0.97 }}>
              <Button size="lg"
                className={`w-full h-14 font-mono uppercase tracking-wider text-sm shadow-[0_0_24px_-4px_rgba(251,191,36,0.4)] ripple-btn transition-all
                  ${cooldownLeft > 0
                    ? "bg-amber-500/40 hover:bg-amber-500/40 text-black/60 cursor-not-allowed"
                    : "bg-amber-500 hover:bg-amber-400 text-black"}`}
                disabled={appState === "idle" || appState === "analyzing" || cooldownLeft > 0}
                onClick={handleAnalyze}>
                {appState === "analyzing"
                  ? <><Loader2 className="w-4 h-4 mr-2 animate-spin" />Analyzing…</>
                  : cooldownLeft > 0
                  ? <><RefreshCw className="w-4 h-4 mr-2" />Please wait {cooldownLeft}s…</>
                  : <><FlaskConical className="w-4 h-4 mr-2" />Analyse Sample</>}
              </Button>
            </motion.div>
          </ParticleBurst>
        </div>

        {/* RIGHT: output panel */}
        <div className="glass-panel rounded-xl flex flex-col min-h-[420px]">

          {/* Header */}
          <div className="flex items-center justify-between px-6 py-4 border-b border-border/50 flex-shrink-0">
            <h2 className="font-mono text-sm tracking-widest uppercase text-muted-foreground">
              {activeSlide === 0 ? "Analysis" : "Diet Tips"}
            </h2>
            <div className="flex items-center gap-2">
              <span className="relative flex h-2 w-2">
                {summary && <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-amber-400 opacity-75" />}
                <span className={`relative inline-flex rounded-full h-2 w-2 ${summary ? "bg-amber-400" : "bg-muted-foreground/30"}`} />
              </span>
              <span className="text-xs font-mono text-muted-foreground">
                {summary ? (isPoop ? `Type ${bristolRank}` : "Not a sample") : "Waiting"}
              </span>
            </div>
          </div>

          {/* Slides */}
          <div className="flex-1 overflow-hidden relative">
            <motion.div
              className="flex h-full"
              animate={{ x: `${-activeSlide * 100}%` }}
              transition={{ type: "spring", stiffness: 300, damping: 30 }}>

              {/* Slide 0: Results */}
              <div className="w-full flex-shrink-0 flex flex-col p-6 gap-4">
                {isPoop === false ? (
                  <div className="flex-1 flex flex-col items-center justify-center text-center gap-4">
                    <XCircle className="w-14 h-14 text-muted-foreground/40" strokeWidth={1.5} />
                    <div>
                      <p className="text-base font-semibold text-foreground mb-1">Not a stool sample</p>
                      <p className="text-sm text-muted-foreground leading-relaxed">{summary}</p>
                    </div>
                    <p className="text-xs text-muted-foreground/50 font-mono uppercase tracking-widest">
                      Please upload a stool image for Bristol analysis
                    </p>
                  </div>
                ) : bristolRank ? (
                  <>
                    <div className="flex justify-center">
                      <BristolRing rank={bristolRank} animate={appState !== "analyzing"} />
                    </div>
                    <div className="flex-1 overflow-y-auto">
                      {summary && summary.includes("\n\n") ? (
                        summary.split("\n\n").map((para, i) => (
                          <p key={i} className={`text-sm leading-relaxed text-foreground/90 ${i > 0 ? "mt-3" : ""}`}>{para}</p>
                        ))
                      ) : (
                        <p className="text-sm leading-relaxed text-foreground/90">{summary}</p>
                      )}
                    </div>
                  </>
                ) : (
                  <div className="flex-1 flex flex-col items-center justify-center gap-3">
                    <div className="w-32 h-32 rounded-full border-2 border-dashed border-border/30 flex items-center justify-center">
                      <FlaskConical className="w-10 h-10 text-muted-foreground/20" strokeWidth={1} />
                    </div>
                    <p className="text-muted-foreground/40 font-mono text-xs uppercase tracking-widest text-center">
                      {appState === "analyzing" ? "Scanning…" : "Awaiting sample input"}
                    </p>
                  </div>
                )}

                {/* Audio controls */}
                <div className={`pt-4 border-t border-border/50 transition-opacity ${summary && isPoop ? "opacity-100" : "opacity-0 pointer-events-none"}`}>
                  {audioUrl ? (
                    <div className="flex items-center gap-3">
                      <audio ref={audioRef} src={audioUrl} className="hidden" />
                      <motion.div whileTap={{ scale: 0.85, rotate: 12 }}>
                      <Button variant="outline" size="icon"
                        className="h-11 w-11 rounded-full border-amber-500/30 hover:border-amber-500 hover:bg-amber-500/10 text-amber-400 flex-shrink-0"
                        onClick={togglePlay}>
                        {isPlaying ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4 ml-0.5" />}
                      </Button>
                      </motion.div>
                      <div className="flex-1 h-2 bg-secondary rounded-full overflow-hidden">
                        <div className="h-full bg-amber-400 transition-all duration-100 rounded-full" style={{ width: `${audioProgress}%` }} />
                      </div>
                      <Button variant="ghost" size="icon" className="h-9 w-9 text-muted-foreground hover:text-foreground" onClick={replay}>
                        <RotateCcw className="w-4 h-4" />
                      </Button>
                      <Button variant="ghost" size="icon" className="h-9 w-9 text-muted-foreground hover:text-foreground"
                        onClick={() => summary && triggerSpeak(summary)}>
                        <RefreshCw className="w-4 h-4" />
                      </Button>
                    </div>
                  ) : (
                    <motion.div whileTap={{ scale: 0.97 }} className="w-full">
                    <Button variant="secondary"
                      className="w-full h-12 font-mono uppercase tracking-wider text-sm text-amber-400 bg-amber-500/10 hover:bg-amber-500/20 border border-amber-500/20 ripple-btn"
                      disabled={!summary || !isPoop || appState === "speaking"}
                      onClick={() => summary && triggerSpeak(summary)}>
                      {appState === "speaking"
                        ? <><Loader2 className="w-4 h-4 mr-2 animate-spin" />Synthesizing…</>
                        : <><Volume2 className="w-4 h-4 mr-2" />Read Aloud</>}
                    </Button>
                    </motion.div>
                  )}
                </div>
              </div>

              {/* Slide 1: Diet tips */}
              <div className="w-full flex-shrink-0 flex flex-col p-6 gap-4 overflow-y-auto">
                {rankInfo && (
                  <div className="pb-3 border-b border-border/50">
                    <p className="font-semibold text-foreground text-sm">{rankInfo.label} — {rankInfo.health}</p>
                    <p className="text-xs text-muted-foreground mt-0.5">Personalised recommendations</p>
                  </div>
                )}
                <ul className="space-y-3 flex-1">
                  {advice.map((tip, i) => (
                    <li key={i} className="flex gap-3 text-sm leading-relaxed text-foreground/90">
                      <span className="flex-shrink-0 w-5 h-5 rounded-full bg-amber-500/15 text-amber-400 text-xs flex items-center justify-center font-mono font-bold mt-0.5">{i + 1}</span>
                      <span>{tip}</span>
                    </li>
                  ))}
                  {advice.length === 0 && (
                    <li className="text-muted-foreground/40 text-sm text-center py-8 font-mono uppercase tracking-widest">
                      Analyse a sample to see diet tips
                    </li>
                  )}
                </ul>
              </div>
            </motion.div>
          </div>

          {/* Nav */}
          {isPoop && summary && (
            <div className="flex items-center justify-between px-6 py-3 border-t border-border/50 flex-shrink-0">
              {activeSlide === 1 ? (
                <motion.div whileTap={{ scale: 0.93 }}>
                  <Button variant="ghost" size="sm" className="font-mono text-xs uppercase text-muted-foreground gap-1.5 hover:text-foreground"
                    onClick={() => setActiveSlide(0)}>
                    <ChevronLeft className="w-3.5 h-3.5" /> Results
                  </Button>
                </motion.div>
              ) : (
                <div />
              )}
              {activeSlide === 0 ? (
                <motion.div whileTap={{ scale: 0.93 }}>
                  <Button variant="outline" size="sm"
                    className="font-mono text-xs uppercase gap-1.5 border-amber-500/30 text-amber-400 hover:border-amber-500 hover:bg-amber-500/10"
                    onClick={() => setActiveSlide(1)}>
                    Diet Tips <ChevronRight className="w-3.5 h-3.5" />
                  </Button>
                </motion.div>
              ) : (
                <div />
              )}
            </div>
          )}
        </div>
      </div>

      {/* Modals */}
      <AnimatePresence>
        {modalState !== "closed" && (
          <motion.div
            key="modal-backdrop"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.18 }}
            className="fixed inset-0 bg-black/70 backdrop-blur-sm z-[60] flex items-end sm:items-center justify-center sm:p-4"
            onClick={(e) => e.target === e.currentTarget && closeModal()}
          >
            <AnimatePresence mode="wait">

              {modalState === "picker" && (
                <motion.div
                  key="picker"
                  initial={{ opacity: 0, y: 40 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: 20 }}
                  transition={{ type: "spring", stiffness: 380, damping: 34 }}
                  className="glass-panel rounded-t-2xl sm:rounded-2xl p-6 sm:p-8 w-full sm:max-w-sm flex flex-col gap-4"
                >
                  <div className="flex items-center justify-between mb-1">
                    <h2 className="text-xl font-semibold">Upload Sample</h2>
                    <Button variant="ghost" size="icon" className="h-8 w-8" onClick={closeModal}><X className="w-4 h-4" /></Button>
                  </div>
                  <Button size="lg" className="h-14 w-full font-mono uppercase bg-amber-500 hover:bg-amber-400 text-black"
                    onClick={() => { setModalState("closed"); setTimeout(() => fileInputRef.current?.click(), 50); }}>
                    <UploadCloud className="w-5 h-5 mr-2" />Upload from Files
                  </Button>
                  <Button size="lg" variant="secondary" className="h-14 w-full font-mono uppercase border border-border hover:border-amber-500/50"
                    onClick={openCamera}>
                    <Camera className="w-5 h-5 mr-2" />Take a Photo
                  </Button>
                  <div className="h-6 sm:hidden" />
                </motion.div>
              )}

              {modalState === "camera" && (
                <motion.div
                  key="camera"
                  initial={{ opacity: 0, y: 40 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: 20 }}
                  transition={{ type: "spring", stiffness: 380, damping: 34 }}
                  className="glass-panel rounded-t-2xl sm:rounded-2xl overflow-hidden w-full sm:max-w-xl flex flex-col"
                >
                  <div className="flex items-center justify-between px-5 py-4 border-b border-border/50 flex-shrink-0">
                    <h2 className="font-mono text-sm uppercase tracking-widest text-muted-foreground">Camera</h2>
                    <Button variant="ghost" size="icon" className="h-8 w-8" onClick={closeModal}><X className="w-4 h-4" /></Button>
                  </div>
                  <div className="relative bg-black w-full" style={{ aspectRatio: "4/3" }}>
                    {cameraError
                      ? <div className="absolute inset-0 flex flex-col items-center justify-center p-6 gap-3">
                        <p className="text-destructive text-sm text-center">{cameraError}</p>
                        <Button variant="outline" size="sm" onClick={openCamera}>Try Again</Button>
                      </div>
                      : <video ref={videoRef} autoPlay playsInline muted className="w-full h-full object-cover" />}
                  </div>
                  <div className="flex gap-3 p-4 sm:p-5 pb-4">
                    <Button variant="ghost" className="flex-1 font-mono uppercase text-muted-foreground" onClick={closeModal}>Cancel</Button>
                    <Button size="lg" className="flex-1 font-mono uppercase bg-amber-500 hover:bg-amber-400 text-black"
                      disabled={!!cameraError} onClick={capturePhoto}>
                      <Camera className="w-4 h-4 mr-2" />Capture
                    </Button>
                  </div>
                  <div className="h-6 sm:hidden" />
                </motion.div>
              )}

              {modalState === "captured" && capturedDataUrl && (
                <motion.div
                  key="captured"
                  initial={{ opacity: 0, y: 40 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: 20 }}
                  transition={{ type: "spring", stiffness: 380, damping: 34 }}
                  className="glass-panel rounded-t-2xl sm:rounded-2xl overflow-hidden w-full sm:max-w-xl flex flex-col"
                >
                  <div className="flex items-center justify-between px-5 py-4 border-b border-border/50 flex-shrink-0">
                    <h2 className="font-mono text-sm uppercase tracking-widest text-muted-foreground">Preview</h2>
                    <Button variant="ghost" size="icon" className="h-8 w-8" onClick={closeModal}><X className="w-4 h-4" /></Button>
                  </div>
                  <div className="bg-black w-full" style={{ aspectRatio: "4/3" }}>
                    <img src={capturedDataUrl} alt="captured" className="w-full h-full object-cover" />
                  </div>
                  <div className="p-4 sm:p-5 flex flex-col gap-3">
                    <Button size="lg" className="w-full font-mono uppercase bg-amber-500 hover:bg-amber-400 text-black"
                      onClick={useCapturedPhoto}>
                      <Check className="w-4 h-4 mr-2" />Use This Photo
                    </Button>
                    <div className="flex gap-3">
                      <Button variant="secondary" className="flex-1 font-mono uppercase text-sm"
                        onClick={() => { setCapturedDataUrl(null); openCamera(); }}>
                        <RefreshCw className="w-4 h-4 mr-2" />Retake
                      </Button>
                      <Button variant="outline" className="flex-1 font-mono uppercase text-sm border-border hover:border-amber-500/50"
                        onClick={() => {
                          if (!capturedDataUrl) return;
                          const a = document.createElement("a"); a.href = capturedDataUrl;
                          a.download = `photo-${Date.now()}.jpg`; a.click();
                        }}>
                        <Download className="w-4 h-4 mr-2" />Save
                      </Button>
                    </div>
                    <Button variant="ghost" className="w-full text-muted-foreground font-mono text-xs uppercase" onClick={closeModal}>
                      Discard
                    </Button>
                  </div>
                  <div className="h-6 sm:hidden" />
                </motion.div>
              )}

            </AnimatePresence>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

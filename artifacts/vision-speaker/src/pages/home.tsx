import { useState, useRef, useEffect, useCallback } from "react";
import { useAnalyzeImage, useSpeakText } from "@workspace/api-client-react";
import {
  UploadCloud,
  Camera,
  Loader2,
  Play,
  Pause,
  RotateCcw,
  Volume2,
  ImageIcon,
  Zap,
  Activity,
  X,
  Download,
  RefreshCw,
  Check,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { useToast } from "@/hooks/use-toast";

type AppState =
  | "idle"
  | "imageSelected"
  | "analyzing"
  | "summaryReady"
  | "speaking"
  | "audioReady";

type ModalState = "closed" | "picker" | "camera" | "captured";

export default function Home() {
  const [appState, setAppState] = useState<AppState>("idle");
  const [file, setFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [summary, setSummary] = useState<string | null>(null);
  const [audioUrl, setAudioUrl] = useState<string | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [progress, setProgress] = useState(0);

  const [modalState, setModalState] = useState<ModalState>("closed");
  const [capturedDataUrl, setCapturedDataUrl] = useState<string | null>(null);
  const [cameraError, setCameraError] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const audioRef = useRef<HTMLAudioElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const streamRef = useRef<MediaStream | null>(null);

  const { toast } = useToast();
  const analyzeMutation = useAnalyzeImage();
  const speakMutation = useSpeakText();

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
      if (audioUrl) URL.revokeObjectURL(audioUrl);
      stopCamera();
    };
  }, []);

  // Audio progress tracking
  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;

    const onTimeUpdate = () =>
      setProgress((audio.currentTime / (audio.duration || 1)) * 100);
    const onEnded = () => {
      setIsPlaying(false);
      setProgress(100);
    };
    const onPlay = () => setIsPlaying(true);
    const onPause = () => setIsPlaying(false);

    audio.addEventListener("timeupdate", onTimeUpdate);
    audio.addEventListener("ended", onEnded);
    audio.addEventListener("play", onPlay);
    audio.addEventListener("pause", onPause);
    return () => {
      audio.removeEventListener("timeupdate", onTimeUpdate);
      audio.removeEventListener("ended", onEnded);
      audio.removeEventListener("play", onPlay);
      audio.removeEventListener("pause", onPause);
    };
  }, [audioUrl]);

  // ── Camera helpers ────────────────────────────────────────────────────────

  const stopCamera = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
  }, []);

  const openCamera = useCallback(async () => {
    setCameraError(null);
    setModalState("camera");

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: "environment" }, width: { ideal: 1280 }, height: { ideal: 720 } },
        audio: false,
      });
      streamRef.current = stream;

      // Wait for video element to be in DOM
      await new Promise<void>((resolve) => {
        const check = () => {
          if (videoRef.current) resolve();
          else requestAnimationFrame(check);
        };
        check();
      });

      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        videoRef.current.play();
      }
    } catch (err: unknown) {
      const msg =
        err instanceof Error && err.name === "NotAllowedError"
          ? "Camera access denied — please allow camera permission and try again."
          : "Could not open camera. Make sure a camera is connected and try again.";
      setCameraError(msg);
    }
  }, []);

  const capturePhoto = useCallback(() => {
    const video = videoRef.current;
    const canvas = canvasRef.current;
    if (!video || !canvas) return;

    canvas.width = video.videoWidth || 640;
    canvas.height = video.videoHeight || 480;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.drawImage(video, 0, 0);

    const dataUrl = canvas.toDataURL("image/jpeg", 0.92);
    setCapturedDataUrl(dataUrl);
    setModalState("captured");
    stopCamera();
  }, [stopCamera]);

  const retakePhoto = useCallback(() => {
    setCapturedDataUrl(null);
    openCamera();
  }, [openCamera]);

  const savePhotoToDevice = useCallback(() => {
    if (!capturedDataUrl) return;
    const a = document.createElement("a");
    a.href = capturedDataUrl;
    a.download = `photo-${Date.now()}.jpg`;
    a.click();
  }, [capturedDataUrl]);

  const useCapturedPhoto = useCallback(() => {
    if (!capturedDataUrl) return;

    // Convert data URL → File object
    const [header, base64Data] = capturedDataUrl.split(",");
    const mimeMatch = header.match(/:(.*?);/);
    const mimeType = mimeMatch ? mimeMatch[1] : "image/jpeg";
    const byteString = atob(base64Data);
    const ab = new ArrayBuffer(byteString.length);
    const ia = new Uint8Array(ab);
    for (let i = 0; i < byteString.length; i++) ia[i] = byteString.charCodeAt(i);
    const blob = new Blob([ab], { type: mimeType });
    const capturedFile = new File([blob], `camera-${Date.now()}.jpg`, { type: mimeType });

    // Revoke old preview if any
    if (previewUrl) URL.revokeObjectURL(previewUrl);

    setFile(capturedFile);
    setPreviewUrl(URL.createObjectURL(capturedFile));
    setSummary(null);
    setAudioUrl(null);
    setProgress(0);
    setIsPlaying(false);
    setAppState("imageSelected");
    closeModal();
  }, [capturedDataUrl, previewUrl]);

  const closeModal = useCallback(() => {
    stopCamera();
    setCapturedDataUrl(null);
    setCameraError(null);
    setModalState("closed");
  }, [stopCamera]);

  // ── File upload ───────────────────────────────────────────────────────────

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const selectedFile = e.target.files?.[0];
    if (!selectedFile) return;
    e.target.value = "";

    if (!selectedFile.type.startsWith("image/")) {
      toast({ title: "Not an image", description: "Please select an image file (JPG, PNG, WEBP…)", variant: "destructive" });
      return;
    }

    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setFile(selectedFile);
    setPreviewUrl(URL.createObjectURL(selectedFile));
    setSummary(null);
    setAudioUrl(null);
    setProgress(0);
    setIsPlaying(false);
    setAppState("imageSelected");
    closeModal();
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    const dropped = e.dataTransfer.files?.[0];
    if (!dropped?.type.startsWith("image/")) return;

    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setFile(dropped);
    setPreviewUrl(URL.createObjectURL(dropped));
    setSummary(null);
    setAudioUrl(null);
    setProgress(0);
    setIsPlaying(false);
    setAppState("imageSelected");
  };

  // ── Analysis ──────────────────────────────────────────────────────────────

  const toBase64 = (f: File): Promise<{ base64: string; mimeType: string }> =>
    new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.readAsDataURL(f);
      reader.onload = () => {
        const result = reader.result as string;
        const [header, base64] = result.split(",");
        const mimeMatch = header.match(/:(.*?);/);
        resolve({ base64, mimeType: mimeMatch ? mimeMatch[1] : f.type });
      };
      reader.onerror = reject;
    });

  const handleAnalyze = async () => {
    if (!file) return;
    try {
      setAppState("analyzing");
      const { base64, mimeType } = await toBase64(file);

      analyzeMutation.mutate(
        { data: { imageBase64: base64, mimeType } },
        {
          onSuccess: (data) => {
            setSummary(data.summary);
            setAudioUrl(null);
            setProgress(0);
            setIsPlaying(false);
            setAppState("summaryReady");
          },
          onError: (err) => {
            setAppState("imageSelected");
            const message =
              err?.data && typeof err.data === "object" && "error" in err.data
                ? String((err.data as { error: string }).error)
                : "Could not analyze the image. Please try again.";
            toast({ title: "Analysis failed", description: message, variant: "destructive" });
          },
        }
      );
    } catch {
      setAppState("imageSelected");
      toast({ title: "Error", description: "Failed to read the image file.", variant: "destructive" });
    }
  };

  // ── Speech ────────────────────────────────────────────────────────────────

  const handleSpeak = () => {
    if (!summary) return;
    setAppState("speaking");

    speakMutation.mutate(
      { data: { text: summary } },
      {
        onSuccess: (data) => {
          try {
            // Convert base64 to Blob efficiently
            const byteChars = atob(data.audioBase64);
            const byteNums = new Uint8Array(byteChars.length);
            for (let i = 0; i < byteChars.length; i++) {
              byteNums[i] = byteChars.charCodeAt(i);
            }
            const blob = new Blob([byteNums], { type: data.mimeType || "audio/mpeg" });
            const url = URL.createObjectURL(blob);

            if (audioUrl) URL.revokeObjectURL(audioUrl);
            setAudioUrl(url);
            setProgress(0);
            setAppState("audioReady");

            setTimeout(() => {
              audioRef.current?.play().catch(() => {
                toast({ title: "Autoplay blocked", description: "Click the play button to start audio.", variant: "default" });
              });
            }, 150);
          } catch {
            setAppState("summaryReady");
            toast({ title: "Audio error", description: "Failed to decode audio data.", variant: "destructive" });
          }
        },
        onError: (err) => {
          setAppState("summaryReady");
          const message =
            err?.data && typeof err.data === "object" && "error" in err.data
              ? String((err.data as { error: string }).error)
              : "Could not generate speech. Please try again.";
          toast({ title: "Speech failed", description: message, variant: "destructive" });
        },
      }
    );
  };

  const togglePlay = () => {
    if (!audioRef.current) return;
    isPlaying ? audioRef.current.pause() : audioRef.current.play();
  };

  const replay = () => {
    if (!audioRef.current) return;
    audioRef.current.currentTime = 0;
    audioRef.current.play();
  };

  // ── Render ────────────────────────────────────────────────────────────────

  return (
    <div className="min-h-[100dvh] flex flex-col items-center justify-center p-4 sm:p-8">

      {/* Background glows */}
      <div className="fixed inset-0 pointer-events-none overflow-hidden -z-10">
        <div className="absolute top-[-20%] left-[-10%] w-[50%] h-[50%] bg-primary/10 blur-[120px] rounded-full" />
        <div className="absolute bottom-[-20%] right-[-10%] w-[40%] h-[40%] bg-blue-500/10 blur-[100px] rounded-full" />
      </div>

      {/* Hidden inputs */}
      <input
        type="file"
        ref={fileInputRef}
        onChange={handleFileSelect}
        accept="image/*"
        className="hidden"
        data-testid="input-image"
      />
      <canvas ref={canvasRef} className="hidden" />

      <div className="w-full max-w-4xl grid grid-cols-1 lg:grid-cols-2 gap-6 lg:gap-10">

        {/* ── Left: Input ─────────────────────────────────────────────────── */}
        <div className="flex flex-col gap-6">
          <div className="space-y-1">
            <h1 className="text-3xl sm:text-4xl font-semibold tracking-tight text-white flex items-center gap-3">
              <Zap className="w-6 h-6 text-primary" />
              Vision & Voice
            </h1>
            <p className="text-muted-foreground font-mono text-sm uppercase tracking-widest">
              Visual Analysis Module
            </p>
          </div>

          {/* Drop zone */}
          <div
            className={`relative group rounded-xl border-2 border-dashed transition-all duration-300 overflow-hidden
              ${appState === "idle"
                ? "border-border hover:border-primary/50 bg-card/50"
                : "border-border/50 bg-card"}
              aspect-square sm:aspect-video lg:aspect-square
              ${!previewUrl ? "flex items-center justify-center" : ""}
            `}
            onDragOver={(e) => e.preventDefault()}
            onDrop={handleDrop}
          >
            {previewUrl ? (
              <div className="relative w-full h-full group/inner">
                <img
                  src={previewUrl}
                  alt="Selected image preview"
                  className="w-full h-full object-cover transition-transform duration-500 group-hover/inner:scale-[1.02]"
                  data-testid="img-preview"
                />
                <div className="absolute inset-0 bg-black/50 opacity-0 group-hover/inner:opacity-100 transition-opacity duration-300 flex items-center justify-center gap-3 backdrop-blur-sm">
                  <Button
                    variant="secondary"
                    size="sm"
                    className="font-mono"
                    onClick={() => setModalState("picker")}
                    data-testid="button-change-image"
                  >
                    Change Image
                  </Button>
                </div>
              </div>
            ) : (
              <button
                className="flex flex-col items-center justify-center text-center p-6 w-full h-full cursor-pointer"
                onClick={() => setModalState("picker")}
                data-testid="button-open-picker"
              >
                <div className="w-16 h-16 rounded-full bg-secondary/50 flex items-center justify-center mb-4 group-hover:scale-110 group-hover:bg-primary/20 group-hover:text-primary transition-all duration-300">
                  <UploadCloud className="w-8 h-8 text-muted-foreground group-hover:text-primary transition-colors" />
                </div>
                <h3 className="text-lg font-medium text-foreground mb-1">Add an Image</h3>
                <p className="text-sm text-muted-foreground">
                  Drop here, upload a file, or take a photo
                </p>
              </button>
            )}

            {appState === "analyzing" && (
              <div className="absolute inset-0 bg-background/80 backdrop-blur-sm flex flex-col items-center justify-center z-10">
                <Activity className="w-10 h-10 text-primary animate-pulse mb-4" />
                <p className="font-mono text-sm text-primary tracking-widest uppercase">Analyzing Image…</p>
              </div>
            )}
          </div>

          {/* Analyze button */}
          <Button
            size="lg"
            className="h-14 font-mono uppercase tracking-wider text-sm shadow-[0_0_20px_-5px_hsl(var(--primary))]"
            disabled={appState === "idle" || appState === "analyzing"}
            onClick={handleAnalyze}
            data-testid="button-analyze"
          >
            {appState === "analyzing" ? (
              <><Loader2 className="w-4 h-4 mr-2 animate-spin" />Analyzing…</>
            ) : (
              <><ImageIcon className="w-4 h-4 mr-2" />Analyze Image</>
            )}
          </Button>
        </div>

        {/* ── Right: Output ────────────────────────────────────────────────── */}
        <div className="flex flex-col gap-6 h-full">
          <div className="glass-panel rounded-xl p-6 flex-1 flex flex-col min-h-[300px]">
            <div className="flex items-center justify-between mb-6 pb-4 border-b border-border/50">
              <h2 className="font-mono text-sm tracking-widest uppercase text-muted-foreground">Analysis Output</h2>
              <div className="flex items-center gap-2">
                <span className="relative flex h-2 w-2">
                  {summary && <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-primary opacity-75" />}
                  <span className={`relative inline-flex rounded-full h-2 w-2 ${summary ? "bg-primary" : "bg-muted"}`} />
                </span>
                <span className="text-xs font-mono text-muted-foreground">STATUS</span>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto pr-1 mb-6">
              {summary ? (
                <p
                  className="text-base leading-relaxed text-foreground/90 font-light"
                  data-testid="text-summary"
                >
                  {summary}
                </p>
              ) : (
                <div className="h-full flex items-center justify-center text-muted-foreground/40 font-mono text-sm uppercase tracking-widest">
                  Awaiting Input Signal
                </div>
              )}
            </div>

            {/* Audio controls */}
            <div className={`pt-4 border-t border-border/50 transition-opacity duration-300 ${summary ? "opacity-100" : "opacity-30 pointer-events-none"}`}>
              {audioUrl ? (
                <div className="flex items-center gap-3" data-testid="audio-controls">
                  <audio ref={audioRef} src={audioUrl} className="hidden" />
                  <Button
                    variant="outline"
                    size="icon"
                    className="h-11 w-11 rounded-full border-primary/30 hover:border-primary hover:bg-primary/10 text-primary flex-shrink-0"
                    onClick={togglePlay}
                    data-testid="button-play-pause"
                  >
                    {isPlaying ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4 ml-0.5" />}
                  </Button>
                  <div className="flex-1 h-2 bg-secondary rounded-full overflow-hidden">
                    <div
                      className="h-full bg-primary transition-all duration-100"
                      style={{ width: `${progress}%` }}
                    />
                  </div>
                  <Button
                    variant="ghost"
                    size="icon"
                    className="h-9 w-9 text-muted-foreground hover:text-foreground flex-shrink-0"
                    onClick={replay}
                    data-testid="button-replay"
                  >
                    <RotateCcw className="w-4 h-4" />
                  </Button>
                  <Button
                    variant="ghost"
                    size="icon"
                    className="h-9 w-9 text-muted-foreground hover:text-foreground flex-shrink-0"
                    onClick={handleSpeak}
                    title="Re-synthesize"
                    data-testid="button-resynth"
                  >
                    <RefreshCw className="w-4 h-4" />
                  </Button>
                </div>
              ) : (
                <Button
                  variant="secondary"
                  className="w-full h-12 font-mono uppercase tracking-wider text-sm bg-primary/10 text-primary hover:bg-primary/20 border border-primary/20"
                  disabled={!summary || appState === "speaking"}
                  onClick={handleSpeak}
                  data-testid="button-speak"
                >
                  {appState === "speaking" ? (
                    <><Loader2 className="w-4 h-4 mr-2 animate-spin" />Synthesizing Voice…</>
                  ) : (
                    <><Volume2 className="w-4 h-4 mr-2" />Synthesize Voice</>
                  )}
                </Button>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* ── Modals ────────────────────────────────────────────────────────── */}
      {modalState !== "closed" && (
        <div
          className="fixed inset-0 bg-black/70 backdrop-blur-sm z-50 flex items-center justify-center p-4"
          onClick={(e) => e.target === e.currentTarget && closeModal()}
        >
          {/* Source picker */}
          {modalState === "picker" && (
            <div className="glass-panel rounded-2xl p-8 w-full max-w-sm flex flex-col gap-4 animate-in">
              <div className="flex items-center justify-between mb-2">
                <h2 className="text-xl font-semibold text-white">Add an Image</h2>
                <Button variant="ghost" size="icon" className="h-8 w-8 text-muted-foreground" onClick={closeModal}>
                  <X className="w-4 h-4" />
                </Button>
              </div>

              <Button
                size="lg"
                className="h-14 w-full font-mono uppercase tracking-wide"
                onClick={() => {
                  setModalState("closed");
                  setTimeout(() => fileInputRef.current?.click(), 50);
                }}
                data-testid="button-upload-file"
              >
                <UploadCloud className="w-5 h-5 mr-2" />
                Upload from Files
              </Button>

              <Button
                size="lg"
                variant="secondary"
                className="h-14 w-full font-mono uppercase tracking-wide border border-border hover:border-primary/50"
                onClick={openCamera}
                data-testid="button-open-camera"
              >
                <Camera className="w-5 h-5 mr-2" />
                Take a Photo
              </Button>
            </div>
          )}

          {/* Live camera */}
          {modalState === "camera" && (
            <div className="glass-panel rounded-2xl overflow-hidden w-full max-w-xl flex flex-col animate-in">
              <div className="flex items-center justify-between px-5 py-4 border-b border-border/50">
                <h2 className="font-mono text-sm uppercase tracking-widest text-muted-foreground">Camera</h2>
                <Button variant="ghost" size="icon" className="h-8 w-8 text-muted-foreground" onClick={closeModal}>
                  <X className="w-4 h-4" />
                </Button>
              </div>

              <div className="relative bg-black aspect-video">
                {cameraError ? (
                  <div className="absolute inset-0 flex flex-col items-center justify-center p-6 text-center gap-3">
                    <p className="text-destructive text-sm">{cameraError}</p>
                    <Button variant="outline" size="sm" onClick={openCamera}>Try Again</Button>
                  </div>
                ) : (
                  <video
                    ref={videoRef}
                    autoPlay
                    playsInline
                    muted
                    className="w-full h-full object-cover"
                    data-testid="video-camera"
                  />
                )}
              </div>

              <div className="flex gap-3 p-5">
                <Button variant="ghost" className="flex-1 font-mono uppercase tracking-wide text-muted-foreground" onClick={closeModal}>
                  Cancel
                </Button>
                <Button
                  size="lg"
                  className="flex-1 font-mono uppercase tracking-wide"
                  disabled={!!cameraError}
                  onClick={capturePhoto}
                  data-testid="button-capture"
                >
                  <Camera className="w-4 h-4 mr-2" />
                  Capture
                </Button>
              </div>
            </div>
          )}

          {/* Captured preview */}
          {modalState === "captured" && capturedDataUrl && (
            <div className="glass-panel rounded-2xl overflow-hidden w-full max-w-xl flex flex-col animate-in">
              <div className="flex items-center justify-between px-5 py-4 border-b border-border/50">
                <h2 className="font-mono text-sm uppercase tracking-widest text-muted-foreground">Photo Preview</h2>
                <Button variant="ghost" size="icon" className="h-8 w-8 text-muted-foreground" onClick={closeModal}>
                  <X className="w-4 h-4" />
                </Button>
              </div>

              <div className="bg-black aspect-video">
                <img
                  src={capturedDataUrl}
                  alt="Captured photo"
                  className="w-full h-full object-cover"
                  data-testid="img-captured"
                />
              </div>

              <div className="p-5 flex flex-col gap-3">
                <Button
                  size="lg"
                  className="w-full font-mono uppercase tracking-wide"
                  onClick={useCapturedPhoto}
                  data-testid="button-use-photo"
                >
                  <Check className="w-4 h-4 mr-2" />
                  Use This Photo
                </Button>

                <div className="flex gap-3">
                  <Button
                    variant="secondary"
                    className="flex-1 font-mono uppercase tracking-wide text-sm"
                    onClick={retakePhoto}
                    data-testid="button-retake"
                  >
                    <RefreshCw className="w-4 h-4 mr-2" />
                    Retake
                  </Button>
                  <Button
                    variant="outline"
                    className="flex-1 font-mono uppercase tracking-wide text-sm border-border hover:border-primary/50"
                    onClick={savePhotoToDevice}
                    data-testid="button-save-photo"
                  >
                    <Download className="w-4 h-4 mr-2" />
                    Save to Device
                  </Button>
                </div>

                <Button
                  variant="ghost"
                  className="w-full text-muted-foreground font-mono text-xs uppercase tracking-wide"
                  onClick={closeModal}
                  data-testid="button-discard-photo"
                >
                  Discard
                </Button>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

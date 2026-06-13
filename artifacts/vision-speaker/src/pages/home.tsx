import React, { useState, useRef, useEffect } from 'react';
import { useAnalyzeImage, useSpeakText } from '@workspace/api-client-react';
import { UploadCloud, Loader2, Play, Pause, RotateCcw, Volume2, Image as ImageIcon, Zap, Activity } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useToast } from '@/hooks/use-toast';

type AppState = 'idle' | 'imageSelected' | 'analyzing' | 'summaryReady' | 'speaking' | 'audioReady';

export default function Home() {
  const [appState, setAppState] = useState<AppState>('idle');
  const [file, setFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [summary, setSummary] = useState<string | null>(null);
  const [audioUrl, setAudioUrl] = useState<string | null>(null);
  
  const [isPlaying, setIsPlaying] = useState(false);
  const [progress, setProgress] = useState(0);
  
  const fileInputRef = useRef<HTMLInputElement>(null);
  const audioRef = useRef<HTMLAudioElement>(null);
  const { toast } = useToast();

  const analyzeMutation = useAnalyzeImage();
  const speakMutation = useSpeakText();

  useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
      if (audioUrl) URL.revokeObjectURL(audioUrl);
    };
  }, [previewUrl, audioUrl]);

  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;

    const updateProgress = () => {
      setProgress((audio.currentTime / audio.duration) * 100 || 0);
    };

    const handleEnded = () => {
      setIsPlaying(false);
      setProgress(100);
    };

    audio.addEventListener('timeupdate', updateProgress);
    audio.addEventListener('ended', handleEnded);
    audio.addEventListener('play', () => setIsPlaying(true));
    audio.addEventListener('pause', () => setIsPlaying(false));

    return () => {
      audio.removeEventListener('timeupdate', updateProgress);
      audio.removeEventListener('ended', handleEnded);
      audio.removeEventListener('play', () => setIsPlaying(true));
      audio.removeEventListener('pause', () => setIsPlaying(false));
    };
  }, [audioUrl]);

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const selectedFile = e.target.files?.[0];
    if (!selectedFile) return;
    if (!selectedFile.type.startsWith('image/')) {
      toast({ title: 'Invalid file', description: 'Please select an image file.', variant: 'destructive' });
      return;
    }

    setFile(selectedFile);
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setPreviewUrl(URL.createObjectURL(selectedFile));
    setAppState('imageSelected');
    setSummary(null);
    setAudioUrl(null);
    setProgress(0);
    setIsPlaying(false);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    const droppedFile = e.dataTransfer.files?.[0];
    if (droppedFile && droppedFile.type.startsWith('image/')) {
      if (fileInputRef.current) {
        const dataTransfer = new DataTransfer();
        dataTransfer.items.add(droppedFile);
        fileInputRef.current.files = dataTransfer.files;
      }
      setFile(droppedFile);
      if (previewUrl) URL.revokeObjectURL(previewUrl);
      setPreviewUrl(URL.createObjectURL(droppedFile));
      setAppState('imageSelected');
      setSummary(null);
      setAudioUrl(null);
      setProgress(0);
      setIsPlaying(false);
    }
  };

  const toBase64 = (f: File): Promise<string> => {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.readAsDataURL(f);
      reader.onload = () => {
        const result = reader.result as string;
        // remove data:image/...;base64, prefix
        const base64 = result.split(',')[1];
        resolve(base64);
      };
      reader.onerror = error => reject(error);
    });
  };

  const handleAnalyze = async () => {
    if (!file) return;
    try {
      setAppState('analyzing');
      const base64 = await toBase64(file);
      
      analyzeMutation.mutate(
        { data: { imageBase64: base64, mimeType: file.type } },
        {
          onSuccess: (data) => {
            setSummary(data.summary);
            setAppState('summaryReady');
          },
          onError: () => {
            setAppState('imageSelected');
            toast({ title: 'Analysis failed', description: 'Could not process the image.', variant: 'destructive' });
          }
        }
      );
    } catch (err) {
      setAppState('imageSelected');
      toast({ title: 'Error', description: 'Failed to read image file.', variant: 'destructive' });
    }
  };

  const handleSpeak = () => {
    if (!summary) return;
    
    setAppState('speaking');
    speakMutation.mutate(
      { data: { text: summary } },
      {
        onSuccess: (data) => {
          try {
            const blob = new Blob(
              [Uint8Array.from(atob(data.audioBase64), c => c.charCodeAt(0))],
              { type: data.mimeType }
            );
            const url = URL.createObjectURL(blob);
            setAudioUrl(url);
            setAppState('audioReady');
            // Auto play
            setTimeout(() => {
              if (audioRef.current) {
                audioRef.current.play().catch(console.error);
              }
            }, 100);
          } catch (e) {
            setAppState('summaryReady');
            toast({ title: 'Audio error', description: 'Failed to decode audio.', variant: 'destructive' });
          }
        },
        onError: () => {
          setAppState('summaryReady');
          toast({ title: 'Speech generation failed', description: 'Could not generate voice.', variant: 'destructive' });
        }
      }
    );
  };

  const togglePlay = () => {
    if (!audioRef.current) return;
    if (isPlaying) {
      audioRef.current.pause();
    } else {
      audioRef.current.play();
    }
  };

  const replay = () => {
    if (!audioRef.current) return;
    audioRef.current.currentTime = 0;
    audioRef.current.play();
  };

  return (
    <div className="min-h-[100dvh] flex flex-col items-center justify-center p-4 sm:p-8">
      
      {/* Decorative background effects */}
      <div className="fixed inset-0 pointer-events-none overflow-hidden z-[-1]">
        <div className="absolute top-[-20%] left-[-10%] w-[50%] h-[50%] bg-primary/10 blur-[120px] rounded-full" />
        <div className="absolute bottom-[-20%] right-[-10%] w-[40%] h-[40%] bg-blue-500/10 blur-[100px] rounded-full" />
        <div className="absolute inset-0 bg-[url('https://grainy-gradients.vercel.app/noise.svg')] opacity-20 mix-blend-overlay" />
      </div>

      <div className="w-full max-w-4xl grid grid-cols-1 lg:grid-cols-2 gap-6 lg:gap-10 animate-in">
        
        {/* Left Column: Input & Actions */}
        <div className="flex flex-col gap-6">
          <div className="space-y-2">
            <h1 className="text-3xl sm:text-4xl font-semibold tracking-tight text-white flex items-center gap-3">
              <Zap className="w-6 h-6 text-primary" />
              Vision & Voice
            </h1>
            <p className="text-muted-foreground font-mono text-sm uppercase tracking-widest">
              Visual Analysis Module
            </p>
          </div>

          <div 
            className={`
              relative group rounded-xl border-2 border-dashed transition-all duration-300 ease-out overflow-hidden
              ${appState === 'idle' ? 'border-border hover:border-primary/50 bg-card/50' : 'border-border/50 bg-card'}
              ${previewUrl ? 'aspect-square sm:aspect-video lg:aspect-square' : 'aspect-square sm:aspect-video lg:aspect-square flex items-center justify-center'}
            `}
            onDragOver={(e) => e.preventDefault()}
            onDrop={handleDrop}
          >
            <input 
              type="file" 
              ref={fileInputRef}
              onChange={handleFileSelect}
              accept="image/*"
              className="hidden" 
              data-testid="input-image"
            />

            {previewUrl ? (
              <div className="relative w-full h-full group">
                <img 
                  src={previewUrl} 
                  alt="Preview" 
                  className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-[1.02]"
                />
                <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity duration-300 flex items-center justify-center backdrop-blur-sm">
                  <Button 
                    variant="secondary" 
                    size="sm"
                    className="font-mono"
                    onClick={() => fileInputRef.current?.click()}
                    data-testid="button-reselect"
                  >
                    Change Target
                  </Button>
                </div>
              </div>
            ) : (
              <div 
                className="flex flex-col items-center justify-center text-center p-6 cursor-pointer"
                onClick={() => fileInputRef.current?.click()}
              >
                <div className="w-16 h-16 rounded-full bg-secondary/50 flex items-center justify-center mb-4 group-hover:scale-110 group-hover:bg-primary/20 group-hover:text-primary transition-all duration-300">
                  <UploadCloud className="w-8 h-8 text-muted-foreground group-hover:text-primary transition-colors" />
                </div>
                <h3 className="text-lg font-medium text-foreground mb-1">Acquire Target</h3>
                <p className="text-sm text-muted-foreground max-w-[200px]">
                  Drop image data here or click to browse files
                </p>
              </div>
            )}

            {appState === 'analyzing' && (
              <div className="absolute inset-0 bg-background/80 backdrop-blur-sm flex flex-col items-center justify-center z-10">
                <Activity className="w-10 h-10 text-primary animate-pulse mb-4" />
                <p className="font-mono text-sm text-primary tracking-widest uppercase">Processing Signal...</p>
              </div>
            )}
          </div>

          <div className="flex gap-4">
            <Button 
              size="lg"
              className="flex-1 h-14 font-mono uppercase tracking-wider text-sm transition-all shadow-[0_0_20px_-5px_hsl(var(--primary))]"
              disabled={appState === 'idle' || appState === 'analyzing'}
              onClick={handleAnalyze}
              data-testid="button-analyze"
            >
              {appState === 'analyzing' ? (
                <><Loader2 className="w-4 h-4 mr-2 animate-spin" /> Analyzing</>
              ) : (
                <><ImageIcon className="w-4 h-4 mr-2" /> Initialize Scan</>
              )}
            </Button>
          </div>
        </div>

        {/* Right Column: Output */}
        <div className="flex flex-col gap-6 h-full">
          <div className="glass-panel rounded-xl p-6 flex-1 flex flex-col min-h-[300px] relative overflow-hidden">
            <div className="flex items-center justify-between mb-6 pb-4 border-b border-border/50">
              <h2 className="font-mono text-sm tracking-widest uppercase text-muted-foreground">Analysis Output</h2>
              <div className="flex items-center gap-2">
                <span className="relative flex h-2 w-2">
                  {summary ? (
                    <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-primary opacity-75"></span>
                  ) : null}
                  <span className={`relative inline-flex rounded-full h-2 w-2 ${summary ? 'bg-primary' : 'bg-muted'}`}></span>
                </span>
                <span className="text-xs font-mono text-muted-foreground">STATUS</span>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto pr-2 custom-scrollbar">
              {summary ? (
                <p className="text-lg leading-relaxed text-foreground/90 font-light animate-in" data-testid="text-summary">
                  {summary}
                </p>
              ) : (
                <div className="h-full flex items-center justify-center text-muted-foreground/50 font-mono text-sm uppercase">
                  Awaiting Input Signal
                </div>
              )}
            </div>

            {/* Audio Controls (Sticky at bottom of output panel) */}
            <div className={`mt-6 pt-6 border-t border-border/50 transition-all duration-500 ${summary ? 'opacity-100 translate-y-0' : 'opacity-50 pointer-events-none translate-y-4'}`}>
              {audioUrl ? (
                <div className="flex items-center gap-4 animate-in">
                  <audio ref={audioRef} src={audioUrl} className="hidden" data-testid="audio-player" />
                  
                  <Button 
                    variant="outline" 
                    size="icon" 
                    className="h-12 w-12 rounded-full border-primary/30 hover:border-primary hover:bg-primary/10 text-primary"
                    onClick={togglePlay}
                    data-testid="button-play-pause"
                  >
                    {isPlaying ? <Pause className="w-5 h-5" /> : <Play className="w-5 h-5 ml-1" />}
                  </Button>

                  <div className="flex-1 h-2 bg-secondary rounded-full overflow-hidden relative">
                    <div 
                      className="absolute top-0 left-0 h-full bg-primary transition-all duration-100 ease-linear"
                      style={{ width: `${progress}%` }}
                    />
                  </div>

                  <Button 
                    variant="ghost" 
                    size="icon" 
                    className="h-10 w-10 text-muted-foreground hover:text-foreground"
                    onClick={replay}
                    data-testid="button-replay"
                  >
                    <RotateCcw className="w-4 h-4" />
                  </Button>
                </div>
              ) : (
                <Button 
                  variant="secondary"
                  className="w-full h-12 font-mono uppercase tracking-wider text-sm bg-primary/10 text-primary hover:bg-primary/20 border border-primary/20"
                  disabled={!summary || appState === 'speaking'}
                  onClick={handleSpeak}
                  data-testid="button-speak"
                >
                  {appState === 'speaking' ? (
                    <><Loader2 className="w-4 h-4 mr-2 animate-spin" /> Synthesizing Voice</>
                  ) : (
                    <><Volume2 className="w-4 h-4 mr-2" /> Synthesize Voice</>
                  )}
                </Button>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

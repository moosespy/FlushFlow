import { useLocation } from "wouter";
import { motion } from "framer-motion";
import { FlaskConical, ArrowRight } from "lucide-react";

function GoogleIcon() {
  return (
    <svg className="w-5 h-5 flex-shrink-0" viewBox="0 0 24 24">
      <path d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" fill="#4285F4"/>
      <path d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" fill="#34A853"/>
      <path d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" fill="#FBBC05"/>
      <path d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" fill="#EA4335"/>
    </svg>
  );
}

function AppleIcon() {
  return (
    <svg className="w-5 h-5 flex-shrink-0 fill-current" viewBox="0 0 24 24">
      <path d="M18.71 19.5c-.83 1.24-1.71 2.45-3.05 2.47-1.34.03-1.77-.79-3.29-.79-1.53 0-2 .77-3.27.82-1.31.05-2.3-1.32-3.14-2.53C4.25 17 2.94 12.45 4.7 9.39c.87-1.52 2.43-2.48 4.12-2.51 1.28-.02 2.5.87 3.29.87.78 0 2.26-1.07 3.8-.91.65.03 2.47.26 3.64 1.98-.09.06-2.17 1.28-2.15 3.81.03 3.02 2.65 4.03 2.68 4.04-.03.07-.42 1.44-1.38 2.83M13 3.5c.73-.83 1.94-1.46 2.94-1.5.13 1.17-.34 2.35-1.04 3.19-.69.85-1.83 1.51-2.95 1.42-.15-1.15.41-2.35 1.05-3.11z"/>
    </svg>
  );
}

interface LandingProps {
  onGuest: () => void;
}

export default function Landing({ onGuest }: LandingProps) {
  const [, navigate] = useLocation();

  return (
    <div className="min-h-[100dvh] flex flex-col items-center justify-center px-6 py-12 relative overflow-hidden bg-background">

      {/* Ambient glow */}
      <div className="fixed inset-0 pointer-events-none -z-10">
        <div className="absolute top-[-10%] left-1/2 -translate-x-1/2 w-[70%] h-[50%] blur-[130px] rounded-full bg-amber-500/8" />
        <div className="absolute bottom-[-15%] left-1/2 -translate-x-1/2 w-[50%] h-[40%] blur-[110px] rounded-full bg-amber-500/5" />
      </div>

      {/* Logo */}
      <motion.div
        initial={{ opacity: 0, y: -20, scale: 0.9 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ duration: 0.6, ease: [0.22, 1, 0.36, 1] }}
        className="flex flex-col items-center gap-3 mb-6"
      >
        <div className="relative">
          <div className="absolute inset-0 blur-2xl bg-amber-500/25 rounded-full" />
          <FlaskConical className="relative w-16 h-16 text-amber-400" strokeWidth={1.5} />
        </div>
        <div className="text-center">
          <h1 className="text-4xl sm:text-5xl font-semibold text-foreground tracking-tight">Flush Flow</h1>
          <p className="text-muted-foreground font-mono text-xs uppercase tracking-[0.2em] mt-1.5">
            Gut Health · Bristol Scale
          </p>
        </div>
      </motion.div>

      {/* Description */}
      <motion.p
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.15, duration: 0.5 }}
        className="text-foreground/60 text-center max-w-xs text-sm leading-relaxed mb-10"
      >
        AI-powered gut health tracking. Scan your sample, get instant Bristol Scale analysis,
        and understand your diet — all privately on your device.
      </motion.p>

      {/* Auth buttons */}
      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.25, duration: 0.5 }}
        className="w-full max-w-xs flex flex-col gap-3"
      >
        {/* Google */}
        <motion.button
          whileTap={{ scale: 0.97 }}
          onClick={() => navigate("/sign-in")}
          className="flex items-center justify-center gap-3 h-12 w-full rounded-xl bg-white text-gray-800 font-medium text-sm shadow-sm hover:bg-gray-50 active:bg-gray-100 transition-all"
        >
          <GoogleIcon />
          Continue with Google
        </motion.button>

        {/* Apple */}
        <motion.button
          whileTap={{ scale: 0.97 }}
          onClick={() => navigate("/sign-in")}
          className="flex items-center justify-center gap-3 h-12 w-full rounded-xl bg-black text-white font-medium text-sm shadow-sm hover:bg-gray-900 active:bg-gray-800 transition-all border border-white/10"
        >
          <AppleIcon />
          Continue with Apple
        </motion.button>

        {/* Divider */}
        <div className="flex items-center gap-3 my-1">
          <div className="flex-1 h-px bg-border/40" />
          <span className="text-[10px] text-muted-foreground/40 font-mono uppercase tracking-widest">or</span>
          <div className="flex-1 h-px bg-border/40" />
        </div>

        {/* Guest */}
        <motion.button
          whileTap={{ scale: 0.97 }}
          onClick={onGuest}
          className="flex items-center justify-center gap-2 h-11 w-full rounded-xl text-muted-foreground hover:text-foreground text-sm transition-colors disabled:opacity-50 border border-border/30 hover:border-border/60"
        >
          Continue without sign in
          <ArrowRight className="w-4 h-4" />
        </motion.button>
      </motion.div>

      {/* Privacy note */}
      <motion.p
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ delay: 0.5 }}
        className="text-xs text-muted-foreground/35 text-center mt-8 max-w-xs leading-relaxed"
      >
        Images are analysed instantly and never stored by us. Your results stay private on your device.
      </motion.p>
    </div>
  );
}

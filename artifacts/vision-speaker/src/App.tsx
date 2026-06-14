import { useState, useEffect } from "react";
import { ClerkProvider, SignIn, SignUp, useAuth } from "@clerk/react";
import { publishableKeyFromHost } from "@clerk/react/internal";
import { dark } from "@clerk/themes";
import { Switch, Route, useLocation, Router as WouterRouter } from "wouter";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { AnimatePresence, motion } from "framer-motion";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import NotFound from "@/pages/not-found";
import Home from "@/pages/home";
import History from "@/pages/history";
import Settings from "@/pages/settings";
import Impact from "@/pages/impact";
import Landing from "@/pages/landing";
import { TrendingUp, FlaskConical, Settings as SettingsIcon, Leaf } from "lucide-react";

const GUEST_KEY = "flushflow_guest";

const queryClient = new QueryClient({
  defaultOptions: { queries: { retry: false, refetchOnWindowFocus: false } },
});

const clerkPubKey = publishableKeyFromHost(
  window.location.hostname,
  import.meta.env.VITE_CLERK_PUBLISHABLE_KEY,
);

const clerkProxyUrl = import.meta.env.VITE_CLERK_PROXY_URL;
const basePath = import.meta.env.BASE_URL.replace(/\/$/, "");

if (!clerkPubKey) {
  throw new Error("Missing VITE_CLERK_PUBLISHABLE_KEY");
}

const clerkAppearance = {
  theme: dark,
  cssLayerName: "clerk",
  options: {
    logoPlacement: "inside" as const,
    logoLinkUrl: basePath || "/",
    logoImageUrl: `${window.location.origin}${basePath}/logo.svg`,
    socialButtonsPlacement: "top" as const,
    socialButtonsVariant: "blockButton" as const,
  },
  variables: {
    colorPrimary: "#f59e0b",
    colorForeground: "#f8fafc",
    colorMutedForeground: "#94a3b8",
    colorDanger: "#ef4444",
    colorBackground: "#1a2030",
    colorInput: "#111827",
    colorInputForeground: "#f8fafc",
    colorNeutral: "#334155",
    fontFamily: "'Outfit', sans-serif",
    borderRadius: "0.75rem",
  },
  elements: {
    rootBox: "w-full flex justify-center",
    cardBox: "w-[440px] max-w-full overflow-hidden rounded-2xl shadow-2xl border border-white/5",
    card: "!shadow-none !border-0 !bg-transparent !rounded-none",
    footer: "!shadow-none !border-0 !bg-transparent !rounded-none",
    headerTitle: "text-white font-semibold text-xl",
    headerSubtitle: "text-slate-400",
    socialButtonsBlockButtonText: "text-white font-medium",
    formFieldLabel: "text-slate-300 text-sm",
    footerActionLink: "text-amber-400 hover:text-amber-300",
    footerActionText: "text-slate-400",
    dividerText: "text-slate-400",
    identityPreviewEditButton: "text-amber-400",
    formFieldSuccessText: "text-green-400",
    alertText: "text-white",
    logoBox: "flex justify-center mb-2",
    logoImage: "h-12 w-12",
    socialButtonsBlockButton: "border-slate-700 hover:border-amber-500/50 bg-slate-800/50 hover:bg-slate-700/50 transition-all",
    formButtonPrimary: "bg-amber-500 hover:bg-amber-400 text-black font-semibold",
    formFieldInput: "bg-slate-800 border-slate-700 text-white",
    footerAction: "border-t border-slate-800",
    dividerLine: "bg-slate-700",
    alert: "bg-red-900/20 border-red-800",
    otpCodeFieldInput: "bg-slate-800 border-slate-700 text-white",
    formFieldRow: "gap-2",
    main: "gap-4",
  },
};

const pageVariants = {
  initial: { opacity: 0, y: 10 },
  animate: { opacity: 1, y: 0 },
  exit: { opacity: 0, y: -6 },
};
const pageTransition = { duration: 0.22, ease: [0.4, 0, 0.2, 1] as [number, number, number, number] };

function BottomNav() {
  const [location, navigate] = useLocation();
  const tabs = [
    { path: "/",         label: "Scan",     icon: <FlaskConical className="w-5 h-5" /> },
    { path: "/history",  label: "History",  icon: <TrendingUp className="w-5 h-5" /> },
    { path: "/impact",   label: "Impact",   icon: <Leaf className="w-5 h-5" /> },
    { path: "/settings", label: "Settings", icon: <SettingsIcon className="w-5 h-5" /> },
  ];
  return (
    <nav className="fixed bottom-0 left-0 right-0 z-50 bg-background/90 backdrop-blur-md border-t border-border/40">
      <div className="flex justify-around max-w-lg mx-auto">
        {tabs.map((tab) => {
          const active = tab.path === "/" ? location === "/" : location.startsWith(tab.path);
          return (
            <motion.button
              key={tab.path}
              onClick={() => navigate(tab.path)}
              whileTap={{ scale: 0.84 }}
              transition={{ type: "spring", stiffness: 500, damping: 28 }}
              className={`flex flex-col items-center gap-1 py-3 flex-1 transition-all duration-200 relative
                ${active ? "text-amber-400" : "text-muted-foreground hover:text-foreground"}`}
            >
              {active && (
                <motion.span
                  layoutId="nav-indicator"
                  className="absolute top-0 left-1/2 -translate-x-1/2 w-6 h-0.5 rounded-full bg-amber-400"
                  transition={{ type: "spring", stiffness: 400, damping: 35 }}
                />
              )}
              <motion.span
                animate={{ scale: active ? 1.1 : 1 }}
                transition={{ type: "spring", stiffness: 400, damping: 25 }}
              >
                {tab.icon}
              </motion.span>
              <span className="text-[10px] font-mono uppercase tracking-widest">{tab.label}</span>
            </motion.button>
          );
        })}
      </div>
    </nav>
  );
}

function AnimatedRoute({ component: Component }: { component: React.ComponentType }) {
  return (
    <motion.div variants={pageVariants} initial="initial" animate="animate" exit="exit" transition={pageTransition}>
      <Component />
    </motion.div>
  );
}

function MainApp() {
  const [location] = useLocation();
  return (
    <>
      <AnimatePresence mode="wait">
        <Switch key={location}>
          <Route path="/"         component={() => <AnimatedRoute component={Home} />} />
          <Route path="/history"  component={() => <AnimatedRoute component={History} />} />
          <Route path="/impact"   component={() => <AnimatedRoute component={Impact} />} />
          <Route path="/settings" component={() => <AnimatedRoute component={Settings} />} />
          <Route                  component={() => <AnimatedRoute component={NotFound} />} />
        </Switch>
      </AnimatePresence>
      <BottomNav />
    </>
  );
}

function SignInPage() {
  const [location] = useLocation();
  const isSignUp = location.startsWith("/sign-up");
  return (
    <div className="min-h-[100dvh] flex flex-col items-center justify-center px-4 bg-background">
      <div className="w-full max-w-md">
        {isSignUp ? (
          <SignUp routing="path" path={`${basePath}/sign-up`} signInUrl={`${basePath}/sign-in`} />
        ) : (
          <SignIn routing="path" path={`${basePath}/sign-in`} signUpUrl={`${basePath}/sign-up`} />
        )}
      </div>
    </div>
  );
}

function AppContent() {
  const { isSignedIn, isLoaded } = useAuth();
  const [guestMode, setGuestMode] = useState(() => localStorage.getItem(GUEST_KEY) === "true");
  const [location] = useLocation();

  useEffect(() => {
    if (isSignedIn) {
      localStorage.removeItem(GUEST_KEY);
      setGuestMode(false);
    }
  }, [isSignedIn]);

  const isAuthenticated = isSignedIn || guestMode;

  if (location.startsWith("/sign-in") || location.startsWith("/sign-up")) {
    return (
      <Switch>
        <Route path="/sign-in/*?" component={SignInPage} />
        <Route path="/sign-up/*?" component={SignInPage} />
      </Switch>
    );
  }

  if (!isLoaded) {
    return (
      <div className="min-h-[100dvh] flex items-center justify-center bg-background">
        <div className="w-8 h-8 rounded-full border-2 border-amber-400 border-t-transparent animate-spin" />
      </div>
    );
  }

  if (!isAuthenticated) {
    return (
      <Landing
        onGuest={() => {
          localStorage.setItem(GUEST_KEY, "true");
          setGuestMode(true);
        }}
      />
    );
  }

  return <MainApp />;
}

export default function App() {
  return (
    <ClerkProvider
      publishableKey={clerkPubKey}
      proxyUrl={clerkProxyUrl}
      appearance={clerkAppearance}
      routerPush={(to) => window.location.assign(to)}
      routerReplace={(to) => window.location.replace(to)}
    >
      <QueryClientProvider client={queryClient}>
        <TooltipProvider>
          <WouterRouter base={basePath}>
            <AppContent />
          </WouterRouter>
          <Toaster />
        </TooltipProvider>
      </QueryClientProvider>
    </ClerkProvider>
  );
}

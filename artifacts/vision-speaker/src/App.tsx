import { Switch, Route, Router as WouterRouter, useLocation } from "wouter";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { AnimatePresence, motion } from "framer-motion";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import NotFound from "@/pages/not-found";
import Home from "@/pages/home";
import History from "@/pages/history";
import Settings from "@/pages/settings";
import Impact from "@/pages/impact";
import { TrendingUp, FlaskConical, Settings as SettingsIcon, Leaf } from "lucide-react";

const queryClient = new QueryClient({
  defaultOptions: { queries: { retry: false, refetchOnWindowFocus: false } },
});

const pageVariants = {
  initial: { opacity: 0, y: 10 },
  animate: { opacity: 1, y: 0 },
  exit: { opacity: 0, y: -6 },
};
const pageTransition = { duration: 0.22, ease: [0.4, 0, 0.2, 1] as [number, number, number, number] };

function BottomNav() {
  const [location, navigate] = useLocation();
  const tabs = [
    { path: "/",        label: "Scan",    icon: <FlaskConical className="w-5 h-5" /> },
    { path: "/history", label: "History", icon: <TrendingUp className="w-5 h-5" /> },
    { path: "/impact",  label: "Impact",  icon: <Leaf className="w-5 h-5" /> },
    { path: "/settings",label: "Settings",icon: <SettingsIcon className="w-5 h-5" /> },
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
    <motion.div
      variants={pageVariants}
      initial="initial"
      animate="animate"
      exit="exit"
      transition={pageTransition}
    >
      <Component />
    </motion.div>
  );
}

function Router() {
  const [location] = useLocation();
  return (
    <>
      <AnimatePresence mode="wait">
        <Switch key={location}>
          <Route path="/"        component={() => <AnimatedRoute component={Home} />} />
          <Route path="/history" component={() => <AnimatedRoute component={History} />} />
          <Route path="/impact"  component={() => <AnimatedRoute component={Impact} />} />
          <Route path="/settings"component={() => <AnimatedRoute component={Settings} />} />
          <Route                 component={() => <AnimatedRoute component={NotFound} />} />
        </Switch>
      </AnimatePresence>
      <BottomNav />
    </>
  );
}

export default function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <TooltipProvider>
        <WouterRouter base={import.meta.env.BASE_URL.replace(/\/$/, "")}>
          <Router />
        </WouterRouter>
        <Toaster />
      </TooltipProvider>
    </QueryClientProvider>
  );
}

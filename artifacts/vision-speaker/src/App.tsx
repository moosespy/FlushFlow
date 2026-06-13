import { Switch, Route, Router as WouterRouter, useLocation } from "wouter";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import NotFound from "@/pages/not-found";
import Home from "@/pages/home";
import History from "@/pages/history";
import Settings from "@/pages/settings";
import { TrendingUp, FlaskConical, Settings as SettingsIcon } from "lucide-react";

const queryClient = new QueryClient({
  defaultOptions: { queries: { retry: false, refetchOnWindowFocus: false } },
});

function BottomNav() {
  const [location, navigate] = useLocation();
  const tabs = [
    { path: "/",         label: "Scan",     icon: <FlaskConical className="w-5 h-5" /> },
    { path: "/history",  label: "History",  icon: <TrendingUp className="w-5 h-5" /> },
    { path: "/settings", label: "Settings", icon: <SettingsIcon className="w-5 h-5" /> },
  ];
  return (
    <nav className="fixed bottom-0 left-0 right-0 z-50 bg-background/90 backdrop-blur-md border-t border-border/40">
      <div className="flex justify-around max-w-lg mx-auto">
        {tabs.map((tab) => {
          const active = tab.path === "/" ? location === "/" : location.startsWith(tab.path);
          return (
            <button key={tab.path} onClick={() => navigate(tab.path)}
              className={`flex flex-col items-center gap-1 py-3 px-8 transition-all duration-200
                ${active ? "text-amber-400" : "text-muted-foreground hover:text-foreground"}`}>
              {tab.icon}
              <span className="text-[10px] font-mono uppercase tracking-widest">{tab.label}</span>
            </button>
          );
        })}
      </div>
    </nav>
  );
}

function Router() {
  return (
    <>
      <Switch>
        <Route path="/" component={Home} />
        <Route path="/history" component={History} />
        <Route path="/settings" component={Settings} />
        <Route component={NotFound} />
      </Switch>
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

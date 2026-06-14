import { useState } from "react";
import { useLocation } from "wouter";
import { useAuth, useClerk } from "@clerk/react";
import { ChevronLeft, Sun, Moon, Trash2, User, Palette, Droplets, LogOut, Volume2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useToast } from "@/hooks/use-toast";
import {
  getSettings, saveSettings, applySettingsToDOM, clearScans, clearGoals,
  type AppSettings, VOICES,
} from "@/lib/storage";

interface BgOption {
  id: AppSettings["background"];
  label: string;
  dark: string;
  light: string;
}

const BACKGROUNDS: BgOption[] = [
  { id: "default",  label: "Default",  dark: "#151922", light: "#f1f4f8" },
  { id: "midnight", label: "Dusk",     dark: "#08090c", light: "#f4f2f9" },
  { id: "warm",     label: "Warm",     dark: "#160f09", light: "#fdf8f3" },
  { id: "forest",   label: "Forest",   dark: "#091410", light: "#f3f8f5" },
  { id: "ocean",    label: "Ocean",    dark: "#080f18", light: "#f3f6fd" },
];

const GUEST_KEY = "flushflow_guest";
const basePath = import.meta.env.BASE_URL.replace(/\/$/, "");

export default function Settings() {
  const [, navigate] = useLocation();
  const { toast } = useToast();
  const { isSignedIn } = useAuth();
  const { signOut, user } = useClerk();
  const [settings, setSettings] = useState<AppSettings>(() => getSettings());
  const [confirmClear, setConfirmClear] = useState<"history" | "goals" | null>(null);
  const [saved, setSaved] = useState(false);

  const update = (patch: Partial<AppSettings>) => {
    const next = { ...settings, ...patch };
    setSettings(next);
    saveSettings(next);
    applySettingsToDOM(next);
  };

  const saveAccount = () => {
    saveSettings(settings);
    setSaved(true);
    setTimeout(() => setSaved(false), 2000);
    toast({ title: "Account details saved." });
  };

  const handleClear = (what: "history" | "goals") => {
    if (confirmClear !== what) { setConfirmClear(what); return; }
    if (what === "history") { clearScans(); toast({ title: "Scan history cleared." }); }
    if (what === "goals") { clearGoals(); toast({ title: "Goals cleared." }); }
    setConfirmClear(null);
  };

  const isDark = settings.theme === "dark";

  return (
    <div className="min-h-[100dvh] flex flex-col max-w-lg mx-auto px-4 sm:px-6 pb-40">

      {/* Back button */}
      <div className="sticky top-0 z-10 bg-background/80 backdrop-blur-md pt-4 pb-3 border-b border-border/40 mb-6">
        <button onClick={() => navigate("/")}
          className="flex items-center gap-1.5 text-muted-foreground hover:text-foreground transition-colors font-mono text-xs uppercase tracking-widest">
          <ChevronLeft className="w-4 h-4" />Back
        </button>
        <h1 className="text-2xl font-semibold text-foreground mt-2">Settings</h1>
      </div>

      {/* ── Appearance ── */}
      <section className="mb-8">
        <div className="flex items-center gap-2 mb-4">
          <Palette className="w-4 h-4 text-amber-400" />
          <h2 className="font-mono text-xs uppercase tracking-widest text-muted-foreground">Appearance</h2>
        </div>

        {/* Theme toggle */}
        <div className="glass-panel rounded-xl p-4 mb-3">
          <p className="text-sm font-medium text-foreground mb-3">Theme</p>
          <div className="flex gap-2">
            <button
              onClick={() => update({ theme: "dark" })}
              className={`flex-1 flex items-center justify-center gap-2 h-11 rounded-lg border text-sm font-mono uppercase tracking-wide transition-all
                ${isDark
                  ? "bg-amber-500/15 border-amber-500/50 text-amber-400"
                  : "border-border/50 text-muted-foreground hover:border-border hover:text-foreground"}`}>
              <Moon className="w-4 h-4" />Dark
            </button>
            <button
              onClick={() => update({ theme: "light" })}
              className={`flex-1 flex items-center justify-center gap-2 h-11 rounded-lg border text-sm font-mono uppercase tracking-wide transition-all
                ${!isDark
                  ? "bg-amber-500/15 border-amber-500/50 text-amber-400"
                  : "border-border/50 text-muted-foreground hover:border-border hover:text-foreground"}`}>
              <Sun className="w-4 h-4" />Light
            </button>
          </div>
        </div>

        {/* Background selector — both modes */}
        <div className="glass-panel rounded-xl p-4">
          <p className="text-sm font-medium text-foreground mb-1">Background</p>
          <p className="text-xs text-muted-foreground/60 mb-4">
            {isDark ? "Dark colour scheme" : "Light colour scheme"}
          </p>
          <div className="flex gap-3 flex-wrap">
            {BACKGROUNDS.map((bg) => {
              const swatch = isDark ? bg.dark : bg.light;
              const active = settings.background === bg.id;
              return (
                <button
                  key={bg.id}
                  onClick={() => update({ background: bg.id })}
                  title={bg.label}
                  className="flex flex-col items-center gap-1.5 group transition-all"
                >
                  <div
                    className={`w-11 h-11 rounded-xl border-2 transition-all shadow-sm
                      ${active
                        ? "border-amber-400 scale-110 shadow-[0_0_12px_rgba(251,191,36,0.4)]"
                        : "border-border/40 hover:border-border hover:scale-105"}`}
                    style={{ background: swatch }}
                  />
                  <span className={`text-[10px] font-mono uppercase tracking-wider transition-colors
                    ${active ? "text-amber-400" : "text-muted-foreground/60"}`}>
                    {bg.label}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </section>

      {/* ── Voice ── */}
      <section className="mb-8">
        <div className="flex items-center gap-2 mb-4">
          <Volume2 className="w-4 h-4 text-amber-400" />
          <h2 className="font-mono text-xs uppercase tracking-widest text-muted-foreground">Voice</h2>
        </div>
        <div className="glass-panel rounded-xl p-4">
          <p className="text-sm font-medium text-foreground mb-1">Readout Voice</p>
          <p className="text-xs text-muted-foreground/60 mb-4">Used for text-to-speech analysis readouts</p>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
            {VOICES.map((voice) => (
              <button
                key={voice.id}
                onClick={() => update({ voiceId: voice.id })}
                className={`h-11 rounded-lg border text-sm font-mono transition-all
                  ${settings.voiceId === voice.id
                    ? "bg-amber-500/15 border-amber-500/50 text-amber-400"
                    : "border-border/50 text-muted-foreground hover:border-border hover:text-foreground"}`}
              >
                {voice.name}
              </button>
            ))}
          </div>
        </div>
      </section>

      {/* ── Account ── */}
      <section className="mb-8">
        <div className="flex items-center gap-2 mb-4">
          <User className="w-4 h-4 text-amber-400" />
          <h2 className="font-mono text-xs uppercase tracking-widest text-muted-foreground">Account</h2>
        </div>

        <div className="glass-panel rounded-xl p-4 flex flex-col gap-4">
          <div className="flex flex-col gap-1.5">
            <label className="text-xs font-mono uppercase tracking-widest text-muted-foreground">Display Name</label>
            <input
              type="text"
              value={settings.accountName}
              onChange={(e) => setSettings({ ...settings, accountName: e.target.value })}
              placeholder="Your name (optional)"
              className="bg-background border border-border/50 rounded-lg px-3 py-2.5 text-sm text-foreground placeholder:text-muted-foreground/40 focus:outline-none focus:border-amber-500/60 transition-colors"
            />
          </div>
          <div className="flex flex-col gap-1.5">
            <label className="text-xs font-mono uppercase tracking-widest text-muted-foreground">Email</label>
            <input
              type="email"
              value={settings.accountEmail}
              onChange={(e) => setSettings({ ...settings, accountEmail: e.target.value })}
              placeholder="email@example.com (optional)"
              className="bg-background border border-border/50 rounded-lg px-3 py-2.5 text-sm text-foreground placeholder:text-muted-foreground/40 focus:outline-none focus:border-amber-500/60 transition-colors"
            />
          </div>
          <Button
            className={`h-11 font-mono uppercase text-sm transition-all ${saved ? "bg-green-500 hover:bg-green-500 text-white" : "bg-amber-500 hover:bg-amber-400 text-black"}`}
            onClick={saveAccount}>
            {saved ? "Saved ✓" : "Save Changes"}
          </Button>
          <p className="text-xs text-muted-foreground/50 text-center">
            All information is stored locally on this device only.
          </p>
        </div>
      </section>

      {/* ── Data ── */}
      <section className="mb-8">
        <div className="flex items-center gap-2 mb-4">
          <Trash2 className="w-4 h-4 text-amber-400" />
          <h2 className="font-mono text-xs uppercase tracking-widest text-muted-foreground">Data</h2>
        </div>

        <div className="glass-panel rounded-xl p-4 flex flex-col gap-3">
          <p className="text-xs text-muted-foreground">
            All scan history and goals are stored locally in your browser. Clearing them is permanent.
          </p>

          <button
            onClick={() => handleClear("history")}
            className={`w-full h-11 rounded-lg border text-sm font-mono uppercase tracking-wide transition-all
              ${confirmClear === "history"
                ? "bg-red-500/20 border-red-500/60 text-red-400"
                : "border-border/50 text-muted-foreground hover:border-red-500/40 hover:text-red-400"}`}>
            {confirmClear === "history" ? "Tap again to confirm" : "Clear Scan History"}
          </button>

          <button
            onClick={() => handleClear("goals")}
            className={`w-full h-11 rounded-lg border text-sm font-mono uppercase tracking-wide transition-all
              ${confirmClear === "goals"
                ? "bg-red-500/20 border-red-500/60 text-red-400"
                : "border-border/50 text-muted-foreground hover:border-red-500/40 hover:text-red-400"}`}>
            {confirmClear === "goals" ? "Tap again to confirm" : "Clear All Goals"}
          </button>

          {confirmClear && (
            <button onClick={() => setConfirmClear(null)}
              className="text-xs text-muted-foreground/50 font-mono uppercase tracking-widest hover:text-muted-foreground transition-colors text-center">
              Cancel
            </button>
          )}
        </div>
      </section>

      {/* ── Account ── */}
      <section>
        <p className="font-mono text-xs uppercase tracking-widest text-muted-foreground/50 mb-3 px-1">Account</p>
        <div className="glass-panel rounded-xl p-4">
          {isSignedIn && user ? (
            <div className="flex items-center gap-3">
              {user.imageUrl ? (
                <img src={user.imageUrl} alt="avatar" className="w-9 h-9 rounded-full border border-border/50 flex-shrink-0" />
              ) : (
                <div className="w-9 h-9 rounded-full bg-amber-500/20 flex items-center justify-center flex-shrink-0">
                  <User className="w-4 h-4 text-amber-400" />
                </div>
              )}
              <div className="flex-1 min-w-0">
                <p className="text-sm font-medium text-foreground truncate">{user.fullName || user.username || "Signed in"}</p>
                <p className="text-xs text-muted-foreground truncate">{user.primaryEmailAddress?.emailAddress ?? ""}</p>
              </div>
              <Button
                variant="ghost" size="sm"
                className="text-xs text-muted-foreground hover:text-red-400 flex-shrink-0 gap-1.5"
                onClick={() => signOut({ redirectUrl: `${window.location.origin}${basePath}/` })}
              >
                <LogOut className="w-3.5 h-3.5" />Sign out
              </Button>
            </div>
          ) : (
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-full bg-muted/30 flex items-center justify-center flex-shrink-0">
                <User className="w-4 h-4 text-muted-foreground/50" />
              </div>
              <div className="flex-1">
                <p className="text-sm font-medium text-foreground">Guest mode</p>
                <p className="text-xs text-muted-foreground">Sign in to sync across devices</p>
              </div>
              <Button
                variant="outline" size="sm"
                className="text-xs border-amber-500/30 text-amber-400 hover:border-amber-500 hover:bg-amber-500/10 flex-shrink-0"
                onClick={() => {
                  localStorage.removeItem(GUEST_KEY);
                  window.location.assign(`${window.location.origin}${basePath}/`);
                }}
              >
                Sign in
              </Button>
            </div>
          )}
        </div>
      </section>

      {/* ── About ── */}
      <section>
        <div className="glass-panel rounded-xl p-4 text-center">
          <div className="flex items-center justify-center gap-2 mb-1">
            <Droplets className="w-4 h-4 text-amber-400" />
            <p className="text-sm font-semibold text-foreground">Flush Flow</p>
          </div>
          <p className="text-xs text-muted-foreground/40 mt-1">
            Data stored locally · Powered by Groq Llama 4 Scout · Voice by ElevenLabs
          </p>
        </div>
      </section>
    </div>
  );
}

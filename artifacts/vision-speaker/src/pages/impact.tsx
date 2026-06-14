import { useState, useMemo, useEffect, useRef } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip,
  ResponsiveContainer, Cell,
} from "recharts";
import { format, startOfWeek, parseISO, isAfter, subWeeks } from "date-fns";
import { Leaf, Zap, Car, TreePine, Flame, UtensilsCrossed, HelpCircle, Loader2 } from "lucide-react";
import { getScans, type ScanRecord } from "@/lib/storage";
import { StrokeBurst } from "@/components/ParticleBurst";
import { useExplainImpact } from "@workspace/api-client-react";

// ── CO2 constants per avoided meal ────────────────────────────────────
const CO2_BY_INDICATOR: Record<string, number> = {
  red_meat:        4.1,  // 150g beef ~27 kg CO2/kg
  fried_foods:     2.8,  // deep-fried + cooking oils
  high_dairy:      3.2,  // cheese/cream heavy meals
  processed_foods: 1.5,  // packaged/ultra-processed
  low_fiber:       1.2,  // refined grain heavy meal
  alcohol:         1.0,  // brewing + distribution
};

const INDICATOR_LABELS: Record<string, string> = {
  red_meat:        "Red Meat",
  fried_foods:     "Fried Foods",
  high_dairy:      "Dairy",
  processed_foods: "Processed Foods",
  low_fiber:       "Low Fibre",
  alcohol:         "Alcohol",
};

const INDICATOR_COLORS: Record<string, string> = {
  red_meat:        "#ef4444",
  fried_foods:     "#f97316",
  high_dairy:      "#eab308",
  processed_foods: "#8b5cf6",
  low_fiber:       "#6b7280",
  alcohol:         "#3b82f6",
};

const KG_CO2_PER_CAR_MILE = 0.404;
const KG_CO2_PER_TREE_YEAR = 21;

// ── Calculate CO2 for a single scan ──────────────────────────────────
function scanCo2(scan: ScanRecord): number {
  if (!scan.foodIndicators?.length) return 0;
  return scan.foodIndicators.reduce((sum, ind) => sum + (CO2_BY_INDICATOR[ind] ?? 0), 0);
}

function weekLabel(dateStr: string): string {
  return format(startOfWeek(parseISO(dateStr), { weekStartsOn: 1 }), "MMM d");
}

interface WeekBucket {
  week: string;
  co2Saved: number;
  meals: number;
  topIndicator: string;
}

function buildWeeklyData(scans: ScanRecord[]): WeekBucket[] {
  const cutoff = subWeeks(new Date(), 12);
  const recent = scans.filter((s) => s.foodIndicators?.length && isAfter(parseISO(s.date), cutoff));

  const map: Record<string, { co2: number; meals: number; counts: Record<string, number> }> = {};
  for (const s of recent) {
    const key = weekLabel(s.date);
    if (!map[key]) map[key] = { co2: 0, meals: 0, counts: {} };
    map[key].co2 += scanCo2(s);
    map[key].meals += 1;
    for (const ind of s.foodIndicators ?? []) {
      map[key].counts[ind] = (map[key].counts[ind] ?? 0) + 1;
    }
  }

  return Object.entries(map)
    .map(([week, d]) => ({
      week,
      co2Saved: Math.round(d.co2 * 10) / 10,
      meals: d.meals,
      topIndicator: Object.entries(d.counts).sort(([,a],[,b]) => b - a)[0]?.[0] ?? "red_meat",
    }))
    .sort((a, b) => (a.week < b.week ? -1 : 1));
}

// ── Breakdown by food type ────────────────────────────────────────────
function buildBreakdown(scans: ScanRecord[]) {
  const counts: Record<string, { count: number; co2: number }> = {};
  for (const s of scans) {
    for (const ind of s.foodIndicators ?? []) {
      if (!counts[ind]) counts[ind] = { count: 0, co2: 0 };
      counts[ind].count += 1;
      counts[ind].co2 += CO2_BY_INDICATOR[ind] ?? 0;
    }
  }
  return Object.entries(counts)
    .map(([ind, d]) => ({ ind, ...d }))
    .sort((a, b) => b.co2 - a.co2);
}

// ── Animated counter ──────────────────────────────────────────────────
function AnimatedNumber({ value, decimals = 1 }: { value: number; decimals?: number }) {
  const [displayed, setDisplayed] = useState(0);
  const frameRef = useRef<number | null>(null);
  const duration = 1400;

  useEffect(() => {
    const start = performance.now();
    const animate = (now: number) => {
      const progress = Math.min((now - start) / duration, 1);
      const ease = 1 - Math.pow(1 - progress, 3);
      setDisplayed(value * ease);
      if (progress < 1) frameRef.current = requestAnimationFrame(animate);
    };
    frameRef.current = requestAnimationFrame(animate);
    return () => { if (frameRef.current !== null) cancelAnimationFrame(frameRef.current); };
  }, [value]);

  return <>{displayed.toFixed(decimals)}</>;
}

// ── Custom tooltip ────────────────────────────────────────────────────
function BarTooltip({ active, payload }: { active?: boolean; payload?: { payload: WeekBucket }[] }) {
  if (!active || !payload?.[0]) return null;
  const d = payload[0].payload;
  return (
    <div className="bg-card border border-border/50 rounded-lg p-3 shadow-xl text-xs">
      <p className="text-muted-foreground mb-1">Week of {d.week}</p>
      <p className="font-semibold text-green-400">{d.co2Saved.toFixed(1)} kg CO₂ saved</p>
      <p className="text-foreground/70 mt-0.5">{d.meals} scan{d.meals !== 1 ? "s" : ""} · {INDICATOR_LABELS[d.topIndicator] ?? d.topIndicator}</p>
    </div>
  );
}

// ── Main ──────────────────────────────────────────────────────────────
export default function Impact() {
  const [revealed, setRevealed] = useState(false);
  const [explanation, setExplanation] = useState<string | null>(null);
  const scans = useMemo(() => getScans(), []);
  const weeklyData = useMemo(() => buildWeeklyData(scans), [scans]);
  const breakdown = useMemo(() => buildBreakdown(scans), [scans]);

  const totalCo2 = useMemo(() => scans.reduce((s, sc) => s + scanCo2(sc), 0), [scans]);
  const carMilesSaved = totalCo2 / KG_CO2_PER_CAR_MILE;
  const treeDaysSaved = (totalCo2 / KG_CO2_PER_TREE_YEAR) * 365;
  const qualifyingScans = useMemo(() => scans.filter((s) => s.foodIndicators?.length).length, [scans]);
  const allIndicators = useMemo(() => [...new Set(scans.flatMap((s) => s.foodIndicators ?? []))], [scans]);

  const { mutate: fetchExplanation, isPending: loadingExplanation } = useExplainImpact({
    mutation: { onSuccess: (d) => setExplanation(d.explanation) },
  });

  const maxBar = Math.max(...weeklyData.map((d) => d.co2Saved), 1);

  return (
    <div className="min-h-[100dvh] flex flex-col px-4 sm:px-8 pt-4 sm:pt-8 pb-40 max-w-2xl mx-auto">
      <div className="mb-6 mt-2 flex items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold text-foreground flex items-center gap-2">
            <Leaf className="w-6 h-6 text-green-400" />
            Eco Impact
          </h1>
          <p className="text-muted-foreground font-mono text-sm uppercase tracking-widest mt-1">
            Carbon saved from diet changes
          </p>
        </div>
        <div className="flex items-center gap-1.5 bg-green-500/10 border border-green-500/30 rounded-full px-3 py-1.5 flex-shrink-0">
          <Zap className="w-3.5 h-3.5 text-green-400" />
          <span className="text-xs font-mono text-green-400 uppercase tracking-wider">
            {qualifyingScans} swaps
          </span>
        </div>
      </div>

      {/* Big CTA button with stroke burst effect */}
      <StrokeBurst
        color="#22c55e"
        className="mb-6"
        onBurst={() => setRevealed((v) => !v)}
      >
        <motion.div whileTap={{ scale: 0.97 }}>
          <button
            className={`w-full rounded-xl border-2 transition-all duration-500 p-5 flex items-center justify-between gap-4 group ripple-btn
              ${revealed
                ? "border-green-500/60 bg-green-500/10 shadow-[0_0_40px_-8px_rgba(34,197,94,0.4)]"
                : "border-green-500/30 bg-green-500/5 hover:border-green-500/60 hover:bg-green-500/10 hover:shadow-[0_0_40px_-8px_rgba(34,197,94,0.3)]"
              }`}
          >
            <div className="flex items-center gap-4">
              <div className={`w-12 h-12 rounded-full flex items-center justify-center transition-all duration-500
                ${revealed ? "bg-green-500/30" : "bg-green-500/15 group-hover:bg-green-500/25"}`}>
                <Leaf className={`w-6 h-6 transition-all duration-500 ${revealed ? "text-green-300 scale-110" : "text-green-400"}`} />
              </div>
              <div className="text-left">
                <p className="font-semibold text-foreground text-sm">
                  {revealed ? "Your Carbon Savings" : "Calculate My Carbon Impact"}
                </p>
                <p className="text-xs text-muted-foreground mt-0.5">
                  Based on {qualifyingScans} scan{qualifyingScans !== 1 ? "s" : ""} with AI-detected diet markers
                </p>
              </div>
            </div>
            <motion.div animate={{ rotate: revealed ? 180 : 0 }} transition={{ duration: 0.3 }}>
              <svg className="w-5 h-5 text-green-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
              </svg>
            </motion.div>
          </button>
        </motion.div>
      </StrokeBurst>

      {/* Revealed content */}
      <AnimatePresence>
        {revealed && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: "auto" }}
            exit={{ opacity: 0, height: 0 }}
            transition={{ duration: 0.4, ease: [0.4, 0, 0.2, 1] }}
            className="overflow-hidden"
          >
            {qualifyingScans === 0 ? (
              <motion.div
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.15 }}
                className="glass-panel rounded-xl p-8 text-center"
              >
                <Flame className="w-10 h-10 text-muted-foreground/30 mx-auto mb-3" strokeWidth={1.5} />
                <p className="text-muted-foreground/60 font-mono text-xs uppercase tracking-widest mb-2">
                  No diet markers detected yet
                </p>
                <p className="text-muted-foreground/50 text-xs leading-relaxed">
                  Scan a sample — the AI visually analyses colour, texture, and form to detect
                  red meat, fried foods, dairy, and processed food markers. Each flagged scan
                  counts as a swap here.
                </p>
              </motion.div>
            ) : (
              <div className="flex flex-col gap-5">

                {/* Stats row */}
                <motion.div
                  initial={{ opacity: 0, y: 12 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: 0.1 }}
                  className="grid grid-cols-3 gap-3"
                >
                  {[
                    { icon: <Leaf className="w-4 h-4 text-green-400" />, value: <AnimatedNumber value={totalCo2} />, unit: "kg CO₂", label: "Total saved", color: "text-green-400" },
                    { icon: <Car className="w-4 h-4 text-blue-400" />, value: <AnimatedNumber value={carMilesSaved} decimals={0} />, unit: "miles", label: "Car equiv.", color: "text-blue-400" },
                    { icon: <TreePine className="w-4 h-4 text-emerald-400" />, value: <AnimatedNumber value={treeDaysSaved} decimals={0} />, unit: "tree-days", label: "Absorbed", color: "text-emerald-400" },
                  ].map((s, i) => (
                    <motion.div key={i} initial={{ opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }} transition={{ delay: 0.15 + i * 0.07 }}
                      className="glass-panel rounded-xl p-3 flex flex-col items-center text-center gap-1">
                      {s.icon}
                      <p className={`text-lg font-bold tabular-nums ${s.color}`}>{s.value}</p>
                      <p className="text-[10px] text-muted-foreground font-mono">{s.unit}</p>
                      <p className="text-[9px] text-muted-foreground/60 uppercase tracking-widest leading-tight">{s.label}</p>
                    </motion.div>
                  ))}
                </motion.div>

                {/* Bar chart */}
                <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.25 }}
                  className="glass-panel rounded-xl p-4">
                  <div className="flex items-center justify-between mb-3">
                    <span className="font-mono text-xs text-muted-foreground uppercase tracking-widest">kg CO₂ saved / week</span>
                    <span className="font-mono text-xs text-muted-foreground">Last 12 wks</span>
                  </div>
                  {weeklyData.length === 0 ? (
                    <div className="h-40 flex items-center justify-center">
                      <p className="text-muted-foreground/40 text-xs font-mono uppercase tracking-widest">No recent data</p>
                    </div>
                  ) : (
                    <ResponsiveContainer width="100%" height={180}>
                      <BarChart data={weeklyData} margin={{ top: 4, right: 4, left: -24, bottom: 0 }}>
                        <CartesianGrid strokeDasharray="3 3" stroke="rgba(128,128,128,0.1)" vertical={false} />
                        <XAxis dataKey="week" tick={{ fontSize: 9, fill: "rgba(128,128,128,0.5)" }} axisLine={false} tickLine={false} />
                        <YAxis tick={{ fontSize: 9, fill: "rgba(128,128,128,0.5)" }} axisLine={false} tickLine={false} />
                        <Tooltip content={(p) => <BarTooltip active={p.active} payload={p.payload as { payload: WeekBucket }[]} />} cursor={{ fill: "rgba(34,197,94,0.06)" }} />
                        <Bar dataKey="co2Saved" radius={[4, 4, 0, 0]}>
                          {weeklyData.map((entry, index) => (
                            <Cell
                              key={`cell-${index}`}
                              fill={INDICATOR_COLORS[entry.topIndicator] ?? "#22c55e"}
                              fillOpacity={0.4 + 0.6 * (entry.co2Saved / maxBar)}
                            />
                          ))}
                        </Bar>
                      </BarChart>
                    </ResponsiveContainer>
                  )}
                </motion.div>

                {/* Breakdown by food type */}
                {breakdown.length > 0 && (
                  <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.32 }}
                    className="glass-panel rounded-xl p-4">
                    <div className="flex items-center gap-2 mb-3">
                      <UtensilsCrossed className="w-4 h-4 text-muted-foreground" />
                      <span className="font-mono text-xs text-muted-foreground uppercase tracking-widest">By food type</span>
                    </div>
                    <div className="flex flex-col gap-2.5">
                      {breakdown.map((b) => (
                        <div key={b.ind} className="flex items-center gap-3">
                          <div className="w-2.5 h-2.5 rounded-full flex-shrink-0" style={{ background: INDICATOR_COLORS[b.ind] ?? "#22c55e" }} />
                          <span className="text-xs text-foreground/80 flex-1">{INDICATOR_LABELS[b.ind] ?? b.ind}</span>
                          <span className="text-xs font-mono text-muted-foreground">{b.count} scan{b.count !== 1 ? "s" : ""}</span>
                          <span className="text-xs font-mono font-semibold text-green-400">{b.co2.toFixed(1)} kg</span>
                        </div>
                      ))}
                    </div>
                  </motion.div>
                )}

                {/* AI explainer */}
                <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.4 }}
                  className="glass-panel rounded-xl p-4">
                  <div className="flex items-center justify-between mb-3">
                    <div className="flex items-center gap-2">
                      <HelpCircle className="w-4 h-4 text-muted-foreground" />
                      <span className="font-mono text-xs uppercase tracking-widest text-muted-foreground">How was this calculated?</span>
                    </div>
                    {!explanation && (
                      <motion.button
                        whileTap={{ scale: 0.92 }}
                        disabled={loadingExplanation}
                        onClick={() => fetchExplanation({ data: { foodIndicators: allIndicators, totalCo2, scanCount: qualifyingScans } })}
                        className="flex items-center gap-1.5 text-xs font-mono uppercase tracking-widest text-green-400 border border-green-500/30 hover:border-green-500/60 hover:bg-green-500/10 rounded-lg px-3 py-1.5 transition-all disabled:opacity-50"
                      >
                        {loadingExplanation
                          ? <><Loader2 className="w-3 h-3 animate-spin" />Thinking…</>
                          : <>Ask AI</>}
                      </motion.button>
                    )}
                  </div>

                  <AnimatePresence mode="wait">
                    {explanation ? (
                      <motion.div
                        key="explanation"
                        initial={{ opacity: 0, y: 6 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0 }}
                        transition={{ duration: 0.35 }}
                      >
                        <p className="text-sm text-foreground/80 leading-relaxed">{explanation}</p>
                        <button
                          onClick={() => { setExplanation(null); }}
                          className="mt-3 text-[10px] font-mono uppercase tracking-widest text-muted-foreground/50 hover:text-muted-foreground transition-colors"
                        >
                          Ask again
                        </button>
                      </motion.div>
                    ) : !loadingExplanation ? (
                      <motion.p
                        key="prompt"
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        className="text-xs text-muted-foreground/50 leading-relaxed"
                      >
                        Tap "Ask AI" and I'll give you a plain-English breakdown of exactly how your stool appearance translated into these carbon numbers.
                      </motion.p>
                    ) : (
                      <motion.div key="loading" initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="flex items-center gap-2 py-2">
                        <Loader2 className="w-4 h-4 text-green-400 animate-spin" />
                        <span className="text-xs text-muted-foreground font-mono">Generating your personalised explanation…</span>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </motion.div>
              </div>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

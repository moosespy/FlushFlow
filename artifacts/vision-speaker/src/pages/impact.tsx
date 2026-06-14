import { useState, useMemo, useEffect, useRef } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip,
  ResponsiveContainer, Cell,
} from "recharts";
import { format, startOfWeek, parseISO, isAfter, subWeeks } from "date-fns";
import { Leaf, Zap, Car, TreePine, ChevronDown, ChevronUp, Flame } from "lucide-react";
import { Button } from "@/components/ui/button";
import { getScans, type ScanRecord } from "@/lib/storage";

// ── CO2 constants ─────────────────────────────────────────────────────────
const KG_CO2_PER_MEAL = 4.1; // ~150 g beef = ~4.1 kg CO2e (IPCC beef avg 27 kg CO2/kg)
const KG_CO2_PER_CAR_MILE = 0.404; // EPA average passenger car
const KG_CO2_PER_TREE_YEAR = 21; // EPA average tree absorption per year

function isRedMeatAdvice(scan: ScanRecord): boolean {
  const text = [...scan.dietaryAdvice, scan.summary].join(" ").toLowerCase();
  return (
    text.includes("red meat") ||
    text.includes("beef") ||
    text.includes("fatty meal") ||
    text.includes("spicy food") ||
    scan.bristolRank >= 5
  );
}

function weekLabel(dateStr: string): string {
  const weekStart = startOfWeek(parseISO(dateStr), { weekStartsOn: 1 });
  return format(weekStart, "MMM d");
}

interface WeekBucket {
  week: string;
  co2Saved: number;
  meals: number;
}

function buildWeeklyData(scans: ScanRecord[]): WeekBucket[] {
  const qualifying = scans.filter(isRedMeatAdvice);
  const cutoff = subWeeks(new Date(), 12);
  const recent = qualifying.filter((s) => isAfter(parseISO(s.date), cutoff));

  const map: Record<string, WeekBucket> = {};
  for (const s of recent) {
    const key = weekLabel(s.date);
    if (!map[key]) map[key] = { week: key, co2Saved: 0, meals: 0 };
    map[key].co2Saved += KG_CO2_PER_MEAL;
    map[key].meals += 1;
  }
  return Object.values(map).sort((a, b) => (a.week < b.week ? -1 : 1));
}

// ── Animated counter ──────────────────────────────────────────────────────
function AnimatedNumber({ value, decimals = 1 }: { value: number; decimals?: number }) {
  const [displayed, setDisplayed] = useState(0);
  const frameRef = useRef<number | null>(null);
  const startRef = useRef<number | null>(null);
  const duration = 1400;

  useEffect(() => {
    const start = performance.now();
    startRef.current = start;
    const animate = (now: number) => {
      const elapsed = now - start;
      const progress = Math.min(elapsed / duration, 1);
      const ease = 1 - Math.pow(1 - progress, 3);
      setDisplayed(value * ease);
      if (progress < 1) frameRef.current = requestAnimationFrame(animate);
    };
    frameRef.current = requestAnimationFrame(animate);
    return () => { if (frameRef.current !== null) cancelAnimationFrame(frameRef.current); };
  }, [value]);

  return <>{displayed.toFixed(decimals)}</>;
}

// ── Custom tooltip ─────────────────────────────────────────────────────────
function BarTooltip({ active, payload }: { active?: boolean; payload?: { payload: WeekBucket }[] }) {
  if (!active || !payload?.[0]) return null;
  const d = payload[0].payload;
  return (
    <div className="bg-card border border-border/50 rounded-lg p-3 shadow-xl text-xs">
      <p className="text-muted-foreground mb-1">Week of {d.week}</p>
      <p className="font-semibold text-green-400">{d.co2Saved.toFixed(1)} kg CO₂ saved</p>
      <p className="text-foreground/70 mt-0.5">{d.meals} meal{d.meals !== 1 ? "s" : ""} swapped</p>
    </div>
  );
}

// ── Main ──────────────────────────────────────────────────────────────────
export default function Impact() {
  const [revealed, setRevealed] = useState(false);
  const scans = useMemo(() => getScans(), []);
  const weeklyData = useMemo(() => buildWeeklyData(scans), [scans]);

  const totalCo2 = useMemo(
    () => scans.filter(isRedMeatAdvice).length * KG_CO2_PER_MEAL,
    [scans]
  );
  const carMilesSaved = totalCo2 / KG_CO2_PER_CAR_MILE;
  const treeDaysSaved = (totalCo2 / KG_CO2_PER_TREE_YEAR) * 365;
  const qualifyingScans = scans.filter(isRedMeatAdvice).length;

  const maxBar = Math.max(...weeklyData.map((d) => d.co2Saved), 1);

  return (
    <div className="min-h-[100dvh] flex flex-col p-4 sm:p-8 pb-28 max-w-2xl mx-auto">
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
        <div className="flex items-center gap-1.5 bg-green-500/10 border border-green-500/30 rounded-full px-3 py-1.5">
          <Zap className="w-3.5 h-3.5 text-green-400" />
          <span className="text-xs font-mono text-green-400 uppercase tracking-wider">
            {qualifyingScans} swaps
          </span>
        </div>
      </div>

      {/* Big CTA button */}
      <motion.div
        whileTap={{ scale: 0.97 }}
        className="mb-6"
      >
        <button
          onClick={() => setRevealed((v) => !v)}
          className={`w-full rounded-xl border-2 transition-all duration-500 p-5 flex items-center justify-between gap-4 group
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
                Based on {qualifyingScans} dietary recommendation{qualifyingScans !== 1 ? "s" : ""} from your scans
              </p>
            </div>
          </div>
          <motion.div animate={{ rotate: revealed ? 180 : 0 }} transition={{ duration: 0.3 }}>
            <ChevronDown className="w-5 h-5 text-green-400" />
          </motion.div>
        </button>
      </motion.div>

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
                  No dietary swaps tracked yet
                </p>
                <p className="text-muted-foreground/50 text-xs">
                  Scan a sample — when the AI recommends reducing red meat or heavy foods,
                  each swap is counted here.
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
                    {
                      icon: <Leaf className="w-4 h-4 text-green-400" />,
                      value: <AnimatedNumber value={totalCo2} decimals={1} />,
                      unit: "kg CO₂",
                      label: "Total saved",
                      color: "text-green-400",
                    },
                    {
                      icon: <Car className="w-4 h-4 text-blue-400" />,
                      value: <AnimatedNumber value={carMilesSaved} decimals={0} />,
                      unit: "miles",
                      label: "Car equivalent",
                      color: "text-blue-400",
                    },
                    {
                      icon: <TreePine className="w-4 h-4 text-emerald-400" />,
                      value: <AnimatedNumber value={treeDaysSaved} decimals={0} />,
                      unit: "tree-days",
                      label: "Absorption equiv.",
                      color: "text-emerald-400",
                    },
                  ].map((s, i) => (
                    <motion.div
                      key={i}
                      initial={{ opacity: 0, scale: 0.9 }}
                      animate={{ opacity: 1, scale: 1 }}
                      transition={{ delay: 0.15 + i * 0.07 }}
                      className="glass-panel rounded-xl p-3 flex flex-col items-center text-center gap-1"
                    >
                      {s.icon}
                      <p className={`text-lg font-bold tabular-nums ${s.color}`}>{s.value}</p>
                      <p className="text-[10px] text-muted-foreground font-mono">{s.unit}</p>
                      <p className="text-[9px] text-muted-foreground/60 uppercase tracking-widest leading-tight">
                        {s.label}
                      </p>
                    </motion.div>
                  ))}
                </motion.div>

                {/* Bar chart */}
                <motion.div
                  initial={{ opacity: 0, y: 12 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: 0.25 }}
                  className="glass-panel rounded-xl p-4"
                >
                  <div className="flex items-center justify-between mb-3">
                    <span className="font-mono text-xs text-muted-foreground uppercase tracking-widest">
                      kg CO₂ saved / week
                    </span>
                    <span className="font-mono text-xs text-muted-foreground">Last 12 wks</span>
                  </div>
                  {weeklyData.length === 0 ? (
                    <div className="h-40 flex items-center justify-center">
                      <p className="text-muted-foreground/40 text-xs font-mono uppercase tracking-widest">
                        No recent data
                      </p>
                    </div>
                  ) : (
                    <ResponsiveContainer width="100%" height={180}>
                      <BarChart data={weeklyData} margin={{ top: 4, right: 4, left: -24, bottom: 0 }}>
                        <CartesianGrid strokeDasharray="3 3" stroke="rgba(128,128,128,0.1)" vertical={false} />
                        <XAxis
                          dataKey="week"
                          tick={{ fontSize: 9, fill: "rgba(128,128,128,0.5)" }}
                          axisLine={false}
                          tickLine={false}
                        />
                        <YAxis
                          tick={{ fontSize: 9, fill: "rgba(128,128,128,0.5)" }}
                          axisLine={false}
                          tickLine={false}
                        />
                        <Tooltip
                          content={(p) => (
                            <BarTooltip
                              active={p.active}
                              payload={p.payload as { payload: WeekBucket }[]}
                            />
                          )}
                          cursor={{ fill: "rgba(34,197,94,0.06)" }}
                        />
                        <Bar dataKey="co2Saved" radius={[4, 4, 0, 0]}>
                          {weeklyData.map((entry, index) => (
                            <Cell
                              key={`cell-${index}`}
                              fill={`rgba(34,197,94,${0.35 + 0.65 * (entry.co2Saved / maxBar)})`}
                            />
                          ))}
                        </Bar>
                      </BarChart>
                    </ResponsiveContainer>
                  )}
                </motion.div>

                {/* Explanation */}
                <motion.div
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: 0.35 }}
                  className="glass-panel rounded-xl p-4"
                >
                  <p className="font-mono text-xs uppercase tracking-widest text-muted-foreground mb-3">
                    How this is calculated
                  </p>
                  <ul className="space-y-2">
                    {[
                      "Each scan where the AI recommends reducing red meat or fatty meals counts as one meal swapped.",
                      "Beef produces ~27 kg CO₂ per kg (IPCC). A 150 g serving = ~4.1 kg CO₂ avoided.",
                      "Car equivalent uses the EPA average of 0.4 kg CO₂ per mile driven.",
                      "Tree absorption is based on EPA's 21 kg CO₂ absorbed per mature tree per year.",
                    ].map((line, i) => (
                      <li key={i} className="flex gap-2.5 text-xs text-foreground/70 leading-relaxed">
                        <span className="flex-shrink-0 w-4 h-4 rounded-full bg-green-500/15 text-green-400 text-[9px] flex items-center justify-center font-bold mt-0.5">
                          {i + 1}
                        </span>
                        {line}
                      </li>
                    ))}
                  </ul>
                </motion.div>
              </div>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

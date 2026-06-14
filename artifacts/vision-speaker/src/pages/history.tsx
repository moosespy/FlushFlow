import { useState, useMemo } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip,
  ResponsiveContainer, ReferenceLine, DotProps,
} from "recharts";
import { format, subDays, subYears, parseISO, isAfter } from "date-fns";
import { Plus, Trash2, CheckCircle, Clock, ChevronDown, ChevronUp, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { getScans, getGoals, saveGoals, rankColor, BRISTOL_INFO, type ScanRecord, type Goal } from "@/lib/storage";

// ── Helpers ────────────────────────────────────────────────────────────────
const RANGES = ["7D", "30D", "90D", "1Y", "All"] as const;
type Range = (typeof RANGES)[number];

function cutoffDate(range: Range): Date | null {
  const now = new Date();
  if (range === "7D")  return subDays(now, 7);
  if (range === "30D") return subDays(now, 30);
  if (range === "90D") return subDays(now, 90);
  if (range === "1Y")  return subYears(now, 1);
  return null;
}

function formatXLabel(dateStr: string, range: Range) {
  const d = parseISO(dateStr);
  if (range === "7D") return format(d, "EEE");
  if (range === "30D" || range === "90D") return format(d, "MMM d");
  return format(d, "MMM yy");
}

function deadlineDaysLeft(deadline: string): number {
  return Math.ceil((new Date(deadline).getTime() - Date.now()) / 86400000);
}

function addDays(d: Date, n: number): string {
  const r = new Date(d); r.setDate(r.getDate() + n); return r.toISOString().split("T")[0];
}

// ── Custom dot ─────────────────────────────────────────────────────────────
function RankDot(props: DotProps & { payload?: ScanRecord }) {
  const { cx, cy, payload } = props;
  if (!cx || !cy || !payload) return null;
  return <circle cx={cx} cy={cy} r={5} fill={rankColor(payload.bristolRank)} stroke="rgba(0,0,0,0.3)" strokeWidth={1} />;
}

// ── Custom tooltip ─────────────────────────────────────────────────────────
function ChartTooltip({ active, payload }: { active?: boolean; payload?: { payload: ScanRecord }[] }) {
  if (!active || !payload?.[0]) return null;
  const d = payload[0].payload;
  const info = BRISTOL_INFO[d.bristolRank];
  return (
    <div className="bg-card border border-border/50 rounded-lg p-3 shadow-xl max-w-[220px] text-xs">
      <p className="text-muted-foreground mb-1">{format(parseISO(d.date), "MMM d, yyyy · h:mm a")}</p>
      <p className="font-semibold" style={{ color: rankColor(d.bristolRank) }}>
        Type {d.bristolRank} — {info?.health}
      </p>
      <p className="text-foreground/70 mt-1 line-clamp-2">{d.summary}</p>
    </div>
  );
}

// ── Goal card ──────────────────────────────────────────────────────────────
function GoalCard({ goal, onExtend, onComplete, onDelete }: {
  goal: Goal;
  onExtend: (days: number) => void;
  onComplete: () => void;
  onDelete: () => void;
}) {
  const days = deadlineDaysLeft(goal.deadline);
  const overdue = days < 0 && !goal.completed;
  const [expanded, setExpanded] = useState(false);

  return (
    <div className={`rounded-xl border p-4 transition-all
      ${goal.completed ? "border-green-500/30 bg-green-500/5"
        : overdue ? "border-red-500/30 bg-red-500/5"
        : "border-border/50 bg-card/50"}`}>
      <div className="flex items-start justify-between gap-3">
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 mb-1">
            {goal.completed
              ? <CheckCircle className="w-4 h-4 text-green-500 flex-shrink-0" />
              : <Clock className={`w-4 h-4 flex-shrink-0 ${overdue ? "text-red-400" : "text-amber-400"}`} />}
            <p className="text-sm font-medium text-foreground truncate">{goal.title}</p>
          </div>
          <p className="text-xs text-muted-foreground">
            Target: Type {goal.targetRankMin}{goal.targetRankMax !== goal.targetRankMin ? `–${goal.targetRankMax}` : ""} ·{" "}
            {goal.completed ? "Completed" : overdue ? `${Math.abs(days)}d overdue` : `${days}d left`}
          </p>
          <p className="text-xs text-muted-foreground/60 mt-0.5">
            Deadline: {format(new Date(goal.deadline), "MMM d, yyyy")}
          </p>
        </div>
        <button onClick={() => setExpanded((v) => !v)} className="text-muted-foreground hover:text-foreground flex-shrink-0 mt-0.5">
          {expanded ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
        </button>
      </div>

      <AnimatePresence>
        {expanded && (
          <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }}
            className="overflow-hidden">
            <div className="flex flex-wrap gap-2 mt-3 pt-3 border-t border-border/30">
              {!goal.completed && (
                <>
                  <Button size="sm" variant="outline" className="text-xs border-border/50 hover:border-amber-500/50 h-7 px-3"
                    onClick={() => onExtend(7)}>+7 days</Button>
                  <Button size="sm" variant="outline" className="text-xs border-border/50 hover:border-amber-500/50 h-7 px-3"
                    onClick={() => onExtend(30)}>+30 days</Button>
                  <Button size="sm" variant="outline" className="text-xs border-green-500/30 text-green-400 hover:bg-green-500/10 h-7 px-3"
                    onClick={onComplete}>
                    <CheckCircle className="w-3 h-3 mr-1" />Complete
                  </Button>
                </>
              )}
              <Button size="sm" variant="outline" className="text-xs border-red-500/20 text-red-400 hover:bg-red-500/10 h-7 px-3"
                onClick={onDelete}>
                <Trash2 className="w-3 h-3 mr-1" />Delete
              </Button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

// ── Add goal form ──────────────────────────────────────────────────────────
const RANK_RANGES = [
  { label: "Type 1 — Severe constipation", min: 1, max: 1 },
  { label: "Type 2 — Mild constipation",   min: 2, max: 2 },
  { label: "Type 3 — Normal",              min: 3, max: 3 },
  { label: "Type 4 — Ideal",               min: 4, max: 4 },
  { label: "Types 3–4 — Healthy range",    min: 3, max: 4 },
  { label: "Types 3–5 — Acceptable",       min: 3, max: 5 },
  { label: "Type 5 — Lacking fibre",       min: 5, max: 5 },
  { label: "Type 6 — Mild diarrhoea",      min: 6, max: 6 },
  { label: "Type 7 — Severe diarrhoea",    min: 7, max: 7 },
];

function AddGoalForm({ onAdd, onClose }: { onAdd: (g: Omit<Goal, "id" | "created" | "completed">) => void; onClose: () => void }) {
  const [title, setTitle] = useState("");
  const [rangeIdx, setRangeIdx] = useState(4);
  const [deadline, setDeadline] = useState(addDays(new Date(), 30));

  const submit = () => {
    if (!title.trim()) return;
    const r = RANK_RANGES[rangeIdx];
    onAdd({ title: title.trim(), targetRankMin: r.min, targetRankMax: r.max, deadline, notes: "" });
    onClose();
  };

  return (
    <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 10 }}
      className="glass-panel rounded-xl p-5 flex flex-col gap-4 border border-amber-500/20">
      <h3 className="font-mono text-xs uppercase tracking-widest text-amber-400">New Goal</h3>

      <div className="flex flex-col gap-1.5">
        <label className="text-xs font-mono uppercase tracking-widest text-muted-foreground">Title</label>
        <input type="text" value={title} onChange={(e) => setTitle(e.target.value)}
          placeholder="e.g. Reach ideal Type 4 for 2 weeks"
          className="bg-background border border-border/50 rounded-lg px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground/40 focus:outline-none focus:border-amber-500/50" />
      </div>

      <div className="flex flex-col gap-1.5">
        <label className="text-xs font-mono uppercase tracking-widest text-muted-foreground">Target type</label>
        <select value={rangeIdx} onChange={(e) => setRangeIdx(Number(e.target.value))}
          className="bg-background border border-border/50 rounded-lg px-3 py-2 text-sm text-foreground focus:outline-none focus:border-amber-500/50">
          {RANK_RANGES.map((r, i) => <option key={i} value={i}>{r.label}</option>)}
        </select>
      </div>

      <div className="flex flex-col gap-1.5">
        <label className="text-xs font-mono uppercase tracking-widest text-muted-foreground">Deadline</label>
        <div className="flex gap-2 flex-wrap">
          {[7, 14, 30, 90].map((d) => (
            <Button key={d} size="sm" variant="outline"
              className={`text-xs h-7 px-3 border-border/50 ${deadline === addDays(new Date(), d) ? "border-amber-500/70 text-amber-400" : ""}`}
              onClick={() => setDeadline(addDays(new Date(), d))}>+{d}d</Button>
          ))}
          <input type="date" value={deadline} onChange={(e) => setDeadline(e.target.value)}
            className="bg-background border border-border/50 rounded-lg px-3 py-1.5 text-xs text-foreground focus:outline-none focus:border-amber-500/50 flex-1 min-w-0" />
        </div>
      </div>

      <div className="flex gap-3 pt-1">
        <Button variant="ghost" className="flex-1 text-muted-foreground font-mono uppercase text-xs" onClick={onClose}>Cancel</Button>
        <Button className="flex-1 bg-amber-500 hover:bg-amber-400 text-black font-mono uppercase text-xs"
          onClick={submit} disabled={!title.trim()}>Add Goal</Button>
      </div>
    </motion.div>
  );
}

// ── Main ───────────────────────────────────────────────────────────────────
export default function History() {
  const [range, setRange] = useState<Range>("30D");
  const [goals, setGoals] = useState<Goal[]>(() => getGoals());
  const [showAddForm, setShowAddForm] = useState(false);

  const allScans = useMemo(() => getScans(), []);

  const chartData = useMemo(() => {
    const cutoff = cutoffDate(range);
    const filtered = cutoff ? allScans.filter((s) => isAfter(parseISO(s.date), cutoff)) : allScans;
    return [...filtered].reverse();
  }, [allScans, range]);

  const persistGoals = (updated: Goal[]) => { setGoals(updated); saveGoals(updated); };
  const addGoal = (g: Omit<Goal, "id" | "created" | "completed">) =>
    persistGoals([{ ...g, id: Date.now().toString(), created: new Date().toISOString(), completed: false }, ...goals]);
  const extendDeadline = (id: string, days: number) =>
    persistGoals(goals.map((g) => g.id === id ? { ...g, deadline: addDays(new Date(g.deadline), days) } : g));
  const completeGoal = (id: string) =>
    persistGoals(goals.map((g) => g.id === id ? { ...g, completed: true } : g));
  const deleteGoal = (id: string) => persistGoals(goals.filter((g) => g.id !== id));

  const suggestGoal = () => {
    const latest = allScans[0];
    if (!latest) { setShowAddForm(true); return; }
    const r = latest.bristolRank;
    let title = "", min = 3, max = 4, days = 30;
    if (r <= 2)      { title = "Improve from constipation to normal"; min = 3; max = 4; days = 30; }
    else if (r <= 4) { title = "Maintain healthy range for 30 days"; min = 3; max = 4; days = 30; }
    else if (r === 5){ title = "Increase fibre to reach ideal Type 4"; min = 4; max = 4; days = 14; }
    else             { title = "Stabilise from diarrhoea to normal range"; min = 3; max = 5; days = 7; }
    addGoal({ title, targetRankMin: min, targetRankMax: max, deadline: addDays(new Date(), days), notes: "AI suggested" });
  };

  const activeGoals = goals.filter((g) => !g.completed);
  const doneGoals   = goals.filter((g) => g.completed);

  return (
    <div className="min-h-[100dvh] flex flex-col px-4 sm:px-8 pt-4 sm:pt-8 pb-40 max-w-2xl mx-auto">

      <div className="mb-6 mt-2">
        <h1 className="text-2xl font-semibold text-foreground">History</h1>
        <p className="text-muted-foreground font-mono text-sm uppercase tracking-widest mt-1">Bristol score over time</p>
      </div>

      {/* Range selector */}
      <div className="flex gap-2 mb-4 flex-wrap">
        {RANGES.map((r) => (
          <button key={r} onClick={() => setRange(r)}
            className={`px-4 py-1.5 rounded-full font-mono text-xs uppercase tracking-widest border transition-all
              ${range === r
                ? "bg-amber-500/20 border-amber-500/50 text-amber-400"
                : "border-border/40 text-muted-foreground hover:border-border hover:text-foreground"}`}>
            {r}
          </button>
        ))}
      </div>

      {/* Chart */}
      <div className="glass-panel rounded-xl p-4 mb-6">
        {chartData.length === 0 ? (
          <div className="h-48 flex flex-col items-center justify-center gap-3 text-center">
            <div className="w-12 h-12 rounded-full border-2 border-dashed border-border/30" />
            <p className="text-muted-foreground/50 font-mono text-xs uppercase tracking-widest">No scans in this period</p>
            <p className="text-muted-foreground/40 text-xs">Scan a sample to start tracking</p>
          </div>
        ) : (
          <>
            <div className="flex items-center justify-between mb-3">
              <span className="font-mono text-xs text-muted-foreground uppercase tracking-widest">Bristol Rank</span>
              <span className="font-mono text-xs text-muted-foreground">{chartData.length} scan{chartData.length !== 1 ? "s" : ""}</span>
            </div>
            <ResponsiveContainer width="100%" height={200}>
              <LineChart data={chartData} margin={{ top: 8, right: 8, left: -20, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(128,128,128,0.1)" />
                <XAxis dataKey="date" tick={{ fontSize: 10, fill: "rgba(128,128,128,0.5)" }}
                  tickFormatter={(v) => formatXLabel(v, range)} />
                <YAxis domain={[1, 7]} ticks={[1,2,3,4,5,6,7]} tick={{ fontSize: 10, fill: "rgba(128,128,128,0.5)" }} />
                <Tooltip content={(p) => <ChartTooltip active={p.active} payload={p.payload as { payload: ScanRecord }[]} />} />
                <ReferenceLine y={4} stroke="#22c55e" strokeDasharray="5 3" strokeOpacity={0.5}
                  label={{ value: "Ideal", position: "right", fill: "#22c55e", fontSize: 10 }} />
                <ReferenceLine y={3} stroke="#84cc16" strokeDasharray="3 3" strokeOpacity={0.25} />
                <ReferenceLine y={5} stroke="#eab308" strokeDasharray="3 3" strokeOpacity={0.25} />
                <Line type="monotone" dataKey="bristolRank" stroke="#fbbf24" strokeWidth={2}
                  dot={(p) => <RankDot key={`dot-${p.index}`} {...p} payload={p.payload as ScanRecord} />}
                  activeDot={{ r: 6, fill: "#fbbf24" }} />
              </LineChart>
            </ResponsiveContainer>
            <div className="flex gap-4 mt-2 flex-wrap">
              {[
                { color: "#22c55e", label: "Ideal (4)" },
                { color: "#84cc16", label: "Normal (3)" },
                { color: "#eab308", label: "Watch (5)" },
                { color: "#ef4444", label: "Concern (1,2,6,7)" },
              ].map((l) => (
                <div key={l.label} className="flex items-center gap-1.5">
                  <div className="w-2.5 h-2.5 rounded-full" style={{ background: l.color }} />
                  <span className="text-[10px] text-muted-foreground/60">{l.label}</span>
                </div>
              ))}
            </div>
          </>
        )}
      </div>

      {/* Goals */}
      <div className="flex items-center justify-between mb-3">
        <h2 className="font-mono text-sm uppercase tracking-widest text-muted-foreground">Goals</h2>
        <div className="flex gap-2">
          <Button size="sm" variant="outline" className="h-8 text-xs border-border/50 hover:border-amber-500/50 gap-1.5"
            onClick={suggestGoal}>
            <Sparkles className="w-3 h-3 text-amber-400" />AI Suggest
          </Button>
          <Button size="sm" className="h-8 text-xs bg-amber-500 hover:bg-amber-400 text-black gap-1.5"
            onClick={() => setShowAddForm((v) => !v)}>
            <Plus className="w-3 h-3" />Add Goal
          </Button>
        </div>
      </div>

      <AnimatePresence>
        {showAddForm && (
          <div className="mb-3">
            <AddGoalForm onAdd={addGoal} onClose={() => setShowAddForm(false)} />
          </div>
        )}
      </AnimatePresence>

      <div className="flex flex-col gap-3">
        {activeGoals.length === 0 && !showAddForm && (
          <div className="glass-panel rounded-xl p-6 text-center">
            <p className="text-muted-foreground/50 font-mono text-xs uppercase tracking-widest mb-2">No active goals</p>
            <p className="text-muted-foreground/40 text-xs">Add a goal or let AI suggest one</p>
          </div>
        )}
        {activeGoals.map((g) => (
          <GoalCard key={g.id} goal={g}
            onExtend={(days) => extendDeadline(g.id, days)}
            onComplete={() => completeGoal(g.id)}
            onDelete={() => deleteGoal(g.id)} />
        ))}
        {doneGoals.length > 0 && (
          <>
            <p className="font-mono text-xs uppercase tracking-widest text-muted-foreground/50 mt-2">Completed</p>
            {doneGoals.map((g) => (
              <GoalCard key={g.id} goal={g}
                onExtend={(days) => extendDeadline(g.id, days)}
                onComplete={() => completeGoal(g.id)}
                onDelete={() => deleteGoal(g.id)} />
            ))}
          </>
        )}
      </div>
    </div>
  );
}

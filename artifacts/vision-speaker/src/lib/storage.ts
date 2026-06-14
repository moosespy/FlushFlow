// ── Scan history ───────────────────────────────────────────────────────────
export interface ScanRecord {
  id: string;
  date: string;
  bristolRank: number;
  summary: string;
  dietaryAdvice: string[];
  foodIndicators?: string[];
}

export interface Goal {
  id: string;
  title: string;
  targetRankMin: number;
  targetRankMax: number;
  deadline: string;
  created: string;
  completed: boolean;
  notes?: string;
}

// ── Voices ─────────────────────────────────────────────────────────────────
export interface VoiceOption {
  id: string;
  name: string;
}

export const VOICES: VoiceOption[] = [
  { id: "wBXNqKUATyqu0RtYt25i", name: "Adam" },
  { id: "TYKLc7ViOIGE13dSZYlK", name: "Rachel" },
  { id: "iiidtqDt9FBdT1vfBluA", name: "Bill Oxley" },
  { id: "repzAAjoKlgcT2oOAIWt", name: "Nassim" },
  { id: "Qggl4b0xRMiqOwhPtVWT", name: "Clara" },
];

// ── App settings ───────────────────────────────────────────────────────────
export interface AppSettings {
  theme: "dark" | "light";
  background: "default" | "midnight" | "warm" | "forest" | "ocean";
  accountName: string;
  accountEmail: string;
  voiceId: string;
}

const DEFAULT_SETTINGS: AppSettings = {
  theme: "dark",
  background: "default",
  accountName: "",
  accountEmail: "",
  voiceId: "wBXNqKUATyqu0RtYt25i",
};

// ── Storage keys ───────────────────────────────────────────────────────────
const SCANS_KEY = "bristol-scout:scans";
const GOALS_KEY = "bristol-scout:goals";
const SETTINGS_KEY = "bristol-scout:settings";

// ── Scan functions ─────────────────────────────────────────────────────────
export function getScans(): ScanRecord[] {
  try { return JSON.parse(localStorage.getItem(SCANS_KEY) ?? "[]"); }
  catch { return []; }
}

export function addScan(scan: Omit<ScanRecord, "id">): void {
  const scans = getScans();
  scans.unshift({ ...scan, id: Date.now().toString() });
  localStorage.setItem(SCANS_KEY, JSON.stringify(scans.slice(0, 365)));
}

export function clearScans(): void {
  localStorage.removeItem(SCANS_KEY);
}

// ── Goal functions ─────────────────────────────────────────────────────────
export function getGoals(): Goal[] {
  try { return JSON.parse(localStorage.getItem(GOALS_KEY) ?? "[]"); }
  catch { return []; }
}

export function saveGoals(goals: Goal[]): void {
  localStorage.setItem(GOALS_KEY, JSON.stringify(goals));
}

export function clearGoals(): void {
  localStorage.removeItem(GOALS_KEY);
}

// ── Settings functions ─────────────────────────────────────────────────────
export function getSettings(): AppSettings {
  try { return { ...DEFAULT_SETTINGS, ...JSON.parse(localStorage.getItem(SETTINGS_KEY) ?? "{}") }; }
  catch { return { ...DEFAULT_SETTINGS }; }
}

export function saveSettings(s: AppSettings): void {
  localStorage.setItem(SETTINGS_KEY, JSON.stringify(s));
}

export function applySettingsToDOM(s: AppSettings): void {
  const root = document.documentElement;
  if (s.theme === "light") {
    root.classList.add("light");
    root.classList.remove("dark");
  } else {
    root.classList.remove("light");
    root.classList.add("dark");
  }
  if (s.background === "default") {
    root.removeAttribute("data-bg");
  } else {
    root.setAttribute("data-bg", s.background);
  }
}

// ── Bristol helpers ────────────────────────────────────────────────────────
export function rankColor(rank: number): string {
  if (rank === 1) return "#dc2626";
  if (rank === 2) return "#f97316";
  if (rank === 3) return "#eab308";
  if (rank === 4) return "#22c55e";
  if (rank === 5) return "#eab308";
  if (rank === 6) return "#f97316";
  return "#dc2626";
}

export const BRISTOL_INFO: Record<number, { label: string; health: string }> = {
  1: { label: "Type 1", health: "Severe constipation" },
  2: { label: "Type 2", health: "Mild constipation" },
  3: { label: "Type 3", health: "Normal" },
  4: { label: "Type 4", health: "Ideal" },
  5: { label: "Type 5", health: "Lacking fibre" },
  6: { label: "Type 6", health: "Mild diarrhoea" },
  7: { label: "Type 7", health: "Severe diarrhoea" },
};

export const FALLBACK_DIET: Record<number, string[]> = {
  1: [
    "Drink at least 8 glasses of water a day — dehydration is the most common cause of hard stools",
    "Add kiwi or prunes to your daily routine — they contain natural compounds that soften stool",
    "Swap refined carbs for whole grains, legumes, and vegetables to reach 25–30 g of fibre daily",
    "A 30-minute walk each day stimulates bowel movement more than most people expect",
    "Cut back on cheese, white bread, and processed foods while your gut recovers",
  ],
  2: [
    "Increase your fluid intake gradually to 2–3 litres per day",
    "Add leafy greens like spinach or kale to at least one meal a day",
    "High-fibre fruits — apples, pears, and berries with the skin on — make a real difference",
    "Warm water with lemon first thing in the morning can gently stimulate your bowels",
    "Reduce cheese, red meat, and takeaway food until things improve",
  ],
  3: [
    "You're close to ideal — bumping your water intake slightly should get you there",
    "A daily probiotic like yoghurt or kefir helps maintain healthy gut bacteria",
    "Colourful vegetables at every meal keep your fibre intake consistent",
    "Regular movement throughout the day keeps bowel transit time on track",
    "A consistent meal schedule trains your gut to work more predictably",
  ],
  4: [
    "This is the target — keep doing what you're doing",
    "Maintain 6–8 glasses of water daily to stay here consistently",
    "A varied diet with plenty of fruits, vegetables, and whole grains keeps your gut balanced",
    "Regular exercise and good sleep are just as important as what you eat",
    "Keep a rough mental note of what you ate this week — it's working",
  ],
  5: [
    "Your diet is low in fibre right now — add it gradually to avoid bloating",
    "Swap white rice and white bread for their whole grain versions",
    "Lentils, chickpeas, or black beans a few times a week make a significant difference",
    "Eat the skin of fruits and vegetables wherever possible — that is where the fibre is",
    "Increase water alongside fibre or things can temporarily get worse",
  ],
  6: [
    "Stick to easy-to-digest foods for now — bananas, white rice, applesauce, and plain toast work well",
    "Stay hydrated with water and electrolyte drinks, avoiding sugary versions",
    "Skip dairy, spicy food, and fatty meals until your gut settles",
    "Once symptoms ease, reintroduce probiotic foods like yoghurt or kefir",
    "Rest and avoid intense exercise while your digestive system recovers",
  ],
  7: [
    "See a doctor if this continues for more than 48 hours, especially if there is pain or blood",
    "Oral rehydration salts are more effective than plain water for replacing lost electrolytes",
    "Stick to the BRAT approach — bananas, rice, applesauce, and toast",
    "Avoid caffeine, alcohol, dairy, and spicy food entirely until fully resolved",
    "Once you feel better, start with plain probiotic foods to restore gut bacteria",
  ],
};

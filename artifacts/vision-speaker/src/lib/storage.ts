export interface ScanRecord {
  id: string;
  date: string;
  bristolRank: number;
  summary: string;
  dietaryAdvice: string[];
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

const SCANS_KEY = "bristol-scout:scans";
const GOALS_KEY = "bristol-scout:goals";

export function getScans(): ScanRecord[] {
  try { return JSON.parse(localStorage.getItem(SCANS_KEY) ?? "[]"); }
  catch { return []; }
}

export function addScan(scan: Omit<ScanRecord, "id">): void {
  const scans = getScans();
  scans.unshift({ ...scan, id: Date.now().toString() });
  localStorage.setItem(SCANS_KEY, JSON.stringify(scans.slice(0, 365)));
}

export function getGoals(): Goal[] {
  try { return JSON.parse(localStorage.getItem(GOALS_KEY) ?? "[]"); }
  catch { return []; }
}

export function saveGoals(goals: Goal[]): void {
  localStorage.setItem(GOALS_KEY, JSON.stringify(goals));
}

export function rankColor(rank: number): string {
  if (rank <= 2) return "#ef4444";
  if (rank === 3) return "#84cc16";
  if (rank === 4) return "#22c55e";
  if (rank === 5) return "#eab308";
  return "#ef4444";
}

export const BRISTOL_INFO: Record<number, { label: string; health: string; emoji: string }> = {
  1: { label: "Type 1", health: "Severe constipation", emoji: "🪨" },
  2: { label: "Type 2", health: "Mild constipation",  emoji: "🟤" },
  3: { label: "Type 3", health: "Normal",             emoji: "✅" },
  4: { label: "Type 4", health: "Ideal & healthy",    emoji: "⭐" },
  5: { label: "Type 5", health: "Lacking fibre",      emoji: "⚠️" },
  6: { label: "Type 6", health: "Mild diarrhoea",     emoji: "🌊" },
  7: { label: "Type 7", health: "Severe diarrhoea",   emoji: "💧" },
};

export const FALLBACK_DIET: Record<number, string[]> = {
  1: [
    "💧 Drink at least 8 glasses of water daily — dehydration hardens stool",
    "🥝 Eat kiwi or prunes — natural laxatives rich in sorbitol",
    "🌾 Add 25–30 g of fibre from whole grains, legumes, and vegetables",
    "🚶 Walk 30 minutes daily to stimulate bowel motility",
    "🚫 Avoid processed foods, white bread, and cheese",
  ],
  2: [
    "💧 Increase fluid intake to 2–3 litres per day",
    "🥦 Add leafy greens (spinach, kale) to every meal",
    "🍎 Include high-fibre fruits: apples, pears, and berries with skin",
    "🍋 Try warm water with lemon each morning",
    "🚫 Reduce cheese, red meat, and fast food",
  ],
  3: [
    "💧 Slightly increase water intake throughout the day",
    "🥛 Add a daily probiotic (yoghurt, kefir) to support gut flora",
    "🥦 Include plenty of colourful vegetables for extra fibre",
    "🏃 Keep up regular physical activity",
    "🕐 Maintain a consistent meal schedule",
  ],
  4: [
    "⭐ Perfect result — keep up your current balanced diet!",
    "💧 Maintain hydration: 6–8 glasses of water daily",
    "🥗 Continue eating a variety of fruits and vegetables",
    "🏃 Keep up regular exercise and stress management",
    "📊 Track your diet to keep yourself in this ideal range",
  ],
  5: [
    "🌾 Gradually increase fibre intake — don't do it too fast",
    "🍞 Swap refined grains for whole grain bread, rice, and pasta",
    "🫘 Add lentils, chickpeas, or black beans to your meals",
    "🍎 Eat the skin of fruits and vegetables",
    "💧 Drink more water as you increase fibre",
  ],
  6: [
    "🍌 Follow the BRAT diet: Bananas, Rice, Applesauce, Toast",
    "💧 Stay hydrated with water and electrolyte drinks",
    "🚫 Avoid dairy, spicy food, and fatty/fried foods temporarily",
    "🥛 Try probiotic foods once symptoms ease — yoghurt, kefir",
    "🛌 Rest and avoid strenuous exercise until resolved",
  ],
  7: [
    "🏥 Seek medical advice if this persists for more than 2 days",
    "🧂 Use oral rehydration salts to replace lost electrolytes",
    "🍌 Stick to the BRAT diet: Bananas, Rice, Applesauce, Toast",
    "🚫 Avoid caffeine, alcohol, dairy, and spicy foods",
    "🔍 Identify triggers: new foods, medications, travel, stress",
  ],
};

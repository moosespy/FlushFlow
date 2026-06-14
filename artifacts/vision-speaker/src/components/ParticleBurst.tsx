import { useState, useCallback, useRef } from "react";
import { AnimatePresence, motion } from "framer-motion";

interface Particle {
  id: number;
  angle: number;
  dist: number;
  size: number;
  delay: number;
}

interface ParticleBurstProps {
  children: React.ReactNode;
  color?: string;
  count?: number;
  className?: string;
  onBurst?: () => void;
}

export function ParticleBurst({
  children,
  color = "#22c55e",
  count = 12,
  className = "",
  onBurst,
}: ParticleBurstProps) {
  const [particles, setParticles] = useState<Particle[]>([]);
  const idRef = useRef(0);

  const trigger = useCallback(() => {
    idRef.current += 1;
    const base = idRef.current * 1000;
    const newParticles: Particle[] = Array.from({ length: count }, (_, i) => ({
      id: base + i,
      angle: (360 / count) * i + (Math.random() * 24 - 12),
      dist: 48 + Math.random() * 36,
      size: 4 + Math.random() * 5,
      delay: i * 0.015,
    }));
    setParticles(newParticles);
    onBurst?.();
    setTimeout(() => setParticles([]), 900);
  }, [count, onBurst]);

  return (
    <div className={`relative ${className}`} onClick={trigger}>
      {children}
      <AnimatePresence>
        {particles.map((p) => {
          const rad = (p.angle * Math.PI) / 180;
          const x = Math.cos(rad) * p.dist;
          const y = Math.sin(rad) * p.dist;
          return (
            <motion.span
              key={p.id}
              initial={{ x: 0, y: 0, opacity: 1, scale: 1 }}
              animate={{ x, y, opacity: 0, scale: 0.2 }}
              transition={{ duration: 0.65, delay: p.delay, ease: [0.22, 1, 0.36, 1] }}
              className="absolute top-1/2 left-1/2 rounded-full pointer-events-none z-50"
              style={{
                width: p.size,
                height: p.size,
                marginLeft: -(p.size / 2),
                marginTop: -(p.size / 2),
                background: color,
                boxShadow: `0 0 ${p.size * 2}px ${color}80`,
              }}
            />
          );
        })}
      </AnimatePresence>
    </div>
  );
}

/* ── Stroke burst (SVG lines radiating outward) ── */
interface StrokeBurstProps {
  children: React.ReactNode;
  color?: string;
  className?: string;
  onBurst?: () => void;
}

interface Stroke {
  id: number;
  angle: number;
  len: number;
  delay: number;
}

export function StrokeBurst({
  children,
  color = "#22c55e",
  className = "",
  onBurst,
}: StrokeBurstProps) {
  const [strokes, setStrokes] = useState<Stroke[]>([]);
  const idRef = useRef(0);

  const trigger = useCallback(() => {
    idRef.current += 1;
    const base = idRef.current * 1000;
    const COUNT = 10;
    const newStrokes: Stroke[] = Array.from({ length: COUNT }, (_, i) => ({
      id: base + i,
      angle: (360 / COUNT) * i + (Math.random() * 18 - 9),
      len: 20 + Math.random() * 22,
      delay: i * 0.02,
    }));
    setStrokes(newStrokes);
    onBurst?.();
    setTimeout(() => setStrokes([]), 800);
  }, [onBurst]);

  const R_INNER = 22;

  return (
    <div className={`relative ${className}`} onClick={trigger}>
      {children}
      <AnimatePresence>
        {strokes.length > 0 && (
          <svg
            className="absolute inset-0 w-full h-full pointer-events-none z-50 overflow-visible"
            style={{ left: 0, top: 0 }}
          >
            {strokes.map((s) => {
              const rad = (s.angle * Math.PI) / 180;
              const cx = 0.5;
              const cy = 0.5;
              return (
                <motion.line
                  key={s.id}
                  x1={`${(cx + Math.cos(rad) * R_INNER / 100) * 100}%`}
                  y1={`${(cy + Math.sin(rad) * R_INNER / 100) * 100}%`}
                  x2={`${(cx + Math.cos(rad) * (R_INNER + s.len) / 100) * 100}%`}
                  y2={`${(cy + Math.sin(rad) * (R_INNER + s.len) / 100) * 100}%`}
                  stroke={color}
                  strokeWidth="2.5"
                  strokeLinecap="round"
                  initial={{ pathLength: 0, opacity: 1, scale: 0.4 }}
                  animate={{ pathLength: 1, opacity: 0, scale: 1 }}
                  transition={{ duration: 0.55, delay: s.delay, ease: "easeOut" }}
                  style={{ filter: `drop-shadow(0 0 4px ${color})` }}
                />
              );
            })}
          </svg>
        )}
      </AnimatePresence>
    </div>
  );
}

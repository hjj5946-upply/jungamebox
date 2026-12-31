import {
  Activity, ArrowUpFromLine, Bomb, BrickWall, Castle, CircleDot, CirclePlus, CloudLightning, Copy, Crosshair, DoorOpen, Dumbbell, Eraser, Flame, FlameKindling,
  Magnet, Maximize, MountainSnow, MoveUp, Orbit, Package, Radiation, Rocket, ScanEye, Shield, Snowflake, Sparkles, Stars, Sun, Swords, Target, Thermometer, ThermometerSnowflake,
  TimerOff, Tornado, Wind, Wrench, Zap, type LucideIcon,
} from "lucide-react";
import type { Family, PerkId } from "./perks";

export const PERK_ICONS: Record<PerkId, LucideIcon> = {
  balls: CirclePlus, split: Copy, rebound: ArrowUpFromLine, homing: Magnet, power: Dumbbell, crit: Crosshair, critPower: Target,
  big: Maximize, bombRate: Package, bombPower: Bomb, bombBall: Sparkles, boltRate: CloudLightning, boltPower: Zap, boltBall: Activity,
  fire: Flame, fireHot: Thermometer, fireSpread: Wind, frost: Snowflake, shatter: CircleDot, freeze: TimerOff, sweep: Eraser,
  gold: Sun, pierce: MoveUp, meteor: Orbit, hunter: Swords, nuke: Radiation, storm: Tornado, zero: ThermometerSnowflake,
  galaxy: Stars, comet: Rocket, chain: Bomb, thunder: CloudLightning, inferno: FlameKindling, iceage: MountainSnow, citadel: Castle,
  gateRate: DoorOpen, focus: ScanEye, wallHp: BrickWall, repair: Wrench, intercept: Shield, fortress: Castle,
};

export const FAMILY_TONES: Record<Family, string> = {
  ball: "from-emerald-400 to-green-600",
  power: "from-rose-400 to-red-600",
  bomb: "from-zinc-500 to-zinc-800",
  bolt: "from-yellow-400 to-amber-600",
  fire: "from-orange-400 to-red-500",
  ice: "from-sky-300 to-blue-500",
  wall: "from-indigo-400 to-violet-600",
};

/** 가장 깊이 간 길에 따라 공이 물드는 색. [라이트, 다크, 빛] */
export const BALL_TONES: Record<Family, readonly [string, string, string]> = {
  ball: ["#059669", "#bbf7d0", "#34d399"],
  power: ["#dc2626", "#fecaca", "#f43f5e"],
  bomb: ["#27272a", "#e4e4e7", "#fb923c"],
  bolt: ["#d97706", "#fef9c3", "#facc15"],
  fire: ["#ea580c", "#ffedd5", "#ff7a1a"],
  ice: ["#0284c7", "#e0f2fe", "#38bdf8"],
  wall: ["#4f46e5", "#e0e7ff", "#818cf8"],
};

/** 구역마다 다른 벽돌 색과 떠다니는 것. 단단할수록 hue 에서 span 쪽으로 물든다. 순서는 field 의 ZONES */
export const ZONE_LOOKS = [
  { hue: 92, span: 54, glow: "#22c55e", mote: "#4ade80", rise: 1 },
  { hue: 34, span: -34, glow: "#f97316", mote: "#fb923c", rise: -1.6 },
  { hue: 222, span: 46, glow: "#6366f1", mote: "#facc15", rise: 0.4 },
  { hue: 186, span: 26, glow: "#0ea5e9", mote: "#7dd3fc", rise: 0.8 },
  { hue: 340, span: -44, glow: "#ec4899", mote: "#f472b6", rise: -0.7 },
] as const;

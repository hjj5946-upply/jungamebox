import {
  Activity, ArrowUpFromLine, Bomb, BrickWall, Castle, CircleDot, CirclePlus, CloudLightning, Copy, Crosshair, Dumbbell, Eraser, Flame,
  Magnet, Maximize, MoveUp, Orbit, Package, Radiation, Shield, Snowflake, Sparkles, Sun, Swords, Target, Thermometer, ThermometerSnowflake,
  TimerOff, Tornado, Wind, Wrench, Zap, type LucideIcon,
} from "lucide-react";
import type { Family, PerkId } from "./perks";

export const PERK_ICONS: Record<PerkId, LucideIcon> = {
  balls: CirclePlus, split: Copy, rebound: ArrowUpFromLine, homing: Magnet, power: Dumbbell, crit: Crosshair, critPower: Target,
  big: Maximize, bombRate: Package, bombPower: Bomb, bombBall: Sparkles, boltRate: CloudLightning, boltPower: Zap, boltBall: Activity,
  fire: Flame, fireHot: Thermometer, fireSpread: Wind, frost: Snowflake, shatter: CircleDot, freeze: TimerOff, sweep: Eraser,
  gold: Sun, pierce: MoveUp, meteor: Orbit, hunter: Swords, nuke: Radiation, storm: Tornado, zero: ThermometerSnowflake,
  wallHp: BrickWall, repair: Wrench, intercept: Shield, fortress: Castle,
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

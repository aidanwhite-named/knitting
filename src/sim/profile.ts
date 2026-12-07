import { countedStitches, countPart, startCount } from '../model/counts';
import { STITCHES } from '../model/stitches';
import type { Craft, Gauge, Part } from '../model/types';

export interface ProfilePoint { r: number; z: number; roundIndex: number } // cm; roundIndex 0 = start
export interface Profile { points: ProfilePoint[]; heightCm: number; maxDiameterCm: number; warnings: string[] }

/** Radius growth beyond this multiple of the round height reads as ruffling, not just flat. */
const RUFFLE_FACTOR = 1.25;

/**
 * Surface-of-revolution approximation (spec 5.4): each round is a ring whose
 * circumference comes from its stitch count; consecutive rings are one round
 * height apart along the fabric, so Δz = √(h² − Δr²), or 0 when the fabric lies flat.
 */
export function computeProfile(part: Part, craft: Craft, gauge: Gauge): Profile {
  const w = 10 / gauge.stitchesPer10cm;
  const rowH = 10 / gauge.rowsPer10cm;
  const radius = (n: number) => (n * w) / (2 * Math.PI);
  const counts = countPart(part, craft);
  const ring = part.start.type !== 'castOn';

  const points: ProfilePoint[] = [{ r: radius(startCount(part.start)), z: 0, roundIndex: 0 }];
  const warnings: string[] = [];

  part.rounds.forEach((round, i) => {
    const prev = points[points.length - 1];
    const sts = countedStitches(round, part.joinMode);
    const factor = sts.length ? Math.max(...sts.map((s) => STITCHES[s.stitch].height)) : 1;
    const h = rowH * factor;
    const r = radius(counts[i].produced);
    const dr = r - prev.r;
    let dz: number;
    if (Math.abs(dr) >= h) {
      dz = 0;
      const firstFromRing = i === 0 && ring;
      if (dr > h * RUFFLE_FACTOR && !firstFromRing) {
        warnings.push(`${i + 1}단: 늘림이 급해서 물결이 생길 수 있어요`);
      }
    } else {
      dz = Math.sqrt(h * h - dr * dr);
    }
    points.push({ r, z: prev.z + dz, roundIndex: i + 1 });
  });

  const heightCm = points[points.length - 1].z;
  const maxDiameterCm = part.rounds.length ? 2 * Math.max(...points.map((p) => p.r)) : 0;
  return { points, heightCm, maxDiameterCm, warnings };
}

import { ASSUMED_DEFAULTS, BEAM_HOLES } from '../constants/physicsSpec';
import {
  HoleDefinition,
  SystemPhysicsSummary,
  TorqueDirection,
  WeightCalculation,
  WeightItem,
} from '../types/simulation';

const HOLE_MAP = new Map<string, HoleDefinition>(
  BEAM_HOLES.map((h) => [h.id, h])
);

export function getHoleById(holeId: string | null | undefined): HoleDefinition | undefined {
  if (!holeId) return undefined;
  return HOLE_MAP.get(holeId);
}

/**
 * Calculate forces, lever arms, and torques for all attached weights.
 * Convention (Section 5.1 of SPEC):
 * - Gravity vector F = (0, -mg)
 * - Horizontal coordinate relative to pivot O: x_i (negative on left side A/B, positive on right side C)
 * - When beam is at angle theta (rad, CCW positive):
 *   Perpendicular lever arm d_i = |x_i * cos(theta)|
 *   Signed torque tau_i = -x_i * (m_i * g) * cos(theta)
 *   - Left of O (x_i < 0) => tau_i > 0 => Counter-Clockwise (↺, CCW, Positive +)
 *   - Right of O (x_i > 0) => tau_i < 0 => Clockwise (↻, CW, Negative -)
 *   - At O (x_i = 0) => tau_i = 0 => ZERO
 */
export function computeSystemPhysics(
  weights: WeightItem[],
  gravityMps2: number,
  beamAngleRad: number = 0
): SystemPhysicsSummary {
  const cosTheta = Math.cos(beamAngleRad);
  const calculations: WeightCalculation[] = [];

  let ccwTorqueNm = 0;
  let cwTorqueNm = 0;
  let netTorqueNm = 0;
  let totalAttachedMassKg = 0;
  let totalForceN = 0;

  for (let i = 0; i < weights.length; i++) {
    const w = weights[i];
    if (!w.isAttached || !w.holeId) continue;

    const hole = HOLE_MAP.get(w.holeId);
    if (!hole) continue;

    const xFromPivotMeters = hole.xFromPivotMeters;
    const forceN = w.massKg * gravityMps2;
    const leverArmMeters = Math.abs(xFromPivotMeters * cosTheta);
    const rawTorque = -xFromPivotMeters * forceN * cosTheta;

    let direction: TorqueDirection = 'ZERO';
    if (Math.abs(rawTorque) > ASSUMED_DEFAULTS.balanceToleranceNm) {
      direction = rawTorque > 0 ? 'CCW' : 'CW';
    }

    const torqueNm = Math.abs(rawTorque) <= ASSUMED_DEFAULTS.balanceToleranceNm ? 0 : rawTorque;

    if (torqueNm > 0) {
      ccwTorqueNm += torqueNm;
    } else if (torqueNm < 0) {
      cwTorqueNm += Math.abs(torqueNm);
    }

    netTorqueNm += torqueNm;
    totalAttachedMassKg += w.massKg;
    totalForceN += forceN;

    calculations.push({
      weightId: w.id,
      weightLabel: w.label,
      holeId: hole.id,
      holeDisplayName: hole.displayName,
      massKg: w.massKg,
      forceN,
      xFromPivotMeters,
      leverArmMeters,
      torqueNm,
      direction,
    });
  }

  const isBalanced = Math.abs(netTorqueNm) <= ASSUMED_DEFAULTS.balanceToleranceNm;
  let overallDirection: TorqueDirection = 'ZERO';
  if (!isBalanced) {
    overallDirection = netTorqueNm > 0 ? 'CCW' : 'CW';
  } else {
    netTorqueNm = 0;
  }

  return {
    calculations,
    ccwTorqueNm,
    cwTorqueNm,
    netTorqueNm,
    totalAttachedMassKg,
    totalForceN,
    isBalanced,
    overallDirection,
    beamAngleRad,
    beamAngleDeg: (beamAngleRad * 180) / Math.PI,
  };
}

/**
 * Target illustrative tilt angle in Static Learning Mode (Section 5.4 & 9.4):
 * - When paused / INITIAL or when netTorque == 0: 0 rad (horizontal)
 * - When OBSERVING and netTorque != 0: illustrative tilt proportional to netTorque
 *   clamped to maxTiltAngleRad, never tilting opposite to netTorque.
 */
export function computeIllustrativeTargetAngle(
  netTorqueNm: number,
  isObserving: boolean
): number {
  if (!isObserving) return 0;
  if (Math.abs(netTorqueNm) <= ASSUMED_DEFAULTS.balanceToleranceNm) return 0;

  // Scale smoothly so 1 weight at B (0.147 N·m) tilts ~14 deg, 1 weight at A (0.294 N·m) tilts ~24 deg
  const normalized = Math.tanh(netTorqueNm * 2.8);
  return normalized * ASSUMED_DEFAULTS.maxTiltAngleRad;
}

export function formatDirectionLabel(dir: TorqueDirection): string {
  if (dir === 'CCW') return '↺ Ngược chiều KĐH (+)';
  if (dir === 'CW') return '↻ Thuận chiều KĐH (-)';
  return '— Cân bằng / Không quay (0)';
}

export function formatShortDirection(dir: TorqueDirection): string {
  if (dir === 'CCW') return '↺ Ngược KĐH (+)';
  if (dir === 'CW') return '↻ Thuận KĐH (-)';
  return '0 (Không quay)';
}

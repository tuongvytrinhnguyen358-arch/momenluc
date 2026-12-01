export type SimState = 'INITIAL' | 'DRAGGING' | 'UPDATE_CONFIGURATION' | 'OBSERVING';

export type PhysicsMode = 'learning_static' | 'dynamic_rotational';

export type CameraPreset = 'overview' | 'force_closeup' | 'front_planar';

export type TorqueDirection = 'CCW' | 'CW' | 'ZERO';

export interface HoleDefinition {
  id: string;
  /** Index relative to pivot O (0 = Pivot O, negative = left side where A & B sit, positive = right side where C sits) */
  index: number;
  /** Textbook primary label if applicable (Hình 18.1: A, B, O, C) */
  primaryLabel?: 'A' | 'B' | 'O' | 'C';
  /** Display name in UI */
  displayName: string;
  /** X coordinate in 3D model units (beam length = 1.0 model unit, holeSpacing = 0.05 model unit) */
  xModel: number;
  /** Assumed default distance from O in meters when horizontal */
  xFromPivotMeters: number;
  /** Side relative to O */
  side: 'LEFT' | 'PIVOT' | 'RIGHT';
}

export interface WeightItem {
  id: string;
  label: string;
  massKg: number;
  holeId: string | null;
  xFromPivotMeters: number;
  isAttached: boolean;
  /** 0 = hooked directly into hole, 1 = hooked below first weight, etc. */
  stackIndex: number;
}

export interface WeightCalculation {
  weightId: string;
  weightLabel: string;
  holeId: string;
  holeDisplayName: string;
  massKg: number;
  forceN: number;
  /** Signed horizontal coordinate relative to O (meters) */
  xFromPivotMeters: number;
  /** Perpendicular distance d from pivot O to line of action of gravity (meters): d = |x * cos(theta)| */
  leverArmMeters: number;
  /** Signed torque around O: tau_z = -x * F_y * cos(theta) where CCW is positive (+), CW is negative (-) */
  torqueNm: number;
  direction: TorqueDirection;
}

export interface SystemPhysicsSummary {
  calculations: WeightCalculation[];
  ccwTorqueNm: number;
  cwTorqueNm: number;
  netTorqueNm: number;
  totalAttachedMassKg: number;
  totalForceN: number;
  isBalanced: boolean;
  overallDirection: TorqueDirection;
  beamAngleRad: number;
  beamAngleDeg: number;
}

export interface VisualLayers {
  showForceVectors: boolean;
  showLeverArms: boolean;
  showTorqueArcs: boolean;
  show2DDiagram: boolean;
  showAllHoleMarkers: boolean;
}

export interface LearningScenario {
  id: string;
  code: string;
  title: string;
  shortDesc: string;
  placements: Array<{ holeId: string; count: number }>;
  scientificNote: string;
  questionAnswer: string;
}

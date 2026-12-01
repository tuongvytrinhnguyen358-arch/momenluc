import React from 'react';
import { X } from 'lucide-react';
import { BEAM_HOLES } from '../constants/physicsSpec';
import { SystemPhysicsSummary } from '../types/simulation';
import { formatShortDirection } from '../utils/physicsEngine';

interface FreeBodyDiagram2DProps {
  summary: SystemPhysicsSummary;
  onClose: () => void;
}

export const FreeBodyDiagram2D: React.FC<FreeBodyDiagram2DProps> = ({
  summary,
  onClose,
}) => {
  // Group attached calculations by holeId so stacked weights at the same hole show combined force
  const byHole = new Map<
    string,
    {
      holeId: string;
      displayName: string;
      xFromPivotMeters: number;
      totalForceN: number;
      leverArmMeters: number;
      totalTorqueNm: number;
      count: number;
    }
  >();

  summary.calculations.forEach((c) => {
    const existing = byHole.get(c.holeId);
    if (existing) {
      existing.totalForceN += c.forceN;
      existing.totalTorqueNm += c.torqueNm;
      existing.count += 1;
    } else {
      byHole.set(c.holeId, {
        holeId: c.holeId,
        displayName: c.holeDisplayName,
        xFromPivotMeters: c.xFromPivotMeters,
        totalForceN: c.forceN,
        leverArmMeters: c.leverArmMeters,
        totalTorqueNm: c.torqueNm,
        count: 1,
      });
    }
  });

  const grouped = Array.from(byHole.values());
  const centerX = 240;
  const beamY = 82;
  const pxPerMeter = 460; // 0.40m -> 184px each side

  return (
    <div className="bg-slate-900/95 border border-slate-700/80 rounded-xl p-4 shadow-2xl w-[490px] max-w-[92vw] text-slate-100">
      <div className="flex items-center justify-between pb-2.5 mb-3 border-b border-slate-800">
        <div>
          <h3 className="text-xs font-semibold text-slate-100 tracking-tight">
            Sơ đồ biểu diễn lực và cánh tay đòn trong mặt phẳng thẳng đứng
          </h3>
          <p className="text-[11px] text-slate-400 font-mono">
            Quy ước: ↺ Ngược chiều KĐH (+) · ↻ Thuận chiều KĐH (-) · τ_z = -x·F_y
          </p>
        </div>
        <button
          onClick={onClose}
          className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors"
          title="Đóng sơ đồ"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      <svg
        viewBox="0 0 480 185"
        className="w-full h-auto bg-slate-950/90 rounded-lg border border-slate-800/90"
      >
        {/* Coordinate grid lines */}
        <line
          x1={centerX}
          y1={14}
          x2={centerX}
          y2={170}
          stroke="#334155"
          strokeDasharray="3 3"
          strokeWidth="1"
        />
        <line
          x1={25}
          y1={beamY}
          x2={455}
          y2={beamY}
          stroke="#1e293b"
          strokeWidth="1"
        />

        {/* Horizontal Beam Bar */}
        <rect
          x={centerX - 0.42 * pxPerMeter}
          y={beamY - 6}
          width={0.84 * pxPerMeter}
          height={12}
          rx={4}
          fill="#e2e8f0"
          stroke="#64748b"
          strokeWidth="1.5"
        />

        {/* Equidistant holes along beam */}
        {BEAM_HOLES.map((h) => {
          const hx = centerX + h.xFromPivotMeters * pxPerMeter;
          const isPrimary = Boolean(h.primaryLabel);
          return (
            <g key={h.id}>
              <circle
                cx={hx}
                cy={beamY}
                r={isPrimary ? 3.4 : 2.1}
                fill={
                  h.primaryLabel === 'O'
                    ? '#f59e0b'
                    : isPrimary
                    ? '#0f172a'
                    : '#64748b'
                }
              />
              {h.primaryLabel && (
                <text
                  x={hx}
                  y={beamY - 12}
                  textAnchor="middle"
                  fill={
                    h.primaryLabel === 'O'
                      ? '#fbbf24'
                      : h.primaryLabel === 'C'
                      ? '#38bdf8'
                      : '#f8fafc'
                  }
                  fontSize="11"
                  fontWeight="700"
                  fontFamily="Plus Jakarta Sans, sans-serif"
                >
                  {h.primaryLabel}
                </text>
              )}
            </g>
          );
        })}

        {/* Pivot Fulcrum Triangle at O */}
        <polygon
          points={`${centerX},${beamY + 4} ${centerX - 9},${beamY + 20} ${centerX + 9},${beamY + 20}`}
          fill="#f59e0b"
          stroke="#fde68a"
          strokeWidth="1"
        />

        {/* Render Lever Arms d_i and Gravity Force Vectors P_i */}
        {grouped.map((g, idx) => {
          const hx = centerX + g.xFromPivotMeters * pxPerMeter;
          const arrowLen = Math.min(68, 36 + g.totalForceN * 14);
          const leverY = 44 - idx * 12;

          return (
            <g key={g.holeId}>
              {/* Dashed vertical line of action */}
              <line
                x1={hx}
                y1={Math.min(leverY - 4, beamY - 8)}
                x2={hx}
                y2={beamY + arrowLen + 14}
                stroke="#94a3b8"
                strokeDasharray="3 3"
                strokeWidth="1"
              />

              {/* Lever arm segment d from O (centerX) to hx */}
              {Math.abs(g.xFromPivotMeters) > 0.001 && (
                <g>
                  <line
                    x1={centerX}
                    y1={leverY}
                    x2={hx}
                    y2={leverY}
                    stroke="#38bdf8"
                    strokeWidth="2"
                  />
                  {/* Right-angle symbol at line of action */}
                  <polyline
                    points={`${hx + (hx > centerX ? -6 : 6)},${leverY} ${
                      hx + (hx > centerX ? -6 : 6)
                    },${leverY + 6} ${hx},${leverY + 6}`}
                    fill="none"
                    stroke="#38bdf8"
                    strokeWidth="1.2"
                  />
                  <text
                    x={(centerX + hx) / 2}
                    y={leverY - 4}
                    textAnchor="middle"
                    fill="#7dd3fc"
                    fontSize="9.5"
                    fontFamily="JetBrains Mono, monospace"
                  >
                    d = {Math.abs(g.xFromPivotMeters).toFixed(2)}m
                  </text>
                </g>
              )}

              {/* Downward Force Vector P */}
              <line
                x1={hx}
                y1={beamY}
                x2={hx}
                y2={beamY + arrowLen}
                stroke="#f43f5e"
                strokeWidth="2.8"
              />
              <polygon
                points={`${hx},${beamY + arrowLen + 7} ${hx - 4.5},${
                  beamY + arrowLen - 1
                } ${hx + 4.5},${beamY + arrowLen - 1}`}
                fill="#f43f5e"
              />
              <text
                x={hx}
                y={beamY + arrowLen + 19}
                textAnchor="middle"
                fill="#fda4af"
                fontSize="10"
                fontWeight="600"
                fontFamily="JetBrains Mono, monospace"
              >
                P={g.totalForceN.toFixed(2)}N
              </text>
            </g>
          );
        })}
      </svg>

      {/* Algebraic Torque Summary Strip */}
      <div className="mt-2.5 flex items-center justify-between text-xs font-mono bg-slate-950/80 px-3 py-2 rounded-lg border border-slate-800">
        <span className="text-slate-400">
          Στ = τ_ngược(+) + τ_thuận(-) ={' '}
          <span className="text-emerald-400">+{summary.ccwTorqueNm.toFixed(3)}</span>{' '}
          - <span className="text-amber-400">{summary.cwTorqueNm.toFixed(3)}</span>
        </span>
        <span
          className={
            summary.isBalanced
              ? 'text-sky-300 font-semibold'
              : summary.overallDirection === 'CCW'
              ? 'text-emerald-300 font-semibold'
              : 'text-amber-300 font-semibold'
          }
        >
          {summary.netTorqueNm >= 0
            ? `+${summary.netTorqueNm.toFixed(3)}`
            : summary.netTorqueNm.toFixed(3)}{' '}
          N·m · {formatShortDirection(summary.overallDirection)}
        </span>
      </div>
    </div>
  );
};

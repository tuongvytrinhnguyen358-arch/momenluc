import React, { useState } from 'react';
import {
  Camera,
  ChevronDown,
  ChevronUp,
  Eye,
  Gauge,
  Layers,
  Package,
  PackageOpen,
  Pause,
  Play,
  RotateCcw,
  Sliders,
  Trash2,
} from 'lucide-react';
import { ASSUMED_DEFAULTS, BEAM_HOLES } from '../constants/physicsSpec';
import {
  CameraPreset,
  PhysicsMode,
  SimState,
  SystemPhysicsSummary,
  VisualLayers,
  WeightItem,
} from '../types/simulation';
import { formatDirectionLabel, formatShortDirection } from '../utils/physicsEngine';

interface BottomControlDockProps {
  weights: WeightItem[];
  simState: SimState;
  physicsMode: PhysicsMode;
  isObserving: boolean;
  isWeightBoxOpen: boolean;
  gravityMps2: number;
  defaultMassKg: number;
  visualLayers: VisualLayers;
  cameraPreset: CameraPreset;
  selectedWeightId: string | null;
  summary: SystemPhysicsSummary;
  fps: number;
  isCollapsed: boolean;
  onToggleCollapse: () => void;
  onToggleObserving: () => void;
  onToggleWeightBox: () => void;
  onResetAll: () => void;
  onChangePhysicsMode: (mode: PhysicsMode) => void;
  onChangeCameraPreset: (preset: CameraPreset) => void;
  onResetCamera: () => void;
  onToggleLayer: (key: keyof VisualLayers) => void;
  onSelectWeight: (weightId: string | null) => void;
  onAssignWeightToHole: (weightId: string, holeId: string | null) => void;
  onUpdateAllMassKg: (massKg: number) => void;
  onUpdateSingleWeightMassKg: (weightId: string, massKg: number) => void;
  onUpdateGravity: (g: number) => void;
}

export const BottomControlDock: React.FC<BottomControlDockProps> = ({
  weights,
  simState,
  physicsMode,
  isObserving,
  isWeightBoxOpen,
  gravityMps2,
  defaultMassKg,
  visualLayers,
  cameraPreset,
  selectedWeightId,
  summary,
  fps,
  isCollapsed,
  onToggleCollapse,
  onToggleObserving,
  onToggleWeightBox,
  onResetAll,
  onChangePhysicsMode,
  onChangeCameraPreset,
  onResetCamera,
  onToggleLayer,
  onSelectWeight,
  onAssignWeightToHole,
  onUpdateAllMassKg,
  onUpdateSingleWeightMassKg,
  onUpdateGravity,
}) => {
  const [activeDockTab, setActiveDockTab] = useState<'controls' | 'table' | 'params'>('controls');

  const selectedWeight = weights.find((w) => w.id === selectedWeightId) ?? weights[0];
  const selectedCalc = summary.calculations.find((c) => c.weightId === selectedWeight?.id);

  return (
    <div
      className="fixed bottom-3 left-1/2 -translate-x-1/2 z-30 w-[min(1140px,96vw)] transition-transform duration-200 ease-out"
      style={{
        transform: isCollapsed
          ? 'translate(-50%, calc(100% - 36px))'
          : 'translate(-50%, 0)',
      }}
    >
      {/* Top Collapse / Expand Handle Bar + Instant Net Torque Readout */}
      <div className="flex items-center justify-between gap-2 px-3">
        <div className="flex items-center gap-3 px-3.5 py-1.5 rounded-t-xl bg-slate-900 border-t border-x border-slate-700/90 text-xs font-mono">
          <span className="text-slate-400">
            Trạng thái:{' '}
            <strong className="text-slate-100">{simState}</strong>
          </span>
          <span aria-hidden="true" className="text-slate-600">·</span>
          <span>
            Στ ={' '}
            <strong
              className={
                summary.isBalanced
                  ? 'text-sky-300'
                  : summary.overallDirection === 'CCW'
                  ? 'text-emerald-300'
                  : 'text-amber-300'
              }
            >
              {summary.netTorqueNm >= 0
                ? `+${summary.netTorqueNm.toFixed(3)}`
                : summary.netTorqueNm.toFixed(3)}{' '}
              N·m
            </strong>
          </span>
          <span aria-hidden="true" className="text-slate-600">·</span>
          <span
            className={
              summary.isBalanced
                ? 'text-sky-300 font-semibold'
                : summary.overallDirection === 'CCW'
                ? 'text-emerald-300 font-semibold'
                : 'text-amber-300 font-semibold'
            }
          >
            {formatShortDirection(summary.overallDirection)}
          </span>
          <span aria-hidden="true" className="text-slate-600 hidden sm:inline">·</span>
          <span className="text-slate-400 hidden sm:inline">
            {fps} FPS
          </span>
        </div>

        <button
          onClick={onToggleCollapse}
          className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-t-xl bg-slate-900 hover:bg-slate-800 border-t border-x border-slate-700/90 text-xs font-medium text-slate-200 transition-colors whitespace-nowrap"
        >
          {isCollapsed ? (
            <>
              <ChevronUp className="w-3.5 h-3.5 text-sky-400" />
              <span>Mở bảng điều khiển (H)</span>
            </>
          ) : (
            <>
              <ChevronDown className="w-3.5 h-3.5 text-sky-400" />
              <span>Thu gọn (H)</span>
            </>
          )}
        </button>
      </div>

      {/* Main Dock Container */}
      <div className="bg-slate-900/98 border border-slate-700/90 rounded-2xl rounded-tl-none shadow-2xl p-3.5 text-slate-100">
        {/* Top Row inside Dock: Playback Controls + Dock Mode Tabs + Visual Layer Toggles */}
        <div className="flex flex-wrap items-center justify-between gap-2 pb-3 mb-3 border-b border-slate-800">
          {/* Primary Simulation Action Buttons */}
          <div className="flex items-center gap-1.5">
            <button
              onClick={onToggleObserving}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors whitespace-nowrap ${
                isObserving
                  ? 'bg-amber-500 text-slate-950 hover:bg-amber-400'
                  : 'bg-emerald-500 text-slate-950 hover:bg-emerald-400'
              }`}
            >
              {isObserving ? (
                <>
                  <Pause className="w-3.5 h-3.5 fill-current" />
                  <span>Tạm dừng (Giữ ngang)</span>
                </>
              ) : (
                <>
                  <Play className="w-3.5 h-3.5 fill-current" />
                  <span>Bắt đầu quan sát</span>
                </>
              )}
            </button>

            <button
              onClick={onResetAll}
              className="px-3 py-1.5 rounded-lg text-xs font-medium bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 flex items-center gap-1.5 transition-colors whitespace-nowrap"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Đặt lại</span>
            </button>

            <button
              onClick={onToggleWeightBox}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium border flex items-center gap-1.5 transition-colors whitespace-nowrap ${
                isWeightBoxOpen
                  ? 'bg-amber-500/15 hover:bg-amber-500/25 text-amber-200 border-amber-500/40'
                  : 'bg-slate-800 hover:bg-slate-700 text-slate-200 border-slate-700'
              }`}
              title="Đóng hoặc mở nắp hộp đựng quả nặng"
            >
              {isWeightBoxOpen ? (
                <>
                  <PackageOpen className="w-3.5 h-3.5 text-amber-300" />
                  <span>Đóng hộp</span>
                </>
              ) : (
                <>
                  <Package className="w-3.5 h-3.5 text-sky-300" />
                  <span>Mở hộp</span>
                </>
              )}
            </button>

            {/* Static Learning Mode vs Dynamic Rotational Mode */}
            <div className="hidden md:flex items-center bg-slate-950 p-0.5 rounded-lg border border-slate-800 ml-1">
              <button
                onClick={() => onChangePhysicsMode('learning_static')}
                className={`px-2.5 py-1 rounded-md text-[11px] font-medium transition-colors whitespace-nowrap ${
                  physicsMode === 'learning_static'
                    ? 'bg-slate-800 text-sky-300 shadow-xs'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
                title="Chế độ học mômen mặc định (Mục 5.4 SPEC)"
              >
                Chế độ học (Tĩnh)
              </button>
              <button
                onClick={() => onChangePhysicsMode('dynamic_rotational')}
                className={`px-2.5 py-1 rounded-md text-[11px] font-medium transition-colors whitespace-nowrap ${
                  physicsMode === 'dynamic_rotational'
                    ? 'bg-slate-800 text-sky-300 shadow-xs'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
                title="Chế độ động τ_net = I·α có giảm chấn (Mục 5.4 SPEC)"
              >
                Chế độ động (τ = Iα)
              </button>
            </div>
          </div>

          {/* Center Segmented Tab Switcher */}
          <div className="flex items-center bg-slate-950 p-1 rounded-lg border border-slate-800">
            <button
              onClick={() => setActiveDockTab('controls')}
              className={`px-3 py-1 rounded-md text-xs font-medium flex items-center gap-1.5 transition-colors whitespace-nowrap ${
                activeDockTab === 'controls'
                  ? 'bg-sky-500 text-slate-950 font-semibold'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <Layers className="w-3.5 h-3.5" />
              <span>Hộp quả nặng & Lỗ treo</span>
            </button>
            <button
              onClick={() => setActiveDockTab('table')}
              className={`px-3 py-1 rounded-md text-xs font-medium flex items-center gap-1.5 transition-colors whitespace-nowrap ${
                activeDockTab === 'table'
                  ? 'bg-sky-500 text-slate-950 font-semibold'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <Gauge className="w-3.5 h-3.5" />
              <span>Bảng thông số ({summary.calculations.length})</span>
            </button>
            <button
              onClick={() => setActiveDockTab('params')}
              className={`px-3 py-1 rounded-md text-xs font-medium flex items-center gap-1.5 transition-colors whitespace-nowrap ${
                activeDockTab === 'params'
                  ? 'bg-sky-500 text-slate-950 font-semibold'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <Sliders className="w-3.5 h-3.5" />
              <span>Tham số & Camera</span>
            </button>
          </div>

          {/* Visual Vector Toggles (Section 7.1 & 7.4) */}
          <div className="flex items-center gap-1 flex-wrap">
            <button
              onClick={() => onToggleLayer('showForceVectors')}
              className={`px-2.5 py-1 rounded-lg text-[11px] font-medium border transition-colors whitespace-nowrap ${
                visualLayers.showForceVectors
                  ? 'bg-rose-500/20 text-rose-200 border-rose-500/50'
                  : 'bg-slate-950 text-slate-400 border-slate-800 hover:text-slate-200'
              }`}
            >
              Hiện lực P
            </button>
            <button
              onClick={() => onToggleLayer('showLeverArms')}
              className={`px-2.5 py-1 rounded-lg text-[11px] font-medium border transition-colors whitespace-nowrap ${
                visualLayers.showLeverArms
                  ? 'bg-sky-500/20 text-sky-200 border-sky-500/50'
                  : 'bg-slate-950 text-slate-400 border-slate-800 hover:text-slate-200'
              }`}
            >
              Hiện cánh tay đòn d
            </button>
            <button
              onClick={() => onToggleLayer('showTorqueArcs')}
              className={`px-2.5 py-1 rounded-lg text-[11px] font-medium border transition-colors whitespace-nowrap ${
                visualLayers.showTorqueArcs
                  ? 'bg-emerald-500/20 text-emerald-200 border-emerald-500/50'
                  : 'bg-slate-950 text-slate-400 border-slate-800 hover:text-slate-200'
              }`}
            >
              Hiện mômen M
            </button>
            <button
              onClick={() => onToggleLayer('show2DDiagram')}
              className={`px-2.5 py-1 rounded-lg text-[11px] font-medium border transition-colors whitespace-nowrap ${
                visualLayers.show2DDiagram
                  ? 'bg-amber-500/20 text-amber-200 border-amber-500/50'
                  : 'bg-slate-950 text-slate-400 border-slate-800 hover:text-slate-200'
              }`}
            >
              Hiện sơ đồ 2D
            </button>
          </div>
        </div>

        {/* TAB 1: Weight Tray & Quick Hole Assignment (Supports both 3D Drag & Quick Click) */}
        {activeDockTab === 'controls' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 items-center">
            {/* 6 Weights Interactive Cards */}
            <div className="lg:col-span-8 grid grid-cols-2 sm:grid-cols-3 md:grid-cols-6 gap-2">
              {weights.map((w, idx) => {
                const isSelected = selectedWeight?.id === w.id;
                const dotColors = [
                  'bg-sky-400',
                  'bg-emerald-400',
                  'bg-amber-400',
                  'bg-violet-400',
                  'bg-rose-400',
                  'bg-teal-400',
                ];
                return (
                  <div
                    key={w.id}
                    onClick={() => onSelectWeight(w.id)}
                    className={`cursor-pointer rounded-xl p-2 border transition-colors flex flex-col justify-between gap-1.5 ${
                      isSelected
                        ? 'bg-slate-800/95 border-sky-400'
                        : w.isAttached
                        ? 'bg-slate-950/90 border-slate-700 hover:border-slate-500'
                        : 'bg-slate-950/50 border-slate-800/80 hover:border-slate-700'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-100">
                        <span className={`w-2 h-2 rounded-full ${dotColors[idx % dotColors.length]}`} />
                        Quả #{idx + 1}
                      </span>
                      <span className="text-[10px] font-mono text-slate-400">
                        {(w.massKg * 1000).toFixed(0)}g
                      </span>
                    </div>

                    {/* Quick Hole Select Dropdown */}
                    <div className="flex items-center gap-1" onClick={(e) => e.stopPropagation()}>
                      <select
                        aria-label={`Chọn lỗ treo cho ${w.label}`}
                        value={w.holeId ?? ''}
                        onChange={(e) =>
                          onAssignWeightToHole(w.id, e.target.value ? e.target.value : null)
                        }
                        className="w-full bg-slate-900 border border-slate-700 rounded-md px-1.5 py-1 text-[11px] font-mono text-slate-100 focus:outline-none focus:border-sky-400"
                      >
                        <option value="">Ở trong hộp</option>
                        <optgroup label="Vị trí chính SGK (Hình 18.1)">
                          <option value="A">Lỗ A (x = -0.30m)</option>
                          <option value="B">Lỗ B (x = -0.15m)</option>
                          <option value="O">Trục O (x = 0.00m)</option>
                          <option value="C">Lỗ C (x = +0.30m)</option>
                        </optgroup>
                        <optgroup label="Tất cả các lỗ cách đều">
                          {BEAM_HOLES.map((h) => (
                            <option key={h.id} value={h.id}>
                              Lỗ {h.displayName} ({h.xFromPivotMeters >= 0 ? '+' : ''}
                              {h.xFromPivotMeters.toFixed(2)}m)
                            </option>
                          ))}
                        </optgroup>
                      </select>

                      {w.isAttached && (
                        <button
                          onClick={() => onAssignWeightToHole(w.id, null)}
                          className="p-1 rounded bg-slate-800 hover:bg-rose-950 text-slate-400 hover:text-rose-300 transition-colors"
                          title="Tháo quả nặng về hộp"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Selected Weight Quick Inspector & Fast A/B/O/C Placement Buttons */}
            <div className="lg:col-span-4 bg-slate-950/90 border border-slate-800 rounded-xl p-2.5 flex flex-col justify-between gap-2">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-sky-300">
                  Đang chọn: {selectedWeight?.label} (P ={' '}
                  {((selectedWeight?.massKg ?? 0.1) * gravityMps2).toFixed(2)} N)
                </span>
                <span className="font-mono text-[11px] text-slate-400">
                  {selectedCalc
                    ? `M = ${
                        selectedCalc.torqueNm >= 0
                          ? `+${selectedCalc.torqueNm.toFixed(3)}`
                          : selectedCalc.torqueNm.toFixed(3)
                      } N·m`
                    : 'Chưa treo lên thanh'}
                </span>
              </div>

              <div className="flex items-center gap-1.5 flex-wrap">
                <span className="text-[11px] text-slate-400 mr-1">Gắn nhanh vào:</span>
                {(['A', 'B', 'O', 'C'] as const).map((primaryId) => {
                  const active = selectedWeight?.holeId === primaryId;
                  return (
                    <button
                      key={primaryId}
                      onClick={() =>
                        selectedWeight && onAssignWeightToHole(selectedWeight.id, primaryId)
                      }
                      className={`px-2.5 py-1 rounded-md text-xs font-mono font-semibold border transition-colors ${
                        active
                          ? 'bg-sky-500 text-slate-950 border-sky-400'
                          : 'bg-slate-900 hover:bg-slate-800 text-slate-200 border-slate-700'
                      }`}
                    >
                      Lỗ {primaryId}
                    </button>
                  );
                })}
                {selectedWeight?.isAttached && (
                  <button
                    onClick={() => onAssignWeightToHole(selectedWeight.id, null)}
                    className="px-2.5 py-1 rounded-md text-xs font-medium bg-rose-950/80 hover:bg-rose-900 text-rose-200 border border-rose-700/50 transition-colors ml-auto"
                  >
                    Tháo về hộp
                  </button>
                )}
              </div>
            </div>
          </div>
        )}

        {/* TAB 2: Dynamic Physics Data Table (Section 7.3) */}
        {activeDockTab === 'table' && (
          <div className="space-y-2">
            {summary.calculations.length === 0 ? (
              <div className="text-center py-4 text-xs text-slate-400 bg-slate-950/60 rounded-xl border border-slate-800/80">
                Chưa có quả nặng nào được treo trên thanh. Hãy kéo quả nặng từ hộp 3D thả vào lỗ{' '}
                <strong className="text-slate-200">A, B, O, C</strong> hoặc chọn lỗ ở tab bên cạnh.
              </div>
            ) : (
              <div className="overflow-x-auto max-h-36">
                <table className="w-full text-left text-xs font-mono border-collapse">
                  <thead>
                    <tr className="border-b border-slate-800 text-slate-400 text-[11px]">
                      <th className="py-1.5 px-2">Quả nặng</th>
                      <th className="py-1.5 px-2">Vị trí lỗ</th>
                      <th className="py-1.5 px-2">Tọa độ x (m)</th>
                      <th className="py-1.5 px-2">Khối lượng m</th>
                      <th className="py-1.5 px-2">Trọng lực P=mg</th>
                      <th className="py-1.5 px-2">Cánh tay đòn d</th>
                      <th className="py-1.5 px-2">Mômen M=F·d</th>
                      <th className="py-1.5 px-2">Chiều tác dụng</th>
                      <th className="py-1.5 px-2 text-right">Thao tác</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/60">
                    {summary.calculations.map((calc) => (
                      <tr key={calc.weightId} className="hover:bg-slate-800/40">
                        <td className="py-1.5 px-2 font-sans font-semibold text-slate-200">
                          {calc.weightLabel}
                        </td>
                        <td className="py-1.5 px-2 text-sky-300 font-semibold">
                          Lỗ {calc.holeDisplayName}
                        </td>
                        <td className="py-1.5 px-2">
                          {calc.xFromPivotMeters >= 0
                            ? `+${calc.xFromPivotMeters.toFixed(2)}`
                            : calc.xFromPivotMeters.toFixed(2)}{' '}
                          m
                        </td>
                        <td className="py-1.5 px-2">{calc.massKg.toFixed(2)} kg</td>
                        <td className="py-1.5 px-2 text-rose-300">{calc.forceN.toFixed(2)} N</td>
                        <td className="py-1.5 px-2 text-sky-300">
                          {calc.leverArmMeters.toFixed(3)} m
                        </td>
                        <td
                          className={`py-1.5 px-2 font-semibold ${
                            calc.direction === 'CCW'
                              ? 'text-emerald-300'
                              : calc.direction === 'CW'
                              ? 'text-amber-300'
                              : 'text-slate-400'
                          }`}
                        >
                          {calc.torqueNm >= 0
                            ? `+${calc.torqueNm.toFixed(3)}`
                            : calc.torqueNm.toFixed(3)}{' '}
                          N·m
                        </td>
                        <td className="py-1.5 px-2 font-sans text-[11px]">
                          {formatDirectionLabel(calc.direction)}
                        </td>
                        <td className="py-1.5 px-2 text-right">
                          <button
                            onClick={() => onAssignWeightToHole(calc.weightId, null)}
                            className="text-rose-400 hover:text-rose-300 underline text-[11px] font-sans"
                          >
                            Tháo
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        {/* TAB 3: Simulation Parameters (Mass, Gravity, Camera Presets) */}
        {activeDockTab === 'params' && (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3 items-center">
            {/* Weight Mass Slider */}
            <div className="bg-slate-950/80 border border-slate-800 rounded-xl p-2.5">
              <div className="flex items-center justify-between text-xs mb-1.5">
                <label htmlFor="mass-slider" className="text-slate-300 font-medium">
                  Khối lượng mỗi quả nặng (ASSUMED DEFAULT):
                </label>
                <span className="font-mono font-semibold text-sky-300">
                  {defaultMassKg.toFixed(2)} kg ({(defaultMassKg * 1000).toFixed(0)} g)
                </span>
              </div>
              <input
                id="mass-slider"
                type="range"
                min={0.05}
                max={0.5}
                step={0.05}
                value={defaultMassKg}
                onChange={(e) => onUpdateAllMassKg(parseFloat(e.target.value))}
                className="w-full accent-sky-400 cursor-pointer"
              />
              <div className="flex justify-between text-[10px] font-mono text-slate-500 mt-0.5">
                <span>0.05 kg</span>
                <span>Mặc định: 0.10 kg</span>
                <span>0.50 kg</span>
              </div>
            </div>

            {/* Gravity Slider */}
            <div className="bg-slate-950/80 border border-slate-800 rounded-xl p-2.5">
              <div className="flex items-center justify-between text-xs mb-1.5">
                <label htmlFor="gravity-slider" className="text-slate-300 font-medium">
                  Gia tốc trọng trường g (ASSUMED DEFAULT):
                </label>
                <span className="font-mono font-semibold text-amber-300">
                  {gravityMps2.toFixed(1)} m/s²
                </span>
              </div>
              <input
                id="gravity-slider"
                type="range"
                min={1.6}
                max={20.0}
                step={0.2}
                value={gravityMps2}
                onChange={(e) => onUpdateGravity(parseFloat(e.target.value))}
                className="w-full accent-amber-400 cursor-pointer"
              />
              <div className="flex justify-between text-[10px] font-mono text-slate-500 mt-0.5">
                <button
                  onClick={() => onUpdateGravity(1.6)}
                  className="hover:text-slate-300"
                >
                  Mặt Trăng (1.6)
                </button>
                <button
                  onClick={() => onUpdateGravity(ASSUMED_DEFAULTS.gravityMps2)}
                  className="hover:text-slate-300 text-amber-400/80"
                >
                  Trái Đất (9.8 m/s²)
                </button>
                <button
                  onClick={() => onUpdateGravity(10.0)}
                  className="hover:text-slate-300"
                >
                  Làm tròn (10.0)
                </button>
              </div>
            </div>

            {/* Camera Views & Sub-hole Markers */}
            <div className="bg-slate-950/80 border border-slate-800 rounded-xl p-2.5 flex flex-col justify-between gap-2">
              <div className="flex items-center justify-between text-xs">
                <span className="text-slate-300 font-medium inline-flex items-center gap-1">
                  <Camera className="w-3.5 h-3.5 text-sky-400" />
                  Góc nhìn Camera 3D:
                </span>
                <button
                  onClick={() => onToggleLayer('showAllHoleMarkers')}
                  className="text-[11px] font-mono text-sky-400 hover:underline inline-flex items-center gap-1"
                >
                  <Eye className="w-3 h-3" />
                  {visualLayers.showAllHoleMarkers ? 'Ẩn lỗ phụ' : 'Hiện 17 nhãn lỗ'}
                </button>
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  onClick={() => onChangeCameraPreset('overview')}
                  className={`flex-1 py-1 px-2 rounded text-[11px] font-medium border transition-colors whitespace-nowrap ${
                    cameraPreset === 'overview'
                      ? 'bg-sky-500 text-slate-950 border-sky-400 font-semibold'
                      : 'bg-slate-900 text-slate-300 border-slate-700 hover:bg-slate-800'
                  }`}
                >
                  Toàn cảnh 3/4
                </button>
                <button
                  onClick={() => onChangeCameraPreset('force_closeup')}
                  className={`flex-1 py-1 px-2 rounded text-[11px] font-medium border transition-colors whitespace-nowrap ${
                    cameraPreset === 'force_closeup'
                      ? 'bg-sky-500 text-slate-950 border-sky-400 font-semibold'
                      : 'bg-slate-900 text-slate-300 border-slate-700 hover:bg-slate-800'
                  }`}
                >
                  Quan sát lực
                </button>
                <button
                  onClick={() => onChangeCameraPreset('front_planar')}
                  className={`flex-1 py-1 px-2 rounded text-[11px] font-medium border transition-colors whitespace-nowrap ${
                    cameraPreset === 'front_planar'
                      ? 'bg-sky-500 text-slate-950 border-sky-400 font-semibold'
                      : 'bg-slate-900 text-slate-300 border-slate-700 hover:bg-slate-800'
                  }`}
                >
                  Chính diện
                </button>
                <button
                  onClick={onResetCamera}
                  className="py-1 px-2 rounded text-[11px] font-medium bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 whitespace-nowrap"
                  title="Đặt lại góc nhìn mặc định"
                >
                  Reset Cam
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

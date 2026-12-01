import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { AlertCircle, BookOpen, CheckCircle2 } from 'lucide-react';
import { BottomControlDock } from './components/BottomControlDock';
import { FreeBodyDiagram2D } from './components/FreeBodyDiagram2D';
import { SpecVerificationModal } from './components/SpecVerificationModal';
import { TorqueCanvas3D } from './components/TorqueCanvas3D';
import {
  ASSUMED_DEFAULTS,
  BEAM_HOLES,
  INITIAL_WEIGHTS,
  LEARNING_SCENARIOS,
} from './constants/physicsSpec';
import {
  CameraPreset,
  LearningScenario,
  PhysicsMode,
  SimState,
  VisualLayers,
  WeightItem,
} from './types/simulation';
import { computeSystemPhysics, formatDirectionLabel } from './utils/physicsEngine';

const HOLE_MAP = new Map(BEAM_HOLES.map((h) => [h.id, h]));

export default function App() {
  const [weights, setWeights] = useState<WeightItem[]>(INITIAL_WEIGHTS);
  const [simState, setSimState] = useState<SimState>('INITIAL');
  const [physicsMode, setPhysicsMode] = useState<PhysicsMode>('learning_static');
  const [isObserving, setIsObserving] = useState<boolean>(true);
  const [isWeightBoxOpen, setIsWeightBoxOpen] = useState<boolean>(true);
  const [gravityMps2, setGravityMps2] = useState<number>(ASSUMED_DEFAULTS.gravityMps2);
  const [defaultMassKg, setDefaultMassKg] = useState<number>(ASSUMED_DEFAULTS.weightMassKg);
  const [beamAngleRad, setBeamAngleRad] = useState<number>(0);
  const [fps, setFps] = useState<number>(60);

  const [visualLayers, setVisualLayers] = useState<VisualLayers>({
    showForceVectors: true,
    showLeverArms: true,
    showTorqueArcs: true,
    show2DDiagram: false,
    showAllHoleMarkers: false,
  });

  const [cameraPreset, setCameraPreset] = useState<CameraPreset>('overview');
  const [resetCameraTrigger, setResetCameraTrigger] = useState<number>(0);
  const [resetLayoutTrigger, setResetLayoutTrigger] = useState<number>(0);
  const [selectedWeightId, setSelectedWeightId] = useState<string | null>('W1');
  const [isDockCollapsed, setIsDockCollapsed] = useState<boolean>(false);
  const [isSpecModalOpen, setIsSpecModalOpen] = useState<boolean>(false);
  const [activeScenarioNote, setActiveScenarioNote] = useState<{
    title: string;
    note: string;
  } | null>(null);

  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const triggerToast = useCallback((msg: string) => {
    setToastMessage(msg);
  }, []);

  useEffect(() => {
    if (!toastMessage) return;
    const timer = window.setTimeout(() => setToastMessage(null), 3600);
    return () => window.clearTimeout(timer);
  }, [toastMessage]);

  // Keyboard shortcut 'H' to collapse/expand bottom control dock
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLSelectElement ||
        e.target instanceof HTMLTextAreaElement
      ) {
        return;
      }
      if (e.key.toLowerCase() === 'h') {
        setIsDockCollapsed((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  // Recompute stack indices whenever weights change
  const normalizeStacks = useCallback((items: WeightItem[]): WeightItem[] => {
    const countPerHole = new Map<string, number>();
    return items.map((item) => {
      if (!item.isAttached || !item.holeId) {
        return {
          ...item,
          holeId: null,
          isAttached: false,
          xFromPivotMeters: 0,
          stackIndex: 0,
        };
      }
      const hole = HOLE_MAP.get(item.holeId);
      const stackIdx = countPerHole.get(item.holeId) ?? 0;
      countPerHole.set(item.holeId, stackIdx + 1);
      return {
        ...item,
        xFromPivotMeters: hole ? hole.xFromPivotMeters : 0,
        stackIndex: stackIdx,
      };
    });
  }, []);

  // State machine transition: Dragging weight
  const handleDragStartWeight = useCallback((weightId: string) => {
    setSelectedWeightId(weightId);
    setSimState('DRAGGING');
  }, []);

  // State machine transition: Drop on valid hole -> UPDATE_CONFIGURATION -> OBSERVING
  const handleDropWeightOnHole = useCallback(
    (weightId: string, holeId: string) => {
      const hole = HOLE_MAP.get(holeId);
      if (!hole) return;

      setSimState('UPDATE_CONFIGURATION');
      setWeights((prev) => {
        const updated = prev.map((w) =>
          w.id === weightId
            ? {
                ...w,
                holeId: hole.id,
                xFromPivotMeters: hole.xFromPivotMeters,
                isAttached: true,
              }
            : w
        );
        return normalizeStacks(updated);
      });

      setIsObserving(true);
      setSimState('OBSERVING');

      if (hole.id === 'O') {
        triggerToast(
          'Đặt tại trục quay O: Cánh tay đòn d = 0 m ⇒ Mômen lực M = 0 N·m (Thanh không bị làm quay).'
        );
      }
    },
    [normalizeStacks, triggerToast]
  );

  // State machine transition: Drop invalid -> RETURN_TO_TRAY
  const handleReturnWeightToTray = useCallback(
    (weightId: string, showInvalidToast: boolean) => {
      setWeights((prev) => {
        const updated = prev.map((w) =>
          w.id === weightId
            ? {
                ...w,
                holeId: null,
                xFromPivotMeters: 0,
                isAttached: false,
                stackIndex: 0,
              }
            : w
        );
        const normalized = normalizeStacks(updated);
        const anyAttached = normalized.some((w) => w.isAttached);
        setSimState(anyAttached ? 'OBSERVING' : 'INITIAL');
        return normalized;
      });

      if (showInvalidToast) {
        triggerToast('Hãy đặt quả nặng vào một lỗ trên thanh');
      }
    },
    [normalizeStacks, triggerToast]
  );

  const handleToggleWeightBox = useCallback(() => {
    setIsWeightBoxOpen((prev) => !prev);
  }, []);

  // Assign or detach weight from UI dropdown / quick buttons
  const handleAssignWeightToHole = useCallback(
    (weightId: string, holeId: string | null) => {
      setActiveScenarioNote(null);
      setIsWeightBoxOpen(true);
      if (!holeId) {
        handleReturnWeightToTray(weightId, false);
      } else {
        handleDropWeightOnHole(weightId, holeId);
      }
    },
    [handleDropWeightOnHole, handleReturnWeightToTray]
  );

  // Reset all to INITIAL horizontal state
  const handleResetAll = useCallback(() => {
    setWeights(
      INITIAL_WEIGHTS.map((w) => ({
        ...w,
        massKg: defaultMassKg,
        holeId: null,
        xFromPivotMeters: 0,
        isAttached: false,
        stackIndex: 0,
      }))
    );
    setSimState('INITIAL');
    setIsObserving(true);
    setIsWeightBoxOpen(true);
    setResetLayoutTrigger((c) => c + 1);
    setBeamAngleRad(0);
    setActiveScenarioNote(null);
    setToastMessage(null);
  }, [defaultMassKg]);

  // Apply one of the learning scenarios from Section 10 of SPEC
  const handleApplyScenario = useCallback(
    (scenario: LearningScenario) => {
      setSimState('UPDATE_CONFIGURATION');
      setWeights((prev) => {
        const resetList = prev.map((w) => ({
          ...w,
          massKg: defaultMassKg,
          holeId: null as string | null,
          xFromPivotMeters: 0,
          isAttached: false,
          stackIndex: 0,
        }));

        let cursor = 0;
        for (const p of scenario.placements) {
          const hole = HOLE_MAP.get(p.holeId);
          if (!hole) continue;
          for (let c = 0; c < p.count; c++) {
            if (cursor < resetList.length) {
              resetList[cursor].holeId = hole.id;
              resetList[cursor].xFromPivotMeters = hole.xFromPivotMeters;
              resetList[cursor].isAttached = true;
              cursor++;
            }
          }
        }
        return normalizeStacks(resetList);
      });

      setIsObserving(true);
      setIsWeightBoxOpen(true);
      setSimState('OBSERVING');
      setActiveScenarioNote({
        title: `${scenario.code}: ${scenario.title}`,
        note: scenario.scientificNote,
      });
    },
    [defaultMassKg, normalizeStacks]
  );

  const handleUpdateAllMassKg = useCallback((massKg: number) => {
    setDefaultMassKg(massKg);
    setWeights((prev) => prev.map((w) => ({ ...w, massKg })));
  }, []);

  const handleUpdateSingleWeightMassKg = useCallback(
    (weightId: string, massKg: number) => {
      setWeights((prev) =>
        prev.map((w) => (w.id === weightId ? { ...w, massKg } : w))
      );
    },
    []
  );

  const handleToggleLayer = useCallback((key: keyof VisualLayers) => {
    setVisualLayers((prev) => ({ ...prev, [key]: !prev[key] }));
  }, []);

  const summary = useMemo(
    () => computeSystemPhysics(weights, gravityMps2, beamAngleRad),
    [weights, gravityMps2, beamAngleRad]
  );

  return (
    <div className="relative w-screen h-screen overflow-hidden bg-[#0b111e] text-slate-100 flex flex-col">
      {/* Top Bar Contract: Exactly 3 Zones separated by gap-8 */}
      <header className="relative z-30 flex items-center justify-between gap-8 px-6 py-3 bg-slate-950/90 border-b border-slate-800/90 shrink-0">
        {/* Zone 1: Single text element wordmark */}
        <a
          href="#top"
          onClick={(e) => {
            e.preventDefault();
            handleResetAll();
          }}
          className="text-base font-bold tracking-tight text-slate-100 whitespace-nowrap shrink-0"
        >
          Thí Nghiệm Mômen Lực 3D
        </a>

        {/* Zone 2: 4 concise single-line navigation links for the 4 Textbook Experiments */}
        <nav className="hidden lg:flex items-center gap-6 text-xs font-medium text-slate-300">
          <button
            onClick={() => handleApplyScenario(LEARNING_SCENARIOS[0])}
            className="hover:text-sky-300 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
          >
            Thử nghiệm 1 (Tại O)
          </button>
          <button
            onClick={() => handleApplyScenario(LEARNING_SCENARIOS[1])}
            className="hover:text-sky-300 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
          >
            Thử nghiệm 2A (Tại A)
          </button>
          <button
            onClick={() => handleApplyScenario(LEARNING_SCENARIOS[2])}
            className="hover:text-sky-300 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
          >
            Thử nghiệm 2C (Tại C)
          </button>
          <button
            onClick={() => handleApplyScenario(LEARNING_SCENARIOS[3])}
            className="hover:text-sky-300 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
          >
            Thử nghiệm 3 (Gần & Xa O)
          </button>
          <button
            onClick={() => handleApplyScenario(LEARNING_SCENARIOS[4])}
            className="hover:text-sky-300 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
          >
            Thử nghiệm 4 (Cân bằng)
          </button>
        </nav>

        {/* Zone 3: 1 primary action */}
        <div className="flex items-center shrink-0">
          <button
            onClick={() => setIsSpecModalOpen(true)}
            className="px-3.5 py-1.5 text-xs font-semibold text-slate-950 bg-sky-400 hover:bg-sky-300 rounded-lg transition-colors whitespace-nowrap shrink-0 inline-flex items-center gap-1.5"
          >
            <BookOpen className="w-3.5 h-3.5" />
            <span>Câu hỏi SGK & Kịch bản</span>
          </button>
        </div>
      </header>

      {/* Main 3D Stage Container (100% Unobstructed Center) */}
      <main className="relative flex-1 w-full h-full overflow-hidden">
        <TorqueCanvas3D
          weights={weights}
          simState={simState}
          physicsMode={physicsMode}
          isObserving={isObserving}
          isWeightBoxOpen={isWeightBoxOpen}
          gravityMps2={gravityMps2}
          visualLayers={visualLayers}
          cameraPreset={cameraPreset}
          resetCameraTrigger={resetCameraTrigger}
          resetLayoutTrigger={resetLayoutTrigger}
          selectedWeightId={selectedWeightId}
          onSelectWeight={setSelectedWeightId}
          onToggleWeightBox={handleToggleWeightBox}
          onDragStartWeight={handleDragStartWeight}
          onDropWeightOnHole={handleDropWeightOnHole}
          onReturnWeightToTray={handleReturnWeightToTray}
          onBeamAngleUpdate={setBeamAngleRad}
          onFpsUpdate={setFps}
        />

        {/* Top-Left Compact Scientific Formula & Sign Convention Banner */}
        <div className="pointer-events-auto absolute top-3 left-4 z-20 max-w-md bg-slate-900/92 border border-slate-800 rounded-xl px-3.5 py-2.5 shadow-lg">
          <div className="flex items-center justify-between gap-4 text-xs">
            <span className="font-semibold text-slate-200">
              Hình 18.1 SGK · Trục quay O
            </span>
            <span className="font-mono text-[11px] text-slate-400">
              M = F·d = m·g·d
            </span>
          </div>
          <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-slate-300 font-mono">
            <span className="text-emerald-300">↺ Ngược KĐH: Dương (+)</span>
            <span aria-hidden="true">·</span>
            <span className="text-amber-300">↻ Thuận KĐH: Âm (-)</span>
          </div>
          <p className="mt-1.5 text-[11px] text-slate-400 leading-snug">
            {summary.calculations.length === 0
              ? 'Kéo quả nặng gắn vào lỗ A, B, O, C; kéo thân thanh/giá đỡ hoặc hộp quả nặng để dời vị trí trên bàn; nhấp nắp hộp để đóng/mở.'
              : summary.isBalanced
              ? 'Tổng mômen Στ = 0 N·m: Thanh nhựa giữ cân bằng theo phương ngang.'
              : `Kết quả: ${formatDirectionLabel(summary.overallDirection)} với |Στ| = ${Math.abs(
                  summary.netTorqueNm
                ).toFixed(3)} N·m. ${
                  physicsMode === 'learning_static'
                    ? '(Góc nghiêng chỉ minh họa chiều quay, không phải số đo thực tế).'
                    : '(Chế độ động τ_net = I·α).'
                }`}
          </p>

          {activeScenarioNote && (
            <div className="mt-2 pt-2 border-t border-slate-800 text-[11px] text-sky-200">
              <div className="font-semibold text-sky-300">{activeScenarioNote.title}</div>
              <div className="text-slate-300 mt-0.5">{activeScenarioNote.note}</div>
            </div>
          )}
        </div>

        {/* Toast Feedback Banner (e.g., "Hãy đặt quả nặng vào một lỗ trên thanh") */}
        {toastMessage && (
          <div className="pointer-events-none absolute top-4 left-1/2 -translate-x-1/2 z-40 bg-slate-900/95 border border-amber-500/70 text-amber-200 px-4 py-2 rounded-xl shadow-xl flex items-center gap-2 text-xs font-medium">
            {toastMessage.includes('O:') ? (
              <CheckCircle2 className="w-4 h-4 text-sky-400 shrink-0" />
            ) : (
              <AlertCircle className="w-4 h-4 text-amber-400 shrink-0" />
            )}
            <span>{toastMessage}</span>
          </div>
        )}

        {/* 2D Planar Free Body Diagram Overlay (Top-Right when enabled) */}
        {visualLayers.show2DDiagram && (
          <div className="pointer-events-auto absolute top-3 right-4 z-20">
            <FreeBodyDiagram2D
              summary={summary}
              onClose={() => handleToggleLayer('show2DDiagram')}
            />
          </div>
        )}

        {/* Unified Collapsible Bottom Control Dock */}
        <BottomControlDock
          weights={weights}
          simState={simState}
          physicsMode={physicsMode}
          isObserving={isObserving}
          isWeightBoxOpen={isWeightBoxOpen}
          gravityMps2={gravityMps2}
          defaultMassKg={defaultMassKg}
          visualLayers={visualLayers}
          cameraPreset={cameraPreset}
          selectedWeightId={selectedWeightId}
          summary={summary}
          fps={fps}
          isCollapsed={isDockCollapsed}
          onToggleCollapse={() => setIsDockCollapsed((prev) => !prev)}
          onToggleObserving={() => setIsObserving((prev) => !prev)}
          onToggleWeightBox={handleToggleWeightBox}
          onResetAll={handleResetAll}
          onChangePhysicsMode={setPhysicsMode}
          onChangeCameraPreset={setCameraPreset}
          onResetCamera={() => {
            setCameraPreset('overview');
            setResetCameraTrigger((c) => c + 1);
          }}
          onToggleLayer={handleToggleLayer}
          onSelectWeight={setSelectedWeightId}
          onAssignWeightToHole={handleAssignWeightToHole}
          onUpdateAllMassKg={handleUpdateAllMassKg}
          onUpdateSingleWeightMassKg={handleUpdateSingleWeightMassKg}
          onUpdateGravity={setGravityMps2}
        />
      </main>

      {/* Textbook Questions, Learning Scenarios & Scientific Evidence Modal */}
      <SpecVerificationModal
        isOpen={isSpecModalOpen}
        onClose={() => setIsSpecModalOpen(false)}
        onApplyScenario={handleApplyScenario}
      />
    </div>
  );
}

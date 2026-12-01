import React, { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import {
  ASSUMED_DEFAULTS,
  BEAM_HOLES,
  MODEL_DIMENSIONS,
  WEIGHT_BOX_LAYOUT,
} from '../constants/physicsSpec';
import {
  buildHookedWeightMesh,
  buildLaboratoryStand,
  buildPerforatedBeam,
  buildWeightBox,
  createBenchGridTexture,
  createContactShadowTexture,
} from '../three/proceduralLabBuilder';
import { createVectorOverlayPool } from '../three/vectorOverlays3D';
import {
  CameraPreset,
  PhysicsMode,
  SimState,
  SystemPhysicsSummary,
  VisualLayers,
  WeightItem,
} from '../types/simulation';
import {
  computeIllustrativeTargetAngle,
  computeSystemPhysics,
} from '../utils/physicsEngine';

interface TorqueCanvas3DProps {
  weights: WeightItem[];
  simState: SimState;
  physicsMode: PhysicsMode;
  isObserving: boolean;
  isWeightBoxOpen: boolean;
  gravityMps2: number;
  visualLayers: VisualLayers;
  cameraPreset: CameraPreset;
  resetCameraTrigger: number;
  resetLayoutTrigger: number;
  selectedWeightId: string | null;
  onSelectWeight: (weightId: string | null) => void;
  onToggleWeightBox: () => void;
  onDragStartWeight: (weightId: string) => void;
  onDropWeightOnHole: (weightId: string, holeId: string) => void;
  onReturnWeightToTray: (weightId: string, showInvalidToast: boolean) => void;
  onBeamAngleUpdate: (angleRad: number) => void;
  onFpsUpdate: (fps: number) => void;
}

const HOLE_MAP = new Map(BEAM_HOLES.map((h) => [h.id, h]));

// Reusable module-scope math objects (Zero GC in render loop)
const _projVec = new THREE.Vector3();
const _rayPlaneIntersect = new THREE.Vector3();
const _holeWorldPos = new THREE.Vector3();

type DragMode = 'none' | 'weight' | 'stand_beam' | 'box_pending' | 'box_move';

export const TorqueCanvas3D: React.FC<TorqueCanvas3DProps> = ({
  weights,
  simState,
  physicsMode,
  isObserving,
  isWeightBoxOpen,
  gravityMps2,
  visualLayers,
  cameraPreset,
  resetCameraTrigger,
  resetLayoutTrigger,
  selectedWeightId,
  onSelectWeight,
  onToggleWeightBox,
  onDragStartWeight,
  onDropWeightOnHole,
  onReturnWeightToTray,
  onBeamAngleUpdate,
  onFpsUpdate,
}) => {
  const canvasMountRef = useRef<HTMLDivElement | null>(null);

  // Direct DOM refs for 60 FPS projected labels (zero React re-renders per frame)
  const holeLabelRefs = useRef<Map<string, HTMLDivElement>>(new Map());
  const forceLabelRefs = useRef<Array<HTMLDivElement | null>>([null, null, null, null, null, null]);
  const leverLabelRefs = useRef<Array<HTMLDivElement | null>>([null, null, null, null, null, null]);
  const torqueBadgeRef = useRef<HTMLDivElement | null>(null);
  const hoverHoleTipRef = useRef<HTMLDivElement | null>(null);
  const hoverInteractTipRef = useRef<HTMLDivElement | null>(null);

  // Mutable ref holding latest props for the 60 FPS loop
  const latestPropsRef = useRef({
    weights,
    simState,
    physicsMode,
    isObserving,
    isWeightBoxOpen,
    gravityMps2,
    visualLayers,
    selectedWeightId,
    onSelectWeight,
    onToggleWeightBox,
    onDragStartWeight,
    onDropWeightOnHole,
    onReturnWeightToTray,
    onBeamAngleUpdate,
    onFpsUpdate,
  });

  useEffect(() => {
    latestPropsRef.current = {
      weights,
      simState,
      physicsMode,
      isObserving,
      isWeightBoxOpen,
      gravityMps2,
      visualLayers,
      selectedWeightId,
      onSelectWeight,
      onToggleWeightBox,
      onDragStartWeight,
      onDropWeightOnHole,
      onReturnWeightToTray,
      onBeamAngleUpdate,
      onFpsUpdate,
    };
  }, [
    weights,
    simState,
    physicsMode,
    isObserving,
    isWeightBoxOpen,
    gravityMps2,
    visualLayers,
    selectedWeightId,
    onSelectWeight,
    onToggleWeightBox,
    onDragStartWeight,
    onDropWeightOnHole,
    onReturnWeightToTray,
    onBeamAngleUpdate,
    onFpsUpdate,
  ]);

  // Reset layout trigger ref
  const resetLayoutFlagRef = useRef<number>(resetLayoutTrigger);
  useEffect(() => {
    resetLayoutFlagRef.current = resetLayoutTrigger;
  }, [resetLayoutTrigger]);

  // Camera transition state ref
  const cameraTransitionRef = useRef<{
    active: boolean;
    goalPos: THREE.Vector3;
    goalTarget: THREE.Vector3;
  }>({
    active: false,
    goalPos: new THREE.Vector3(0.16, 0.56, 1.05),
    goalTarget: new THREE.Vector3(0, 0.32, 0.08),
  });

  useEffect(() => {
    const t = cameraTransitionRef.current;
    t.active = true;
    if (cameraPreset === 'overview') {
      t.goalPos.set(0.16, 0.56, 1.05);
      t.goalTarget.set(0, 0.32, 0.08);
    } else if (cameraPreset === 'force_closeup') {
      t.goalPos.set(0.0, 0.49, 0.72);
      t.goalTarget.set(0, 0.42, 0);
    } else if (cameraPreset === 'front_planar') {
      t.goalPos.set(0, 0.44, 0.96);
      t.goalTarget.set(0, 0.40, 0.04);
    }
  }, [cameraPreset, resetCameraTrigger]);

  useEffect(() => {
    const container = canvasMountRef.current;
    if (!container) return;

    // 1. Software WebGL detection
    const isSoftwareGl = (() => {
      const probeCanvas = document.createElement('canvas');
      const gl = probeCanvas.getContext('webgl2');
      if (!gl) return true;
      const ext = gl.getExtension('WEBGL_debug_renderer_info');
      const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
      const gpu = String(gl.getParameter(param));
      gl.getExtension('WEBGL_lose_context')?.loseContext();
      return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
    })();

    const width = container.clientWidth || window.innerWidth;
    const height = container.clientHeight || window.innerHeight;

    const scene = new THREE.Scene();
    const bgHex = 0x0b111e;
    scene.background = new THREE.Color(bgHex);
    scene.fog = new THREE.FogExp2(bgHex, 0.26);

    const camera = new THREE.PerspectiveCamera(40, width / height, 0.05, 18);
    camera.position.set(0.16, 0.56, 1.05);

    const renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl,
      powerPreference: 'high-performance',
    });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.15;
    // Cap pixel ratio at 1.5 on GPU for crisp edges locked at 55-60 FPS
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 1.5));
    renderer.setSize(width, height);
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFShadowMap;

    container.appendChild(renderer.domElement);

    // 2. RoomEnvironment reflection map
    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    scene.environment = pmremGenerator.fromScene(new RoomEnvironment(), 0.04).texture;
    pmremGenerator.dispose();

    const maxAnisotropy = renderer.capabilities.getMaxAnisotropy();

    // 3. Fast, Balanced 3-Point Studio Lighting Rig (60 FPS friendly)
    const hemiLight = new THREE.HemisphereLight(0xe0f2fe, 0x1e293b, 0.92);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight(0xfffbeb, 1.75);
    keyLight.position.set(0.85, 1.45, 0.95);
    if (!isSoftwareGl) {
      keyLight.castShadow = true;
      keyLight.shadow.mapSize.set(1024, 1024);
      keyLight.shadow.camera.near = 0.2;
      keyLight.shadow.camera.far = 3.8;
      const d = 0.92;
      keyLight.shadow.camera.left = -d;
      keyLight.shadow.camera.right = d;
      keyLight.shadow.camera.top = d;
      keyLight.shadow.camera.bottom = -d;
      keyLight.shadow.bias = -0.0005;
      keyLight.shadow.normalBias = 0.018;
    }
    scene.add(keyLight);

    const fillLight = new THREE.DirectionalLight(0x93c5fd, 0.65);
    fillLight.position.set(-0.9, 0.65, 0.55);
    scene.add(fillLight);

    const rimLight = new THREE.DirectionalLight(0xf8fafc, 0.72);
    rimLight.position.set(0.1, 0.9, -0.95);
    scene.add(rimLight);

    // 4. Lab Bench Top & Contact Shadows
    const benchTex = createBenchGridTexture(maxAnisotropy);
    const benchGeo = new THREE.PlaneGeometry(4.8, 4.8);
    benchGeo.rotateX(-Math.PI / 2);
    const benchMat = new THREE.MeshStandardMaterial({
      map: benchTex,
      roughness: 0.72,
      metalness: 0.12,
    });
    const benchMesh = new THREE.Mesh(benchGeo, benchMat);
    benchMesh.position.y = 0;
    benchMesh.receiveShadow = !isSoftwareGl;
    scene.add(benchMesh);

    const contactShadowTex = createContactShadowTexture();
    const standShadowGeo = new THREE.PlaneGeometry(0.65, 0.45);
    standShadowGeo.rotateX(-Math.PI / 2);
    const contactMat = new THREE.MeshBasicMaterial({
      map: contactShadowTex,
      transparent: true,
      depthWrite: false,
      opacity: 0.58,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    });
    const standShadowMesh = new THREE.Mesh(standShadowGeo, contactMat);
    standShadowMesh.position.set(0, 0.0015, -0.055);
    scene.add(standShadowMesh);

    const boxShadowGeo = new THREE.PlaneGeometry(0.36, 0.26);
    boxShadowGeo.rotateX(-Math.PI / 2);
    const boxShadowMesh = new THREE.Mesh(boxShadowGeo, contactMat);
    boxShadowMesh.position.set(WEIGHT_BOX_LAYOUT.centerX, 0.0015, WEIGHT_BOX_LAYOUT.centerZ);
    scene.add(boxShadowMesh);

    // 5. Build Laboratory Equipment (Stand, Perforated Beam, Hinged 2x3 Box, 6 Weights)
    const standGroup = buildLaboratoryStand(isSoftwareGl, maxAnisotropy);
    scene.add(standGroup);

    const { beamGroup, beamDragTargets, holeHighlightRings } = buildPerforatedBeam(
      isSoftwareGl,
      maxAnisotropy
    );
    scene.add(beamGroup);

    const { boxGroup, lidPivot, latchPivot, boxHitTargets } = buildWeightBox(
      isSoftwareGl,
      maxAnisotropy
    );
    scene.add(boxGroup);

    const weightMeshes = new Map<string, THREE.Group>();
    const interactiveWeightObjects: THREE.Object3D[] = [];

    latestPropsRef.current.weights.forEach((w, idx) => {
      const wGroup = buildHookedWeightMesh(w.id, idx, isSoftwareGl, maxAnisotropy);
      scene.add(wGroup);
      weightMeshes.set(w.id, wGroup);
      interactiveWeightObjects.push(wGroup);
    });

    const standBeamHitTargets: THREE.Object3D[] = [standGroup, ...beamDragTargets];

    // 6. 3D Vector Overlays Pool
    const vectorPool = createVectorOverlayPool();
    scene.add(vectorPool.root);

    // 7. OrbitControls
    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.07;
    controls.target.set(0, 0.32, 0.08);
    controls.minDistance = 0.4;
    controls.maxDistance = 2.2;
    controls.maxPolarAngle = Math.PI / 2 - 0.03;
    controls.update();

    const onControlsStart = () => {
      cameraTransitionRef.current.active = false;
    };
    controls.addEventListener('start', onControlsStart);

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    // 8. Interactive Raycasting & Multi-Object Dragging State
    const raycaster = new THREE.Raycaster();
    const pointerNdc = new THREE.Vector2();
    const verticalDragPlane = new THREE.Plane(new THREE.Vector3(0, 0, 1), 0);
    const horizontalDragPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);

    // Movable assembly positions (Target & Current smoothed XZ)
    let standTargetX = 0;
    let standTargetZ = 0;
    let standCurX = 0;
    let standCurZ = 0;

    let boxTargetX: number = WEIGHT_BOX_LAYOUT.centerX;
    let boxTargetZ: number = WEIGHT_BOX_LAYOUT.centerZ;
    let boxCurX: number = WEIGHT_BOX_LAYOUT.centerX;
    let boxCurZ: number = WEIGHT_BOX_LAYOUT.centerZ;

    let dragMode: DragMode = 'none';
    let draggingWeightId: string | null = null;
    let dragCandidateHoleId: string | null = null;
    const dragWorldPos = new THREE.Vector3();

    let dragOffsetX = 0;
    let dragOffsetZ = 0;
    let downClientX = 0;
    let downClientY = 0;
    let downWasLidOrLatch = false;

    let hoverHintKind: 'none' | 'stand_beam' | 'box_lid' | 'box_body' = 'none';
    let lastHoverRaycastTime = 0;
    let lastResetLayoutSeen = resetLayoutFlagRef.current;

    function updatePointerNdc(clientX: number, clientY: number) {
      const rect = renderer.domElement.getBoundingClientRect();
      pointerNdc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
      pointerNdc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    }

    function findClosestHoleToPoint(
      worldPt: THREE.Vector3,
      beamAngle: number,
      sX: number
    ): { holeId: string; dist: number } | null {
      const cosA = Math.cos(beamAngle);
      const sinA = Math.sin(beamAngle);
      const pivotY = MODEL_DIMENSIONS.pivotHeightY;

      let bestHoleId: string | null = null;
      let bestDist = Infinity;

      for (let i = 0; i < BEAM_HOLES.length; i++) {
        const h = BEAM_HOLES[i];
        const localX = h.xModel;
        const localY = h.index === 0 ? 0 : -0.004;
        const hx = sX + localX * cosA - localY * sinA;
        const hy = pivotY + localX * sinA + localY * cosA;

        const dx = worldPt.x - hx;
        const dy = worldPt.y - hy;
        const dist = Math.hypot(dx, dy);

        if (dist < bestDist) {
          bestDist = dist;
          bestHoleId = h.id;
        }
      }

      if (bestHoleId && bestDist <= 0.068) {
        return { holeId: bestHoleId, dist: bestDist };
      }
      return null;
    }

    const onPointerDown = (e: PointerEvent) => {
      if (e.button !== 0 && e.pointerType === 'mouse') return;
      updatePointerNdc(e.clientX, e.clientY);
      raycaster.setFromCamera(pointerNdc, camera);

      const weightHits = raycaster.intersectObjects(interactiveWeightObjects, true);
      const boxHits = raycaster.intersectObjects(boxHitTargets, true);
      const standBeamHits = raycaster.intersectObjects(standBeamHitTargets, true);

      const wDist = weightHits.length > 0 ? weightHits[0].distance : Infinity;
      const bDist = boxHits.length > 0 ? boxHits[0].distance : Infinity;
      const sDist = standBeamHits.length > 0 ? standBeamHits[0].distance : Infinity;

      const minDist = Math.min(wDist, bDist, sDist);
      if (!Number.isFinite(minDist)) return;

      // Case 1: Clicked a Weight
      if (wDist === minDist && weightHits.length > 0) {
        const weightId = weightHits[0].object.userData?.weightId as string | undefined;
        if (weightId) {
          const weightObj = latestPropsRef.current.weights.find((w) => w.id === weightId);
          // If resting inside a CLOSED box, treat as clicking the closed box (toggle open or drag box)
          if (weightObj && !weightObj.isAttached && !latestPropsRef.current.isWeightBoxOpen) {
            e.stopPropagation();
            dragMode = 'box_pending';
            downClientX = e.clientX;
            downClientY = e.clientY;
            downWasLidOrLatch = true;
            controls.enabled = false;
            cameraTransitionRef.current.active = false;
            horizontalDragPlane.constant = -weightHits[0].point.y;
            if (raycaster.ray.intersectPlane(horizontalDragPlane, _rayPlaneIntersect)) {
              dragOffsetX = boxTargetX - _rayPlaneIntersect.x;
              dragOffsetZ = boxTargetZ - _rayPlaneIntersect.z;
            }
            try {
              renderer.domElement.setPointerCapture(e.pointerId);
            } catch {
              // ignore
            }
            return;
          }

          e.stopPropagation();
          dragMode = 'weight';
          draggingWeightId = weightId;
          hoverHintKind = 'none';
          controls.enabled = false;
          cameraTransitionRef.current.active = false;
          renderer.domElement.style.cursor = 'grabbing';

          verticalDragPlane.constant = -standCurZ;
          if (raycaster.ray.intersectPlane(verticalDragPlane, _rayPlaneIntersect)) {
            dragWorldPos.copy(_rayPlaneIntersect);
          }

          latestPropsRef.current.onSelectWeight(weightId);
          latestPropsRef.current.onDragStartWeight(weightId);
          try {
            renderer.domElement.setPointerCapture(e.pointerId);
          } catch {
            // ignore
          }
          return;
        }
      }

      // Case 2: Clicked the Weight Box (lid/latch can click-to-toggle or drag-to-move; body drags-to-move)
      if (bDist === minDist && boxHits.length > 0) {
        e.stopPropagation();
        const isLidOrLatch = Boolean(boxHits[0].object.userData?.isLidOrLatch);
        downClientX = e.clientX;
        downClientY = e.clientY;
        downWasLidOrLatch = isLidOrLatch || !latestPropsRef.current.isWeightBoxOpen;
        dragMode = downWasLidOrLatch ? 'box_pending' : 'box_move';
        hoverHintKind = 'none';
        controls.enabled = false;
        cameraTransitionRef.current.active = false;
        renderer.domElement.style.cursor = downWasLidOrLatch ? 'pointer' : 'grabbing';

        horizontalDragPlane.constant = -boxHits[0].point.y;
        if (raycaster.ray.intersectPlane(horizontalDragPlane, _rayPlaneIntersect)) {
          dragOffsetX = boxTargetX - _rayPlaneIntersect.x;
          dragOffsetZ = boxTargetZ - _rayPlaneIntersect.z;
        }
        try {
          renderer.domElement.setPointerCapture(e.pointerId);
        } catch {
          // ignore
        }
        return;
      }

      // Case 3: Clicked the Stand or Perforated Beam -> Drag whole Stand+Beam assembly on bench XZ!
      if (sDist === minDist && standBeamHits.length > 0) {
        e.stopPropagation();
        dragMode = 'stand_beam';
        hoverHintKind = 'none';
        controls.enabled = false;
        cameraTransitionRef.current.active = false;
        renderer.domElement.style.cursor = 'grabbing';

        horizontalDragPlane.constant = -standBeamHits[0].point.y;
        if (raycaster.ray.intersectPlane(horizontalDragPlane, _rayPlaneIntersect)) {
          dragOffsetX = standTargetX - _rayPlaneIntersect.x;
          dragOffsetZ = standTargetZ - _rayPlaneIntersect.z;
        }
        try {
          renderer.domElement.setPointerCapture(e.pointerId);
        } catch {
          // ignore
        }
      }
    };

    const onPointerMove = (e: PointerEvent) => {
      updatePointerNdc(e.clientX, e.clientY);

      if (dragMode === 'weight' && draggingWeightId) {
        raycaster.setFromCamera(pointerNdc, camera);
        verticalDragPlane.constant = -standCurZ;
        if (raycaster.ray.intersectPlane(verticalDragPlane, _rayPlaneIntersect)) {
          dragWorldPos.set(
            THREE.MathUtils.clamp(_rayPlaneIntersect.x, standCurX - 0.62, standCurX + 0.62),
            THREE.MathUtils.clamp(_rayPlaneIntersect.y, 0.06, 0.72),
            standCurZ + 0.015
          );
        }

        const candidate = findClosestHoleToPoint(dragWorldPos, currentBeamAngleRad, standCurX);
        dragCandidateHoleId = candidate ? candidate.holeId : null;
        return;
      }

      if (dragMode === 'box_pending') {
        const moveDist = Math.hypot(e.clientX - downClientX, e.clientY - downClientY);
        if (moveDist >= 6) {
          dragMode = 'box_move';
          renderer.domElement.style.cursor = 'grabbing';
        } else {
          return;
        }
      }

      if (dragMode === 'box_move') {
        raycaster.setFromCamera(pointerNdc, camera);
        if (raycaster.ray.intersectPlane(horizontalDragPlane, _rayPlaneIntersect)) {
          boxTargetX = THREE.MathUtils.clamp(_rayPlaneIntersect.x + dragOffsetX, -0.75, 0.75);
          boxTargetZ = THREE.MathUtils.clamp(_rayPlaneIntersect.z + dragOffsetZ, -0.45, 0.55);
        }
        return;
      }

      if (dragMode === 'stand_beam') {
        raycaster.setFromCamera(pointerNdc, camera);
        if (raycaster.ray.intersectPlane(horizontalDragPlane, _rayPlaneIntersect)) {
          standTargetX = THREE.MathUtils.clamp(_rayPlaneIntersect.x + dragOffsetX, -0.68, 0.68);
          standTargetZ = THREE.MathUtils.clamp(_rayPlaneIntersect.z + dragOffsetZ, -0.45, 0.42);
        }
        return;
      }

      // Throttled hover raycasting (~22 Hz)
      const now = performance.now();
      if (now - lastHoverRaycastTime < 45) return;
      lastHoverRaycastTime = now;

      raycaster.setFromCamera(pointerNdc, camera);
      const weightHits = raycaster.intersectObjects(interactiveWeightObjects, true);
      const boxHits = raycaster.intersectObjects(boxHitTargets, true);
      const standBeamHits = raycaster.intersectObjects(standBeamHitTargets, true);

      const wDist = weightHits.length > 0 ? weightHits[0].distance : Infinity;
      const bDist = boxHits.length > 0 ? boxHits[0].distance : Infinity;
      const sDist = standBeamHits.length > 0 ? standBeamHits[0].distance : Infinity;
      const minDist = Math.min(wDist, bDist, sDist);

      if (!Number.isFinite(minDist)) {
        hoverHintKind = 'none';
        renderer.domElement.style.cursor = 'default';
        return;
      }

      if (wDist === minDist && weightHits.length > 0) {
        const wId = weightHits[0].object.userData?.weightId as string | undefined;
        const wObj = latestPropsRef.current.weights.find((w) => w.id === wId);
        if (wObj && !wObj.isAttached && !latestPropsRef.current.isWeightBoxOpen) {
          hoverHintKind = 'box_lid';
          renderer.domElement.style.cursor = 'pointer';
        } else {
          hoverHintKind = 'none';
          renderer.domElement.style.cursor = 'grab';
        }
      } else if (bDist === minDist && boxHits.length > 0) {
        const isLidOrLatch = Boolean(boxHits[0].object.userData?.isLidOrLatch);
        hoverHintKind =
          isLidOrLatch || !latestPropsRef.current.isWeightBoxOpen ? 'box_lid' : 'box_body';
        renderer.domElement.style.cursor =
          hoverHintKind === 'box_lid' ? 'pointer' : 'move';
      } else if (sDist === minDist && standBeamHits.length > 0) {
        hoverHintKind = 'stand_beam';
        renderer.domElement.style.cursor = 'move';
      }
    };

    const onPointerUp = (e: PointerEvent) => {
      if (dragMode === 'none') return;

      const modeWas = dragMode;
      dragMode = 'none';
      controls.enabled = true;
      renderer.domElement.style.cursor = 'default';

      try {
        renderer.domElement.releasePointerCapture(e.pointerId);
      } catch {
        // ignore
      }

      if (modeWas === 'weight' && draggingWeightId) {
        const finishedWeightId = draggingWeightId;
        draggingWeightId = null;
        const candidateHole = dragCandidateHoleId;
        dragCandidateHoleId = null;

        if (candidateHole) {
          latestPropsRef.current.onDropWeightOnHole(finishedWeightId, candidateHole);
        } else {
          const wasOnBeam = latestPropsRef.current.weights.find(
            (w) => w.id === finishedWeightId
          )?.isAttached;
          latestPropsRef.current.onReturnWeightToTray(finishedWeightId, !wasOnBeam);
        }
      } else if (modeWas === 'box_pending') {
        latestPropsRef.current.onToggleWeightBox();
      }
    };

    const domElem = renderer.domElement;
    domElem.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);

    // 9. Physics & Kinematics State inside the 60 FPS Animation Loop
    let currentBeamAngleRad = 0;
    let currentBeamAngularVel = 0;
    let lastReportedAngleTime = 0;
    let boxOpenProgress = latestPropsRef.current.isWeightBoxOpen ? 1 : 0;

    // Rigid-lock state so weights inside the box or settled on holes never wobble during movement
    const settledInBox: boolean[] = latestPropsRef.current.weights.map((w) => !w.isAttached);
    const settledHoleKey: string[] = latestPropsRef.current.weights.map((w) =>
      w.isAttached && w.holeId ? `${w.holeId}:${w.stackIndex}` : ''
    );

    // DOM label caches to eliminate layout thrashing
    const holeVisCache = new Map<string, boolean>();
    const forceTextCache = ['', '', '', '', '', ''];
    const leverTextCache = ['', '', '', '', '', ''];
    let lastTorqueBadgeKey = '';
    let lastHoverTipText = '';
    let lastInteractTipKey = '';

    let frameCount = 0;
    let fpsAccumTime = 0;
    let frameId = 0;
    const clock = new THREE.Clock();

    function projectToScreen(worldVec: THREE.Vector3, w: number, h: number) {
      _projVec.copy(worldVec).project(camera);
      return {
        x: (_projVec.x * 0.5 + 0.5) * w,
        y: (-_projVec.y * 0.5 + 0.5) * h,
        visible: _projVec.z < 1.0,
      };
    }

    function afterDraw(cb: () => void) {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (state === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    }

    function tick() {
      const rawDt = clock.getDelta();
      const dt = Math.min(rawDt, 0.05);

      frameCount++;
      fpsAccumTime += rawDt;
      if (fpsAccumTime >= 0.45) {
        const measuredFps = Math.min(60, Math.round(frameCount / fpsAccumTime));
        latestPropsRef.current.onFpsUpdate(measuredFps);
        frameCount = 0;
        fpsAccumTime = 0;
      }

      // Check Reset Layout trigger
      if (resetLayoutFlagRef.current !== lastResetLayoutSeen) {
        lastResetLayoutSeen = resetLayoutFlagRef.current;
        standTargetX = 0;
        standTargetZ = 0;
        boxTargetX = WEIGHT_BOX_LAYOUT.centerX;
        boxTargetZ = WEIGHT_BOX_LAYOUT.centerZ;
      }

      const {
        weights: curWeights,
        physicsMode: curMode,
        isObserving: curObserving,
        isWeightBoxOpen: curBoxOpen,
        gravityMps2: curG,
        visualLayers: curLayers,
      } = latestPropsRef.current;

      // Update stand & box positions on the bench XZ plane (direct 1:1 while dragging, smooth damp on reset)
      if (dragMode === 'stand_beam') {
        standCurX = standTargetX;
        standCurZ = standTargetZ;
      } else {
        standCurX = THREE.MathUtils.damp(standCurX, standTargetX, 18, dt);
        standCurZ = THREE.MathUtils.damp(standCurZ, standTargetZ, 18, dt);
      }
      standGroup.position.set(standCurX, 0, standCurZ);
      beamGroup.position.set(standCurX, MODEL_DIMENSIONS.pivotHeightY, standCurZ);
      standShadowMesh.position.set(standCurX, 0.0015, standCurZ - 0.055);

      if (dragMode === 'box_move') {
        boxCurX = boxTargetX;
        boxCurZ = boxTargetZ;
      } else {
        boxCurX = THREE.MathUtils.damp(boxCurX, boxTargetX, 18, dt);
        boxCurZ = THREE.MathUtils.damp(boxCurZ, boxTargetZ, 18, dt);
      }
      boxGroup.position.set(boxCurX, 0, boxCurZ);
      boxShadowMesh.position.set(boxCurX, 0.0015, boxCurZ);

      // A. Compute physics & update beam rotation angle
      const summary: SystemPhysicsSummary = computeSystemPhysics(
        curWeights,
        curG,
        currentBeamAngleRad
      );

      if (!curObserving || draggingWeightId !== null) {
        currentBeamAngleRad = THREE.MathUtils.damp(currentBeamAngleRad, 0, 10, dt);
        currentBeamAngularVel = 0;
      } else if (curMode === 'learning_static') {
        const horizontalSummary = computeSystemPhysics(curWeights, curG, 0);
        const targetAngle = computeIllustrativeTargetAngle(
          horizontalSummary.netTorqueNm,
          true
        );
        currentBeamAngleRad = THREE.MathUtils.damp(
          currentBeamAngleRad,
          targetAngle,
          6.5,
          dt
        );
        currentBeamAngularVel = 0;
      } else {
        const restoringTorque =
          -ASSUMED_DEFAULTS.beamSelfRestoringStiffness * Math.sin(currentBeamAngleRad);
        const dampingTorque = -ASSUMED_DEFAULTS.pivotDampingCoeff * currentBeamAngularVel;
        const totalTorque = summary.netTorqueNm + restoringTorque + dampingTorque;
        const alpha = totalTorque / ASSUMED_DEFAULTS.beamMomentOfInertia;

        currentBeamAngularVel += alpha * dt;
        currentBeamAngleRad += currentBeamAngularVel * dt;

        const maxAngle = ASSUMED_DEFAULTS.maxTiltAngleRad;
        if (currentBeamAngleRad > maxAngle) {
          currentBeamAngleRad = maxAngle;
          currentBeamAngularVel *= -0.25;
        } else if (currentBeamAngleRad < -maxAngle) {
          currentBeamAngleRad = -maxAngle;
          currentBeamAngularVel *= -0.25;
        }
      }

      beamGroup.rotation.z = currentBeamAngleRad;

      // A2. Realistic Hinged Box & Front Clasp Kinematics
      const targetBoxProgress = curBoxOpen ? 1 : 0;
      boxOpenProgress = THREE.MathUtils.damp(boxOpenProgress, targetBoxProgress, 8, dt);
      const latchPhase = THREE.MathUtils.clamp(boxOpenProgress / 0.28, 0, 1);
      const lidPhase = THREE.MathUtils.clamp((boxOpenProgress - 0.12) / 0.88, 0, 1);
      latchPivot.rotation.x = -latchPhase * Math.PI * 0.44;
      lidPivot.rotation.x = lidPhase * WEIGHT_BOX_LAYOUT.openAngleRad;

      const nowMs = performance.now();
      if (nowMs - lastReportedAngleTime > 65) {
        lastReportedAngleTime = nowMs;
        latestPropsRef.current.onBeamAngleUpdate(currentBeamAngleRad);
      }

      // B. Update hole highlight rings
      holeHighlightRings.forEach((ringMesh, holeId) => {
        const mat = ringMesh.material as THREE.MeshBasicMaterial;
        if (draggingWeightId && dragCandidateHoleId === holeId) {
          mat.opacity = 0.95;
          ringMesh.scale.setScalar(1.35);
        } else if (draggingWeightId) {
          const h = HOLE_MAP.get(holeId);
          mat.opacity = h?.primaryLabel ? 0.45 : 0.2;
          ringMesh.scale.setScalar(1.0);
        } else if (mat.opacity !== 0) {
          mat.opacity = 0.0;
        }
      });

      // C. Position 6 Weight Meshes (dragged, hanging from movable beam, or inside movable 2x3 box)
      const cosA = Math.cos(currentBeamAngleRad);
      const sinA = Math.sin(currentBeamAngleRad);
      const pivotY = MODEL_DIMENSIONS.pivotHeightY;
      const boxDeltaX = boxCurX - WEIGHT_BOX_LAYOUT.centerX;
      const boxDeltaZ = boxCurZ - WEIGHT_BOX_LAYOUT.centerZ;

      for (let i = 0; i < curWeights.length; i++) {
        const w = curWeights[i];
        const mesh = weightMeshes.get(w.id);
        if (!mesh) continue;

        if (draggingWeightId === w.id) {
          settledInBox[i] = false;
          settledHoleKey[i] = '';
          if (dragCandidateHoleId) {
            const h = HOLE_MAP.get(dragCandidateHoleId);
            if (h) {
              const localX = h.xModel;
              const localY = h.index === 0 ? 0 : -0.004;
              const hx = standCurX + localX * cosA - localY * sinA;
              const hy = pivotY + localX * sinA + localY * cosA;
              mesh.position.x = THREE.MathUtils.damp(mesh.position.x, hx, 22, dt);
              mesh.position.y = THREE.MathUtils.damp(mesh.position.y, hy, 22, dt);
              mesh.position.z = THREE.MathUtils.damp(mesh.position.z, standCurZ, 22, dt);
            }
          } else {
            mesh.position.x = THREE.MathUtils.damp(mesh.position.x, dragWorldPos.x, 25, dt);
            mesh.position.y = THREE.MathUtils.damp(mesh.position.y, dragWorldPos.y, 25, dt);
            mesh.position.z = THREE.MathUtils.damp(mesh.position.z, dragWorldPos.z, 25, dt);
          }
          mesh.rotation.set(0, 0, 0);
        } else if (w.isAttached && w.holeId) {
          settledInBox[i] = false;
          const h = HOLE_MAP.get(w.holeId);
          if (h) {
            const localX = h.xModel;
            const localY = h.index === 0 ? 0 : -0.004;
            const hx = standCurX + localX * cosA - localY * sinA;
            const hy = pivotY + localX * sinA + localY * cosA - w.stackIndex * 0.078;
            const holeKey = `${w.holeId}:${w.stackIndex}`;

            if (settledHoleKey[i] === holeKey) {
              mesh.position.set(hx, hy, standCurZ);
            } else {
              mesh.position.x = THREE.MathUtils.damp(mesh.position.x, hx, 20, dt);
              mesh.position.y = THREE.MathUtils.damp(mesh.position.y, hy, 20, dt);
              mesh.position.z = THREE.MathUtils.damp(mesh.position.z, standCurZ, 20, dt);
              if (
                Math.hypot(mesh.position.x - hx, mesh.position.y - hy, mesh.position.z - standCurZ) <
                0.0015
              ) {
                settledHoleKey[i] = holeKey;
                mesh.position.set(hx, hy, standCurZ);
              }
            }
            mesh.rotation.set(0, 0, 0);
          }
        } else {
          settledHoleKey[i] = '';
          const slot =
            WEIGHT_BOX_LAYOUT.slotCoords[i] || WEIGHT_BOX_LAYOUT.slotCoords[0];
          const targetSlotX = slot.x + boxDeltaX;
          const targetSlotY = WEIGHT_BOX_LAYOUT.weightRestPivotY;
          const targetSlotZ = slot.z + boxDeltaZ;

          if (settledInBox[i]) {
            mesh.position.set(targetSlotX, targetSlotY, targetSlotZ);
          } else {
            mesh.position.x = THREE.MathUtils.damp(mesh.position.x, targetSlotX, 20, dt);
            mesh.position.y = THREE.MathUtils.damp(mesh.position.y, targetSlotY, 18, dt);
            mesh.position.z = THREE.MathUtils.damp(mesh.position.z, targetSlotZ, 20, dt);
            if (
              Math.hypot(
                mesh.position.x - targetSlotX,
                mesh.position.y - targetSlotY,
                mesh.position.z - targetSlotZ
              ) < 0.0015
            ) {
              settledInBox[i] = true;
              mesh.position.set(targetSlotX, targetSlotY, targetSlotZ);
            }
          }
          mesh.rotation.set(0, 0, 0);
        }
      }

      // D. Update 3D Vector Overlays (following standCurX, standCurZ)
      vectorPool.update(
        curWeights,
        summary,
        curLayers,
        currentBeamAngleRad,
        standCurX,
        standCurZ
      );

      // E. Smooth Camera Preset Transitions
      if (cameraTransitionRef.current.active) {
        const { goalPos, goalTarget } = cameraTransitionRef.current;
        camera.position.x = THREE.MathUtils.damp(camera.position.x, goalPos.x, 6, dt);
        camera.position.y = THREE.MathUtils.damp(camera.position.y, goalPos.y, 6, dt);
        camera.position.z = THREE.MathUtils.damp(camera.position.z, goalPos.z, 6, dt);

        controls.target.x = THREE.MathUtils.damp(controls.target.x, goalTarget.x, 6, dt);
        controls.target.y = THREE.MathUtils.damp(controls.target.y, goalTarget.y, 6, dt);
        controls.target.z = THREE.MathUtils.damp(controls.target.z, goalTarget.z, 6, dt);

        if (
          camera.position.distanceToSquared(goalPos) < 0.0001 &&
          controls.target.distanceToSquared(goalTarget) < 0.0001
        ) {
          cameraTransitionRef.current.active = false;
        }
      }

      controls.update();
      renderer.render(scene, camera);

      // F. Update Projected 2D DOM Overlays (Zero layout thrashing)
      const cw = renderer.domElement.clientWidth || 1;
      const ch = renderer.domElement.clientHeight || 1;

      BEAM_HOLES.forEach((h) => {
        const el = holeLabelRefs.current.get(h.id);
        if (!el) return;

        const shouldShow =
          Boolean(h.primaryLabel) ||
          curLayers.showAllHoleMarkers ||
          draggingWeightId !== null;

        if (!shouldShow) {
          if (holeVisCache.get(h.id) !== false) {
            holeVisCache.set(h.id, false);
            el.style.opacity = '0';
          }
          return;
        }

        const localX = h.xModel;
        const localY = 0.032;
        _holeWorldPos.set(
          standCurX + localX * cosA - localY * sinA,
          pivotY + localX * sinA + localY * cosA,
          standCurZ + 0.015
        );
        const scr = projectToScreen(_holeWorldPos, cw, ch);
        if (scr.visible) {
          if (holeVisCache.get(h.id) !== true) {
            holeVisCache.set(h.id, true);
            el.style.opacity = '1';
          }
          el.style.transform = `translate3d(${scr.x.toFixed(1)}px, ${scr.y.toFixed(1)}px, 0) translate(-50%, -100%)`;
        } else if (holeVisCache.get(h.id) !== false) {
          holeVisCache.set(h.id, false);
          el.style.opacity = '0';
        }
      });

      for (let i = 0; i < 6; i++) {
        const w = curWeights[i];
        const fEl = forceLabelRefs.current[i];
        const dEl = leverLabelRefs.current[i];

        if (!w || !w.isAttached || !w.holeId) {
          if (fEl && forceTextCache[i] !== '') {
            forceTextCache[i] = '';
            fEl.style.opacity = '0';
          }
          if (dEl && leverTextCache[i] !== '') {
            leverTextCache[i] = '';
            dEl.style.opacity = '0';
          }
          continue;
        }

        const h = HOLE_MAP.get(w.holeId);
        if (!h) continue;

        const localX = h.xModel;
        const localY = h.index === 0 ? 0 : -0.004;
        const relX = localX * cosA - localY * sinA;
        const hx = standCurX + relX;
        const hy = pivotY + localX * sinA + localY * cosA;
        const weightCenterY = hy - 0.052 - w.stackIndex * 0.078;

        if (fEl) {
          if (curLayers.showForceVectors) {
            const forceN = w.massKg * curG;
            const arrowTipY = weightCenterY - THREE.MathUtils.clamp(0.06 + forceN * 0.055, 0.07, 0.22) - 0.02;
            _holeWorldPos.set(hx, arrowTipY, standCurZ + 0.032);
            const scr = projectToScreen(_holeWorldPos, cw, ch);
            const txt = `P = ${forceN.toFixed(2)} N`;
            if (forceTextCache[i] !== (scr.visible ? txt : 'hidden')) {
              forceTextCache[i] = scr.visible ? txt : 'hidden';
              fEl.style.opacity = scr.visible ? '1' : '0';
              if (scr.visible) fEl.textContent = txt;
            }
            if (scr.visible) {
              fEl.style.transform = `translate3d(${scr.x.toFixed(1)}px, ${scr.y.toFixed(1)}px, 0) translate(-50%, 0%)`;
            }
          } else if (forceTextCache[i] !== '') {
            forceTextCache[i] = '';
            fEl.style.opacity = '0';
          }
        }

        if (dEl) {
          if (curLayers.showLeverArms && w.stackIndex === 0) {
            const dMeters = Math.abs(h.xFromPivotMeters * cosA);
            _holeWorldPos.set(standCurX + relX / 2, pivotY + 0.018, standCurZ + 0.032);
            const scr = projectToScreen(_holeWorldPos, cw, ch);
            const txt =
              h.index === 0 ? 'd = 0.00 m (Tại trục O)' : `d = ${dMeters.toFixed(3)} m`;
            if (leverTextCache[i] !== (scr.visible ? txt : 'hidden')) {
              leverTextCache[i] = scr.visible ? txt : 'hidden';
              dEl.style.opacity = scr.visible ? '1' : '0';
              if (scr.visible) dEl.textContent = txt;
            }
            if (scr.visible) {
              dEl.style.transform = `translate3d(${scr.x.toFixed(1)}px, ${scr.y.toFixed(1)}px, 0) translate(-50%, -100%)`;
            }
          } else if (leverTextCache[i] !== '') {
            leverTextCache[i] = '';
            dEl.style.opacity = '0';
          }
        }
      }

      if (torqueBadgeRef.current) {
        if (curLayers.showTorqueArcs && summary.calculations.length > 0) {
          _holeWorldPos.set(standCurX, pivotY + 0.115, standCurZ + 0.035);
          const scr = projectToScreen(_holeWorldPos, cw, ch);
          const badgeText = summary.isBalanced
            ? 'Στ = 0.000 N·m · Cân bằng (Không quay)'
            : summary.overallDirection === 'CCW'
            ? `↺ M = +${summary.netTorqueNm.toFixed(3)} N·m (Ngược chiều KĐH)`
            : `↻ M = ${summary.netTorqueNm.toFixed(3)} N·m (Thuận chiều KĐH)`;
          const badgeKey = `${scr.visible}|${summary.overallDirection}|${badgeText}`;
          if (lastTorqueBadgeKey !== badgeKey) {
            lastTorqueBadgeKey = badgeKey;
            torqueBadgeRef.current.style.opacity = scr.visible ? '1' : '0';
            if (scr.visible) {
              torqueBadgeRef.current.textContent = badgeText;
              torqueBadgeRef.current.className = summary.isBalanced
                ? 'pointer-events-none absolute top-0 left-0 px-2.5 py-1 rounded text-xs font-mono font-semibold bg-slate-900/90 text-sky-300 border border-sky-500/40 whitespace-nowrap'
                : summary.overallDirection === 'CCW'
                ? 'pointer-events-none absolute top-0 left-0 px-2.5 py-1 rounded text-xs font-mono font-semibold bg-slate-900/90 text-emerald-300 border border-emerald-500/40 whitespace-nowrap'
                : 'pointer-events-none absolute top-0 left-0 px-2.5 py-1 rounded text-xs font-mono font-semibold bg-slate-900/90 text-amber-300 border border-amber-500/40 whitespace-nowrap';
            }
          }
          if (scr.visible) {
            torqueBadgeRef.current.style.transform = `translate3d(${scr.x.toFixed(1)}px, ${scr.y.toFixed(1)}px, 0) translate(-50%, -100%)`;
          }
        } else if (lastTorqueBadgeKey !== '') {
          lastTorqueBadgeKey = '';
          torqueBadgeRef.current.style.opacity = '0';
        }
      }

      if (hoverHoleTipRef.current) {
        if (draggingWeightId && dragCandidateHoleId) {
          const h = HOLE_MAP.get(dragCandidateHoleId);
          if (h) {
            const localX = h.xModel;
            _holeWorldPos.set(
              standCurX + localX * cosA,
              pivotY + localX * sinA + 0.068,
              standCurZ + 0.035
            );
            const scr = projectToScreen(_holeWorldPos, cw, ch);
            const txt = `Thả vào lỗ ${h.displayName} · |x| = ${Math.abs(h.xFromPivotMeters).toFixed(2)} m`;
            if (lastHoverTipText !== (scr.visible ? txt : 'hidden')) {
              lastHoverTipText = scr.visible ? txt : 'hidden';
              hoverHoleTipRef.current.style.opacity = scr.visible ? '1' : '0';
              if (scr.visible) hoverHoleTipRef.current.textContent = txt;
            }
            if (scr.visible) {
              hoverHoleTipRef.current.style.transform = `translate3d(${scr.x.toFixed(1)}px, ${scr.y.toFixed(1)}px, 0) translate(-50%, -100%)`;
            }
          }
        } else if (lastHoverTipText !== '') {
          lastHoverTipText = '';
          hoverHoleTipRef.current.style.opacity = '0';
        }
      }

      if (hoverInteractTipRef.current) {
        if (dragMode === 'none' && hoverHintKind !== 'none') {
          let tipText = '';
          if (hoverHintKind === 'box_lid') {
            _holeWorldPos.set(boxCurX, curBoxOpen ? 0.19 : 0.12, boxCurZ);
            tipText = curBoxOpen
              ? 'Nhấp để đóng nắp · Kéo để di chuyển hộp'
              : 'Nhấp để mở hộp · Kéo để di chuyển hộp';
          } else if (hoverHintKind === 'box_body') {
            _holeWorldPos.set(boxCurX, 0.10, boxCurZ);
            tipText = 'Kéo để di chuyển hộp quả nặng';
          } else if (hoverHintKind === 'stand_beam') {
            _holeWorldPos.set(standCurX, pivotY + 0.08, standCurZ);
            tipText = 'Kéo để di chuyển thanh & giá đỡ';
          }
          const scr = projectToScreen(_holeWorldPos, cw, ch);
          const key = `${scr.visible}|${tipText}`;
          if (lastInteractTipKey !== key) {
            lastInteractTipKey = key;
            hoverInteractTipRef.current.style.opacity = scr.visible ? '1' : '0';
            if (scr.visible) hoverInteractTipRef.current.textContent = tipText;
          }
          if (scr.visible) {
            hoverInteractTipRef.current.style.transform = `translate3d(${scr.x.toFixed(1)}px, ${scr.y.toFixed(1)}px, 0) translate(-50%, -100%)`;
          }
        } else if (lastInteractTipKey !== '') {
          lastInteractTipKey = '';
          hoverInteractTipRef.current.style.opacity = '0';
        }
      }

      if (isSoftwareGl) {
        afterDraw(tick);
      } else {
        frameId = requestAnimationFrame(tick);
      }
    }

    frameId = requestAnimationFrame(tick);

    const onResize = () => {
      if (!container) return;
      const w = container.clientWidth;
      const h = container.clientHeight;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    window.addEventListener('resize', onResize);

    return () => {
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      window.removeEventListener('resize', onResize);
      domElem.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      controls.removeEventListener('start', onControlsStart);
      controls.dispose();
      renderer.dispose();
      if (renderer.domElement && renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, []);

  return (
    <div className="relative w-full h-full overflow-hidden select-none">
      {/* Isolated WebGL Canvas Mount Container */}
      <div ref={canvasMountRef} className="w-full h-full" />

      {/* Semantic Projected 3D Labels Overlay (Zero GC / Zero Layout Thrash) */}
      <div className="pointer-events-none absolute inset-0 overflow-hidden z-10">
        {BEAM_HOLES.map((hole) => {
          const isPrimary = Boolean(hole.primaryLabel);
          return (
            <div
              key={hole.id}
              ref={(el) => {
                if (el) holeLabelRefs.current.set(hole.id, el);
                else holeLabelRefs.current.delete(hole.id);
              }}
              style={{ opacity: 0 }}
              className={
                isPrimary
                  ? `absolute top-0 left-0 px-2 py-0.5 rounded font-sans text-xs font-bold tracking-tight border shadow-sm whitespace-nowrap ${
                      hole.primaryLabel === 'O'
                        ? 'bg-amber-500/95 text-slate-950 border-amber-300'
                        : hole.primaryLabel === 'C'
                        ? 'bg-sky-500/95 text-slate-950 border-sky-300'
                        : 'bg-slate-100/95 text-slate-950 border-white'
                    }`
                  : 'absolute top-0 left-0 px-1.5 py-0.5 rounded font-mono text-[10px] font-medium bg-slate-900/80 text-slate-300 border border-slate-700 whitespace-nowrap'
              }
            >
              {hole.primaryLabel ? hole.primaryLabel : hole.id}
            </div>
          );
        })}

        {/* 6 Force Vector Labels (P = mg) */}
        {[0, 1, 2, 3, 4, 5].map((idx) => (
          <div
            key={`force-lbl-${idx}`}
            ref={(el) => {
              forceLabelRefs.current[idx] = el;
            }}
            style={{ opacity: 0 }}
            className="absolute top-0 left-0 px-2 py-0.5 rounded text-[11px] font-mono font-semibold bg-rose-950/90 text-rose-200 border border-rose-500/50 whitespace-nowrap"
          />
        ))}

        {/* 6 Lever Arm Labels (d) */}
        {[0, 1, 2, 3, 4, 5].map((idx) => (
          <div
            key={`lever-lbl-${idx}`}
            ref={(el) => {
              leverLabelRefs.current[idx] = el;
            }}
            style={{ opacity: 0 }}
            className="absolute top-0 left-0 px-2 py-0.5 rounded text-[11px] font-mono font-semibold bg-sky-950/90 text-sky-200 border border-sky-500/50 whitespace-nowrap"
          />
        ))}

        {/* Net Torque Curved Arrow Label around O */}
        <div
          ref={torqueBadgeRef}
          style={{ opacity: 0 }}
          className="absolute top-0 left-0"
        />

        {/* Dragging Snap Hole Tooltip */}
        <div
          ref={hoverHoleTipRef}
          style={{ opacity: 0 }}
          className="absolute top-0 left-0 px-2.5 py-1 rounded text-xs font-mono font-semibold bg-emerald-950/95 text-emerald-200 border border-emerald-400/60 shadow-lg whitespace-nowrap"
        />

        {/* Interactive Stand / Beam / Box Hover Tooltip */}
        <div
          ref={hoverInteractTipRef}
          style={{ opacity: 0 }}
          className="absolute top-0 left-0 px-2.5 py-1 rounded text-xs font-sans font-semibold bg-amber-950/95 text-amber-200 border border-amber-400/60 shadow-lg whitespace-nowrap"
        />
      </div>
    </div>
  );
};

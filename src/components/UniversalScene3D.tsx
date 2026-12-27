import { useEffect, useRef, useState } from 'react';
import { Flame } from 'lucide-react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import type {
  ChangeType,
  MapLabelSpec,
  MapLabelStyle,
  MapLayoutMode,
  MapViewMode,
  MaterialKind,
  PartAnimKind,
  PartSpec,
  StepSpec,
  TopicSpec,
} from '../types/topic';
import {
  applySmartColorFallback,
  buildFloatingMapItems,
  CHANGE_TYPE_META,
  clampShipToOpenWater,
  computeDualMapLayout,
  extractLandAndWaterZones,
  formatInputSummaryLine,
  inferSmartAnim,
  inferStepChangeType,
  isPartVisibleInMapView,
  isPointOnLandFootprint,
  isStepVisibleInMapView,
  measureMapFootprint,
  normalizeHexColor,
  resolveLabelCollisions,
  resolvePartMaterialVisual,
  type LabelBox,
} from '../utils/topicHelpers';
import {
  createContactShadowTexture,
  createGroundTexture,
  createMaterialTexture,
  createParametricGeometry,
  createPartGeometry,
  detectSoftwareGl,
} from '../utils/threeMaterials';
import {
  buildAmbientLifeForStage,
  buildMapPathsGroup,
  computeMapSurfaceHeights,
  create3DScaleBar,
  createCompassRose,
  createTimeArrow,
  type AmbientActor,
  type DisposableBag,
} from '../utils/mapProps';
import { createDetailedProp, createPropTextureCache } from '../utils/proceduralProps';
import { buildKineticActionRig, type KineticActionRig } from '../utils/kineticActions';
import { buildInputDispensers, type InputDispenserRig } from '../utils/inputDispensers';
import {
  computeFloorTextLayout,
  createFloorTextMesh,
  resolveFloorLabelOverlaps,
} from '../utils/floorText';

interface UniversalScene3DProps {
  topic: TopicSpec;
  activeStepIndex: number | null; // null = overview
  mapView: MapViewMode;
  mapLabelStyle?: MapLabelStyle;
  mapLayout?: MapLayoutMode;
  showMapDiff?: boolean;
  isPlaying: boolean;
  focusTrigger: number;
  xrayMode?: boolean;
  showLabels?: boolean;
  showInputs?: boolean;
  motionEnabled?: boolean;
  cancelCameraTrigger?: number;
  onUserInteract?: () => void;
  onCanvasReady?: (canvas: HTMLCanvasElement | null) => void;
  onSelectStep: (stepIndex: number) => void;
}

interface AnimatedEntry {
  mesh: THREE.Object3D;
  mat: THREE.MeshStandardMaterial | THREE.MeshPhysicalMaterial | null;
  geoKind: PartSpec['geo'];
  kind: Exclude<PartAnimKind, 'none'>;
  stepIndex: number;
  basePos: THREE.Vector3;
  baseRot: THREE.Euler;
  baseScale: THREE.Vector3;
  baseEmissiveIntensity: number;
  phase: number;
}

interface XrayTarget {
  mat: THREE.MeshStandardMaterial | THREE.MeshPhysicalMaterial;
  origOpacity: number;
  origTransparent: boolean;
  origDepthWrite: boolean;
}

interface FlowParticleEntry {
  mesh: THREE.Mesh;
  mat: THREE.MeshStandardMaterial;
  curve: THREE.QuadraticBezierCurve3;
  offset: number;
  speed: number;
  fromStepIndex: number;
  toStepIndex: number;
  baseScale: number;
}

interface StepNodeRef {
  step: StepSpec;
  index: number;
  group: THREE.Group;
  worldOffsetX: number;
  worldOffsetZ: number;
  safeBadgeHeight: number;
  maxBadgeLimit: number;
  hasPartAnim: boolean;
  baseY: number;
}

interface FloorLabelEntry {
  mesh: THREE.Mesh;
  stepIndex: number;
  resolvedScale: number;
  baseScale: number;
}

interface FloatingMapNodeRef {
  key: string;
  worldPos: THREE.Vector3;
}

interface ActionRigEntry {
  rig: KineticActionRig;
  stepIndex: number;
}

interface DispenserEntry {
  rig: InputDispenserRig;
  stepIndex: number;
  stepId: number;
  inputIndex: number;
}

interface ConditionAnchorEntry {
  stepIndex: number;
  stepId: number;
  group: THREE.Group;
  anchorLocal: THREE.Vector3;
}

interface YearBannerRef {
  el: HTMLDivElement | null;
  anchor: THREE.Vector3;
}

const _proj = new THREE.Vector3();
const _worldPos = new THREE.Vector3();
const _targetPos = new THREE.Vector3();
const _targetLook = new THREE.Vector3();
const _flowPt = new THREE.Vector3();
const _raycaster = new THREE.Raycaster();
const _rayMouse = new THREE.Vector2();

function clampBadgeHeight(raw: number, maxLimit = 3.8): number {
  if (!Number.isFinite(raw)) return 2.0;
  return Math.min(maxLimit, Math.max(1.4, raw));
}

function safeThreeColor(raw: unknown, fallback = '#c7bfb3'): THREE.Color {
  const normalized = normalizeHexColor(raw, fallback);
  try {
    return new THREE.Color(normalized);
  } catch {
    return new THREE.Color(fallback);
  }
}

export function UniversalScene3D({
  topic,
  activeStepIndex,
  mapView,
  mapLabelStyle = 'floor',
  mapLayout,
  showMapDiff = true,
  isPlaying,
  focusTrigger,
  xrayMode = false,
  showLabels = true,
  showInputs = false,
  motionEnabled = true,
  cancelCameraTrigger = 0,
  onUserInteract,
  onCanvasReady,
  onSelectStep,
}: UniversalScene3DProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const labelsRef = useRef<Record<number, HTMLDivElement | null>>({});
  const floatingMapLabelRefs = useRef<Record<string, HTMLDivElement | null>>({});
  const inputCalloutRefs = useRef<Record<string, HTMLDivElement | null>>({});
  const leftYearRef = useRef<HTMLDivElement | null>(null);
  const rightYearRef = useRef<HTMLDivElement | null>(null);
  const showLabelsRef = useRef<boolean>(showLabels);
  const showInputsRef = useRef<boolean>(showInputs);
  const mapLabelStyleRef = useRef<MapLabelStyle>(mapLabelStyle);
  showLabelsRef.current = showLabels;
  showInputsRef.current = showInputs;
  mapLabelStyleRef.current = mapLabelStyle;
  const [contextLost, setContextLost] = useState(false);

  const propsRef = useRef({
    topic,
    activeStepIndex,
    mapView,
    mapLabelStyle,
    mapLayout,
    showMapDiff,
    isPlaying,
    xrayMode,
    showLabels,
    showInputs,
    motionEnabled,
    onUserInteract,
    onSelectStep,
    onCanvasReady,
  });
  propsRef.current = {
    topic,
    activeStepIndex,
    mapView,
    mapLabelStyle,
    mapLayout,
    showMapDiff,
    isPlaying,
    xrayMode,
    showLabels,
    showInputs,
    motionEnabled,
    onUserInteract,
    onSelectStep,
    onCanvasReady,
  };

  const isCameraAnimatingRef = useRef(false);

  const engineRef = useRef<{
    rebuildScene: (
      nextTopic: TopicSpec,
      nextMapView: MapViewMode,
      nextMapLayout?: MapLayoutMode,
      nextShowMapDiff?: boolean,
    ) => void;
    flyToStep: (idx: number | null) => void;
    requestRender: () => void;
    updateActiveRing: (idx: number | null) => void;
    applyXray: (enabled: boolean) => void;
    setLabelsVisible: (visible: boolean) => void;
    cancelCamera: () => void;
  } | null>(null);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const isSoftwareGl = detectSoftwareGl();

    const scene = new THREE.Scene();
    scene.background = safeThreeColor(topic.theme.sky, '#eeece6');
    scene.fog = new THREE.FogExp2(safeThreeColor(topic.theme.sky, '#eeece6').getHex(), 0.0068);

    const width = Math.max(container.clientWidth, 320);
    const height = Math.max(container.clientHeight, 320);

    const camera = new THREE.PerspectiveCamera(42, width / height, 0.1, 180);
    camera.position.set(0, 8.2, 20.0);

    const renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl,
      powerPreference: 'high-performance',
      preserveDrawingBuffer: true,
    });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.setSize(width, height);
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.domElement.style.position = 'relative';
    renderer.domElement.style.zIndex = '1';
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    renderer.domElement.setAttribute('data-testid', 'ielts-3d-canvas');

    container.appendChild(renderer.domElement);
    propsRef.current.onCanvasReady?.(renderer.domElement);

    const handleLost = (e: Event) => {
      e.preventDefault();
      setContextLost(true);
    };
    const handleRestored = () => {
      setContextLost(false);
    };
    renderer.domElement.addEventListener('webglcontextlost', handleLost);
    renderer.domElement.addEventListener('webglcontextrestored', handleRestored);

    // Studio Environment Reflection (RoomEnvironment)
    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    const envTex = pmremGenerator.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = envTex;
    pmremGenerator.dispose();

    // Warm/cool 3-point lighting rig
    const hemiLight = new THREE.HemisphereLight(0xeef5fc, 0xb8aa96, 0.9);
    hemiLight.position.set(0, 28, 0);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight(0xfff3de, 1.55);
    keyLight.position.set(14, 22, 16);
    if (!isSoftwareGl) {
      keyLight.castShadow = true;
      keyLight.shadow.mapSize.set(1024, 1024);
      keyLight.shadow.camera.near = 2;
      keyLight.shadow.camera.far = 80;
      const d = 24;
      keyLight.shadow.camera.left = -d;
      keyLight.shadow.camera.right = d;
      keyLight.shadow.camera.top = d;
      keyLight.shadow.camera.bottom = -d;
      keyLight.shadow.bias = -0.0005;
      keyLight.shadow.normalBias = 0.02;
    }
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0xc8dcf2, 0.56);
    rimLight.position.set(-16, 12, -14);
    scene.add(rimLight);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.08;
    controls.maxPolarAngle = Math.PI / 2 - 0.05;
    controls.minDistance = 4.2;
    controls.maxDistance = 72;
    controls.target.set(0, 0.9, 0);
    controls.update();

    const worldGroup = new THREE.Group();
    scene.add(worldGroup);

    const innerRingGeo = new THREE.RingGeometry(1.58, 1.72, 48).rotateX(-Math.PI / 2);
    const innerRingMat = new THREE.MeshBasicMaterial({
      color: 0xd9481f,
      transparent: true,
      opacity: 0.85,
      depthWrite: false,
      side: THREE.DoubleSide,
    });

    const outerGlowGeo = new THREE.RingGeometry(1.86, 2.08, 48).rotateX(-Math.PI / 2);
    const outerGlowMat = new THREE.MeshBasicMaterial({
      color: 0xf97316,
      transparent: true,
      opacity: 0.24,
      depthWrite: false,
      side: THREE.DoubleSide,
    });

    const tickGeo = new THREE.BoxGeometry(0.45, 0.04, 0.12);
    const tickMat = new THREE.MeshBasicMaterial({
      color: 0xffedd5,
      transparent: true,
      opacity: 0.95,
      depthWrite: false,
    });
    const buildActiveRing = () => {
      const grp = new THREE.Group();
      grp.position.y = 0.06;
      grp.visible = false;
      const inner = new THREE.Mesh(innerRingGeo, innerRingMat);
      grp.add(inner);
      const outer = new THREE.Mesh(outerGlowGeo, outerGlowMat);
      grp.add(outer);
      for (let i = 0; i < 4; i++) {
        const ang = (i * Math.PI) / 2;
        const tick = new THREE.Mesh(tickGeo, tickMat);
        tick.position.set(Math.cos(ang) * 1.98, 0.02, Math.sin(ang) * 1.98);
        tick.rotation.y = -ang + Math.PI / 2;
        grp.add(tick);
      }
      return { grp, outer };
    };

    const ring1 = buildActiveRing();
    const activeRingGroup = ring1.grp;
    const outerGlowMesh = ring1.outer;
    scene.add(activeRingGroup);

    // Second ring for Sync Spot Highlight across both Before & After boards in dual-map mode
    const ring2 = buildActiveRing();
    const activeRingGroup2 = ring2.grp;
    const outerGlowMesh2 = ring2.outer;
    scene.add(activeRingGroup2);

    const contactShadowTex = createContactShadowTexture();
    const shadowPlaneGeo = new THREE.CircleGeometry(1.98, 28).rotateX(-Math.PI / 2);
    const shadowPlaneMat = new THREE.MeshBasicMaterial({
      map: contactShadowTex,
      transparent: true,
      depthWrite: false,
      opacity: 0.52,
    });

    const particleSphereGeo = new THREE.SphereGeometry(0.105, 14, 12);

    // Shared primitive geometry cache
    const geoCache = new Map<string, THREE.BufferGeometry>();
    const getGeo = (kind: PartSpec['geo']) => {
      if (!geoCache.has(kind)) {
        geoCache.set(kind, createPartGeometry(kind));
      }
      return geoCache.get(kind)!;
    };

    // Shared procedural material texture cache (disposed on unmount)
    const maxAniso = renderer.capabilities.getMaxAnisotropy();
    const matTexCache = new Map<MaterialKind, THREE.CanvasTexture | null>();
    const getMatTex = (material?: MaterialKind) => {
      if (!material) return null;
      if (!matTexCache.has(material)) {
        matTexCache.set(material, createMaterialTexture(material, maxAniso));
      }
      return matTexCache.get(material) ?? null;
    };

    // Shared sleek station plinth assets for non-map modes
    const stationPlinthGeo = new THREE.CylinderGeometry(1.56, 1.66, 0.1, 32);
    const stationPlinthMat = new THREE.MeshStandardMaterial({
      color: 0xe6dfd3,
      roughness: 0.78,
      metalness: 0.04,
      map: getMatTex('ceramic_stone'),
    });
    const stationRimGeo = new THREE.TorusGeometry(1.57, 0.028, 8, 40).rotateX(Math.PI / 2);
    const stationRimMat = new THREE.MeshStandardMaterial({
      color: 0xc5b8a4,
      roughness: 0.55,
      metalness: 0.25,
    });
    const detailPedestalGeo = new THREE.CylinderGeometry(0.68, 0.74, 0.12, 28);
    const detailRimGeo = new THREE.TorusGeometry(0.69, 0.032, 8, 32).rotateX(Math.PI / 2);
    const detailRimMat = new THREE.MeshStandardMaterial({
      color: 0xb87333,
      roughness: 0.32,
      metalness: 0.65,
    });

    const propTexCache = createPropTextureCache(maxAniso);

    // Unified per-rebuild disposal bag to guarantee zero WebGL memory leaks on topic/map switching
    const disposableBag: DisposableBag = { geos: [], mats: [], texs: [] };
    let stepNodes: StepNodeRef[] = [];
    let floorLabelGroups: THREE.Group[] = [];
    let floorLabelEntries: FloorLabelEntry[] = [];
    let floatingMapNodes: FloatingMapNodeRef[] = [];
    let interactiveMapTargets: THREE.Object3D[] = [];
    let mapFloorHighlightPads: Array<{ mat: THREE.MeshBasicMaterial; stepIndex: number }> = [];
    let dualOffsets: {
      beforeOffset: [number, number];
      afterOffset: [number, number];
      layout: MapLayoutMode;
      mapW: number;
      mapD: number;
    } | null = null;
    let animatedParts: AnimatedEntry[] = [];
    let actionRigEntries: ActionRigEntry[] = [];
    let dispenserEntries: DispenserEntry[] = [];
    let conditionAnchors: ConditionAnchorEntry[] = [];
    let wheelEntries: Array<{ wheel: THREE.Object3D; stepIndex: number; phase: number }> = [];
    let flowParticles: FlowParticleEntry[] = [];
    let ambientActors: AmbientActor[] = [];
    let xrayTargets: XrayTarget[] = [];
    let timeArrowUpdater: ((elapsed: number) => void) | null = null;
    let yearBanners: YearBannerRef[] = [];
    let autoFitBounds: { center: THREE.Vector3; size: THREE.Vector3 } | null = null;

    let lastTime = performance.now();
    let elapsed = 0;
    let frameId = 0;
    let disposed = false;

    function clearWorld() {
      while (worldGroup.children.length > 0) {
        worldGroup.remove(worldGroup.children[0]);
      }
      disposableBag.mats.forEach((m) => m.dispose());
      disposableBag.mats.length = 0;
      disposableBag.texs.forEach((t) => t.dispose());
      disposableBag.texs.length = 0;
      disposableBag.geos.forEach((g) => g.dispose());
      disposableBag.geos.length = 0;
      stepNodes = [];
      floorLabelGroups = [];
      floorLabelEntries = [];
      floatingMapNodes = [];
      interactiveMapTargets = [];
      mapFloorHighlightPads = [];
      dualOffsets = null;
      animatedParts = [];
      actionRigEntries = [];
      dispenserEntries = [];
      conditionAnchors = [];
      wheelEntries = [];
      flowParticles = [];
      ambientActors = [];
      xrayTargets = [];
      timeArrowUpdater = null;
      yearBanners = [];
    }

    function applyXray(enabled: boolean) {
      for (let i = 0; i < xrayTargets.length; i++) {
        const entry = xrayTargets[i];
        if (enabled) {
          entry.mat.transparent = true;
          entry.mat.opacity = 0.35;
          entry.mat.depthWrite = false;
        } else {
          entry.mat.transparent = entry.origTransparent;
          entry.mat.opacity = entry.origOpacity;
          entry.mat.depthWrite = entry.origDepthWrite;
        }
        entry.mat.needsUpdate = true;
      }
    }

    function isXrayShellPart(part: PartSpec): boolean {
      if (part.geo === 'glass_container' || part.geo === 'steam_puff' || part.geo === 'droplet') return false;
      if (part.layer === 'shell') return true;
      if (part.layer === 'inner' || part.layer === 'detail') return false;
      const isEnclosureGeo =
        part.geo === 'box' || part.geo === 'rounded_box' || part.geo === 'cylinder' || part.geo === 'dome';
      const vol = Math.abs(part.s[0] * part.s[1] * part.s[2]);
      return isEnclosureGeo && vol >= 0.85 && Math.abs(part.s[1]) >= 0.35 && part.p[1] > 0.25;
    }

    function addPartToGroup(
      group: THREE.Group,
      part: PartSpec,
      idx: number,
      stepIndex: number,
      allowXray = true,
    ): boolean {
      // Realistic procedural prop (LatheGeometry + CanvasTexture)
      if (part.prop) {
        const propVisual = resolvePartMaterialVisual(part);
        const propRes = createDetailedProp(
          part.prop,
          part.color ?? part.c ?? (part.material ? propVisual.color : undefined),
          disposableBag,
          isSoftwareGl,
          propTexCache,
        );
        propRes.group.position.set(part.p[0], part.p[1], part.p[2]);
        // Scale uniformly based on average non-zero scale or direct vector
        const sx = Math.max(0.1, part.s[0]);
        const sy = Math.max(0.1, part.s[1]);
        const sz = Math.max(0.1, part.s[2]);
        propRes.group.scale.set(sx, sy, sz);
        if (part.r) propRes.group.rotation.set(part.r[0], part.r[1], part.r[2]);
        group.add(propRes.group);

        if (propRes.wheels && propRes.wheels.length > 0) {
          propRes.wheels.forEach((w, wIdx) => {
            wheelEntries.push({ wheel: w, stepIndex, phase: wIdx * 0.2 });
          });
        }

        const resolvedAnim = inferSmartAnim(part);
        if (resolvedAnim !== 'none') {
          animatedParts.push({
            mesh: propRes.group,
            mat: null,
            geoKind: part.geo,
            kind: resolvedAnim,
            stepIndex,
            basePos: propRes.group.position.clone(),
            baseRot: propRes.group.rotation.clone(),
            baseScale: propRes.group.scale.clone(),
            baseEmissiveIntensity: 0,
            phase: idx * 0.85,
          });
          return true;
        }
        return Boolean(propRes.wheels && propRes.wheels.length > 0);
      }

      // Special multi-lobe steam puff cluster
      if (part.geo === 'steam_puff') {
        const puffGroup = new THREE.Group();
        const puffMat = new THREE.MeshStandardMaterial({
          color: 0xf4f0e8,
          roughness: 0.94,
          metalness: 0.0,
          transparent: true,
          opacity: part.opacity ?? 0.82,
          depthWrite: false,
        });
        disposableBag.mats.push(puffMat);
        const lobeGeo = getGeo('steam_puff');
        const lobes: Array<[number, number, number, number]> = [
          [0, 0, 0, 1.0],
          [-0.24, -0.06, 0.12, 0.72],
          [0.24, 0.08, -0.1, 0.68],
        ];
        lobes.forEach(([lx, ly, lz, ls]) => {
          const m = new THREE.Mesh(lobeGeo, puffMat);
          m.position.set(lx, ly, lz);
          m.scale.setScalar(ls);
          puffGroup.add(m);
        });
        puffGroup.position.set(part.p[0], part.p[1], part.p[2]);
        puffGroup.scale.set(part.s[0], part.s[1], part.s[2]);
        if (part.r) puffGroup.rotation.set(part.r[0], part.r[1], part.r[2]);
        group.add(puffGroup);

        const resolvedAnim = inferSmartAnim(part);
        animatedParts.push({
          mesh: puffGroup,
          mat: puffMat,
          geoKind: 'steam_puff',
          kind: resolvedAnim !== 'none' ? resolvedAnim : 'rise',
          stepIndex,
          basePos: puffGroup.position.clone(),
          baseRot: puffGroup.rotation.clone(),
          baseScale: puffGroup.scale.clone(),
          baseEmissiveIntensity: 0,
          phase: idx * 0.85,
        });
        return true;
      }

      const visual = resolvePartMaterialVisual(part);
      const colorObj = safeThreeColor(visual.color, '#c7bfb3');
      const emissiveObj = visual.emissive ? safeThreeColor(visual.emissive, '#000000') : new THREE.Color(0x000000);
      const baseEmissiveIntensity = visual.emissive ? (visual.emissiveIntensity ?? 0.55) : 0;

      let mat: THREE.MeshStandardMaterial | THREE.MeshPhysicalMaterial;
      let isTransparent = typeof part.opacity === 'number' && part.opacity < 0.99;

      if (part.geo === 'glass_container') {
        isTransparent = true;
        mat = new THREE.MeshPhysicalMaterial({
          color: colorObj,
          roughness: 0.08,
          metalness: 0.05,
          transparent: true,
          opacity: part.opacity ?? 0.34,
          transmission: isSoftwareGl ? 0 : 0.25,
          reflectivity: 0.72,
          clearcoat: 0.6,
          clearcoatRoughness: 0.08,
          depthWrite: false,
        });
      } else {
        const tex = getMatTex(part.material);
        mat = new THREE.MeshStandardMaterial({
          color: colorObj,
          ...(tex ? { map: tex } : {}),
          roughness: visual.roughness,
          metalness: visual.metalness,
          transparent: isTransparent,
          opacity: part.opacity ?? 1,
          depthWrite: !isTransparent,
          emissive: emissiveObj,
          emissiveIntensity: baseEmissiveIntensity,
        });
      }
      disposableBag.mats.push(mat);

      if (allowXray && isXrayShellPart(part)) {
        xrayTargets.push({
          mat,
          origOpacity: mat.opacity,
          origTransparent: mat.transparent,
          origDepthWrite: mat.depthWrite,
        });
      }

      const customGeo = createParametricGeometry(part);
      if (customGeo) disposableBag.geos.push(customGeo);
      const mesh = new THREE.Mesh(customGeo ?? getGeo(part.geo), mat);
      mesh.position.set(part.p[0], part.p[1], part.p[2]);
      mesh.scale.set(part.s[0], part.s[1], part.s[2]);
      if (part.r) {
        mesh.rotation.set(part.r[0], part.r[1], part.r[2]);
      }
      if (!isSoftwareGl && !isTransparent) {
        mesh.castShadow = true;
        mesh.receiveShadow = true;
      }
      group.add(mesh);

      const resolvedAnim = inferSmartAnim(part);
      if (resolvedAnim !== 'none') {
        animatedParts.push({
          mesh,
          mat,
          geoKind: part.geo,
          kind: resolvedAnim,
          stepIndex,
          basePos: mesh.position.clone(),
          baseRot: mesh.rotation.clone(),
          baseScale: mesh.scale.clone(),
          baseEmissiveIntensity,
          phase: idx * 0.85,
        });
        return true;
      }
      return false;
    }

    function snapGroupToGroundY(group: THREE.Group, targetY: number): THREE.Box3 {
      group.updateMatrixWorld(true);
      const box = new THREE.Box3().setFromObject(group);
      if (!box.isEmpty() && Number.isFinite(box.min.y)) {
        const deltaY = targetY - box.min.y;
        group.position.y += deltaY;
        group.updateMatrixWorld(true);
        return new THREE.Box3().setFromObject(group);
      }
      return box;
    }

    function createGroundSlab(
      parent: THREE.Group,
      nextTopic: TopicSpec,
      groundW: number,
      groundD: number,
      groundR: number,
    ) {
      const shape = nextTopic.theme.groundShape ?? 'rect';
      const groundTex = createGroundTexture(
        normalizeHexColor(nextTopic.theme.ground, '#d3c9b5'),
        shape,
        renderer.capabilities.getMaxAnisotropy(),
      );
      disposableBag.texs.push(groundTex);

      const groundMat = new THREE.MeshStandardMaterial({
        map: groundTex,
        color: 0xffffff,
        roughness: shape === 'water' ? 0.25 : 0.88,
        metalness: shape === 'water' ? 0.18 : 0.0,
      });
      disposableBag.mats.push(groundMat);

      const groundGeo =
        shape === 'round' || shape === 'water'
          ? new THREE.CylinderGeometry(groundR, groundR + 0.6, 0.4, 48)
          : new THREE.BoxGeometry(groundW, 0.4, groundD);
      disposableBag.geos.push(groundGeo);

      const groundMesh = new THREE.Mesh(groundGeo, groundMat);
      groundMesh.position.y = -0.2;
      if (!isSoftwareGl) groundMesh.receiveShadow = true;
      parent.add(groundMesh);

      const plinthMat = new THREE.MeshStandardMaterial({
        color: 0xc9bfb0,
        roughness: 0.9,
        metalness: 0.02,
      });
      disposableBag.mats.push(plinthMat);
      const plinthGeo =
        shape === 'round' || shape === 'water'
          ? new THREE.CylinderGeometry(groundR + 0.75, groundR + 1.05, 0.28, 48)
          : new THREE.BoxGeometry(groundW + 0.55, 0.28, groundD + 0.55);
      disposableBag.geos.push(plinthGeo);
      const plinthMesh = new THREE.Mesh(plinthGeo, plinthMat);
      plinthMesh.position.y = -0.45;
      parent.add(plinthMesh);
    }

    function measureSingleMapFootprint(nextTopic: TopicSpec): { mapW: number; mapD: number } {
      return measureMapFootprint(nextTopic);
    }

    function addBorderFrame(
      parent: THREE.Group,
      centerX: number,
      centerZ: number,
      width: number,
      depth: number,
      colorHex: number,
      thickness = 0.26,
      height = 0.14,
      y = 0.05,
    ) {
      const mat = new THREE.MeshStandardMaterial({
        color: colorHex,
        roughness: 0.45,
        metalness: 0.12,
      });
      disposableBag.mats.push(mat);

      const hGeo = new THREE.BoxGeometry(width + thickness, height, thickness);
      const vGeo = new THREE.BoxGeometry(thickness, height, depth + thickness);
      disposableBag.geos.push(hGeo, vGeo);

      const north = new THREE.Mesh(hGeo, mat);
      north.position.set(centerX, y, centerZ - depth / 2);
      const south = new THREE.Mesh(hGeo, mat);
      south.position.set(centerX, y, centerZ + depth / 2);
      const west = new THREE.Mesh(vGeo, mat);
      west.position.set(centerX - width / 2, y, centerZ);
      const east = new THREE.Mesh(vGeo, mat);
      east.position.set(centerX + width / 2, y, centerZ);
      parent.add(north, south, west, east);
    }

    function buildMapDiorama(
      nextTopic: TopicSpec,
      stage: 'before' | 'after',
      offsetX: number,
      offsetZ: number,
      mapW: number,
      mapD: number,
      registerLabels: boolean,
      sideBySide: boolean,
      showCompass: boolean,
      diffEnabled: boolean,
    ) {
      const dioramaGroup = new THREE.Group();
      dioramaGroup.position.set(offsetX, 0, offsetZ);
      worldGroup.add(dioramaGroup);

      createGroundSlab(dioramaGroup, nextTopic, mapW, mapD, Math.max(mapW, mapD) * 0.58);

      // Independent raised 4-sided board plinth border
      const boardBorderHex = stage === 'before' ? 0x475569 : 0xd9481f;
      addBorderFrame(dioramaGroup, 0, 0, mapW + 0.36, mapD + 0.36, boardBorderHex, 0.34, 0.24, 0.02);

      // Measure top height of horizontal floors, roads, and building roofs (ignore thin vertical fences & tree cones)
      const surfaceBoxes: Array<{ minX: number; maxX: number; minZ: number; maxZ: number; topY: number }> = [];
      const registerSurfaceBox = (wx: number, wz: number, part: PartSpec) => {
        if (part.geo === 'cone' || part.geo === 'sphere' || part.geo === 'steam_puff' || part.geo === 'droplet') return;
        const ax = Math.abs(part.s[0]);
        const az = Math.abs(part.s[2]);
        const h = Math.abs(part.s[1]);
        const minFoot = Math.min(ax, az);
        const topY = part.p[1] + h * 0.5;
        const isThinFenceWall = minFoot < 0.28 && h > 0.7;
        if (!isThinFenceWall && topY > 0.01 && topY <= 4.5) {
          const hx = Math.max(0.35, ax * 0.5);
          const hz = Math.max(0.35, az * 0.5);
          surfaceBoxes.push({
            minX: wx + part.p[0] - hx,
            maxX: wx + part.p[0] + hx,
            minZ: wz + part.p[2] - hz,
            maxZ: wz + part.p[2] + hz,
            topY,
          });
        }
      };

      const { landBoxes, waterBoxes } = extractLandAndWaterZones(nextTopic, stage);
      const mapBounds = { halfW: mapW * 0.5, halfD: mapD * 0.5 };
      const resolveSafeMapPart = (
        part: PartSpec,
        originX: number,
        originZ: number,
      ): PartSpec | null => {
        if (part.prop !== 'ship') return part;
        const wx = originX + part.p[0];
        const wz = originZ + part.p[2];
        if (!isPointOnLandFootprint(wx, wz, landBoxes, 0.5)) return part;
        const clamped = clampShipToOpenWater(wx, wz, landBoxes, waterBoxes, mapBounds);
        if (!clamped) return null;
        return {
          ...part,
          p: [clamped.x - originX, part.p[1], clamped.z - originZ],
        };
      };

      // Environment parts (river, main road, arched bridge, ocean, island land)
      let envGroupRef: THREE.Group | null = null;
      if (nextTopic.envParts && nextTopic.envParts.length > 0) {
        const envGroup = new THREE.Group();
        nextTopic.envParts.forEach((rawP, i) => {
          const p = resolveSafeMapPart(rawP, 0, 0);
          if (!p) return;
          addPartToGroup(envGroup, p, i, -1);
          registerSurfaceBox(0, 0, p);
        });
        dioramaGroup.add(envGroup);
        envGroupRef = envGroup;
      }

      // Structured Map Paths (`footpath`, `vehicle_track`, `road`, `river`, `swimming_boundary`)
      if (nextTopic.paths && nextTopic.paths.length > 0) {
        const surfaceHeights = computeMapSurfaceHeights(nextTopic.envParts);
        const pathsGroup = buildMapPathsGroup(
          nextTopic.paths,
          stage,
          disposableBag,
          renderer.capabilities.getMaxAnisotropy(),
          surfaceHeights,
        );
        dioramaGroup.add(pathsGroup);
      }

      // Crisp 3D Compass Rose placed strictly OUTSIDE the board edge (never overlaps interior buildings)
      if (showCompass) {
        const compass = createCompassRose(disposableBag);
        compass.position.set(mapW / 2 + 2.35, 0.01, -mapD / 2 + 1.9);
        compass.scale.setScalar(0.95);
        dioramaGroup.add(compass);
      }

      const stepIndexById = new Map<number, number>();
      nextTopic.steps.forEach((s, i) => stepIndexById.set(s.id, i));

      const addedStepGroups: THREE.Group[] = [];

      // Steps belonging to this stage
      nextTopic.steps.forEach((step, idx) => {
        if (!isStepVisibleInMapView(step, 'map', stage)) return;

        const stepGroup = new THREE.Group();
        stepGroup.position.set(step.pos[0], step.pos[1], step.pos[2]);
        stepGroup.userData = { stepIndex: idx, stepId: step.id };

        const shadowDisc = new THREE.Mesh(shadowPlaneGeo, shadowPlaneMat);
        shadowDisc.position.y = 0.02;
        shadowDisc.userData = { isShadowDisc: true };
        stepGroup.add(shadowDisc);

        const coloredParts = applySmartColorFallback(step.parts);
        let hasPartAnim = false;
        const partBox = new THREE.Box3();
        coloredParts.forEach((rawPart, pIdx) => {
          if (isPartVisibleInMapView(rawPart, step, 'map', stage)) {
            const part = resolveSafeMapPart(rawPart, step.pos[0], step.pos[2]);
            if (!part) return;
            if (addPartToGroup(stepGroup, part, idx * 10 + pIdx, idx)) {
              hasPartAnim = true;
            }
            registerSurfaceBox(step.pos[0], step.pos[2], part);
            const hx = Math.abs(part.s[0]) * 0.52;
            const hz = Math.abs(part.s[2]) * 0.52;
            partBox.expandByPoint(new THREE.Vector3(part.p[0] - hx, 0, part.p[2] - hz));
            partBox.expandByPoint(new THREE.Vector3(part.p[0] + hx, 0, part.p[2] + hz));
          }
        });

        // Optional water/land-safe transport_move animations on Map steps (amplitude <= 0.72, strictly clamped)
        if (step.actions && step.actions.length > 0) {
          step.actions.forEach((act) => {
            if (act.type !== 'transport_move') return;
            if (act.targetProp === 'ship') {
              const clamped = clampShipToOpenWater(
                step.pos[0],
                step.pos[2],
                landBoxes,
                waterBoxes,
                mapBounds,
              );
              if (!clamped) return;
              const parallelAlongZ = Math.abs(clamped.x) > Math.abs(clamped.z) + 1.2;
              const rig = buildKineticActionRig(
                act,
                stepGroup,
                disposableBag,
                isSoftwareGl,
                propTexCache,
                {
                  isMapMode: true,
                  maxShipAmplitude: 0.7,
                  parallelAlongZ,
                  laneLocalOffset: [clamped.x - step.pos[0], clamped.z - step.pos[2]],
                  isPointOnLand: (lx, lz) =>
                    isPointOnLandFootprint(step.pos[0] + lx, step.pos[2] + lz, landBoxes, 0.55),
                },
              );
              if (rig) {
                actionRigEntries.push({ rig, stepIndex: idx });
                hasPartAnim = true;
              }
            }
          });
        }

        const size = new THREE.Vector3();
        const ctr = new THREE.Vector3();
        if (!partBox.isEmpty()) {
          partBox.getSize(size);
          partBox.getCenter(ctr);
        } else {
          size.set(2.4, 0, 2.4);
        }
        const frameW = Math.max(1.8, Math.min(8.5, size.x + 0.55));
        const frameD = Math.max(1.8, Math.min(7.5, size.z + 0.55));

        // Visual Diff Highlight: crisp 4-sided ground frame around each area colored by changeType
        if (diffEnabled) {
          const ct: ChangeType = inferStepChangeType(step);
          const meta = CHANGE_TYPE_META[ct];
          addBorderFrame(stepGroup, ctr.x, ctr.z, frameW, frameD, meta.hex, 0.14, 0.09, 0.075);

          // Subtle translucent tint pad under changed zones
          if (ct !== 'unchanged') {
            const padGeo = new THREE.PlaneGeometry(frameW, frameD);
            const padMat = new THREE.MeshBasicMaterial({
              color: meta.hex,
              transparent: true,
              opacity: 0.13,
              depthWrite: false,
            });
            disposableBag.geos.push(padGeo);
            disposableBag.mats.push(padMat);
            const pad = new THREE.Mesh(padGeo, padMat);
            pad.rotation.x = -Math.PI / 2;
            pad.position.set(ctr.x, 0.035, ctr.z);
            pad.userData = { isDiffTintPad: true };
            stepGroup.add(pad);
          }
        }

        // Interactive floor hit + selection highlight pad for every room/zone on BOTH boards
        const hitPadGeo = new THREE.PlaneGeometry(frameW, frameD);
        const hitPadMat = new THREE.MeshBasicMaterial({
          color: 0xf97316,
          transparent: true,
          opacity: propsRef.current.activeStepIndex === idx ? 0.22 : 0,
          depthWrite: false,
        });
        disposableBag.geos.push(hitPadGeo);
        disposableBag.mats.push(hitPadMat);
        const hitPad = new THREE.Mesh(hitPadGeo, hitPadMat);
        hitPad.rotation.x = -Math.PI / 2;
        hitPad.position.set(ctr.x, 0.055, ctr.z);
        hitPad.userData = { stepIndex: idx, stepId: step.id, isMapRoomPad: true };
        stepGroup.add(hitPad);
        mapFloorHighlightPads.push({ mat: hitPadMat, stepIndex: idx });

        interactiveMapTargets.push(stepGroup);
        dioramaGroup.add(stepGroup);
        addedStepGroups.push(stepGroup);

        const shouldRegister =
          registerLabels &&
          (!sideBySide ||
            (stage === 'before' && (!step.mapStage || step.mapStage === 'before' || step.mapStage === 'both' || step.mapStage === 'kept')) ||
            (stage === 'after' && step.mapStage === 'after'));

        if (shouldRegister) {
          let maxY = 1.0;
          coloredParts.forEach((p) => {
            const top = p.p[1] + Math.abs(p.s[1]) * 0.5;
            if (Number.isFinite(top) && top > maxY) maxY = top;
          });
          stepNodes.push({
            step,
            index: idx,
            group: stepGroup,
            worldOffsetX: offsetX,
            worldOffsetZ: offsetZ,
            safeBadgeHeight: clampBadgeHeight(maxY + 0.48),
            maxBadgeLimit: 3.8,
            hasPartAnim,
            baseY: step.pos[1],
          });
        }
      });

      // Scan real Box3 bounds of ALL 3D buildings, roofs, vehicles, bus stops, and roads in this diorama
      dioramaGroup.updateMatrixWorld(true);
      const realMeshBoxes: Array<{ minX: number; maxX: number; minZ: number; maxZ: number; maxY: number }> = [];
      const tmpBox = new THREE.Box3();
      const collectMeshBoxes = (root: THREE.Object3D | null) => {
        if (!root) return;
        root.traverse((child) => {
          if (!(child instanceof THREE.Mesh)) return;
          if (child.userData?.isMapRoomPad || child.userData?.isShadowDisc || child.userData?.isDiffTintPad) {
            return;
          }
          tmpBox.setFromObject(child);
          if (tmpBox.isEmpty() || !Number.isFinite(tmpBox.max.y) || tmpBox.max.y <= 0.02) return;
          realMeshBoxes.push({
            minX: tmpBox.min.x - offsetX,
            maxX: tmpBox.max.x - offsetX,
            minZ: tmpBox.min.z - offsetZ,
            maxZ: tmpBox.max.z - offsetZ,
            maxY: tmpBox.max.y,
          });
        });
      };
      collectMeshBoxes(envGroupRef);
      addedStepGroups.forEach(collectMeshBoxes);

      // 3D Architectural Floor/Roof Text decals (mutually exclusive with Floating mode)
      const dioramaFloorLabelsGroup = new THREE.Group();
      dioramaFloorLabelsGroup.visible = showLabelsRef.current && mapLabelStyleRef.current === 'floor';
      dioramaGroup.add(dioramaFloorLabelsGroup);
      floorLabelGroups.push(dioramaFloorLabelsGroup);

      const findMaxHeightInFootprint = (cx: number, cz: number, spanX: number, spanZ: number): number => {
        const minX = cx - Math.max(0.5, spanX) * 0.5;
        const maxX = cx + Math.max(0.5, spanX) * 0.5;
        const minZ = cz - Math.max(0.4, spanZ) * 0.5;
        const maxZ = cz + Math.max(0.4, spanZ) * 0.5;
        let maxTop = 0;

        for (let i = 0; i < realMeshBoxes.length; i++) {
          const mb = realMeshBoxes[i];
          if (mb.maxX >= minX && mb.minX <= maxX && mb.maxZ >= minZ && mb.minZ <= maxZ) {
            if (mb.maxY > maxTop) maxTop = mb.maxY;
          }
        }
        for (let i = 0; i < surfaceBoxes.length; i++) {
          const sb = surfaceBoxes[i];
          if (sb.maxX >= minX && sb.minX <= maxX && sb.maxZ >= minZ && sb.minZ <= maxZ) {
            if (sb.topY > maxTop) maxTop = sb.topY;
          }
        }
        return maxTop;
      };

      const inferFootprintLabel = (lbl: MapLabelSpec): MapLabelSpec => {
        if (lbl.width !== undefined && lbl.depth !== undefined) return lbl;
        const px = lbl.pos[0];
        const pz = lbl.pos[2];
        let bestW = lbl.width;
        let bestD = lbl.depth;
        let bestArea = Infinity;
        for (let i = 0; i < realMeshBoxes.length; i++) {
          const mb = realMeshBoxes[i];
          if (px >= mb.minX && px <= mb.maxX && pz >= mb.minZ && pz <= mb.maxZ) {
            const w = mb.maxX - mb.minX;
            const d = mb.maxZ - mb.minZ;
            const area = w * d;
            // Ignore giant background terrain slabs while picking underlying road/room footprint
            if (w < mapW * 0.85 && d < mapD * 0.85 && area > 0.25 && area < bestArea) {
              bestArea = area;
              bestW = w;
              bestD = d;
            }
          }
        }
        const finalW = lbl.width ?? (bestW !== undefined ? Math.min(10, Math.max(0.6, bestW)) : undefined);
        const finalD = lbl.depth ?? (bestD !== undefined ? Math.min(10, Math.max(0.5, bestD)) : undefined);
        const forcedVertical =
          finalW !== undefined && finalD !== undefined && finalD > finalW * 1.25
            ? true
            : lbl.rotateVertical;
        return {
          ...lbl,
          ...(finalW !== undefined ? { width: finalW } : {}),
          ...(finalD !== undefined ? { depth: finalD } : {}),
          ...(forcedVertical !== undefined ? { rotateVertical: forcedVertical } : {}),
        };
      };

      const resolveLabelStepIndex = (lblText: string, lblPos: [number, number, number], explicitStepId?: number): number => {
        if (explicitStepId) {
          const direct = stepIndexById.get(explicitStepId);
          if (direct !== undefined) return direct;
        }
        const norm = lblText.trim().toLowerCase();
        for (let i = 0; i < nextTopic.steps.length; i++) {
          const st = nextTopic.steps[i];
          if (!isStepVisibleInMapView(st, 'map', stage)) continue;
          const sl = st.label.toLowerCase();
          if (sl === norm || sl.includes(norm) || norm.includes(sl)) return i;
        }
        let bestIdx = -1;
        let bestDist = 2.6;
        for (let i = 0; i < nextTopic.steps.length; i++) {
          const st = nextTopic.steps[i];
          if (!isStepVisibleInMapView(st, 'map', stage)) continue;
          const dist = Math.hypot(st.pos[0] - lblPos[0], st.pos[2] - lblPos[2]);
          if (dist < bestDist) {
            bestDist = dist;
            bestIdx = i;
          }
        }
        return bestIdx;
      };

      const labelsForBoard =
        nextTopic.mapLabels && nextTopic.mapLabels.length > 0
          ? nextTopic.mapLabels.filter((lbl) => lbl.mapState === 'both' || lbl.mapState === stage)
          : nextTopic.steps
              .filter((st) => isStepVisibleInMapView(st, 'map', stage))
              .map((st) => ({
                text: st.label,
                pos: [st.pos[0], 0.24, st.pos[2]] as [number, number, number],
                mapState: (st.mapStage === 'before' || st.mapStage === 'after' ? st.mapStage : 'both') as 'before' | 'after' | 'both',
                changeType: inferStepChangeType(st),
                stepId: st.id,
              }));

      const preparedFloorLabels = labelsForBoard.map((rawLbl) => {
        const effectiveLabel = inferFootprintLabel(rawLbl);
        const layout = computeFloorTextLayout(effectiveLabel);
        const spanX = layout.rotated ? layout.planeHeight : layout.planeWidth;
        const spanZ = layout.rotated ? layout.planeWidth : layout.planeHeight;
        return {
          effectiveLabel,
          layout,
          spanX,
          spanZ,
          linkedIdx: resolveLabelStepIndex(effectiveLabel.text, effectiveLabel.pos, effectiveLabel.stepId),
        };
      });

      const resolvedPlacements = resolveFloorLabelOverlaps(
        preparedFloorLabels.map((item) => ({
          x: item.effectiveLabel.pos[0],
          z: item.effectiveLabel.pos[2],
          spanX: item.spanX,
          spanZ: item.spanZ,
        })),
      );

      preparedFloorLabels.forEach((item, idx) => {
        const { effectiveLabel, spanX, spanZ, linkedIdx } = item;
        const placement = resolvedPlacements[idx];
        const scanW = Math.max(effectiveLabel.width ?? spanX, spanX) * placement.scale;
        const scanD = Math.max(effectiveLabel.depth ?? spanZ, spanZ) * placement.scale;
        const surfaceTop = findMaxHeightInFootprint(placement.x, placement.z, scanW, scanD);
        const decalY = Math.max(0.14, surfaceTop > 0 ? surfaceTop + 0.12 : effectiveLabel.pos[1] + 0.12);
        const isSelected = linkedIdx >= 0 && propsRef.current.activeStepIndex === linkedIdx;
        const floorMesh = createFloorTextMesh(
          effectiveLabel,
          linkedIdx >= 0 ? linkedIdx : null,
          maxAniso,
          isSelected,
          disposableBag,
        );
        floorMesh.position.set(placement.x, decalY, placement.z);
        const appliedScale = placement.scale * (isSelected ? 1.07 : 1.0);
        floorMesh.scale.setScalar(appliedScale);
        dioramaFloorLabelsGroup.add(floorMesh);
        interactiveMapTargets.push(floorMesh);
        if (linkedIdx >= 0) {
          floorLabelEntries.push({
            mesh: floorMesh,
            stepIndex: linkedIdx,
            resolvedScale: placement.scale,
            baseScale: appliedScale,
          });
        }
      });

      // Register unified single-layer floating anchor points for `Floating` mode
      const stageFloatingItems = buildFloatingMapItems(nextTopic, stage);
      stageFloatingItems.forEach((item) => {
        const surfaceTop = findMaxHeightInFootprint(item.pos[0], item.pos[2], 1.6, 1.6);
        const anchorY = Math.max(0.45, surfaceTop > 0 ? surfaceTop + 0.35 : item.pos[1] + 0.25);
        floatingMapNodes.push({
          key: item.key,
          worldPos: new THREE.Vector3(offsetX + item.pos[0], anchorY, offsetZ + item.pos[2]),
        });
      });

      // Smart Ambient Life
      const actors = buildAmbientLifeForStage(nextTopic, stage, dioramaGroup, disposableBag, isSoftwareGl);
      ambientActors.push(...actors);
    }

    function rebuildScene(
      nextTopic: TopicSpec,
      nextMapView: MapViewMode,
      nextMapLayout?: MapLayoutMode,
      nextShowMapDiff = true,
    ) {
      clearWorld();

      const skyColor = safeThreeColor(nextTopic.theme.sky, '#eeece6');
      scene.background = skyColor;
      scene.fog = new THREE.FogExp2(skyColor.getHex(), nextTopic.mode === 'map' && nextMapView === 'diff' ? 0.0028 : 0.0068);

      // DUAL-BOARD MAPS MODE ("Tất cả"): Dynamic Box3 separation, independent plinth borders, Compass outside
      if (nextTopic.mode === 'map' && nextMapView === 'diff') {
        const { mapW, mapD } = measureSingleMapFootprint(nextTopic);
        const layoutInfo = computeDualMapLayout(mapW, mapD, nextMapLayout);
        dualOffsets = {
          beforeOffset: layoutInfo.beforeOffset,
          afterOffset: layoutInfo.afterOffset,
          layout: layoutInfo.layout,
          mapW,
          mapD,
        };

        buildMapDiorama(
          nextTopic,
          'before',
          layoutInfo.beforeOffset[0],
          layoutInfo.beforeOffset[1],
          mapW,
          mapD,
          true,
          true,
          false,
          nextShowMapDiff,
        );
        buildMapDiorama(
          nextTopic,
          'after',
          layoutInfo.afterOffset[0],
          layoutInfo.afterOffset[1],
          mapW,
          mapD,
          true,
          true,
          true,
          nextShowMapDiff,
        );

        const timeArrow = createTimeArrow(disposableBag, layoutInfo.layout);
        worldGroup.add(timeArrow.group);
        timeArrowUpdater = timeArrow.update;

        if (nextTopic.scaleBar?.present) {
          const sb = create3DScaleBar(
            nextTopic.scaleBar,
            disposableBag,
            renderer.capabilities.getMaxAnisotropy(),
          );
          const frontZ =
            (layoutInfo.layout === 'vertical' ? layoutInfo.afterOffset[1] : 0) +
            mapD * 0.5 +
            1.45;
          sb.position.set(0, 0.02, frontZ);
          worldGroup.add(sb);
        }

        // North-edge year banners centered above each board's North edge
        const bannerY = 2.05;
        yearBanners = [
          {
            el: leftYearRef.current,
            anchor: new THREE.Vector3(
              layoutInfo.beforeOffset[0],
              bannerY,
              layoutInfo.beforeOffset[1] - mapD / 2 - 1.15,
            ),
          },
          {
            el: rightYearRef.current,
            anchor: new THREE.Vector3(
              layoutInfo.afterOffset[0],
              bannerY,
              layoutInfo.afterOffset[1] - mapD / 2 - 1.15,
            ),
          },
        ];

        // Compute combined Auto-Fit Box3 across both boards + outside compass
        const fitBox = new THREE.Box3();
        worldGroup.updateMatrixWorld(true);
        fitBox.setFromObject(worldGroup);
        if (!fitBox.isEmpty()) {
          const center = new THREE.Vector3();
          const size = new THREE.Vector3();
          fitBox.getCenter(center);
          fitBox.getSize(size);
          autoFitBounds = { center, size };
        } else {
          autoFitBounds = null;
        }

        updateActiveRing(propsRef.current.activeStepIndex);
        animateScene(0);
        if (!isSoftwareGl) renderer.compile(scene, camera);
        return;
      }

      // SINGLE MAP MODE ("Trước" or "Sau")
      if (nextTopic.mode === 'map') {
        const { mapW, mapD } = measureSingleMapFootprint(nextTopic);
        const singleStage: 'before' | 'after' = nextMapView === 'after' ? 'after' : 'before';
        buildMapDiorama(nextTopic, singleStage, 0, 0, mapW, mapD, true, false, true, nextShowMapDiff);

        if (nextTopic.scaleBar?.present) {
          const sb = create3DScaleBar(
            nextTopic.scaleBar,
            disposableBag,
            renderer.capabilities.getMaxAnisotropy(),
          );
          sb.position.set(0, 0.02, mapD * 0.5 + 1.25);
          worldGroup.add(sb);
        }

        const fitBox = new THREE.Box3();
        worldGroup.updateMatrixWorld(true);
        fitBox.setFromObject(worldGroup);
        if (!fitBox.isEmpty()) {
          const center = new THREE.Vector3();
          const size = new THREE.Vector3();
          fitBox.getCenter(center);
          fitBox.getSize(size);
          autoFitBounds = { center, size };
        } else {
          autoFitBounds = null;
        }

        updateActiveRing(propsRef.current.activeStepIndex);
        animateScene(0);
        if (!isSoftwareGl) renderer.compile(scene, camera);
        return;
      }

      // NON-MAP MODES (linear, cycle, diagram)
      let maxAbsX = 9.5;
      let maxAbsZ = 6.2;
      nextTopic.steps.forEach((s) => {
        maxAbsX = Math.max(maxAbsX, Math.abs(s.pos[0]) + 3.6);
        maxAbsZ = Math.max(maxAbsZ, Math.abs(s.pos[2]) + 3.0);
      });
      const groundW = Math.max(21.5, maxAbsX * 2);
      const groundD = Math.max(14.5, maxAbsZ * 2);
      const groundR = Math.max(10.0, Math.hypot(maxAbsX, maxAbsZ) * 0.85);
      createGroundSlab(worldGroup, nextTopic, groundW, groundD, groundR);

      if (nextTopic.envParts && nextTopic.envParts.length > 0) {
        const envGroup = new THREE.Group();
        nextTopic.envParts.forEach((p, i) => addPartToGroup(envGroup, p, i, -1));
        worldGroup.add(envGroup);
      }

      if (nextTopic.mode === 'diagram' && nextTopic.paths && nextTopic.paths.length > 0) {
        const pathsGroup = buildMapPathsGroup(
          nextTopic.paths,
          'after',
          disposableBag,
          renderer.capabilities.getMaxAnisotropy(),
          computeMapSurfaceHeights(nextTopic.envParts),
        );
        worldGroup.add(pathsGroup);
      }

      if (nextTopic.mode === 'diagram' && nextTopic.scaleBar?.present) {
        const sb = create3DScaleBar(
          nextTopic.scaleBar,
          disposableBag,
          renderer.capabilities.getMaxAnisotropy(),
        );
        sb.position.set(0, 0.02, groundD * 0.5 + 1.1);
        worldGroup.add(sb);
      }

      const stepIndexById = new Map<number, number>();
      nextTopic.steps.forEach((step, idx) => {
        stepIndexById.set(step.id, idx);
        const stepGroup = new THREE.Group();
        stepGroup.position.set(step.pos[0], step.pos[1], step.pos[2]);

        const shadowDisc = new THREE.Mesh(shadowPlaneGeo, shadowPlaneMat);
        shadowDisc.position.y = 0.02;
        stepGroup.add(shadowDisc);

        // Sleek bevelled Studio station plinth
        const plinth = new THREE.Mesh(stationPlinthGeo, stationPlinthMat);
        plinth.position.y = 0.05;
        if (!isSoftwareGl) {
          plinth.receiveShadow = true;
          plinth.castShadow = true;
        }
        stepGroup.add(plinth);

        const rim = new THREE.Mesh(stationRimGeo, stationRimMat);
        rim.position.y = 0.098;
        stepGroup.add(rim);

        const partsContentGroup = new THREE.Group();
        const coloredParts = applySmartColorFallback(step.parts);
        let hasPartAnim = false;
        coloredParts.forEach((part, pIdx) => {
          if (addPartToGroup(partsContentGroup, part, idx * 10 + pIdx, idx)) {
            hasPartAnim = true;
          }
        });
        stepGroup.add(partsContentGroup);

        // Box3 Auto Ground-Snap so bottoms rest flush on top of bevelled plinth (y = 0.10)
        const snappedBox = snapGroupToGroundY(partsContentGroup, 0.1);

        // Mount 1-2 continuous Kinetic Action Animation rigs matching step verbs
        if (step.actions && step.actions.length > 0) {
          step.actions.forEach((act) => {
            const rig = buildKineticActionRig(act, stepGroup, disposableBag, isSoftwareGl, propTexCache);
            if (rig) {
              actionRigEntries.push({ rig, stepIndex: idx });
              hasPartAnim = true;
            }
          });
        }

        // Compute station top height for input dispenser rigs & badge anchoring
        let maxY = Number.NaN;
        if (!snappedBox.isEmpty() && Number.isFinite(snappedBox.max.y)) {
          maxY = Math.max(1.0, snappedBox.max.y - step.pos[1]);
        } else {
          let fallbackTop = Number.NEGATIVE_INFINITY;
          coloredParts.forEach((p) => {
            const top = p.p[1] + Math.abs(p.s[1]) * 0.5;
            if (Number.isFinite(top) && top > fallbackTop) fallbackTop = top;
          });
          maxY = Number.isFinite(fallbackTop) ? Math.max(1.0, fallbackTop) : 1.8;
        }

        // Mount Universal 3D Input Dispenser rigs (measuring cup / pouch / hopper / gas nozzle)
        let maxDispenserAnchorY = 0;
        if (step.inputs && step.inputs.length > 0) {
          const rigs = buildInputDispensers(step.inputs, stepGroup, maxY, disposableBag, isSoftwareGl);
          rigs.forEach((rig, inputIdx) => {
            dispenserEntries.push({
              rig,
              stepIndex: idx,
              stepId: step.id,
              inputIndex: inputIdx,
            });
            if (rig.anchorLocal.y > maxDispenserAnchorY) {
              maxDispenserAnchorY = rig.anchorLocal.y;
            }
            hasPartAnim = true;
          });
        }

        // Register optional operating-condition anchor near front base of station
        if (step.conditions && step.conditions.length > 0) {
          conditionAnchors.push({
            stepIndex: idx,
            stepId: step.id,
            group: stepGroup,
            anchorLocal: new THREE.Vector3(0, 0.28, step.detailParts?.length ? 2.75 : 1.98),
          });
        }

        // Optional magnifying glass pedestal in front of station when detailParts exist
        if (step.detailParts && step.detailParts.length > 0) {
          const detailHolder = new THREE.Group();
          detailHolder.position.set(0, 0, 1.92);

          const dPedestal = new THREE.Mesh(detailPedestalGeo, stationPlinthMat);
          dPedestal.position.y = 0.06;
          if (!isSoftwareGl) {
            dPedestal.receiveShadow = true;
            dPedestal.castShadow = true;
          }
          detailHolder.add(dPedestal);

          const dRim = new THREE.Mesh(detailRimGeo, detailRimMat);
          dRim.position.y = 0.12;
          detailHolder.add(dRim);

          const dContent = new THREE.Group();
          const coloredDetails = applySmartColorFallback(step.detailParts);
          coloredDetails.forEach((dp, dIdx) => {
            addPartToGroup(dContent, dp, idx * 100 + dIdx + 50, idx, false);
          });
          detailHolder.add(dContent);
          snapGroupToGroundY(dContent, 0.13);
          stepGroup.add(detailHolder);
        }

        worldGroup.add(stepGroup);

        const hasSunRig = step.actions?.some((a) => a.type === 'sun_rays') ?? false;
        const hasTallRig =
          hasSunRig ||
          (step.actions?.some((a) => a.type === 'heat_steam' || a.type === 'water_wash') ?? false);
        let effectiveMaxY = hasSunRig ? Math.max(maxY, 3.4) : hasTallRig ? Math.max(maxY, 2.75) : maxY;
        const maxBadgeLimit = maxDispenserAnchorY > 0 ? 5.1 : 3.8;
        if (maxDispenserAnchorY > 0) {
          effectiveMaxY = Math.max(effectiveMaxY, maxDispenserAnchorY + 0.55);
        }
        const safeBadgeHeight = clampBadgeHeight(effectiveMaxY + 0.44, maxBadgeLimit);
        stepNodes.push({
          step,
          index: idx,
          group: stepGroup,
          worldOffsetX: 0,
          worldOffsetZ: 0,
          safeBadgeHeight,
          maxBadgeLimit,
          hasPartAnim,
          baseY: step.pos[1],
        });
      });

      // Connectors + 5 Continuous Glowing Flow Particles per curve
      const stepById = new Map(nextTopic.steps.map((s) => [s.id, s]));
      const connectors = nextTopic.connectors ?? [];
      connectors.forEach((conn, cIdx) => {
        const fromStep = stepById.get(conn.from);
        const toStep = stepById.get(conn.to);
        if (!fromStep || !toStep) return;

        const fromIdx = stepIndexById.get(conn.from) ?? -1;
        const toIdx = stepIndexById.get(conn.to) ?? -1;

        const baseY = nextTopic.mode === 'linear' ? 0.18 : 0.36;
        const p1Raw = new THREE.Vector3(fromStep.pos[0], baseY, fromStep.pos[2]);
        const p2Raw = new THREE.Vector3(toStep.pos[0], baseY, toStep.pos[2]);
        const dir = p2Raw.clone().sub(p1Raw);
        const totalDist = dir.length();
        if (totalDist < 0.5) return;
        dir.normalize();

        const edgePad = nextTopic.mode === 'linear' ? 1.18 : nextTopic.mode === 'diagram' ? 1.25 : 1.55;
        const p1 = p1Raw.clone().addScaledVector(dir, Math.min(edgePad, totalDist * 0.25));
        const p2 = p2Raw.clone().addScaledVector(dir, -Math.min(edgePad, totalDist * 0.25));
        const mid = p1.clone().lerp(p2, 0.5);
        const isUTurn = nextTopic.mode === 'linear' && Math.abs(fromStep.pos[2] - toStep.pos[2]) > 2.5;
        if (isUTurn) {
          // Sweep U-turn connector cleanly outward around the right end of the 2-row layout
          const outerSign = fromStep.pos[0] >= 0 ? 1 : -1;
          mid.x = Math.max(fromStep.pos[0], toStep.pos[0]) * outerSign + outerSign * 2.65;
          if (outerSign < 0) {
            mid.x = Math.min(fromStep.pos[0], toStep.pos[0]) - 2.65;
          }
          mid.y = 0.28;
        } else if (nextTopic.mode === 'linear') {
          mid.y = 0.26;
          // In 2-row U/S-shape layout, gently bow top row backward (-Z) and bottom row forward (+Z)
          const isTwoRow = nextTopic.steps.length >= 6;
          mid.z += isTwoRow ? (fromStep.pos[2] < 0 ? -0.75 : 0.85) : 1.05;
        } else {
          mid.y += conn.height ?? (conn.curved ? 0.72 : 0.42);
          if (conn.curved && nextTopic.mode === 'cycle') {
            mid.x *= 1.18;
            mid.z *= 1.18;
          }
        }

        const curve = new THREE.QuadraticBezierCurve3(p1, mid, p2);
        const connColor = safeThreeColor(conn.color, '#ea580c');

        const tubeGeo = new THREE.TubeGeometry(curve, 24, 0.068, 8, false);
        disposableBag.geos.push(tubeGeo);
        const tubeMat = new THREE.MeshStandardMaterial({
          color: connColor,
          roughness: 0.36,
          metalness: 0.2,
          transparent: true,
          opacity: 0.78,
        });
        disposableBag.mats.push(tubeMat);
        worldGroup.add(new THREE.Mesh(tubeGeo, tubeMat));

        const arrowPoint = curve.getPoint(0.55);
        const arrowTan = curve.getTangent(0.55).normalize();
        const arrowGeo = new THREE.ConeGeometry(0.18, 0.42, 12);
        disposableBag.geos.push(arrowGeo);
        const arrowMesh = new THREE.Mesh(arrowGeo, tubeMat);
        arrowMesh.position.copy(arrowPoint);
        arrowMesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), arrowTan);
        worldGroup.add(arrowMesh);

        // 5 Continuous Glowing Flow Particles trailing along the curve
        const brightColor = connColor.clone().offsetHSL(0, 0.08, 0.14);
        for (let k = 0; k < 5; k++) {
          const pMat = new THREE.MeshStandardMaterial({
            color: brightColor,
            emissive: connColor,
            emissiveIntensity: 0.9,
            roughness: 0.18,
            metalness: 0.1,
          });
          disposableBag.mats.push(pMat);
          const pMesh = new THREE.Mesh(particleSphereGeo, pMat);
          const offset = k / 5;
          pMesh.position.copy(curve.getPointAt(offset));
          worldGroup.add(pMesh);
          flowParticles.push({
            mesh: pMesh,
            mat: pMat,
            curve,
            offset,
            speed: 0.28 + (cIdx % 2) * 0.04,
            fromStepIndex: fromIdx,
            toStepIndex: toIdx,
            baseScale: 1.0,
          });
        }
      });

      // Compute combined Box3 of valid step nodes for Auto-Fit Camera centering
      const fitBox = new THREE.Box3();
      worldGroup.updateMatrixWorld(true);
      stepNodes.forEach((node) => {
        const b = new THREE.Box3().setFromObject(node.group);
        if (
          !b.isEmpty() &&
          Number.isFinite(b.min.x) &&
          Number.isFinite(b.max.x) &&
          Number.isFinite(b.min.y) &&
          Number.isFinite(b.max.y) &&
          Number.isFinite(b.min.z) &&
          Number.isFinite(b.max.z)
        ) {
          fitBox.union(b);
        }
      });
      if (!fitBox.isEmpty()) {
        const center = new THREE.Vector3();
        const size = new THREE.Vector3();
        fitBox.getCenter(center);
        fitBox.getSize(size);
        autoFitBounds = { center, size };
      } else {
        autoFitBounds = null;
      }

      updateActiveRing(propsRef.current.activeStepIndex);
      applyXray(propsRef.current.xrayMode);
      if (!isSoftwareGl) {
        renderer.compile(scene, camera);
      }
    }

    function updateActiveRing(idx: number | null) {
      for (let i = 0; i < mapFloorHighlightPads.length; i++) {
        const p = mapFloorHighlightPads[i];
        p.mat.opacity = idx !== null && p.stepIndex === idx ? 0.22 : 0;
      }
      for (let i = 0; i < floorLabelEntries.length; i++) {
        const entry = floorLabelEntries[i];
        const nextScale = entry.resolvedScale * (idx !== null && entry.stepIndex === idx ? 1.07 : 1.0);
        entry.baseScale = nextScale;
        entry.mesh.scale.setScalar(nextScale);
      }

      if (idx === null) {
        activeRingGroup.visible = false;
        activeRingGroup2.visible = false;
        return;
      }
      const node = stepNodes.find((n) => n.index === idx);
      if (node && node.group.visible && propsRef.current.topic.mode === 'map' && dualOffsets) {
        // Dual-Map Sync Spot Highlight: illuminate the EXACT SAME (x, z) coordinate on BOTH boards!
        const sx = node.step.pos[0];
        const sz = node.step.pos[2];
        activeRingGroup.position.set(dualOffsets.beforeOffset[0] + sx, 0.09, dualOffsets.beforeOffset[1] + sz);
        activeRingGroup.visible = true;
        activeRingGroup2.position.set(dualOffsets.afterOffset[0] + sx, 0.09, dualOffsets.afterOffset[1] + sz);
        activeRingGroup2.visible = true;
        return;
      }
      activeRingGroup2.visible = false;
      if (!node || !node.group.visible) {
        activeRingGroup.visible = false;
        return;
      }
      activeRingGroup.position.set(node.worldOffsetX + node.step.pos[0], 0.06, node.worldOffsetZ + node.step.pos[2]);
      activeRingGroup.visible = true;
    }

    function computeOverviewPose(t: TopicSpec, mv: MapViewMode): { pos: THREE.Vector3; look: THREE.Vector3 } {
      const aspectScale = camera.aspect < 1.1 ? Math.min(2.2, 1.38 / Math.max(camera.aspect, 0.45)) : 1;

      if (t.mode === 'map' && mv === 'diff') {
        if (autoFitBounds && Number.isFinite(autoFitBounds.size.x) && autoFitBounds.size.length() > 1) {
          const { center, size } = autoFitBounds;
          const halfFovV = THREE.MathUtils.degToRad(camera.fov * 0.5);
          const halfFovH = Math.atan(Math.tan(halfFovV) * Math.max(camera.aspect, 0.55));
          const isVertical = dualOffsets?.layout === 'vertical';
          const padW = size.x * 0.52 + 2.2;
          const padD = size.z * 0.52 + 2.5;
          const distForW = (padW * 1.12) / Math.tan(halfFovH);
          const distForD = (padD * (isVertical ? 1.15 : 1.05)) / Math.tan(halfFovV);
          const dist = Math.max(24, distForW, distForD);
          return {
            pos: new THREE.Vector3(center.x, isVertical ? dist * 0.78 : dist * 0.62, center.z + dist * (isVertical ? 0.68 : 0.78)),
            look: new THREE.Vector3(center.x, 0.3, center.z),
          };
        }
        const diffAspect = camera.aspect < 1.35 ? 1.35 / Math.max(camera.aspect, 0.55) : 1;
        return {
          pos: new THREE.Vector3(0, 22.0 * Math.pow(diffAspect, 0.65), 34.0 * diffAspect),
          look: new THREE.Vector3(0, 0.4, 0),
        };
      }

      if (t.mode === 'map') {
        if (autoFitBounds && Number.isFinite(autoFitBounds.size.x) && autoFitBounds.size.length() > 1) {
          const { center, size } = autoFitBounds;
          const halfFovV = THREE.MathUtils.degToRad(camera.fov * 0.5);
          const halfFovH = Math.atan(Math.tan(halfFovV) * Math.max(camera.aspect, 0.55));
          const distForW = ((size.x * 0.52 + 1.8) * 1.08) / Math.tan(halfFovH);
          const distForD = ((size.z * 0.52 + 1.8) * 1.15) / Math.tan(halfFovV);
          const dist = Math.max(17, distForW, distForD);
          return {
            pos: new THREE.Vector3(center.x, dist * 0.66, center.z + dist * 0.72),
            look: new THREE.Vector3(center.x, 0.3, center.z),
          };
        }
        return {
          pos: new THREE.Vector3(0, 13.8 * Math.pow(aspectScale, 0.7), 13.2 * aspectScale),
          look: new THREE.Vector3(0, 0.4, 0),
        };
      }

      // Auto-Fit Camera directly from the measured Box3 of all valid step nodes
      if (autoFitBounds && Number.isFinite(autoFitBounds.size.x) && autoFitBounds.size.length() > 0.2) {
        const { center, size } = autoFitBounds;
        const halfFovV = THREE.MathUtils.degToRad(camera.fov * 0.5);
        const halfFovH = Math.atan(Math.tan(halfFovV) * Math.max(camera.aspect, 0.55));
        const halfW = Math.max(size.x * 0.5 + 0.85, 3.6);
        const halfH = Math.max(size.y * 0.5 + 1.0, 2.0);
        const halfD = Math.max(size.z * 0.5 + 0.85, 2.5);

        const distForW = (halfW * 1.15) / Math.tan(halfFovH);
        const distForH = (halfH * 1.38) / Math.tan(halfFovV);
        if (t.mode === 'linear' || t.mode === 'diagram') {
          const targetZ = Math.max(13.8, distForW, distForH) + halfD * 0.45;
          const targetY = Math.max(5.2, center.y + targetZ * 0.34);
          return {
            pos: new THREE.Vector3(center.x, targetY, center.z + targetZ),
            look: new THREE.Vector3(center.x, Math.max(0.75, center.y), center.z),
          };
        }
        const targetDist = Math.max(13.2, distForW, distForH, halfD * 2.1);
        return {
          pos: new THREE.Vector3(center.x, center.y + targetDist * 0.62, center.z + targetDist * 0.86),
          look: new THREE.Vector3(center.x, Math.max(0.75, center.y), center.z),
        };
      }

      let maxAbsX = 6.2;
      let maxTopY = 2.6;
      t.steps.forEach((s) => {
        maxAbsX = Math.max(maxAbsX, Math.abs(s.pos[0]) + 1.85);
        s.parts.forEach((p) => {
          maxTopY = Math.max(maxTopY, s.pos[1] + p.p[1] + Math.abs(p.s[1]) * 0.5);
        });
      });

      if (t.mode === 'linear' || t.mode === 'diagram') {
        const halfFovV = THREE.MathUtils.degToRad(camera.fov * 0.5);
        const halfFovH = Math.atan(Math.tan(halfFovV) * Math.max(camera.aspect, 0.55));
        const zForWidth = (maxAbsX * 1.1) / Math.tan(halfFovH);
        const targetZ = Math.max(14.6, zForWidth);
        const targetY = Math.max(5.8, targetZ * 0.34 + (maxTopY - 2.6) * 0.5);
        return {
          pos: new THREE.Vector3(0, targetY, targetZ),
          look: new THREE.Vector3(0, Math.min(1.45, maxTopY * 0.44), 0),
        };
      }
      return {
        pos: new THREE.Vector3(0, 9.7 * Math.pow(aspectScale, 0.65), 13.5 * aspectScale),
        look: new THREE.Vector3(0, 0.85, 0),
      };
    }

    function cancelCamera() {
      isCameraAnimatingRef.current = false;
    }

    function flyToStep(idx: number | null) {
      const t = propsRef.current.topic;
      const mv = propsRef.current.mapView;
      if (idx === null) {
        const overview = computeOverviewPose(t, mv);
        _targetPos.copy(overview.pos);
        _targetLook.copy(overview.look);
        isCameraAnimatingRef.current = true;
        updateActiveRing(null);
        return;
      }
      const node = stepNodes.find((n) => n.index === idx);
      if (!node) {
        const overview = computeOverviewPose(t, mv);
        _targetPos.copy(overview.pos);
        _targetLook.copy(overview.look);
      } else {
        const s = node.step;
        const hasDispensers = Boolean(s.inputs && s.inputs.length > 0 && t.mode !== 'map');
        const offset =
          s.camOffset ??
          (t.mode === 'map'
            ? [0, 7.4, 7.8]
            : hasDispensers
              ? [0.4, 5.1, 9.2]
              : [0.5, 4.4, 7.4]);
        const wx = node.worldOffsetX + s.pos[0];
        const wz = node.worldOffsetZ + s.pos[2];
        if (t.mode === 'map' && mv === 'diff' && dualOffsets) {
          // Keep BOTH boards visible when clicking a step in comparison mode for Sync Spot Highlight!
          const ov = computeOverviewPose(t, mv);
          _targetPos.copy(ov.pos);
          _targetLook.copy(ov.look);
        } else {
          _targetLook.set(wx, s.pos[1] + (hasDispensers ? 1.55 : 1.05), wz);
          _targetPos.set(wx + offset[0], s.pos[1] + offset[1], wz + offset[2]);
        }
      }
      isCameraAnimatingRef.current = true;
      updateActiveRing(idx);
    }

    function projectLabels() {
      // Master toggle guard: NEVER overwrite visibility back on when user turned labels off
      if (!showLabelsRef.current) return;

      const rectW = container!.clientWidth;
      const rectH = container!.clientHeight;
      if (rectW <= 0 || rectH <= 0) return;

      const currentMapView = propsRef.current.mapView;
      const currentMode = propsRef.current.topic.mode;
      const isSideBySide = currentMode === 'map' && currentMapView === 'diff';
      const selectedIdx = propsRef.current.activeStepIndex;
      const showAllInputs = showInputsRef.current;

      // Ensure camera world matrix is fresh before projecting 3D anchors to screen space
      camera.updateMatrixWorld();

      // Project floating North-edge year banners FIRST (used in side-by-side map comparison)
      const bannerRects: Array<{ left: number; right: number; top: number; bottom: number; isBanner?: boolean }> = [];
      const bannerRefs = [leftYearRef.current, rightYearRef.current];
      bannerRefs.forEach((el, idx) => {
        if (!el) return;
        const banner = yearBanners[idx];
        if (!banner || !isSideBySide) {
          el.style.opacity = '0';
          return;
        }
        _proj.copy(banner.anchor).project(camera);
        if (_proj.z > 1 || _proj.z < -1) {
          el.style.opacity = '0';
          return;
        }
        const x = (_proj.x * 0.5 + 0.5) * rectW;
        const y = (-_proj.y * 0.5 + 0.5) * rectH;
        const clampedBannerY = Math.max(92, y);
        const inView = x >= 24 && x <= rectW - 24 && y >= 24 && y <= rectH - 20;
        el.style.left = '0px';
        el.style.top = '0px';
        el.style.transform = `translate3d(${x.toFixed(1)}px, ${clampedBannerY.toFixed(1)}px, 0) translate(-50%, -100%)`;
        el.style.opacity = inView ? '1' : '0';
        if (inView) {
          const bw = Math.max(el.offsetWidth || 120, 100);
          const bh = Math.max(el.offsetHeight || 30, 26);
          bannerRects.push({
            left: x - bw * 0.5 - 8,
            right: x + bw * 0.5 + 8,
            top: clampedBannerY - bh - 6,
            bottom: clampedBannerY + 6,
            isBanner: true,
          });
        }
      });

      // In Maps mode:
      // - 'floor' style renders 3D CanvasTexture floor/roof decals only (zero floating HTML pills)
      // - 'floating' style renders ONE clean layer of floating mapLabels pills (no duplicate big step pills)
      if (currentMode === 'map') {
        Object.values(labelsRef.current).forEach((wrapper) => {
          if (wrapper) wrapper.style.visibility = 'hidden';
        });
        Object.values(inputCalloutRefs.current).forEach((el) => {
          if (el) el.style.visibility = 'hidden';
        });

        if (mapLabelStyleRef.current !== 'floating' || floatingMapNodes.length === 0) {
          Object.values(floatingMapLabelRefs.current).forEach((el) => {
            if (el) el.style.visibility = 'hidden';
          });
          return;
        }

        const activeFloatingKeys = new Set<string>();
        const floatingBoxes: Array<{ key: string; x: number; y: number; w: number; h: number }> = [];
        floatingMapNodes.forEach((node) => {
          const el = floatingMapLabelRefs.current[node.key];
          if (!el) return;
          activeFloatingKeys.add(node.key);
          _proj.copy(node.worldPos).project(camera);
          if (
            !Number.isFinite(_proj.x) ||
            !Number.isFinite(_proj.y) ||
            !Number.isFinite(_proj.z) ||
            _proj.z < -1 ||
            _proj.z > 1
          ) {
            el.style.visibility = 'hidden';
            return;
          }
          const x = (_proj.x * 0.5 + 0.5) * rectW;
          const y = (-_proj.y * 0.5 + 0.5) * rectH;
          if (!Number.isFinite(x) || !Number.isFinite(y)) {
            el.style.visibility = 'hidden';
            return;
          }
          const inner = el.firstElementChild as HTMLElement | null;
          floatingBoxes.push({
            key: node.key,
            x,
            y,
            w: Math.max(inner?.offsetWidth || 84, 52),
            h: Math.max(inner?.offsetHeight || 22, 18),
          });
        });

        const placedRects: Array<{ left: number; right: number; top: number; bottom: number; isBanner?: boolean }> = [...bannerRects];
        const minMapY = isSideBySide ? 104 : 62;
        const maxMapY = rectH - 44;
        floatingBoxes
          .sort((a, b) => a.y - b.y || a.x - b.x)
          .forEach(({ key, x, y, w, h }) => {
            const el = floatingMapLabelRefs.current[key];
            if (!el) return;
            const halfW = w * 0.5 + 4;
            let cx = Math.min(Math.max(x, halfW), Math.max(halfW, rectW - halfW));
            let cy = Math.max(minMapY, Math.min(maxMapY, y));
            const collidesAt = (tx: number, ty: number) => {
              const left = tx - w * 0.5 - 3;
              const right = tx + w * 0.5 + 3;
              const top = ty - h - 2;
              const bottom = ty + 2;
              for (let r = 0; r < placedRects.length; r++) {
                const pr = placedRects[r];
                if (left < pr.right && right > pr.left && top < pr.bottom && bottom > pr.top) {
                  return pr;
                }
              }
              return null;
            };

            for (let pass = 0; pass < 6; pass++) {
              const hit = collidesAt(cx, cy);
              if (!hit) break;
              const nextUp = hit.top - 4;
              const nextDown = hit.bottom + h + 4;
              const altRight = Math.min(rectW - halfW, cx + w * 0.78);
              const altLeft = Math.max(halfW, cx - w * 0.78);

              const candidates: Array<[number, number]> =
                hit.isBanner && y <= (hit.top + hit.bottom) * 0.5 + 14
                  ? [
                      [cx, nextUp],
                      [altRight, nextUp],
                      [altLeft, nextUp],
                      [altRight, cy],
                      [altLeft, cy],
                      [cx, nextDown],
                    ]
                  : [
                      [cx, nextDown],
                      [cx, nextUp],
                      [altRight, cy],
                      [altLeft, cy],
                      [altRight, nextUp],
                      [altLeft, nextUp],
                    ];

              const freeSpot = candidates.find(
                ([tx, ty]) => ty >= minMapY + h && ty <= maxMapY && !collidesAt(tx, ty),
              );
              if (freeSpot) {
                cx = freeSpot[0];
                cy = freeSpot[1];
                break;
              }

              if (hit.isBanner && y <= (hit.top + hit.bottom) * 0.5 + 14 && nextUp >= minMapY + h) {
                cy = nextUp;
              } else if (nextDown <= maxMapY) {
                cy = nextDown;
              } else if (nextUp >= minMapY + h) {
                cy = nextUp;
              } else {
                cy = Math.max(minMapY, cy - (h + 4));
              }
            }
            placedRects.push({
              left: cx - w * 0.5 - 3,
              right: cx + w * 0.5 + 3,
              top: cy - h - 2,
              bottom: cy + 2,
            });
            el.style.visibility = 'visible';
            el.style.transform = `translate3d(${Math.round(cx)}px, ${Math.round(cy)}px, 0)`;
          });

        Object.entries(floatingMapLabelRefs.current).forEach(([key, el]) => {
          if (!el) return;
          if (!activeFloatingKeys.has(key)) el.style.visibility = 'hidden';
        });
        return;
      }

      const activeIds = new Set<number>();
      for (let i = 0; i < stepNodes.length; i++) {
        activeIds.add(stepNodes[i].step.id);
      }

      // Hide only wrappers that are not rendered in the current filtered view (never flash visible wrappers)
      Object.entries(labelsRef.current).forEach(([idStr, wrapper]) => {
        if (!wrapper) return;
        if (!activeIds.has(Number(idStr))) {
          wrapper.style.visibility = 'hidden';
        }
      });

      const visibleBoxes: LabelBox[] = [];
      const screenCoords = new Map<number, { x: number; y: number }>();

      stepNodes.forEach(({ step, group, safeBadgeHeight, maxBadgeLimit }) => {
        const wrapper = labelsRef.current[step.id];
        if (!wrapper) return;

        group.getWorldPosition(_worldPos);
        _worldPos.y += clampBadgeHeight(safeBadgeHeight, maxBadgeLimit);
        _worldPos.project(camera);

        if (
          !Number.isFinite(_worldPos.x) ||
          !Number.isFinite(_worldPos.y) ||
          !Number.isFinite(_worldPos.z) ||
          _worldPos.z < -1 ||
          _worldPos.z > 1
        ) {
          wrapper.style.visibility = 'hidden';
          return;
        }

        const x = (_worldPos.x * 0.5 + 0.5) * rectW;
        const y = (-_worldPos.y * 0.5 + 0.5) * rectH;
        if (!Number.isFinite(x) || !Number.isFinite(y)) {
          wrapper.style.visibility = 'hidden';
          return;
        }

        screenCoords.set(step.id, { x, y });
        const pillEl = wrapper.firstElementChild as HTMLElement | null;
        visibleBoxes.push({
          id: step.id,
          x,
          y,
          w: Math.max(pillEl?.offsetWidth || wrapper.offsetWidth || 120, 82),
          h: Math.max(pillEl?.offsetHeight || wrapper.offsetHeight || 28, 24),
        });
      });

      const shifts = resolveLabelCollisions(visibleBoxes, isSideBySide ? 4 : 10, isSideBySide ? 4 : 6);

      const mainPillRects: Array<{ left: number; right: number; top: number; bottom: number }> = [...bannerRects];
      stepNodes.forEach(({ step }) => {
        const wrapper = labelsRef.current[step.id];
        const info = screenCoords.get(step.id);
        if (!wrapper || !info) return;

        const rawShiftY = shifts.get(step.id) ?? 0;
        const shiftY = isSideBySide ? Math.max(rawShiftY, -62) : rawShiftY;
        const pillEl = wrapper.firstElementChild as HTMLElement | null;
        const pillW = Math.max(pillEl?.offsetWidth || wrapper.offsetWidth || 110, 72);
        const pillH = Math.max(pillEl?.offsetHeight || wrapper.offsetHeight || 28, 24);
        const halfW = pillW * 0.5 + 6;
        let clampedX = Math.min(Math.max(info.x, halfW), Math.max(halfW, rectW - halfW));
        let clampedY = Math.max(isSideBySide ? 114 : 38, Math.min(rectH - 18, info.y + shiftY));

        // Ensure step pill clears BOTH North-edge year banners AND any previously placed step pill
        const findHit = (tx: number, ty: number) => {
          const pLeft = tx - pillW * 0.5 - 4;
          const pRight = tx + pillW * 0.5 + 4;
          const pTop = ty - pillH - 2;
          const pBottom = ty + 2;
          for (let b = 0; b < mainPillRects.length; b++) {
            const br = mainPillRects[b];
            if (pLeft < br.right && pRight > br.left && pTop < br.bottom && pBottom > br.top) {
              return br;
            }
          }
          return null;
        };

        for (let pass = 0; pass < 6; pass++) {
          const hit = findHit(clampedX, clampedY);
          if (!hit) break;
          const nextDown = hit.bottom + pillH + 5;
          if (nextDown <= rectH - 22) {
            clampedY = nextDown;
            continue;
          }
          const shiftRight = Math.min(rectW - halfW, clampedX + pillW * 0.55);
          if (!findHit(shiftRight, clampedY)) {
            clampedX = shiftRight;
            break;
          }
          const shiftLeft = Math.max(halfW, clampedX - pillW * 0.55);
          if (!findHit(shiftLeft, clampedY)) {
            clampedX = shiftLeft;
            break;
          }
          clampedY = Math.max(38, hit.top - 5);
        }

        wrapper.style.visibility = 'visible';
        wrapper.style.transform = `translate3d(${Math.round(clampedX)}px, ${Math.round(clampedY)}px, 0)`;

        // Track rendered pill bounds (bottom-centered at clampedX, clampedY) so later pills, callouts, and mini labels avoid it
        mainPillRects.push({
          left: clampedX - pillW * 0.5 - 6,
          right: clampedX + pillW * 0.5 + 6,
          top: clampedY - pillH - 4,
          bottom: clampedY + 6,
        });
      });

      // Project floating input dispenser & operating condition callouts (when focused or Đầu vào ON)
      const activeCalloutKeys = new Set<string>();
      const calloutBoxes: Array<LabelBox & { key: string; isCond: boolean }> = [];
      const calloutCoords = new Map<string, { x: number; y: number; isCond: boolean }>();
      let seqId = 1;

      dispenserEntries.forEach((entry) => {
          const shouldShow = showAllInputs || (selectedIdx !== null && entry.stepIndex === selectedIdx);
          if (!shouldShow) return;
          const key = `${entry.stepId}-in-${entry.inputIndex}`;
          const el = inputCalloutRefs.current[key];
          if (!el) return;
          activeCalloutKeys.add(key);

          entry.rig.group.getWorldPosition(_worldPos);
          // Anchor right beside/above the tilted vessel (below the elevated main step pill)
          _worldPos.y += 0.36;
          _worldPos.project(camera);
          if (
            !Number.isFinite(_worldPos.x) ||
            !Number.isFinite(_worldPos.y) ||
            !Number.isFinite(_worldPos.z) ||
            _worldPos.z < -1 ||
            _worldPos.z > 1
          ) {
            el.style.visibility = 'hidden';
            return;
          }
          const x = (_worldPos.x * 0.5 + 0.5) * rectW;
          const y = (-_worldPos.y * 0.5 + 0.5) * rectH;
          if (!Number.isFinite(x) || !Number.isFinite(y)) {
            el.style.visibility = 'hidden';
            return;
          }
          const id = seqId++;
          calloutCoords.set(key, { x, y, isCond: false });
          const inner = el.firstElementChild as HTMLElement | null;
          calloutBoxes.push({
            id,
            key,
            isCond: false,
            x,
            y,
            w: Math.max(inner?.offsetWidth || 104, 68),
            h: Math.max(inner?.offsetHeight || 22, 18),
          });
        });

        conditionAnchors.forEach((cond) => {
          const shouldShow = showAllInputs || (selectedIdx !== null && cond.stepIndex === selectedIdx);
          if (!shouldShow) return;
          const key = `${cond.stepId}-cond`;
          const el = inputCalloutRefs.current[key];
          if (!el) return;
          activeCalloutKeys.add(key);

          cond.group.getWorldPosition(_worldPos);
          _worldPos.add(cond.anchorLocal);
          _worldPos.project(camera);
          if (
            !Number.isFinite(_worldPos.x) ||
            !Number.isFinite(_worldPos.y) ||
            !Number.isFinite(_worldPos.z) ||
            _worldPos.z < -1 ||
            _worldPos.z > 1
          ) {
            el.style.visibility = 'hidden';
            return;
          }
          const x = (_worldPos.x * 0.5 + 0.5) * rectW;
          const y = (-_worldPos.y * 0.5 + 0.5) * rectH;
          if (!Number.isFinite(x) || !Number.isFinite(y)) {
            el.style.visibility = 'hidden';
            return;
          }
          const id = seqId++;
          calloutCoords.set(key, { x, y, isCond: true });
          const inner = el.firstElementChild as HTMLElement | null;
          calloutBoxes.push({
            id,
            key,
            isCond: true,
            x,
            y,
            w: Math.max(inner?.offsetWidth || 100, 68),
            h: Math.max(inner?.offsetHeight || 22, 18),
          });
        });

      // Place each callout cleanly: resolve collisions against main step pills FIRST (push DOWN below pills),
      // then prevent callout-vs-callout overlaps with downward stacking for compact readability.
      const placedRects = [...mainPillRects];
      calloutBoxes
        .sort((a, b) => a.y - b.y || a.x - b.x)
        .forEach(({ key, w, h, isCond }) => {
          const el = inputCalloutRefs.current[key];
          const info = calloutCoords.get(key);
          if (!el || !info) return;
          const halfW = w * 0.5 + 6;
          const cx = Math.min(Math.max(info.x, halfW), Math.max(halfW, rectW - halfW));
          let cy = Math.max(isCond ? 68 : 74, Math.min(rectH - 12, info.y));

          // Shift downward past any overlapping main pill or earlier callout (up to 4 passes)
          for (let pass = 0; pass < 4; pass++) {
            const top = isCond ? cy : cy - h;
            const bottom = isCond ? cy + h : cy;
            const left = cx - w * 0.5 - 4;
            const right = cx + w * 0.5 + 4;
            let hitBottom: number | null = null;
            for (let r = 0; r < placedRects.length; r++) {
              const pr = placedRects[r];
              if (left < pr.right && right > pr.left && top < pr.bottom && bottom > pr.top) {
                if (hitBottom === null || pr.bottom > hitBottom) hitBottom = pr.bottom;
              }
            }
            if (hitBottom === null) break;
            cy = isCond ? hitBottom + 4 : hitBottom + h + 4;
          }

          cy = Math.min(rectH - (isCond ? h + 8 : 10), cy);
          placedRects.push({
            left: cx - w * 0.5 - 4,
            right: cx + w * 0.5 + 4,
            top: isCond ? cy : cy - h,
            bottom: isCond ? cy + h : cy,
          });
          el.style.visibility = 'visible';
          el.style.transform = `translate3d(${Math.round(cx)}px, ${Math.round(cy)}px, 0)`;
        });

      Object.entries(inputCalloutRefs.current).forEach(([key, el]) => {
        if (!el) return;
        if (!activeCalloutKeys.has(key)) {
          el.style.visibility = 'hidden';
        }
      });
    }

    function afterDraw(cb: () => void) {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync ? gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0) : null;
      if (sync) gl.flush();
      const poll = () => {
        if (disposed) {
          if (sync) gl.deleteSync(sync);
          return;
        }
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

    function animateScene(dt: number) {
      elapsed += dt;
      const selectedIdx = propsRef.current.activeStepIndex;

      // 1. Pulsing glowing rotating ring(s) + room pads beneath active step (both boards in dual-map mode!)
      if (activeRingGroup.visible || activeRingGroup2.visible) {
        const pulseScale = 1.0 + Math.sin(elapsed * 3.2) * 0.08;
        outerGlowMat.opacity = 0.18 + Math.sin(elapsed * 3.2) * 0.14;
        innerRingMat.opacity = 0.72 + Math.sin(elapsed * 3.2) * 0.22;
        if (activeRingGroup.visible) {
          activeRingGroup.rotation.y = elapsed * 0.85;
          outerGlowMesh.scale.set(pulseScale, pulseScale, 1);
        }
        if (activeRingGroup2.visible) {
          activeRingGroup2.rotation.y = elapsed * 0.85;
          outerGlowMesh2.scale.set(pulseScale, pulseScale, 1);
        }
      }
      if (selectedIdx !== null && mapFloorHighlightPads.length > 0) {
        const padPulse = 0.18 + Math.sin(elapsed * 3.2) * 0.06;
        for (let i = 0; i < mapFloorHighlightPads.length; i++) {
          const pad = mapFloorHighlightPads[i];
          if (pad.stepIndex === selectedIdx) {
            pad.mat.opacity = padPulse;
          }
        }
      }

      // 2. Time Arrow pulse/glide on Side-by-Side Maps
      if (timeArrowUpdater) {
        timeArrowUpdater(elapsed);
      }

      // 3. Smart Ambient Life (pedestrians, students, cars, boats, farm animals) — always running 24/7
      for (let i = 0; i < ambientActors.length; i++) {
        ambientActors[i].update(elapsed);
      }

      // 4. Continuous part animations (1.6x speed & amplitude on selected step!)
      for (let i = 0; i < animatedParts.length; i++) {
        const a = animatedParts[i];
        const isFocused = selectedIdx !== null && a.stepIndex === selectedIdx;
        const mult = isFocused ? 1.6 : 1.0;
        const t = elapsed * mult + a.phase;

        switch (a.kind) {
          case 'spin':
            if (a.geoKind === 'gear') {
              a.mesh.rotation.z = a.baseRot.z + t * 1.65;
            } else {
              a.mesh.rotation.x = a.baseRot.x + t * 1.55;
            }
            break;
          case 'bob':
            a.mesh.position.y = a.basePos.y + Math.sin(t * 2.4) * (0.085 * mult);
            break;
          case 'sway':
            a.mesh.rotation.z = a.baseRot.z + Math.sin(t * 1.8) * (0.12 * mult);
            break;
          case 'flow':
            a.mesh.scale.y = a.baseScale.y * (0.86 + Math.sin(t * 4.2) * 0.15 * mult);
            break;
          case 'pulse': {
            const p = 1.0 + Math.sin(t * 3.0) * (0.09 * mult);
            a.mesh.scale.set(a.baseScale.x * p, a.baseScale.y * p, a.baseScale.z * p);
            if (a.mat && 'emissiveIntensity' in a.mat && a.baseEmissiveIntensity > 0) {
              a.mat.emissiveIntensity = a.baseEmissiveIntensity * (0.8 + Math.sin(t * 3.0) * 0.45 * mult);
            }
            break;
          }
          case 'rise': {
            const cycle = (t * 0.55) % 1;
            a.mesh.position.y = a.basePos.y + cycle * 0.55 * mult;
            const fade = Math.sin(cycle * Math.PI);
            a.mesh.scale.set(
              a.baseScale.x * (0.55 + fade * 0.55),
              a.baseScale.y * (0.55 + fade * 0.55),
              a.baseScale.z * (0.55 + fade * 0.55),
            );
            break;
          }
          case 'flow_drop': {
            const drop = (t * 0.85) % 1;
            a.mesh.position.y = a.basePos.y + (0.28 - drop * 0.58 * mult);
            break;
          }
        }
      }

      // 4b. Continuous 12 Kinetic Action Rigs (1.6x speed/amplitude on focused step!)
      for (let i = 0; i < actionRigEntries.length; i++) {
        const entry = actionRigEntries[i];
        const isFocused = selectedIdx !== null && entry.stepIndex === selectedIdx;
        entry.rig.update(elapsed, isFocused ? 1.6 : 1.0);
      }

      // 4b2. Continuous Universal Input Dispenser pouring simulations (1.6x speed on focused step!)
      for (let i = 0; i < dispenserEntries.length; i++) {
        const entry = dispenserEntries[i];
        const isFocused = selectedIdx !== null && entry.stepIndex === selectedIdx;
        entry.rig.update(elapsed, isFocused ? 1.6 : 1.0);
      }

      // 4c. Spinning wheels on standalone truck props
      for (let i = 0; i < wheelEntries.length; i++) {
        const w = wheelEntries[i];
        const isFocused = selectedIdx !== null && w.stepIndex === selectedIdx;
        w.wheel.rotation.z = -elapsed * (isFocused ? 5.2 : 3.0) - w.phase;
      }

      // 5. Subtle breathing float fallback for non-map steps with zero part animations
      for (let i = 0; i < stepNodes.length; i++) {
        const node = stepNodes[i];
        if (!node.hasPartAnim && node.group.visible && propsRef.current.topic.mode !== 'map') {
          const isFocused = selectedIdx !== null && node.index === selectedIdx;
          const amp = isFocused ? 0.055 : 0.032;
          const spd = isFocused ? 2.4 : 1.5;
          node.group.position.y = node.baseY + Math.sin(elapsed * spd + node.index * 1.1) * amp;
        }
      }

      // 6. Continuous Flow Particles along every connector curve
      for (let i = 0; i < flowParticles.length; i++) {
        const fp = flowParticles[i];
        const connectedToSelected =
          selectedIdx !== null &&
          (fp.fromStepIndex === selectedIdx || fp.toStepIndex === selectedIdx);
        const spd = fp.speed * (connectedToSelected ? 1.35 : 1.0);
        const u = (elapsed * spd + fp.offset) % 1;
        fp.curve.getPointAt(u, _flowPt);
        fp.mesh.position.copy(_flowPt);
        const arcScale = 0.56 + Math.sin(u * Math.PI) * 0.56;
        const focusScale = connectedToSelected ? 1.24 : 1.0;
        fp.mesh.scale.setScalar(fp.baseScale * arcScale * focusScale);
        fp.mat.emissiveIntensity = connectedToSelected ? 1.45 : 0.85;
      }
    }

    function tick() {
      if (disposed) return;
      const now = performance.now();
      const dt = Math.min((now - lastTime) / 1000, 0.1);
      lastTime = now;

      animateScene(propsRef.current.motionEnabled ? dt : 0);

      if (isCameraAnimatingRef.current) {
        const lambda = 6.5;
        camera.position.x = THREE.MathUtils.damp(camera.position.x, _targetPos.x, lambda, dt);
        camera.position.y = THREE.MathUtils.damp(camera.position.y, _targetPos.y, lambda, dt);
        camera.position.z = THREE.MathUtils.damp(camera.position.z, _targetPos.z, lambda, dt);
        controls.target.x = THREE.MathUtils.damp(controls.target.x, _targetLook.x, lambda, dt);
        controls.target.y = THREE.MathUtils.damp(controls.target.y, _targetLook.y, lambda, dt);
        controls.target.z = THREE.MathUtils.damp(controls.target.z, _targetLook.z, lambda, dt);

        if (
          camera.position.distanceToSquared(_targetPos) < 0.01 &&
          controls.target.distanceToSquared(_targetLook) < 0.005
        ) {
          isCameraAnimatingRef.current = false;
        }
      }

      const show3DFloorLabels = showLabelsRef.current && mapLabelStyleRef.current === 'floor';
      for (let i = 0; i < floorLabelGroups.length; i++) {
        floorLabelGroups[i].visible = show3DFloorLabels;
      }

      controls.update();
      renderer.render(scene, camera);
      projectLabels();

      if (isSoftwareGl) afterDraw(tick);
      else frameId = window.requestAnimationFrame(tick);
    }

    const onControlsStart = () => {
      isCameraAnimatingRef.current = false;
      propsRef.current.onUserInteract?.();
    };
    controls.addEventListener('start', onControlsStart);

    // Direct 3D Raycaster Click / Tap picking on Map rooms & floor labels (ignores drags >= 5px)
    const isObjectActuallyVisible = (obj: THREE.Object3D): boolean => {
      let cur: THREE.Object3D | null = obj;
      while (cur) {
        if (!cur.visible) return false;
        cur = cur.parent;
      }
      return true;
    };

    const pickMapStepIndex = (clientX: number, clientY: number): number | null => {
      if (propsRef.current.topic.mode !== 'map' || interactiveMapTargets.length === 0) return null;
      const rect = renderer.domElement.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return null;
      _rayMouse.x = ((clientX - rect.left) / rect.width) * 2 - 1;
      _rayMouse.y = -((clientY - rect.top) / rect.height) * 2 + 1;
      _raycaster.setFromCamera(_rayMouse, camera);
      const hits = _raycaster.intersectObjects(interactiveMapTargets, true);
      for (let i = 0; i < hits.length; i++) {
        if (!isObjectActuallyVisible(hits[i].object)) continue;
        let cur: THREE.Object3D | null = hits[i].object;
        while (cur) {
          if (typeof cur.userData?.stepIndex === 'number' && cur.userData.stepIndex >= 0) {
            return cur.userData.stepIndex;
          }
          cur = cur.parent;
        }
      }
      return null;
    };

    let pointerDownPos: { x: number; y: number } | null = null;
    let lastHoverCheck = 0;
    const onCanvasPointerDown = (e: PointerEvent) => {
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      pointerDownPos = { x: e.clientX, y: e.clientY };
    };
    const onCanvasPointerUp = (e: PointerEvent) => {
      if (!pointerDownPos) return;
      const dist = Math.hypot(e.clientX - pointerDownPos.x, e.clientY - pointerDownPos.y);
      pointerDownPos = null;
      if (dist >= 5) return;
      const pickedIdx = pickMapStepIndex(e.clientX, e.clientY);
      if (pickedIdx !== null) {
        propsRef.current.onSelectStep(pickedIdx);
      }
    };
    const onCanvasPointerMove = (e: PointerEvent) => {
      if (propsRef.current.topic.mode !== 'map') {
        if (renderer.domElement.style.cursor) renderer.domElement.style.cursor = '';
        return;
      }
      const now = performance.now();
      if (now - lastHoverCheck < 60) return;
      lastHoverCheck = now;
      const hitIdx = pickMapStepIndex(e.clientX, e.clientY);
      renderer.domElement.style.cursor = hitIdx !== null ? 'pointer' : '';
    };

    renderer.domElement.addEventListener('pointerdown', onCanvasPointerDown);
    renderer.domElement.addEventListener('pointerup', onCanvasPointerUp);
    renderer.domElement.addEventListener('pointermove', onCanvasPointerMove);

    const resizeObserver = new ResizeObserver(() => {
      if (disposed || !container) return;
      const w = Math.max(container.clientWidth, 1);
      const h = Math.max(container.clientHeight, 1);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
      renderer.render(scene, camera);
      projectLabels();
    });
    resizeObserver.observe(container);

    rebuildScene(
      propsRef.current.topic,
      propsRef.current.mapView,
      propsRef.current.mapLayout,
      propsRef.current.showMapDiff,
    );
    const initialPose = computeOverviewPose(propsRef.current.topic, propsRef.current.mapView);
    camera.position.copy(initialPose.pos);
    controls.target.copy(initialPose.look);
    controls.update();
    lastTime = performance.now();
    tick();

    engineRef.current = {
      rebuildScene,
      flyToStep,
      requestRender: () => {
        // 24/7 loop continuously renders next frame
      },
      updateActiveRing,
      applyXray,
      setLabelsVisible: (visible: boolean) => {
        const show3DFloorLabels = visible && mapLabelStyleRef.current === 'floor';
        for (let i = 0; i < floorLabelGroups.length; i++) {
          floorLabelGroups[i].visible = show3DFloorLabels;
        }
        renderer.render(scene, camera);
        projectLabels();
      },
      cancelCamera,
    };

    return () => {
      disposed = true;
      propsRef.current.onCanvasReady?.(null);
      window.cancelAnimationFrame(frameId);
      window.clearTimeout(frameId);
      resizeObserver.disconnect();
      controls.removeEventListener('start', onControlsStart);
      controls.dispose();
      renderer.domElement.removeEventListener('pointerdown', onCanvasPointerDown);
      renderer.domElement.removeEventListener('pointerup', onCanvasPointerUp);
      renderer.domElement.removeEventListener('pointermove', onCanvasPointerMove);
      renderer.domElement.style.cursor = '';
      renderer.domElement.removeEventListener('webglcontextlost', handleLost);
      renderer.domElement.removeEventListener('webglcontextrestored', handleRestored);
      clearWorld();
      geoCache.forEach((g) => g.dispose());
      matTexCache.forEach((t) => t?.dispose());
      propTexCache.dispose();
      stationPlinthGeo.dispose();
      stationPlinthMat.dispose();
      stationRimGeo.dispose();
      stationRimMat.dispose();
      detailPedestalGeo.dispose();
      detailRimGeo.dispose();
      detailRimMat.dispose();
      innerRingGeo.dispose();
      innerRingMat.dispose();
      outerGlowGeo.dispose();
      outerGlowMat.dispose();
      tickGeo.dispose();
      tickMat.dispose();
      shadowPlaneGeo.dispose();
      shadowPlaneMat.dispose();
      particleSphereGeo.dispose();
      contactShadowTex.dispose();
      envTex.dispose();
      renderer.dispose();
      if (container.contains(renderer.domElement)) {
        container.removeChild(renderer.domElement);
      }
      engineRef.current = null;
    };
    // Mount WebGL renderer once; updates flow through engineRef
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Rebuild geometry whenever topic, mapView, mapLayout, or showMapDiff changes
  useEffect(() => {
    engineRef.current?.rebuildScene(topic, mapView, mapLayout, showMapDiff);
  }, [topic, mapView, mapLayout, showMapDiff]);

  // Toggle X-Ray cutaway opacity live without rebuilding geometry
  useEffect(() => {
    engineRef.current?.applyXray(xrayMode);
  }, [xrayMode]);

  // Immediately sync master labels toggle & Floor/Floating style onto 3D floor decals and HTML overlays
  useEffect(() => {
    engineRef.current?.setLabelsVisible(showLabels);
    if (!showLabels) {
      Object.values(labelsRef.current).forEach((el) => {
        if (el) el.style.visibility = 'hidden';
      });
      Object.values(floatingMapLabelRefs.current).forEach((el) => {
        if (el) el.style.visibility = 'hidden';
      });
      Object.values(inputCalloutRefs.current).forEach((el) => {
        if (el) el.style.visibility = 'hidden';
      });
      if (leftYearRef.current) leftYearRef.current.style.opacity = '0';
      if (rightYearRef.current) rightYearRef.current.style.opacity = '0';
    } else if (mapLabelStyle === 'floor') {
      Object.values(floatingMapLabelRefs.current).forEach((el) => {
        if (el) el.style.visibility = 'hidden';
      });
    }
  }, [showLabels, showInputs, mapLabelStyle, topic.mode]);

  // Immediately cancel camera flying when user hits Pause / stops Auto-Tour
  useEffect(() => {
    if (cancelCameraTrigger > 0) {
      engineRef.current?.cancelCamera();
    }
  }, [cancelCameraTrigger]);

  // Smooth camera transition when focus, topic, mapView, or mapLayout changes
  useEffect(() => {
    if (focusTrigger === 0 && activeStepIndex === null) {
      engineRef.current?.updateActiveRing(null);
      return;
    }
    engineRef.current?.flyToStep(activeStepIndex);
  }, [activeStepIndex, focusTrigger, topic.id, mapView, mapLayout]);

  const yearBefore = topic.mapYears?.[0]?.trim() || '';
  const yearAfter = topic.mapYears?.[1]?.trim() || '';
  const beforeBannerText =
    yearBefore && !/^before$/i.test(yearBefore) ? `Before · ${yearBefore}` : 'Before';
  const afterBannerText =
    yearAfter && !/^after$/i.test(yearAfter) ? `After · ${yearAfter}` : 'After';
  const floatingItems =
    topic.mode === 'map' && mapLabelStyle === 'floating'
      ? buildFloatingMapItems(topic, mapView)
      : [];

  return (
    <div
      className="relative isolate flex-1 w-full h-full overflow-hidden min-h-[420px]"
      style={{ position: 'relative', isolation: 'isolate' }}
      data-topic-id={topic.id}
      data-map-view={mapView}
      data-map-label-style={topic.mode === 'map' ? mapLabelStyle : undefined}
      data-active-step={activeStepIndex === null ? 'overview' : String(topic.steps[activeStepIndex]?.id ?? '')}
      data-flow-active={motionEnabled ? 'true' : 'false'}
      data-labels-visible={showLabels ? 'true' : 'false'}
    >
      <div
        ref={mountRef}
        className="absolute inset-0 w-full h-full"
        style={{ zIndex: 1 }}
      />

      {contextLost && (
        <div className="absolute inset-0 z-50 flex items-center justify-center bg-[#f4f2ee]/95 p-6 text-center">
          <div className="max-w-sm space-y-2">
            <p className="font-bold text-stone-900">Trình dựng 3D đang tạm dừng</p>
            <p className="text-sm text-stone-600">
              Bộ nhớ đồ họa WebGL bị gián đoạn. Vui lòng tải lại trang để khôi phục mô hình 3D.
            </p>
          </div>
        </div>
      )}

      {/* Side-by-side Year Banners (visible only in Map 'diff' mode) */}
      <div
        className="absolute inset-0 pointer-events-none z-20"
        style={{ display: showLabels ? 'block' : 'none' }}
      >
        <div
          ref={leftYearRef}
          style={{ opacity: 0, left: 0, top: 0, transform: 'translate3d(0, 0, 0) translate(-50%, -100%)' }}
          className="absolute px-3.5 py-1 rounded-full bg-slate-800 text-white text-xs sm:text-sm font-extrabold shadow-md tracking-wide whitespace-nowrap border-2 border-white"
        >
          {beforeBannerText}
        </div>
        <div
          ref={rightYearRef}
          style={{ opacity: 0, left: 0, top: 0, transform: 'translate3d(0, 0, 0) translate(-50%, -100%)' }}
          className="absolute px-3.5 py-1 rounded-full bg-[#b83b1a] text-white text-xs sm:text-sm font-extrabold shadow-md tracking-wide whitespace-nowrap border-2 border-white"
        >
          {afterBannerText}
        </div>
      </div>

      {/* Smart Floating Input Dispenser & Operating Condition Callouts (z-28, strictly gated by master showLabels) */}
      <div
        id="inputCalloutsLayer"
        aria-hidden={!showLabels}
        style={{
          position: 'absolute',
          inset: 0,
          zIndex: 28,
          pointerEvents: 'none',
          overflow: 'hidden',
          display: showLabels ? 'block' : 'none',
        }}
      >
        {topic.mode !== 'map' &&
          topic.steps.map((step) => (
            <div key={`callouts-${topic.id}-${step.id}`}>
              {(step.inputs ?? []).map((inp, inputIdx) => {
                const key = `${step.id}-in-${inputIdx}`;
                return (
                  <div
                    key={key}
                    ref={(el) => {
                      inputCalloutRefs.current[key] = el;
                    }}
                    className="input-callout-wrapper"
                    style={{ visibility: 'hidden' }}
                  >
                    <div
                      style={{ transform: 'translate(-50%, -100%)' }}
                      className="flex items-center gap-1 px-2 py-0.5 rounded-full bg-white/95 border border-stone-300 shadow-xs text-[10px] font-semibold text-stone-800 whitespace-nowrap"
                    >
                      <span
                        className="w-2 h-2 rounded-full border border-stone-400/50 shrink-0"
                        style={{ backgroundColor: inp.color }}
                      />
                      <span className="text-sky-800 font-bold">+</span>
                      {inp.amount && <span className="text-stone-500 font-medium">{inp.amount}</span>}
                      <span>{inp.name}</span>
                    </div>
                  </div>
                );
              })}
              {step.conditions && step.conditions.length > 0 && (
                <div
                  key={`${step.id}-cond`}
                  ref={(el) => {
                    inputCalloutRefs.current[`${step.id}-cond`] = el;
                  }}
                  className="input-callout-wrapper"
                  style={{ visibility: 'hidden' }}
                >
                  <div
                    style={{ transform: 'translate(-50%, 0%)' }}
                    className="flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-50/95 border border-amber-300 shadow-xs text-[10px] font-bold text-amber-950 whitespace-nowrap"
                  >
                    <Flame className="w-2.5 h-2.5 text-amber-600 shrink-0" />
                    <span>{step.conditions.join(' · ')}</span>
                  </div>
                </div>
              )}
            </div>
          ))}
      </div>

      {/* Single-Layer Floating Map Pills (strictly mutually exclusive with 3D Floor Decals) */}
      <div
        id="floatingMapLabelsLayer"
        aria-hidden={!showLabels || topic.mode !== 'map' || mapLabelStyle !== 'floating'}
        style={{
          position: 'absolute',
          inset: 0,
          zIndex: 29,
          pointerEvents: 'none',
          overflow: 'hidden',
          display: showLabels && topic.mode === 'map' && mapLabelStyle === 'floating' ? 'block' : 'none',
        }}
      >
        {floatingItems.map((item) => {
          const isSelected = item.stepIndex >= 0 && activeStepIndex === item.stepIndex;
          const dotColor = CHANGE_TYPE_META[item.changeType]?.color ?? '#94a3b8';
          return (
            <div
              key={`floatlbl-${topic.id}-${item.key}`}
              ref={(el) => {
                floatingMapLabelRefs.current[item.key] = el;
              }}
              style={{
                position: 'absolute',
                top: 0,
                left: 0,
                pointerEvents: 'none',
                willChange: 'transform',
                visibility: 'hidden',
              }}
              className={isSelected ? 'z-40' : 'z-20'}
            >
              <button
                type="button"
                onClick={() => {
                  if (item.stepIndex >= 0) onSelectStep(item.stepIndex);
                }}
                style={{
                  pointerEvents: item.stepIndex >= 0 ? 'auto' : 'none',
                  transform: 'translate(-50%, -100%)',
                }}
                className={`floating-map-pill inline-flex items-center gap-1.5 px-2 py-1 rounded-full border shadow-sm text-[11px] leading-none font-semibold whitespace-nowrap transition-colors ${
                  isSelected
                    ? 'bg-orange-50 border-[#b83b1a] text-[#9a3412] ring-2 ring-orange-200/90'
                    : 'bg-white/95 border-stone-300/95 text-stone-800'
                } ${item.stepIndex >= 0 ? 'hover:border-[#b83b1a] hover:bg-orange-50 cursor-pointer' : ''}`}
              >
                <span
                  className="w-2 h-2 rounded-full shrink-0"
                  style={{ backgroundColor: dotColor }}
                />
                {item.stepNumber !== null && (
                  <span className="inline-flex items-center justify-center w-3.5 h-3.5 rounded-full bg-[#b83b1a] text-white font-mono tabular-nums text-[9px] font-bold shrink-0">
                    {item.stepNumber}
                  </span>
                )}
                <span>{item.text}</span>
              </button>
            </div>
          );
        })}
      </div>

      {/* Decoupled 2-Element Floating Step Labels Overlay (Process/Diagram modes only) */}
      <div
        id="labelsLayer"
        aria-hidden={!showLabels || topic.mode === 'map'}
        style={{
          position: 'absolute',
          inset: 0,
          zIndex: 30,
          pointerEvents: 'none',
          overflow: 'hidden',
          display: showLabels && topic.mode !== 'map' ? 'block' : 'none',
        }}
      >
        {topic.mode !== 'map' &&
          topic.steps.map((step, idx) => {
            const isActive = activeStepIndex === idx;
            const summaryText =
              activeStepIndex === null && !showInputs
                ? formatInputSummaryLine(step)
                : null;
            return (
              <div
                key={`${topic.id}-${step.id}`}
                ref={(el) => {
                  labelsRef.current[step.id] = el;
                }}
                className={`label-3d-wrapper ${isActive ? 'z-40' : 'z-30'}`}
              >
                <button
                  type="button"
                  onClick={() => onSelectStep(idx)}
                  aria-label={`Xem bước ${idx + 1}: ${step.label}`}
                  className={`label-3d flex items-center rounded-full bg-white/95 border border-stone-300 shadow-sm font-semibold text-stone-800 hover:bg-orange-50 hover:border-[#c8431b] px-2.5 py-1 text-xs gap-1.5 ${
                    isActive ? 'active' : ''
                  }`}
                >
                  <span className="badge-num font-mono tabular-nums inline-flex items-center justify-center rounded-full bg-[#b83b1a] text-white font-bold w-4 h-4 text-[10px]">
                    {idx + 1}
                  </span>
                  <span>{step.label}</span>
                </button>
                {summaryText && (
                  <div
                    style={{
                      position: 'absolute',
                      left: 0,
                      top: 0,
                      transform: 'translate(-50%, 3px)',
                      pointerEvents: 'none',
                    }}
                    className="px-1.5 py-px rounded bg-white/90 border border-stone-200/90 text-[9.5px] font-semibold text-stone-600 whitespace-nowrap shadow-xs"
                  >
                    {summaryText}
                  </div>
                )}
              </div>
            );
          })}
      </div>

      {/* Compact Map Key + 4-color Visual Diff Legend in 100% English */}
      {((topic.mode === 'map' && (showMapDiff || (topic.mapLegend && topic.mapLegend.length > 0))) ||
        (topic.mode === 'diagram' && topic.mapLegend && topic.mapLegend.length > 0)) && (
        <div className="absolute bottom-3 right-3 z-30 flex flex-wrap items-center justify-end gap-2 pointer-events-none max-w-[calc(100%-24px)]">
          {topic.mapLegend && topic.mapLegend.length > 0 && (
            <div
              data-testid="map-key-legend"
              className="bg-white/94 border border-stone-300/90 rounded-lg px-2.5 py-1.5 shadow-sm flex flex-wrap items-center gap-x-3 gap-y-1 text-[10.5px] font-semibold text-stone-700"
            >
              {topic.mapLegend.map((item) => (
                <span key={item.label} className="inline-flex items-center gap-1.5 whitespace-nowrap">
                  {item.style === 'dashed' && (
                    <svg width="22" height="8" viewBox="0 0 22 8" aria-hidden="true">
                      <line
                        x1="0"
                        y1="4"
                        x2="22"
                        y2="4"
                        stroke={item.color}
                        strokeWidth="2.4"
                        strokeDasharray="4 3"
                      />
                    </svg>
                  )}
                  {item.style === 'solid' && (
                    <svg width="22" height="8" viewBox="0 0 22 8" aria-hidden="true">
                      <line x1="0" y1="4" x2="22" y2="4" stroke={item.color} strokeWidth="2.8" />
                    </svg>
                  )}
                  {item.style === 'double_line' && (
                    <svg width="22" height="8" viewBox="0 0 22 8" aria-hidden="true">
                      <line x1="0" y1="2" x2="22" y2="2" stroke={item.color} strokeWidth="1.6" />
                      <line x1="0" y1="6" x2="22" y2="6" stroke={item.color} strokeWidth="1.6" />
                    </svg>
                  )}
                  {item.style === 'water_zone' && (
                    <span
                      className="w-3 h-2.5 rounded-xs border border-sky-400/70 shrink-0"
                      style={{ backgroundColor: item.color }}
                    />
                  )}
                  <span>{item.label}</span>
                </span>
              ))}
            </div>
          )}
          {topic.mode === 'map' && showMapDiff && (
            <div
              data-testid="map-diff-legend"
              className="bg-white/92 border border-stone-300/90 rounded-lg px-2.5 py-1.5 shadow-sm flex flex-wrap items-center gap-x-3 gap-y-1 text-[10.5px] font-semibold text-stone-700"
            >
              {(['removed', 'added', 'expanded', 'unchanged'] as ChangeType[]).map((ct) => (
                <span key={ct} className="inline-flex items-center gap-1 whitespace-nowrap">
                  <span
                    className="w-2.5 h-2.5 rounded-xs shrink-0"
                    style={{ backgroundColor: CHANGE_TYPE_META[ct].color }}
                  />
                  <span>{CHANGE_TYPE_META[ct].shortEn}</span>
                </span>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

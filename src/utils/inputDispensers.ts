import * as THREE from 'three';
import type { StepInputSpec } from '../types/topic';
import type { DisposableBag } from './mapProps';

export interface InputDispenserRig {
  group: THREE.Group;
  input: StepInputSpec;
  anchorLocal: THREE.Vector3;
  update: (elapsed: number, speedMult: number) => void;
}

function safeColor(hex: string | undefined, fallback: number): THREE.Color {
  try {
    return new THREE.Color(hex || fallback);
  } catch {
    return new THREE.Color(fallback);
  }
}

/**
 * Builds an animated 3D dispenser rig positioned cleanly above a Process/Diagram station
 * for each ingredient/add-in in `step.inputs`:
 * - liquid: tilted translucent measuring cup with handle + coloured meniscus pouring droplets
 * - powder: tilted kraft pouch/scoop pouring fine granular powder stream
 * - solid: angled metallic hopper chute dropping chunky tumbling pieces
 * - gas: curved brass nozzle releasing gently rising mist puffs
 */
export function buildInputDispensers(
  inputs: StepInputSpec[],
  stepGroup: THREE.Group,
  baseTopY: number,
  bag: DisposableBag,
  isSoftwareGl: boolean,
): InputDispenserRig[] {
  if (!inputs || inputs.length === 0) return [];
  const list = inputs.slice(0, 4);
  const count = list.length;

  const rigs: InputDispenserRig[] = [];
  const mountY = Math.min(3.55, Math.max(2.05, baseTopY + 0.85));
  const spacing = count === 1 ? 0 : count === 2 ? 1.55 : count === 3 ? 1.32 : 1.1;

  // Shared materials cached per station call
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0xeff6ff,
    roughness: 0.1,
    metalness: 0.04,
    transparent: true,
    opacity: 0.44,
    depthWrite: false,
  });
  const metalMat = new THREE.MeshStandardMaterial({
    color: 0x64748b,
    roughness: 0.34,
    metalness: 0.72,
  });
  const brassMat = new THREE.MeshStandardMaterial({
    color: 0xb45309,
    roughness: 0.28,
    metalness: 0.76,
  });
  const paperMat = new THREE.MeshStandardMaterial({
    color: 0xede5d3,
    roughness: 0.86,
    metalness: 0.02,
  });
  const dropGeo = new THREE.SphereGeometry(0.052, 8, 8);
  const grainGeo = new THREE.DodecahedronGeometry(0.036, 0);
  const solidChunkGeo = new THREE.BoxGeometry(0.085, 0.068, 0.08);
  const gasPuffGeo = new THREE.SphereGeometry(0.08, 8, 8);
  bag.mats.push(glassMat, metalMat, brassMat, paperMat);
  bag.geos.push(dropGeo, grainGeo, solidChunkGeo, gasPuffGeo);

  const cupProfile = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(0.18, 0.0),
    new THREE.Vector2(0.24, 0.34),
    new THREE.Vector2(0.26, 0.4),
    new THREE.Vector2(0.22, 0.4),
    new THREE.Vector2(0.17, 0.05),
    new THREE.Vector2(0.0, 0.05),
  ];
  const cupGeo = new THREE.LatheGeometry(cupProfile, 16);
  const handleGeo = new THREE.TorusGeometry(0.11, 0.022, 8, 14, Math.PI);
  const liqFillGeo = new THREE.CylinderGeometry(0.2, 0.16, 0.22, 14);
  const bagBodyGeo = new THREE.CylinderGeometry(0.12, 0.22, 0.42, 10);
  const scoopChuteGeo = new THREE.BoxGeometry(0.14, 0.04, 0.24);
  const hopperGeo = new THREE.CylinderGeometry(0.28, 0.1, 0.34, 4);
  const nozzlePipeGeo = new THREE.CylinderGeometry(0.055, 0.055, 0.38, 10);
  bag.geos.push(cupGeo, handleGeo, liqFillGeo, bagBodyGeo, scoopChuteGeo, hopperGeo, nozzlePipeGeo);

  list.forEach((input, idx) => {
    const holder = new THREE.Group();
    const offsetX = (idx - (count - 1) / 2) * spacing;
    const arcZ = count >= 3 ? -Math.abs(offsetX) * 0.18 + 0.15 : 0.18;
    const anchorX = offsetX;
    const anchorZ = arcZ;
    holder.position.set(anchorX, mountY, anchorZ);

    const tint = safeColor(input.color, 0x94a3b8);
    const particleMat = new THREE.MeshStandardMaterial({
      color: tint,
      roughness: input.visualType === 'liquid' ? 0.16 : input.visualType === 'powder' ? 0.92 : 0.55,
      metalness: input.visualType === 'liquid' ? 0.12 : 0.05,
      transparent: input.visualType === 'gas' || input.visualType === 'liquid',
      opacity: input.visualType === 'gas' ? 0.55 : input.visualType === 'liquid' ? 0.88 : 1,
      depthWrite: input.visualType !== 'gas',
    });
    bag.mats.push(particleMat);

    // Tilt inward toward center of vessel
    const tiltDir = offsetX > 0.05 ? 1 : offsetX < -0.05 ? -1 : -1;
    const vesselPivot = new THREE.Group();
    vesselPivot.rotation.z = tiltDir * 0.58;
    holder.add(vesselPivot);

    if (input.visualType === 'liquid') {
      const cup = new THREE.Mesh(cupGeo, glassMat);
      cup.position.y = -0.18;
      vesselPivot.add(cup);

      const handle = new THREE.Mesh(handleGeo, glassMat);
      handle.position.set(tiltDir * 0.22, 0.04, 0);
      handle.rotation.z = tiltDir > 0 ? -Math.PI / 2 : Math.PI / 2;
      vesselPivot.add(handle);

      const fill = new THREE.Mesh(liqFillGeo, particleMat);
      fill.position.y = -0.03;
      vesselPivot.add(fill);
    } else if (input.visualType === 'powder') {
      const pouch = new THREE.Mesh(bagBodyGeo, paperMat);
      pouch.position.y = 0.04;
      if (!isSoftwareGl) pouch.castShadow = true;
      vesselPivot.add(pouch);

      const scoop = new THREE.Mesh(scoopChuteGeo, metalMat);
      scoop.position.set(-tiltDir * 0.08, -0.18, 0);
      scoop.rotation.z = tiltDir * 0.4;
      vesselPivot.add(scoop);

      const band = new THREE.Mesh(
        new THREE.CylinderGeometry(0.185, 0.205, 0.08, 10),
        particleMat,
      );
      bag.geos.push(band.geometry);
      band.position.y = -0.02;
      vesselPivot.add(band);
    } else if (input.visualType === 'solid') {
      const hopper = new THREE.Mesh(hopperGeo, metalMat);
      hopper.rotation.y = Math.PI / 4;
      if (!isSoftwareGl) hopper.castShadow = true;
      vesselPivot.add(hopper);

      const rim = new THREE.Mesh(
        new THREE.BoxGeometry(0.42, 0.05, 0.42),
        particleMat,
      );
      bag.geos.push(rim.geometry);
      rim.position.y = 0.16;
      vesselPivot.add(rim);
    } else {
      // gas nozzle
      const pipe = new THREE.Mesh(nozzlePipeGeo, brassMat);
      pipe.position.y = 0.05;
      vesselPivot.add(pipe);
      const collar = new THREE.Mesh(
        new THREE.CylinderGeometry(0.09, 0.06, 0.08, 10),
        metalMat,
      );
      bag.geos.push(collar.geometry);
      collar.position.y = -0.14;
      vesselPivot.add(collar);
    }

    // Animated pouring particles (fall toward baseTopY; gas drifts upward)
    const particleCount = input.visualType === 'powder' ? 10 : input.visualType === 'gas' ? 6 : 7;
    const dropSpan = Math.max(0.75, mountY - Math.max(0.65, baseTopY - 0.15));
    const particles: Array<{ mesh: THREE.Mesh; offset: number; jitterX: number; jitterZ: number }> = [];
    const pGeo =
      input.visualType === 'liquid'
        ? dropGeo
        : input.visualType === 'powder'
          ? grainGeo
          : input.visualType === 'solid'
            ? solidChunkGeo
            : gasPuffGeo;

    for (let k = 0; k < particleCount; k++) {
      const m = new THREE.Mesh(pGeo, particleMat);
      const jx = Math.sin(k * 2.3 + idx) * (input.visualType === 'powder' ? 0.09 : 0.05);
      const jz = Math.cos(k * 1.9 + idx) * (input.visualType === 'powder' ? 0.09 : 0.05);
      holder.add(m);
      particles.push({ mesh: m, offset: k / particleCount, jitterX: jx, jitterZ: jz });
    }

    stepGroup.add(holder);

    // Local label anchor slightly above the tilted container
    const anchorLocal = new THREE.Vector3(anchorX, mountY + 0.48, anchorZ);
    const baseTilt = vesselPivot.rotation.z;
    const phase = idx * 0.9;

    const update = (elapsed: number, speedMult: number) => {
      const t = elapsed * speedMult + phase;
      vesselPivot.rotation.z = baseTilt + Math.sin(t * 2.2) * (input.visualType === 'gas' ? 0.04 : 0.11);

      const pourOriginX = -tiltDir * 0.16;
      for (let i = 0; i < particles.length; i++) {
        const pt = particles[i];
        if (input.visualType === 'gas') {
          const u = (t * 0.65 + pt.offset) % 1;
          pt.mesh.position.set(
            pourOriginX + pt.jitterX * (1 + u * 2.2) + Math.sin(t * 3 + i) * 0.06,
            -0.2 + u * 0.85,
            pt.jitterZ * (1 + u * 2.2),
          );
          const sc = 0.55 + Math.sin(u * Math.PI) * 0.9;
          pt.mesh.scale.setScalar(sc);
        } else {
          const spd = input.visualType === 'liquid' ? 1.15 : input.visualType === 'powder' ? 0.9 : 0.72;
          const u = (t * spd + pt.offset) % 1;
          const spread = input.visualType === 'powder' ? u * 1.4 : u * 0.45;
          pt.mesh.position.set(
            pourOriginX * (1 - u * 0.65) + pt.jitterX * spread,
            -0.22 - u * dropSpan,
            pt.jitterZ * spread,
          );
          if (input.visualType === 'solid') {
            pt.mesh.rotation.set(t * 2.5 + i, t * 1.8, i);
          } else if (input.visualType === 'liquid') {
            pt.mesh.scale.set(0.85, 1.35 + u * 0.4, 0.85);
          } else {
            pt.mesh.scale.setScalar(0.75 + (1 - u) * 0.35);
          }
        }
      }
    };

    rigs.push({ group: holder, input, anchorLocal, update });
  });

  return rigs;
}

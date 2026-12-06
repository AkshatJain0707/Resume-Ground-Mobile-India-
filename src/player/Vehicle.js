import * as THREE from 'three';
import { Terrain } from '../world/Terrain.js';
import { WORLD_PLAY_LIMIT } from '../resume/Stations.config.js';

export class Vehicle {
  constructor(scene) {
    this.scene = scene;
    this.mounted = false;
    this.pos = new THREE.Vector3(10, Terrain.getHeightAt(10, 14), 14);
    this.yaw = Math.PI;
    this.speed = 0;
    this.disposables = [];

    this.group = new THREE.Group();
    const hullGeo = new THREE.BoxGeometry(1.22, 0.36, 2.55);
    const hullMat = new THREE.MeshStandardMaterial({ color: 0x152238, roughness: 0.35, metalness: 0.72 });
    const alloyMat = new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.24, metalness: 0.88 });
    const canopyMat = new THREE.MeshPhysicalMaterial({
      color: 0x0b1526,
      roughness: 0.1,
      metalness: 0.4,
      clearcoat: 1.0,
    });
    const trimMat = new THREE.MeshStandardMaterial({
      color: 0x22e6ff,
      emissive: 0x22e6ff,
      emissiveIntensity: 1.7,
    });

    const hull = new THREE.Mesh(hullGeo, hullMat);
    hull.castShadow = true;
    const noseGeo = new THREE.BoxGeometry(0.92, 0.26, 0.75);
    const nose = new THREE.Mesh(noseGeo, alloyMat);
    nose.position.set(0, -0.02, -1.48);
    nose.rotation.x = -0.14;
    const canopyGeo = new THREE.BoxGeometry(0.76, 0.28, 1.05);
    const canopy = new THREE.Mesh(canopyGeo, canopyMat);
    canopy.position.set(0, 0.24, -0.15);
    canopy.rotation.x = -0.12;
    const trimGeo = new THREE.BoxGeometry(1.26, 0.05, 2.3);
    const trim = new THREE.Mesh(trimGeo, trimMat);
    trim.position.y = 0.04;

    const podGeo = new THREE.BoxGeometry(0.32, 0.28, 1.9);
    const padGeo = new THREE.BoxGeometry(0.28, 0.05, 0.7);
    this.group.add(hull, nose, canopy, trim);
    for (const sx of [-0.74, 0.74]) {
      const pod = new THREE.Mesh(podGeo, alloyMat);
      pod.position.set(sx, -0.03, 0.08);
      pod.castShadow = true;
      const glow = new THREE.Mesh(padGeo, trimMat);
      glow.position.set(sx, -0.18, -0.2);
      this.group.add(pod, glow);
    }

    this.group.position.set(this.pos.x, this.pos.y + 0.38, this.pos.z);
    scene.add(this.group);

    this.disposables.push(hullGeo, hullMat, alloyMat, canopyMat, trimMat, noseGeo, canopyGeo, trimGeo, podGeo, padGeo);
  }

  canMount(playerPos) {
    return !this.mounted && Math.hypot(playerPos.x - this.pos.x, playerPos.z - this.pos.z) <= 2.6;
  }

  toggleMount(playerCtrl) {
    this.mounted = !this.mounted;
    if (!this.mounted) {
      playerCtrl.setPosition(this.pos.x + 1.4, Terrain.getHeightAt(this.pos.x + 1.4, this.pos.z) + 0.1, this.pos.z);
      this.speed = 0;
    }
    return this.mounted;
  }

  update(dt, inputData, playerCtrl, camYaw) {
    if (!this.mounted) return false;
    const accel = inputData.moveY * 28;
    this.speed = THREE.MathUtils.clamp(this.speed + accel * dt, -8, 18.0);
    if (Math.abs(inputData.moveY) < 0.05) {
      this.speed *= Math.exp(-4 * dt);
    }
    this.yaw -= inputData.moveX * 2.2 * dt;
    if (Math.abs(inputData.moveY) > 0.1 && Math.abs(inputData.moveX) < 0.1) {
      let diff = camYaw - this.yaw;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      this.yaw += diff * 1.5 * dt;
    }

    this.pos.x = THREE.MathUtils.clamp(this.pos.x - Math.sin(this.yaw) * this.speed * dt, -WORLD_PLAY_LIMIT, WORLD_PLAY_LIMIT);
    this.pos.z = THREE.MathUtils.clamp(this.pos.z - Math.cos(this.yaw) * this.speed * dt, -WORLD_PLAY_LIMIT, WORLD_PLAY_LIMIT);
    this.pos.y = Terrain.getHeightAt(this.pos.x, this.pos.z);

    this.group.position.set(this.pos.x, this.pos.y + 0.42, this.pos.z);
    this.group.rotation.y = this.yaw;

    playerCtrl.setPosition(this.pos.x, this.pos.y + 0.55, this.pos.z);
    playerCtrl.yaw = this.yaw + Math.PI;
    return true;
  }

  dispose() {
    this.scene.remove(this.group);
    for (const d of this.disposables) d.dispose();
  }
}

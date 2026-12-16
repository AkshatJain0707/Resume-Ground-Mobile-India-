import * as THREE from 'three';
import { LOOT_SPAWN_MARKERS } from '../resume/Stations.config.js';
import { Terrain } from './Terrain.js';

export const LOOT_TYPES = {
  chip: { name: 'Data Chip', color: 0x22e6ff, auto: true, xp: 10 },
  ammo: { name: 'Ammo Cell', color: 0x37ff8b, auto: true, rifle: 30, pistol: 24 },
  medkit: { name: 'Audit Pack', color: 0xff3df0, auto: false, heal: 40, useTime: 3.0 },
  shield: { name: 'Shield Cell', color: 0x38bdf8, auto: false, shield: 25, useTime: 2.0 },
  upgrade: { name: 'Scanner Upgrade', color: 0xffd24a, auto: false, reloadBonus: 0.1 },
};

export class Loot {
  constructor(scene, events) {
    this.scene = scene;
    this.events = events;
    this.items = [];
    this.disposables = [];

    this.chipGeo = new THREE.OctahedronGeometry(0.24, 0);
    this.boxGeo = new THREE.BoxGeometry(0.42, 0.28, 0.34);
    this.haloGeo = new THREE.TorusGeometry(0.32, 0.02, 6, 20);
    this.beamGeo = new THREE.CylinderGeometry(0.05, 0.24, 1.9, 10, 1, true);
    this.outlineGeo = new THREE.RingGeometry(0.45, 0.56, 24);
    this.outlineGeo.rotateX(-Math.PI / 2);
    this.disposables.push(this.chipGeo, this.boxGeo, this.haloGeo, this.beamGeo, this.outlineGeo);

    this.materials = {};
    for (const [k, def] of Object.entries(LOOT_TYPES)) {
      const m = new THREE.MeshStandardMaterial({
        color: def.color,
        emissive: def.color,
        emissiveIntensity: 1.75,
        roughness: 0.18,
        metalness: 0.55,
        envMapIntensity: 1.4,
      });
      const o = new THREE.MeshBasicMaterial({
        color: def.color,
        transparent: true,
        opacity: 0.78,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      const b = new THREE.MeshBasicMaterial({
        color: def.color,
        transparent: true,
        opacity: 0.24,
        side: THREE.DoubleSide,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      });
      this.materials[k] = { meshMat: m, outlineMat: o, beamMat: b };
      this.disposables.push(m, o, b);
    }
  }

  reset() {
    for (const it of this.items) {
      this.scene.remove(it.group);
    }
    this.items = [];
    for (const m of LOOT_SPAWN_MARKERS) {
      this.spawn(m.type, m.pos[0], m.pos[1]);
    }
  }

  spawn(type, x, z) {
    const def = LOOT_TYPES[type] || LOOT_TYPES.chip;
    const mats = this.materials[type] || this.materials.chip;
    const g = new THREE.Group();
    const y = Terrain.getHeightAt(x, z) + 0.42;
    g.position.set(x, y, z);

    const mesh = new THREE.Mesh(type === 'chip' ? this.chipGeo : this.boxGeo, mats.meshMat);
    g.add(mesh);

    const halo = new THREE.Mesh(this.haloGeo, mats.outlineMat);
    halo.rotation.x = Math.PI * 0.36;
    g.add(halo);

    if (type === 'medkit' || type === 'shield' || type === 'upgrade') {
      const beam = new THREE.Mesh(this.beamGeo, mats.beamMat);
      beam.position.y = 0.72;
      g.add(beam);
    }

    const outline = new THREE.Mesh(this.outlineGeo, mats.outlineMat);
    outline.position.y = -0.36;
    outline.visible = false;
    g.add(outline);

    this.scene.add(g);
    this.items.push({
      type,
      def,
      group: g,
      mesh,
      halo,
      outline,
      x,
      z,
      baseY: y,
      picked: false,
    });
  }

  update(dt, elapsed, playerPos, inventory, stats) {
    let nearestPrompt = null;
    let bestDist = Infinity;

    for (let i = this.items.length - 1; i >= 0; i--) {
      const it = this.items[i];
      if (it.picked) continue;

      it.mesh.rotation.y += dt * 1.8;
      it.mesh.position.y = Math.sin(elapsed * 3 + i) * 0.08;
      if (it.halo) {
        it.halo.rotation.z = elapsed * 2.4 + i;
        it.halo.position.y = it.mesh.position.y;
      }

      const dist = Math.hypot(playerPos.x - it.x, playerPos.z - it.z);
      it.outline.visible = dist <= 6.0;

      if (dist <= 1.8 && it.def.auto) {
        this._collect(i, inventory, stats);
        continue;
      }

      if (dist <= 1.8 && dist < bestDist) {
        bestDist = dist;
        nearestPrompt = it;
      }
    }

    return nearestPrompt;
  }

  tryManualPickup(playerPos, inventory, stats) {
    let bestIdx = -1;
    let bestDist = Infinity;
    for (let i = 0; i < this.items.length; i++) {
      const it = this.items[i];
      const dist = Math.hypot(playerPos.x - it.x, playerPos.z - it.z);
      if (dist <= 1.8 && dist < bestDist) {
        bestDist = dist;
        bestIdx = i;
      }
    }
    if (bestIdx !== -1) {
      this._collect(bestIdx, inventory, stats);
      return true;
    }
    return false;
  }

  _collect(idx, inventory, stats) {
    const it = this.items[idx];
    if (!it) return;
    it.picked = true;
    this.scene.remove(it.group);
    this.items.splice(idx, 1);

    const pos = new THREE.Vector3(it.x, it.baseY, it.z);
    const t = it.type;
    if (t === 'chip') {
      stats.addXp(it.def.xp, 'Data Chip');
      this.events.emit('loot:pickup', { type: t, label: '+10 XP Data Chip', pos, color: it.def.color });
    } else if (t === 'ammo') {
      inventory.addAmmo(it.def.rifle, it.def.pistol);
      this.events.emit('loot:pickup', { type: t, label: '+30 Rifle / +24 Pistol Ammo', pos, color: it.def.color });
    } else if (t === 'medkit') {
      inventory.addConsumable('medkit', 1);
      this.events.emit('loot:pickup', { type: t, label: 'Picked up Audit Pack (+40 HP)', pos, color: it.def.color });
    } else if (t === 'shield') {
      inventory.addConsumable('shield', 1);
      this.events.emit('loot:pickup', { type: t, label: 'Picked up Shield Cell (+25 Shield)', pos, color: it.def.color });
    } else if (t === 'upgrade') {
      inventory.addReloadUpgrade(it.def.reloadBonus);
      this.events.emit('loot:pickup', { type: t, label: 'Scanner Upgrade (+10% Reload Speed)', pos, color: it.def.color });
    }
  }

  dispose() {
    for (const it of this.items) this.scene.remove(it.group);
    this.items = [];
    for (const d of this.disposables) d.dispose();
  }
}

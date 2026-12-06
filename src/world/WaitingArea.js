import * as THREE from 'three';
import { GROUPS } from '../physics/Groups.js';

const SKILL_DUMMIES = ['Python & AI', 'CDISC / SDTM', 'SQL / DuckDB', 'React / WebGL', 'PharmaOS', 'Clinical QA'];

/**
 * 80m x 80m elevated pre-drop staging platform (y = 220m) with 6 destructible
 * skill holo-dummies, 25s countdown, and Skip button. Cleans up completely on board.
 */
export class WaitingArea {
  constructor(scene, physics, fx) {
    this.scene = scene;
    this.physics = physics;
    this.fx = fx;
    this.active = false;
    this.timer = 25.0;
    this.group = new THREE.Group();
    this.group.position.set(0, 220, 0);
    this.group.visible = false;
    this.scene.add(this.group);

    this.dummies = [];
    this.colliders = [];
    this.disposables = [];

    this._buildDeck();
  }

  _buildDeck() {
    const deckGeo = new THREE.BoxGeometry(80, 0.8, 80);
    const deckMat = new THREE.MeshStandardMaterial({
      color: 0x0b1324,
      roughness: 0.34,
      metalness: 0.68,
    });
    const deck = new THREE.Mesh(deckGeo, deckMat);
    deck.position.y = -0.4;
    deck.receiveShadow = true;
    this.group.add(deck);

    const railGeo = new THREE.BoxGeometry(80, 1.15, 0.36);
    const railMat = new THREE.MeshStandardMaterial({
      color: 0x22e6ff,
      emissive: 0x22e6ff,
      emissiveIntensity: 0.9,
      transparent: true,
      opacity: 0.55,
    });
    for (const [x, z, ry] of [
      [0, -39.8, 0],
      [0, 39.8, 0],
      [-39.8, 0, Math.PI / 2],
      [39.8, 0, Math.PI / 2],
    ]) {
      const r = new THREE.Mesh(railGeo, railMat);
      r.position.set(x, 0.58, z);
      r.rotation.y = ry;
      this.group.add(r);
    }

    // Illuminated runway lane strips & center orbital pad ring
    const stripGeo = new THREE.PlaneGeometry(0.45, 54);
    stripGeo.rotateX(-Math.PI / 2);
    const amberMat = new THREE.MeshBasicMaterial({ color: 0xf59e0b, transparent: true, opacity: 0.7 });
    for (const sx of [-7.5, 7.5]) {
      const strip = new THREE.Mesh(stripGeo, amberMat);
      strip.position.set(sx, 0.02, -4);
      this.group.add(strip);
    }

    const padRingGeo = new THREE.RingGeometry(4.2, 4.55, 40);
    padRingGeo.rotateX(-Math.PI / 2);
    const padRingMat = new THREE.MeshBasicMaterial({ color: 0x22e6ff, transparent: true, opacity: 0.65 });
    const padRing = new THREE.Mesh(padRingGeo, padRingMat);
    padRing.position.set(0, 0.025, 8);
    this.group.add(padRing);

    // 4 Corner armored beacon pylons
    const pylonGeo = new THREE.BoxGeometry(1.4, 8.5, 1.4);
    const pylonMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.35, metalness: 0.78 });
    const pylonCapGeo = new THREE.BoxGeometry(1.6, 0.45, 1.6);
    for (const [px, pz] of [
      [-36, -36],
      [36, -36],
      [-36, 36],
      [36, 36],
    ]) {
      const p = new THREE.Mesh(pylonGeo, pylonMat);
      p.position.set(px, 4.25, pz);
      const cap = new THREE.Mesh(pylonCapGeo, railMat);
      cap.position.set(px, 8.6, pz);
      this.group.add(p, cap);
    }

    // Tactical chest-high cover barriers near firing range
    const barrierGeo = new THREE.BoxGeometry(4.2, 1.15, 0.55);
    for (const bx of [-12, 0, 12]) {
      const b = new THREE.Mesh(barrierGeo, pylonMat);
      b.position.set(bx, 0.575, 2.5);
      this.group.add(b);
    }

    // Docked Mule-9 orbital shuttle hovering above North edge
    const muleGroup = new THREE.Group();
    muleGroup.position.set(0, 13.5, -39);
    const mFuseGeo = new THREE.BoxGeometry(3.2, 2.2, 11.5);
    const mWingGeo = new THREE.BoxGeometry(16, 0.35, 3.0);
    const mFuse = new THREE.Mesh(mFuseGeo, pylonMat);
    const mWing = new THREE.Mesh(mWingGeo, railMat);
    mWing.position.set(0, 0.5, 0.8);
    muleGroup.add(mFuse, mWing);
    this.group.add(muleGroup);

    const dummyGeo = new THREE.OctahedronGeometry(0.65, 0);
    const pedGeo = new THREE.CylinderGeometry(0.5, 0.65, 1.2, 12);
    const pedMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.5, metalness: 0.6 });
    this.disposables.push(
      deckGeo,
      deckMat,
      railGeo,
      railMat,
      stripGeo,
      amberMat,
      padRingGeo,
      padRingMat,
      pylonGeo,
      pylonMat,
      pylonCapGeo,
      barrierGeo,
      mFuseGeo,
      mWingGeo,
      dummyGeo,
      pedGeo,
      pedMat
    );

    for (let i = 0; i < SKILL_DUMMIES.length; i++) {
      const x = -20 + i * 8;
      const z = -16;
      const ped = new THREE.Mesh(pedGeo, pedMat);
      ped.position.set(x, 0.6, z);
      this.group.add(ped);

      const dMat = new THREE.MeshStandardMaterial({
        color: 0xff3df0,
        emissive: 0xff3df0,
        emissiveIntensity: 1.6,
      });
      const dMesh = new THREE.Mesh(dummyGeo, dMat);
      dMesh.position.set(x, 1.9, z);
      dMesh.userData = { waitDummyIdx: i };
      this.group.add(dMesh);
      this.disposables.push(dMat);

      this.dummies.push({
        mesh: dMesh,
        hp: 60,
        respawnTimer: 0,
        label: SKILL_DUMMIES[i],
      });
    }
  }

  enter(playerCtrl) {
    this.active = true;
    this.timer = 25.0;
    this.group.visible = true;
    this._clearColliders();

    // Floor + 4 invisible perimeter rails
    this.colliders.push(this.physics.addStaticBox(0, 219.6, 0, 40, 0.4, 40, GROUPS.WORLD | GROUPS.CAMERA_BLOCK));
    this.colliders.push(this.physics.addStaticBox(0, 221.5, -40, 40, 2, 0.5, GROUPS.WORLD));
    this.colliders.push(this.physics.addStaticBox(0, 221.5, 40, 40, 2, 0.5, GROUPS.WORLD));
    this.colliders.push(this.physics.addStaticBox(-40, 221.5, 0, 0.5, 2, 40, GROUPS.WORLD));
    this.colliders.push(this.physics.addStaticBox(40, 221.5, 0, 0.5, 2, 40, GROUPS.WORLD));

    for (const d of this.dummies) {
      d.hp = 60;
      d.respawnTimer = 0;
      d.mesh.visible = true;
    }

    playerCtrl.setPosition(0, 220.1, 14);
    playerCtrl.vel.set(0, 0, 0);
  }

  exit() {
    this.active = false;
    this.group.visible = false;
    this._clearColliders();
  }

  _clearColliders() {
    for (const c of this.colliders) {
      this.physics.removeBody(c);
    }
    this.colliders = [];
  }

  update(dt, elapsed) {
    if (!this.active) return false;
    this.timer = Math.max(0, this.timer - dt);
    for (let i = 0; i < this.dummies.length; i++) {
      const d = this.dummies[i];
      if (!d.mesh.visible) {
        d.respawnTimer -= dt;
        if (d.respawnTimer <= 0) {
          d.hp = 60;
          d.mesh.visible = true;
        }
      } else {
        d.mesh.rotation.y = elapsed * 1.5 + i;
      }
    }
    return this.timer <= 0;
  }

  dispose() {
    this.exit();
    this.scene.remove(this.group);
    for (const d of this.disposables) d.dispose();
  }
}

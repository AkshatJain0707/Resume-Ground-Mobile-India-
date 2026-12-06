import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';
import { KTX2Loader } from 'three/addons/loaders/KTX2Loader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';

export class Assets {
  constructor(renderer) {
    this.renderer = renderer;
    this.textures = new Map();
    this.geometries = new Map();
    this.materials = new Map();
    this.gltfLoader = null;
    this.ktx2Loader = null;
    this.dracoLoader = null;
  }

  initLoaders() {
    if (this.gltfLoader) return;
    const draco = new DRACOLoader();
    draco.setDecoderPath('/draco/');
    this.dracoLoader = draco;

    const ktx2 = new KTX2Loader();
    ktx2.setTranscoderPath('/draco/');
    if (this.renderer) {
      try {
        ktx2.detectSupport(this.renderer);
      } catch {
        // Ignore if WebGL probe not ready
      }
    }
    this.ktx2Loader = ktx2;

    const gltf = new GLTFLoader();
    gltf.setDRACOLoader(draco);
    gltf.setKTX2Loader(ktx2);
    gltf.setMeshoptDecoder(MeshoptDecoder);
    this.gltfLoader = gltf;
  }

  async loadGLB(url) {
    this.initLoaders();
    return this.gltfLoader.loadAsync(url);
  }

  registerTexture(key, tex) {
    this.textures.set(key, tex);
    return tex;
  }

  registerGeometry(key, geo) {
    this.geometries.set(key, geo);
    return geo;
  }

  registerMaterial(key, mat) {
    this.materials.set(key, mat);
    return mat;
  }

  dispose() {
    for (const t of this.textures.values()) t.dispose();
    for (const g of this.geometries.values()) g.dispose();
    for (const m of this.materials.values()) m.dispose();
    this.textures.clear();
    this.geometries.clear();
    this.materials.clear();
    if (this.dracoLoader) this.dracoLoader.dispose();
    if (this.ktx2Loader) this.ktx2Loader.dispose();
  }
}

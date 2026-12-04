import * as THREE from 'three';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import dracoWrapper from 'three/addons/libs/draco/gltf/draco_wasm_wrapper.js?url';
import dracoWasm from 'three/addons/libs/draco/gltf/draco_decoder.wasm?url';
import airConditionerUrl from '../../../assets/ac-unit-01.glb?url';
import straightUrl from '../../../assets/road-straight-accessible-01.glb?url';
import crossingUrl from '../../../assets/road-crossing-curbcut-01.glb?url';
import junctionUrl from '../../../assets/road-t-junction-01.glb?url';

export interface RoadModels {
  straight: THREE.Mesh;
  crossing: THREE.Mesh;
  junction: THREE.Mesh;
}

export interface YardModels {
  roads?: RoadModels;
  airConditioner?: THREE.Mesh;
}

export async function loadYardModels(): Promise<YardModels> {
  const draco = new DRACOLoader().setDecoderPath({ js: dracoWrapper, wasm: dracoWasm }).setWorkerLimit(2);
  const loader = new GLTFLoader().setDRACOLoader(draco);
  const loadMesh = async (url: string): Promise<THREE.Mesh | undefined> => {
    try {
      const { scene } = await loader.loadAsync(url);
      scene.updateMatrixWorld(true);
      const meshes: THREE.Mesh[] = [];
      scene.traverse(object => { if (object instanceof THREE.Mesh) meshes.push(object); });
      if (meshes.length !== 1) throw new Error('В модели ожидалась одна сетка');
      const [mesh] = meshes;
      mesh.geometry.applyMatrix4(mesh.matrixWorld);
      return mesh;
    } catch (error) {
      console.warn('Не удалось загрузить модель двора', url, error);
      return undefined;
    }
  };

  try {
    const [airConditioner, straight, crossing, junction] = await Promise.all([
      loadMesh(airConditionerUrl), loadMesh(straightUrl), loadMesh(crossingUrl), loadMesh(junctionUrl)
    ]);
    return { airConditioner, roads: straight && crossing && junction ? { straight, crossing, junction } : undefined };
  } finally {
    draco.dispose();
  }
}

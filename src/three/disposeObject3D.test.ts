import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { disposeThreeObjectTree, sanitizeHexColor } from './disposeObject3D';
import { createPhysicsWorldController } from '../physics/physicsWorld';

test('disposeThreeObjectTree disposes nested geometries, materials, and textures without double-disposing shared assets', () => {
  const scene = new THREE.Scene();
  const group = new THREE.Group();

  const sharedGeo = new THREE.BoxGeometry(1, 1, 1);
  const uniqueGeo = new THREE.SphereGeometry(0.5);
  const mapTex = new THREE.DataTexture(new Uint8Array([255, 0, 0, 255]), 1, 1);
  const emissiveTex = new THREE.DataTexture(new Uint8Array([0, 255, 0, 255]), 1, 1);

  let geoDisposes = 0;
  let matDisposes = 0;
  let texDisposes = 0;

  const origSharedGeoDispose = sharedGeo.dispose.bind(sharedGeo);
  sharedGeo.dispose = () => {
    geoDisposes += 1;
    origSharedGeoDispose();
  };
  const origUniqueGeoDispose = uniqueGeo.dispose.bind(uniqueGeo);
  uniqueGeo.dispose = () => {
    geoDisposes += 1;
    origUniqueGeoDispose();
  };

  const origMapDispose = mapTex.dispose.bind(mapTex);
  mapTex.dispose = () => {
    texDisposes += 1;
    origMapDispose();
  };
  const origEmissiveDispose = emissiveTex.dispose.bind(emissiveTex);
  emissiveTex.dispose = () => {
    texDisposes += 1;
    origEmissiveDispose();
  };

  const sharedMat = new THREE.MeshStandardMaterial({ map: mapTex, emissiveMap: emissiveTex });
  const origMatDispose = sharedMat.dispose.bind(sharedMat);
  sharedMat.dispose = () => {
    matDisposes += 1;
    origMatDispose();
  };

  const m1 = new THREE.Mesh(sharedGeo, sharedMat);
  const m2 = new THREE.Mesh(sharedGeo, [sharedMat]);
  const m3 = new THREE.Mesh(uniqueGeo, sharedMat);

  group.add(m1, m2, m3);
  scene.add(group);

  const stats = disposeThreeObjectTree(scene);
  assert.equal(stats.geometries, 2);
  assert.equal(stats.materials, 1);
  assert.equal(stats.textures, 2);
  assert.equal(geoDisposes, 2);
  assert.equal(matDisposes, 1);
  assert.equal(texDisposes, 2);
});

test('sanitizeHexColor rejects CSS injection payloads and accepts valid hex colors', () => {
  assert.equal(sanitizeHexColor('#00F59B'), '#00F59B');
  assert.equal(sanitizeHexColor('#fff'), '#fff');
  assert.equal(sanitizeHexColor('red; background:url(javascript:alert(1))'), '#A855F7');
  assert.equal(sanitizeHexColor('"><script>alert(1)</script>'), '#A855F7');
});

test('physicsWorld.dispose removes all dynamic/static bodies and unregisters collide listeners', () => {
  const controller = createPhysicsWorldController();
  const initialDynamicCount = controller.bodies.size;
  assert.ok(initialDynamicCount > 0, 'should initialize dynamic bodies');

  const sampleEntry = Array.from(controller.bodies.values())[0];
  let removedListenerCount = 0;
  const origRemove = sampleEntry.body.removeEventListener.bind(sampleEntry.body);
  sampleEntry.body.removeEventListener = ((type: string, listener: unknown) => {
    if (type === 'collide') removedListenerCount += 1;
    return origRemove(type, listener as never);
  }) as typeof sampleEntry.body.removeEventListener;

  controller.dispose();
  assert.equal(removedListenerCount, 1, 'should remove collide listener on dispose');
  assert.equal(controller.bodies.size, 0);
  assert.equal(controller.staticObstacles.length, 0);
  assert.equal(controller.world.bodies.length, 0);
});

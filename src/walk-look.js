import * as T from 'three';

// Walk mode draws src/room.js live. room.js predates the Blender work, so this file brings the
// live room closer to blender/neoize-gallery-reference-look.blend, the scene the panoramas are rendered from.
// room.js itself stays unchanged (npm run bake still uses it).
// Blender coordinates convert to web coordinates as (x, y, z) -> (x, z, -y).

// Balance the live room's sky fill and afternoon sunlight independently of the captures.
const LOOK = {
 exposure: 1.45,
 hemisphere: 1.75, ambient: .22,
 sun: 15,
 bounce: {color:'#ffead4', intensity:1.45},
 wallColor: '#f5ece1',
 floorColor: [.24,.255,.29],
 floorVariation: .035,
 floorRoughness: .48,
 floorReflection: .55,
 exteriorBrightness: 1.85,
 spot: {color: '#ffe9cf', intensity: 19, angle: 37, penumbra: .96, aimAbove: .58},
 frame: {color: [0.045, 0.06, 0.055], metalness: 0.62, roughness: 0.27},   // MAT_Window_Architectural_Frame
};
const TRACK_X = 2.6, SPOT_Y = 4.17, BACK_WALL_Z = -7.5, BACK_WALL_SPOT_Y = 4.42;
const WINDOWS = [{z: -6.75, width: 4.1}, {z: -2.25, width: 4.1}, {z: 2.25, width: 4.1}, {z: 6.75, width: 4.1}, {z: 12.5, width: 6.5, columns: 6}];

/**
 * Restyle a freshly built room.js scene. Call before its meshes are merged.
 * targets: artwork positions ([x, y, z]) plus the introduction panel.
 * Returns setEnvironment(cubeTexture) to swap the panorama reflected by floor and glass.
 */
export function applyBlenderLook(room, targets) {
 let sun = null;
 const remove = [];
 room.traverse(o => {
  if (o.isHemisphereLight) { o.intensity = LOOK.hemisphere; o.color.set('#cedfff'); }
  else if (o.isAmbientLight) o.intensity = LOOK.ambient;
  else if (o.isDirectionalLight) {
   o.intensity = LOOK.sun; sun = o;
   sun.position.set(-10,12,-.45);
   sun.shadow.radius=2;
  }
  else if (o.isSpotLight) remove.push(o, o.target);  // room.js spots point between the artworks
 });
 for (const o of remove) o.parent?.remove(o);
 remove.length = 0;
 // The live room has no bounced light, so a soft light from below brightens the ceiling and the window wall.
 const bounce = new T.DirectionalLight(LOOK.bounce.color, LOOK.bounce.intensity);
 bounce.position.set(4, -6, 0); bounce.target.position.set(0, 0, 0);
 room.add(bounce, bounce.target);
 const skylight=new T.DirectionalLight('#ffefdf',1.35);
 skylight.position.set(-5,1,4);room.add(skylight);

 // Honed stone picks up the sky without a second sharp image of the window frames.
 const envMaterials = [];
 let trim = null, metal = null;
 room.traverse(o => {
  if (!o.isMesh) return;
  const m = o.material, p = o.geometry.parameters || {};
  if (o.geometry.type === 'BoxGeometry' && Math.abs(p.width - 0.997) < 1e-3 && Math.abs(p.depth - 0.997) < 1e-3 && o.position.y < 0) {
   const k = 1 + Math.sin(o.position.x*123 + o.position.z*97) * LOOK.floorVariation;
   m.color.setRGB(LOOK.floorColor[0] * k, LOOK.floorColor[1] * k, LOOK.floorColor[2] * k);
   m.roughness = LOOK.floorRoughness;
   m.bumpScale = 0.003;
   m.envMapIntensity = LOOK.floorReflection;
   envMaterials.push(m);
  }
  if (m?.isMeshStandardMaterial && m.roughness === 0.91) m.color.set(LOOK.wallColor);  // plaster walls and ceiling
  if (m?.isMeshStandardMaterial && m.color.getHexString() === 'f1eee5') trim = m;
  if (m?.isMeshStandardMaterial && m.metalness === 0.35 && m.color.getHexString() === '515953') metal = m;
  if (m?.isMeshBasicMaterial && m.map && p.width === 40) m.color.setScalar(LOOK.exteriorBrightness);  // outside photo
  if (p.depth===17 && o.position.y===4.48) o.material=trim;
 });

 // Windows: replace the dense mullion grid with Blender's four-by-three frames and thin glass.
 room.traverse(o => {
  if (o.isMesh && o.material === metal && Math.abs(o.position.x + 4.015) < 0.01) remove.push(o);
 });
 for (const o of remove) o.parent?.remove(o);
 const frameMat = new T.MeshStandardMaterial({color: new T.Color().setRGB(...LOOK.frame.color), metalness: LOOK.frame.metalness, roughness: LOOK.frame.roughness});
 const glassMat = new T.MeshStandardMaterial({color: '#e8f2f6', transparent: true, opacity: 0.06, roughness: 0.04, metalness: 0, depthWrite: false, envMapIntensity: 1.2});
 envMaterials.push(glassMat);
 const box = (w, h, d, x, y, z, mat) => {
  const mesh = new T.Mesh(new T.BoxGeometry(w, h, d), mat);
  mesh.position.set(x, y, z); mesh.castShadow = mat !== glassMat; mesh.receiveShadow = true; room.add(mesh); return mesh;
 };
 for (const {z, width, columns = 4, rows = 3} of WINDOWS) {
  const height = 3.55, bottom = 0.635, cy = bottom + height / 2, depth = 0.085, outer = 0.09, muntin = 0.034, centre = 0.055, x = -3.965;
  box(depth, height + outer, outer, x, cy, z - width / 2, frameMat);
  box(depth, height + outer, outer, x, cy, z + width / 2, frameMat);
  box(depth, outer, width, x, bottom + height, z, frameMat);
  box(depth, outer, width, x, bottom, z, frameMat);
  for (let i = 1; i < columns; i++) box(depth + 0.025, height - outer, i === columns / 2 ? centre : muntin, x - 0.012, cy, z - width / 2 + width * i / columns, frameMat);
  for (let i = 1; i < rows; i++) box(depth + 0.025, muntin, width - outer, x - 0.012, bottom + height * i / rows, z, frameMat);
  box(0.012, height - 0.18, width - 0.18, -4.055, cy, z, glassMat);
 }

 // Keep the partition shallow enough to see the adjacent artwork from the entrance.
 box(.92,.16,5.5,3.52,.08,-.72,trim);
 box(.14,4.8,.12,3.92,2.4,-4.4,trim);
 box(5.2,.08,.07,0,4.48,BACK_WALL_Z,trim);

 // Spotlights: one above every artwork. The lamp housings move with them.
 const housings = [];
 room.traverse(o => {
  if (o.isMesh && o.geometry.type === 'CylinderGeometry' && Math.abs(o.position.y - 4.27) < 0.01 && o.position.x > 0) housings.push(o);
 });
 const housingGeo = housings[0]?.geometry, housingMat = housings[0]?.material || trim;
 for (const h of housings) h.parent.remove(h);
 const up = new T.Vector3(0, 1, 0);
 for (const [tx, ty, tz] of targets) {
  const target = new T.Vector3(tx, ty + LOOK.spot.aimAbove, tz);
  const mount = tx > 3 ? new T.Vector3(TRACK_X, SPOT_Y, tz) : new T.Vector3(tx, BACK_WALL_SPOT_Y, BACK_WALL_Z);
  const light = new T.SpotLight(LOOK.spot.color, LOOK.spot.intensity, 0, T.MathUtils.degToRad(LOOK.spot.angle), LOOK.spot.penumbra, 2);
  light.position.copy(mount); light.target.position.copy(target);
  room.add(light, light.target);
  if (housingGeo) {
   const lamp = new T.Mesh(housingGeo, housingMat);
   lamp.position.copy(mount).add(new T.Vector3(0, 0.1, 0));
   lamp.quaternion.setFromUnitVectors(up, target.clone().sub(mount).normalize());
   room.add(lamp);
  }
 }

 return {
  exposure: LOOK.exposure,
  sun,
  setEnvironment(texture) { for (const m of envMaterials) { m.envMap = texture; m.needsUpdate = true; } },
  // The floor materials are merged after this call; keep the merged copies in sync too.
  track(material) {
   if (material.envMapIntensity === LOOK.floorReflection) envMaterials.push(material);
   // Merged vertices are in room coordinates. Soften the corners and ground the bench
   // without a second render pass or shadow maps for every spotlight.
   material.onBeforeCompile=shader=>{
    shader.vertexShader='varying vec3 roomPos;\n'+shader.vertexShader.replace('#include <begin_vertex>',
     '#include <begin_vertex>\nroomPos=position;');
    shader.fragmentShader='varying vec3 roomPos;\n'+shader.fragmentShader.replace('#include <opaque_fragment>',`
     vec3 p=roomPos;
     vec3 edge=vec3(4.-abs(p.x),min(p.y,4.8-p.y),9.-abs(p.z));
     float corner=min(max(edge.x,edge.z),max(edge.y,min(edge.x,edge.z)));
     outgoingLight*=.62+.38*smoothstep(0.,.55,corner);
     vec2 bench=max(abs(p.xz-vec2(3.35,-.6))-vec2(.34,2.6),0.);
     outgoingLight*=1.-.56*exp(-5.*dot(bench,bench))*(1.-smoothstep(.16,.6,p.y));
     outgoingLight*=.88+.32*smoothstep(0.,4.8,p.y);
     #include <opaque_fragment>
    `);
   };
  },
 };
}

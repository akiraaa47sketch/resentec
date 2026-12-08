// Contorno de desenho animado: a cena é renderizada numa textura (com profundidade) e um passe de
// tela cheia escurece as bordas onde a profundidade "pula" (silhueta das coisas), como traço de nanquim.
// Usa o laplaciano de 1/z: em superfície plana ele é zero (piso e parede não ganham risco à toa).
import * as THREE from 'three';

const VERT = /* glsl */`
varying vec2 vUv;
void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`;
const FRAG = /* glsl */`
#include <packing>
uniform sampler2D tColor, tDepth;
uniform vec2 uTexel;
uniform float uNear, uFar, uStrength;
uniform vec3 uInk;
varying vec2 vUv;
float invZ(vec2 uv) { return 1.0 / max(1e-4, -perspectiveDepthToViewZ(texture2D(tDepth, uv).x, uNear, uFar)); }
void main() {
  vec4 c = texture2D(tColor, vUv);
  float w = invZ(vUv);
  vec2 o = uTexel;
  float lap = invZ(vUv + vec2(o.x, 0.0)) + invZ(vUv - vec2(o.x, 0.0)) + invZ(vUv + vec2(0.0, o.y)) + invZ(vUv - vec2(0.0, o.y)) - 4.0 * w;
  float lapD = invZ(vUv + o) + invZ(vUv - o) + invZ(vUv + vec2(o.x, -o.y)) + invZ(vUv - vec2(o.x, -o.y)) - 4.0 * w;
  float e = max(-lap, -lapD * 0.5) / w;              // > 0 do lado de quem está na frente
  float edge = smoothstep(0.035, 0.12, e) * uStrength;
  edge *= 1.0 - smoothstep(18.0, 40.0, 1.0 / w);     // longe demais: sem traço
  c.rgb = mix(c.rgb, c.rgb * uInk, edge);
  gl_FragColor = c;
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

export function createToonPass(renderer) {
  const rt = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: 4 });
  rt.depthTexture = new THREE.DepthTexture(1, 1);
  rt.depthTexture.type = THREE.UnsignedIntType;
  const mat = new THREE.ShaderMaterial({
    uniforms: {
      tColor: { value: rt.texture }, tDepth: { value: rt.depthTexture },
      uTexel: { value: new THREE.Vector2() }, uNear: { value: 0.05 }, uFar: { value: 100 },
      uStrength: { value: 0.9 }, uInk: { value: new THREE.Color(0.16, 0.09, 0.07) }
    },
    vertexShader: VERT, fragmentShader: FRAG, depthTest: false, depthWrite: false
  });
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat);
  quad.frustumCulled = false;
  const qScene = new THREE.Scene(); qScene.add(quad);
  const qCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const size = new THREE.Vector2();

  let enabled = true;
  try { enabled = localStorage.getItem('resentec.outline') !== '0'; } catch (e) { /* sem storage */ }

  function render(scene, camera) {
    if (!enabled) { renderer.render(scene, camera); return; }
    renderer.getDrawingBufferSize(size);
    if (rt.width !== size.x || rt.height !== size.y) rt.setSize(size.x, size.y);
    // traço com ~1px "de tela" mesmo com a resolução adaptativa
    const px = Math.max(1, renderer.getPixelRatio() * 0.9);
    mat.uniforms.uTexel.value.set(px / size.x, px / size.y);
    mat.uniforms.uNear.value = camera.near; mat.uniforms.uFar.value = camera.far;
    renderer.setRenderTarget(rt);
    renderer.render(scene, camera);
    renderer.setRenderTarget(null);
    renderer.render(qScene, qCam);
  }
  return {
    render,
    setSamples(n) { if (rt.samples !== n) { rt.samples = n; rt.dispose(); } },
    get enabled() { return enabled; },
    set enabled(v) { enabled = v; try { localStorage.setItem('resentec.outline', v ? '1' : '0'); } catch (e) { /* sem storage */ } }
  };
}

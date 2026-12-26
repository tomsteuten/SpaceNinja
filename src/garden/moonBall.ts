/**
 * Our Moon as a ball with one half in sunshine: beside Earth, and in the garden's sky. Which part of the lit half can
 * be seen comes only from where it is looked at from. Nothing is ever drawn over it, so it never looks as if a shadow did it.
 */
import * as THREE from 'three';
import { mapUrl } from '../space/system';

export interface MoonBall {
  mesh: THREE.Mesh;
  /** `sun` is the way to the Sun from here, `towards` the way to Earth, `up` its north or south, all in the scene. */
  set(o: { position: THREE.Vector3; radius: number; sun: THREE.Vector3; towards: THREE.Vector3; up: THREE.Vector3; /** 0 by night, 1 in a bright sky, where the dark part cannot be seen. */ day?: number }): void;
}

export function createMoonBall(): MoonBall {
  const map = new THREE.TextureLoader().load(mapUrl('moon')!);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;
  const uniforms = { map: { value: map }, sun: { value: new THREE.Vector3(1, 0, 0) }, day: { value: 0 } };
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(1, 64, 48), new THREE.ShaderMaterial({
    uniforms, transparent: true,
    vertexShader: /* glsl */ `
      varying vec3 vN; varying vec2 vUv;
      void main() { vUv = uv; vN = normalize(mat3(modelMatrix) * normal); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: /* glsl */ `
      uniform sampler2D map; uniform vec3 sun; uniform float day; varying vec3 vN; varying vec2 vUv;
      void main() {
        // Moon dust shines back nearly as brightly at its edges, so the lit part is flat and clear.
        float mu = dot(normalize(vN), sun), light = smoothstep(-0.02, 0.05, mu) * (0.62 + 0.38 * max(mu, 0.0));
        vec3 ground = texture2D(map, vUv).rgb;
        vec3 colour = ground * light * 2.1 * vec3(1.0, 0.98, 0.93) + ground * vec3(0.05, 0.065, 0.11) * (1.0 - day);
        gl_FragColor = vec4(mix(colour, colour + vec3(0.25, 0.32, 0.42) * light, day), mix(1.0, light * 0.75, day));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  }));
  mesh.renderOrder = 3; // after Earth's air
  const x = new THREE.Vector3(), y = new THREE.Vector3(), z = new THREE.Vector3(), m = new THREE.Matrix4();
  return {
    mesh,
    set({ position, radius, sun, towards, up, day = 0 }) {
      mesh.position.copy(position);
      mesh.scale.setScalar(radius);
      uniforms.sun.value.copy(sun).normalize();
      uniforms.day.value = day;
      // One face always looks at Earth.
      x.copy(towards).normalize();
      y.copy(up).addScaledVector(x, -up.dot(x)).normalize();
      mesh.quaternion.setFromRotationMatrix(m.makeBasis(x, y, z.crossVectors(x, y)));
    },
  };
}

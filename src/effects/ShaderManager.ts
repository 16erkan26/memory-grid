import { GlProgram, Mesh, MeshGeometry, Shader } from 'pixi.js';

/**
 * Custom GLSL programs. Pixi injects the `#version 300 es` header and precision on
 * WebGL 2 (and maps in/out/finalColor for WebGL 1), so the sources are written once.
 */

const FULLSCREEN_VERT = /* glsl */ `
in vec2 aPosition;
in vec2 aUV;
out vec2 vUV;

uniform mat3 uProjectionMatrix;
uniform mat3 uWorldTransformMatrix;
uniform mat3 uTransformMatrix;

void main(void)
{
    mat3 mvp = uProjectionMatrix * uWorldTransformMatrix * uTransformMatrix;
    gl_Position = vec4((mvp * vec3(aPosition, 1.0)).xy, 0.0, 1.0);
    vUV = aUV;
}
`;

/**
 * Ambient background: a quiet anthracite gradient lit by two slowly drifting soft lights,
 * a focus light under the board, an accent tint for success / error moments, a
 * vignette and blue-noise style dithering to avoid banding on 8-bit panels.
 */
const AMBIENT_FRAG = /* glsl */ `
in vec2 vUV;
out vec4 finalColor;

uniform vec2 uResolution;
uniform float uTime;
uniform vec4 uLightA;     // xy: position (px), z: radius (px), w: intensity
uniform vec4 uLightB;
uniform vec4 uFocus;      // xy: position (px), z: radius (px), w: intensity
uniform vec3 uAccent;     // accent colour (linear-ish rgb)
uniform float uAccentAmt; // 0..1

float hash12(vec2 p)
{
    vec3 p3 = fract(vec3(p.xyx) * 0.1031);
    p3 += dot(p3, p3.yzx + 33.33);
    return fract((p3.x + p3.y) * p3.z);
}

float softLight(vec2 p, vec4 l)
{
    float d = length(p - l.xy) / max(l.z, 1.0);
    return exp(-d * d * 2.4) * l.w;
}

void main(void)
{
    vec2 p = vUV * uResolution;

    vec3 top = vec3(0.094, 0.102, 0.125);   // #181A20
    vec3 bottom = vec3(0.063, 0.067, 0.078); // #101114
    vec3 col = mix(top, bottom, smoothstep(0.0, 1.0, vUV.y));

    col += vec3(0.62, 0.68, 0.82) * softLight(p, uLightA);
    col += vec3(0.80, 0.74, 0.70) * softLight(p, uLightB);
    col += vec3(0.70, 0.73, 0.80) * softLight(p, uFocus);
    col += uAccent * softLight(p, vec4(uFocus.xy, uFocus.z * 1.35, uAccentAmt * 0.11));

    vec2 q = (vUV - 0.5) * vec2(uResolution.x / max(uResolution.y, 1.0), 1.0);
    float vig = smoothstep(0.35, 1.15, length(q));
    col *= 1.0 - vig * 0.5;

    // Temporal dither (±1 LSB) kills gradient banding.
    float n = hash12(gl_FragCoord.xy + fract(uTime * 7.0) * 113.0) - 0.5;
    col += n * (1.6 / 255.0);

    finalColor = vec4(col, 1.0);
}
`;

export interface AmbientUniforms {
  uResolution: Float32Array;
  uTime: number;
  uLightA: Float32Array;
  uLightB: Float32Array;
  uFocus: Float32Array;
  uAccent: Float32Array;
  uAccentAmt: number;
}

export class ShaderManager {
  /** Builds the fullscreen ambient background mesh (unit quad scaled to the screen). */
  static createAmbient(): { mesh: Mesh<MeshGeometry, Shader>; uniforms: AmbientUniforms } {
    const geometry = new MeshGeometry({
      positions: new Float32Array([0, 0, 1, 0, 1, 1, 0, 1]),
      uvs: new Float32Array([0, 0, 1, 0, 1, 1, 0, 1]),
      indices: new Uint32Array([0, 1, 2, 0, 2, 3]),
    });
    const glProgram = GlProgram.from({ vertex: FULLSCREEN_VERT, fragment: AMBIENT_FRAG, name: 'ambient' });
    const shader = new Shader({
      glProgram,
      resources: {
        ambient: {
          uResolution: { value: new Float32Array([1, 1]), type: 'vec2<f32>' },
          uTime: { value: 0, type: 'f32' },
          uLightA: { value: new Float32Array([0, 0, 1, 0]), type: 'vec4<f32>' },
          uLightB: { value: new Float32Array([0, 0, 1, 0]), type: 'vec4<f32>' },
          uFocus: { value: new Float32Array([0, 0, 1, 0]), type: 'vec4<f32>' },
          uAccent: { value: new Float32Array([1, 1, 1]), type: 'vec3<f32>' },
          uAccentAmt: { value: 0, type: 'f32' },
        },
      },
    });
    const mesh = new Mesh({ geometry, shader });
    mesh.label = 'ambient';
    const uniforms = (shader.resources.ambient as { uniforms: AmbientUniforms }).uniforms;
    return { mesh, uniforms };
  }
}

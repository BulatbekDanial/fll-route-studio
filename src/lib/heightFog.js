/**
 * Туман по высоте: плотнее у пола зала, тает к потолку — как дымка в реальном зале.
 * Подменяет стандартные куски шейдеров three.js (fog_*), поэтому работает для всех
 * встроенных материалов. Пока у сцены нет fog, ничего не меняется (тренировка).
 */
import { ShaderChunk } from 'three';

let installed = false;

/** floorY — высота пола в мм, falloff — на сколько мм вверх туман редеет в e раз. */
export function installHeightFog({ floorY = -780, falloff = 3200, minFactor = 0.12 } = {}) {
  if (installed) return;
  installed = true;
  ShaderChunk.fog_pars_vertex = /* glsl */ `
#ifdef USE_FOG
  varying float vFogDepth;
  varying float vFogWorldY;
#endif
`;
  ShaderChunk.fog_vertex = /* glsl */ `
#ifdef USE_FOG
  vFogDepth = - mvPosition.z;
  vFogWorldY = ( modelMatrix * vec4( position, 1.0 ) ).y;
#endif
`;
  ShaderChunk.fog_pars_fragment = /* glsl */ `
#ifdef USE_FOG
  uniform vec3 fogColor;
  varying float vFogDepth;
  varying float vFogWorldY;
  #ifdef FOG_EXP2
    uniform float fogDensity;
  #else
    uniform float fogNear;
    uniform float fogFar;
  #endif
#endif
`;
  ShaderChunk.fog_fragment = /* glsl */ `
#ifdef USE_FOG
  float fogHeight = clamp( exp( - ( vFogWorldY - (${floorY.toFixed(1)}) ) / ${falloff.toFixed(1)} ), ${minFactor.toFixed(3)}, 1.0 );
  #ifdef FOG_EXP2
    float fogFactor = 1.0 - exp( - fogDensity * fogDensity * vFogDepth * vFogDepth );
  #else
    float fogFactor = smoothstep( fogNear, fogFar, vFogDepth );
  #endif
  gl_FragColor.rgb = mix( gl_FragColor.rgb, fogColor, fogFactor * fogHeight );
#endif
`;
}

import * as THREE from 'three';

export const MIN_LEVEL = 0;
export const MAX_LEVEL = 9;

export function clampLevel(level: number): number {
  if (!Number.isFinite(level)) return MIN_LEVEL;
  return Math.max(MIN_LEVEL, Math.min(MAX_LEVEL, Math.round(level)));
}

export interface GraphicsPipeline {
  readonly hdrTarget: THREE.WebGLRenderTarget;
  readonly depthTexture: THREE.DepthTexture;
  getLevel: () => number;
  setLevel: (next: number) => number;
  resize: (width: number, height: number, pixelRatio: number) => void;
  render: (scene: THREE.Scene, camera: THREE.PerspectiveCamera, exposure: number) => void;
  dispose: () => void;
}

/**
 * Pipeline gráfico base em buffer HDR de meia precisão (HalfFloatType) com textura de profundidade.
 * Converte do espaço linear HDR para sRGB (ACESFilmicToneMapping + sRGBTransferOETF) uma única vez
 * no passe final. Toda melhoria visual futura deve ser ativada exclusivamente via uniform uLevel (0..9).
 *
 * No LEVEL 0, o resultado reproduz fielmente a renderização direta original do Three.js r188.
 */
export function createGraphicsPipeline(
  renderer: THREE.WebGLRenderer,
  cssWidth: number,
  cssHeight: number,
  pixelRatio: number,
  initialLevel = 0,
): GraphicsPipeline {
  let level = clampLevel(initialLevel);

  // Desliga tone mapping interno do renderer para garantir conversão única no passe final.
  renderer.toneMapping = THREE.NoToneMapping;
  renderer.outputColorSpace = THREE.SRGBColorSpace;

  const drawW = Math.max(1, Math.floor(cssWidth * pixelRatio));
  const drawH = Math.max(1, Math.floor(cssHeight * pixelRatio));

  const depthTexture = new THREE.DepthTexture(drawW, drawH);
  depthTexture.type = THREE.UnsignedIntType;
  depthTexture.format = THREE.DepthFormat;
  depthTexture.minFilter = THREE.NearestFilter;
  depthTexture.magFilter = THREE.NearestFilter;

  const hdrTarget = new THREE.WebGLRenderTarget(drawW, drawH, {
    type: THREE.HalfFloatType,
    format: THREE.RGBAFormat,
    minFilter: THREE.LinearFilter,
    magFilter: THREE.LinearFilter,
    depthBuffer: true,
    stencilBuffer: false,
    depthTexture,
    samples: 0,
  });

  const postScene = new THREE.Scene();
  const postCamera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);

  const postUniforms = {
    tColor: { value: hdrTarget.texture },
    tDepth: { value: depthTexture },
    uExposure: { value: 1.0 },
    uLevel: { value: level },
    uResolution: { value: new THREE.Vector2(drawW, drawH) },
    uCameraNear: { value: 0.2 },
    uCameraFar: { value: 280.0 },
  };

  // Triângulo cobrindo a tela inteira (evita costura diagonal e reduz overdraw).
  const quadGeo = new THREE.BufferGeometry();
  quadGeo.setAttribute(
    'position',
    new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3),
  );
  quadGeo.setAttribute(
    'uv',
    new THREE.BufferAttribute(new Float32Array([0, 0, 2, 0, 0, 2]), 2),
  );

  // Fórmulas exatas de ACESFilmicToneMapping e sRGBTransferOETF do Three.js r188.
  const postMat = new THREE.ShaderMaterial({
    uniforms: postUniforms,
    depthTest: false,
    depthWrite: false,
    toneMapped: false,
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = vec4(position.xy, 0.0, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform sampler2D tColor;
      uniform sampler2D tDepth;
      uniform float uExposure;
      uniform float uLevel;
      uniform vec2 uResolution;
      uniform float uCameraNear;
      uniform float uCameraFar;
      varying vec2 vUv;

      #ifndef saturate
      #define saturate( a ) clamp( a, 0.0, 1.0 )
      #endif

      vec3 RRTAndODTFit( vec3 v ) {
        vec3 a = v * ( v + 0.0245786 ) - 0.000090537;
        vec3 b = v * ( 0.983729 * v + 0.4329510 ) + 0.238081;
        return a / b;
      }

      vec3 ACESFilmicToneMappingExact( vec3 color, float exposure ) {
        const mat3 ACESInputMat = mat3(
          vec3( 0.59719, 0.07600, 0.02840 ),
          vec3( 0.35458, 0.90834, 0.13383 ),
          vec3( 0.04823, 0.01566, 0.83777 )
        );
        const mat3 ACESOutputMat = mat3(
          vec3(  1.60475, -0.10208, -0.00327 ),
          vec3( -0.53108,  1.10813, -0.07276 ),
          vec3( -0.07367, -0.00605,  1.07602 )
        );
        color *= exposure / 0.6;
        color = ACESInputMat * color;
        color = RRTAndODTFit( color );
        color = ACESOutputMat * color;
        return saturate( color );
      }

      vec4 sRGBTransferOETFExact( vec4 value ) {
        return vec4(
          mix(
            pow( max( value.rgb, vec3( 0.0 ) ), vec3( 0.41666 ) ) * 1.055 - vec3( 0.055 ),
            value.rgb * 12.92,
            vec3( lessThanEqual( value.rgb, vec3( 0.0031308 ) ) )
          ),
          value.a
        );
      }

      void main() {
        vec4 hdr = texture2D( tColor, vUv );
        vec3 linearColor = hdr.rgb;

        // Pontos de extensão para melhorias de pós-processamento em LEVEL 1..9:
        // float depth = texture2D( tDepth, vUv ).x;

        vec3 mapped = ACESFilmicToneMappingExact( linearColor, uExposure );
        gl_FragColor = sRGBTransferOETFExact( vec4( mapped, 1.0 ) );
      }
    `,
  });

  const quadMesh = new THREE.Mesh(quadGeo, postMat);
  quadMesh.frustumCulled = false;
  postScene.add(quadMesh);

  return {
    hdrTarget,
    depthTexture,
    getLevel: () => level,
    setLevel: (next: number) => {
      level = clampLevel(next);
      postUniforms.uLevel.value = level;
      return level;
    },
    resize: (width: number, height: number, pr: number) => {
      const nw = Math.max(1, Math.floor(width * pr));
      const nh = Math.max(1, Math.floor(height * pr));
      if (nw !== hdrTarget.width || nh !== hdrTarget.height) {
        hdrTarget.setSize(nw, nh);
        postUniforms.uResolution.value.set(nw, nh);
      }
    },
    render: (scene: THREE.Scene, camera: THREE.PerspectiveCamera, exposure: number) => {
      postUniforms.uExposure.value = exposure;
      postUniforms.uCameraNear.value = camera.near;
      postUniforms.uCameraFar.value = camera.far;

      // 1) Renderiza o mundo inteiro em linear HDR (HalfFloat + DepthTexture).
      renderer.setRenderTarget(hdrTarget);
      renderer.clear();
      renderer.render(scene, camera);

      // 2) Converte para as cores da tela (ACES + sRGB) uma única vez no fim.
      renderer.setRenderTarget(null);
      renderer.render(postScene, postCamera);
    },
    dispose: () => {
      hdrTarget.dispose();
      depthTexture.dispose();
      quadGeo.dispose();
      postMat.dispose();
    },
  };
}

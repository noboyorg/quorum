import React, { useEffect, useRef, useState } from 'react';
import {
  CouncilOrderFlowWebGLShaderState,
  ORDER_FLOW_BURST_FRAGMENT_SHADER,
  ORDER_FLOW_BURST_VERTEX_SHADER,
} from '../utils/councilOrderFlowWebGLShader';

interface CouncilOrderFlowWebGLBurstShaderProps {
  personaId: string;
  shaderState: CouncilOrderFlowWebGLShaderState;
}

const OVERLAY_INSET_PX = 16;

let cachedIsSoftwareGl: boolean | null = null;

function detectSoftwareWebGL(): boolean {
  if (cachedIsSoftwareGl !== null) return cachedIsSoftwareGl;
  if (typeof document === 'undefined') return true;
  try {
    const probeCanvas = document.createElement('canvas');
    const gl =
      probeCanvas.getContext('webgl2') || probeCanvas.getContext('webgl');
    if (!gl) {
      cachedIsSoftwareGl = true;
      return true;
    }
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const rendererStr = String(gl.getParameter(param) || '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    cachedIsSoftwareGl =
      /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(rendererStr);
    return cachedIsSoftwareGl;
  } catch {
    cachedIsSoftwareGl = true;
    return true;
  }
}

function compileShader(
  gl: WebGLRenderingContext | WebGL2RenderingContext,
  type: number,
  source: string
): WebGLShader | null {
  const shader = gl.createShader(type);
  if (!shader) return null;
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    gl.deleteShader(shader);
    return null;
  }
  return shader;
}

export const CouncilOrderFlowWebGLBurstShader: React.FC<
  CouncilOrderFlowWebGLBurstShaderProps
> = ({ personaId, shaderState }) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const stateRef = useRef<CouncilOrderFlowWebGLShaderState>(shaderState);
  stateRef.current = shaderState;

  const [webglMode, setWebglMode] = useState<'webgl2' | 'webgl1' | 'css-fallback'>(
    'webgl2'
  );
  const [webglReady, setWebglReady] = useState<boolean>(false);
  const framesDrawnRef = useRef<number>(0);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const isSoftwareGl = detectSoftwareWebGL();
    const contextAttrs: WebGLContextAttributes = {
      alpha: true,
      antialias: !isSoftwareGl,
      premultipliedAlpha: true,
      depth: false,
      stencil: false,
      powerPreference: 'high-performance',
      preserveDrawingBuffer: false,
    };

    const gl2 = canvas.getContext('webgl2', contextAttrs);
    const gl: WebGL2RenderingContext | WebGLRenderingContext | null =
      gl2 || (canvas.getContext('webgl', contextAttrs) as WebGLRenderingContext | null);

    if (!gl) {
      setWebglMode('css-fallback');
      setWebglReady(false);
      return;
    }

    const activeMode: 'webgl2' | 'webgl1' = gl2 ? 'webgl2' : 'webgl1';
    setWebglMode(activeMode);

    const vShader = compileShader(
      gl,
      gl.VERTEX_SHADER,
      ORDER_FLOW_BURST_VERTEX_SHADER
    );
    const fShader = compileShader(
      gl,
      gl.FRAGMENT_SHADER,
      ORDER_FLOW_BURST_FRAGMENT_SHADER
    );
    if (!vShader || !fShader) {
      if (vShader) gl.deleteShader(vShader);
      if (fShader) gl.deleteShader(fShader);
      setWebglMode('css-fallback');
      setWebglReady(false);
      return;
    }

    const program = gl.createProgram();
    if (!program) {
      gl.deleteShader(vShader);
      gl.deleteShader(fShader);
      setWebglMode('css-fallback');
      setWebglReady(false);
      return;
    }

    gl.attachShader(program, vShader);
    gl.attachShader(program, fShader);
    gl.linkProgram(program);

    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      gl.deleteProgram(program);
      gl.deleteShader(vShader);
      gl.deleteShader(fShader);
      setWebglMode('css-fallback');
      setWebglReady(false);
      return;
    }

    // Full-screen quad (2 triangles)
    const positionBuffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, positionBuffer);
    gl.bufferData(
      gl.ARRAY_BUFFER,
      new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]),
      gl.STATIC_DRAW
    );

    const posLoc = gl.getAttribLocation(program, 'aPosition');
    const uTimeLoc = gl.getUniformLocation(program, 'uTime');
    const uResolutionLoc = gl.getUniformLocation(program, 'uResolution');
    const uInsetRatioLoc = gl.getUniformLocation(program, 'uInsetRatio');
    const uOverdriveLoc = gl.getUniformLocation(program, 'uOverdrive');
    const uBloomStrengthLoc = gl.getUniformLocation(program, 'uBloomStrength');
    const uBloomRadiusLoc = gl.getUniformLocation(program, 'uBloomRadius');
    const uBloomThresholdLoc = gl.getUniformLocation(program, 'uBloomThreshold');
    const uChromaticLoc = gl.getUniformLocation(program, 'uChromaticAberration');
    const uChromaticPulseLoc = gl.getUniformLocation(program, 'uChromaticPulseHz');
    const uShimmerSpeedLoc = gl.getUniformLocation(program, 'uShimmerSpeed');
    const uSeedLoc = gl.getUniformLocation(program, 'uSeed');
    const uPrimaryLoc = gl.getUniformLocation(program, 'uPrimaryColor');
    const uSecondaryLoc = gl.getUniformLocation(program, 'uSecondaryColor');
    const uAccentLoc = gl.getUniformLocation(program, 'uAccentColor');

    gl.useProgram(program);
    gl.enableVertexAttribArray(posLoc);
    gl.vertexAttribPointer(posLoc, 2, gl.FLOAT, false, 0, 0);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);

    let disposed = false;
    let rafId = 0;
    let timerId = 0;
    const startTimeMs = performance.now();

    const syncCanvasSize = () => {
      const rect = canvas.getBoundingClientRect();
      const dpr = isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2);
      const targetW = Math.max(64, Math.round(rect.width * dpr));
      const targetH = Math.max(64, Math.round(rect.height * dpr));
      if (canvas.width !== targetW || canvas.height !== targetH) {
        canvas.width = targetW;
        canvas.height = targetH;
      }
      return { cssW: Math.max(64, rect.width), cssH: Math.max(64, rect.height) };
    };

    const drawFrame = (elapsedSec: number) => {
      if (disposed) return;
      const st = stateRef.current;
      const { cssW, cssH } = syncCanvasSize();

      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);

      gl.useProgram(program);
      gl.uniform1f(uTimeLoc, elapsedSec);
      gl.uniform2f(uResolutionLoc, canvas.width, canvas.height);
      gl.uniform2f(
        uInsetRatioLoc,
        Math.min(0.28, OVERLAY_INSET_PX / cssW),
        Math.min(0.28, OVERLAY_INSET_PX / cssH)
      );
      gl.uniform1f(uOverdriveLoc, st.overdriveIntensity);
      gl.uniform1f(uBloomStrengthLoc, st.bloomStrength);
      gl.uniform1f(uBloomRadiusLoc, st.bloomRadiusPx);
      gl.uniform1f(uBloomThresholdLoc, st.bloomThreshold);
      gl.uniform1f(uChromaticLoc, st.chromaticAberration);
      gl.uniform1f(uChromaticPulseLoc, st.chromaticPulseHz);
      gl.uniform1f(uShimmerSpeedLoc, st.shimmerSpeed);
      gl.uniform1f(uSeedLoc, st.seed);
      gl.uniform3f(
        uPrimaryLoc,
        st.primaryColorRgb[0],
        st.primaryColorRgb[1],
        st.primaryColorRgb[2]
      );
      gl.uniform3f(
        uSecondaryLoc,
        st.secondaryColorRgb[0],
        st.secondaryColorRgb[1],
        st.secondaryColorRgb[2]
      );
      gl.uniform3f(
        uAccentLoc,
        st.accentColorRgb[0],
        st.accentColorRgb[1],
        st.accentColorRgb[2]
      );

      gl.drawArrays(gl.TRIANGLES, 0, 6);
      framesDrawnRef.current += 1;
      canvas.setAttribute('data-shader-frames', String(framesDrawnRef.current));
    };

    // Pace continuous shader draws cleanly on software WebGL via fenceSync + breathing room
    const scheduleNextSoftwareFrame = (cb: () => void) => {
      if (disposed) return;
      if (gl2 && typeof gl2.fenceSync === 'function') {
        const sync = gl2.fenceSync(gl2.SYNC_GPU_COMMANDS_COMPLETE, 0);
        gl2.flush();
        const poll = () => {
          if (disposed) {
            if (sync) gl2.deleteSync(sync);
            return;
          }
          const status = sync
            ? gl2.getSyncParameter(sync, gl2.SYNC_STATUS)
            : gl2.SIGNALED;
          if (status === gl2.UNSIGNALED) {
            timerId = window.setTimeout(poll, 8);
          } else {
            if (sync) gl2.deleteSync(sync);
            timerId = window.setTimeout(cb, 85);
          }
        };
        timerId = window.setTimeout(poll, 8);
      } else {
        gl.flush();
        timerId = window.setTimeout(cb, 110);
      }
    };

    const tick = () => {
      if (disposed) return;
      const st = stateRef.current;
      const elapsedSec = st.animated
        ? (performance.now() - startTimeMs) / 1000
        : 0.65;
      drawFrame(elapsedSec);
      if (!st.animated) return;
      if (isSoftwareGl) {
        scheduleNextSoftwareFrame(tick);
      } else {
        rafId = window.requestAnimationFrame(tick);
      }
    };

    setWebglReady(true);
    tick();

    return () => {
      disposed = true;
      if (rafId) window.cancelAnimationFrame(rafId);
      if (timerId) window.clearTimeout(timerId);
      if (positionBuffer) gl.deleteBuffer(positionBuffer);
      gl.deleteProgram(program);
      gl.deleteShader(vShader);
      gl.deleteShader(fShader);
      gl.getExtension('WEBGL_lose_context')?.loseContext();
    };
  }, []);

  if (webglMode === 'css-fallback') {
    const [r1, g1, b1] = shaderState.primaryColorRgb.map((c) => Math.round(c * 255));
    const [r2, g2, b2] = shaderState.accentColorRgb.map((c) => Math.round(c * 255));
    return (
      <span
        data-testid={`council-3d-hud-orderflow-webgl-shader-${personaId}`}
        data-webgl-ready="false"
        data-webgl-mode="css-fallback"
        data-bloom-strength={shaderState.bloomStrength}
        data-bloom-radius={shaderState.bloomRadiusPx}
        data-chromatic-aberration={shaderState.chromaticAberration}
        data-overdrive-ops={shaderState.ordersPerSec}
        aria-hidden="true"
        className="pointer-events-none absolute -inset-[6px] rounded-[8px] z-20"
        style={{
          boxShadow: `0 0 ${shaderState.bloomRadiusPx}px rgba(${r1},${g1},${b1},0.7), -3px 0 12px rgba(255,46,151,0.55), 3px 0 12px rgba(0,229,255,0.55), 0 0 ${Math.round(
            shaderState.bloomRadiusPx * 1.4
          )}px rgba(${r2},${g2},${b2},0.4)`,
        }}
      />
    );
  }

  return (
    <canvas
      ref={canvasRef}
      data-testid={`council-3d-hud-orderflow-webgl-shader-${personaId}`}
      data-webgl-ready={String(webglReady)}
      data-webgl-mode={webglMode}
      data-bloom-strength={shaderState.bloomStrength}
      data-bloom-radius={shaderState.bloomRadiusPx}
      data-chromatic-aberration={shaderState.chromaticAberration}
      data-overdrive-ops={shaderState.ordersPerSec}
      data-shader-frames="0"
      aria-hidden="true"
      className="pointer-events-none absolute -inset-[16px] w-[calc(100%+32px)] h-[calc(100%+32px)] z-20"
      style={{
        mixBlendMode: 'screen',
      }}
    />
  );
};

/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useEffect, useRef, useState } from 'react';
import {
  HandSceneController,
  type CameraPresetId,
  type LightingMoodId,
} from './hand/HandScene';
import type { FingerOverrides, GestureId } from './hand/kinematics';
import type { FinishMode, SkinToneId } from './hand/materials';
import { ControlDock } from './components/ControlDock';

const INITIAL_OVERRIDES: FingerOverrides = {
  enabled: false,
  thumb: 0.15,
  index: 0.2,
  middle: 0.25,
  ring: 0.3,
  pinky: 0.35,
};

export default function App() {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const controllerRef = useRef<HandSceneController | null>(null);

  const [gesture, setGesture] = useState<GestureId>('idle');
  const [skinTone, setSkinTone] = useState<SkinToneId>('olive');
  const [finish, setFinish] = useState<FinishMode>('living');
  const [lighting, setLighting] = useState<LightingMoodId>('studio');
  const [cameraPreset, setCameraPreset] = useState<CameraPresetId>('front');
  const [bpm, setBpm] = useState<number>(68);
  const [followCursor, setFollowCursor] = useState<boolean>(true);
  const [fingerOverrides, setFingerOverrides] = useState<FingerOverrides>(INITIAL_OVERRIDES);
  const [dockCollapsed, setDockCollapsed] = useState<boolean>(false);
  const [contextLost, setContextLost] = useState<boolean>(false);

  // Mount WebGL scene once; HUD state changes update via controllerRef without tearing down canvas
  useEffect(() => {
    const el = mountRef.current;
    if (!el) return;

    const controller = new HandSceneController(
      el,
      {
        gesture,
        skinTone,
        finish,
        lighting,
        cameraPreset,
        bpm,
        followCursor,
        fingerOverrides,
      },
      {
        onContextLost: () => setContextLost(true),
        onContextRestored: () => setContextLost(false),
      },
    );
    controllerRef.current = controller;

    return () => {
      controller.dispose();
      controllerRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Push control state changes smoothly into the running 3D controller
  useEffect(() => {
    controllerRef.current?.updateState({
      gesture,
      skinTone,
      finish,
      lighting,
      cameraPreset,
      bpm,
      followCursor,
      fingerOverrides,
    });
  }, [gesture, skinTone, finish, lighting, cameraPreset, bpm, followCursor, fingerOverrides]);

  // Expose lightweight state attributes on <body> for automated inspection
  useEffect(() => {
    document.body.dataset.gesture = fingerOverrides.enabled ? 'manual' : gesture;
    document.body.dataset.skin = skinTone;
    document.body.dataset.finish = finish;
    document.body.dataset.lighting = lighting;
    document.body.dataset.camera = cameraPreset;
  }, [gesture, skinTone, finish, lighting, cameraPreset, fingerOverrides.enabled]);

  // Keyboard hotkey 'H' to toggle controls dock for uninterrupted gallery viewing
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (e.key === 'h' || e.key === 'H') {
        setDockCollapsed((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const isLightBackdrop = lighting === 'daylight';

  return (
    <main
      className="relative w-full h-full overflow-hidden select-none"
      style={{ backgroundColor: isLightBackdrop ? '#e8e5e0' : lighting === 'backlight' ? '#160f0d' : '#131114' }}
    >
      {/* Dedicated isolated container for the Three.js WebGL canvas */}
      <div
        ref={mountRef}
        className="w-full h-full"
        aria-label="Interactive 3D anatomical hand viewport. Drag to orbit, scroll to zoom."
      />

      {/* Graceful fallback if WebGL context is lost */}
      {contextLost && (
        <div className="fixed inset-0 z-30 flex items-center justify-center bg-[#131114] text-[#f0ece6] px-6 text-center">
          <div className="max-w-sm space-y-2">
            <h2 className="font-display text-2xl font-medium">Viewport paused</h2>
            <p className="text-sm text-[#9e968e]">
              The graphics context was interrupted. Reload or wait a moment for rendering to resume.
            </p>
          </div>
        </div>
      )}

      {/* Quiet editorial title overlay (top-left, unobstructed center) */}
      <header className="fixed top-5 left-6 z-10 pointer-events-none">
        <h1
          className={`font-display text-3xl sm:text-4xl font-medium tracking-tight leading-none transition-colors ${
            isLightBackdrop ? 'text-[#1c1917]' : 'text-[#f2ede6]'
          }`}
        >
          Manus
        </h1>
        <p
          className={`mt-1.5 text-xs tracking-wide transition-colors ${
            isLightBackdrop ? 'text-stone-600' : 'text-[#9d958c]'
          }`}
        >
          <span>Right Hand Study</span>
          <span aria-hidden="true" className="mx-1.5">·</span>
          <span className="font-mono-num">{bpm} BPM</span>
          <span aria-hidden="true" className="mx-1.5 hidden sm:inline">·</span>
          <span className="hidden sm:inline">Drag to orbit</span>
        </p>
      </header>

      {/* Unified Collapsible Bottom Control Dock */}
      <ControlDock
        gesture={gesture}
        onGestureChange={setGesture}
        skinTone={skinTone}
        onSkinToneChange={setSkinTone}
        finish={finish}
        onFinishChange={setFinish}
        lighting={lighting}
        onLightingChange={setLighting}
        cameraPreset={cameraPreset}
        onCameraPresetChange={setCameraPreset}
        bpm={bpm}
        onBpmChange={setBpm}
        followCursor={followCursor}
        onFollowCursorChange={setFollowCursor}
        fingerOverrides={fingerOverrides}
        onFingerOverridesChange={setFingerOverrides}
        collapsed={dockCollapsed}
        onToggleCollapse={() => setDockCollapsed((c) => !c)}
        isLightBackdrop={isLightBackdrop}
      />
    </main>
  );
}

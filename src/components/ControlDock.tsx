import { useState, type CSSProperties } from 'react';
import { ChevronDown, ChevronUp, RotateCcw } from 'lucide-react';
import { GESTURE_SPECS, type FingerOverrides, type GestureId } from '../hand/kinematics';
import { SKIN_TONES, type FinishMode, type SkinToneId } from '../hand/materials';
import type { CameraPresetId, LightingMoodId } from '../hand/HandScene';

type DockTab = 'gestures' | 'skin' | 'lighting' | 'fingers';

interface ControlDockProps {
  gesture: GestureId;
  onGestureChange: (g: GestureId) => void;
  skinTone: SkinToneId;
  onSkinToneChange: (t: SkinToneId) => void;
  finish: FinishMode;
  onFinishChange: (f: FinishMode) => void;
  lighting: LightingMoodId;
  onLightingChange: (l: LightingMoodId) => void;
  cameraPreset: CameraPresetId;
  onCameraPresetChange: (c: CameraPresetId) => void;
  bpm: number;
  onBpmChange: (bpm: number) => void;
  followCursor: boolean;
  onFollowCursorChange: (follow: boolean) => void;
  fingerOverrides: FingerOverrides;
  onFingerOverridesChange: (next: FingerOverrides) => void;
  collapsed: boolean;
  onToggleCollapse: () => void;
  isLightBackdrop: boolean;
}

const CAMERA_LABELS: { id: CameraPresetId; label: string }[] = [
  { id: 'front', label: 'Front' },
  { id: 'back', label: 'Back' },
  { id: 'profile', label: 'Profile' },
  { id: 'nails', label: 'Nails' },
];

const LIGHTING_OPTIONS: { id: LightingMoodId; label: string }[] = [
  { id: 'studio', label: 'Gallery' },
  { id: 'backlight', label: 'Backlight' },
  { id: 'daylight', label: 'Daylight' },
];

const FINISH_OPTIONS: { id: FinishMode; label: string }[] = [
  { id: 'living', label: 'Living Skin' },
  { id: 'translucent', label: 'Translucent' },
  { id: 'clay', label: 'Clay' },
];

const FINGER_KEYS: { key: 'thumb' | 'index' | 'middle' | 'ring' | 'pinky'; label: string }[] = [
  { key: 'thumb', label: 'Thumb' },
  { key: 'index', label: 'Index' },
  { key: 'middle', label: 'Middle' },
  { key: 'ring', label: 'Ring' },
  { key: 'pinky', label: 'Pinky' },
];

export function ControlDock({
  gesture,
  onGestureChange,
  skinTone,
  onSkinToneChange,
  finish,
  onFinishChange,
  lighting,
  onLightingChange,
  cameraPreset,
  onCameraPresetChange,
  bpm,
  onBpmChange,
  followCursor,
  onFollowCursorChange,
  fingerOverrides,
  onFingerOverridesChange,
  collapsed,
  onToggleCollapse,
  isLightBackdrop,
}: ControlDockProps) {
  const [activeTab, setActiveTab] = useState<DockTab>('gestures');

  // Solid/high-opacity surfaces without CSS backdrop-filter so WebGL rendering never stalls
  const panelStyle: CSSProperties = {
    backgroundColor: isLightBackdrop ? 'rgba(244, 241, 236, 0.94)' : 'rgba(22, 19, 23, 0.92)',
    borderColor: isLightBackdrop ? 'rgba(28, 25, 23, 0.14)' : 'rgba(255, 255, 255, 0.11)',
    color: isLightBackdrop ? '#1f1c19' : '#efeae3',
    ['--slider-thumb-ring' as string]: isLightBackdrop ? '#f4f1ec' : '#161317',
  };

  const dividerClass = isLightBackdrop ? 'border-stone-900/10' : 'border-white/10';
  const mutedTextClass = isLightBackdrop ? 'text-stone-600' : 'text-[#9e968e]';
  const inactiveBtnClass = isLightBackdrop
    ? 'text-stone-700 hover:text-stone-950 hover:bg-stone-900/6'
    : 'text-[#bdb5ac] hover:text-[#f5f1ec] hover:bg-white/8';
  const activeBtnClass = isLightBackdrop
    ? 'bg-[#b56649] text-white'
    : 'bg-[#d68c70] text-[#1a1412] font-medium';
  const subtleTabActive = isLightBackdrop
    ? 'text-stone-950 border-[#b56649]'
    : 'text-[#f5f1ec] border-[#d68c70]';

  return (
    <div
      className="fixed bottom-4 left-1/2 -translate-x-1/2 z-20 flex flex-col items-center pointer-events-none"
      style={{ width: 'min(820px, calc(100vw - 24px))' }}
    >
      {/* Collapse / Expand toggle */}
      <button
        type="button"
        onClick={onToggleCollapse}
        aria-expanded={!collapsed}
        aria-label={collapsed ? 'Show controls' : 'Hide controls'}
        style={{
          backgroundColor: panelStyle.backgroundColor,
          borderColor: panelStyle.borderColor,
          color: panelStyle.color,
        }}
        className="pointer-events-auto flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border rounded-t-lg border-b-0 transition-opacity duration-200 hover:opacity-100 opacity-90 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-[#d68c70]"
      >
        {collapsed ? <ChevronUp size={13} /> : <ChevronDown size={13} />}
        <span>{collapsed ? 'Controls' : 'Hide'}</span>
      </button>

      {/* Main Dock Surface */}
      <div
        role="region"
        aria-label="Hand study controls"
        style={panelStyle}
        className={`pointer-events-auto w-full border rounded-xl overflow-hidden transition-all duration-200 ease-out origin-bottom ${
          collapsed
            ? 'opacity-0 translate-y-4 pointer-events-none h-0 border-0'
            : 'opacity-100 translate-y-0'
        }`}
      >
        {/* Top Row: Tabs + Camera View Selector (wraps gracefully into 2 neat rows on narrow mobile) */}
        <div
          className={`flex flex-wrap sm:flex-nowrap items-center justify-between gap-x-3 gap-y-2 px-4 py-2 border-b ${dividerClass}`}
        >
          <div role="tablist" aria-label="Control sections" className="flex items-center gap-4 shrink-0">
            {(
              [
                { id: 'gestures', label: 'Gestures' },
                { id: 'skin', label: 'Skin' },
                { id: 'lighting', label: 'Lighting' },
                { id: 'fingers', label: 'Fingers' },
              ] as const
            ).map((tab) => {
              const selected = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  role="tab"
                  type="button"
                  aria-selected={selected}
                  onClick={() => setActiveTab(tab.id)}
                  className={`py-1 text-xs font-medium border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-[#d68c70] ${
                    selected
                      ? subtleTabActive
                      : `border-transparent ${mutedTextClass} hover:opacity-100`
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-1 shrink-0" role="group" aria-label="Camera views">
            {CAMERA_LABELS.map((cam) => {
              const isActive = cameraPreset === cam.id;
              return (
                <button
                  key={cam.id}
                  type="button"
                  onClick={() => onCameraPresetChange(cam.id)}
                  aria-pressed={isActive}
                  className={`px-2.5 py-1 text-xs rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-[#d68c70] ${
                    isActive ? activeBtnClass : inactiveBtnClass
                  }`}
                >
                  {cam.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Active Tab Content */}
        <div className="px-4 py-3">
          {activeTab === 'gestures' && (
            <div className="flex flex-wrap sm:flex-nowrap items-center justify-between gap-3">
              <div className="flex items-center gap-1 overflow-x-auto pb-0.5 sm:pb-0" role="group" aria-label="Hand gestures">
                {GESTURE_SPECS.map((g) => {
                  const isActive = gesture === g.id && !fingerOverrides.enabled;
                  return (
                    <button
                      key={g.id}
                      type="button"
                      aria-pressed={isActive}
                      onClick={() => {
                        if (fingerOverrides.enabled) {
                          onFingerOverridesChange({ ...fingerOverrides, enabled: false });
                        }
                        onGestureChange(g.id);
                      }}
                      className={`px-3 py-1.5 text-xs rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-[#d68c70] ${
                        isActive ? activeBtnClass : inactiveBtnClass
                      }`}
                    >
                      {g.label}
                    </button>
                  );
                })}
              </div>

              <button
                type="button"
                aria-pressed={followCursor}
                onClick={() => onFollowCursorChange(!followCursor)}
                className={`px-2.5 py-1.5 text-xs rounded-md border transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-[#d68c70] ${
                  followCursor
                    ? isLightBackdrop
                      ? 'border-[#b56649]/60 text-[#9c5237] bg-[#b56649]/10'
                      : 'border-[#d68c70]/60 text-[#e9b29c] bg-[#d68c70]/12'
                    : `${dividerClass} ${mutedTextClass}`
                }`}
              >
                {followCursor ? 'Tracking On' : 'Track Cursor'}
              </button>
            </div>
          )}

          {activeTab === 'skin' && (
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div className="flex items-center gap-2.5" role="group" aria-label="Skin tone">
                {SKIN_TONES.map((tone) => {
                  const isActive = skinTone === tone.id && finish !== 'clay';
                  return (
                    <button
                      key={tone.id}
                      type="button"
                      onClick={() => {
                        if (finish === 'clay') onFinishChange('living');
                        onSkinToneChange(tone.id);
                      }}
                      aria-pressed={isActive}
                      aria-label={`Skin tone ${tone.label}`}
                      className={`flex items-center gap-2 px-2.5 py-1.5 text-xs rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-[#d68c70] ${
                        isActive ? activeBtnClass : inactiveBtnClass
                      }`}
                    >
                      <span
                        className="w-3.5 h-3.5 rounded-full border border-black/20 shrink-0"
                        style={{ backgroundColor: tone.swatch }}
                        aria-hidden="true"
                      />
                      <span>{tone.label}</span>
                    </button>
                  );
                })}
              </div>

              <div className="flex items-center gap-1" role="group" aria-label="Surface finish">
                {FINISH_OPTIONS.map((opt) => {
                  const isActive = finish === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      aria-pressed={isActive}
                      onClick={() => onFinishChange(opt.id)}
                      className={`px-2.5 py-1.5 text-xs rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-[#d68c70] ${
                        isActive ? activeBtnClass : inactiveBtnClass
                      }`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {activeTab === 'lighting' && (
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div className="flex items-center gap-1.5" role="group" aria-label="Lighting mood">
                {LIGHTING_OPTIONS.map((opt) => {
                  const isActive = lighting === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      aria-pressed={isActive}
                      onClick={() => onLightingChange(opt.id)}
                      className={`px-3 py-1.5 text-xs rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-[#d68c70] ${
                        isActive ? activeBtnClass : inactiveBtnClass
                      }`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>

              <label className="flex items-center gap-3 text-xs shrink-0">
                <span className={mutedTextClass}>Pulse</span>
                <input
                  type="range"
                  min={42}
                  max={128}
                  step={1}
                  value={bpm}
                  onChange={(e) => onBpmChange(Number(e.target.value))}
                  aria-label="Heart rate in beats per minute"
                  className="studio-slider w-28 sm:w-36"
                />
                <span className="font-mono-num w-14 text-right">{bpm} BPM</span>
              </label>
            </div>
          )}

          {activeTab === 'fingers' && (
            <div className="flex flex-col gap-2.5">
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
                {FINGER_KEYS.map(({ key, label }) => (
                  <label key={key} className="flex flex-col gap-1 text-xs">
                    <span className="flex items-center justify-between">
                      <span className={mutedTextClass}>{label}</span>
                      <span className="font-mono-num opacity-80">
                        {Math.round(fingerOverrides[key] * 100)}%
                      </span>
                    </span>
                    <input
                      type="range"
                      min={0}
                      max={1}
                      step={0.02}
                      value={fingerOverrides[key]}
                      onChange={(e) =>
                        onFingerOverridesChange({
                          ...fingerOverrides,
                          enabled: true,
                          [key]: Number(e.target.value),
                        })
                      }
                      aria-label={`${label} curl`}
                      className="studio-slider w-full"
                    />
                  </label>
                ))}
              </div>
              <div className="flex items-center justify-between">
                <span className={`text-xs ${mutedTextClass}`}>
                  {fingerOverrides.enabled
                    ? 'Manual articulation active'
                    : 'Drag any slider to pose individual digits'}
                </span>
                {fingerOverrides.enabled && (
                  <button
                    type="button"
                    onClick={() =>
                      onFingerOverridesChange({
                        enabled: false,
                        thumb: 0.15,
                        index: 0.2,
                        middle: 0.25,
                        ring: 0.3,
                        pinky: 0.35,
                      })
                    }
                    className={`flex items-center gap-1.5 px-2.5 py-1 text-xs rounded-md transition-colors cursor-pointer ${inactiveBtnClass}`}
                  >
                    <RotateCcw size={12} />
                    <span>Reset to Gesture</span>
                  </button>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

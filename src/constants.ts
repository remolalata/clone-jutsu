export const WASM_BASE_PATH =
  'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.34/wasm'

export const GESTURE_MODEL_PATH =
  'https://storage.googleapis.com/mediapipe-models/gesture_recognizer/gesture_recognizer/float16/1/gesture_recognizer.task'

export const SEGMENTER_MODEL_PATH =
  'https://storage.googleapis.com/mediapipe-models/image_segmenter/selfie_multiclass_256x256/float32/1/selfie_multiclass_256x256.tflite'

export const CUSTOM_SIGN_MATCH_THRESHOLD = 0.17
export const CUSTOM_SIGN_STABLE_FRAMES = 5

export const DRAWING_STYLES = {
  connector: {
    color: '#f97316',
    lineWidth: 3,
  },
  landmark: {
    color: '#f97316',
    fillColor: '#0f172a',
    lineWidth: 1.5,
    radius: 4,
  },
  label: {
    background: 'rgba(15, 23, 42, 0.88)',
    foreground: '#f8fafc',
    font: '600 14px system-ui, sans-serif',
    padding: 18,
  },
  clone: {
    alpha: 0.98,
    shadowColor: 'rgba(15, 23, 42, 0.28)',
    shadowBlur: 28,
  },
} as const

export const CLONE_LAYOUT = {
  widthRatio: 1,
  heightRatio: 1,
  slots: [
    { xRatio: -0.4, yRatio: -0.2 },
    { xRatio: -0.2, yRatio: -0.1 },
    { xRatio: 0.2, yRatio: -0.1 },
    { xRatio: 0.4, yRatio: -0.2 },
  ],
} as const

export const SMOKE_EFFECT = {
  revealDelayMs: 420,
  durationMs: 950,
  puffCount: 11,
  maxRadius: 62,
  color: 'rgba(226, 232, 240, 0.72)',
  edgeColor: 'rgba(148, 163, 184, 0.26)',
} as const

import type { NormalizedLandmark } from '@mediapipe/tasks-vision'

const FINGER_PAIRS = [
  [8, 6],
  [12, 10],
  [16, 14],
  [20, 18],
] as const

export function countRaisedFingers(landmarks: NormalizedLandmark[]) {
  return FINGER_PAIRS.reduce((count, [tipIndex, pipIndex]) => {
    const tip = landmarks[tipIndex]
    const pip = landmarks[pipIndex]

    if (!tip || !pip) {
      return count
    }

    return tip.y < pip.y ? count + 1 : count
  }, 0)
}

export function mirrorLandmarks(landmarks: NormalizedLandmark[]) {
  return landmarks.map((landmark) => ({
    ...landmark,
    x: 1 - landmark.x,
  }))
}

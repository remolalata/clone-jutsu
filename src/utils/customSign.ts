import type { GestureRecognizerResult, NormalizedLandmark } from '@mediapipe/tasks-vision'

export interface HandSignSnapshot {
  handedness: string
  landmarks: NormalizedLandmark[]
}

export interface RegisteredHandSign {
  hands: {
    handedness: string
    landmarks: {
      x: number
      y: number
      z: number
    }[]
  }[]
}

function round(value: number) {
  return Number(value.toFixed(4))
}

function normalizeLandmarks(landmarks: NormalizedLandmark[]) {
  const wrist = landmarks[0]

  if (!wrist) {
    return []
  }

  let maxDistance = 0

  for (const landmark of landmarks) {
    const dx = landmark.x - wrist.x
    const dy = landmark.y - wrist.y
    const dz = landmark.z - wrist.z
    const distance = Math.hypot(dx, dy, dz)

    if (distance > maxDistance) {
      maxDistance = distance
    }
  }

  const divisor = maxDistance || 1

  return landmarks.map((landmark) => ({
    x: round((landmark.x - wrist.x) / divisor),
    y: round((landmark.y - wrist.y) / divisor),
    z: round((landmark.z - wrist.z) / divisor),
  }))
}

function getHandDistance(
  liveLandmarks: NormalizedLandmark[],
  sampleLandmarks: RegisteredHandSign['hands'][number]['landmarks'],
) {
  const normalizedLive = normalizeLandmarks(liveLandmarks)

  if (normalizedLive.length !== sampleLandmarks.length) {
    return Number.POSITIVE_INFINITY
  }

  let totalDistance = 0

  for (const [index, liveLandmark] of normalizedLive.entries()) {
    const sampleLandmark = sampleLandmarks[index]

    if (!sampleLandmark) {
      return Number.POSITIVE_INFINITY
    }

    totalDistance += Math.hypot(
      liveLandmark.x - sampleLandmark.x,
      liveLandmark.y - sampleLandmark.y,
      liveLandmark.z - sampleLandmark.z,
    )
  }

  return totalDistance / normalizedLive.length
}

export function getTwoHandSnapshot(result: GestureRecognizerResult): HandSignSnapshot[] | null {
  const hands = result.landmarks
    .map((landmarks, index) => {
      const handedness = result.handedness[index]?.[0]?.categoryName

      if (!handedness) {
        return null
      }

      return {
        handedness,
        landmarks: structuredClone(landmarks),
      }
    })
    .filter((hand): hand is HandSignSnapshot => hand !== null)
    .sort((left, right) => left.handedness.localeCompare(right.handedness))

  if (hands.length !== 2) {
    return null
  }

  const handednessSet = new Set(hands.map((hand) => hand.handedness))

  if (!handednessSet.has('Left') || !handednessSet.has('Right')) {
    return null
  }

  return hands
}

export function formatRegisteredSign(snapshot: HandSignSnapshot[]) {
  const payload: RegisteredHandSign = {
    hands: snapshot.map((hand) => ({
      handedness: hand.handedness,
      landmarks: normalizeLandmarks(hand.landmarks),
    })),
  }

  return JSON.stringify(payload, null, 2)
}

export function findBestMatchingSign(
  snapshot: HandSignSnapshot[] | null,
  samples: RegisteredHandSign[],
) {
  if (!snapshot) {
    return null
  }

  let bestMatch:
    | {
        sampleIndex: number
        distance: number
      }
    | null = null

  for (const [sampleIndex, sample] of samples.entries()) {
    let totalDistance = 0

    for (const sampleHand of sample.hands) {
      const liveHand = snapshot.find(
        (hand) => hand.handedness === sampleHand.handedness,
      )

      if (!liveHand) {
        totalDistance = Number.POSITIVE_INFINITY
        break
      }

      totalDistance += getHandDistance(liveHand.landmarks, sampleHand.landmarks)
    }

    const averageDistance = totalDistance / sample.hands.length

    if (bestMatch === null || averageDistance < bestMatch.distance) {
      bestMatch = {
        sampleIndex,
        distance: averageDistance,
      }
    }
  }

  return bestMatch
}

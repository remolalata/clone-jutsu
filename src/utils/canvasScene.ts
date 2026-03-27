import {
  DrawingUtils,
  GestureRecognizer,
  type GestureRecognizerResult,
  type ImageSegmenterResult,
} from '@mediapipe/tasks-vision'

import { CLONE_LAYOUT, DRAWING_STYLES, SMOKE_EFFECT } from '../constants'
import { countRaisedFingers, mirrorLandmarks } from './handTracking'

interface CloneBuffers {
  cloneCanvas: HTMLCanvasElement
  foregroundCanvas: HTMLCanvasElement
  backgroundCanvas: HTMLCanvasElement
  maskCanvas: HTMLCanvasElement
}

function drawMirroredSource(
  context: CanvasRenderingContext2D,
  source: CanvasImageSource,
  x: number,
  y: number,
  width: number,
  height: number,
) {
  context.save()
  context.translate(x + width, y)
  context.scale(-1, 1)
  context.drawImage(source, 0, 0, width, height)
  context.restore()
}

function drawSegmentedClone(
  video: HTMLVideoElement,
  segmentationResult: ImageSegmenterResult,
  buffers: CloneBuffers,
  context: CanvasRenderingContext2D,
  destination: { x: number; y: number; width: number; height: number },
) {
  const categoryMask = segmentationResult.categoryMask
  if (!categoryMask) {
    return
  }

  const { cloneCanvas, maskCanvas } = buffers
  const maskContext = maskCanvas.getContext('2d')
  const cloneContext = cloneCanvas.getContext('2d')

  if (!maskContext || !cloneContext) {
    return
  }

  if (
    maskCanvas.width !== categoryMask.width ||
    maskCanvas.height !== categoryMask.height
  ) {
    maskCanvas.width = categoryMask.width
    maskCanvas.height = categoryMask.height
  }

  if (
    cloneCanvas.width !== video.videoWidth ||
    cloneCanvas.height !== video.videoHeight
  ) {
    cloneCanvas.width = video.videoWidth
    cloneCanvas.height = video.videoHeight
  }

  const maskData = categoryMask.getAsUint8Array()
  const maskImage = maskContext.createImageData(categoryMask.width, categoryMask.height)

  for (let index = 0; index < maskData.length; index += 1) {
    maskImage.data[index * 4 + 3] = maskData[index] === 0 ? 0 : 255
  }

  maskContext.putImageData(maskImage, 0, 0)

  cloneContext.clearRect(0, 0, cloneCanvas.width, cloneCanvas.height)
  cloneContext.drawImage(video, 0, 0, cloneCanvas.width, cloneCanvas.height)
  cloneContext.globalCompositeOperation = 'destination-in'
  cloneContext.drawImage(maskCanvas, 0, 0, cloneCanvas.width, cloneCanvas.height)
  cloneContext.globalCompositeOperation = 'source-over'

  context.save()
  context.globalAlpha = DRAWING_STYLES.clone.alpha
  context.shadowColor = DRAWING_STYLES.clone.shadowColor
  context.shadowBlur = DRAWING_STYLES.clone.shadowBlur
  drawMirroredSource(
    context,
    cloneCanvas,
    destination.x,
    destination.y,
    destination.width,
    destination.height,
  )
  context.restore()
}

function drawBaseLayers(
  video: HTMLVideoElement,
  segmentationResult: ImageSegmenterResult | null,
  buffers: CloneBuffers,
  context: CanvasRenderingContext2D,
  canvas: HTMLCanvasElement,
) {
  if (!segmentationResult?.categoryMask) {
    drawMirroredSource(context, video, 0, 0, canvas.width, canvas.height)
    return
  }

  const categoryMask = segmentationResult.categoryMask
  const { backgroundCanvas, foregroundCanvas, maskCanvas } = buffers
  const maskContext = maskCanvas.getContext('2d')
  const backgroundContext = backgroundCanvas.getContext('2d')
  const foregroundContext = foregroundCanvas.getContext('2d')

  if (!maskContext || !backgroundContext || !foregroundContext) {
    drawMirroredSource(context, video, 0, 0, canvas.width, canvas.height)
    return
  }

  if (
    maskCanvas.width !== categoryMask.width ||
    maskCanvas.height !== categoryMask.height
  ) {
    maskCanvas.width = categoryMask.width
    maskCanvas.height = categoryMask.height
  }

  if (
    backgroundCanvas.width !== video.videoWidth ||
    backgroundCanvas.height !== video.videoHeight
  ) {
    backgroundCanvas.width = video.videoWidth
    backgroundCanvas.height = video.videoHeight
  }

  if (
    foregroundCanvas.width !== video.videoWidth ||
    foregroundCanvas.height !== video.videoHeight
  ) {
    foregroundCanvas.width = video.videoWidth
    foregroundCanvas.height = video.videoHeight
  }

  const maskData = categoryMask.getAsUint8Array()
  const maskImage = maskContext.createImageData(categoryMask.width, categoryMask.height)

  for (let index = 0; index < maskData.length; index += 1) {
    maskImage.data[index * 4 + 3] = maskData[index] === 0 ? 0 : 255
  }

  maskContext.putImageData(maskImage, 0, 0)

  backgroundContext.clearRect(0, 0, backgroundCanvas.width, backgroundCanvas.height)
  backgroundContext.drawImage(video, 0, 0, backgroundCanvas.width, backgroundCanvas.height)
  backgroundContext.globalCompositeOperation = 'destination-out'
  backgroundContext.drawImage(maskCanvas, 0, 0, backgroundCanvas.width, backgroundCanvas.height)
  backgroundContext.globalCompositeOperation = 'source-over'

  foregroundContext.clearRect(0, 0, foregroundCanvas.width, foregroundCanvas.height)
  foregroundContext.drawImage(video, 0, 0, foregroundCanvas.width, foregroundCanvas.height)
  foregroundContext.globalCompositeOperation = 'destination-in'
  foregroundContext.drawImage(maskCanvas, 0, 0, foregroundCanvas.width, foregroundCanvas.height)
  foregroundContext.globalCompositeOperation = 'source-over'

  drawMirroredSource(context, backgroundCanvas, 0, 0, canvas.width, canvas.height)
}

function getCloneDestinations(canvas: HTMLCanvasElement) {
  const width = canvas.width * CLONE_LAYOUT.widthRatio
  const height = canvas.height * CLONE_LAYOUT.heightRatio

  return CLONE_LAYOUT.slots.map((slot) => ({
    x: canvas.width * slot.xRatio,
    y: canvas.height * slot.yRatio,
    width,
    height,
  }))
}

function drawHandOverlay(
  result: GestureRecognizerResult,
  context: CanvasRenderingContext2D,
  canvas: HTMLCanvasElement,
) {
  const drawingUtils = new DrawingUtils(context)

  for (const [index, landmarks] of result.landmarks.entries()) {
    const mirroredLandmarks = mirrorLandmarks(landmarks)

    drawingUtils.drawConnectors(
      mirroredLandmarks,
      GestureRecognizer.HAND_CONNECTIONS,
      DRAWING_STYLES.connector,
    )
    drawingUtils.drawLandmarks(mirroredLandmarks, DRAWING_STYLES.landmark)

    const handedness = result.handedness[index]?.[0]?.categoryName
    const wrist = landmarks[0]

    if (!handedness || !wrist) {
      continue
    }

    const label = `${handedness} • ${String(countRaisedFingers(landmarks))}`
    const x = (1 - wrist.x) * canvas.width
    const y = wrist.y * canvas.height

    context.save()
    context.font = DRAWING_STYLES.label.font
    context.fillStyle = DRAWING_STYLES.label.background
    context.fillRect(
      x - 8,
      y - 34,
      context.measureText(label).width + DRAWING_STYLES.label.padding,
      28,
    )
    context.fillStyle = DRAWING_STYLES.label.foreground
    context.fillText(label, x, y - 14)
    context.restore()
  }
}

export function drawScene(args: {
  video: HTMLVideoElement
  result: GestureRecognizerResult
  segmentationResult: ImageSegmenterResult | null
  context: CanvasRenderingContext2D
  canvas: HTMLCanvasElement
  cloneEnabled: boolean
  buffers: CloneBuffers
  summonProgress: number | null
}) {
  const {
    video,
    result,
    segmentationResult,
    context,
    canvas,
    cloneEnabled,
    buffers,
    summonProgress,
  } = args

  context.clearRect(0, 0, canvas.width, canvas.height)
  drawBaseLayers(video, segmentationResult, buffers, context, canvas)

  const cloneDestinations = getCloneDestinations(canvas)

  if (summonProgress !== null) {
    for (const cloneDestination of cloneDestinations) {
      const centerX = cloneDestination.x + cloneDestination.width * 0.5
      const baseY = cloneDestination.y + cloneDestination.height * 0.96
      const spread = cloneDestination.width * 0.2

      for (let index = 0; index < SMOKE_EFFECT.puffCount; index += 1) {
        const puffOffset = index / SMOKE_EFFECT.puffCount
        const horizontalOffset =
          Math.sin(puffOffset * Math.PI * 2 + summonProgress * 3.4) *
          spread *
          (0.22 + puffOffset * 0.72)
        const riseDistance =
          cloneDestination.height * (0.1 + puffOffset * 0.38) * summonProgress
        const radius =
          SMOKE_EFFECT.maxRadius *
          (0.42 + 0.9 * summonProgress) *
          (1 - puffOffset * 0.028)
        const alpha = Math.max(0, 1 - summonProgress * 0.82 - puffOffset * 0.022)
        const x = centerX + horizontalOffset
        const y = baseY - riseDistance

        context.save()
        context.globalAlpha = alpha
        context.fillStyle = SMOKE_EFFECT.color
        context.shadowColor = SMOKE_EFFECT.edgeColor
        context.shadowBlur = 42
        context.beginPath()
        context.arc(x, y, radius, 0, Math.PI * 2)
        context.fill()
        context.restore()
      }
    }
  }

  if (cloneEnabled && segmentationResult) {
    for (const cloneDestination of cloneDestinations) {
      drawSegmentedClone(video, segmentationResult, buffers, context, cloneDestination)
    }
  }

  if (segmentationResult?.categoryMask) {
    drawMirroredSource(
      context,
      buffers.foregroundCanvas,
      0,
      0,
      canvas.width,
      canvas.height,
    )
  }

  drawHandOverlay(result, context, canvas)
}

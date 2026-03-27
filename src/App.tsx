import './App.css'

import {
  FilesetResolver,
  GestureRecognizer,
  ImageSegmenter,
} from '@mediapipe/tasks-vision'
import { useEffect, useRef, useState } from 'react'

import StatusRow from './components/StatusRow'
import {
  CUSTOM_SIGN_MATCH_THRESHOLD,
  CUSTOM_SIGN_STABLE_FRAMES,
  GESTURE_MODEL_PATH,
  SEGMENTER_MODEL_PATH,
  SMOKE_EFFECT,
  WASM_BASE_PATH,
} from './constants'
import { CUSTOM_SIGN_SAMPLES } from './data/customSignSamples'
import { drawScene } from './utils/canvasScene'
import {
  findBestMatchingSign,
  formatRegisteredSign,
  getTwoHandSnapshot,
} from './utils/customSign'

function App() {
  const videoRef = useRef<HTMLVideoElement | null>(null)
  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const streamRef = useRef<MediaStream | null>(null)
  const gestureRecognizerRef = useRef<GestureRecognizer | null>(null)
  const imageSegmenterRef = useRef<ImageSegmenter | null>(null)
  const animationFrameRef = useRef<number | null>(null)
  const lastVideoTimeRef = useRef(-1)
  const stableMatchFrameCountRef = useRef(0)
  const signTriggerActiveRef = useRef(false)
  const cloneEffectEnabledRef = useRef(false)
  const summonStartTimeRef = useRef<number | null>(null)
  const cloneRevealTimeRef = useRef<number | null>(null)
  const cloneCanvasRef = useRef<HTMLCanvasElement | null>(null)
  const foregroundCanvasRef = useRef<HTMLCanvasElement | null>(null)
  const backgroundCanvasRef = useRef<HTMLCanvasElement | null>(null)
  const maskCanvasRef = useRef<HTMLCanvasElement | null>(null)
  const latestTwoHandSnapshotRef = useRef<ReturnType<typeof getTwoHandSnapshot>>(null)

  const [status, setStatus] = useState('Requesting camera access...')
  const [error, setError] = useState<string | null>(null)
  const [handCount, setHandCount] = useState(0)
  const [lastGesture, setLastGesture] = useState('Waiting for two-hand sign')
  const [sequenceProgress, setSequenceProgress] = useState('Custom sign: not matched')
  const [cloneEffectLabel, setCloneEffectLabel] = useState('Clone effect: idle')
  const [registrationCountdown, setRegistrationCountdown] = useState<number | null>(null)
  const [registrationDeadline, setRegistrationDeadline] = useState<number | null>(null)
  const [registrationStatus, setRegistrationStatus] = useState(
    'Registration idle: start the 5-second timer when both hands are ready.',
  )
  const [registeredSign, setRegisteredSign] = useState<string | null>(null)
  const handCountLabel =
    handCount === 1 ? '1 hand detected' : `${String(handCount)} hands detected`

  useEffect(() => {
    if (registrationDeadline === null) {
      return
    }

    const intervalId = window.setInterval(() => {
      const remainingMs = registrationDeadline - Date.now()

      if (remainingMs <= 0) {
        window.clearInterval(intervalId)
        setRegistrationDeadline(null)
        setRegistrationCountdown(null)

        const snapshot = latestTwoHandSnapshotRef.current

        if (!snapshot) {
          setRegistrationStatus(
            'Registration failed: show exactly two hands with clear Left and Right labels.',
          )
          return
        }

        setRegisteredSign(formatRegisteredSign(snapshot))
        setRegistrationStatus(
          'Registration complete: recorded the current two-hand sign.',
        )
        setStatus('Custom sign recorded')
        return
      }

      setRegistrationCountdown(Math.ceil(remainingMs / 1000))
    }, 100)

    return () => {
      window.clearInterval(intervalId)
    }
  }, [registrationDeadline])

  useEffect(() => {
    const abortController = new AbortController()

    const stopLoop = () => {
      if (animationFrameRef.current !== null) {
        cancelAnimationFrame(animationFrameRef.current)
        animationFrameRef.current = null
      }
    }

    const renderFrame = () => {
      const video = videoRef.current
      const canvas = canvasRef.current
      const gestureRecognizer = gestureRecognizerRef.current
      const imageSegmenter = imageSegmenterRef.current

      if (!video || !canvas || !gestureRecognizer) {
        return
      }

      if (video.readyState < HTMLMediaElement.HAVE_CURRENT_DATA) {
        animationFrameRef.current = requestAnimationFrame(renderFrame)
        return
      }

      if (canvas.width !== video.videoWidth || canvas.height !== video.videoHeight) {
        canvas.width = video.videoWidth
        canvas.height = video.videoHeight
      }

      const context = canvas.getContext('2d')
      if (!context) {
        setError('Canvas rendering is unavailable in this browser.')
        stopLoop()
        return
      }

      if (video.currentTime !== lastVideoTimeRef.current) {
        lastVideoTimeRef.current = video.currentTime
        const now = performance.now()
        const result = gestureRecognizer.recognizeForVideo(video, now)
        latestTwoHandSnapshotRef.current = getTwoHandSnapshot(result)
        const shouldSegment =
          imageSegmenter !== null &&
          (cloneEffectEnabledRef.current || summonStartTimeRef.current !== null)
        const segmentationResult = shouldSegment
          ? imageSegmenter.segmentForVideo(video, now)
          : null
        const bestMatch = findBestMatchingSign(
          latestTwoHandSnapshotRef.current,
          CUSTOM_SIGN_SAMPLES,
        )
        const summonStartTime = summonStartTimeRef.current
        const cloneRevealTime = cloneRevealTimeRef.current
        let summonProgress: number | null = null

        if (summonStartTime !== null) {
          summonProgress = Math.min(
            1,
            (now - summonStartTime) / SMOKE_EFFECT.durationMs,
          )
        }

        if (
          cloneRevealTime !== null &&
          !cloneEffectEnabledRef.current &&
          now >= cloneRevealTime
        ) {
          cloneEffectEnabledRef.current = true
          setCloneEffectLabel('Clone effect: active')
          setStatus('Clone summoned')
        }

        if (summonProgress === 1) {
          summonStartTimeRef.current = null
          cloneRevealTimeRef.current = null
          summonProgress = null
        }

        setHandCount(result.landmarks.length)
        setLastGesture(
          bestMatch === null
            ? 'Two hands not ready'
            : `Best sample: ${String(bestMatch.sampleIndex + 1)} (${bestMatch.distance.toFixed(3)})`,
        )

        if (
          bestMatch !== null &&
          bestMatch.distance <= CUSTOM_SIGN_MATCH_THRESHOLD
        ) {
          stableMatchFrameCountRef.current += 1
          setSequenceProgress(
            `Custom sign: matching sample ${String(bestMatch.sampleIndex + 1)}`,
          )
        } else {
          stableMatchFrameCountRef.current = 0
          signTriggerActiveRef.current = false
          setSequenceProgress('Custom sign: not matched')
        }

        if (
          bestMatch !== null &&
          bestMatch.distance <= CUSTOM_SIGN_MATCH_THRESHOLD &&
          stableMatchFrameCountRef.current >= CUSTOM_SIGN_STABLE_FRAMES &&
          !signTriggerActiveRef.current
        ) {
          signTriggerActiveRef.current = true
          stableMatchFrameCountRef.current = 0
          cloneEffectEnabledRef.current = false
          summonStartTimeRef.current = now
          cloneRevealTimeRef.current = now + SMOKE_EFFECT.revealDelayMs
          setCloneEffectLabel('Clone effect: summoning')
          setStatus('Smoke jutsu in progress')
          setSequenceProgress(
            `Custom sign matched: sample ${String(bestMatch.sampleIndex + 1)}`,
          )
        }

        drawScene({
          video,
          result,
          segmentationResult,
          context,
          canvas,
          cloneEnabled: cloneEffectEnabledRef.current,
          buffers: {
            cloneCanvas:
              cloneCanvasRef.current ?? (cloneCanvasRef.current = document.createElement('canvas')),
            foregroundCanvas:
              foregroundCanvasRef.current ??
              (foregroundCanvasRef.current = document.createElement('canvas')),
            backgroundCanvas:
              backgroundCanvasRef.current ??
              (backgroundCanvasRef.current = document.createElement('canvas')),
            maskCanvas:
              maskCanvasRef.current ?? (maskCanvasRef.current = document.createElement('canvas')),
          },
          summonProgress,
        })
        segmentationResult?.close()
      }

      animationFrameRef.current = requestAnimationFrame(renderFrame)
    }

    const start = async () => {
      let pendingStream: MediaStream | null = null
      let pendingGestureRecognizer: GestureRecognizer | null = null
      let pendingImageSegmenter: ImageSegmenter | null = null

      try {
        pendingStream = await navigator.mediaDevices.getUserMedia({
          audio: false,
          video: {
            facingMode: 'user',
            width: { ideal: 1280 },
            height: { ideal: 720 },
          },
        })

        abortController.signal.throwIfAborted()

        const stream = pendingStream
        streamRef.current = stream

        const video = videoRef.current
        if (!video) {
          throw new Error('Video element is unavailable.')
        }

        video.srcObject = stream
        await video.play()

        setStatus('Loading MediaPipe gesture recognizer...')

        const vision = await FilesetResolver.forVisionTasks(WASM_BASE_PATH)
        pendingGestureRecognizer = await GestureRecognizer.createFromOptions(vision, {
          baseOptions: {
            modelAssetPath: GESTURE_MODEL_PATH,
          },
          numHands: 2,
          runningMode: 'VIDEO',
          minHandDetectionConfidence: 0.5,
          minHandPresenceConfidence: 0.5,
          minTrackingConfidence: 0.5,
          cannedGesturesClassifierOptions: {
            scoreThreshold: 0.6,
          },
        })
        pendingImageSegmenter = await ImageSegmenter.createFromOptions(vision, {
          baseOptions: {
            modelAssetPath: SEGMENTER_MODEL_PATH,
          },
          runningMode: 'VIDEO',
          outputCategoryMask: true,
          outputConfidenceMasks: false,
        })

        abortController.signal.throwIfAborted()

        const gestureRecognizer = pendingGestureRecognizer
        const imageSegmenter = pendingImageSegmenter
        gestureRecognizerRef.current = gestureRecognizer
        imageSegmenterRef.current = imageSegmenter
        setStatus('Show your registered two-hand sign')
        renderFrame()
      } catch (caughtError) {
        if (caughtError instanceof DOMException && caughtError.name === 'AbortError') {
          for (const track of pendingStream?.getTracks() ?? []) {
            track.stop()
          }
          pendingGestureRecognizer?.close()
          pendingImageSegmenter?.close()
          return
        }

        const message =
          caughtError instanceof Error
            ? caughtError.message
            : 'Failed to initialize gesture recognition.'

        setError(message)
        setStatus('Unable to start gesture recognition')
      }
    }

    void start()

    return () => {
      abortController.abort()
      stopLoop()

      gestureRecognizerRef.current?.close()
      gestureRecognizerRef.current = null
      imageSegmenterRef.current?.close()
      imageSegmenterRef.current = null

      for (const track of streamRef.current?.getTracks() ?? []) {
        track.stop()
      }

      streamRef.current = null
      cloneCanvasRef.current = null
      foregroundCanvasRef.current = null
      backgroundCanvasRef.current = null
      maskCanvasRef.current = null
      summonStartTimeRef.current = null
      cloneRevealTimeRef.current = null
      latestTwoHandSnapshotRef.current = null
      stableMatchFrameCountRef.current = 0
      signTriggerActiveRef.current = false
    }
  }, [])

  return (
    <main className="app">
      <section className="panel">
        <div className="copy">
          <p className="eyebrow">MediaPipe Tasks Vision</p>
          <h1>Custom Sign Trigger</h1>
          <p className="description">
            The webcam feed is processed in real time with{' '}
            <code>@mediapipe/tasks-vision</code>. The clone summon now matches
            your saved two-hand sign samples with OR logic, and the registration
            tool below still lets you capture more samples to share.
          </p>
        </div>

        <div className="statusRow">
          <span className="status">{status}</span>
          <StatusRow
            items={[
              handCountLabel,
              lastGesture,
              sequenceProgress,
              cloneEffectLabel,
            ]}
          />
        </div>

        <div className="registrationPanel">
          <button
            type="button"
            className="registerButton"
            onClick={() => {
              setError(null)
              setRegisteredSign(null)
              setStatus('Capturing custom sign')
              setLastGesture('Hold both hands in frame')
              setSequenceProgress('Custom sign registration')
              setCloneEffectLabel('Clone effect: idle')
              setRegistrationStatus(
                'Registration started: hold your two-hand sign for 5 seconds.',
              )
              setRegistrationCountdown(5)
              setRegistrationDeadline(Date.now() + 5_000)
            }}
          >
            Start 5s Capture
          </button>
          <p className="registrationStatus">
            {registrationCountdown !== null
              ? `Recording in ${String(registrationCountdown)}...`
              : registrationStatus}
          </p>
        </div>

        {registeredSign ? (
          <section className="recordedSign">
            <h2>Recorded Sign</h2>
            <pre>{registeredSign}</pre>
          </section>
        ) : null}

        {error ? <p className="error">{error}</p> : null}

        <div className="cameraFrame">
          <video ref={videoRef} className="cameraFeed" autoPlay muted playsInline />
          <canvas ref={canvasRef} className="sceneCanvas" />
        </div>
      </section>
    </main>
  )
}

export default App

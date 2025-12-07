import { FilesetResolver, HandLandmarker, NormalizedLandmark } from "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.3/+esm";
import { HandGesture } from '../types';

// MediaPipe Configuration
const VISION_URL = "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.3/wasm";

let handLandmarker: HandLandmarker | null = null;
let lastVideoTime = -1;

export const initializeHandTracking = async (): Promise<void> => {
  if (handLandmarker) return;

  const vision = await FilesetResolver.forVisionTasks(VISION_URL);
  handLandmarker = await HandLandmarker.createFromOptions(vision, {
    baseOptions: {
      modelAssetPath: `https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task`,
      delegate: "GPU"
    },
    runningMode: "VIDEO",
    numHands: 1
  });
};

// Moving Average buffer for smoothing
const positionBuffer: { x: number, y: number }[] = [];
const BUFFER_SIZE = 3;

// Previous frames for velocity/gesture detection
let prevIndexTipY = 0;
let prevThumbTipY = 0;
// Cooldowns to prevent spamming clicks
let leftClickCooldown = 0;
let rightClickCooldown = 0;

export const detectGestures = (video: HTMLVideoElement): HandGesture => {
  const result: HandGesture = {
    cursor: { x: 0.5, y: 0.5 },
    indexTip: { x: 0.5, y: 0.5 },
    isLeftClick: false,
    isRightClick: false,
    detected: false
  };

  if (!handLandmarker || video.currentTime === lastVideoTime) return result;

  lastVideoTime = video.currentTime;
  const startTimeMs = performance.now();
  const detection = handLandmarker.detectForVideo(video, startTimeMs);

  if (detection.landmarks && detection.landmarks.length > 0) {
    const landmarks = detection.landmarks[0]; // Assuming 1 hand
    result.detected = true;

    // Landmarks:
    // 0: Wrist
    // 4: Thumb Tip
    // 8: Index Tip
    const indexTip = landmarks[8];
    const thumbTip = landmarks[4];
    
    // Store raw index tip for video overlay visualization
    result.indexTip = { x: indexTip.x, y: indexTip.y };

    // 1. Cursor Movement: Control via Midpoint of Index Tip and Thumb Tip
    // Invert X because webcam is mirrored in our logic usually, but here we keep raw 
    // and handle mirroring in the UI/3D mapping
    const rawX = 1 - ((indexTip.x + thumbTip.x) / 2); 
    const rawY = (indexTip.y + thumbTip.y) / 2;

    // Smoothing
    positionBuffer.push({ x: rawX, y: rawY });
    if (positionBuffer.length > BUFFER_SIZE) positionBuffer.shift();

    const smoothed = positionBuffer.reduce((acc, curr) => ({ x: acc.x + curr.x, y: acc.y + curr.y }), { x: 0, y: 0 });
    result.cursor.x = smoothed.x / positionBuffer.length;
    result.cursor.y = smoothed.y / positionBuffer.length;

    // 2. Gesture Detection
    // We compare Tip position relative to the Wrist (0) to be robust against hand position changes.
    const wrist = landmarks[0];
    
    // Relative Y coordinates (Y increases downwards in screen space)
    const relIndexY = indexTip.y - wrist.y; 
    const relThumbY = thumbTip.y - wrist.y;

    // Constants
    const FLICK_THRESHOLD = 0.04; // Sensitivity
    const COOLDOWN_FRAMES = 15;

    // Left Click: Index Finger Up (Negative delta Y in screen space is Up)
    const deltaIndex = relIndexY - prevIndexTipY;
    
    if (leftClickCooldown > 0) {
        leftClickCooldown--;
    } else if (deltaIndex < -FLICK_THRESHOLD) { 
        // Significant upward movement
        result.isLeftClick = true;
        leftClickCooldown = COOLDOWN_FRAMES;
    }

    // Right Click: Thumb Down (Positive delta Y is Down)
    const deltaThumb = relThumbY - prevThumbTipY;
    
    if (rightClickCooldown > 0) {
        rightClickCooldown--;
    } else if (deltaThumb > FLICK_THRESHOLD) {
        // Significant downward movement
        result.isRightClick = true;
        rightClickCooldown = COOLDOWN_FRAMES;
    }

    // Update history
    prevIndexTipY = relIndexY;
    prevThumbTipY = relThumbY;
  }

  return result;
};
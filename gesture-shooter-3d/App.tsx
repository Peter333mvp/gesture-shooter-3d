import React, { useEffect, useRef, useState, useCallback } from 'react';
import { Canvas } from '@react-three/fiber';
import { initializeHandTracking, detectGestures } from './services/handTracking';
import { Coordinates, GameState, Target } from './types';
import { World } from './components/World';
import { Target as TargetIcon, Crosshair, Zap, Hand, LocateFixed } from 'lucide-react';

export default function App() {
  // State
  const [gameState, setGameState] = useState<GameState>(GameState.LOADING);
  const [cursor, setCursor] = useState<Coordinates>({ x: 0.5, y: 0.5 });
  const [indexTipPos, setIndexTipPos] = useState<Coordinates>({ x: 0.5, y: 0.5 });
  const [isHandDetected, setIsHandDetected] = useState(false);
  const [isShooting, setIsShooting] = useState(false);
  const [score, setScore] = useState(0);
  const [timeLeft, setTimeLeft] = useState(60);
  const [targets, setTargets] = useState<Target[]>([]);
  
  // Refs
  const videoRef = useRef<HTMLVideoElement>(null);
  const requestRef = useRef<number>(0);
  const lastSpawnTime = useRef<number>(0);

  // Initialization
  useEffect(() => {
    const startCamera = async () => {
      try {
        await initializeHandTracking();
        const stream = await navigator.mediaDevices.getUserMedia({ 
            video: { 
                width: 640, 
                height: 480,
                facingMode: 'user' 
            } 
        });
        
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          videoRef.current.onloadedmetadata = () => {
             videoRef.current?.play();
             setGameState(GameState.MENU);
          };
        }
      } catch (err) {
        console.error("Camera init failed:", err);
        alert("Camera access is required for gesture control.");
      }
    };
    startCamera();
  }, []);

  // Game Loop & Gesture Processing
  const animate = useCallback((time: number) => {
    if (videoRef.current && videoRef.current.readyState >= 2) {
      const gesture = detectGestures(videoRef.current);
      
      setCursor(gesture.cursor);
      setIndexTipPos(gesture.indexTip);
      setIsHandDetected(gesture.detected);

      // Handle Shooting (Left Click Gesture)
      if (gesture.isLeftClick) {
        setIsShooting(true);
        // Reset shooting flag quickly for animation
        setTimeout(() => setIsShooting(false), 100);
      }

      // Handle Reload/Alt (Right Click Gesture)
      if (gesture.isRightClick) {
         // Placeholder for reload mechanic if needed
         console.log("Right click gesture detected (Thumb Down)");
      }
    }

    // Game Logic
    if (gameState === GameState.PLAYING) {
       // Spawn targets logic
       if (time - lastSpawnTime.current > 1500) { // Spawn every 1.5s
          spawnTarget();
          lastSpawnTime.current = time;
       }
    }

    requestRef.current = requestAnimationFrame(animate);
  }, [gameState]);

  useEffect(() => {
    requestRef.current = requestAnimationFrame(animate);
    return () => {
      if (requestRef.current) cancelAnimationFrame(requestRef.current);
    };
  }, [animate]);

  // Timer
  useEffect(() => {
    if (gameState === GameState.PLAYING && timeLeft > 0) {
        const timer = setInterval(() => setTimeLeft(p => p - 1), 1000);
        return () => clearInterval(timer);
    } else if (timeLeft === 0) {
        setGameState(GameState.GAME_OVER);
    }
  }, [gameState, timeLeft]);

  // Logic Helpers
  const spawnTarget = () => {
    setTargets(prev => {
        // Cleanup old inactive targets
        const active = prev.filter(t => t.active);
        if (active.length >= 5) return prev; // Max targets

        const id = Math.random().toString(36).substr(2, 9);
        // Random position within aiming view
        const x = (Math.random() * 8) - 4; // -4 to 4
        const y = (Math.random() * 4) - 1; // -1 to 3
        const z = -5 - Math.random() * 5; // -5 to -10

        return [...active, { id, position: [x, y, z], active: true, points: 10 }];
    });
  };

  const handleShootTarget = (id: string) => {
    setTargets(prev => prev.map(t => {
        if (t.id === id && t.active) {
            setScore(s => s + t.points);
            // Play sound effect ideally
            return { ...t, active: false };
        }
        return t;
    }));
  };

  const startGame = () => {
      setScore(0);
      setTimeLeft(60);
      setTargets([]);
      setGameState(GameState.PLAYING);
  };

  return (
    <div className="relative w-full h-screen bg-black overflow-hidden select-none">
      {/* Video Feed & Index Finger Overlay */}
      <div className="absolute top-4 right-4 w-52 h-40 z-40 rounded-lg overflow-hidden border-2 border-cyan-500/50 bg-black/50">
          <div className="relative w-full h-full">
            {/* The video is mirrored via CSS scale-x-[-1] */}
            <video 
                ref={videoRef} 
                className="absolute inset-0 w-full h-full object-cover opacity-80 scale-x-[-1]"
                playsInline 
                muted 
            />
            {/* 
               Overlay for Index Finger. 
               Because the video is mirrored (scale-x-[-1]), we need to position the overlay appropriately.
               MediaPipe gives X from 0 (Left) to 1 (Right) of the *image*.
               When mirrored, Image-Left (0) is Visual-Right.
               So visual LEFT = (1 - x) * 100%.
            */}
            {isHandDetected && (
                <div 
                    className="absolute w-6 h-6 transform -translate-x-1/2 -translate-y-1/2 pointer-events-none flex items-center justify-center"
                    style={{
                        left: `${(1 - indexTipPos.x) * 100}%`,
                        top: `${indexTipPos.y * 100}%`
                    }}
                >
                    <LocateFixed className="text-green-400 drop-shadow-md animate-pulse" size={24} />
                </div>
            )}
            
            {/* Hand Status Text */}
            <div className={`absolute top-2 right-2 px-1.5 py-0.5 rounded text-[10px] font-bold ${isHandDetected ? 'bg-green-500/80 text-black' : 'bg-red-500/80 text-white'}`}>
                {isHandDetected ? 'TRACKING' : 'NO HAND'}
            </div>
          </div>
      </div>


      {/* 3D Canvas */}
      <Canvas shadows dpr={[1, 2]}>
        <World 
            targets={targets} 
            onShoot={handleShootTarget} 
            cursorPos={cursor} 
            isShooting={isShooting}
            gameActive={gameState === GameState.PLAYING}
        />
      </Canvas>

      {/* UI Overlay */}
      <div className="absolute inset-0 pointer-events-none">
        
        {/* Custom Cursor (The Aiming Reticle) */}
        <div 
            className="game-cursor" 
            style={{ 
                left: `${cursor.x * 100}%`, 
                top: `${cursor.y * 100}%` 
            }}
        >
             <Crosshair size={48} color={isShooting ? "#ff0055" : "#00ffff"} strokeWidth={1.5} className="drop-shadow-[0_0_8px_rgba(0,255,255,0.8)]" />
             {/* Aim Assist Lines */}
             <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[2px] h-4 bg-cyan-400/50"></div>
             <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-4 h-[2px] bg-cyan-400/50"></div>
        </div>

        {/* HUD */}
        <div className="absolute top-8 left-8 flex flex-col gap-4 text-white font-mono">
           <div className="bg-black/60 backdrop-blur-md p-6 rounded-tl-2xl rounded-br-2xl border-l-4 border-cyan-500 shadow-lg shadow-cyan-900/20">
              <h1 className="text-2xl font-bold flex items-center gap-2 text-cyan-400 tracking-widest">
                <TargetIcon /> CYBER SHOOTER
              </h1>
              <div className="mt-4 space-y-1">
                 <div className="flex justify-between w-48 text-sm text-gray-400">SCORE <span className="text-xl text-yellow-400 font-bold">{score}</span></div>
                 <div className="flex justify-between w-48 text-sm text-gray-400">TIME <span className={`text-xl font-bold ${timeLeft < 10 ? 'text-red-500 animate-pulse' : 'text-white'}`}>{timeLeft}s</span></div>
              </div>
           </div>
        </div>
        
        {/* Interaction Prompts */}
        <div className="absolute bottom-8 left-8 text-white/70 text-sm font-mono space-y-3 bg-black/40 p-4 rounded-lg border border-white/10 backdrop-blur-sm">
           <div className="flex items-center gap-3">
              <div className="w-8 h-8 rounded bg-cyan-900/50 border border-cyan-500/30 flex items-center justify-center text-lg">☝️</div>
              <span>Flick Index Up: <span className="text-cyan-400 font-bold">FIRE</span></span>
           </div>
           <div className="flex items-center gap-3">
              <div className="w-8 h-8 rounded bg-orange-900/50 border border-orange-500/30 flex items-center justify-center text-lg">👍</div>
              <span>Flick Thumb Down: <span className="text-orange-400 font-bold">RELOAD</span></span>
           </div>
           <div className="flex items-center gap-3">
              <Hand size={18} className="text-gray-400" />
              <span>Pinch Midpoint: <span className="text-green-400 font-bold">AIM</span></span>
           </div>
        </div>

        {/* Game State Overlays */}
        {gameState === GameState.LOADING && (
           <div className="absolute inset-0 flex items-center justify-center bg-black/90 z-50">
               <div className="text-center">
                   <div className="relative w-16 h-16 mx-auto mb-6">
                        <div className="absolute inset-0 border-4 border-cyan-500/30 rounded-full"></div>
                        <div className="absolute inset-0 border-4 border-cyan-500 border-t-transparent rounded-full animate-spin"></div>
                   </div>
                   <h2 className="text-cyan-400 text-xl font-bold tracking-widest">SYSTEM INITIALIZING</h2>
                   <p className="text-gray-500 mt-2 text-sm uppercase">Calibrating Vision Sensors...</p>
               </div>
           </div>
        )}

        {gameState === GameState.MENU && (
           <div className="absolute inset-0 flex items-center justify-center bg-black/70 backdrop-blur-sm z-50 pointer-events-auto">
               <div className="bg-gray-900/90 p-10 rounded-3xl border border-cyan-500/50 max-w-lg text-center shadow-[0_0_50px_rgba(6,182,212,0.15)]">
                   <Zap size={64} className="mx-auto text-cyan-400 mb-6 drop-shadow-[0_0_15px_rgba(6,182,212,0.8)]" />
                   <h1 className="text-5xl font-black text-white mb-4 tracking-tighter italic">CYBER<span className="text-cyan-400">SHOOTER</span></h1>
                   <p className="text-gray-400 mb-8 text-lg">
                       Control the crosshair with your hand.<br/>
                       <span className="text-cyan-400 text-sm">Use the visual feedback in the top-right corner.</span>
                   </p>
                   
                   <button 
                      onClick={startGame}
                      className="group relative px-10 py-4 bg-cyan-600 hover:bg-cyan-500 text-white font-bold rounded-full transition-all transform hover:scale-105 shadow-lg overflow-hidden"
                   >
                      <span className="relative z-10 flex items-center gap-2">INITIATE MISSION <TargetIcon size={18}/></span>
                      <div className="absolute inset-0 bg-white/20 translate-y-full group-hover:translate-y-0 transition-transform duration-300"></div>
                   </button>
               </div>
           </div>
        )}

        {gameState === GameState.GAME_OVER && (
           <div className="absolute inset-0 flex items-center justify-center bg-red-950/80 backdrop-blur-md z-50 pointer-events-auto">
               <div className="text-center p-8 border-y-2 border-red-500/50 bg-black/40 w-full">
                   <h1 className="text-7xl font-black text-white mb-2 tracking-tighter text-transparent bg-clip-text bg-gradient-to-b from-white to-gray-400">MISSION END</h1>
                   <div className="text-4xl text-yellow-400 mb-8 font-mono tracking-widest">SCORE: {score}</div>
                   <button 
                      onClick={startGame}
                      className="px-12 py-4 bg-white text-black font-bold rounded-full hover:bg-gray-200 transition-all hover:scale-105 shadow-xl"
                   >
                      RETRY OPERATION
                   </button>
               </div>
           </div>
        )}

      </div>
    </div>
  );
}
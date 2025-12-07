import React, { useRef, useState, useEffect } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { Environment, Text, Sparkles, PerspectiveCamera, Sky, Float } from '@react-three/drei';
import * as THREE from 'three';
import { Target } from '../types';

interface WorldProps {
  targets: Target[];
  onShoot: (targetId: string) => void;
  cursorPos: { x: number, y: number };
  isShooting: boolean;
  gameActive: boolean;
}

// A simple low-poly gun model constructed from primitives
const GunModel = ({ aimAt, isShooting }: { aimAt: THREE.Vector3, isShooting: boolean }) => {
  const group = useRef<THREE.Group>(null);
  const barrelRef = useRef<THREE.Mesh>(null);

  useFrame((state) => {
    if (group.current) {
      // Lerp gun position for sway effect
      group.current.position.lerp(new THREE.Vector3(state.pointer.x * 0.5, state.pointer.y * 0.5 - 2, 3), 0.1);
      group.current.lookAt(aimAt);
    }
    
    // Recoil animation
    if (isShooting && barrelRef.current) {
       barrelRef.current.position.z = 0.2;
    } else if (barrelRef.current) {
       barrelRef.current.position.z = THREE.MathUtils.lerp(barrelRef.current.position.z, 0.5, 0.2);
    }
  });

  return (
    <group ref={group} position={[0, -2, 3]}>
       {/* Handle */}
       <mesh position={[0, -0.5, 0.2]} rotation={[0.5, 0, 0]}>
         <boxGeometry args={[0.3, 1, 0.3]} />
         <meshStandardMaterial color="#333" roughness={0.5} />
       </mesh>
       {/* Body */}
       <mesh position={[0, 0, 0]}>
         <boxGeometry args={[0.4, 0.5, 1.5]} />
         <meshStandardMaterial color="#555" metalness={0.6} roughness={0.2} />
       </mesh>
       {/* Barrel */}
       <mesh ref={barrelRef} position={[0, 0.1, 0.5]} rotation={[Math.PI / 2, 0, 0]}>
         <cylinderGeometry args={[0.08, 0.08, 2, 16]} />
         <meshStandardMaterial color="#111" metalness={0.8} />
       </mesh>
       {/* Muzzle Flash Light */}
       {isShooting && <pointLight position={[0, 0.2, 2]} intensity={5} color="orange" distance={5} decay={2} />}
    </group>
  );
};

// Advanced Sci-Fi Target Model
const SciFiTarget = ({ data, hit }: { data: Target; hit: (id: string) => void }) => {
  const group = useRef<THREE.Group>(null);
  const coreRef = useRef<THREE.Mesh>(null);
  const ring1Ref = useRef<THREE.Mesh>(null);
  const ring2Ref = useRef<THREE.Mesh>(null);
  const [hovered, setHover] = useState(false);

  useFrame((state, delta) => {
    if (group.current && data.active) {
       // Floating and bobbing
       group.current.position.y = data.position[1] + Math.sin(state.clock.elapsedTime * 1.5 + data.position[0]) * 0.3;
       
       // Complex rotations for sci-fi feel
       if (ring1Ref.current) {
           ring1Ref.current.rotation.z += delta * 1.5;
           ring1Ref.current.rotation.x = Math.sin(state.clock.elapsedTime) * 0.2;
       }
       if (ring2Ref.current) {
           ring2Ref.current.rotation.z -= delta * 2;
           ring2Ref.current.rotation.y += delta * 0.5;
       }

       // Pulse core
       const scale = 1 + Math.sin(state.clock.elapsedTime * 8) * 0.1;
       if (coreRef.current) {
           coreRef.current.scale.setScalar(scale);
           // Color shift on hover
           (coreRef.current.material as THREE.MeshStandardMaterial).emissiveIntensity = hovered ? 2 : 0.8 + Math.sin(state.clock.elapsedTime * 5) * 0.4;
       }
    }
  });

  return (
    <group ref={group} position={new THREE.Vector3(...data.position)} visible={data.active}>
       {/* Interaction Mesh (Core) */}
       <mesh 
         ref={coreRef}
         onClick={() => hit(data.id)}
         onPointerOver={() => setHover(true)}
         onPointerOut={() => setHover(false)}
       >
         <icosahedronGeometry args={[0.4, 1]} />
         <meshStandardMaterial 
            color={hovered ? "#ff0055" : "#00ffff"} 
            emissive={hovered ? "#ff0055" : "#00ffff"}
            emissiveIntensity={1}
            roughness={0.2}
            metalness={0.8}
            toneMapped={false}
         />
       </mesh>
       
       {/* Tech Ring 1 (Outer Hex) */}
       <mesh ref={ring1Ref}>
          <torusGeometry args={[0.7, 0.04, 8, 6]} />
          <meshStandardMaterial color="#222" emissive="#00aaaa" emissiveIntensity={0.5} metalness={0.8} />
       </mesh>

       {/* Tech Ring 2 (Inner Fast) */}
       <mesh ref={ring2Ref} rotation={[Math.PI / 2, 0, 0]}>
          <torusGeometry args={[0.55, 0.02, 8, 32]} />
          <meshStandardMaterial color="#888" metalness={1} roughness={0.2} />
       </mesh>
       
       {/* Glow Halo */}
       <pointLight distance={1.5} intensity={2} color={hovered ? "#ff0055" : "#00ffff"} />
    </group>
  );
};

const BulletTracer = ({ start, end }: { start: THREE.Vector3, end: THREE.Vector3 }) => {
    const ref = useRef<THREE.Mesh>(null);
    const [finished, setFinished] = useState(false);

    useFrame((state, delta) => {
        if (ref.current && !finished) {
            // Move tracer forward
             ref.current.position.lerp(end, 0.25);
             if (ref.current.position.distanceTo(end) < 0.5) {
                 setFinished(true);
             }
        }
    });

    if (finished) return null;

    return (
        <mesh ref={ref} position={start}>
            <sphereGeometry args={[0.05, 8, 8]} />
            <meshBasicMaterial color="yellow" toneMapped={false} />
        </mesh>
    );
}

export const World: React.FC<WorldProps> = ({ targets, onShoot, cursorPos, isShooting, gameActive }) => {
  const { camera, scene, raycaster, pointer } = useThree();
  const [aimPoint, setAimPoint] = useState(new THREE.Vector3(0, 0, -10));
  const [tracers, setTracers] = useState<{id: number, start: THREE.Vector3, end: THREE.Vector3}[]>([]);

  // Update Three.js pointer state from our gesture cursor
  useFrame(() => {
    // Map 0..1 to -1..1
    pointer.x = (cursorPos.x * 2) - 1;
    pointer.y = -(cursorPos.y * 2) + 1; // Invert Y

    raycaster.setFromCamera(pointer, camera);
    
    // Find where the ray hits an invisible plane at Z=-10 to determine "aim point"
    const targetZ = -10;
    const distance = (targetZ - camera.position.z) / raycaster.ray.direction.z;
    const pos = camera.position.clone().add(raycaster.ray.direction.clone().multiplyScalar(distance));
    setAimPoint(pos);
  });

  // Handle shooting logic
  useEffect(() => {
    if (isShooting && gameActive) {
      // Raycast against targets
      const intersections = raycaster.intersectObjects(scene.children, true);
      
      // Visual Tracer
      const startPos = new THREE.Vector3(0.2, -0.5, 2); // Roughly where the gun is
      // If we hit something close, aim there, else aim at infinite
      const endPos = intersections.length > 0 ? intersections[0].point : aimPoint;
      
      const newTracer = { id: Date.now(), start: startPos, end: endPos };
      setTracers(prev => [...prev.slice(-4), newTracer]); // Keep last 5

      // Check hits on targets specifically
      targets.forEach(t => {
          if (!t.active) return;
          const targetPos = new THREE.Vector3(...t.position);
          // Collision logic (Radius 0.6 matches the new drone size approx)
          const dist = raycaster.ray.distanceToPoint(targetPos);
          if (dist < 0.7) { 
              onShoot(t.id);
          }
      });
    }
  }, [isShooting, gameActive, targets, onShoot]);


  return (
    <>
      <PerspectiveCamera makeDefault position={[0, 0, 5]} fov={50} />
      
      <Sky sunPosition={[10, 20, 10]} turbidity={0.5} rayleigh={0.2} mieCoefficient={0.05} />
      <ambientLight intensity={0.2} />
      <pointLight position={[10, 10, 10]} intensity={1} />
      
      <Environment preset="city" />

      {/* Grid Floor */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -4, -10]}>
        <planeGeometry args={[100, 100]} />
        <meshStandardMaterial color="#111" roughness={0.5} metalness={0.8} />
      </mesh>
      
      <gridHelper args={[100, 40, "#00aaaa", "#222"]} position={[0, -3.99, -10]} />

      {/* Gun */}
      <GunModel aimAt={aimPoint} isShooting={isShooting} />

      {/* Sci-Fi Targets */}
      {targets.map(target => (
        <SciFiTarget key={target.id} data={target} hit={() => {}} />
      ))}

      {/* Tracers */}
      {tracers.map(t => <BulletTracer key={t.id} start={t.start} end={t.end} />)}

      <Sparkles count={80} scale={15} size={3} speed={0.4} opacity={0.5} color="#00ffff" position={[0, 0, -8]} />
    </>
  );
};
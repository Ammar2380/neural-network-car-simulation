import React, { useEffect, useRef, useState, useCallback } from 'react';
import { Road } from '../lib/road';
import { Car } from '../lib/car';
import { NeuralNetwork } from '../lib/network';
import { Visualizer } from '../lib/visualizer';
import { Play, Pause, RotateCcw, Save, Download, Cpu, Activity, Trophy } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';

const CANVAS_WIDTH = 200;
const NETWORK_WIDTH = 400;

export default function SimulationStage() {
  const carCanvasRef = useRef<HTMLCanvasElement>(null);
  const networkCanvasRef = useRef<HTMLCanvasElement>(null);
  const [generation, setGeneration] = useState(1);
  const [bestScore, setBestScore] = useState(0);
  const [aliveCount, setAliveCount] = useState(0);
  const [isPaused, setIsPaused] = useState(false);
  const [mutationAmount, setMutationAmount] = useState(0.1);
  const [carCount, setCarCount] = useState(100);
  const [simSpeed, setSimSpeed] = useState(1);

  const roadRef = useRef<Road>(new Road(CANVAS_WIDTH / 2, CANVAS_WIDTH * 0.9));
  const carsRef = useRef<Car[]>([]);
  const bestCarRef = useRef<Car | null>(null);
  const trafficRef = useRef<Car[]>([]);
  const requestRef = useRef<number | null>(null);

  const initGeneration = useCallback((brain?: NeuralNetwork) => {
    const N = carCount;
    const cars: Car[] = [];
    for (let i = 0; i < N; i++) {
        const car = new Car(roadRef.current.getLaneCenter(1), 100, 30, 50, "AI");
        if (brain) {
            car.brain = JSON.parse(JSON.stringify(brain));
            if (i > 0) {
                NeuralNetwork.mutate(car.brain!, mutationAmount);
            }
        }
        cars.push(car);
    }
    carsRef.current = cars;
    bestCarRef.current = cars[0];
    setAliveCount(N);

    // Initial traffic
    trafficRef.current = [
        new Car(roadRef.current.getLaneCenter(1), -100, 30, 50, "DUMMY", 2),
        new Car(roadRef.current.getLaneCenter(0), -300, 30, 50, "DUMMY", 2),
        new Car(roadRef.current.getLaneCenter(2), -300, 30, 50, "DUMMY", 2),
        new Car(roadRef.current.getLaneCenter(0), -500, 30, 50, "DUMMY", 2),
        new Car(roadRef.current.getLaneCenter(1), -500, 30, 50, "DUMMY", 2),
        new Car(roadRef.current.getLaneCenter(1), -700, 30, 50, "DUMMY", 2),
        new Car(roadRef.current.getLaneCenter(2), -700, 30, 50, "DUMMY", 2),
    ];

    // Try to load saved brain
    if (!brain) {
        const saved = localStorage.getItem("bestBrain");
        if (saved) {
            const parsed = JSON.parse(saved);
            initGeneration(parsed);
        }
    }
  }, [carCount, mutationAmount]);

  const saveBestBrain = () => {
    if (bestCarRef.current?.brain) {
      localStorage.setItem("bestBrain", JSON.stringify(bestCarRef.current.brain));
      alert("Best brain saved!");
    }
  };

  const discardBrain = () => {
    localStorage.removeItem("bestBrain");
    window.location.reload();
  };

  const animate = useCallback((time: number) => {
    if (isPaused) {
        requestRef.current = requestAnimationFrame(animate);
        return;
    }

    // Run physics multiple times for speed
    for (let s = 0; s < simSpeed; s++) {
        // Update traffic
        for (let i = 0; i < trafficRef.current.length; i++) {
        trafficRef.current[i].update(roadRef.current.borders, []);
        }

        // Update cars
        for (let i = 0; i < carsRef.current.length; i++) {
        carsRef.current[i].update(roadRef.current.borders, trafficRef.current);
        }

        // Find best car (lowest y coordinate)
        const bestCar = carsRef.current.find(
        c => c.y === Math.min(...carsRef.current.map(c => c.y))
        );
        if (bestCar) {
            bestCarRef.current = bestCar;
            setBestScore(Math.max(bestScore, Math.floor(-bestCar.y)));
        }

        const alive = carsRef.current.filter(c => !c.damaged).length;
        setAliveCount(alive);

        // If all dead, start next generation
        if (alive === 0) {
            setGeneration(g => g + 1);
            initGeneration(bestCarRef.current?.brain!);
            break; // Exit multi-step loop if gen resets
        }

        // Spawn more traffic ahead
        if (trafficRef.current.length > 0 && bestCarRef.current) {
            const lastTraffic = trafficRef.current[trafficRef.current.length - 1];
            if (lastTraffic && lastTraffic.y > bestCarRef.current.y - 1000) {
                trafficRef.current.push(
                    new Car(
                        roadRef.current.getLaneCenter(Math.floor(Math.random() * 3)), 
                        bestCarRef.current.y - 1200, 
                        30, 50, 
                        "DUMMY", 
                        2
                    )
                );
            }
            // Clean up old traffic
            if (trafficRef.current[0] && trafficRef.current[0].y > bestCarRef.current.y + 800) {
                trafficRef.current.shift();
            }
        }
    }

    // Render car canvas
    const carCanvas = carCanvasRef.current;
    if (carCanvas && bestCarRef.current) {
      const carCtx = carCanvas.getContext('2d');
      if (carCtx) {
        carCanvas.height = window.innerHeight;
        carCtx.save();
        carCtx.translate(0, -bestCarRef.current.y + carCanvas.height * 0.7);

        roadRef.current.draw(carCtx);
        for (let i = 0; i < trafficRef.current.length; i++) {
          trafficRef.current[i].draw(carCtx, "#FF4444");
        }

        carCtx.globalAlpha = 0.2;
        for (let i = 0; i < carsRef.current.length; i++) {
          carsRef.current[i].draw(carCtx, "blue");
        }
        carCtx.globalAlpha = 1;
        bestCarRef.current.draw(carCtx, "blue", true);

        carCtx.restore();
      }
    }

    // Render network canvas
    const networkCanvas = networkCanvasRef.current;
    if (networkCanvas && bestCarRef.current && bestCarRef.current.brain) {
      const networkCtx = networkCanvas.getContext('2d');
      if (networkCtx) {
        networkCanvas.height = window.innerHeight;
        networkCtx.lineDashOffset = -time / 50;
        Visualizer.drawNetwork(networkCtx, bestCarRef.current.brain);
      }
    }

    requestRef.current = requestAnimationFrame(animate);
  }, [isPaused, bestScore, initGeneration]);

  useEffect(() => {
    initGeneration();
    requestRef.current = requestAnimationFrame(animate);
    return () => {
      if (requestRef.current) cancelAnimationFrame(requestRef.current);
    };
  }, [initGeneration]);

  return (
    <div className="flex h-screen bg-[#E4E3E0] overflow-hidden font-sans border-8 border-[#141414]">
      {/* Simulation View */}
      <div className="relative flex-none bg-[#141414] shadow-2xl" style={{ width: CANVAS_WIDTH + 100 }}>
        <div className="absolute inset-0 flex items-center justify-center">
            <canvas ref={carCanvasRef} width={CANVAS_WIDTH} className="bg-[#555]" />
        </div>
        
        {/* HUD Overlay */}
        <div className="absolute top-4 left-4 right-4 flex flex-col gap-2 pointer-events-none">
            <div className="bg-white/10 backdrop-blur-md p-3 rounded border border-white/20 text-white flex justify-between items-center">
                <div className="flex items-center gap-2">
                    <Activity size={16} className="text-blue-400" />
                    <span className="text-[10px] font-mono tracking-wider opacity-60 uppercase">Alive</span>
                </div>
                <span className="font-mono text-xl">{aliveCount}</span>
            </div>
            <div className="bg-white/10 backdrop-blur-md p-3 rounded border border-white/20 text-white flex justify-between items-center">
                <div className="flex items-center gap-2">
                    <Trophy size={16} className="text-yellow-400" />
                    <span className="text-[10px] font-mono tracking-wider opacity-60 uppercase">Gen Score</span>
                </div>
                <span className="font-mono text-xl">{bestScore}</span>
            </div>
        </div>
      </div>

      {/* Main Dashboard */}
      <div className="flex-1 flex flex-col min-w-0 border-l border-[#141414]">
        {/* Header */}
        <header className="p-6 border-bottom border-[#141414] bg-white flex justify-between items-center">
          <div>
            <h1 className="text-4xl font-black italic tracking-tighter uppercase leading-none">NeuralDrive AI</h1>
            <p className="text-[11px] font-serif italic uppercase opacity-50 mt-1">Autonomous Vehicle Genetic Evolution System</p>
          </div>
          <div className="flex items-center gap-4">
             <div className="flex flex-col items-end">
                <span className="text-[10px] font-mono uppercase opacity-40">Generation</span>
                <span className="text-3xl font-black font-mono leading-none">{generation}</span>
             </div>
          </div>
        </header>

        {/* Content Grid */}
        <div className="flex-1 overflow-auto p-6 grid grid-cols-1 lg:grid-cols-2 gap-6 bg-grid-pattern">
          {/* Controls */}
          <div className="flex flex-col gap-6">
            <section className="bg-white p-6 border-2 border-[#141414] shadow-[4px_4px_0px_0px_#141414]">
                <h2 className="text-sm font-black uppercase tracking-widest mb-4 flex items-center gap-2">
                    <div className="w-2 h-2 bg-blue-500 rounded-full animate-pulse" />
                    System Controls
                </h2>
                <div className="grid grid-cols-2 gap-4">
                    <button 
                        onClick={() => setIsPaused(!isPaused)}
                        className={`p-4 border-2 border-[#141414] flex flex-col items-center gap-2 transition-all active:translate-y-1 active:shadow-none hover:bg-gray-50
                            ${isPaused ? 'bg-green-50' : 'bg-white shadow-[2px_2px_0px_0px_#141414]'}
                        `}
                    >
                        {isPaused ? <Play size={24} /> : <Pause size={24} />}
                        <span className="text-[11px] font-black uppercase">{isPaused ? 'Resume' : 'Pause'}</span>
                    </button>
                    <button 
                        onClick={() => initGeneration(bestCarRef.current?.brain!)}
                        className="p-4 bg-white border-2 border-[#141414] shadow-[2px_2px_0px_0px_#141414] flex flex-col items-center gap-2 hover:bg-gray-50 transition-all active:translate-y-1 active:shadow-none"
                    >
                        <RotateCcw size={24} />
                        <span className="text-[11px] font-black uppercase">Force Reset</span>
                    </button>
                    <button 
                        onClick={saveBestBrain}
                        className="p-4 bg-white border-2 border-[#141414] shadow-[2px_2px_0px_0px_#141414] flex flex-col items-center gap-2 hover:bg-gray-50 transition-all active:translate-y-1 active:shadow-none"
                    >
                        <Save size={24} />
                        <span className="text-[11px] font-black uppercase">Save Model</span>
                    </button>
                    <button 
                        onClick={discardBrain}
                        className="p-4 bg-white border-2 border-[#141414] shadow-[2px_2px_0px_0px_#141414] flex flex-col items-center gap-2 hover:bg-red-50 text-red-600 border-red-600 transition-all active:translate-y-1 active:shadow-none"
                    >
                        <Download size={24} />
                        <span className="text-[11px] font-black uppercase">Clear Data</span>
                    </button>
                </div>
            </section>

            <section className="bg-white p-6 border-2 border-[#141414] shadow-[4px_4px_0px_0px_#141414]">
                <h2 className="text-sm font-black uppercase tracking-widest mb-4">Evolution Parameters</h2>
                <div className="space-y-6">
                    <div>
                        <div className="flex justify-between items-end mb-2">
                            <span className="text-[11px] font-black uppercase">Mutation Rate</span>
                            <span className="font-mono text-sm">{(mutationAmount * 100).toFixed(0)}%</span>
                        </div>
                        <input 
                            type="range" 
                            min="0" 
                            max="1" 
                            step="0.05" 
                            value={mutationAmount} 
                            onChange={(e) => setMutationAmount(parseFloat(e.target.value))}
                            className="w-full h-2 bg-gray-200 rounded-lg appearance-none cursor-pointer accent-[#141414]"
                        />
                    </div>
                     <div>
                        <div className="flex justify-between items-end mb-2">
                            <span className="text-[11px] font-black uppercase">Population Size</span>
                            <span className="font-mono text-sm">{carCount}</span>
                        </div>
                        <input 
                            type="range" 
                            min="1" 
                            max="500" 
                            step="10" 
                            value={carCount} 
                            onChange={(e) => setCarCount(parseInt(e.target.value))}
                            className="w-full h-2 bg-gray-200 rounded-lg appearance-none cursor-pointer accent-[#141414]"
                        />
                    </div>
                    <div>
                        <div className="flex justify-between items-end mb-2">
                            <span className="text-[11px] font-black uppercase">Simulation Speed</span>
                            <span className="font-mono text-sm">{simSpeed}x</span>
                        </div>
                        <input 
                            type="range" 
                            min="1" 
                            max="5" 
                            step="1" 
                            value={simSpeed} 
                            onChange={(e) => setSimSpeed(parseInt(e.target.value))}
                            className="w-full h-2 bg-gray-200 rounded-lg appearance-none cursor-pointer accent-[#141414]"
                        />
                    </div>
                </div>
            </section>
          </div>

          {/* Network Visualization */}
          <div className="bg-[#141414] rounded-lg relative overflow-hidden flex flex-col">
            <div className="p-4 bg-white/5 border-b border-white/10 flex justify-between items-center">
                <div className="flex items-center gap-2">
                    <Cpu size={18} className="text-blue-400" />
                    <span className="text-xs font-mono text-white/50 uppercase tracking-widest">Neural Net Topology</span>
                </div>
                <div className="flex gap-2">
                    <div className="w-1.5 h-1.5 bg-green-500 rounded-full" />
                    <div className="w-1.5 h-1.5 bg-red-400 rounded-full" />
                </div>
            </div>
            <div className="flex-1 relative flex items-center justify-center p-4">
                <canvas 
                    ref={networkCanvasRef} 
                    width={NETWORK_WIDTH} 
                    className="max-w-full h-auto filter drop-shadow-[0_0_15px_rgba(59,130,246,0.3)]" 
                />
            </div>
            <div className="p-4 bg-white/5 border-t border-white/10">
                <p className="text-[9px] font-mono text-white/30 uppercase leading-relaxed">
                    Input: 5 Sensors | Hidden: 6 Neurons | Output: 4 Nodes [UP, LEFT, RIGHT, DOWN]
                </p>
            </div>
          </div>
        </div>

        {/* Footer info */}
        <footer className="p-4 border-t border-[#141414] bg-gray-100 flex justify-between items-center">
             <div className="flex items-center gap-4 overflow-hidden">
                <div className="flex items-center gap-1.5 px-3 py-1 bg-white border border-[#141414] rounded text-[10px] font-black uppercase whitespace-nowrap">
                    Status: <span className="text-green-600 animate-pulse">Running</span>
                </div>
                <div className="flex items-center gap-1.5 px-3 py-1 bg-white border border-[#141414] rounded text-[10px] font-black uppercase whitespace-nowrap">
                    Engine: <span className="text-blue-600">Evolutionary NN v1.0</span>
                </div>
             </div>
             <p className="text-[10px] opacity-30 font-mono">NEURAL_DRIVE_OS_LOADED_OK</p>
        </footer>
      </div>

      <style>{`
        .bg-grid-pattern {
            background-size: 20px 20px;
            background-image: 
                linear-gradient(to right, #14141405 1px, transparent 1px),
                linear-gradient(to bottom, #14141405 1px, transparent 1px);
        }
      `}</style>
    </div>
  );
}

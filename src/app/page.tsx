'use client';

import * as React from 'react';
import * as Tone from 'tone';

import {
  ReactFlow,
  ReactFlowProvider,
  Background,
  Controls,
  Handle,
  Position,
  addEdge,
  applyNodeChanges,
  applyEdgeChanges,
  type Node,
  type Edge,
  type Connection,
  type NodeProps,
  type NodeChange,
  type EdgeChange,
  type EdgeProps,
  getBezierPath,
} from '@xyflow/react';
import type { NodeTypes, EdgeTypes } from '@xyflow/react';
import '@xyflow/react/dist/style.css';

type Wave = 'sine' | 'triangle' | 'square' | 'sawtooth';

type OscData = {
  kind: 'osc';
  wave: Wave;
  freq: number;
  onChange: (p: Partial<Pick<OscData, 'wave' | 'freq'>>) => void;
};

type FilterData = {
  kind: 'filter';
  cutoff: number;
  q: number;
  onChange: (p: Partial<Pick<FilterData, 'cutoff' | 'q'>>) => void;
};

type EnvData = {
  kind: 'env';
  a: number;
  d: number;
  s: number;
  r: number;
  onChange: (p: Partial<Pick<EnvData, 'a' | 'd' | 's' | 'r'>>) => void;
};

type OutData = {
  kind: 'out';
  volDb: number;
  level: number;
  onChange: (p: Partial<Pick<OutData, 'volDb'>>) => void;
};

type ModuleNodeData = OscData | FilterData | EnvData | OutData;
type ModuleNode = Node<ModuleNodeData, 'module'>;

type CableData = {
  active?: boolean;
  level?: number; // 0..1
};

type CableEdge = Edge<CableData>;

const nodeTypes: NodeTypes = { module: ModuleNodeView };
const edgeTypes: EdgeTypes = { cable: CableEdgeView };

export default function Page() {
  return (
    <ReactFlowProvider>
      <PatchLab />
    </ReactFlowProvider>
  );
}

function PatchLab() {
  const [isOn, setIsOn] = React.useState(false);
  const [audioReady, setAudioReady] = React.useState(false);

  // Params
  const [wave, setWave] = React.useState<Wave>('sawtooth');
  const [freq, setFreq] = React.useState(110);

  const [cutoff, setCutoff] = React.useState(1200);
  const [q, setQ] = React.useState(1);

  const [a, setA] = React.useState(0.01);
  const [d, setD] = React.useState(0.2);
  const [s, setS] = React.useState(0.6);
  const [r, setR] = React.useState(0.4);

  const [volDb, setVolDb] = React.useState(-12);

  // Audio nodes
  const oscRef = React.useRef<Tone.Oscillator | null>(null);
  const filterRef = React.useRef<Tone.Filter | null>(null);
  const envRef = React.useRef<Tone.AmplitudeEnvelope | null>(null);
  const volRef = React.useRef<Tone.Volume | null>(null);
  const meterRef = React.useRef<Tone.Meter | null>(null);

  // Node graph
  const [nodes, setNodes] = React.useState<ModuleNode[]>(() => [
    {
      id: 'osc',
      type: 'module',
      position: { x: 50, y: 140 },
      data: {
        kind: 'osc',
        wave,
        freq,
        onChange: (p) => {
          if (p.wave) setWave(p.wave);
          if (typeof p.freq === 'number') setFreq(p.freq);
        },
      },
    },
    {
      id: 'filter',
      type: 'module',
      position: { x: 380, y: 120 },
      data: {
        kind: 'filter',
        cutoff,
        q,
        onChange: (p) => {
          if (typeof p.cutoff === 'number') setCutoff(p.cutoff);
          if (typeof p.q === 'number') setQ(p.q);
        },
      },
    },
    {
      id: 'env',
      type: 'module',
      position: { x: 710, y: 120 },
      data: {
        kind: 'env',
        a,
        d,
        s,
        r,
        onChange: (p) => {
          if (typeof p.a === 'number') setA(p.a);
          if (typeof p.d === 'number') setD(p.d);
          if (typeof p.s === 'number') setS(p.s);
          if (typeof p.r === 'number') setR(p.r);
        },
      },
    },
    {
      id: 'out',
      type: 'module',
      position: { x: 1040, y: 140 },
      data: {
        kind: 'out',
        volDb,
        level: 0,
        onChange: (p) => {
          if (typeof p.volDb === 'number') setVolDb(p.volDb);
        },
      },
    },
  ]);

  const [edges, setEdges] = React.useState<CableEdge[]>(() => [
    {
      id: 'e-osc-filter',
      source: 'osc',
      sourceHandle: 'out',
      target: 'filter',
      targetHandle: 'in',
      type: 'cable',
      data: { active: false, level: 0 },
    },
    {
      id: 'e-filter-env',
      source: 'filter',
      sourceHandle: 'out',
      target: 'env',
      targetHandle: 'in',
      type: 'cable',
      data: { active: false, level: 0 },
    },
    {
      id: 'e-env-out',
      source: 'env',
      sourceHandle: 'out',
      target: 'out',
      targetHandle: 'in',
      type: 'cable',
      data: { active: false, level: 0 },
    },
  ]);

  const onNodesChange = React.useCallback(
    (changes: NodeChange<ModuleNode>[]) => {
      setNodes((nds) => applyNodeChanges(changes, nds));
    },
    [],
  );

  const onEdgesChange = React.useCallback(
    (changes: EdgeChange<CableEdge>[]) => {
      setEdges((eds) => applyEdgeChanges(changes, eds));
    },
    [],
  );

  // Keep displayed node values in sync
  React.useEffect(() => {
    setNodes((prev) =>
      prev.map((n) => {
        if (n.id === 'osc' && n.data.kind === 'osc')
          return { ...n, data: { ...n.data, wave, freq } };
        if (n.id === 'filter' && n.data.kind === 'filter')
          return { ...n, data: { ...n.data, cutoff, q } };
        if (n.id === 'env' && n.data.kind === 'env')
          return { ...n, data: { ...n.data, a, d, s, r } };
        if (n.id === 'out' && n.data.kind === 'out')
          return { ...n, data: { ...n.data, volDb } };
        return n;
      }),
    );
  }, [wave, freq, cutoff, q, a, d, s, r, volDb]);

  // Create audio once
  React.useEffect(() => {
    const osc = new Tone.Oscillator({ type: wave, frequency: freq });
    const filter = new Tone.Filter({
      type: 'lowpass',
      frequency: cutoff,
      Q: q,
    });
    const env = new Tone.AmplitudeEnvelope({
      attack: a,
      decay: d,
      sustain: s,
      release: r,
    });
    const vol = new Tone.Volume(volDb);
    const meter = new Tone.Meter({ smoothing: 0.85, normalRange: true });

    oscRef.current = osc;
    filterRef.current = filter;
    envRef.current = env;
    volRef.current = vol;
    meterRef.current = meter;

    wireGraph(edges);

    return () => {
      try {
        osc.stop();
      } catch {}
      osc.dispose();
      filter.dispose();
      env.dispose();
      vol.dispose();
      meter.dispose();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Smooth param updates (audio)
  React.useEffect(() => {
    const osc = oscRef.current;
    if (osc) osc.type = wave;
  }, [wave]);

  React.useEffect(() => {
    const osc = oscRef.current;
    if (osc) osc.frequency.rampTo(freq, 0.02);
  }, [freq]);

  React.useEffect(() => {
    const f = filterRef.current;
    if (f) f.frequency.rampTo(cutoff, 0.03);
  }, [cutoff]);

  React.useEffect(() => {
    const f = filterRef.current;
    if (f) f.Q.rampTo(q, 0.03);
  }, [q]);

  React.useEffect(() => {
    const env = envRef.current;
    if (!env) return;
    env.attack = a;
    env.decay = d;
    env.sustain = s;
    env.release = r;
  }, [a, d, s, r]);

  React.useEffect(() => {
    const v = volRef.current;
    if (v) v.volume.rampTo(volDb, 0.03);
  }, [volDb]);

  // Wire graph whenever edges change
  React.useEffect(() => {
    wireGraph(edges);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [edges]);

  function hasCable(
    currentEdges: CableEdge[],
    src: string,
    srcH: string,
    dst: string,
    dstH: string,
  ) {
    return currentEdges.some(
      (e) =>
        e.source === src &&
        e.sourceHandle === srcH &&
        e.target === dst &&
        e.targetHandle === dstH,
    );
  }

  function wireGraph(currentEdges: CableEdge[]) {
    const osc = oscRef.current;
    const filter = filterRef.current;
    const env = envRef.current;
    const vol = volRef.current;
    const meter = meterRef.current;
    if (!osc || !filter || !env || !vol || !meter) return;

    osc.disconnect();
    filter.disconnect();
    env.disconnect();
    vol.disconnect();
    meter.disconnect();

    const ok1 = hasCable(currentEdges, 'osc', 'out', 'filter', 'in');
    const ok2 = hasCable(currentEdges, 'filter', 'out', 'env', 'in');
    const ok3 = hasCable(currentEdges, 'env', 'out', 'out', 'in');

    if (!ok1) return;
    osc.connect(filter);

    if (!ok2) return;
    filter.connect(env);

    if (!ok3) return;
    env.connect(vol);

    vol.connect(meter);
    meter.toDestination();
  }

  // Meter polling -> update output node + cable “life”
  React.useEffect(() => {
    let raf = 0;
    const loop = () => {
      const m = meterRef.current;
      const level = m ? (m.getValue() as number) : 0;
      const safeLevel = Number.isFinite(level) ? Math.max(0, level) : 0;

      setNodes((prev) =>
        prev.map((n) =>
          n.id === 'out' && n.data.kind === 'out'
            ? { ...n, data: { ...n.data, level: safeLevel } }
            : n,
        ),
      );

      setEdges((prev) => {
        const ok1 = hasCable(prev, 'osc', 'out', 'filter', 'in');
        const ok2 = hasCable(prev, 'filter', 'out', 'env', 'in');
        const ok3 = hasCable(prev, 'env', 'out', 'out', 'in');

        const chainOk = ok1 && ok2 && ok3;
        const active = isOn && chainOk && safeLevel > 0.01;

        return prev.map((e) => ({
          ...e,
          type: 'cable',
          data: { ...(e.data ?? {}), active, level: safeLevel },
        }));
      });

      raf = requestAnimationFrame(loop);
    };

    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [isOn]);

  // Allowed connections
  function isAllowedConnection(c: Connection) {
    if (!c.source || !c.target) return false;

    const src = `${c.source}:${c.sourceHandle}`;
    const dst = `${c.target}:${c.targetHandle}`;

    return (
      (src === 'osc:out' && dst === 'filter:in') ||
      (src === 'filter:out' && dst === 'env:in') ||
      (src === 'env:out' && dst === 'out:in')
    );
  }

  const onConnect = React.useCallback((c: Connection) => {
    if (!isAllowedConnection(c)) return;

    setEdges((eds) => {
      const exists = eds.some(
        (e) =>
          e.source === c.source &&
          e.sourceHandle === c.sourceHandle &&
          e.target === c.target &&
          e.targetHandle === c.targetHandle,
      );
      if (exists) return eds;

      return addEdge(
        {
          ...c,
          id: `e-${c.source}-${c.sourceHandle}-${c.target}-${c.targetHandle}`,
          type: 'cable',
          data: { active: false, level: 0 },
        },
        eds,
      ) as CableEdge[];
    });
  }, []);

  // Audio start/stop + first-click unlock
  async function toggleAudio() {
    if (!audioReady) {
      await Tone.start();
      setAudioReady(true);
    }

    if (!isOn) {
      const osc = oscRef.current;
      if (osc && osc.state !== 'started') osc.start();
      setIsOn(true);
      return;
    }

    const old = oscRef.current;
    if (old && old.state === 'started') old.stop();

    if (old) {
      const newOsc = new Tone.Oscillator({ type: wave, frequency: freq });
      oscRef.current = newOsc;
      wireGraph(edges);
    }

    setIsOn(false);
  }

  // Keyboard input (ASDF row) — no any
  React.useEffect(() => {
    const pressed = new Set<string>();

    const keyToMidi: Record<string, number> = {
      a: 60, // C4
      s: 62,
      d: 64,
      f: 65,
      g: 67,
      h: 69,
      j: 71,
      k: 72, // C5
      l: 74,
      ';': 76,
    };

    const onDown: (e: KeyboardEvent) => void = (e) => {
      const k = e.key.toLowerCase();
      if (!(k in keyToMidi)) return;
      if (pressed.has(k)) return;
      pressed.add(k);

      const osc = oscRef.current;
      const env = envRef.current;
      if (!osc || !env) return;

      const midi = keyToMidi[k];
      const hz = Tone.Frequency(midi, 'midi').toFrequency();

      osc.frequency.rampTo(hz, 0.01);
      setFreq(Math.round(hz));

      env.triggerAttack();
      e.preventDefault();
    };

    const onUp: (e: KeyboardEvent) => void = (e) => {
      const k = e.key.toLowerCase();
      if (!(k in keyToMidi)) return;
      if (!pressed.has(k)) return;
      pressed.delete(k);

      const env = envRef.current;
      if (!env) return;

      env.triggerRelease();
      e.preventDefault();
    };

    const opts: AddEventListenerOptions = { passive: false };

    window.addEventListener('keydown', onDown, opts);
    window.addEventListener('keyup', onUp, opts);

    return () => {
      window.removeEventListener('keydown', onDown, opts);
      window.removeEventListener('keyup', onUp, opts);
    };
  }, []);

  return (
    <main className="min-h-screen bg-[#f5f2e9] text-[#111]">
      {/* TE-ish audio unlock overlay: tiny help text + bounce + paper-noise texture */}
      {!audioReady && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#f5f2e9]">
          {/* noise texture layer */}
          <div className="absolute inset-0 pointer-events-none opacity-[0.09] noise" />

          <div className="relative flex flex-col items-center gap-4 px-6">
            <button
              onClick={toggleAudio}
              className="bounce px-10 py-6 rounded-[28px] border-4 border-[#111]
                         bg-[#00d084] text-black text-xl font-extrabold tracking-tight
                         shadow-[6px_6px_0_#111]
                         active:translate-x-[2px] active:translate-y-[2px]
                         active:shadow-[4px_4px_0_#111]"
            >
              CLICK TO ENABLE AUDIO
            </button>

            <div className="text-sm font-extrabold tracking-tight opacity-80">
              Use{' '}
              <span className="px-2 py-1 border-2 border-[#111] rounded-lg bg-white">
                A S D F G H J K
              </span>{' '}
              to play
            </div>

            <div className="text-xs font-semibold opacity-60 text-center max-w-md">
              (Once enabled, hit PLAY and patch away.)
            </div>
          </div>

          <style jsx>{`
            .bounce {
              animation: bob 1.2s ease-in-out infinite;
            }
            @keyframes bob {
              0%,
              100% {
                transform: translateY(0);
              }
              50% {
                transform: translateY(-6px);
              }
            }

            /* lightweight “paper noise” texture: pure CSS, no assets */
            .noise {
              background-image:
                radial-gradient(
                  circle at 20% 10%,
                  rgba(0, 0, 0, 0.35) 0.6px,
                  transparent 0.7px
                ),
                radial-gradient(
                  circle at 70% 20%,
                  rgba(0, 0, 0, 0.25) 0.6px,
                  transparent 0.7px
                ),
                radial-gradient(
                  circle at 40% 80%,
                  rgba(0, 0, 0, 0.28) 0.6px,
                  transparent 0.7px
                ),
                radial-gradient(
                  circle at 90% 70%,
                  rgba(0, 0, 0, 0.18) 0.6px,
                  transparent 0.7px
                );
              background-size:
                120px 120px,
                140px 140px,
                160px 160px,
                180px 180px;
              background-position:
                0 0,
                40px 60px,
                80px 20px,
                20px 100px;
              filter: blur(0.25px);
              mix-blend-mode: multiply;
            }
          `}</style>
        </div>
      )}

      <header className="px-4 py-3 border-b-2 border-[#111] flex items-center justify-between">
        <div className="flex items-baseline gap-3">
          <div className="text-lg font-extrabold tracking-tight">
            PatchLab Mini
          </div>
          <div className="text-xs font-semibold opacity-70">
            TE-ish: chunky lines, playful panels, alive cables. Keys: A S D F G
            H J K…
          </div>
        </div>

        <button
          onClick={toggleAudio}
          className={`px-4 py-2 rounded-full border-2 border-[#111] font-extrabold tracking-tight shadow-[3px_3px_0_#111] active:translate-x-[1px] active:translate-y-[1px] active:shadow-[2px_2px_0_#111]
            ${isOn ? 'bg-[#ff5a5f]' : 'bg-[#00d084]'} `}
        >
          {isOn ? 'STOP' : 'PLAY'}
        </button>
      </header>

      <div className="h-[calc(100vh-58px)]">
        <ReactFlow<ModuleNode, CableEdge>
          nodes={nodes}
          edges={edges}
          nodeTypes={nodeTypes}
          edgeTypes={edgeTypes}
          onNodesChange={onNodesChange}
          onEdgesChange={onEdgesChange}
          onConnect={onConnect}
          fitView
          proOptions={{ hideAttribution: true }}
          className="bg-[#f5f2e9]"
        >
          <Background />
          <Controls />
        </ReactFlow>
      </div>
    </main>
  );
}

function ModuleNodeView({ data }: NodeProps<ModuleNode>) {
  const panel =
    data.kind === 'osc'
      ? 'bg-[#d7f3ff]'
      : data.kind === 'filter'
        ? 'bg-[#ffe9b3]'
        : data.kind === 'env'
          ? 'bg-[#e7ffd0]'
          : 'bg-[#ffd7e5]';

  return (
    <div
      className={`rounded-[22px] border-2 border-[#111] ${panel} shadow-[4px_4px_0_#111] min-w-[260px]`}
    >
      {data.kind !== 'osc' && (
        <Handle
          type="target"
          id="in"
          position={Position.Left}
          style={{
            width: 14,
            height: 14,
            border: '2px solid #111',
            background: '#fff',
          }}
        />
      )}

      {data.kind !== 'out' && (
        <Handle
          type="source"
          id="out"
          position={Position.Right}
          style={{
            width: 14,
            height: 14,
            border: '2px solid #111',
            background: '#fff',
          }}
        />
      )}

      <div className="px-4 py-3 border-b-2 border-[#111] flex items-center justify-between">
        <div className="text-sm font-extrabold tracking-tight">
          {data.kind === 'osc' && 'OSC'}
          {data.kind === 'filter' && 'FILTER'}
          {data.kind === 'env' && 'ENV'}
          {data.kind === 'out' && 'OUT'}
        </div>

        {data.kind === 'out' && (
          <div className="w-24">
            <div className="h-2 rounded-full border-2 border-[#111] bg-white overflow-hidden">
              <div
                className="h-2 bg-[#00d084]"
                style={{
                  width: `${Math.min(100, Math.max(0, (data.level ?? 0) * 100))}%`,
                }}
              />
            </div>
          </div>
        )}
      </div>

      <div className="p-4 text-sm space-y-4">
        {data.kind === 'osc' && (
          <>
            <Control label="Wave">
              <select
                className="nodrag w-full bg-white border-2 border-[#111] rounded-xl px-2 py-1 font-semibold"
                value={data.wave}
                onChange={(e) =>
                  data.onChange({ wave: e.target.value as Wave })
                }
              >
                <option value="sine">sine</option>
                <option value="triangle">triangle</option>
                <option value="square">square</option>
                <option value="sawtooth">sawtooth</option>
              </select>
            </Control>

            <Control label={`Freq: ${data.freq} Hz`}>
              <input
                className="nodrag w-full accent-black"
                type="range"
                min={40}
                max={880}
                value={data.freq}
                onChange={(e) =>
                  data.onChange({ freq: parseInt(e.target.value, 10) })
                }
              />
            </Control>
          </>
        )}

        {data.kind === 'filter' && (
          <>
            <Control label={`Cutoff: ${data.cutoff} Hz`}>
              <input
                className="nodrag w-full accent-black"
                type="range"
                min={80}
                max={8000}
                value={data.cutoff}
                onChange={(e) =>
                  data.onChange({ cutoff: parseInt(e.target.value, 10) })
                }
              />
            </Control>

            <Control label={`Res (Q): ${data.q.toFixed(1)}`}>
              <input
                className="nodrag w-full accent-black"
                type="range"
                min={0.1}
                max={20}
                step={0.1}
                value={data.q}
                onChange={(e) =>
                  data.onChange({ q: parseFloat(e.target.value) })
                }
              />
            </Control>
          </>
        )}

        {data.kind === 'env' && (
          <>
            <Control label={`Attack: ${data.a.toFixed(2)}s`}>
              <input
                className="nodrag w-full accent-black"
                type="range"
                min={0.001}
                max={2}
                step={0.001}
                value={data.a}
                onChange={(e) =>
                  data.onChange({ a: parseFloat(e.target.value) })
                }
              />
            </Control>

            <Control label={`Decay: ${data.d.toFixed(2)}s`}>
              <input
                className="nodrag w-full accent-black"
                type="range"
                min={0.001}
                max={2}
                step={0.001}
                value={data.d}
                onChange={(e) =>
                  data.onChange({ d: parseFloat(e.target.value) })
                }
              />
            </Control>

            <Control label={`Sustain: ${data.s.toFixed(2)}`}>
              <input
                className="nodrag w-full accent-black"
                type="range"
                min={0}
                max={1}
                step={0.01}
                value={data.s}
                onChange={(e) =>
                  data.onChange({ s: parseFloat(e.target.value) })
                }
              />
            </Control>

            <Control label={`Release: ${data.r.toFixed(2)}s`}>
              <input
                className="nodrag w-full accent-black"
                type="range"
                min={0.001}
                max={4}
                step={0.001}
                value={data.r}
                onChange={(e) =>
                  data.onChange({ r: parseFloat(e.target.value) })
                }
              />
            </Control>
          </>
        )}

        {data.kind === 'out' && (
          <Control label={`Volume: ${data.volDb} dB`}>
            <input
              className="nodrag w-full accent-black"
              type="range"
              min={-48}
              max={0}
              value={data.volDb}
              onChange={(e) =>
                data.onChange({ volDb: parseInt(e.target.value, 10) })
              }
            />
          </Control>
        )}
      </div>
    </div>
  );
}

function Control(props: { label: string; children: React.ReactNode }) {
  return (
    <div className="space-y-2">
      <div className="text-xs font-extrabold tracking-tight opacity-80">
        {props.label}
      </div>
      {props.children}
    </div>
  );
}

function CableEdgeView(props: EdgeProps<CableEdge>) {
  const {
    sourceX,
    sourceY,
    targetX,
    targetY,
    sourcePosition,
    targetPosition,
    data,
  } = props;

  const [edgePath] = getBezierPath({
    sourceX,
    sourceY,
    targetX,
    targetY,
    sourcePosition,
    targetPosition,
  });

  const active = !!data?.active;
  const level = Math.min(1, Math.max(0, data?.level ?? 0));
  const thickness = 4 + Math.round(level * 6);
  const dash = active ? '10 10' : '0';
  const opacity = active ? 1 : 0.5;

  return (
    <>
      <path
        d={edgePath}
        fill="none"
        stroke="#111"
        strokeWidth={thickness + 4}
        strokeLinecap="round"
        opacity={0.9}
      />
      <path
        d={edgePath}
        fill="none"
        stroke={active ? '#00d084' : '#ffffff'}
        strokeWidth={thickness}
        strokeLinecap="round"
        strokeDasharray={dash}
        className={active ? 'cable-flow' : ''}
        opacity={opacity}
      />
      <path
        d={edgePath}
        fill="none"
        stroke={active ? '#ffffff' : '#ddd'}
        strokeWidth={Math.max(1, thickness - 5)}
        strokeLinecap="round"
        opacity={active ? 0.25 + level * 0.35 : 0.2}
      />

      <style jsx>{`
        .cable-flow {
          animation: dash 0.6s linear infinite;
        }
        @keyframes dash {
          to {
            stroke-dashoffset: -40;
          }
        }
      `}</style>
    </>
  );
}

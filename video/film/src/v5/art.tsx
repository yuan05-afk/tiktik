// Line illustrations for the use-case act: one stroke weight, round joins, no brands. `draw` 0..1 draws them on.
import React from 'react';

type Art = React.FC<{ size: number; color?: string; accent?: string; draw?: number }>;

const useDraw = (draw: number) => (len: number, k: number) => ({
  strokeDasharray: `${(len * Math.max(0, Math.min(1, draw * 1.5 - k))).toFixed(1)} ${len}`,
});

const Frame: React.FC<{ size: number; children: React.ReactNode; color: string }> = ({ size, children, color }) => (
  <svg width={size} height={size * 0.75} viewBox="0 0 400 300" style={{ overflow: 'visible' }}>
    <g fill="none" stroke={color} strokeWidth={5} strokeLinecap="round" strokeLinejoin="round">{children}</g>
  </svg>
);

/** Industrial robot arm on a base, gripper open over a part. */
export const RobotArm: Art = ({ size, color = '#fff', accent = '#fff', draw = 1 }) => {
  const d = useDraw(draw);
  return (
    <Frame size={size} color={color}>
      <line x1={60} y1={262} x2={340} y2={262} style={d(280, 0)} />
      <rect x={110} y={236} width={90} height={26} rx={4} style={d(232, 0.05)} />
      <path d="M130,236 L140,212 L170,212 L180,236" style={d(90, 0.1)} />
      <circle cx={155} cy={200} r={14} style={d(90, 0.15)} />
      <path d="M147,188 L196,96 M163,192 L210,104" style={d(220, 0.2)} />
      <circle cx={204} cy={98} r={12} style={d(76, 0.3)} />
      <path d="M214,90 L290,118 M208,108 L284,134" style={d(170, 0.35)} />
      <circle cx={290} cy={128} r={9} style={d(57, 0.45)} />
      <path d="M290,137 L290,156 M278,156 L302,156 M280,156 L276,176 M300,156 L304,176" style={d(100, 0.5)} />
      <rect x={272} y={232} width={40} height={30} rx={3} stroke={accent} style={d(140, 0.6)} />
    </Frame>
  );
};

/** Infusion pump on a pole with a bag and a line. */
export const Pump: Art = ({ size, color = '#fff', accent = '#fff', draw = 1 }) => {
  const d = useDraw(draw);
  return (
    <Frame size={size} color={color}>
      <line x1={140} y1={20} x2={140} y2={270} style={d(250, 0)} />
      <line x1={110} y1={270} x2={170} y2={270} style={d(60, 0.05)} />
      <path d="M140,30 L200,30 M188,30 L188,40" style={d(80, 0.1)} />
      <path d="M170,40 h36 a6,6 0 0 1 6,6 v54 a18,18 0 0 1 -18,18 h-12 a18,18 0 0 1 -18,-18 v-54 a6,6 0 0 1 6,-6 z" style={d(240, 0.15)} />
      <path d="M188,118 C188,150 230,140 230,166" style={d(80, 0.3)} />
      <rect x={196} y={166} width={130} height={94} rx={10} style={d(450, 0.35)} />
      <rect x={210} y={180} width={64} height={34} rx={4} stroke={accent} style={d(200, 0.5)} />
      <circle cx={300} cy={196} r={10} style={d(63, 0.55)} />
      <path d="M212,236 h20 M240,236 h20 M268,236 h20" style={d(80, 0.6)} />
    </Frame>
  );
};

/** A train on a track, with a signal post ahead of it. */
export const Train: Art = ({ size, color = '#fff', accent = '#fff', draw = 1 }) => {
  const d = useDraw(draw);
  return (
    <Frame size={size} color={color}>
      <line x1={20} y1={250} x2={380} y2={250} style={d(360, 0)} />
      <path d="M30,232 L30,150 Q30,128 52,128 L200,128 Q256,128 280,190 L292,232 Z" style={d(640, 0.05)} />
      <path d="M48,150 h36 v26 h-36 z M98,150 h36 v26 h-36 z M148,150 h36 v26 h-36 z M206,150 h30 l20,26 h-50 z" style={d(520, 0.2)} />
      <circle cx={80} cy={242} r={8} style={d(50, 0.35)} />
      <circle cx={230} cy={242} r={8} style={d(50, 0.35)} />
      <line x1={340} y1={250} x2={340} y2={110} style={d(140, 0.4)} />
      <rect x={326} y={70} width={28} height={50} rx={6} style={d(160, 0.45)} />
      <circle cx={340} cy={86} r={6} stroke={accent} style={d(38, 0.55)} />
      <circle cx={340} cy={106} r={6} style={d(38, 0.6)} />
    </Frame>
  );
};

/** A quadcopter holding position against wind lines. */
export const Drone: Art = ({ size, color = '#fff', accent = '#fff', draw = 1 }) => {
  const d = useDraw(draw);
  return (
    <Frame size={size} color={color}>
      <rect x={170} y={136} width={60} height={34} rx={10} style={d(190, 0)} />
      <path d="M170,146 L104,118 M230,146 L296,118 M170,162 L112,196 M230,162 L288,196" style={d(300, 0.1)} />
      <ellipse cx={104} cy={112} rx={42} ry={8} style={d(180, 0.2)} />
      <ellipse cx={296} cy={112} rx={42} ry={8} style={d(180, 0.2)} />
      <ellipse cx={112} cy={202} rx={42} ry={8} style={d(180, 0.25)} />
      <ellipse cx={288} cy={202} rx={42} ry={8} style={d(180, 0.25)} />
      <circle cx={200} cy={180} r={7} stroke={accent} style={d(44, 0.4)} />
      <path d="M20,84 h50 M10,150 h44 M26,232 h56" style={d(150, 0.5)} />
      <path d="M200,244 v20 M188,264 h24" strokeDasharray="4 8" opacity={0.6} />
    </Frame>
  );
};

/** A lattice transmission tower and a relay box that trips. */
export const Grid: Art = ({ size, color = '#fff', accent = '#fff', draw = 1 }) => {
  const d = useDraw(draw);
  return (
    <Frame size={size} color={color}>
      <path d="M100,270 L140,40 L180,270" style={d(470, 0)} />
      <path d="M86,90 L194,90 M96,130 L184,130" style={d(200, 0.1)} />
      <path d="M118,170 L162,210 M162,170 L118,210 M124,130 L156,170 M156,130 L124,170" style={d(240, 0.15)} />
      <path d="M86,90 C200,120 280,110 380,96 M194,90 C260,104 320,104 380,100" style={d(420, 0.25)} />
      <rect x={258} y={170} width={96} height={100} rx={8} style={d(390, 0.4)} />
      <path d="M282,226 L306,206" stroke={accent} style={d(40, 0.55)} />
      <circle cx={282} cy={226} r={5} style={d(32, 0.55)} />
      <circle cx={330} cy={226} r={5} style={d(32, 0.55)} />
      <path d="M306,230 L330,226" style={d(30, 0.6)} />
    </Frame>
  );
};

/** A car from the side, for the use-case grid. */
export const CarSide: Art = ({ size, color = '#fff', accent = '#fff', draw = 1 }) => {
  const d = useDraw(draw);
  return (
    <Frame size={size} color={color}>
      <line x1={30} y1={240} x2={370} y2={240} style={d(340, 0)} />
      <path d="M60,214 L60,188 Q62,172 84,168 L132,162 L170,128 Q182,118 200,118 L268,118 Q286,118 298,130 L328,164 Q346,168 346,186 L346,214 Z" style={d(720, 0.05)} />
      <path d="M182,134 L174,162 L248,162 L248,134 Z M260,134 L260,162 L310,162 L290,138 Z" style={d(300, 0.25)} />
      <circle cx={118} cy={218} r={22} style={d(140, 0.4)} />
      <circle cx={292} cy={218} r={22} style={d(140, 0.4)} />
      <circle cx={118} cy={218} r={8} stroke={accent} style={d(50, 0.55)} />
    </Frame>
  );
};

export const USES: Array<{ id: string; Art: Art; title: string; deadline: string }> = [
  { id: 'car', Art: CarSide, title: 'Brakes', deadline: 'command out · 2 ms' },
  { id: 'arm', Art: RobotArm, title: 'Robot arms', deadline: 'stop · 5 ms' },
  { id: 'pump', Art: Pump, title: 'Infusion pumps', deadline: 'next dose · on the period' },
  { id: 'train', Art: Train, title: 'Rail signals', deadline: 'signal to brake · 50 ms' },
  { id: 'drone', Art: Drone, title: 'Drones', deadline: 'control loop · 2.5 ms' },
  { id: 'grid', Art: Grid, title: 'Grid protection', deadline: 'trip · 4 ms' },
];

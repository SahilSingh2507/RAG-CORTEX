import { useState } from 'react'
import { motion, useReducedMotion } from 'framer-motion'
import type { HealthResponse, SystemStats } from '../../types/cortex'

interface CortexCellVisualProps {
  health: HealthResponse | null
  stats: SystemStats | null
  backendOnline: boolean
}

const LAYERS = [
  {
    id: 'cathode',
    label: 'Cathode Layer (NMC / LFP)',
    detail: 'Thermal oxygen release & exothermic onset studies indexed in corpus.',
    y: 44,
    accent: '#2997FF',
  },
  {
    id: 'separator',
    label: 'Polymer Separator',
    detail: 'Shrinkage, meltdown & internal short-circuit literature references.',
    y: 84,
    accent: '#30D158',
  },
  {
    id: 'anode',
    label: 'Graphite / Si Anode',
    detail: 'SEI decomposition & electrolyte gas venting early indicators.',
    y: 124,
    accent: '#FFD60A',
  },
  {
    id: 'sensors',
    label: 'RGB + Thermal Sensor Layer',
    detail: 'Surface thermography & multimodal image fusion evidence.',
    y: 164,
    accent: '#FF453A',
  },
]

export function CortexCellVisual({ health, stats, backendOnline }: CortexCellVisualProps) {
  const prefersReduced = useReducedMotion()
  const [activeLayerId, setActiveLayerId] = useState<string>('cathode')
  const activeLayer = LAYERS.find((l) => l.id === activeLayerId) ?? LAYERS[0]

  return (
    <div className="relative overflow-hidden rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-5 lg:w-[390px] shrink-0">
      <div className="flex items-center justify-between gap-2">
        <span className="font-mono-tech text-[10px] uppercase tracking-widest text-[var(--accent-primary)]">
          Li-Ion Safety Architecture
        </span>
        <span
          className={`font-mono-tech text-[10px] uppercase ${
            backendOnline ? 'text-[var(--accent-emerald)]' : 'text-[var(--accent-rose)]'
          }`}
        >
          {backendOnline ? 'LIVE VECTOR LINK' : 'STANDBY'}
        </span>
      </div>

      {/* Interactive Cell Cross-Section & Signal Flow SVG */}
      <div className="mt-3">
        <svg
          viewBox="0 0 340 215"
          className="w-full h-auto select-none"
          role="img"
          aria-label="Interactive lithium-ion cell layer and evidence pipeline diagram"
        >
          <defs>
            <linearGradient id="cellGlow" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="var(--accent-primary)" stopOpacity="0.18" />
              <stop offset="100%" stopColor="var(--accent-primary)" stopOpacity="0.02" />
            </linearGradient>
          </defs>

          {/* Outer Prismatic Cell Housing */}
          <rect
            x="10"
            y="14"
            width="206"
            height="190"
            rx="16"
            fill="url(#cellGlow)"
            stroke="var(--border-default)"
            strokeWidth="1.2"
          />
          {/* Positive / Negative Terminals */}
          <rect x="46" y="5" width="32" height="9" rx="3" fill="var(--accent-primary)" opacity="0.7" />
          <rect x="148" y="5" width="32" height="9" rx="3" fill="var(--text-muted)" opacity="0.5" />

          {/* Interactive Electrode Layers */}
          {LAYERS.map((layer) => {
            const selected = layer.id === activeLayerId
            return (
              <g
                key={layer.id}
                onClick={() => setActiveLayerId(layer.id)}
                onMouseEnter={() => setActiveLayerId(layer.id)}
                className="cursor-pointer"
              >
                <rect
                  x="24"
                  y={layer.y}
                  width="178"
                  height="28"
                  rx="7"
                  fill={selected ? layer.accent : 'var(--bg-surface)'}
                  fillOpacity={selected ? 0.2 : 0.92}
                  stroke={selected ? layer.accent : 'var(--border-subtle)'}
                  strokeWidth={selected ? 1.5 : 1}
                />
                <circle cx="38" cy={layer.y + 14} r="3.5" fill={layer.accent} />
                <text
                  x="49"
                  y={layer.y + 18}
                  fill="var(--text-primary)"
                  fontSize="10.5"
                  fontWeight={selected ? '600' : '500'}
                  fontFamily="var(--font-sans)"
                >
                  {layer.label}
                </text>

                {/* Signal trace to CORTEX Retriever Node */}
                <path
                  d={`M 202 ${layer.y + 14} C 232 ${layer.y + 14}, 235 108, 256 108`}
                  fill="none"
                  stroke={selected ? layer.accent : 'var(--border-default)'}
                  strokeWidth={selected ? 1.6 : 0.9}
                  strokeDasharray={selected ? 'none' : '3 3'}
                />
              </g>
            )
          })}

          {/* Animated pulse dot on active trace */}
          {!prefersReduced && (
            <motion.circle
              key={activeLayer.id}
              r="3"
              fill={activeLayer.accent}
              initial={{ cx: 204, cy: activeLayer.y + 14, opacity: 1 }}
              animate={{ cx: 256, cy: 108, opacity: [0.3, 1, 0.3] }}
              transition={{ duration: 1.4, repeat: Infinity, ease: 'easeInOut' }}
            />
          )}

          {/* CORTEX Evidence Node */}
          <rect
            x="256"
            y="62"
            width="76"
            height="92"
            rx="14"
            fill="var(--bg-surface)"
            stroke="var(--accent-primary)"
            strokeOpacity="0.55"
            strokeWidth="1.2"
          />
          <text
            x="294"
            y="95"
            textAnchor="middle"
            fill="var(--accent-primary)"
            fontSize="10"
            fontWeight="700"
            fontFamily="var(--font-mono)"
          >
            CORTEX
          </text>
          <text
            x="294"
            y="112"
            textAnchor="middle"
            fill="var(--text-primary)"
            fontSize="10"
            fontWeight="600"
            fontFamily="var(--font-sans)"
          >
            {stats ? `${stats.total_chunks} vecs` : '0 vecs'}
          </text>
          <text
            x="294"
            y="128"
            textAnchor="middle"
            fill="var(--text-muted)"
            fontSize="8.5"
            fontFamily="var(--font-mono)"
          >
            {health ? `${stats?.embedding_dimension ?? 384}d` : 'offline'}
          </text>
        </svg>
      </div>

      {/* Interactive Layer Caption */}
      <div className="mt-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3.5 py-2.5">
        <p className="text-xs font-semibold text-[var(--text-primary)]">{activeLayer.label}</p>
        <p className="mt-0.5 text-[11px] leading-snug text-[var(--text-secondary)]">
          {activeLayer.detail}
        </p>
      </div>
    </div>
  )
}

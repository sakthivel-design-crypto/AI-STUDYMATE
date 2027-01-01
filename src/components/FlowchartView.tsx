import React, { useEffect, useId, useMemo, useRef, useState } from 'react';
import { Check, Download, Edit3, FileDown, Loader2, Maximize2, ZoomIn, ZoomOut } from 'lucide-react';
import type { FlowchartData, FlowchartNode, FlowchartType } from '../types';
import {
  downloadSvgAsPng,
  exportDiagramPdf,
  exportSvgElementToPdf,
  exportSvgElementToPng,
} from '../utils/exportUtils';

interface FlowchartViewProps {
  data: FlowchartData;
  onChangeFlowType?: (type: FlowchartType) => void;
  onUpdateNode?: (nodeId: string, patch: Partial<Pick<FlowchartNode, 'label' | 'detail'>>) => void;
  /** Optional external ref/id so parents can export this exact SVG. */
  svgRef?: React.RefObject<SVGSVGElement | null>;
  svgId?: string;
}

const EDGE_COLORS = ['#E11D48', '#7C3AED', '#0891B2', '#D97706', '#059669', '#DB2777'];

function wrapTwo(text: string, maxChars = 20): string[] {
  const words = text.split(/\s+/);
  const lines: string[] = [];
  let current = '';
  for (const w of words) {
    if ((current + ' ' + w).trim().length <= maxChars) current = (current + ' ' + w).trim();
    else {
      if (current) lines.push(current);
      current = w;
    }
  }
  if (current) lines.push(current);
  return lines.slice(0, 2);
}

export const FlowchartView: React.FC<FlowchartViewProps> = ({
  data,
  onChangeFlowType,
  onUpdateNode,
  svgRef: externalSvgRef,
  svgId,
}) => {
  const internalSvgRef = useRef<SVGSVGElement | null>(null);
  const svgRef = externalSvgRef ?? internalSvgRef;
  const uid = useId().replace(/[^a-zA-Z0-9]/g, '');
  const [exportingPdf, setExportingPdf] = useState(false);
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [dragging, setDragging] = useState(false);
  const dragOrigin = useRef({ x: 0, y: 0, px: 0, py: 0 });
  const [selectedId, setSelectedId] = useState<string>(data.nodes[0]?.id || '');
  const [editing, setEditing] = useState(false);
  const [draftLabel, setDraftLabel] = useState('');

  const selectedNode = useMemo(
    () => data.nodes.find((n) => n.id === selectedId) || data.nodes[0] || null,
    [data.nodes, selectedId]
  );

  useEffect(() => {
    setSelectedId(data.nodes[0]?.id || '');
    setEditing(false);
    setZoom(1);
    setPan({ x: 0, y: 0 });
  }, [data]);

  const layout = useMemo(() => {
    const cols = Math.min(3, Math.max(1, data.nodes.length));
    const cellW = 285;
    const cellH = 148;
    const padX = 70;
    const padY = 66;
    const rows = Math.ceil(data.nodes.length / cols);
    const W = Math.max(780, padX * 2 + cols * cellW);
    const H = Math.max(300, padY * 2 + rows * cellH);

    const pos = new Map<string, { x: number; y: number }>();
    data.nodes.forEach((node, idx) => {
      const r = Math.floor(idx / cols);
      const rawC = idx % cols;
      const c = r % 2 === 1 ? cols - 1 - rawC : rawC;
      pos.set(node.id, {
        x: padX + c * cellW + cellW / 2,
        y: padY + r * cellH + cellH / 2,
      });
    });

    return { W, H, pos };
  }, [data.nodes]);

  const handleDownloadPng = async () => {
    const ok = svgRef.current ? await downloadSvgAsPng(svgRef.current, `${data.title}_flowchart.png`).catch(() => false) : false;
    if (!ok) exportSvgElementToPng(svgRef.current, `${data.title}_flowchart`, layout.W, layout.H);
  };
  const handleDownloadPdf = async () => {
    if (exportingPdf) return;
    setExportingPdf(true);
    try {
      const ok = await exportDiagramPdf({ title: `${data.title} — Flowchart`, svgElement: svgRef.current }).catch(() => false);
      if (!ok) await exportSvgElementToPdf(svgRef.current, `${data.title} — Flowchart`, layout.W, layout.H);
    } finally {
      setExportingPdf(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setZoom((z) => Math.max(0.6, Number((z - 0.15).toFixed(2))))}
            aria-label="Zoom out flowchart"
            className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-xl border border-[color:color-mix(in_srgb,var(--accent)_35%,transparent)] dark:border-[color:color-mix(in_srgb,var(--accent)_35%,transparent)] bg-white/80 dark:bg-[color:var(--accent-soft)] p-1.5 text-slate-900 dark:text-white cursor-pointer"
          >
            <ZoomOut className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
          <span className="min-w-[44px] text-center font-mono text-xs tabular-nums text-slate-600 dark:text-slate-300">
            {Math.round(zoom * 100)}%
          </span>
          <button
            type="button"
            onClick={() => setZoom((z) => Math.min(1.7, Number((z + 0.15).toFixed(2))))}
            aria-label="Zoom in flowchart"
            className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-xl border border-[color:color-mix(in_srgb,var(--accent)_35%,transparent)] dark:border-[color:color-mix(in_srgb,var(--accent)_35%,transparent)] bg-white/80 dark:bg-[color:var(--accent-soft)] p-1.5 text-slate-900 dark:text-white cursor-pointer"
          >
            <ZoomIn className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={() => {
              setZoom(1);
              setPan({ x: 0, y: 0 });
            }}
            aria-label="Reset flowchart view"
            className="min-h-[44px] inline-flex items-center gap-1 rounded-xl border border-[color:color-mix(in_srgb,var(--accent)_35%,transparent)] dark:border-[color:color-mix(in_srgb,var(--accent)_35%,transparent)] bg-white/80 dark:bg-[color:var(--accent-soft)] px-2.5 py-1.5 text-xs font-semibold text-slate-900 dark:text-white cursor-pointer"
          >
            <Maximize2 className="w-3.5 h-3.5" aria-hidden="true" />
            <span className="hidden sm:inline">Reset</span>
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {onChangeFlowType && (
            <div className="flex items-center gap-1 rounded-xl border border-[color:color-mix(in_srgb,var(--accent)_35%,transparent)] dark:border-[color:color-mix(in_srgb,var(--accent)_35%,transparent)] bg-white/80 dark:bg-[color:var(--accent-soft)] p-1">
              {(['process', 'concept', 'study'] as FlowchartType[]).map((ft) => (
                <button
                  key={ft}
                  type="button"
                  onClick={() => onChangeFlowType(ft)}
                  className={`rounded-lg px-2.5 py-1 text-[11px] font-semibold capitalize cursor-pointer ${
                    data.flowType === ft
                      ? 'btn-theme text-white'
                      : 'text-slate-600 dark:text-slate-300 hover:bg-[color:var(--accent-soft)] dark:hover:bg-[color:var(--accent-soft)]'
                  }`}
                >
                  {ft}
                </button>
              ))}
            </div>
          )}
          <button
            type="button"
            onClick={() => void handleDownloadPng()}
            className="min-h-[44px] inline-flex items-center gap-1.5 rounded-xl border border-[color:color-mix(in_srgb,var(--accent)_35%,transparent)] dark:border-[color:color-mix(in_srgb,var(--accent)_35%,transparent)] bg-white/85 dark:bg-[color:var(--accent-soft)] px-3 py-1.5 text-xs font-semibold theme-accent-text hover:bg-[color:var(--accent-soft)] dark:hover:bg-[color:var(--accent-soft)] whitespace-nowrap cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" aria-hidden="true" />
            Download PNG
          </button>
          <button
            type="button"
            onClick={() => void handleDownloadPdf()}
            disabled={exportingPdf}
            className="min-h-[44px] inline-flex items-center gap-1.5 rounded-xl border border-[color:color-mix(in_srgb,var(--accent)_35%,transparent)] dark:border-[color:color-mix(in_srgb,var(--accent)_35%,transparent)] bg-white/85 dark:bg-[color:var(--accent-soft)] px-3 py-1.5 text-xs font-semibold theme-accent-text hover:bg-[color:var(--accent-soft)] dark:hover:bg-[color:var(--accent-soft)] whitespace-nowrap cursor-pointer"
          >
{exportingPdf ? <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" /> : <FileDown className="w-3.5 h-3.5" aria-hidden="true" />}
            Download PDF
          </button>
        </div>
      </div>

      {/* Canvas */}
      <div
        onPointerDown={(e) => {
          setDragging(true);
          dragOrigin.current = { x: e.clientX, y: e.clientY, px: pan.x, py: pan.y };
        }}
        onPointerMove={(e) => {
          if (!dragging) return;
          setPan({
            x: dragOrigin.current.px + (e.clientX - dragOrigin.current.x),
            y: dragOrigin.current.py + (e.clientY - dragOrigin.current.y),
          });
        }}
        onPointerUp={() => setDragging(false)}
        onPointerLeave={() => setDragging(false)}
        className={`relative overflow-auto rounded-2xl border border-white/90 dark:border-[color:color-mix(in_srgb,var(--accent)_35%,transparent)] card-theme p-2 ${
          dragging ? 'cursor-grabbing' : 'cursor-grab'
        }`}
      >
        <div
          style={{
            transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})`,
            transformOrigin: 'center center',
            transition: dragging ? 'none' : 'transform 0.16s ease-out',
          }}
        >
          <svg
            ref={svgRef}
            id={svgId}
            viewBox={`0 0 ${layout.W} ${layout.H}`}
            className="w-full min-w-[680px] md:min-w-0 h-auto select-none"
            role="img"
            aria-label={`Flowchart diagram for ${data.title}`}
          >
            <defs>
              <marker id={`fc-arrow-${uid}`} markerWidth="10" markerHeight="10" refX="8" refY="3.5" orient="auto">
                <path d="M0,0 L8,3.5 L0,7 z" fill="#E11D48" />
              </marker>
              <linearGradient id={`fc-start-${uid}`} x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" stopColor="#FB7185" />
                <stop offset="100%" stopColor="#E11D48" />
              </linearGradient>
              <linearGradient id={`fc-box-${uid}`} x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.98" />
                <stop offset="100%" stopColor="#FFF1F2" stopOpacity="0.92" />
              </linearGradient>
              <filter id={`fc-shadow-${uid}`} x="-15%" y="-15%" width="130%" height="145%">
                <feDropShadow dx="0" dy="6" stdDeviation="5" floodColor="#881337" floodOpacity="0.16" />
              </filter>
              <radialGradient id={`fc-wash-${uid}`} cx="50%" cy="35%" r="80%">
                <stop offset="0%" stopColor="#FFF1F2" />
                <stop offset="60%" stopColor="#FAF5FF" />
                <stop offset="100%" stopColor="#EFF6FF" />
              </radialGradient>
              <pattern id={`fc-dots-${uid}`} width="26" height="26" patternUnits="userSpaceOnUse">
                <circle cx="2" cy="2" r="1.6" fill="#C4B5FD" opacity="0.4" />
              </pattern>
              {EDGE_COLORS.map((c, i) => (
                <React.Fragment key={c}>
                  <linearGradient id={`fc-edge-${uid}-${i}`} x1="0%" y1="0%" x2="100%" y2="100%">
                    <stop offset="0%" stopColor="#E11D48" />
                    <stop offset="55%" stopColor={c} />
                    <stop offset="100%" stopColor="#7C3AED" />
                  </linearGradient>
                  <marker id={`fc-arrow-${uid}-${i}`} markerWidth="10" markerHeight="10" refX="8" refY="3.5" orient="auto">
                    <path d="M0,0 L8,3.5 L0,7 z" fill={c} />
                  </marker>
                </React.Fragment>
              ))}
            </defs>
            <rect x="0" y="0" width={layout.W} height={layout.H} fill={`url(#fc-wash-${uid})`} />
            <rect x="0" y="0" width={layout.W} height={layout.H} fill={`url(#fc-dots-${uid})`} />

            {data.edges.map((edge, idx) => {
              const from = layout.pos.get(edge.from);
              const to = layout.pos.get(edge.to);
              if (!from || !to) return null;
              const dx = to.x - from.x;
              const dy = to.y - from.y;
              let sx = from.x;
              let sy = from.y;
              let ex = to.x;
              let ey = to.y;
              if (Math.abs(dx) >= Math.abs(dy)) {
                sx += dx > 0 ? 96 : -96;
                ex -= dx > 0 ? 100 : -100;
              } else {
                sy += dy > 0 ? 38 : -38;
                ey -= dy > 0 ? 44 : -44;
              }
              const mx = (sx + ex) / 2;
              const my = (sy + ey) / 2;
              return (
                <g key={`edge_${idx}`}>
                  <path d={`M ${sx} ${sy} C ${mx} ${sy}, ${mx} ${ey}, ${ex} ${ey}`} fill="none" stroke={EDGE_COLORS[idx % EDGE_COLORS.length]} strokeWidth="8" strokeLinecap="round" opacity="0.13" />
                  <path
                    d={`M ${sx} ${sy} C ${mx} ${sy}, ${mx} ${ey}, ${ex} ${ey}`}
                    fill="none"
                    stroke={`url(#fc-edge-${uid}-${idx % EDGE_COLORS.length})`}
                    strokeWidth="3"
                    strokeLinecap="round"
                    markerEnd={`url(#fc-arrow-${uid}-${idx % EDGE_COLORS.length})`}
                    opacity="0.95"
                  />
                  <circle cx={sx} cy={sy} r="4" fill="#FFFFFF" stroke={EDGE_COLORS[idx % EDGE_COLORS.length]} strokeWidth="2.2" />
                  {edge.label && (
                    <g transform={`translate(${mx}, ${my - 10})`}>
                      <rect x="-24" y="-10" width="48" height="18" rx="6" fill="#FFFFFF" stroke="#FECDD3" />
                      <text textAnchor="middle" y="3" fontSize="10" fontWeight="700" fontFamily="Noto Sans Tamil, Manrope, sans-serif" fill="#E11D48">
                        {edge.label}
                      </text>
                    </g>
                  )}
                </g>
              );
            })}

            {data.nodes.map((node, nodeIdx) => {
              const p = layout.pos.get(node.id);
              if (!p) return null;
              const isSel = selectedNode?.id === node.id;
              const lines = wrapTwo(node.label, 19);
              const isStartEnd = node.kind === 'start' || node.kind === 'end';
              const isDecision = node.kind === 'decision';

              return (
                <g
                  key={node.id}
                  transform={`translate(${p.x}, ${p.y})`}
                  onClick={() => setSelectedId(node.id)}
                  className="cursor-pointer"
                >
                  {isDecision ? (
                    <polygon
                      points="0,-44 102,0 0,44 -102,0"
                      fill="#FFF1F2"
                      stroke={isSel ? '#7C3AED' : '#E11D48'}
                      strokeWidth={isSel ? '2.8' : '2'}
                      filter={`url(#fc-shadow-${uid})`}
                    />
                  ) : node.kind === 'output' ? (
                    <polygon
                      points="-84,-32 100,-32 84,32 -100,32"
                      fill={`url(#fc-box-${uid})`}
                      stroke={isSel ? '#7C3AED' : '#FB7185'}
                      strokeWidth={isSel ? '2.8' : '2'}
                      filter={`url(#fc-shadow-${uid})`}
                    />
                  ) : (
                    <rect
                      x="-96"
                      y="-32"
                      width="192"
                      height="64"
                      rx={isStartEnd ? '32' : '14'}
                      fill={isStartEnd ? `url(#fc-start-${uid})` : `url(#fc-box-${uid})`}
                      stroke={isSel ? '#7C3AED' : isStartEnd ? '#FFFFFF' : '#FDA4AF'}
                      strokeWidth={isSel ? '2.8' : '1.8'}
                      filter={`url(#fc-shadow-${uid})`}
                    />
                  )}
                  <g transform="translate(-78,-32)">
                    <circle r="11" fill={EDGE_COLORS[nodeIdx % EDGE_COLORS.length]} stroke="#FFFFFF" strokeWidth="2" />
                    <text textAnchor="middle" y="3.5" fontSize="10" fontWeight="800" fill="#FFFFFF" fontFamily="Manrope, sans-serif">{nodeIdx + 1}</text>
                  </g>
                  <ellipse cx="-34" cy="-18" rx="46" ry="10" fill="#FFFFFF" opacity={isStartEnd ? '0.25' : '0.55'} />
                  <text
                    textAnchor="middle"
                    fill={isStartEnd ? '#FFFFFF' : '#4C0519'}
                    fontSize="11.5"
                    fontWeight="700"
                    fontFamily="Noto Sans Tamil, Sora, Manrope, sans-serif"
                    y={lines.length === 2 ? -3 : 4}
                  >
                    {lines.map((l, li) => (
                      <tspan key={li} x="0" dy={li === 0 ? 0 : 14}>
                        {l}
                      </tspan>
                    ))}
                  </text>
                </g>
              );
            })}
          </svg>
        </div>
      </div>

      {/* Selected Step Detail */}
      {selectedNode && (
        <div className="card-theme card-3d rounded-2xl border border-white/90 dark:border-[color:color-mix(in_srgb,var(--accent)_35%,transparent)] bg-white dark:bg-slate-900 p-4 flex flex-wrap items-start justify-between gap-3">
          <div className="space-y-1 max-w-2xl flex-1">
            <p className="text-[11px] font-bold uppercase tracking-wider theme-accent-text">
              {selectedNode.kind} step
            </p>
            {editing && onUpdateNode ? (
              <div className="flex flex-wrap items-center gap-2 pt-1">
                <input
                  type="text"
                  value={draftLabel}
                  onChange={(e) => setDraftLabel(e.target.value)}
                  className="flex-1 min-w-[200px] rounded-xl border border-[color:color-mix(in_srgb,var(--accent)_35%,transparent)] bg-white dark:bg-slate-950 px-3 py-1.5 text-sm text-slate-900 dark:text-white outline-none"
                />
                <button
                  type="button"
                  onClick={() => {
                    if (draftLabel.trim()) {
                      onUpdateNode(selectedNode.id, { label: draftLabel.trim() });
                    }
                    setEditing(false);
                  }}
                  className="min-h-[44px] inline-flex items-center gap-1 rounded-xl btn-theme text-white px-3 py-1.5 text-xs font-semibold cursor-pointer"
                >
                  <Check className="w-3.5 h-3.5" aria-hidden="true" />
                  Save
                </button>
              </div>
            ) : (
              <h4 className="font-display text-base font-bold text-slate-900 dark:text-white">
                {selectedNode.label}
              </h4>
            )}
            <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
              {selectedNode.detail}
            </p>
          </div>
          {onUpdateNode && !editing && (
            <button
              type="button"
              onClick={() => {
                setDraftLabel(selectedNode.label);
                setEditing(true);
              }}
              className="min-h-[44px] inline-flex items-center gap-1.5 rounded-xl border border-[color:color-mix(in_srgb,var(--accent)_35%,transparent)] dark:border-[color:color-mix(in_srgb,var(--accent)_35%,transparent)] bg-white dark:bg-[color:var(--accent-soft)] px-3 py-1.5 text-xs font-semibold theme-accent-text hover:bg-[color:var(--accent-soft)] cursor-pointer shrink-0"
            >
              <Edit3 className="w-3.5 h-3.5" aria-hidden="true" />
              Edit Label
            </button>
          )}
        </div>
      )}
    </div>
  );
};

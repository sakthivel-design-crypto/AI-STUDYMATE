import React, { useMemo, useRef, useState } from 'react';
import { Check, Download, Edit3, FileDown, Maximize2, ZoomIn, ZoomOut } from 'lucide-react';
import type { FlowchartData, FlowchartNode, FlowchartType } from '../types';
import { exportSvgElementToPdf, exportSvgElementToPng } from '../utils/exportUtils';

interface FlowchartViewProps {
  data: FlowchartData;
  onChangeFlowType?: (type: FlowchartType) => void;
  onUpdateNode?: (nodeId: string, patch: Partial<Pick<FlowchartNode, 'label' | 'detail'>>) => void;
}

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
}) => {
  const svgRef = useRef<SVGSVGElement | null>(null);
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

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setZoom((z) => Math.max(0.6, Number((z - 0.15).toFixed(2))))}
            aria-label="Zoom out flowchart"
            className="rounded-xl border border-[#B7E8F8] dark:border-[#75CFF0]/30 bg-white/80 dark:bg-[#123B56]/70 p-1.5 text-[#123B56] dark:text-white cursor-pointer"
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
            className="rounded-xl border border-[#B7E8F8] dark:border-[#75CFF0]/30 bg-white/80 dark:bg-[#123B56]/70 p-1.5 text-[#123B56] dark:text-white cursor-pointer"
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
            className="inline-flex items-center gap-1 rounded-xl border border-[#B7E8F8] dark:border-[#75CFF0]/30 bg-white/80 dark:bg-[#123B56]/70 px-2.5 py-1.5 text-xs font-semibold text-[#123B56] dark:text-white cursor-pointer"
          >
            <Maximize2 className="w-3.5 h-3.5" aria-hidden="true" />
            <span className="hidden sm:inline">Reset</span>
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {onChangeFlowType && (
            <div className="flex items-center gap-1 rounded-xl border border-[#B7E8F8] dark:border-[#75CFF0]/30 bg-white/80 dark:bg-[#123B56]/70 p-1">
              {(['process', 'concept', 'study'] as FlowchartType[]).map((ft) => (
                <button
                  key={ft}
                  type="button"
                  onClick={() => onChangeFlowType(ft)}
                  className={`rounded-lg px-2.5 py-1 text-[11px] font-semibold capitalize cursor-pointer ${
                    data.flowType === ft
                      ? 'bg-[#0D78AD] text-white'
                      : 'text-slate-600 dark:text-slate-300 hover:bg-[#DFF5FF] dark:hover:bg-[#184B6E]'
                  }`}
                >
                  {ft}
                </button>
              ))}
            </div>
          )}
          <button
            type="button"
            onClick={() => exportSvgElementToPng(svgRef.current, `${data.title}_flowchart`, layout.W, layout.H)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#B7E8F8] dark:border-[#75CFF0]/30 bg-white/85 dark:bg-[#123B56]/75 px-3 py-1.5 text-xs font-semibold text-[#0D78AD] dark:text-[#75CFF0] hover:bg-[#DFF5FF] dark:hover:bg-[#184B6E] whitespace-nowrap cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" aria-hidden="true" />
            Download PNG
          </button>
          <button
            type="button"
            onClick={() => void exportSvgElementToPdf(svgRef.current, `${data.title} — Flowchart`, layout.W, layout.H)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#B7E8F8] dark:border-[#75CFF0]/30 bg-white/85 dark:bg-[#123B56]/75 px-3 py-1.5 text-xs font-semibold text-[#0D78AD] dark:text-[#75CFF0] hover:bg-[#DFF5FF] dark:hover:bg-[#184B6E] whitespace-nowrap cursor-pointer"
          >
            <FileDown className="w-3.5 h-3.5" aria-hidden="true" />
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
        className={`relative overflow-hidden rounded-2xl border border-white/90 dark:border-[#75CFF0]/25 bg-gradient-to-br from-white/85 via-[#EDF9FF]/75 to-[#DFF5FF]/65 dark:from-[#0C2B42]/90 dark:via-[#103854]/85 dark:to-[#082032]/90 p-2 ${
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
            viewBox={`0 0 ${layout.W} ${layout.H}`}
            className="w-full h-auto select-none"
            role="img"
            aria-label={`Flowchart diagram for ${data.title}`}
          >
            <defs>
              <marker id="fc-arrow" markerWidth="10" markerHeight="10" refX="8" refY="3.5" orient="auto">
                <path d="M0,0 L8,3.5 L0,7 z" fill="#0D78AD" />
              </marker>
              <linearGradient id="fc-start" x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" stopColor="#36B9E8" />
                <stop offset="100%" stopColor="#0D78AD" />
              </linearGradient>
              <linearGradient id="fc-box" x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.98" />
                <stop offset="100%" stopColor="#DFF5FF" stopOpacity="0.92" />
              </linearGradient>
              <filter id="fc-shadow" x="-15%" y="-15%" width="130%" height="145%">
                <feDropShadow dx="0" dy="6" stdDeviation="5" floodColor="#123B56" floodOpacity="0.14" />
              </filter>
            </defs>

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
                  <path
                    d={`M ${sx} ${sy} C ${mx} ${sy}, ${mx} ${ey}, ${ex} ${ey}`}
                    fill="none"
                    stroke="#0D78AD"
                    strokeWidth="2.4"
                    markerEnd="url(#fc-arrow)"
                    opacity="0.82"
                  />
                  {edge.label && (
                    <g transform={`translate(${mx}, ${my - 10})`}>
                      <rect x="-24" y="-10" width="48" height="18" rx="6" fill="#FFFFFF" stroke="#B7E8F8" />
                      <text textAnchor="middle" y="3" fontSize="10" fontWeight="700" fontFamily="Noto Sans Tamil, Plus Jakarta Sans, sans-serif" fill="#0D78AD">
                        {edge.label}
                      </text>
                    </g>
                  )}
                </g>
              );
            })}

            {data.nodes.map((node) => {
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
                      fill="#EDF9FF"
                      stroke={isSel ? '#E63946' : '#0D78AD'}
                      strokeWidth={isSel ? '2.8' : '2'}
                      filter="url(#fc-shadow)"
                    />
                  ) : node.kind === 'output' ? (
                    <polygon
                      points="-84,-32 100,-32 84,32 -100,32"
                      fill="url(#fc-box)"
                      stroke={isSel ? '#E63946' : '#36B9E8'}
                      strokeWidth={isSel ? '2.8' : '2'}
                      filter="url(#fc-shadow)"
                    />
                  ) : (
                    <rect
                      x="-96"
                      y="-32"
                      width="192"
                      height="64"
                      rx={isStartEnd ? '32' : '14'}
                      fill={isStartEnd ? 'url(#fc-start)' : 'url(#fc-box)'}
                      stroke={isSel ? '#E63946' : isStartEnd ? '#FFFFFF' : '#75CFF0'}
                      strokeWidth={isSel ? '2.8' : '1.8'}
                      filter="url(#fc-shadow)"
                    />
                  )}
                  <text
                    textAnchor="middle"
                    fill={isStartEnd ? '#FFFFFF' : '#123B56'}
                    fontSize="11.5"
                    fontWeight="700"
                    fontFamily="Noto Sans Tamil, Bricolage Grotesque, Plus Jakarta Sans, sans-serif"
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
        <div className="rounded-2xl border border-white/90 dark:border-[#75CFF0]/25 bg-white dark:bg-slate-900 p-4 flex flex-wrap items-start justify-between gap-3">
          <div className="space-y-1 max-w-2xl flex-1">
            <p className="text-[11px] font-bold uppercase tracking-wider text-[#0D78AD] dark:text-[#75CFF0]">
              {selectedNode.kind} step
            </p>
            {editing && onUpdateNode ? (
              <div className="flex flex-wrap items-center gap-2 pt-1">
                <input
                  type="text"
                  value={draftLabel}
                  onChange={(e) => setDraftLabel(e.target.value)}
                  className="flex-1 min-w-[200px] rounded-xl border border-[#75CFF0]/60 bg-white dark:bg-slate-950 px-3 py-1.5 text-sm text-[#123B56] dark:text-white outline-none"
                />
                <button
                  type="button"
                  onClick={() => {
                    if (draftLabel.trim()) {
                      onUpdateNode(selectedNode.id, { label: draftLabel.trim() });
                    }
                    setEditing(false);
                  }}
                  className="inline-flex items-center gap-1 rounded-xl bg-[#0D78AD] text-white px-3 py-1.5 text-xs font-semibold cursor-pointer"
                >
                  <Check className="w-3.5 h-3.5" aria-hidden="true" />
                  Save
                </button>
              </div>
            ) : (
              <h4 className="font-display text-base font-bold text-[#123B56] dark:text-white">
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
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#B7E8F8] dark:border-[#75CFF0]/30 bg-white dark:bg-[#123B56]/75 px-3 py-1.5 text-xs font-semibold text-[#0D78AD] dark:text-[#75CFF0] hover:bg-[#DFF5FF] cursor-pointer shrink-0"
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

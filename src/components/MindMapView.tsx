import React, { useMemo, useRef, useState } from 'react';
import {
  ChevronDown,
  ChevronRight,
  Download,
  FileDown,
  Loader2,
  Maximize2,
  RefreshCw,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import type { MindMapBranch, MindMapChildNode, MindMapData } from '../types';
import { exportSvgElementToPdf, exportSvgElementToPng } from '../utils/exportUtils';

interface MindMapViewProps {
  data: MindMapData;
  onRegenerateBranch?: (branch: MindMapBranch) => Promise<void>;
  regeneratingBranchId?: string | null;
}

const BRANCH_COLORS = ['#0D78AD', '#1C9FD3', '#0A618D', '#25A5D6', '#0E7CA6', '#1687BC'];

interface SelectedInfo {
  label: string;
  explanation: string;
  kind: string;
  branch?: MindMapBranch;
}

function wrapText(text: string, maxChars: number): string[] {
  const words = text.split(/\s+/);
  const lines: string[] = [];
  let line = '';
  for (const w of words) {
    if ((line + ' ' + w).trim().length <= maxChars) {
      line = (line + ' ' + w).trim();
    } else {
      if (line) lines.push(line);
      line = w;
    }
  }
  if (line) lines.push(line);
  return lines.slice(0, 2);
}

export const MindMapView: React.FC<MindMapViewProps> = ({
  data,
  onRegenerateBranch,
  regeneratingBranchId,
}) => {
  const svgRef = useRef<SVGSVGElement | null>(null);
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [dragging, setDragging] = useState(false);
  const dragOrigin = useRef({ x: 0, y: 0, px: 0, py: 0 });
  const [collapsed, setCollapsed] = useState<Set<string>>(new Set());
  const [selected, setSelected] = useState<SelectedInfo>({
    label: data.title,
    explanation: data.centralSummary,
    kind: 'Main Topic',
  });

  const toggleBranch = (branchId: string) => {
    setCollapsed((prev) => {
      const next = new Set(prev);
      if (next.has(branchId)) next.delete(branchId);
      else next.add(branchId);
      return next;
    });
  };

  const layout = useMemo(() => {
    const W = 1220;
    const centerX = W / 2;
    const leftBranches: Array<{ b: MindMapBranch; idx: number }> = [];
    const rightBranches: Array<{ b: MindMapBranch; idx: number }> = [];

    data.branches.forEach((b, idx) => {
      if (idx % 2 === 0) rightBranches.push({ b, idx });
      else leftBranches.push({ b, idx });
    });

    const computeSide = (side: Array<{ b: MindMapBranch; idx: number }>, dir: 1 | -1) => {
      const nodes: Array<{
        b: MindMapBranch;
        idx: number;
        x: number;
        y: number;
        color: string;
        children: Array<{ c: MindMapChildNode; x: number; y: number }>;
      }> = [];
      let cursorY = 70;
      const gapY = 58;
      const branchGap = 40;

      for (const item of side) {
        const isClosed = collapsed.has(item.b.id);
        const kids = isClosed ? [] : item.b.children;
        const blockHeight = Math.max(gapY, kids.length * gapY);
        const by = cursorY + blockHeight / 2;
        const bx = centerX + dir * 245;

        const childNodes = kids.map((c, j) => {
          const cy = cursorY + j * gapY + gapY / 2;
          return { c, x: centerX + dir * 485, y: cy };
        });

        nodes.push({
          b: item.b,
          idx: item.idx,
          x: bx,
          y: by,
          color: BRANCH_COLORS[item.idx % BRANCH_COLORS.length],
          children: childNodes,
        });
        cursorY += blockHeight + branchGap;
      }
      return { nodes, totalHeight: Math.max(460, cursorY + 40) };
    };

    const right = computeSide(rightBranches, 1);
    const left = computeSide(leftBranches, -1);
    const H = Math.max(520, right.totalHeight, left.totalHeight);
    const centerY = H / 2;

    const shiftRight = (H - right.totalHeight) / 2;
    const shiftLeft = (H - left.totalHeight) / 2;
    right.nodes.forEach((n) => {
      n.y += shiftRight;
      n.children.forEach((c) => {
        c.y += shiftRight;
      });
    });
    left.nodes.forEach((n) => {
      n.y += shiftLeft;
      n.children.forEach((c) => {
        c.y += shiftLeft;
      });
    });

    return { W, H, centerX, centerY, branches: [...right.nodes, ...left.nodes] };
  }, [data.branches, collapsed]);

  const onPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement).closest('button')) return;
    setDragging(true);
    dragOrigin.current = { x: e.clientX, y: e.clientY, px: pan.x, py: pan.y };
  };

  const onPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragging) return;
    setPan({
      x: dragOrigin.current.px + (e.clientX - dragOrigin.current.x),
      y: dragOrigin.current.py + (e.clientY - dragOrigin.current.y),
    });
  };

  const onPointerUp = () => setDragging(false);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setZoom((z) => Math.max(0.55, Number((z - 0.15).toFixed(2))))}
            aria-label="Zoom out mind map"
            className="inline-flex items-center gap-1 rounded-xl border border-[#B7E8F8] dark:border-[#75CFF0]/30 bg-white/80 dark:bg-[#123B56]/70 px-2.5 py-1.5 text-xs font-semibold text-[#123B56] dark:text-white hover:bg-[#DFF5FF] dark:hover:bg-[#184B6E] cursor-pointer"
          >
            <ZoomOut className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
          <span className="min-w-[46px] text-center font-mono text-xs tabular-nums text-slate-600 dark:text-slate-300">
            {Math.round(zoom * 100)}%
          </span>
          <button
            type="button"
            onClick={() => setZoom((z) => Math.min(1.8, Number((z + 0.15).toFixed(2))))}
            aria-label="Zoom in mind map"
            className="inline-flex items-center gap-1 rounded-xl border border-[#B7E8F8] dark:border-[#75CFF0]/30 bg-white/80 dark:bg-[#123B56]/70 px-2.5 py-1.5 text-xs font-semibold text-[#123B56] dark:text-white hover:bg-[#DFF5FF] dark:hover:bg-[#184B6E] cursor-pointer"
          >
            <ZoomIn className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={() => {
              setZoom(1);
              setPan({ x: 0, y: 0 });
            }}
            aria-label="Reset mind map view"
            className="inline-flex items-center gap-1 rounded-xl border border-[#B7E8F8] dark:border-[#75CFF0]/30 bg-white/80 dark:bg-[#123B56]/70 px-2.5 py-1.5 text-xs font-semibold text-[#123B56] dark:text-white hover:bg-[#DFF5FF] dark:hover:bg-[#184B6E] cursor-pointer"
          >
            <Maximize2 className="w-3.5 h-3.5" aria-hidden="true" />
            <span className="hidden sm:inline">Reset</span>
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => exportSvgElementToPng(svgRef.current, `${data.title}_mindmap`, layout.W, layout.H)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#B7E8F8] dark:border-[#75CFF0]/30 bg-white/85 dark:bg-[#123B56]/75 px-3 py-1.5 text-xs font-semibold text-[#0D78AD] dark:text-[#75CFF0] hover:bg-[#DFF5FF] dark:hover:bg-[#184B6E] whitespace-nowrap cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" aria-hidden="true" />
            Download PNG
          </button>
          <button
            type="button"
            onClick={() => void exportSvgElementToPdf(svgRef.current, `${data.title} — Mind Map`, layout.W, layout.H)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#B7E8F8] dark:border-[#75CFF0]/30 bg-white/85 dark:bg-[#123B56]/75 px-3 py-1.5 text-xs font-semibold text-[#0D78AD] dark:text-[#75CFF0] hover:bg-[#DFF5FF] dark:hover:bg-[#184B6E] whitespace-nowrap cursor-pointer"
          >
            <FileDown className="w-3.5 h-3.5" aria-hidden="true" />
            Download PDF
          </button>
        </div>
      </div>

      {/* Interactive Pan/Zoom Glass Canvas */}
      <div
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerLeave={onPointerUp}
        className={`relative overflow-hidden rounded-2xl border border-white/90 dark:border-[#75CFF0]/25 bg-gradient-to-br from-white/85 via-[#EDF9FF]/75 to-[#DFF5FF]/65 dark:from-[#0C2B42]/90 dark:via-[#103854]/85 dark:to-[#082032]/90 shadow-[inset_0_1px_0_rgba(255,255,255,0.95),0_16px_38px_-14px_rgba(18,59,86,0.16)] ${
          dragging ? 'cursor-grabbing' : 'cursor-grab'
        }`}
        style={{ minHeight: '420px' }}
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
            aria-label={`Interactive mind map for ${data.title}`}
          >
            <defs>
              <linearGradient id="mm-center-grad" x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" stopColor="#36B9E8" />
                <stop offset="100%" stopColor="#0A618D" />
              </linearGradient>
              <linearGradient id="mm-node-grad" x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.96" />
                <stop offset="100%" stopColor="#DFF5FF" stopOpacity="0.9" />
              </linearGradient>
              <linearGradient id="mm-link-grad" x1="0%" y1="0%" x2="100%" y2="0%">
                <stop offset="0%" stopColor="#75CFF0" />
                <stop offset="100%" stopColor="#0D78AD" />
              </linearGradient>
              <filter id="mm-shadow" x="-15%" y="-15%" width="130%" height="140%">
                <feDropShadow dx="0" dy="6" stdDeviation="6" floodColor="#123B56" floodOpacity="0.16" />
              </filter>
            </defs>

            {layout.branches.map((item) => {
              const dir = item.x > layout.centerX ? 1 : -1;
              const sx = layout.centerX + dir * 102;
              const sy = layout.centerY;
              const ex = item.x - dir * 88;
              const ey = item.y;
              const mx = (sx + ex) / 2;
              return (
                <g key={`links_${item.b.id}`}>
                  <path
                    d={`M ${sx} ${sy} C ${mx} ${sy}, ${mx} ${ey}, ${ex} ${ey}`}
                    fill="none"
                    stroke="url(#mm-link-grad)"
                    strokeWidth="3"
                    strokeLinecap="round"
                    opacity="0.72"
                  />
                  {item.children.map((ch) => {
                    const csx = item.x + dir * 88;
                    const cex = ch.x - dir * 86;
                    const cmx = (csx + cex) / 2;
                    return (
                      <path
                        key={`clink_${ch.c.id}`}
                        d={`M ${csx} ${item.y} C ${cmx} ${item.y}, ${cmx} ${ch.y}, ${cex} ${ch.y}`}
                        fill="none"
                        stroke="#75CFF0"
                        strokeWidth="2"
                        strokeLinecap="round"
                        opacity="0.78"
                      />
                    );
                  })}
                </g>
              );
            })}

            {layout.branches.map((item) =>
              item.children.map((ch) => {
                const lines = wrapText(ch.c.label, 20);
                const isSel = selected.label === ch.c.label;
                return (
                  <g
                    key={ch.c.id}
                    transform={`translate(${ch.x}, ${ch.y})`}
                    onClick={() =>
                      setSelected({
                        label: ch.c.label,
                        explanation: ch.c.explanation,
                        kind: ch.c.kind || 'concept',
                      })
                    }
                    className="cursor-pointer"
                  >
                    <rect
                      x="-86"
                      y="-22"
                      width="172"
                      height="44"
                      rx="12"
                      fill="url(#mm-node-grad)"
                      stroke={isSel ? '#E63946' : '#B7E8F8'}
                      strokeWidth={isSel ? '2.5' : '1.5'}
                      filter="url(#mm-shadow)"
                    />
                    <text
                      textAnchor="middle"
                      fill="#123B56"
                      fontSize="11"
                      fontWeight="600"
                      fontFamily="Noto Sans Tamil, Plus Jakarta Sans, sans-serif"
                      y={lines.length === 2 ? -3 : 4}
                    >
                      {lines.map((l, li) => (
                        <tspan key={li} x="0" dy={li === 0 ? 0 : 13}>
                          {l}
                        </tspan>
                      ))}
                    </text>
                  </g>
                );
              })
            )}

            {layout.branches.map((item) => {
              const lines = wrapText(item.b.label, 18);
              const isSel = selected.label === item.b.label;
              const isClosed = collapsed.has(item.b.id);
              const dir = item.x > layout.centerX ? 1 : -1;
              return (
                <g key={item.b.id} transform={`translate(${item.x}, ${item.y})`}>
                  <g
                    onClick={() =>
                      setSelected({
                        label: item.b.label,
                        explanation: item.b.explanation,
                        kind: 'Main Concept',
                        branch: item.b,
                      })
                    }
                    className="cursor-pointer"
                  >
                    <rect
                      x="-88"
                      y="-27"
                      width="176"
                      height="54"
                      rx="15"
                      fill={item.color}
                      stroke={isSel ? '#E63946' : '#FFFFFF'}
                      strokeWidth={isSel ? '2.5' : '1.5'}
                      filter="url(#mm-shadow)"
                    />
                    <text
                      textAnchor="middle"
                      fill="#FFFFFF"
                      fontSize="12"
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
                  {item.b.children.length > 0 && (
                    <g
                      transform={`translate(${dir * 88}, 0)`}
                      onClick={(e) => {
                        e.stopPropagation();
                        toggleBranch(item.b.id);
                      }}
                      className="cursor-pointer"
                    >
                      <circle r="10" fill="#FFFFFF" stroke="#0D78AD" strokeWidth="1.5" />
                      <text textAnchor="middle" y="3.5" fontSize="12" fontWeight="700" fill="#0D78AD">
                        {isClosed ? '+' : '−'}
                      </text>
                    </g>
                  )}
                </g>
              );
            })}

            <g
              transform={`translate(${layout.centerX}, ${layout.centerY})`}
              onClick={() =>
                setSelected({
                  label: data.title,
                  explanation: data.centralSummary,
                  kind: 'Main Topic',
                })
              }
              className="cursor-pointer"
            >
              <rect
                x="-104"
                y="-38"
                width="208"
                height="76"
                rx="22"
                fill="url(#mm-center-grad)"
                stroke="#FFFFFF"
                strokeWidth="2.5"
                filter="url(#mm-shadow)"
              />
              <text
                textAnchor="middle"
                fill="#FFFFFF"
                fontSize="13.5"
                fontWeight="800"
                fontFamily="Noto Sans Tamil, Bricolage Grotesque, Plus Jakarta Sans, sans-serif"
                y={wrapText(data.title, 18).length === 2 ? -4 : 5}
              >
                {wrapText(data.title, 18).map((l, li) => (
                  <tspan key={li} x="0" dy={li === 0 ? 0 : 17}>
                    {l}
                  </tspan>
                ))}
              </text>
            </g>
          </svg>
        </div>
      </div>

      {/* Selected Node Detail Card */}
      <div className="rounded-2xl border border-white/90 dark:border-[#75CFF0]/25 bg-white dark:bg-slate-900 p-4 flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-1 max-w-2xl">
          <p className="text-[11px] font-bold uppercase tracking-wider text-[#0D78AD] dark:text-[#75CFF0]">
            {selected.kind}
          </p>
          <h4 className="font-display text-base font-bold text-[#123B56] dark:text-white">
            {selected.label}
          </h4>
          <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
            {selected.explanation}
          </p>
        </div>
        {onRegenerateBranch && selected.branch && (
          <button
            type="button"
            disabled={regeneratingBranchId === selected.branch.id}
            onClick={() => selected.branch && onRegenerateBranch(selected.branch)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#B7E8F8] dark:border-[#75CFF0]/30 bg-white dark:bg-[#123B56]/75 px-3 py-1.5 text-xs font-semibold text-[#0D78AD] dark:text-[#75CFF0] hover:bg-[#DFF5FF] disabled:opacity-60 cursor-pointer shrink-0"
          >
            {regeneratingBranchId === selected.branch.id ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
            ) : (
              <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
            )}
            Refresh Branch
          </button>
        )}
      </div>

      {/* Expand/Collapse Branches */}
      <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
        {data.branches.map((b) => {
          const isClosed = collapsed.has(b.id);
          return (
            <button
              key={`pill_${b.id}`}
              type="button"
              onClick={() => toggleBranch(b.id)}
              className="flex items-center justify-between gap-2 rounded-xl border border-[#B7E8F8]/70 dark:border-[#75CFF0]/25 bg-white/75 dark:bg-[#123B56]/55 px-3 py-2 text-left text-xs font-semibold text-[#123B56] dark:text-white hover:border-[#75CFF0] cursor-pointer"
            >
              <span className="truncate">{b.label}</span>
              <span className="inline-flex items-center gap-1 text-[10px] text-slate-500 dark:text-slate-300 shrink-0">
                {b.children.length}
                {isClosed ? <ChevronRight className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
};

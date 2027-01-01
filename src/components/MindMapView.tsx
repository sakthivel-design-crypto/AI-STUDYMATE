import React, { useEffect, useId, useMemo, useRef, useState } from 'react';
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
import { FormattedProse } from './FormattedProse';
import {
  downloadSvgAsPng,
  exportDiagramPdf,
  exportSvgElementToPdf,
  exportSvgElementToPng,
} from '../utils/exportUtils';

interface MindMapViewProps {
  data: MindMapData;
  onRegenerateBranch?: (branch: MindMapBranch) => Promise<void>;
  regeneratingBranchId?: string | null;
  /** Optional external ref/id so parents can export this exact SVG. */
  svgRef?: React.RefObject<SVGSVGElement | null>;
  svgId?: string;
}

const BRANCH_COLORS = ['#E11D48', '#7C3AED', '#D97706', '#059669', '#0891B2', '#DB2777'];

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
  const [collapsed, setCollapsed] = useState<Set<string>>(new Set());
  const [selected, setSelected] = useState<SelectedInfo>({
    label: data.title,
    explanation: data.centralSummary,
    kind: 'Main Topic',
  });

  useEffect(() => {
    setSelected({ label: data.title, explanation: data.centralSummary, kind: 'Main Topic' });
    setCollapsed(new Set());
    setZoom(1);
    setPan({ x: 0, y: 0 });
  }, [data]);

  const handleDownloadPng = async () => {
    const ok = svgRef.current ? await downloadSvgAsPng(svgRef.current, `${data.title}_mindmap.png`).catch(() => false) : false;
    if (!ok) exportSvgElementToPng(svgRef.current, `${data.title}_mindmap`, layout.W, layout.H);
  };
  const handleDownloadPdf = async () => {
    if (exportingPdf) return;
    setExportingPdf(true);
    try {
      const ok = await exportDiagramPdf({ title: `${data.title} — Mind Map`, svgElement: svgRef.current }).catch(() => false);
      if (!ok) await exportSvgElementToPdf(svgRef.current, `${data.title} — Mind Map`, layout.W, layout.H);
    } finally {
      setExportingPdf(false);
    }
  };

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
            className="min-h-[44px] inline-flex items-center gap-1 rounded-xl border border-[color:color-mix(in_srgb,var(--accent)_35%,transparent)] dark:border-[color:color-mix(in_srgb,var(--accent)_35%,transparent)] bg-white/80 dark:bg-[color:var(--accent-soft)] px-2.5 py-1.5 text-xs font-semibold text-slate-900 dark:text-white hover:bg-[color:var(--accent-soft)] dark:hover:bg-[color:var(--accent-soft)] cursor-pointer"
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
            className="min-h-[44px] inline-flex items-center gap-1 rounded-xl border border-[color:color-mix(in_srgb,var(--accent)_35%,transparent)] dark:border-[color:color-mix(in_srgb,var(--accent)_35%,transparent)] bg-white/80 dark:bg-[color:var(--accent-soft)] px-2.5 py-1.5 text-xs font-semibold text-slate-900 dark:text-white hover:bg-[color:var(--accent-soft)] dark:hover:bg-[color:var(--accent-soft)] cursor-pointer"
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
            className="min-h-[44px] inline-flex items-center gap-1 rounded-xl border border-[color:color-mix(in_srgb,var(--accent)_35%,transparent)] dark:border-[color:color-mix(in_srgb,var(--accent)_35%,transparent)] bg-white/80 dark:bg-[color:var(--accent-soft)] px-2.5 py-1.5 text-xs font-semibold text-slate-900 dark:text-white hover:bg-[color:var(--accent-soft)] dark:hover:bg-[color:var(--accent-soft)] cursor-pointer"
          >
            <Maximize2 className="w-3.5 h-3.5" aria-hidden="true" />
            <span className="hidden sm:inline">Reset</span>
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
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

      {/* Interactive Pan/Zoom Glass Canvas */}
      <div
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerLeave={onPointerUp}
        className={`relative overflow-auto rounded-2xl border border-white/90 dark:border-[color:color-mix(in_srgb,var(--accent)_35%,transparent)] card-theme shadow-[inset_0_1px_0_rgba(255,255,255,0.95),0_16px_38px_-14px_var(--accent-glow)] ${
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
            id={svgId}
            viewBox={`0 0 ${layout.W} ${layout.H}`}
            className="w-full min-w-[720px] md:min-w-0 h-auto select-none"
            role="img"
            aria-label={`Interactive mind map for ${data.title}`}
          >
            <defs>
              <linearGradient id={`mm-center-${uid}`} x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" stopColor="#FB7185" />
                <stop offset="100%" stopColor="#9F1239" />
              </linearGradient>
              <linearGradient id={`mm-node-${uid}`} x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.96" />
                <stop offset="100%" stopColor="#FFF1F2" stopOpacity="0.9" />
              </linearGradient>
              <linearGradient id={`mm-link-${uid}`} x1="0%" y1="0%" x2="100%" y2="0%">
                <stop offset="0%" stopColor="#F43F5E" />
                <stop offset="100%" stopColor="#E11D48" />
              </linearGradient>
              <filter id={`mm-shadow-${uid}`} x="-15%" y="-15%" width="130%" height="140%">
                <feDropShadow dx="0" dy="6" stdDeviation="6" floodColor="#881337" floodOpacity="0.18" />
              </filter>
              <radialGradient id={`mm-wash-${uid}`} cx="50%" cy="42%" r="75%">
                <stop offset="0%" stopColor="#FFF1F2" />
                <stop offset="55%" stopColor="#FDF4FF" />
                <stop offset="100%" stopColor="#EFF6FF" />
              </radialGradient>
              <pattern id={`mm-dots-${uid}`} width="26" height="26" patternUnits="userSpaceOnUse">
                <circle cx="2" cy="2" r="1.6" fill="#F9A8D4" opacity="0.35" />
              </pattern>
              {BRANCH_COLORS.map((c, i) => (
                <linearGradient key={c} id={`mm-branch-${uid}-${i}`} x1="0%" y1="0%" x2="100%" y2="0%">
                  <stop offset="0%" stopColor="#E11D48" />
                  <stop offset="55%" stopColor={c} />
                  <stop offset="100%" stopColor="#7C3AED" />
                </linearGradient>
              ))}
              <marker id={`mm-arrow-${uid}`} markerWidth="9" markerHeight="9" refX="7" refY="3.2" orient="auto">
                <path d="M0,0 L7,3.2 L0,6.4 z" fill="#E11D48" />
              </marker>
            </defs>
            <rect x="0" y="0" width={layout.W} height={layout.H} fill={`url(#mm-wash-${uid})`} />
            <rect x="0" y="0" width={layout.W} height={layout.H} fill={`url(#mm-dots-${uid})`} />

            {layout.branches.map((item) => {
              const dir = item.x > layout.centerX ? 1 : -1;
              const sx = layout.centerX + dir * 102;
              const sy = layout.centerY;
              const ex = item.x - dir * 88;
              const ey = item.y;
              const mx = (sx + ex) / 2;
              return (
                <g key={`links_${item.b.id}`}>
                  <path d={`M ${sx} ${sy} C ${mx} ${sy}, ${mx} ${ey}, ${ex} ${ey}`} fill="none" stroke={item.color} strokeWidth="9" strokeLinecap="round" opacity="0.14" />
                  <path
                    d={`M ${sx} ${sy} C ${mx} ${sy}, ${mx} ${ey}, ${ex} ${ey}`}
                    fill="none"
                    stroke={`url(#mm-branch-${uid}-${item.idx % BRANCH_COLORS.length})`}
                    strokeWidth="3.4"
                    strokeLinecap="round"
                    markerEnd={`url(#mm-arrow-${uid})`}
                    opacity="0.92"
                  />
                  <circle cx={sx} cy={sy} r="4.5" fill="#FFFFFF" stroke="#E11D48" strokeWidth="2.4" />
                  {item.children.map((ch) => {
                    const csx = item.x + dir * 88;
                    const cex = ch.x - dir * 86;
                    const cmx = (csx + cex) / 2;
                    return (
                      <g key={`clink_${ch.c.id}`}>
                        <path d={`M ${csx} ${item.y} C ${cmx} ${item.y}, ${cmx} ${ch.y}, ${cex} ${ch.y}`} fill="none" stroke={item.color} strokeWidth="6.5" strokeLinecap="round" opacity="0.12" />
                        <path
                          d={`M ${csx} ${item.y} C ${cmx} ${item.y}, ${cmx} ${ch.y}, ${cex} ${ch.y}`}
                          fill="none"
                          stroke={item.color}
                          strokeWidth="2.3"
                          strokeLinecap="round"
                          strokeDasharray="1 0"
                          markerEnd={`url(#mm-arrow-${uid})`}
                          opacity="0.88"
                        />
                        <circle cx={csx} cy={item.y} r="3.4" fill="#FFFFFF" stroke={item.color} strokeWidth="2" />
                      </g>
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
                      fill={`url(#mm-node-${uid})`}
                      stroke={isSel ? '#7C3AED' : '#FECDD3'}
                      strokeWidth={isSel ? '2.5' : '1.5'}
                      filter={`url(#mm-shadow-${uid})`}
                    />
                    <text
                      textAnchor="middle"
                      fill="#4C0519"
                      fontSize="11"
                      fontWeight="600"
                      fontFamily="Noto Sans Tamil, Manrope, sans-serif"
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
                      stroke={isSel ? '#7C3AED' : '#FFFFFF'}
                      strokeWidth={isSel ? '2.5' : '1.5'}
                      filter={`url(#mm-shadow-${uid})`}
                    />
                    <ellipse cx="-30" cy="-15" rx="52" ry="12" fill="#FFFFFF" opacity="0.22" />
                    <text
                      textAnchor="middle"
                      fill="#FFFFFF"
                      fontSize="12"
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
                  {item.b.children.length > 0 && (
                    <g
                      transform={`translate(${dir * 88}, 0)`}
                      onClick={(e) => {
                        e.stopPropagation();
                        toggleBranch(item.b.id);
                      }}
                      className="cursor-pointer"
                    >
                      <circle r="10" fill="#FFFFFF" stroke="#E11D48" strokeWidth="1.5" />
                      <text textAnchor="middle" y="3.5" fontSize="12" fontWeight="700" fill="#E11D48">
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
                fill={`url(#mm-center-${uid})`}
                stroke="#FFFFFF"
                strokeWidth="2.5"
                filter={`url(#mm-shadow-${uid})`}
              />
              <text
                textAnchor="middle"
                fill="#FFFFFF"
                fontSize="13.5"
                fontWeight="800"
                fontFamily="Noto Sans Tamil, Sora, Manrope, sans-serif"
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
      <div className="card-theme card-3d rounded-2xl border border-white/90 dark:border-[color:color-mix(in_srgb,var(--accent)_35%,transparent)] bg-white dark:bg-slate-900 p-4 flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-1 max-w-2xl">
          <p className="text-[11px] font-bold uppercase tracking-wider theme-accent-text">
            {selected.kind}
          </p>
          <h4 className="font-display text-base font-bold text-slate-900 dark:text-white">
            {selected.label}
          </h4>
          <FormattedProse content={selected.explanation} compact />
        </div>
        {onRegenerateBranch && selected.branch && (
          <button
            type="button"
            disabled={regeneratingBranchId === selected.branch.id}
            onClick={() => selected.branch && onRegenerateBranch(selected.branch)}
            className="min-h-[44px] inline-flex items-center gap-1.5 rounded-xl border border-[color:color-mix(in_srgb,var(--accent)_35%,transparent)] dark:border-[color:color-mix(in_srgb,var(--accent)_35%,transparent)] bg-white dark:bg-[color:var(--accent-soft)] px-3 py-1.5 text-xs font-semibold theme-accent-text hover:bg-[color:var(--accent-soft)] disabled:opacity-60 cursor-pointer shrink-0"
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
              className="flex items-center justify-between gap-2 rounded-xl border border-[color:color-mix(in_srgb,var(--accent)_35%,transparent)] dark:border-[color:color-mix(in_srgb,var(--accent)_35%,transparent)] bg-white/75 dark:bg-[color:var(--accent-soft)] px-3 py-2 text-left text-xs font-semibold text-slate-900 dark:text-white hover:border-[color:color-mix(in_srgb,var(--accent)_35%,transparent)] cursor-pointer"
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

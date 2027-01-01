import React, { useEffect, useState } from 'react';
import { GitBranch, Loader2, Network, X } from 'lucide-react';
import type { FlowchartData, FlowchartType, LanguageOption, MindMapBranch, MindMapData } from '../types';
import { requestFlowchart, requestMindMap } from '../services/aiClient';
import { buildLocalFlowchart, buildLocalMindMap } from '../utils/youtubeUtils';
import { MindMapView } from './MindMapView';
import { FlowchartView } from './FlowchartView';

interface VisualStudioModalProps {
  open: boolean;
  onClose: () => void;
  title: string;
  sourceText: string;
  language: LanguageOption;
  initialMode: 'mindmap' | 'flowchart';
}

export const VisualStudioModal: React.FC<VisualStudioModalProps> = ({
  open,
  onClose,
  title,
  sourceText,
  language,
  initialMode,
}) => {
  const [mode, setMode] = useState<'mindmap' | 'flowchart'>(initialMode);
  const [loading, setLoading] = useState(false);
  const [mindMap, setMindMap] = useState<MindMapData | null>(null);
  const [flowchart, setFlowchart] = useState<FlowchartData | null>(null);
  const [flowType, setFlowType] = useState<FlowchartType>('process');
  const [regenBranchId, setRegenBranchId] = useState<string | null>(null);
  const [note, setNote] = useState('');

  useEffect(() => {
    setMode(initialMode);
  }, [initialMode, open]);

  useEffect(() => {
    if (!open || !sourceText.trim()) return;
    let active = true;
    const load = async () => {
      setLoading(true);
      setNote('');
      try {
        if (mode === 'mindmap' && !mindMap) {
          const res = await requestMindMap({ title, sourceText, language });
          if (active) setMindMap(res);
        } else if (mode === 'flowchart' && (!flowchart || flowchart.flowType !== flowType)) {
          const res = await requestFlowchart({ title, sourceText, flowType, language });
          if (active) setFlowchart(res);
        }
      } catch {
        if (active) {
          setNote('Showing grounded local diagram while live AI is unavailable.');
          if (mode === 'mindmap') setMindMap(buildLocalMindMap(title, sourceText));
          else setFlowchart(buildLocalFlowchart(title, sourceText, flowType));
        }
      } finally {
        if (active) setLoading(false);
      }
    };
    load();
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, mode, flowType, title, language]);

  if (!open) return null;

  const handleRegenBranch = async (branch: MindMapBranch) => {
    setRegenBranchId(branch.id);
    try {
      const updated = await requestMindMap({ title, sourceText, language, branchFocus: branch.label });
      const replacement = updated.branches?.[0];
      if (replacement && mindMap) {
        setMindMap({
          ...mindMap,
          branches: mindMap.branches.map((b) => (b.id === branch.id ? { ...replacement, id: branch.id } : b)),
        });
      }
    } catch {
      setNote('Could not refresh branch right now. Please try again.');
    } finally {
      setRegenBranchId(null);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Visual Study Studio"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-3 sm:p-6 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="liquid-glass w-full max-w-6xl max-h-[calc(100dvh-2rem)] overflow-y-auto rounded-3xl p-4 sm:p-6 space-y-4"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0">
            <h3 className="font-display type-h3 font-bold text-slate-900 dark:text-white truncate">
              {title}
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-300">
              Interactive 3D glass {mode === 'mindmap' ? 'mind map' : 'flowchart'} — pan, zoom, inspect, and export.
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setMode('mindmap')}
              className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold cursor-pointer ${
                mode === 'mindmap'
                  ? 'btn-theme text-white'
                  : 'border border-[color:color-mix(in_srgb,var(--accent)_35%,transparent)] dark:border-[color:color-mix(in_srgb,var(--accent)_35%,transparent)] bg-white/80 dark:bg-[color:var(--accent-soft)] text-slate-900 dark:text-white'
              }`}
            >
              <Network className="w-3.5 h-3.5" aria-hidden="true" />
              Mind Map
            </button>
            <button
              type="button"
              onClick={() => setMode('flowchart')}
              className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold cursor-pointer ${
                mode === 'flowchart'
                  ? 'btn-theme text-white'
                  : 'border border-[color:color-mix(in_srgb,var(--accent)_35%,transparent)] dark:border-[color:color-mix(in_srgb,var(--accent)_35%,transparent)] bg-white/80 dark:bg-[color:var(--accent-soft)] text-slate-900 dark:text-white'
              }`}
            >
              <GitBranch className="w-3.5 h-3.5" aria-hidden="true" />
              Flowchart
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close diagram modal"
              className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-xl border border-[color:color-mix(in_srgb,var(--accent)_35%,transparent)] dark:border-[color:color-mix(in_srgb,var(--accent)_35%,transparent)] bg-white/80 dark:bg-[color:var(--accent-soft)] text-slate-900 dark:text-white hover:text-[#E63946] cursor-pointer"
            >
              <X className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
        </div>

        {note && (
          <p className="rounded-xl bg-[color:var(--accent-soft)] dark:bg-[color:var(--accent-soft)] border border-[color:color-mix(in_srgb,var(--accent)_35%,transparent)] px-3 py-2 text-xs theme-accent-text">
            {note}
          </p>
        )}

        {loading ? (
          <div className="flex flex-col items-center justify-center py-20 gap-3 text-slate-600 dark:text-slate-300">
            <Loader2 className="w-8 h-8 animate-spin theme-accent-text" aria-hidden="true" />
            <p className="text-sm font-medium">
              Building interactive {mode === 'mindmap' ? 'mind map' : 'flowchart'}...
            </p>
          </div>
        ) : mode === 'mindmap' && mindMap ? (
          <MindMapView
            data={mindMap}
            onRegenerateBranch={handleRegenBranch}
            regeneratingBranchId={regenBranchId}
          />
        ) : mode === 'flowchart' && flowchart ? (
          <FlowchartView
            data={flowchart}
            onChangeFlowType={(ft) => setFlowType(ft)}
            onUpdateNode={(nodeId, patch) =>
              setFlowchart((prev) =>
                prev
                  ? { ...prev, nodes: prev.nodes.map((n) => (n.id === nodeId ? { ...n, ...patch } : n)) }
                  : prev
              )
            }
          />
        ) : null}
      </div>
    </div>
  );
};

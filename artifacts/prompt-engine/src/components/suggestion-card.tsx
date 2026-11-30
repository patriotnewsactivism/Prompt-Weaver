import { Link } from 'wouter';
import { Button } from '@/components/ui/button';
import {
  ArrowUpCircle,
  Check,
  CheckCheck,
  Layers,
  Sparkles,
  Wand2,
  Wrench,
  X,
} from 'lucide-react';
import type { Suggestion, SuggestionKind, SuggestionStatus } from '@/lib/projects-api';

export const kindMeta: Record<
  SuggestionKind,
  { label: string; icon: typeof Wrench; accent: string; badge: string }
> = {
  fix: {
    label: 'Fixes',
    icon: Wrench,
    accent: 'text-amber-500',
    badge: 'bg-amber-500/10 text-amber-600 border-amber-500/20',
  },
  feature: {
    label: 'Features',
    icon: Sparkles,
    accent: 'text-primary',
    badge: 'bg-primary/10 text-primary border-primary/20',
  },
  upgrade: {
    label: 'Upgrades',
    icon: ArrowUpCircle,
    accent: 'text-violet-500',
    badge: 'bg-violet-500/10 text-violet-600 border-violet-500/20',
  },
};

export const statusMeta: Record<SuggestionStatus, { label: string; className: string }> = {
  proposed: { label: 'Proposed', className: 'bg-muted text-muted-foreground border-muted-border' },
  accepted: { label: 'Accepted', className: 'bg-sky-500/10 text-sky-600 border-sky-500/20' },
  done: { label: 'Done', className: 'bg-green-500/10 text-green-600 border-green-500/20' },
  dismissed: { label: 'Dismissed', className: 'bg-muted text-muted-foreground border-muted-border' },
};

export function SuggestionCard({
  suggestion,
  project,
  onStatus,
  onDraftPrompt,
  busy,
}: {
  suggestion: Suggestion;
  project?: { id: number; name: string };
  onStatus: (status: SuggestionStatus) => void;
  onDraftPrompt: () => void;
  busy: boolean;
}) {
  const meta = kindMeta[suggestion.kind];
  const Icon = meta.icon;
  const status = statusMeta[suggestion.status];
  const dismissed = suggestion.status === 'dismissed';

  return (
    <div
      className={`bg-card border border-card-border rounded-lg p-4 space-y-3 ${
        dismissed ? 'opacity-60' : ''
      }`}
      data-testid={`suggestion-${suggestion.id}`}
    >
      {project && (
        <Link
          href={`/projects/${project.id}`}
          className="inline-flex items-center gap-1.5 text-[11px] font-medium text-muted-foreground hover:text-primary"
        >
          <Layers className="w-3 h-3" />
          {project.name}
        </Link>
      )}

      <div className="flex items-start justify-between gap-2">
        <div className="flex items-start gap-2 min-w-0">
          <Icon className={`w-4 h-4 mt-0.5 shrink-0 ${meta.accent}`} />
          <h4
            className={`text-sm font-semibold text-card-foreground leading-snug ${
              dismissed ? 'line-through' : ''
            }`}
          >
            {suggestion.title}
          </h4>
        </div>
        <span
          className={`shrink-0 text-[10px] uppercase tracking-wide font-semibold px-2 py-0.5 rounded border ${status.className}`}
        >
          {status.label}
        </span>
      </div>

      <p className="text-xs text-muted-foreground leading-relaxed">{suggestion.rationale}</p>

      <div className="flex flex-wrap items-center gap-2 text-[11px] text-muted-foreground">
        <span className="px-2 py-0.5 rounded bg-muted/60 border border-muted-border">
          {suggestion.impact} impact
        </span>
        <span className="px-2 py-0.5 rounded bg-muted/60 border border-muted-border">
          {suggestion.effort} effort
        </span>
      </div>

      <div className="flex flex-wrap items-center gap-1.5 pt-1">
        {suggestion.status === 'proposed' && (
          <>
            <Button
              size="sm"
              variant="secondary"
              className="h-7 px-2 text-xs gap-1"
              onClick={() => onStatus('accepted')}
              disabled={busy}
              data-testid={`button-accept-${suggestion.id}`}
            >
              <Check className="w-3.5 h-3.5" /> Accept
            </Button>
            <Button
              size="sm"
              variant="ghost"
              className="h-7 px-2 text-xs gap-1"
              onClick={() => onStatus('dismissed')}
              disabled={busy}
              data-testid={`button-dismiss-${suggestion.id}`}
            >
              <X className="w-3.5 h-3.5" /> Dismiss
            </Button>
          </>
        )}
        {suggestion.status === 'accepted' && (
          <Button
            size="sm"
            variant="secondary"
            className="h-7 px-2 text-xs gap-1"
            onClick={() => onStatus('done')}
            disabled={busy}
            data-testid={`button-done-${suggestion.id}`}
          >
            <CheckCheck className="w-3.5 h-3.5" /> Mark done
          </Button>
        )}
        <Button
          size="sm"
          variant="outline"
          className="h-7 px-2 text-xs gap-1"
          onClick={onDraftPrompt}
          disabled={busy}
          data-testid={`button-draft-${suggestion.id}`}
        >
          <Wand2 className="w-3.5 h-3.5" /> Draft prompt
        </Button>
      </div>
    </div>
  );
}

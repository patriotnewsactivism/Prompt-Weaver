import { useMemo, useState } from 'react';
import { Link, useLocation } from 'wouter';
import { Button } from '@/components/ui/button';
import { useToast } from '@/hooks/use-toast';
import { kindMeta, statusMeta, SuggestionCard } from '@/components/suggestion-card';
import {
  useSessionFromSuggestion,
  useSuggestions,
  useUpdateSuggestion,
  type SuggestionKind,
  type SuggestionRow,
  type SuggestionStatus,
} from '@/lib/projects-api';
import { ArrowRight, CheckCircle2, Layers, Sparkles } from 'lucide-react';

type StatusFilter = 'all' | SuggestionStatus;
type KindFilter = 'all' | SuggestionKind;

const statusOrder: SuggestionStatus[] = ['proposed', 'accepted', 'done', 'dismissed'];
const kindOrder: SuggestionKind[] = ['fix', 'feature', 'upgrade'];

function StatCard({
  label,
  value,
  active,
  onClick,
  className,
}: {
  label: string;
  value: number;
  active: boolean;
  onClick: () => void;
  className: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`text-left bg-card border rounded-lg p-4 transition-colors ${
        active ? 'border-primary' : 'border-card-border hover:border-primary/40'
      }`}
      data-testid={`stat-${label.toLowerCase()}`}
    >
      <p className="text-xs uppercase tracking-wide text-muted-foreground font-semibold">
        {label}
      </p>
      <p className={`text-2xl font-bold mt-1 ${className}`}>{value}</p>
    </button>
  );
}

export default function Dashboard() {
  const [, setLocation] = useLocation();
  const { toast } = useToast();
  const { data: suggestions, isLoading } = useSuggestions();
  const updateSuggestion = useUpdateSuggestion();
  const sessionFromSuggestion = useSessionFromSuggestion();

  const [status, setStatus] = useState<StatusFilter>('all');
  const [kind, setKind] = useState<KindFilter>('all');

  const counts = useMemo(() => {
    const base: Record<SuggestionStatus, number> = {
      proposed: 0,
      accepted: 0,
      done: 0,
      dismissed: 0,
    };
    for (const s of suggestions ?? []) base[s.status] += 1;
    return base;
  }, [suggestions]);

  const visible = useMemo(() => {
    const rows = suggestions ?? [];
    return rows.filter(
      (s) => (status === 'all' || s.status === status) && (kind === 'all' || s.kind === kind),
    );
  }, [suggestions, status, kind]);

  const highImpactOpen = (suggestions ?? []).filter(
    (s) => s.impact === 'high' && (s.status === 'proposed' || s.status === 'accepted'),
  ).length;

  const handleDraftPrompt = (suggestion: SuggestionRow) => {
    sessionFromSuggestion.mutate(suggestion.id, {
      onSuccess: (session) => setLocation(`/sessions/${session.id}`),
      onError: (err) => {
        toast({
          title: 'Could not draft a prompt',
          description: err instanceof Error ? err.message : 'Please try again.',
          variant: 'destructive',
        });
      },
    });
  };

  return (
    <div className="min-h-[100dvh] bg-background">
      <div className="max-w-6xl mx-auto px-6 py-12">
        <div className="mb-8">
          <h1 className="text-3xl font-bold text-foreground mb-2">Backlog dashboard</h1>
          <p className="text-muted-foreground max-w-2xl">
            Every suggestion the engine has drawn from its repository audits, across all attached
            projects — and where each one stands.
          </p>
        </div>

        {/* Status tracking */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-6">
          {statusOrder.map((s) => (
            <StatCard
              key={s}
              label={statusMeta[s].label}
              value={counts[s]}
              active={status === s}
              onClick={() => setStatus(status === s ? 'all' : s)}
              className="text-foreground"
            />
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2 mb-6">
          <Button
            size="sm"
            variant={status === 'all' ? 'secondary' : 'ghost'}
            onClick={() => setStatus('all')}
            data-testid="filter-status-all"
          >
            All statuses
          </Button>
          {statusOrder.map((s) => (
            <Button
              key={s}
              size="sm"
              variant={status === s ? 'secondary' : 'ghost'}
              onClick={() => setStatus(s)}
              data-testid={`filter-status-${s}`}
            >
              {statusMeta[s].label}
            </Button>
          ))}
          <span className="w-px h-5 bg-border mx-1" />
          <Button
            size="sm"
            variant={kind === 'all' ? 'secondary' : 'ghost'}
            onClick={() => setKind('all')}
            data-testid="filter-kind-all"
          >
            All kinds
          </Button>
          {kindOrder.map((k) => (
            <Button
              key={k}
              size="sm"
              variant={kind === k ? 'secondary' : 'ghost'}
              onClick={() => setKind(k)}
              data-testid={`filter-kind-${k}`}
            >
              {kindMeta[k].label}
            </Button>
          ))}
          {highImpactOpen > 0 && (
            <span className="ml-auto inline-flex items-center gap-1.5 text-xs text-muted-foreground">
              <Sparkles className="w-3.5 h-3.5 text-primary" />
              {highImpactOpen} high-impact item{highImpactOpen === 1 ? '' : 's'} in flight
            </span>
          )}
        </div>

        {isLoading ? (
          <div className="grid gap-3 md:grid-cols-2">
            {[0, 1, 2, 3].map((i) => (
              <div key={i} className="h-40 bg-muted/60 rounded-lg animate-pulse" />
            ))}
          </div>
        ) : !suggestions || suggestions.length === 0 ? (
          <div className="border border-border rounded-lg p-10 text-center">
            <CheckCircle2 className="w-8 h-8 text-muted-foreground mx-auto mb-3" />
            <p className="text-muted-foreground mb-4">
              No suggestions yet. Attach a project and run an evolution cycle to fill this
              dashboard.
            </p>
            <Link href="/projects">
              <Button variant="secondary" className="gap-2">
                <Layers className="w-4 h-4" /> Go to projects <ArrowRight className="w-4 h-4" />
              </Button>
            </Link>
          </div>
        ) : visible.length === 0 ? (
          <div className="border border-dashed border-border rounded-lg p-10 text-center text-muted-foreground">
            Nothing matches these filters.
          </div>
        ) : (
          <div className="grid gap-3 md:grid-cols-2">
            {visible.map((suggestion) => (
              <SuggestionCard
                key={suggestion.id}
                suggestion={suggestion}
                project={{ id: suggestion.projectId, name: suggestion.projectName }}
                busy={updateSuggestion.isPending || sessionFromSuggestion.isPending}
                onStatus={(next) => updateSuggestion.mutate({ id: suggestion.id, status: next })}
                onDraftPrompt={() => handleDraftPrompt(suggestion)}
              />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

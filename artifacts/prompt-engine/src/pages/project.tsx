import { useState } from 'react';
import { Link, useLocation, useParams } from 'wouter';
import { useQueryClient } from '@tanstack/react-query';
import { Button } from '@/components/ui/button';
import { useToast } from '@/hooks/use-toast';
import {
  projectQueryKey,
  projectsQueryKey,
  useDeleteProject,
  useProject,
  useScanProject,
  useSessionFromSuggestion,
  useUpdateSuggestion,
  type ProjectDetail,
  type Suggestion,
  type SuggestionKind,
  type SuggestionStatus,
} from '@/lib/projects-api';
import {
  ArrowLeft,
  ArrowUpCircle,
  Brain,
  Check,
  CheckCheck,
  GitBranch,
  RefreshCw,
  Sparkles,
  Trash2,
  Wand2,
  Wrench,
  X,
} from 'lucide-react';

const kindMeta: Record<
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

const statusMeta: Record<SuggestionStatus, { label: string; className: string }> = {
  proposed: { label: 'Proposed', className: 'bg-muted text-muted-foreground border-muted-border' },
  accepted: { label: 'Accepted', className: 'bg-sky-500/10 text-sky-600 border-sky-500/20' },
  done: { label: 'Done', className: 'bg-green-500/10 text-green-600 border-green-500/20' },
  dismissed: { label: 'Dismissed', className: 'bg-muted text-muted-foreground border-muted-border' },
};

function SuggestionCard({
  suggestion,
  onStatus,
  onDraftPrompt,
  busy,
}: {
  suggestion: Suggestion;
  onStatus: (status: SuggestionStatus) => void;
  onDraftPrompt: () => void;
  busy: boolean;
}) {
  const meta = kindMeta[suggestion.kind];
  const status = statusMeta[suggestion.status];
  const dismissed = suggestion.status === 'dismissed';

  return (
    <div
      className={`bg-card border border-card-border rounded-lg p-4 space-y-3 ${
        dismissed ? 'opacity-60' : ''
      }`}
      data-testid={`suggestion-${suggestion.id}`}
    >
      <div className="flex items-start justify-between gap-2">
        <h4
          className={`text-sm font-semibold text-card-foreground leading-snug ${
            dismissed ? 'line-through' : ''
          }`}
        >
          {suggestion.title}
        </h4>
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

function ProjectView({ project }: { project: ProjectDetail }) {
  const [, setLocation] = useLocation();
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const updateSuggestion = useUpdateSuggestion(project.id);
  const sessionFromSuggestion = useSessionFromSuggestion(project.id);
  const scanProject = useScanProject(project.id);
  const deleteProject = useDeleteProject();

  const handleScan = () => {
    scanProject.mutate(undefined, {
      onSuccess: () =>
        toast({
          title: 'Repository scanned',
          description: 'The next cycle will audit the real files it found.',
        }),
      onError: (err) =>
        toast({
          title: 'Scan failed',
          description: err instanceof Error ? err.message : 'Please try again.',
          variant: 'destructive',
        }),
    });
  };

  const [isEvolving, setIsEvolving] = useState(false);
  const [reasoning, setReasoning] = useState('');

  const invalidate = () => {
    queryClient.invalidateQueries({ queryKey: projectQueryKey(project.id) });
    queryClient.invalidateQueries({ queryKey: projectsQueryKey });
  };

  const handleEvolve = async () => {
    setIsEvolving(true);
    setReasoning('');

    try {
      const res = await fetch(
        `${import.meta.env.BASE_URL}api/projects/${project.id}/evolve`,
        { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' },
      );

      if (!res.ok || !res.body) {
        const body = (await res.json().catch(() => null)) as { error?: string } | null;
        throw new Error(body?.error || 'Failed to run evolution cycle');
      }

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split('\n');
        buffer = lines.pop() || '';

        for (const line of lines) {
          if (!line.startsWith('data: ')) continue;
          const data = JSON.parse(line.slice(6));

          if (data.error) {
            throw new Error(data.error);
          }
          if (data.done) {
            const count = Array.isArray(data.suggestions) ? data.suggestions.length : 0;
            invalidate();
            toast({
              title: `Cycle ${project.cycleCount + 1} complete`,
              description:
                count > 0
                  ? `${count} new suggestion${count === 1 ? '' : 's'} added to the backlog.`
                  : data.warning || 'No new suggestions this cycle.',
            });
            setIsEvolving(false);
            setReasoning('');
          } else if (data.phase === 'reasoning' && data.content) {
            setReasoning((prev) => prev + data.content);
          }
        }
      }
    } catch (err) {
      console.error('Evolution error:', err);
      toast({
        title: 'Evolution cycle failed',
        description: err instanceof Error ? err.message : 'Please try again.',
        variant: 'destructive',
      });
      setIsEvolving(false);
    }
  };

  const handleDraftPrompt = (suggestion: Suggestion) => {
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

  const handleDelete = () => {
    if (!window.confirm(`Detach "${project.name}" and delete its evolution history?`)) return;
    deleteProject.mutate(project.id, {
      onSuccess: () => setLocation('/projects'),
      onError: () => {
        toast({ title: 'Failed to delete project', variant: 'destructive' });
      },
    });
  };

  const activeSuggestions = project.suggestions.filter((s) => s.status !== 'dismissed');
  const dismissedCount = project.suggestions.length - activeSuggestions.length;

  return (
    <div className="min-h-[100dvh] bg-background">
      <div className="max-w-6xl mx-auto px-6 py-12">
        <Link href="/projects">
          <Button variant="ghost" size="sm" className="gap-2 mb-6 -ml-2">
            <ArrowLeft className="w-4 h-4" />
            Back to projects
          </Button>
        </Link>

        {/* Header */}
        <div className="flex items-start justify-between gap-4 mb-8">
          <div className="min-w-0">
            <h1 className="text-3xl font-bold text-foreground mb-2">{project.name}</h1>
            <p className="text-muted-foreground max-w-2xl">{project.description}</p>
            {project.repoUrl && (
              <a
                href={project.repoUrl}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1.5 text-sm text-primary hover:underline mt-2"
              >
                <GitBranch className="w-4 h-4" />
                {project.repoUrl}
              </a>
            )}
          </div>
          <Button
            variant="ghost"
            size="sm"
            className="gap-2 text-muted-foreground hover:text-destructive shrink-0"
            onClick={handleDelete}
            data-testid="button-delete-project"
          >
            <Trash2 className="w-4 h-4" />
            <span className="hidden sm:inline">Detach</span>
          </Button>
        </div>

        {/* Context + memory */}
        <div className="grid gap-4 md:grid-cols-2 mb-8">
          <div className="bg-card border border-card-border rounded-lg p-5">
            <h3 className="text-xs uppercase tracking-wide text-muted-foreground font-semibold mb-3">
              Target
            </h3>
            <dl className="space-y-2 text-sm">
              <div>
                <dt className="text-xs text-muted-foreground">Stack</dt>
                <dd className="text-card-foreground">{project.stack || '—'}</dd>
              </div>
              <div>
                <dt className="text-xs text-muted-foreground">Goals</dt>
                <dd className="text-card-foreground">{project.goals || '—'}</dd>
              </div>
              <div>
                <dt className="text-xs text-muted-foreground">Repository</dt>
                <dd className="text-card-foreground">
                  {project.repoFullName || project.repoUrl || '—'}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-muted-foreground">Scan</dt>
                <dd className="text-card-foreground">
                  {project.repoContext
                    ? 'Scanned — audits use the real files'
                    : 'Not scanned yet'}
                </dd>
              </div>
            </dl>
            {(project.repoFullName || project.repoUrl) && (
              <Button
                variant="outline"
                size="sm"
                className="gap-2 mt-4"
                onClick={handleScan}
                disabled={scanProject.isPending}
                data-testid="button-scan-repository"
              >
                <RefreshCw className={`w-4 h-4 ${scanProject.isPending ? 'animate-spin' : ''}`} />
                {scanProject.isPending
                  ? 'Scanning…'
                  : project.repoContext
                    ? 'Rescan repository'
                    : 'Scan repository'}
              </Button>
            )}
          </div>

          <div className="bg-card border border-primary/30 rounded-lg p-5">
            <div className="flex items-center gap-2 mb-3">
              <Brain className="w-4 h-4 text-primary" />
              <h3 className="text-xs uppercase tracking-wide text-muted-foreground font-semibold">
                Engine memory
              </h3>
              <span className="ml-auto text-xs text-muted-foreground">
                {project.cycleCount} cycle{project.cycleCount !== 1 ? 's' : ''}
              </span>
            </div>
            <p className="text-sm text-muted-foreground leading-relaxed whitespace-pre-wrap">
              {project.memory || 'Empty — run the first cycle to start learning this project.'}
            </p>
          </div>
        </div>

        {/* Evolve */}
        <div className="bg-card border border-card-border rounded-lg p-6 mb-8">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <h3 className="text-lg font-semibold">Run evolution cycle</h3>
              <p className="text-sm text-muted-foreground">
                Audits the target, updates its memory, and proposes the next fixes, features
                and upgrades.
              </p>
            </div>
            <Button
              size="lg"
              className="gap-2 font-semibold"
              onClick={handleEvolve}
              disabled={isEvolving}
              data-testid="button-run-evolution"
            >
              <Sparkles className="w-5 h-5" />
              {isEvolving ? 'Evolving...' : `Run cycle ${project.cycleCount + 1}`}
            </Button>
          </div>

          {(isEvolving || reasoning) && (
            <div className="mt-4 bg-muted/40 border border-muted-border rounded p-4 animate-glow-pulse">
              <p className="text-xs uppercase tracking-wide text-muted-foreground font-semibold mb-2">
                Reasoning
              </p>
              <p className="text-sm text-muted-foreground leading-relaxed whitespace-pre-wrap">
                {reasoning || 'Auditing the target...'}
                {isEvolving && (
                  <span className="inline-block w-1 h-4 bg-primary ml-1 typing-cursor" />
                )}
              </p>
            </div>
          )}
        </div>

        {/* Suggestion board */}
        <div className="mb-10">
          <div className="flex items-baseline justify-between mb-4">
            <h2 className="text-xl font-semibold">Backlog</h2>
            {dismissedCount > 0 && (
              <span className="text-xs text-muted-foreground">
                {dismissedCount} dismissed
              </span>
            )}
          </div>

          {project.suggestions.length === 0 ? (
            <div className="border border-border rounded-lg p-10 text-center text-muted-foreground">
              No suggestions yet. Run the first cycle and the engine will propose where to
              start.
            </div>
          ) : (
            <div className="grid gap-6 md:grid-cols-3">
              {(Object.keys(kindMeta) as SuggestionKind[]).map((kind) => {
                const meta = kindMeta[kind];
                const Icon = meta.icon;
                const items = project.suggestions.filter((s) => s.kind === kind);
                return (
                  <div key={kind}>
                    <div className="flex items-center gap-2 mb-3">
                      <Icon className={`w-4 h-4 ${meta.accent}`} />
                      <h3 className="text-sm font-semibold uppercase tracking-wide">
                        {meta.label}
                      </h3>
                      <span className="text-xs text-muted-foreground">{items.length}</span>
                    </div>
                    <div className="space-y-3">
                      {items.length === 0 ? (
                        <p className="text-xs text-muted-foreground border border-dashed border-border rounded-lg p-4">
                          Nothing here yet.
                        </p>
                      ) : (
                        items.map((suggestion) => (
                          <SuggestionCard
                            key={suggestion.id}
                            suggestion={suggestion}
                            busy={
                              updateSuggestion.isPending || sessionFromSuggestion.isPending
                            }
                            onStatus={(status) =>
                              updateSuggestion.mutate({ id: suggestion.id, status })
                            }
                            onDraftPrompt={() => handleDraftPrompt(suggestion)}
                          />
                        ))
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Cycle history */}
        {project.evolutions.length > 0 && (
          <div>
            <h2 className="text-xl font-semibold mb-4">Cycle history</h2>
            <div className="space-y-2">
              {project.evolutions.map((evolution) => (
                <div
                  key={evolution.id}
                  className="bg-card border border-card-border rounded-lg p-4 flex gap-4"
                >
                  <span className="text-sm font-bold text-primary shrink-0">
                    #{evolution.cycleNumber}
                  </span>
                  <div className="min-w-0">
                    <p className="text-sm text-card-foreground">{evolution.summary}</p>
                    <p className="text-xs text-muted-foreground mt-1">
                      {new Date(evolution.createdAt).toLocaleString()}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

export default function ProjectPage() {
  const params = useParams();
  const projectId = params.id ? Number(params.id) : null;
  const { data: project, isLoading } = useProject(projectId);

  if (isLoading) {
    return (
      <div className="min-h-[100dvh] bg-background">
        <div className="max-w-6xl mx-auto px-6 py-12">
          <div className="animate-pulse space-y-6">
            <div className="h-10 w-64 bg-muted rounded" />
            <div className="h-32 bg-muted rounded" />
            <div className="h-48 bg-muted rounded" />
          </div>
        </div>
      </div>
    );
  }

  if (!project) {
    return (
      <div className="min-h-[100dvh] bg-background">
        <div className="max-w-5xl mx-auto px-6 py-12 text-center">
          <h2 className="text-2xl font-semibold mb-2">Project not found</h2>
          <Link href="/projects" className="text-primary hover:underline">
            Back to projects
          </Link>
        </div>
      </div>
    );
  }

  return <ProjectView project={project} />;
}

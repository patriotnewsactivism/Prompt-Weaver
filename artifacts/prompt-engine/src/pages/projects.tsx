import { useState } from 'react';
import { useLocation } from 'wouter';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import { useToast } from '@/hooks/use-toast';
import { useProjects, useCreateProject } from '@/lib/projects-api';
import { ChevronRight, GitBranch, Layers, Plus, Sparkles } from 'lucide-react';

export default function Projects() {
  const [, setLocation] = useLocation();
  const { data: projects, isLoading } = useProjects();
  const createProject = useCreateProject();
  const { toast } = useToast();

  const [dialogOpen, setDialogOpen] = useState(false);
  const [name, setName] = useState('');
  const [repoUrl, setRepoUrl] = useState('');
  const [description, setDescription] = useState('');
  const [stack, setStack] = useState('');
  const [goals, setGoals] = useState('');

  const reset = () => {
    setName('');
    setRepoUrl('');
    setDescription('');
    setStack('');
    setGoals('');
  };

  const handleCreate = () => {
    if (!name.trim() || !description.trim()) {
      toast({
        title: 'Missing fields',
        description: 'Please provide at least a name and a description.',
        variant: 'destructive',
      });
      return;
    }

    createProject.mutate(
      {
        name: name.trim(),
        description: description.trim(),
        repoUrl: repoUrl.trim() || null,
        stack: stack.trim(),
        goals: goals.trim(),
      },
      {
        onSuccess: (project) => {
          setDialogOpen(false);
          reset();
          setLocation(`/projects/${project.id}`);
        },
        onError: (err) => {
          toast({
            title: 'Failed to create project',
            description: err instanceof Error ? err.message : 'Please try again.',
            variant: 'destructive',
          });
        },
      },
    );
  };

  if (isLoading) {
    return (
      <div className="min-h-[100dvh] bg-background">
        <div className="max-w-5xl mx-auto px-6 py-12">
          <div className="animate-pulse space-y-6">
            <div className="h-12 w-72 bg-muted rounded" />
            <div className="h-32 bg-muted rounded" />
            <div className="h-32 bg-muted rounded" />
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-[100dvh] bg-background">
      <div className="max-w-5xl mx-auto px-6 py-12">
        <div className="mb-10">
          <h1 className="text-4xl font-bold tracking-tight text-foreground mb-3">
            Self-Evolving Projects
          </h1>
          <p className="text-lg text-muted-foreground max-w-2xl">
            Attach the engine to an app or repo. Each cycle audits it, keeps what it
            learned, and proposes the next fixes, features and upgrades — steadily
            finishing and raising the bar.
          </p>
        </div>

        <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
          <DialogTrigger asChild>
            <Button size="lg" className="mb-8 gap-2 font-semibold" data-testid="button-new-project">
              <Plus className="w-5 h-5" />
              New Project
            </Button>
          </DialogTrigger>
          <DialogContent data-testid="dialog-new-project">
            <DialogHeader>
              <DialogTitle>Attach a Project</DialogTitle>
              <DialogDescription>
                Describe the app or repo the engine should evolve. The more context, the
                sharper its suggestions.
              </DialogDescription>
            </DialogHeader>
            <div className="space-y-4 py-4">
              <div className="space-y-2">
                <Label htmlFor="project-name">Name</Label>
                <Input
                  id="project-name"
                  placeholder="e.g., Acme Dashboard"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  data-testid="input-project-name"
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="project-repo">Repo URL (optional)</Label>
                <Input
                  id="project-repo"
                  placeholder="https://github.com/acme/dashboard"
                  value={repoUrl}
                  onChange={(e) => setRepoUrl(e.target.value)}
                  data-testid="input-project-repo"
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="project-description">Description</Label>
                <Textarea
                  id="project-description"
                  placeholder="What does it do, who uses it, and what state is it in?"
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  rows={4}
                  data-testid="input-project-description"
                />
              </div>
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-2">
                  <Label htmlFor="project-stack">Stack (optional)</Label>
                  <Input
                    id="project-stack"
                    placeholder="React, Express, Postgres"
                    value={stack}
                    onChange={(e) => setStack(e.target.value)}
                    data-testid="input-project-stack"
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="project-goals">Goals (optional)</Label>
                  <Input
                    id="project-goals"
                    placeholder="Ship to production, grow retention"
                    value={goals}
                    onChange={(e) => setGoals(e.target.value)}
                    data-testid="input-project-goals"
                  />
                </div>
              </div>
            </div>
            <DialogFooter>
              <Button
                onClick={handleCreate}
                disabled={createProject.isPending}
                data-testid="button-submit-project"
              >
                {createProject.isPending ? 'Creating...' : 'Attach Project'}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>

        {projects && projects.length === 0 ? (
          <div className="border border-border rounded-lg p-12 text-center">
            <div className="inline-flex items-center justify-center w-16 h-16 rounded-full bg-primary/10 mb-4">
              <Layers className="w-8 h-8 text-primary" />
            </div>
            <h3 className="text-xl font-semibold mb-2">No projects attached yet</h3>
            <p className="text-muted-foreground mb-6 max-w-md mx-auto">
              Attach the app or repo you want to evolve. The engine will build up memory of
              its needs and suggest the next moves each cycle.
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            {projects?.map((project, idx) => (
              <button
                key={project.id}
                onClick={() => setLocation(`/projects/${project.id}`)}
                className="w-full text-left bg-card border border-card-border rounded-lg p-6 hover:border-primary/40 transition-all group"
                style={{ animationDelay: `${idx * 50}ms` }}
                data-testid={`card-project-${project.id}`}
              >
                <div className="flex items-start justify-between gap-4">
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 mb-2">
                      <h3 className="text-lg font-semibold text-card-foreground group-hover:text-primary transition-colors">
                        {project.name}
                      </h3>
                      {project.repoUrl && (
                        <GitBranch className="w-4 h-4 text-muted-foreground" />
                      )}
                    </div>
                    <p className="text-sm text-muted-foreground mb-3 line-clamp-2">
                      {project.description}
                    </p>
                    <div className="flex items-center gap-4 text-xs text-muted-foreground">
                      <span>
                        {project.cycleCount} cycle{project.cycleCount !== 1 ? 's' : ''}
                      </span>
                      <span>•</span>
                      <span className="flex items-center gap-1">
                        <Sparkles className="w-3.5 h-3.5" />
                        {project.openSuggestionCount} open suggestion
                        {project.openSuggestionCount !== 1 ? 's' : ''}
                      </span>
                    </div>
                  </div>
                  <ChevronRight className="w-5 h-5 text-muted-foreground group-hover:text-primary transition-colors flex-shrink-0 mt-1" />
                </div>
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

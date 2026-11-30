import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { getListSessionsQueryKey } from '@workspace/api-client-react';

const API_BASE = `${import.meta.env.BASE_URL}api`;

export type SuggestionKind = 'fix' | 'feature' | 'upgrade';
export type SuggestionStatus = 'proposed' | 'accepted' | 'dismissed' | 'done';

export interface Project {
  id: number;
  name: string;
  repoUrl: string | null;
  description: string;
  stack: string;
  goals: string;
  memory: string | null;
  cycleCount: number;
  openSuggestionCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface Evolution {
  id: number;
  projectId: number;
  cycleNumber: number;
  summary: string;
  memory: string;
  createdAt: string;
}

export interface Suggestion {
  id: number;
  projectId: number;
  evolutionId: number;
  kind: SuggestionKind;
  title: string;
  rationale: string;
  impact: 'high' | 'medium' | 'low';
  effort: 'small' | 'medium' | 'large';
  priority: number;
  status: SuggestionStatus;
  createdAt: string;
}

export interface ProjectDetail extends Project {
  evolutions: Evolution[];
  suggestions: Suggestion[];
}

export interface ProjectInput {
  name: string;
  description: string;
  repoUrl?: string | null;
  stack?: string;
  goals?: string;
}

export interface SessionResult {
  id: number;
  title: string;
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${API_BASE}${path}`, {
    ...init,
    headers: { 'Content-Type': 'application/json', ...(init?.headers || {}) },
  });
  if (!res.ok) {
    const body = (await res.json().catch(() => null)) as { error?: string } | null;
    throw new Error(body?.error || `Request failed (${res.status})`);
  }
  if (res.status === 204) return undefined as T;
  return (await res.json()) as T;
}

export const projectsQueryKey = ['projects'] as const;
export const projectQueryKey = (id: number) => ['project', id] as const;

export function useProjects() {
  return useQuery({
    queryKey: projectsQueryKey,
    queryFn: () => request<Project[]>('/projects'),
  });
}

export function useProject(id: number | null) {
  return useQuery({
    queryKey: projectQueryKey(id ?? 0),
    queryFn: () => request<ProjectDetail>(`/projects/${id}`),
    enabled: !!id,
  });
}

export function useCreateProject() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: ProjectInput) =>
      request<Project>('/projects', { method: 'POST', body: JSON.stringify(input) }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: projectsQueryKey });
    },
  });
}

export function useDeleteProject() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: number) => request<void>(`/projects/${id}`, { method: 'DELETE' }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: projectsQueryKey });
    },
  });
}

export function useUpdateSuggestion(projectId: number) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, status }: { id: number; status: SuggestionStatus }) =>
      request<Suggestion>(`/suggestions/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: projectQueryKey(projectId) });
      queryClient.invalidateQueries({ queryKey: projectsQueryKey });
    },
  });
}

export function useSessionFromSuggestion(projectId: number) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: number) =>
      request<SessionResult>(`/suggestions/${id}/session`, { method: 'POST' }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: projectQueryKey(projectId) });
      queryClient.invalidateQueries({ queryKey: projectsQueryKey });
      queryClient.invalidateQueries({ queryKey: getListSessionsQueryKey() });
    },
  });
}

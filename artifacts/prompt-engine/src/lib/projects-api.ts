import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { getListSessionsQueryKey } from '@workspace/api-client-react';

const API_BASE = `${import.meta.env.BASE_URL}api`;

export type SuggestionKind = 'fix' | 'feature' | 'upgrade';
export type SuggestionStatus = 'proposed' | 'accepted' | 'dismissed' | 'done';

export interface Project {
  id: number;
  name: string;
  repoUrl: string | null;
  repoFullName: string | null;
  repoContext: string | null;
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

export interface SuggestionRow extends Suggestion {
  projectName: string;
  repoFullName: string | null;
  repoUrl: string | null;
}

export interface ProjectInput {
  name: string;
  description: string;
  repoUrl?: string | null;
  repoFullName?: string | null;
  repoContext?: string | null;
  stack?: string;
  goals?: string;
}

export interface RepoSummary {
  fullName: string;
  name: string;
  owner: string;
  description: string | null;
  language: string | null;
  isPrivate: boolean;
  stars: number;
  defaultBranch: string;
  htmlUrl: string;
  updatedAt: string;
}

export interface RepoScan {
  fullName: string;
  repoUrl: string;
  name: string;
  description: string;
  stack: string;
  context: string;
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
export const suggestionsQueryKey = ['suggestions'] as const;

export function useSuggestions() {
  return useQuery({
    queryKey: suggestionsQueryKey,
    queryFn: () => request<SuggestionRow[]>('/suggestions'),
  });
}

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

export const repoSearchQueryKey = (query: string) => ['repo-search', query] as const;

export function useRepoSearch(query: string) {
  return useQuery({
    queryKey: repoSearchQueryKey(query),
    queryFn: () => request<RepoSummary[]>(`/repos/search?q=${encodeURIComponent(query.trim())}`),
    enabled: query.trim().length >= 2,
  });
}

export function useScanRepo() {
  return useMutation({
    mutationFn: (fullName: string) =>
      request<RepoScan>('/repos/scan', {
        method: 'POST',
        body: JSON.stringify({ fullName }),
      }),
  });
}

export function useScanProject(projectId: number) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () =>
      request<Project>(`/projects/${projectId}/scan`, { method: 'POST', body: '{}' }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: projectQueryKey(projectId) });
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

export function useUpdateSuggestion() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, status }: { id: number; status: SuggestionStatus }) =>
      request<Suggestion>(`/suggestions/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['project'] });
      queryClient.invalidateQueries({ queryKey: projectsQueryKey });
      queryClient.invalidateQueries({ queryKey: suggestionsQueryKey });
    },
  });
}

export function useSessionFromSuggestion() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: number) =>
      request<SessionResult>(`/suggestions/${id}/session`, { method: 'POST' }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['project'] });
      queryClient.invalidateQueries({ queryKey: projectsQueryKey });
      queryClient.invalidateQueries({ queryKey: suggestionsQueryKey });
      queryClient.invalidateQueries({ queryKey: getListSessionsQueryKey() });
    },
  });
}

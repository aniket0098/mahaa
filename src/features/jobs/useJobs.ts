/**
 * `useJobs` — the one place job discovery state lives.
 *
 * Fetches the published opportunity feed from `GET /opportunities`, with
 * search, type and work-mode filters, and keyset-free pagination through
 * React Query. Pull-to-refresh refetches the list.
 *
 * No application or saved endpoints exist on the backend yet, so this hook
 * deliberately does not call any — it only reads. Any screen that offers
 * "Apply" or "Save" must be honest that those actions are not yet backed
 * by a server route (see `docs/PHASE35_JOBS_INTERNSHIP_SYSTEM_REPORT.md`).
 */

import { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';

import { fetchOpportunities } from '@/api/opportunities';
import { queryKeys } from '@/api/queryKeys';
import type { Opportunity, OpportunityType, WorkMode } from '@/types/opportunity';

export interface JobFilterParams {
  type?: OpportunityType;
  workMode?: WorkMode;
  query?: string;
  page?: number;
  pageSize?: number;
}

export interface UseJobsResult {
  opportunities: readonly Opportunity[];
  total: number;
  page: number;
  pageSize: number;
  hasMore: boolean;
  isLoading: boolean;
  error: string | null;
  refetch: () => void;
}

export function useJobs(initialParams: JobFilterParams = {}): UseJobsResult {
  const page = initialParams.page ?? 1;
  const pageSize = initialParams.pageSize ?? 20;

  const query = useQuery({
    queryKey: queryKeys.opportunities(initialParams as Record<string, unknown>),
    queryFn: () =>
      fetchOpportunities({
        type: initialParams.type,
        workMode: initialParams.workMode,
        query: initialParams.query,
        page,
        pageSize,
      }),
    staleTime: 30_000,
  });

  const opportunities = useMemo(
    () => query.data?.items ?? [],
    [query.data],
  );

  const total = query.data?.total ?? 0;
  const hasMore = (page - 1) * pageSize < total;

  return {
    opportunities,
    total,
    page,
    pageSize,
    hasMore,
    isLoading: query.isPending,
    error: query.error instanceof Error ? query.error.message : null,
    refetch: () => void query.refetch(),
  };
}
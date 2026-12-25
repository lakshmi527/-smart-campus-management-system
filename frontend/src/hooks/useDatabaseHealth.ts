import { useQuery } from '@tanstack/react-query';
import { fetchDatabaseHealth } from '@/services/healthService';

export function useDatabaseHealth() {
  return useQuery({
    queryKey: ['api-health-database'],
    queryFn: fetchDatabaseHealth,
    retry: 1,
    refetchOnWindowFocus: false,
    staleTime: 15_000,
  });
}

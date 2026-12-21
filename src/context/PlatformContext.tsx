'use client';
import { useApi } from '@/hooks/useApi';
import { platformService } from '@/services/platform.service';
import { useAuth } from './AuthContext';

export function usePlatform() {
  const { role } = useAuth();
  return useApi(role === 'platform' ? 'platform' : null, platformService.overview);
}

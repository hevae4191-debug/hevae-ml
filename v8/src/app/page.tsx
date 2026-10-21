import { FoundationStatusPage } from '@/features/foundation-status/foundation-status-page';
import { serverEnv } from '@/server/config/env';

export default function HomePage() {
  return <FoundationStatusPage environment={serverEnv.NODE_ENV} />;
}

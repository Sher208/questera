import { initialize } from './observability';
import { captureRouterTransitionStart } from '@sentry/nextjs';
initialize();
export const onRouterTransitionStart = captureRouterTransitionStart;

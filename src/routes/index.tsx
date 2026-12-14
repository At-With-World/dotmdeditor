import { createFileRoute, redirect } from '@tanstack/react-router';
import { getSessionFn } from '../server/document.functions';

export const Route = createFileRoute('/')({
  beforeLoad: async () => {
    const session = await getSessionFn();
    if (session) {
      throw redirect({ to: '/editor' });
    }
    throw redirect({ to: '/login' });
  },
  component: () => null,
});

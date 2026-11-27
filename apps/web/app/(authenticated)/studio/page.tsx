import { auth } from '@clerk/nextjs/server';
import { redirect } from 'next/navigation';
import { clerkConfigured } from '../../../auth-config';
import { loadStudio, saveStudio } from './actions';
import { Studio } from './studio';
import '@xyflow/react/style.css';
import './studio.css';

export default async function StudioPage() {
  if (!clerkConfigured) redirect('/sign-in');
  const session = await auth();
  if (!session.isAuthenticated) return session.redirectToSignIn();

  return <Studio {...await loadStudio()} save={saveStudio} mapsKey={process.env.GOOGLE_MAPS_BROWSER_KEY?.trim()} />;
}

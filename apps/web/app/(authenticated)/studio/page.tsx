import { auth } from '@clerk/nextjs/server';
import { redirect } from 'next/navigation';
import { clerkConfigured } from '../../../auth-config';
import { loadStudio, saveStudio } from './actions';
import { Studio } from './studio';
import './studio.css';

export default async function StudioPage() {
  if (!clerkConfigured) redirect('/sign-in');
  const session = await auth();
  if (!session.isAuthenticated) return session.redirectToSignIn();

  return <Studio {...await loadStudio()} save={saveStudio} mapConfig={{
    apiKey: process.env.GOOGLE_MAPS_BROWSER_KEY?.trim(), mapId: process.env.GOOGLE_MAPS_MAP_ID?.trim(),
  }} />;
}

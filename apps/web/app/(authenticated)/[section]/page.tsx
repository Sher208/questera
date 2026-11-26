import { auth } from '@clerk/nextjs/server';
import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { clerkConfigured } from '../../../auth-config';
import { TravelFeature } from '../../travel-feature';
import { sections } from '../sections';

export default async function SectionPage({ params }: { params: Promise<{ section: string }> }) {
  const { section } = await params;
  const destination = sections.find(({ slug }) => slug === section);
  if (!destination) notFound();
  if (!clerkConfigured) redirect('/sign-in');
  const session = await auth();
  if (!session.isAuthenticated) return session.redirectToSignIn();

  return (
    <>
      <header className="page-heading"><h1>{destination.name}</h1></header>
      {section === 'explore' ? (
        <TravelFeature title="Explore your city">
          <p>Public hunts will appear here when sessions open. You can create an adventure in Studio today.</p>
          <Link className="button" href="/studio">Open Studio <span aria-hidden="true">→</span></Link>
        </TravelFeature>
      ) : (
        <section className="panel empty-panel">
          <span className="empty-icon">
            <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" className="size-6">
              <path d={destination.icon} />
            </svg>
          </span>
          <h2>{section === 'my-hunts' ? 'No hunts yet' : 'No rankings yet'}</h2>
          <p>{destination.description}</p>
          <Link className="button-secondary mt-2" href="/explore">Explore Questera</Link>
        </section>
      )}
    </>
  );
}

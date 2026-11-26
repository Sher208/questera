import Image from 'next/image';
import type { ReactNode } from 'react';

export function DestinationPhoto() {
  return (
    <figure className="destination-photo">
      <Image
        src="/studio/cubbon-park.webp"
        alt="Illustration of the red library building in Bengaluru’s Cubbon Park"
        fill
        sizes="(max-width: 767px) 100vw, 600px"
        preload
      />
      <figcaption>Bengaluru, India</figcaption>
    </figure>
  );
}

export function TravelFeature({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="travel-feature">
      <div className="travel-feature-copy">
        <h2>{title}</h2>
        {children}
      </div>
      <DestinationPhoto />
    </section>
  );
}

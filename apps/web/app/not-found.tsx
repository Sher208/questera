import { Brand } from './brand';
import { MissingPage } from './missing-page';

export default function NotFound() {
  return (
    <>
      <header className="site-header"><div className="shell public-header"><Brand /></div></header>
      <main className="shell py-12 md:py-16">
        <MissingPage />
      </main>
    </>
  );
}

import { UserButton } from '@clerk/nextjs';
import Link from 'next/link';

export function AccountMenu() {
  return (
    <div className="header-account">
      <UserButton
        userProfileMode="navigation"
        userProfileUrl="/profile"
        appearance={{ elements: {
          userButtonTrigger: { width: '2.75rem', height: '2.75rem', justifyContent: 'center' },
          userButtonAvatarBox: { width: '2rem', height: '2rem' },
        } }}
      />
      <Link href="/profile" className="header-account-label hover:text-accent hover:underline">Account</Link>
    </div>
  );
}

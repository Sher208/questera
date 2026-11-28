'use client';

import { useClerk, useUser } from '@clerk/nextjs';
import { Gamepad2, LogOut, Settings2, UserRound } from 'lucide-react';
import Image from 'next/image';
import Link from 'next/link';
import { useRef, useState } from 'react';

export function AccountMenu() {
  const { user } = useUser();
  const clerk = useClerk();
  const popover = useRef<HTMLDivElement>(null);
  const [signingOut, setSigningOut] = useState(false);
  const [signOutFailed, setSignOutFailed] = useState(false);

  if (!user) return null;

  function closeMenu() {
    popover.current?.hidePopover();
  }

  async function signOut() {
    const sessionId = clerk.session?.id;
    if (!sessionId || signingOut) return;
    setSigningOut(true);
    setSignOutFailed(false);
    try {
      await clerk.signOut({ sessionId, redirectUrl: '/sign-in' });
    } catch {
      setSignOutFailed(true);
    } finally {
      setSigningOut(false);
    }
  }

  return (
    <div className="header-account">
      <button type="button" className="icon-button" aria-label="Account options" popoverTarget="account-popover">
        {user.hasImage ? (
          <Image src={user.imageUrl} width={32} height={32} alt="" unoptimized referrerPolicy="no-referrer" className="rounded-full" />
        ) : <span className="grid size-8 place-items-center rounded-full bg-tint text-accent"><UserRound aria-hidden="true" /></span>}
      </button>
      <div id="account-popover" ref={popover} popover="auto" className="account-popover">
        <div className="border-b border-line px-3 pt-2 pb-3 wrap-anywhere">
          <p className="text-sm font-semibold">{user.fullName || 'Questera member'}</p>
          {user.primaryEmailAddress && <p className="mt-0.5 text-sm text-muted">{user.primaryEmailAddress.emailAddress}</p>}
        </div>
        <nav aria-label="Account and workspaces" className="py-1">
          <Link className="account-option" href="/explore" onNavigate={closeMenu}><Gamepad2 aria-hidden="true" />Player workspace</Link>
          <Link className="account-option" href="/gamemaster" onNavigate={closeMenu}><Settings2 aria-hidden="true" />Gamemaster workspace</Link>
          <Link className="account-option" href="/profile" onNavigate={closeMenu}><UserRound aria-hidden="true" />Manage account</Link>
        </nav>
        <div className="border-t border-line pt-1">
          <button type="button" className="account-option text-danger disabled:opacity-55" disabled={signingOut} onClick={() => void signOut()}>
            <LogOut aria-hidden="true" />{signingOut ? 'Signing out…' : 'Sign out'}
          </button>
          {signOutFailed && <p role="alert" className="px-3 pb-2 text-sm text-danger">Could not sign out. Please try again.</p>}
        </div>
      </div>
    </div>
  );
}

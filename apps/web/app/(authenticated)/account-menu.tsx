'use client';

import { UserButton } from '@clerk/nextjs';
import { Gamepad2, Settings2, UserRound } from 'lucide-react';

export function AccountMenu() {
  return (
    <div className="header-account">
      <UserButton
        appearance={{ elements: {
          userButtonTrigger: { width: '2.75rem', height: '2.75rem', justifyContent: 'center' },
          userButtonAvatarBox: { width: '2rem', height: '2rem' },
        } }}
      >
        <UserButton.MenuItems>
          <UserButton.Link label="Player workspace" labelIcon={<Gamepad2 aria-hidden="true" />} href="/explore" />
          <UserButton.Link label="Gamemaster workspace" labelIcon={<Settings2 aria-hidden="true" />} href="/gamemaster" />
          <UserButton.Link label="Account" labelIcon={<UserRound aria-hidden="true" />} href="/profile" />
        </UserButton.MenuItems>
      </UserButton>
    </div>
  );
}

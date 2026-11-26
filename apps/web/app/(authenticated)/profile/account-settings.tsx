'use client';

import { useSession, useUser } from '@clerk/nextjs';
import type { SessionWithActivitiesResource, UserResource } from '@clerk/nextjs/types';
import Image from 'next/image';
import { useEffect, useState, type FormEvent, type ReactNode } from 'react';

export function AccountSettings({ children }: { children: ReactNode }) {
  const { isLoaded, user } = useUser();

  if (!isLoaded) return <p className="panel text-muted" role="status">Loading account…</p>;
  if (!user) return <p className="panel text-muted" role="status">Sign in to view your account.</p>;

  const email = user.primaryEmailAddress;
  return (
    <div className="grid items-start gap-6 lg:grid-cols-[17rem_minmax(0,1fr)]">
      <aside className="panel grid gap-5">
        <div className="grid gap-3">
          <Image src={user.imageUrl} width={56} height={56} alt="" unoptimized referrerPolicy="no-referrer" className="rounded-full" />
          <div className="min-w-0 [overflow-wrap:anywhere]">
            <h2 className="text-xl font-semibold tracking-tight">{user.fullName || 'Questera member'}</h2>
            {email && <p className="mt-1 text-sm text-muted">{email.emailAddress}</p>}
          </div>
        </div>
        <div className="border-t border-line pt-4">{children}</div>
      </aside>

      <div className="grid min-w-0 gap-6">
        <PersonalDetails key={user.id} user={user} />
        <section className="panel">
          <h2 className="text-xl font-semibold tracking-tight">Sign-in &amp; security</h2>
          <dl className="mt-5 grid gap-4 text-sm">
            <div className="grid gap-1">
              <dt className="font-semibold">Email addresses</dt>
              <dd className="text-muted">
                {user.emailAddresses.length ? (
                  <ul className="grid gap-1">
                    {user.emailAddresses.map((address) => (
                      <li key={address.id} className="flex flex-wrap gap-x-2 [overflow-wrap:anywhere]">
                        <span>{address.emailAddress}</span>
                        {address.id === user.primaryEmailAddressId && <span className="text-ink">Primary</span>}
                        {address.verification?.status === 'verified' && <span className="text-emerald-800">Verified</span>}
                      </li>
                    ))}
                  </ul>
                ) : 'No email address on file'}
              </dd>
            </div>
            {user.externalAccounts.length > 0 && (
              <div className="grid gap-1">
                <dt className="font-semibold">Connected accounts</dt>
                <dd className="text-muted">
                  <ul className="grid gap-1">
                    {user.externalAccounts.map((account) => (
                      <li key={account.id}>
                        <span className="capitalize">{account.provider.replace(/^oauth_/, '').replaceAll('_', ' ')}</span>
                        {account.emailAddress && <span className="ml-2 [overflow-wrap:anywhere]">{account.emailAddress}</span>}
                      </li>
                    ))}
                  </ul>
                </dd>
              </div>
            )}
          </dl>
          <Devices key={user.id} user={user} />
        </section>
      </div>
    </div>
  );
}

function PersonalDetails({ user }: { user: UserResource }) {
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState('');
  const [failed, setFailed] = useState(false);

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving) return;
    const fields = new FormData(event.currentTarget);
    const firstName = String(fields.get('firstName') ?? '').trim();
    const lastName = String(fields.get('lastName') ?? '').trim();
    if (!firstName || !lastName) {
      setFailed(true);
      setFeedback('Enter your first and last name.');
      return;
    }
    setSaving(true);
    setFeedback('');
    setFailed(false);
    try {
      await user.update({ firstName, lastName });
      setEditing(false);
      setFeedback('Name updated.');
    } catch {
      setFailed(true);
      setFeedback('Your name could not be updated. Please try again.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <section className="panel">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-xl font-semibold tracking-tight">Personal details</h2>
        {!editing && <button type="button" className="button-secondary" onClick={() => {
          setFeedback('');
          setEditing(true);
        }}>Edit name</button>}
      </header>
      {editing ? (
        <form className="mt-5" onSubmit={save}>
          <fieldset disabled={saving} className="grid gap-4 sm:grid-cols-2">
            <label className="grid gap-1.5 text-sm font-semibold">First name
              <input name="firstName" autoComplete="given-name" defaultValue={user.firstName ?? ''} maxLength={64} required className="min-h-11 min-w-0 rounded-xl border border-line px-3 text-base font-normal" />
            </label>
            <label className="grid gap-1.5 text-sm font-semibold">Last name
              <input name="lastName" autoComplete="family-name" defaultValue={user.lastName ?? ''} maxLength={64} required className="min-h-11 min-w-0 rounded-xl border border-line px-3 text-base font-normal" />
            </label>
          </fieldset>
          <div className="mt-5 flex flex-wrap gap-2">
            <button type="submit" className="button" disabled={saving}>{saving ? 'Saving…' : 'Save name'}</button>
            <button type="button" className="button-secondary" disabled={saving} onClick={() => {
              setEditing(false);
              setFeedback('');
            }}>Cancel</button>
          </div>
        </form>
      ) : (
        <dl className="mt-5 grid gap-4 text-sm sm:grid-cols-2">
          <div><dt className="font-semibold">First name</dt><dd className="mt-1 text-muted [overflow-wrap:anywhere]">{user.firstName || '—'}</dd></div>
          <div><dt className="font-semibold">Last name</dt><dd className="mt-1 text-muted [overflow-wrap:anywhere]">{user.lastName || '—'}</dd></div>
        </dl>
      )}
      {feedback && <p role={failed ? 'alert' : 'status'} className={`mt-4 text-sm ${failed ? 'text-accent' : 'text-muted'}`}>{feedback}</p>}
    </section>
  );
}

function Devices({ user }: { user: UserResource }) {
  const { session } = useSession();
  const [devices, setDevices] = useState<SessionWithActivitiesResource[]>();
  const [loadFailed, setLoadFailed] = useState(false);
  const [pending, setPending] = useState('');
  const [feedback, setFeedback] = useState('');

  useEffect(() => {
    let ignore = false;
    user.getSessions().then((list) => {
      if (!ignore) setDevices(list.filter(({ status }) => status === 'active'));
    }).catch(() => {
      if (!ignore) setLoadFailed(true);
    });
    return () => { ignore = true; };
  }, [user]);

  async function endSession(device: SessionWithActivitiesResource) {
    if (pending || device.id === session?.id || !window.confirm('Sign out of this device?')) return;
    setPending(device.id);
    setFeedback('');
    try {
      await device.revoke();
      setDevices((current) => current?.filter(({ id }) => id !== device.id));
    } catch {
      setFeedback('This device could not be signed out. Please try again.');
    } finally {
      setPending('');
    }
  }

  return (
    <div className="mt-6 border-t border-line pt-5">
      <h3 className="text-sm font-semibold">Active devices</h3>
      {loadFailed ? <p role="status" className="mt-2 text-sm text-muted">Devices are temporarily unavailable.</p>
        : !devices ? <p role="status" className="mt-2 text-sm text-muted">Loading devices…</p>
        : !devices.length ? <p className="mt-2 text-sm text-muted">No active devices found.</p>
        : (
          <ul className="mt-2 divide-y divide-line">
            {devices.map((device) => {
              const current = device.id === session?.id;
              const name = [device.latestActivity.browserName, device.latestActivity.deviceType].filter(Boolean).join(' · ') || 'Signed-in device';
              return (
                <li key={device.id} className="flex flex-wrap items-center justify-between gap-2 py-3 text-sm">
                  <span className="min-w-0 text-muted [overflow-wrap:anywhere]">{name}</span>
                  {current ? <span className="font-semibold text-ink">This device</span> : (
                    <button type="button" className="button-secondary" disabled={!session || Boolean(pending)} onClick={() => void endSession(device)}>
                      {pending === device.id ? 'Signing out…' : 'Sign out device'}
                    </button>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      {feedback && <p role="alert" className="mt-2 text-sm text-accent">{feedback}</p>}
    </div>
  );
}

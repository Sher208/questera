'use client';

import { Search, SlidersHorizontal } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import type { Participation } from '@questera/contracts';

type DiscoveryItem = {
  id: string;
  title: string;
  city: string;
  format: Participation;
  card: ReactNode;
};

export function Discovery({ items }: { items: DiscoveryItem[] }) {
  const [query, setQuery] = useState('');
  const [format, setFormat] = useState('ALL');
  const search = query.trim().toLocaleLowerCase();
  const visible = items.filter(item =>
    `${item.title} ${item.city}`.toLocaleLowerCase().includes(search)
    && (format === 'ALL' || item.format === format));

  function clearFilters() {
    setQuery('');
    setFormat('ALL');
  }

  return (
    <div className="grid gap-4">
      <div className="discovery-tools">
        <label className="search-field">
          <Search aria-hidden="true" />
          <span className="sr-only">Search loaded hunts by name or city</span>
          <input value={query} onChange={event => setQuery(event.target.value)}
            placeholder="Search hunts or cities" type="search" />
        </label>
        <label className="format-filter">
          <SlidersHorizontal aria-hidden="true" />
          <span className="sr-only">Play format</span>
          <select className="form-field" value={format} onChange={event => setFormat(event.target.value)}>
            <option value="ALL">All formats</option>
            <option value="SOLO">Solo hunts</option>
            <option value="TEAM">Team hunts</option>
          </select>
        </label>
      </div>
      <p className="text-sm text-muted" role="status">{visible.length} of {items.length} hunts on this page</p>
      {visible.length ? (
        <ul className="hunt-grid">
          {visible.map(item => <li key={item.id} className="min-w-0">{item.card}</li>)}
        </ul>
      ) : (
        <div className="empty-state">
          <div className="empty-state-copy">
            <h3>No matching hunts</h3>
            <p>Try another name, city or play format.</p>
          </div>
          <button className="button-secondary" type="button" onClick={clearFilters}>Clear filters</button>
        </div>
      )}
    </div>
  );
}

import { useState } from 'react';
import { Stars } from '../components/Stars';
import { EmptyState, Meter, PageHeader, Panel, Select, Stat } from '../components/ui';
import { PERSONA_IDS, PERSONAS } from '../engine/npc';
import type { PersonaId, ReviewReason } from '../engine/types';
import { useGame } from '../store/gameStore';

const REASONS: Record<ReviewReason, string> = {
  purchase: 'Bought a device',
  defect: 'Returned a faulty unit',
  price: 'Left over price',
  quality: 'Left unimpressed',
  no_category: 'Wanted another device class',
  sold_out: 'Found it sold out',
  empty_store: 'Found nothing on display',
  queue: 'Gave up queueing',
};

export const ReviewsView = () => {
  const reviews = useGame((s) => s.reviews);
  const reputation = useGame((s) => s.reputation);
  const [persona, setPersona] = useState<PersonaId | 'all'>('all');
  const [reason, setReason] = useState<ReviewReason | 'all'>('all');
  const list = reviews.filter((r) => (persona === 'all' || r.persona === persona) && (reason === 'all' || r.reason === reason));
  const average = reviews.length > 0 ? reviews.reduce((t, r) => t + r.rating, 0) / reviews.length : null;
  const reasons = (Object.keys(REASONS) as ReviewReason[]).map((id) => ({ id, count: reviews.filter((r) => r.reason === id).length })).filter((r) => r.count > 0).sort((a, b) => b.count - a.count);

  return (
    <>
      <PageHeader title="Reviews" note="What shoppers say after a visit. Happy buyers raise your reputation, and faulty units hurt it most." />
      {reviews.length === 0 ? (
        <EmptyState title="No reviews yet">Open the storefront and let a few shoppers through.</EmptyState>
      ) : (
        <div className="grid gap-4 lg:grid-cols-[330px_minmax(0,1fr)] lg:gap-5">
          <Panel className="self-start p-5">
            <dl className="grid grid-cols-2 gap-4">
              <Stat label="Average rating" value={average === null ? 'None yet' : `${average.toFixed(1)} of 5`} />
              <Stat label="Reputation" value={Math.round(reputation)} />
            </dl>
            <h2 className="mb-2.5 mt-5 text-[16px]">How visits ended</h2>
            <div className="grid gap-2.5">
              {reasons.map((r) => (
                <Meter key={r.id} label={REASONS[r.id]} value={r.count} max={reviews.length} display={r.count} tone={r.id === 'purchase' ? 'good' : 'neutral'} />
              ))}
            </div>
          </Panel>
          <div className="min-w-0">
            <div className="mb-3 grid grid-cols-2 gap-2.5">
              <Select aria-label="Shopper type" value={persona} onChange={(e) => setPersona(e.target.value as PersonaId | 'all')}>
                <option value="all">Every shopper</option>
                {PERSONA_IDS.map((p) => (
                  <option key={p} value={p}>
                    {PERSONAS[p].label}
                  </option>
                ))}
              </Select>
              <Select aria-label="Reason" value={reason} onChange={(e) => setReason(e.target.value as ReviewReason | 'all')}>
                <option value="all">Every reason</option>
                {reasons.map((r) => (
                  <option key={r.id} value={r.id}>
                    {REASONS[r.id]}
                  </option>
                ))}
              </Select>
            </div>
            {list.length === 0 ? (
              <EmptyState title="Nothing matches these filters" />
            ) : (
              <Panel>
                <ul className="divide-y divide-line">
                  {list.slice(0, 80).map((r) => (
                    <li key={r.id} className="px-5 py-3.5">
                      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
                        <p className="font-semibold">
                          {PERSONAS[r.persona].label}
                          {r.deviceName && <span className="font-normal text-ink-2"> on {r.deviceName}</span>}
                        </p>
                        <span className="flex items-center gap-3">
                          <span className="text-[13px] text-ink-3">Day {r.day}</span>
                          <Stars rating={r.rating} />
                        </span>
                      </div>
                      <p className="mt-0.5 text-ink-2">{r.text}</p>
                    </li>
                  ))}
                </ul>
              </Panel>
            )}
          </div>
        </div>
      )}
    </>
  );
};

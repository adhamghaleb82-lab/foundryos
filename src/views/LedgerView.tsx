import { useState } from 'react';
import { EmptyState, PageHeader, Panel, Segmented } from '../components/ui';
import { formatClock } from '../engine/money';
import type { LedgerKind } from '../engine/types';
import { cx } from '../lib/cx';
import { useMoney } from '../lib/hooks';
import { useGame } from '../store/gameStore';

type Filter = 'all' | 'in' | 'out';
const KIND: Record<LedgerKind, string> = { sale: 'Sale', manufacture: 'Manufacturing', rnd: 'R&D', os: 'Software', store: 'Shop', rent: 'Running costs', refund: 'Refund', loan: 'Loan', salvage: 'Clearance' };

export const LedgerView = () => {
  const ledger = useGame((s) => s.ledger);
  const history = useGame((s) => s.history);
  const money = useMoney();
  const [tab, setTab] = useState<'entries' | 'days'>('entries');
  const [filter, setFilter] = useState<Filter>('all');
  const list = ledger.filter((l) => filter === 'all' || (filter === 'in' ? l.amount >= 0 : l.amount < 0));
  return (
    <>
      <PageHeader title="Ledger" note="Every amount in and out, newest first." />
      <div className="mb-4 grid gap-2.5 sm:grid-cols-[260px_300px]">
        <Segmented label="Ledger view" value={tab} onChange={setTab} options={[{ value: 'entries', label: 'Entries' }, { value: 'days', label: 'Daily results' }]} />
        {tab === 'entries' && <Segmented<Filter> label="Direction" value={filter} onChange={setFilter} options={[{ value: 'all', label: 'All' }, { value: 'in', label: 'Money in' }, { value: 'out', label: 'Money out' }]} />}
      </div>
      {tab === 'entries' ? (
        list.length === 0 ? (
          <EmptyState title="No entries yet">Sales, builds and rent are recorded here as they happen.</EmptyState>
        ) : (
          <Panel>
            <ul className="divide-y divide-line">
              {list.map((l) => (
                <li key={l.id} className="flex items-center gap-4 px-5 py-3">
                  <div className="min-w-0 flex-1">
                    <p className="font-semibold">{l.label}</p>
                    <p className="text-[13px] text-ink-3">
                      {KIND[l.kind]}, day {l.day} at {formatClock(l.minute)}
                    </p>
                  </div>
                  <span className={cx('whitespace-nowrap font-semibold', l.amount >= 0 ? 'text-good' : 'text-ink')}>
                    {l.amount >= 0 ? '+' : '−'}
                    {money.format(Math.abs(l.amount))}
                  </span>
                </li>
              ))}
            </ul>
          </Panel>
        )
      ) : history.length === 0 ? (
        <EmptyState title="The first day is still running">Results appear here each evening.</EmptyState>
      ) : (
        <Panel className="overflow-x-auto">
          <table className="w-full min-w-[560px] text-right">
            <thead className="text-[13px] text-ink-3">
              <tr>
                {['Day', 'Visitors', 'Sold', 'Money in', 'Money out', 'Closing cash'].map((h) => (
                  <th key={h} scope="col" className="px-4 py-3 font-semibold first:pl-5 first:text-left last:pr-5">
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-line border-t border-line">
              {[...history].reverse().map((d) => (
                <tr key={d.day}>
                  <th scope="row" className="px-4 py-2.5 pl-5 text-left font-semibold">
                    {d.day}
                  </th>
                  <td className="px-4">{d.visitors}</td>
                  <td className="px-4">{d.units}</td>
                  <td className="px-4">{money.format(d.revenue)}</td>
                  <td className="px-4">{money.format(d.spending)}</td>
                  <td className="px-4 pr-5 font-semibold">{money.format(d.closingCash)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Panel>
      )}
    </>
  );
};

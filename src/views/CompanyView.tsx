import { ArrowRight, ChevronRight } from 'lucide-react';
import { RevenueChart } from '../components/RevenueChart';
import { Badge, Button, EmptyState, Meter, PageHeader, Panel, Stat } from '../components/ui';
import { getNextSteps, type NextStep } from '../engine/advice';
import { calculateBurn, inventoryValue, levelProgress, levelSpec, summarisePortfolio } from '../engine/economy';
import { formatClock } from '../engine/money';
import { useMoney } from '../lib/hooks';
import { openOnBench, selectPortfolio } from '../store/actions';
import { changeBench } from '../store/bench';
import { run, useGame } from '../store/gameStore';
import { go } from '../store/uiStore';

const follow = (step: NextStep, portfolioOf: (id: string) => string | undefined): void => {
  if (step.deviceId && step.target === 'bench') changeBench((s) => openOnBench(s, step.deviceId as string));
  if (step.deviceId && step.target === 'portfolios') {
    const id = portfolioOf(step.deviceId);
    if (id) run((s) => selectPortfolio(s, id));
  }
  go(step.target);
};

export const CompanyView = () => {
  const state = useGame((s) => s);
  const money = useMoney();
  const steps = getNextSteps(state);
  const burn = calculateBurn(state);
  const progress = levelProgress(state);
  const sales = state.ledger.filter((l) => l.kind === 'sale').slice(0, 6);
  const top = state.portfolios
    .filter((p) => !p.archived)
    .map((p) => summarisePortfolio(p, state.devices))
    .sort((a, b) => b.revenue - a.revenue)[0];
  const today = { day: state.clock.day, closingCash: state.cash, ...state.today };

  return (
    <>
      <PageHeader title={state.companyName} note={`Day ${state.clock.day}. Level ${state.level}, ${levelSpec(state.level).title}.`} />
      <div className="grid gap-4 lg:grid-cols-12 lg:gap-5">
        {steps.length > 0 && (
          <Panel className="lg:col-span-7">
            <h2 className="px-5 pt-4 text-[18px]">What to do next</h2>
            <ul className="mt-2 divide-y divide-line">
              {steps.map((step, i) => (
                <li key={step.id} className="flex flex-wrap items-center gap-x-4 gap-y-2.5 px-5 py-3.5">
                  <div className="min-w-[200px] flex-1">
                    <p className="font-semibold">{step.title}</p>
                    <p className="text-[14px] text-ink-2">{step.detail}</p>
                  </div>
                  <Button small tone={i === 0 ? 'primary' : 'default'} onClick={() => follow(step, (id) => state.devices.find((d) => d.id === id)?.portfolioId)}>
                    {step.action} <ArrowRight size={15} aria-hidden />
                  </Button>
                </li>
              ))}
            </ul>
          </Panel>
        )}
        <Panel className={steps.length > 0 ? 'p-5 lg:col-span-5' : 'p-5 lg:col-span-12'}>
          <h2 className="text-[18px]">Finances</h2>
          <dl className="mt-3 grid grid-cols-2 gap-x-6 gap-y-4">
            <Stat label="Cash" value={money.format(state.cash)} tone={state.cash < 0 ? 'bad' : undefined} />
            <Stat label="Inventory value" value={money.format(inventoryValue(state))} note="At build cost" />
            <Stat label="Daily costs" value={money.format(burn.daily)} note={burn.loan > 0 ? 'Rent, upkeep and loan' : 'Rent and upkeep'} />
            <Stat label="Monthly costs" value={money.format(burn.monthly)} note="30 days" />
          </dl>
          {state.loanBalance > 0 && <p className="mt-3 text-[14px] text-ink-2">Loan outstanding: {money.format(state.loanBalance)}</p>}
        </Panel>

        <Panel className="p-5 lg:col-span-7">
          <h2 className="mb-1 text-[18px]">Money in per day</h2>
          <RevenueChart history={state.history} today={today} money={money} />
        </Panel>

        <Panel className="p-5 lg:col-span-5">
          <h2 className="text-[18px]">Growth</h2>
          <div className="mt-3 grid gap-4">
            <Meter label="Brand reputation" value={state.reputation} tone={state.reputation >= 55 ? 'good' : state.reputation >= 30 ? 'accent' : 'bad'} />
            {progress.next ? (
              <>
                <Meter label={`Sales toward level ${progress.next.level}, ${progress.next.title}`} value={progress.share * 100} display={`${money.compact(state.lifetimeRevenue)} of ${money.compact(progress.next.revenue)}`} />
                <div>
                  <p className="text-[14px] text-ink-2">
                    {progress.missing === 'reputation' ? `Sales target met. Reach a reputation of ${progress.next.reputation} to level up.` : progress.next.reputation > 0 ? `Also needs a reputation of ${progress.next.reputation}.` : 'Every sale counts.'}
                  </p>
                  <p className="mb-2 mt-3 text-[14px] font-semibold">Unlocks at level {progress.next.level}</p>
                  <ul className="flex flex-wrap gap-1.5">
                    {progress.next.unlocks.map((u) => (
                      <li key={u}>
                        <Badge>{u}</Badge>
                      </li>
                    ))}
                  </ul>
                </div>
              </>
            ) : (
              <p className="text-ink-2">You have reached the top level.</p>
            )}
          </div>
        </Panel>

        <Panel className="lg:col-span-7">
          <div className="flex items-center justify-between px-5 pt-4">
            <h2 className="text-[18px]">Recent sales</h2>
            <Button small tone="quiet" onClick={() => go('ledger')}>
              Open ledger
            </Button>
          </div>
          {sales.length === 0 ? (
            <div className="p-5 pt-3">
              <EmptyState title="No sales yet">Put a stocked device on display and shoppers will start buying.</EmptyState>
            </div>
          ) : (
            <ul className="mt-1 divide-y divide-line px-5 pb-2">
              {sales.map((l) => (
                <li key={l.id} className="flex items-baseline gap-4 py-2.5">
                  <span className="min-w-0 flex-1">{l.label}</span>
                  <span className="whitespace-nowrap text-[13px] text-ink-3">
                    Day {l.day}, {formatClock(l.minute)}
                  </span>
                  <span className="w-24 text-right font-semibold">{money.format(l.amount)}</span>
                </li>
              ))}
            </ul>
          )}
        </Panel>

        <Panel className="p-5 lg:col-span-5">
          <h2 className="text-[18px]">Top portfolio</h2>
          {top && (
            <>
              <button
                type="button"
                className="mt-2 flex w-full items-center justify-between gap-3 rounded-[9px] py-1 text-left"
                onClick={() => {
                  run((s) => selectPortfolio(s, top.portfolio.id));
                  go('portfolios');
                }}
              >
                <span>
                  <span className="block font-semibold">{top.portfolio.name}</span>
                  <span className="block text-[14px] text-ink-2">{top.portfolio.tagline || `${top.active} in catalog`}</span>
                </span>
                <ChevronRight size={18} className="shrink-0 text-ink-3" aria-hidden />
              </button>
              <dl className="mt-3 grid grid-cols-3 gap-4">
                <Stat label="Revenue" value={money.compact(top.revenue)} />
                <Stat label="In stock" value={top.stock} />
                <Stat label="Rating" value={top.rating === null ? 'None yet' : top.rating.toFixed(1)} />
              </dl>
            </>
          )}
        </Panel>
      </div>
    </>
  );
};

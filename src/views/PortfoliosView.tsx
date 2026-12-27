import { Archive, ArchiveRestore, Copy, Factory, Pencil, Plus, SlidersHorizontal, Star, Trash2, Wrench } from 'lucide-react';
import { useState } from 'react';
import { DeviceThumb } from '../components/art';
import { BuildUnitsSheet } from '../components/BuildUnits';
import { Badge, Button, Confirm, EmptyState, Field, Notice, PageHeader, Panel, PriceInput, Select, Sheet, Stat } from '../components/ui';
import { CATEGORIES } from '../engine/categories';
import { averageRating, statsForBuild } from '../engine/devices';
import { SALVAGE_RATE, summarisePortfolio } from '../engine/economy';
import { fromDisplay, toDisplay } from '../engine/money';
import { osThemeColor } from '../engine/os';
import { devicesOnDisplay } from '../engine/storefront';
import type { Device, DeviceStatus, Portfolio } from '../engine/types';
import { cx } from '../lib/cx';
import { useMoney } from '../lib/hooks';
import { archivePortfolio, cloneToBench, createPortfolio, deleteDraft, discontinueDevice, moveDevice, newBench, openOnBench, renamePortfolio, restorePortfolio, reviveDevice, selectPortfolio, setPrice, togglePortfolioFeatured } from '../store/actions';
import { changeBench } from '../store/bench';
import { run, useGame } from '../store/gameStore';
import { go } from '../store/uiStore';

const PortfolioForm = ({ portfolio, onClose }: { portfolio: Portfolio | null; onClose: () => void }) => {
  const [name, setName] = useState(portfolio?.name ?? '');
  const [tagline, setTagline] = useState(portfolio?.tagline ?? '');
  const [error, setError] = useState<string | null>(null);
  const submit = (): void => {
    const result = run((s) => (portfolio ? renamePortfolio(s, portfolio.id, name, tagline) : createPortfolio(s, name, tagline)));
    if (result.ok) onClose();
    else setError(result.reason);
  };
  return (
    <Sheet
      title={portfolio ? 'Edit portfolio' : 'New portfolio'}
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button tone="primary" onClick={submit}>
            {portfolio ? 'Save changes' : 'Create portfolio'}
          </Button>
        </>
      }
    >
      <form
        className="grid gap-4"
        onSubmit={(e) => {
          e.preventDefault();
          submit();
        }}
      >
        <Field label="Name" error={error}>
          {(props) => <input {...props} className="field" maxLength={28} value={name} placeholder="Pocket Gaming" onChange={(e) => { setName(e.target.value); setError(null); }} />}
        </Field>
        <Field label="Tagline" hint="Optional">
          {(props) => <input {...props} className="field" maxLength={60} value={tagline} placeholder="Fast phones for play" onChange={(e) => setTagline(e.target.value)} />}
        </Field>
        <button type="submit" hidden />
      </form>
    </Sheet>
  );
};

const ManageDevice = ({ device, onClose }: { device: Device; onClose: () => void }) => {
  const money = useMoney();
  const state = useGame((s) => s);
  const stats = statsForBuild(device, state);
  const [price, setPriceDraft] = useState(device.price);
  const [confirming, setConfirming] = useState(false);
  const portfolios = state.portfolios.filter((p) => !p.archived || p.id === device.portfolioId);
  return (
    <Sheet
      title={device.name}
      onClose={onClose}
      footer={
        <>
          <Button
            onClick={() => {
              if (changeBench((s) => cloneToBench(s, device.id)).ok) go('bench');
              onClose();
            }}
          >
            <Copy size={16} aria-hidden /> Clone to bench
          </Button>
          <Button
            tone="primary"
            disabled={price <= 0 || price === device.price}
            onClick={() => {
              if (run((s) => setPrice(s, device.id, price)).ok) onClose();
            }}
          >
            Save price
          </Button>
        </>
      }
    >
      <div className="grid gap-5">
        <Field label="Price" hint={`Costs ${money.format(stats.unitCost)} to build. Market value is about ${money.format(stats.marketValue)}.`}>
          {(props) => <PriceInput {...props} usd={price} prefix={money.currency} toDisplay={(v) => toDisplay(v, money.currency)} fromDisplay={(v) => fromDisplay(v, money.currency)} onChange={setPriceDraft} />}
        </Field>
        {price > 0 && price < stats.unitCost && <Notice tone="warn">Every sale at this price loses money.</Notice>}
        {price > stats.marketValue * 1.3 && <Notice tone="warn">Most shoppers will find this too expensive.</Notice>}
        <Field label="Portfolio">
          {(props) => (
            <Select {...props} value={device.portfolioId} onChange={(e) => run((s) => moveDevice(s, device.id, e.target.value))}>
              {portfolios.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </Select>
          )}
        </Field>
        <div className="border-t border-line pt-4">
          {confirming ? (
            <div className="grid gap-3">
              <p>
                {device.stock > 0
                  ? `This clears ${device.stock} ${device.stock === 1 ? 'unit' : 'units'} for ${money.format(device.stock * stats.unitCost * SALVAGE_RATE)} and takes ${device.name} off display.`
                  : `This takes ${device.name} out of the catalog and off display.`}
              </p>
              <div className="flex gap-2">
                <Button onClick={() => setConfirming(false)}>Keep selling</Button>
                <Button
                  tone="danger"
                  onClick={() => {
                    run((s) => discontinueDevice(s, device.id));
                    onClose();
                  }}
                >
                  Discontinue
                </Button>
              </div>
            </div>
          ) : (
            <Button tone="danger" onClick={() => setConfirming(true)}>
              Discontinue device
            </Button>
          )}
        </div>
      </div>
    </Sheet>
  );
};

const DeviceCard = ({ device, onBuild, onManage, onDelete }: { device: Device; onBuild: () => void; onManage: () => void; onDelete: () => void }) => {
  const money = useMoney();
  const state = useGame((s) => s);
  const stats = statsForBuild(device, state);
  const os = state.systems.find((o) => o.id === device.osId);
  const rating = averageRating(device);
  const shown = devicesOnDisplay(state).some((d) => d.id === device.id);
  const filled = Object.keys(device.parts).length;
  const total = CATEGORIES[device.category].slots.length;
  return (
    <Panel className="flex flex-col p-4">
      <div className="flex gap-3">
        <DeviceThumb category={device.category} finish={device.finish} {...(os ? { glow: osThemeColor(os.theme) } : {})} />
        <div className="min-w-0 flex-1">
          <h3 className="truncate text-[17px]">{device.name}</h3>
          <p className="truncate text-[14px] text-ink-2">
            {CATEGORIES[device.category].label}, {os ? `${os.name} ${os.version}` : 'no system'}
          </p>
          <div className="mt-1.5 flex flex-wrap gap-1.5">
            {device.status === 'draft' && <Badge tone="accent">Draft</Badge>}
            {device.status === 'discontinued' && <Badge>Discontinued</Badge>}
            {device.status === 'active' && (device.stock === 0 ? <Badge tone="bad">Sold out</Badge> : device.stock <= 3 ? <Badge tone="warn">{device.stock} left</Badge> : <Badge tone="good">{device.stock} in stock</Badge>)}
            {device.status === 'active' && <Badge>{shown ? 'On display' : 'Not on display'}</Badge>}
          </div>
        </div>
        <div className="text-right text-[17px] font-semibold">{device.price > 0 ? money.format(device.price) : ''}</div>
      </div>
      {device.status === 'draft' ? (
        <p className="mt-3 text-[14px] text-ink-2">
          {filled} of {total} parts chosen{os ? '' : ', no system flashed'}.
        </p>
      ) : (
        <dl className="mt-3 grid grid-cols-4 gap-3">
          <Stat label="Score" value={stats.overall} />
          <Stat label="Sold" value={device.unitsSold} />
          <Stat label="Revenue" value={money.compact(device.revenue)} />
          <Stat label="Rating" value={rating === null ? '–' : rating.toFixed(1)} />
        </dl>
      )}
      <div className="mt-4 flex flex-wrap gap-2">
        {device.status === 'active' && (
          <>
            <Button small tone={device.stock <= 3 ? 'primary' : 'default'} onClick={onBuild}>
              <Factory size={16} aria-hidden /> Build units
            </Button>
            <Button small onClick={onManage}>
              <SlidersHorizontal size={16} aria-hidden /> Manage
            </Button>
          </>
        )}
        {device.status === 'draft' && (
          <>
            <Button
              small
              tone="primary"
              onClick={() => {
                if (changeBench((s) => openOnBench(s, device.id)).ok) go('bench');
              }}
            >
              <Wrench size={16} aria-hidden /> Open on bench
            </Button>
            <Button small tone="danger" onClick={onDelete}>
              <Trash2 size={16} aria-hidden /> Delete
            </Button>
          </>
        )}
        {device.status === 'discontinued' && (
          <>
            <Button small onClick={() => run((s) => reviveDevice(s, device.id))}>
              <ArchiveRestore size={16} aria-hidden /> Bring back
            </Button>
            <Button
              small
              onClick={() => {
                if (changeBench((s) => cloneToBench(s, device.id)).ok) go('bench');
              }}
            >
              <Copy size={16} aria-hidden /> Clone to bench
            </Button>
          </>
        )}
      </div>
    </Panel>
  );
};

const GROUPS: { status: DeviceStatus; title: string }[] = [
  { status: 'active', title: 'Active catalog' },
  { status: 'draft', title: 'Drafts and prototypes' },
  { status: 'discontinued', title: 'Discontinued' },
];

export const PortfoliosView = () => {
  const money = useMoney();
  const portfolios = useGame((s) => s.portfolios);
  const devices = useGame((s) => s.devices);
  const activeId = useGame((s) => s.activePortfolioId);
  const [form, setForm] = useState<'new' | 'edit' | null>(null);
  const [building, setBuilding] = useState<string | null>(null);
  const [managing, setManaging] = useState<string | null>(null);
  const [deleting, setDeleting] = useState<Device | null>(null);
  const [archiving, setArchiving] = useState(false);

  const current = portfolios.find((p) => p.id === activeId) ?? portfolios[0];
  if (!current) return null;
  const summary = summarisePortfolio(current, devices);
  const mine = devices.filter((d) => d.portfolioId === current.id);
  const ordered = [...portfolios].sort((a, b) => Number(a.archived) - Number(b.archived));
  const buildTarget = devices.find((d) => d.id === building);
  const manageTarget = devices.find((d) => d.id === managing);
  const startBuild = (): void => {
    changeBench((s) => newBench(s, 'phone'));
    go('bench');
  };

  return (
    <>
      <PageHeader
        title="Portfolios"
        note="Group devices into product lines. Each one keeps its own stock, revenue and ratings."
        actions={
          <Button onClick={() => setForm('new')}>
            <Plus size={18} aria-hidden /> New portfolio
          </Button>
        }
      />
      <div role="group" aria-label="Portfolios" className="-mx-4 mb-4 flex gap-2 overflow-x-auto px-4 pb-1 [scrollbar-width:none] lg:mx-0 lg:flex-wrap lg:px-0">
        {ordered.map((p) => (
          <button
            key={p.id}
            type="button"
            aria-pressed={p.id === current.id}
            onClick={() => run((s) => selectPortfolio(s, p.id))}
            className={cx('flex min-h-11 shrink-0 items-center gap-2 rounded-[10px] border px-3.5 font-semibold', p.id === current.id ? 'border-accent bg-accent-soft' : 'border-line-strong bg-raised', p.archived && 'text-ink-3')}
          >
            {p.archived ? <Archive size={15} aria-label="Archived" /> : p.featured ? <Star size={15} fill="currentColor" className="text-accent" aria-label="Featured" /> : null}
            {p.name}
            <span className="text-[13px] font-normal text-ink-2">{devices.filter((d) => d.portfolioId === p.id).length}</span>
          </button>
        ))}
      </div>

      <Panel className="mb-6 p-5">
        <div className="flex flex-wrap items-start justify-between gap-x-6 gap-y-3">
          <div>
            <h2 className="text-[21px]">{current.name}</h2>
            <p className="text-ink-2">{current.archived ? 'Archived. Nothing here can be displayed or built.' : current.tagline || 'No tagline yet'}</p>
          </div>
          <div className="flex flex-wrap gap-2">
            {current.archived ? (
              <Button small tone="primary" onClick={() => run((s) => restorePortfolio(s, current.id))}>
                <ArchiveRestore size={16} aria-hidden /> Restore
              </Button>
            ) : (
              <>
                <Button small aria-pressed={current.featured} onClick={() => run((s) => togglePortfolioFeatured(s, current.id))}>
                  <Star size={16} fill={current.featured ? 'currentColor' : 'none'} className={current.featured ? 'text-accent' : ''} aria-hidden /> {current.featured ? 'Featured' : 'Feature'}
                </Button>
                <Button small onClick={() => setForm('edit')}>
                  <Pencil size={16} aria-hidden /> Rename
                </Button>
                <Button small onClick={() => setArchiving(true)}>
                  <Archive size={16} aria-hidden /> Archive
                </Button>
              </>
            )}
          </div>
        </div>
        <dl className="mt-4 grid grid-cols-3 gap-x-5 gap-y-4 sm:grid-cols-5">
          <Stat label="In catalog" value={summary.active} />
          <Stat label="Units in stock" value={summary.stock} />
          <Stat label="Units sold" value={summary.unitsSold} />
          <Stat label="Revenue" value={money.compact(summary.revenue)} />
          <Stat label="Average rating" value={summary.rating === null ? 'None yet' : `${summary.rating.toFixed(1)} of 5`} />
        </dl>
      </Panel>

      {mine.length === 0 ? (
        <EmptyState title="This portfolio is empty" action={!current.archived && <Button tone="primary" onClick={startBuild}>Assemble a device</Button>}>
          Devices you save at the bench appear here.
        </EmptyState>
      ) : (
        <div className="grid gap-7">
          {GROUPS.map(({ status, title }) => {
            const list = mine.filter((d) => d.status === status);
            if (list.length === 0) return null;
            return (
              <section key={status}>
                <h2 className="mb-3 text-[18px]">
                  {title} <span className="font-normal text-ink-3">{list.length}</span>
                </h2>
                <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
                  {list.map((d) => (
                    <DeviceCard key={d.id} device={d} onBuild={() => setBuilding(d.id)} onManage={() => setManaging(d.id)} onDelete={() => setDeleting(d)} />
                  ))}
                </div>
              </section>
            );
          })}
        </div>
      )}

      {form && <PortfolioForm portfolio={form === 'edit' ? current : null} onClose={() => setForm(null)} />}
      {buildTarget && <BuildUnitsSheet device={buildTarget} onClose={() => setBuilding(null)} />}
      {manageTarget && <ManageDevice device={manageTarget} onClose={() => setManaging(null)} />}
      {deleting && (
        <Confirm title={`Delete ${deleting.name}?`} action="Delete draft" onClose={() => setDeleting(null)} onConfirm={() => run((s) => deleteDraft(s, deleting.id))}>
          This draft is removed for good. Parts and systems stay in your libraries.
        </Confirm>
      )}
      {archiving && (
        <Confirm title={`Archive ${current.name}?`} action="Archive" onClose={() => setArchiving(false)} onConfirm={() => run((s) => archivePortfolio(s, current.id))}>
          Its devices come off display and stop selling. Stock and history are kept, and you can restore it any time.
        </Confirm>
      )}
    </>
  );
};

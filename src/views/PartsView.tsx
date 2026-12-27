import { Plus, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { WorkshopSwitch } from '../components/shell';
import { Badge, Button, Confirm, EmptyState, IconButton, PageHeader, Panel, Segmented, Select, Stat } from '../components/ui';
import { CATALOG } from '../engine/catalog';
import { CATEGORIES, CATEGORY_IDS, slotLabel, slotsFor, TIER_LABEL } from '../engine/categories';
import { formatPercent, formatWatts } from '../engine/money';
import { ARCHITECTURES, describeCapacity, materialsFor } from '../engine/parts';
import type { DeviceCategory, Part, SlotId } from '../engine/types';
import { useMoney } from '../lib/hooks';
import { deletePart } from '../store/actions';
import { useStore } from '../store/createStore';
import { run, useGame } from '../store/gameStore';
import { openPartWizard, partWizardStore } from '../store/uiStore';
import { PartWizard } from './PartWizard';

export const PartsView = () => {
  const request = useStore(partWizardStore, (r) => r);
  if (request) return <PartWizard key={`${request.category}-${request.slot}`} request={request} onClose={() => partWizardStore.set(null)} />;
  return <PartLibrary />;
};

const PartCard = ({ part, category, usedIn, locked, onDelete }: { part: Part; category: DeviceCategory; usedIn: number; locked: boolean; onDelete?: () => void }) => {
  const money = useMoney();
  const design = part.recipe
    ? [ARCHITECTURES[part.slot].find((a) => a.id === part.recipe?.architectureId)?.label, materialsFor(part.slot).find((m) => m.id === part.recipe?.materialId)?.label].filter(Boolean).join(', ')
    : null;
  return (
    <Panel className="flex flex-col p-4">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <h3 className="text-[16px]">{part.name}</h3>
          <p className="mt-0.5 text-[14px] text-ink-2">{design ?? slotLabel(category, part.slot)}</p>
        </div>
        {onDelete && (
          <IconButton label={`Delete ${part.name}`} onClick={onDelete} className="-mr-2 -mt-2">
            <Trash2 size={17} />
          </IconButton>
        )}
      </div>
      <div className="mt-2 flex flex-wrap gap-1.5">
        {part.origin === 'custom' && <Badge tone="accent">Custom</Badge>}
        <Badge>{TIER_LABEL[part.tier]}</Badge>
        {part.origin === 'custom' && <Badge>{part.categories.map((c) => CATEGORIES[c].label).join(', ')}</Badge>}
        {usedIn > 0 && <Badge tone="good">In {usedIn} {usedIn === 1 ? 'device' : 'devices'}</Badge>}
        {locked && <Badge tone="warn">Level {part.minLevel}</Badge>}
      </div>
      <dl className="mt-3 grid grid-cols-3 gap-x-3 gap-y-2.5">
        <Stat label="Performance" value={part.performance} />
        <Stat label="Cost" value={money.format(part.cost)} />
        <Stat label="Yield" value={formatPercent(part.yield)} />
        <Stat label="Draw" value={part.power > 0 ? formatWatts(part.power) : 'None'} />
        <Stat label="Heat" value={part.heat > 0 ? formatWatts(part.heat) : 'None'} />
        <Stat label="Durability" value={part.durability} />
      </dl>
      {describeCapacity(part.capacity) && <p className="mt-2.5 text-[14px] text-ink-2">{describeCapacity(part.capacity)}</p>}
    </Panel>
  );
};

const PartLibrary = () => {
  const parts = useGame((s) => s.parts);
  const devices = useGame((s) => s.devices);
  const level = useGame((s) => s.level);
  const [source, setSource] = useState<'custom' | 'catalog'>(parts.length > 0 ? 'custom' : 'catalog');
  const [category, setCategory] = useState<DeviceCategory>('phone');
  const [slot, setSlot] = useState<SlotId | 'all'>('all');
  const [deleting, setDeleting] = useState<Part | null>(null);

  const usage = (id: string): number => devices.filter((d) => Object.values(d.parts).includes(id)).length;
  const custom = parts.filter((p) => p.categories.includes(category) && (slot === 'all' || p.slot === slot));
  const slots = slotsFor(category);
  const groups = slots.filter((s) => slot === 'all' || s.id === slot).map((s) => ({ slot: s, parts: CATALOG.filter((p) => p.categories.includes(category) && p.slot === s.id) }));
  const design = (): void => openPartWizard({ category, slot: slot === 'all' ? 'cpu' : slot, forBench: false });

  return (
    <>
      <WorkshopSwitch view="parts" />
      <PageHeader
        title="Parts"
        note="Use stock parts as they are, or design your own with a five-step guide."
        actions={
          <Button tone="primary" onClick={design}>
            <Plus size={18} aria-hidden /> Design a part
          </Button>
        }
      />
      <div className="mb-5 grid gap-2.5 sm:grid-cols-[minmax(0,300px)_170px_minmax(0,230px)]">
        <Segmented
          label="Part source"
          value={source}
          onChange={setSource}
          options={[
            { value: 'custom', label: `My parts (${parts.length})` },
            { value: 'catalog', label: 'Stock catalog' },
          ]}
        />
        <div className="grid grid-cols-2 gap-2.5 sm:contents">
          <Select
            aria-label="Device class"
            value={category}
            onChange={(e) => {
              const next = e.target.value as DeviceCategory;
              setCategory(next);
              if (slot !== 'all' && !slotsFor(next).some((s) => s.id === slot)) setSlot('all');
            }}
          >
            {CATEGORY_IDS.map((c) => (
              <option key={c} value={c}>
                {CATEGORIES[c].plural}
              </option>
            ))}
          </Select>
          <Select aria-label="Slot" value={slot} onChange={(e) => setSlot(e.target.value as SlotId | 'all')}>
            <option value="all">All slots</option>
            {slots.map((s) => (
              <option key={s.id} value={s.id}>
                {s.label}
              </option>
            ))}
          </Select>
        </div>
      </div>

      {source === 'custom' ? (
        custom.length === 0 ? (
          <EmptyState title={`No custom ${CATEGORIES[category].label.toLowerCase()} parts here yet`} action={<Button tone="primary" onClick={design}>Design one</Button>}>
            The guide starts from sensible defaults, so you can finish your first part in a minute.
          </EmptyState>
        ) : (
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {custom.map((p) => (
              <PartCard key={p.id} part={p} category={category} usedIn={usage(p.id)} locked={false} onDelete={() => setDeleting(p)} />
            ))}
          </div>
        )
      ) : (
        <div className="grid gap-7">
          {groups.map(({ slot: s, parts: list }) => (
            <section key={s.id}>
              <h2 className="text-[18px]">{s.label}</h2>
              <p className="mb-3 text-ink-2">{s.hint}</p>
              <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
                {list.map((p) => (
                  <PartCard key={p.id} part={p} category={category} usedIn={usage(p.id)} locked={p.minLevel > level} />
                ))}
              </div>
            </section>
          ))}
        </div>
      )}
      {deleting && (
        <Confirm title={`Delete ${deleting.name}?`} action="Delete part" onClose={() => setDeleting(null)} onConfirm={() => run((s) => deletePart(s, deleting.id))}>
          The blueprint is removed for good and its R&D cost is not refunded.
        </Confirm>
      )}
    </>
  );
};

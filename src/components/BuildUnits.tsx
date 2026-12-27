import { useState } from 'react';
import { BATCHES, batchCost, batchDiscount } from '../engine/economy';
import { statsForBuild } from '../engine/devices';
import type { Device } from '../engine/types';
import { useMoney } from '../lib/hooks';
import { manufacture } from '../store/actions';
import { run, useGame } from '../store/gameStore';
import { Button, Choice, Notice, Sheet, Stat } from './ui';

export const BatchPicker = ({ unitCost, quantity, onChange, allowNone = false }: { unitCost: number; quantity: number; onChange: (quantity: number) => void; allowNone?: boolean }) => {
  const money = useMoney();
  const level = useGame((s) => s.level);
  return (
    <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
      {allowNone && <Choice selected={quantity === 0} title="None yet" note="Build later" onSelect={() => onChange(0)} />}
      {BATCHES.map((b) => (
        <Choice
          key={b.quantity}
          selected={quantity === b.quantity}
          locked={b.minLevel > level ? `Level ${b.minLevel}` : null}
          title={b.quantity === 1 ? '1 unit' : `${b.quantity} units`}
          note={`${money.format(batchCost(unitCost, b.quantity) / b.quantity)} each${b.discount > 0 ? `, ${Math.round(b.discount * 100)}% off` : ''}`}
          onSelect={() => onChange(b.quantity)}
        />
      ))}
    </div>
  );
};

export const BuildUnitsSheet = ({ device, onClose }: { device: Device; onClose: () => void }) => {
  const money = useMoney();
  const state = useGame((s) => s);
  const [quantity, setQuantity] = useState(10);
  const { unitCost } = statsForBuild(device, state);
  const cost = batchCost(unitCost, quantity);
  const each = cost / quantity;
  const short = cost > state.cash;
  return (
    <Sheet
      title={`Build ${device.name}`}
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button
            tone="primary"
            disabled={short}
            onClick={() => {
              if (run((s) => manufacture(s, device.id, quantity)).ok) onClose();
            }}
          >
            Build {quantity} for {money.format(cost)}
          </Button>
        </>
      }
    >
      <BatchPicker unitCost={unitCost} quantity={quantity} onChange={setQuantity} />
      <dl className="mt-5 grid grid-cols-3 gap-4">
        <Stat label="Profit per sale" value={money.format(device.price - each)} tone={device.price < each ? 'bad' : 'good'} />
        <Stat label="Stock after" value={device.stock + quantity} />
        <Stat label="Cash after" value={money.format(state.cash - cost)} tone={short ? 'bad' : undefined} />
      </dl>
      {batchDiscount(quantity) === 0 && <p className="mt-3 text-[14px] text-ink-2">Batches of 5 or more cost less per unit.</p>}
      {short && (
        <div className="mt-4">
          <Notice tone="bad">Not enough cash for this batch. Choose a smaller one.</Notice>
        </div>
      )}
    </Sheet>
  );
};

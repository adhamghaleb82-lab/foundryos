import { Upload } from 'lucide-react';
import { useRef, useState } from 'react';
import { ExplodedView } from '../components/art';
import { Button, Choice, Field, Select } from '../components/ui';
import { CURRENCIES } from '../engine/money';
import { getCatalogPart } from '../engine/catalog';
import { starterParts } from '../engine/starter';
import type { CurrencyId, Part, SlotId } from '../engine/types';
import { foundCompany } from '../store/actions';
import { importSave, run, saveNow, useGame } from '../store/gameStore';
import { simulation } from '../sim/loop';
import { go, toast } from '../store/uiStore';

const SHOWCASE = Object.fromEntries(
  Object.entries(starterParts('phone', 'flagship')).map(([slot, id]) => [slot, getCatalogPart(id)]),
) as Partial<Record<SlotId, Part>>;

export const WelcomeView = () => {
  const settings = useGame((s) => s.settings);
  const [name, setName] = useState('');
  const [currency, setCurrency] = useState<CurrencyId>(settings.currency);
  const [starterKit, setStarterKit] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [slot, setSlot] = useState<SlotId | null>('cpu');
  const file = useRef<HTMLInputElement>(null);

  const start = (): void => {
    const result = run((s) => foundCompany(s, { name, currency, starterKit }), { quiet: true });
    if (!result.ok) {
      setError(result.reason);
      return;
    }
    simulation.clear();
    saveNow();
    go(starterKit ? 'store' : 'company');
  };

  return (
    <main className="min-h-dvh lg:grid lg:grid-cols-[minmax(0,1.1fr)_minmax(420px,0.9fr)]">
      <div className="safe-x hidden items-center justify-center bg-sunk py-10 lg:flex">
        <div className="w-full max-w-[600px]">
          <ExplodedView category="phone" parts={SHOWCASE} selected={slot} finish="cobalt" onSelect={setSlot} />
        </div>
      </div>
      <div className="safe-x flex flex-col justify-center pb-[max(28px,env(safe-area-inset-bottom))] pt-[calc(env(safe-area-inset-top)+36px)] lg:px-14">
        <form
          className="mx-auto w-full max-w-[460px]"
          onSubmit={(e) => {
            e.preventDefault();
            start();
          }}
        >
          <h1 className="text-[38px] [font-stretch:122%]">FoundryOS</h1>
          <p className="mt-2 text-[17px] text-ink-2">Design the parts, write the operating system, build the devices and sell them in your own shop.</p>
          <div className="mt-7 grid gap-5">
            <Field label="Company name" error={error}>
              {(props) => (
                <input
                  {...props}
                  className="field"
                  value={name}
                  maxLength={28}
                  autoComplete="organization"
                  placeholder="Northlight Devices"
                  onChange={(e) => {
                    setName(e.target.value);
                    setError(null);
                  }}
                />
              )}
            </Field>
            <Field label="Currency" hint="Prices convert at fixed in-game rates. You can change this later.">
              {(props) => (
                <Select {...props} value={currency} onChange={(e) => setCurrency(e.target.value as CurrencyId)}>
                  {Object.values(CURRENCIES).map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.label} ({c.id})
                    </option>
                  ))}
                </Select>
              )}
            </Field>
            <fieldset>
              <legend className="mb-1.5 text-[14px] font-semibold">How do you want to start?</legend>
              <div className="grid gap-2">
                <Choice selected={starterKit} onSelect={() => setStarterKit(true)} title="With the starter kit" note="A stocked shop, four devices on sale, two drafts to finish, a custom chip and a working OS. Best for a first game." />
                <Choice selected={!starterKit} onSelect={() => setStarterKit(false)} title="From an empty garage" note="More cash, no products. Design everything yourself." />
              </div>
            </fieldset>
            <Button type="submit" tone="primary" className="min-h-[50px] text-[17px]">
              Open for business
            </Button>
            <div className="text-center">
              <input
                ref={file}
                type="file"
                accept="application/json,.json"
                className="hidden"
                onChange={async (e) => {
                  const chosen = e.target.files?.[0];
                  e.target.value = '';
                  if (!chosen) return;
                  const result = await importSave(chosen);
                  if (result.ok) {
                    simulation.clear();
                    toast(`Welcome back to ${result.name}`, 'good');
                  } else toast(result.reason, 'bad');
                }}
              />
              <Button tone="quiet" onClick={() => file.current?.click()}>
                <Upload size={17} aria-hidden /> Import a saved company
              </Button>
            </div>
          </div>
        </form>
      </div>
    </main>
  );
};

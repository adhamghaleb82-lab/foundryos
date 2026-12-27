import { Download, RotateCcw, Upload } from 'lucide-react';
import { useRef, useState } from 'react';
import { Button, Field, Notice, PageHeader, Panel, Segmented, Select, Sheet } from '../components/ui';
import { LOAN_AMOUNT, LOAN_CASH_CEILING, LOAN_REPAYMENT, LOAN_TOTAL } from '../engine/economy';
import { CURRENCIES } from '../engine/money';
import type { CurrencyId, ThemePref, UnitSystem } from '../engine/types';
import { useMoney } from '../lib/hooks';
import { isStandalone } from '../lib/platform';
import { simulation } from '../sim/loop';
import { renameCompany, repayLoan, takeLoan, updateSettings } from '../store/actions';
import { createInitialState } from '../store/initialState';
import { exportSave, gameStore, importSave, run, saveNow, useGame } from '../store/gameStore';
import { go, toast } from '../store/uiStore';

export const SettingsView = () => {
  const money = useMoney();
  const settings = useGame((s) => s.settings);
  const company = useGame((s) => s.companyName);
  const cash = useGame((s) => s.cash);
  const loan = useGame((s) => s.loanBalance);
  const [name, setName] = useState(company);
  const [resetting, setResetting] = useState(false);
  const [pendingFile, setPendingFile] = useState<File | null>(null);
  const file = useRef<HTMLInputElement>(null);

  const load = async (chosen: File): Promise<void> => {
    const result = await importSave(chosen);
    if (result.ok) {
      simulation.clear();
      setName(gameStore.get().companyName);
      toast(`${result.name} loaded`, 'good');
    } else toast(result.reason, 'bad');
  };
  const reset = (): void => {
    gameStore.set(createInitialState(settings));
    simulation.clear();
    saveNow();
    go('company');
  };

  return (
    <>
      <PageHeader title="Settings" />
      <div className="grid gap-4 lg:grid-cols-2 lg:gap-5">
        <Panel className="grid content-start gap-5 p-5">
          <h2 className="text-[18px]">Display</h2>
          <div>
            <p className="mb-1.5 text-[14px] font-semibold">Appearance</p>
            <Segmented<ThemePref> label="Appearance" value={settings.theme} onChange={(theme) => run((s) => updateSettings(s, { theme }))} options={[{ value: 'system', label: 'System' }, { value: 'light', label: 'Light' }, { value: 'dark', label: 'Dark' }]} />
          </div>
          <Field label="Currency" hint={settings.currency === 'USD' ? 'All prices are shown in US dollars.' : `1 US dollar is ${CURRENCIES[settings.currency].rate} ${settings.currency} at the fixed in-game rate.`}>
            {(props) => (
              <Select {...props} value={settings.currency} onChange={(e) => run((s) => updateSettings(s, { currency: e.target.value as CurrencyId }))}>
                {Object.values(CURRENCIES).map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.label} ({c.id})
                  </option>
                ))}
              </Select>
            )}
          </Field>
          <div>
            <p className="mb-1.5 text-[14px] font-semibold">Units</p>
            <Segmented<UnitSystem> label="Units" value={settings.units} onChange={(units) => run((s) => updateSettings(s, { units }))} options={[{ value: 'metric', label: 'Metric (°C, g)' }, { value: 'imperial', label: 'Imperial (°F, oz)' }]} />
          </div>
        </Panel>

        <Panel className="grid content-start gap-5 p-5">
          <h2 className="text-[18px]">Company</h2>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              run((s) => renameCompany(s, name));
            }}
          >
            <Field label="Company name">
              {(props) => (
                <span className="flex gap-2">
                  <input {...props} className="field" maxLength={28} value={name} onChange={(e) => setName(e.target.value)} />
                  <Button type="submit" disabled={name.trim() === '' || name.trim() === company}>
                    Rename
                  </Button>
                </span>
              )}
            </Field>
          </form>
          <div>
            <p className="mb-1 text-[14px] font-semibold">Bridge loan</p>
            {loan > 0 ? (
              <>
                <p className="text-ink-2">
                  {money.format(loan)} left to repay, at {money.format(LOAN_REPAYMENT)} a day.
                </p>
                <Button className="mt-3" disabled={cash < loan} onClick={() => run(repayLoan)}>
                  Repay {money.format(loan)} now
                </Button>
              </>
            ) : (
              <>
                <p className="text-ink-2">
                  Borrow {money.format(LOAN_AMOUNT)} and repay {money.format(LOAN_TOTAL)} at {money.format(LOAN_REPAYMENT)} a day. Available when cash is below {money.format(LOAN_CASH_CEILING)}.
                </p>
                <Button className="mt-3" disabled={cash >= LOAN_CASH_CEILING} onClick={() => run(takeLoan)}>
                  Take the loan
                </Button>
              </>
            )}
          </div>
        </Panel>

        <Panel className="p-5">
          <h2 className="text-[18px]">Backup</h2>
          <p className="mt-1 text-ink-2">Progress saves in this browser as you play. Export a file to move to another device or keep a copy.</p>
          <div className="mt-4 flex flex-wrap gap-2">
            <Button onClick={() => void exportSave()}>
              <Download size={17} aria-hidden /> Export backup
            </Button>
            <Button onClick={() => file.current?.click()}>
              <Upload size={17} aria-hidden /> Import backup
            </Button>
            <input
              ref={file}
              type="file"
              accept="application/json,.json"
              className="hidden"
              onChange={(e) => {
                setPendingFile(e.target.files?.[0] ?? null);
                e.target.value = '';
              }}
            />
          </div>
          <div className="mt-5 border-t border-line pt-4">
            <Button tone="danger" onClick={() => setResetting(true)}>
              <RotateCcw size={17} aria-hidden /> Start a new company
            </Button>
          </div>
        </Panel>

        <Panel className="p-5">
          <h2 className="text-[18px]">Install</h2>
          {isStandalone() ? (
            <p className="mt-1 text-ink-2">FoundryOS is installed and runs offline.</p>
          ) : (
            <>
              <p className="mt-1 text-ink-2">Install it for a full-screen game that works offline.</p>
              <ul className="mt-3 grid gap-2.5">
                <li>
                  <b>iPhone or iPad:</b> open this page in Safari, tap Share, then Add to Home Screen.
                </li>
                <li>
                  <b>Computer:</b> in Chrome or Edge, use the install icon in the address bar.
                </li>
              </ul>
              <div className="mt-4">
                <Notice tone="info">On iPhone, the installed app keeps its own save. Export here first, then import inside the app.</Notice>
              </div>
            </>
          )}
        </Panel>
      </div>

      {pendingFile && (
        <Sheet
          title="Replace this company?"
          onClose={() => setPendingFile(null)}
          footer={
            <>
              <Button onClick={() => setPendingFile(null)}>Cancel</Button>
              <Button
                tone="primary"
                onClick={() => {
                  void load(pendingFile);
                  setPendingFile(null);
                }}
              >
                Replace with backup
              </Button>
            </>
          }
        >
          <p className="text-ink-2">
            Loading {pendingFile.name} replaces {company}. Export a backup first if you want to keep it.
          </p>
        </Sheet>
      )}
      {resetting && (
        <Sheet
          title="Start a new company?"
          onClose={() => setResetting(false)}
          footer={
            <>
              <Button onClick={() => void exportSave()}>Export backup first</Button>
              <Button tone="danger" onClick={reset}>
                Erase and start over
              </Button>
            </>
          }
        >
          <p className="text-ink-2">This erases {company} from this browser, with all its parts, systems, devices and history. It cannot be undone without a backup.</p>
        </Sheet>
      )}
    </>
  );
};

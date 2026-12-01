/**
 * Settings (ui.panel === 'settings'): sound, graphics, accessibility, gameplay, saves and credits.
 * Works on the title screen and in game. OWNER: lane "ui-shell".
 */
import { useEffect, useRef, useState } from 'react';
import {
  Volume2,
  VolumeX,
  Music,
  Fish,
  MousePointerClick,
  Monitor,
  Accessibility,
  Contrast,
  Type,
  Thermometer,
  FlaskConical,
  Save,
  Lightbulb,
  Mic,
  Download,
  Upload,
  LogOut,
  Wrench,
  Gauge,
  Heart,
  Eye,
  Tag,
  Compass,
} from 'lucide-react';
import { useUI } from '@/state/ui';
import { useGame } from '@/state/game';
import { useSettings } from '@/state/settings';
import { useDevTools } from '@/state/devTools';
import { useRenderQuality } from '@/render/shared/quality'; // lane:pc-perf
import type { QualityLevel } from '@/types';
import { sfx } from '@/audio/sfx';
import { Sheet } from '../common/Sheet';
import { useMedia, MOBILE_QUERY, SHORT_LANDSCAPE_QUERY } from '../common/safe'; // chunk 22 (A-7)
import { Button, Row, Segmented, Slider, Tabs, Toggle, Section, Modal } from '../kit';
import { usePrefs } from '../common/prefs';
import { listSlots, saveNow, saveBeforeLeaving, exportCurrent, importFile, loadIntoGame, deleteSlot, SAVE_SLOTS, slotLabel, watchSaves, timeAgo, isSameGame, loadKeepAdvice, freeSaveSlot, type SaveMeta } from '../common/saves';
import { SaveRow } from '../screens/LoadDialog';
import { useShell } from '../common/shellStore';
import { buildDetail, versionLabel } from '../common/version';
import { useNavTab } from '../nav/router'; // lane:ui-shell (chunk 1)
import { NotificationsTab } from './NotificationsTab'; // lane:notify (chunk 3)
import { AccountTab } from './AccountTab'; // chunk 8 (REL-031)
import { useSocialAvailable } from '../online/mode';
import { useSharedMode } from '@/state/sharedMode'; // chunk 13
import { onScreen, useShared } from '../shared/store';
import { leaveSharedShop } from '../shared/session';
import { SHARED_WORDS } from '../shared/words';
import { startTour } from '../tutorial/tourStore'; // chunk 19 (ADR-0055 decision 7, QOL-008)
import { KEY_GROUPS, keyLabel } from './keys'; // chunk 23 (B-17)

type Tab = 'general' | 'display' | 'saves' | 'account' | 'notifications' | 'about';
/** chunk 8 (REL-031) — Account only where Social exists (`socialAvailable()`). */
const TABS: readonly Tab[] = ['general', 'display', 'saves', 'account', 'notifications', 'about'];
/** ADR-0036 (F4): the tabs with the "Save now" footer, where saving belongs; the others get its height back. */
const SAVE_FOOTER_TABS: readonly Tab[] = ['general', 'saves'];

const QUALITY: { id: QualityLevel; label: string; note: string }[] = [
  { id: 'low', label: 'Low', note: 'Fastest. Simpler water and shadows.' },
  { id: 'medium', label: 'Medium', note: 'Balanced for laptops and tablets.' },
  { id: 'high', label: 'High', note: 'Rich caustics, soft shadows, depth haze.' },
  { id: 'ultra', label: 'Ultra', note: 'Everything, at full resolution.' },
];

function VolumeRow({ k, label, icon }: { k: 'master' | 'music' | 'aquarium' | 'ui'; label: string; icon: React.ReactNode }) {
  const v = useSettings((s) => s.volume[k]);
  return (
    <Row label={label} icon={icon}>
      <div className="ag-volrow">
        <Slider label={`${label} volume`} value={v} min={0} max={1} step={0.05} onChange={(x) => useSettings.getState().setVolume(k, x)} />
        <span className="ag-small ag-tabular ag-volrow__val">{Math.round(v * 100)}</span>
      </div>
    </Row>
  );
}

function GeneralTab() {
  const s = useSettings();
  const up = s.update;
  const auto = s.qualityAuto !== false;
  // lane:pc-perf — Auto shows what it picked (and what it is running now, if it had to step down to stay smooth)
  const running = useRenderQuality();
  const q = QUALITY.find((x) => x.id === s.quality) ?? QUALITY[2];
  const runningLabel = QUALITY.find((x) => x.id === running)?.label ?? q.label;
  return (
    <>
      <Section title="Graphics">
        <div className="ag-quality" role="radiogroup" aria-label="Graphics quality">
          <button
            type="button"
            role="radio"
            aria-checked={auto}
            className="ag-quality__opt ag-quality__opt--auto"
            data-testid="settings-quality-auto"
            onClick={() => {
              sfx('click');
              up({ qualityAuto: true });
            }}
          >
            <Gauge size={16} aria-hidden />
            <span>
              Auto{auto && (
                <span className="ag-quality__cur" data-testid="settings-quality-auto-current">
                  {' '}
                  · {runningLabel}
                </span>
              )}
            </span>
          </button>
          {QUALITY.map((it) => (
            <button
              key={it.id}
              type="button"
              role="radio"
              aria-checked={!auto && s.quality === it.id}
              className="ag-quality__opt"
              data-testid={`settings-quality-${it.id}`}
              onClick={() => {
                sfx('click');
                up({ quality: it.id, qualityAuto: false });
              }}
            >
              <Monitor size={16} aria-hidden />
              <span>{it.label}</span>
            </button>
          ))}
        </div>
        <div className="ag-small ag-muted" data-testid="settings-quality-note">
          {auto
            ? `Picked for this device: ${runningLabel}${running !== s.quality ? ` (stepped down from ${q.label} to stay smooth)` : ''}. Resolution adapts to keep motion smooth.`
            : `${q.note} Resolution still adapts on big or busy screens.`}
        </div>
      </Section>
      <Section title="Sound">
        <Row label="Mute everything" icon={s.muted ? <VolumeX size={16} /> : <Volume2 size={16} />}>
          <Toggle label="Mute" checked={s.muted} onChange={(v) => up({ muted: v })} />
        </Row>
        <VolumeRow k="master" label="Master" icon={<Volume2 size={16} />} />
        <VolumeRow k="music" label="Music" icon={<Music size={16} />} />
        <VolumeRow k="aquarium" label="Aquarium" icon={<Fish size={16} />} />
        <VolumeRow k="ui" label="Interface" icon={<MousePointerClick size={16} />} />
      </Section>
    </>
  );
}

/** chunk 19 (QOL-008) — "Take the tour" needs an aquarium on screen (not the title, not a shared shop: it has no guide). */
const inGameNow = () => useUI.getState().screen === 'game' && !!useGame.getState().game && useSharedMode.getState().club === null;

function DisplayTab() {
  const s = useSettings();
  const up = s.update;
  const calm = usePrefs((p) => p.calmHud);
  return (
    <>
      <Section title="Accessibility">
        <Row label="Reduced motion" description="Calmer animation and no camera sway." icon={<Accessibility size={16} />}>
          <Toggle label="Reduced motion" checked={s.reducedMotion} onChange={(v) => up({ reducedMotion: v })} />
        </Row>
        <Row label="High contrast" description="Solid panels and brighter text." icon={<Contrast size={16} />}>
          <Toggle label="High contrast" checked={s.highContrast} onChange={(v) => up({ highContrast: v })} />
        </Row>
        <Row label="Text size" icon={<Type size={16} />}>
          <Segmented
            size="sm"
            label="Text size"
            value={s.textScale <= 0.95 ? 0.9 : s.textScale <= 1.05 ? 1 : s.textScale <= 1.2 ? 1.15 : 1.3}
            onChange={(v) => up({ textScale: v })}
            items={[
              { id: 0.9, label: 'S' },
              { id: 1, label: 'M' },
              { id: 1.15, label: 'L' },
              { id: 1.3, label: 'XL' },
            ]}
          />
        </Row>
      </Section>
      <Section title="Gameplay">
        <Row label="Temperature" description="Cards, panels and the guide show temperatures in this unit." icon={<Thermometer size={16} />}>
          <Segmented size="sm" label="Temperature unit" value={s.tempUnit} onChange={(u) => up({ tempUnit: u })} items={[{ id: 'C', label: '°C' }, { id: 'F', label: '°F' }]} />
        </Row>
        <Row label="Exact water values" description="Show numbers, not just Good / Watch / Danger." icon={<FlaskConical size={16} />}>
          <Toggle label="Exact water values" checked={s.advancedWater} onChange={(v) => up({ advancedWater: v })} />
        </Row>
        {/* audit 2026-11-17, I2: off, nothing saves on leaving either (the browser asks first), so the words say so */}
        <Row label="Autosave" description={s.autosave ? 'Saves quietly every few minutes and when you leave.' : 'Off: nothing saves on its own. Use Save now to keep your progress.'} icon={<Save size={16} />}>
          <Toggle label="Autosave" checked={s.autosave} onChange={(v) => up({ autosave: v })} />
        </Row>
        <Row label="Guide hints" description="Show the guide card. A new game always starts with it on." icon={<Lightbulb size={16} />}>
          <Toggle label="Guide hints" checked={s.showTutorialHints} onChange={(v) => up({ showTutorialHints: v })} />
        </Row>
        {inGameNow() && (
          // chunk 19 (ADR-0055 decision 7, QOL-008) — the tour, any time
          <Row label="Take the tour" description="A quick look at where everything is." icon={<Compass size={16} />}>
            <Button size="sm" data-testid="settings-tour" onClick={() => { useUI.getState().set({ panel: null }); startTour(); }}>
              Show me around
            </Button>
          </Row>
        )}
        <Row label="Fade interface while watching" description="The buttons fade after a few quiet seconds in tank view. Move the pointer or tap to bring them back." icon={<Eye size={16} />}>
          <Toggle label="Fade interface while watching" checked={calm} onChange={(v) => usePrefs.getState().update({ calmHud: v })} />
        </Row>
        <Row label="Party mode microphone" description="Let party lights follow your own music. Asked only when party mode starts." icon={<Mic size={16} />}>
          <Toggle label="Party mode microphone" checked={s.partyUseMicrophone} onChange={(v) => up({ partyUseMicrophone: v })} />
        </Row>
        <Row label="Camera sensitivity" icon={<Gauge size={16} />}>
          <div className="ag-volrow">
            <Slider label="Camera sensitivity" value={s.cameraSensitivity} min={0.4} max={2} step={0.1} onChange={(v) => up({ cameraSensitivity: v })} />
            <span className="ag-small ag-tabular ag-volrow__val">{s.cameraSensitivity.toFixed(1)}×</span>
          </div>
        </Row>
      </Section>
      <KeysSection />
    </>
  );
}

/** chunk 23 (B-234 j, finding B-17) — the keyboard shortcuts, from `./keys` (a computer only: a phone has no keys). */
function KeysSection() {
  const phone = useMedia(MOBILE_QUERY);
  if (phone) return null;
  const mac = typeof navigator !== 'undefined' && /Mac|iP(hone|ad|od)/.test(navigator.platform || navigator.userAgent);
  return (
    <Section title="Keyboard">
      <div className="ag-keys" data-testid="settings-keys">
        {KEY_GROUPS.map((g) => (
          <div key={g.id} className="ag-keys__group">
            <h4 className="ag-keys__title">{g.title}</h4>
            <dl className="ag-keys__list">
              {g.lines.map((l) => (
                <div key={l.what} className="ag-keys__line">
                  <dt>
                    {l.keys.map((k) => (
                      <kbd key={k}>{keyLabel(k, mac)}</kbd>
                    ))}
                  </dt>
                  <dd>{l.what}</dd>
                </div>
              ))}
            </dl>
          </div>
        ))}
      </div>
    </Section>
  );
}

type SaveConfirm = { kind: 'load'; slot: string } | { kind: 'overwrite'; slot: string } | { kind: 'import'; slot: string; file: File };

/**
 * lane:fix-core (P7-03/S14-05/S06-07) — Load and Overwrite in the save list used to act on one click: the running
 * game was replaced (or a checkpoint destroyed) with no confirmation and nothing saved first. Both now confirm in a
 * modal that says what happens to the current game; loading autosaves it first (loadIntoGame) and can park it in a
 * free slot; a displaced slot's previous copy is listed as "Previous …" so an overwrite can be undone.
 */
/** chunk 13 (SHARED-SHOPS.md §8, ADR-0048): Settings › Saves in a shared shop, which saves itself on the server. */
function SharedSavesTab({ club }: { club: string }) {
  return (
    <Section title="Save slots">
      <p className="ag-muted" style={{ margin: '0 0 10px' }} data-testid="settings-shared-saves">
        {SHARED_WORDS.savesHere(club)}
      </p>
      <Button size="sm" variant="primary" onClick={() => void leaveSharedShop().then(() => useUI.getState().set({ panel: null }))} data-testid="settings-shared-back">
        {SHARED_WORDS.back}
      </Button>
    </Section>
  );
}

function SavesTab() {
  const sharedClub = useShared((s) => (onScreen(s.phase) ? (s.club?.name ?? null) : null));
  if (sharedClub !== null) return <SharedSavesTab club={sharedClub} />;
  return <SoloSavesTab />;
}

function SoloSavesTab() {
  const game = useGame((s) => s.game);
  const inGame = !!game && !game.isShowcase;
  const [saves, setSaves] = useState<SaveMeta[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [confirm, setConfirm] = useState<SaveConfirm | null>(null);
  const [importSlot, setImportSlot] = useState<string>('slot3');
  const [importError, setImportError] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const refresh = () => listSlots().then(setSaves);
  useEffect(() => {
    void refresh();
    return watchSaves(() => void refresh());
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const bySlot = new Map((saves ?? []).map((s) => [s.slot, s]));
  const previousOf = (slot: string) => (saves ?? []).find((s) => s.previousOf === slot);

  const doLoad = async (slot: string) => {
    setBusy(true);
    const g = await loadIntoGame(slot);
    setBusy(false);
    if (g) useUI.getState().set({ panel: null });
    else void refresh();
  };
  const doOverwrite = async (slot: string) => {
    setBusy(true);
    await saveNow(slot, true);
    setBusy(false);
    void refresh();
  };
  // Chunk 9 (G1): an import keeps what it replaces listed as "Previous copy of …" (the dialog says so)
  const doImport = async (f: File, slot: string) => {
    setImportError(null);
    const r = await importFile(f, slot, { keepReplaced: true });
    if (r.ok) {
      useUI.getState().toast(`Imported into ${slotLabel(slot)}.`, 'success');
      void refresh();
    } else setImportError(r.error ?? 'Import failed.');
  };
  // Load in game asks first; from the title there is nothing running to lose.
  const askLoad = (slot: string) => (inGame ? setConfirm({ kind: 'load', slot }) : void doLoad(slot));

  const target = confirm ? bySlot.get(confirm.slot) : undefined;
  const advice = confirm?.kind === 'load' ? loadKeepAdvice(saves ?? [], game) : null;
  const sameAsRunning = !!(target && game && isSameGame(target, game));
  const describe = (m: SaveMeta | undefined) => (m ? `${m.shopName} (Day ${m.day}, saved ${timeAgo(m.savedAt)})` : '');
  const runningDay = Math.floor((game?.clock.hour ?? 0) / 24) + 1;
  // Chunk 9 (ADR-0044's wording): the slot holds a later copy of the aquarium on screen; what a write there keeps
  const laterCopy = !!(sameAsRunning && target && game && (Number.isFinite(target.hour) ? target.hour! > game.clock.hour + 1e-6 : target.day > runningDay));
  const parkSlot = confirm?.kind === 'load' ? (sameAsRunning ? freeSaveSlot(saves ?? []) : (advice?.freeSlot ?? null)) : null;
  const listedPrevious = confirm && confirm.kind !== 'load' ? previousOf(confirm.slot) : undefined;
  // a write that keeps the replaced copy listed drops the one listed under the slot now (G1): say so
  const dropsPrevious = !!listedPrevious && (confirm?.kind === 'import' || !sameAsRunning || laterCopy);
  const droppedLine = dropsPrevious && listedPrevious ? ` “${slotLabel(listedPrevious.slot)}” (${listedPrevious.shopName}, Day ${listedPrevious.day}) is deleted.` : '';

  return (
    <>
      <Section title="Save slots">
        <div className="ag-savelist">
          {SAVE_SLOTS.map((slot) => {
            const meta = bySlot.get(slot);
            const prev = previousOf(slot);
            const row = meta ? (
              <div key={slot} className="ag-slotwrap">
                <SaveRow
                  s={meta}
                  busy={busy}
                  promotes={prev ?? undefined}
                  onLoad={game?.saveId && inGame && slot === 'auto' ? undefined : () => askLoad(slot)}
                  onDelete={async () => {
                    await deleteSlot(slot);
                    void refresh();
                  }}
                />
                {inGame && slot !== 'auto' && (
                  <Button size="sm" variant="ghost" disabled={busy} data-testid={`save-overwrite-${slot}`} onClick={() => setConfirm({ kind: 'overwrite', slot })}>
                    <Save size={14} /> Overwrite with current game
                  </Button>
                )}
              </div>
            ) : (
              <div key={slot} className="ag-saverow ag-saverow--empty">
                <div className="ag-grow">
                  <div className="ag-saverow__title">{slotLabel(slot)}</div>
                  <div className="ag-saverow__meta">Empty</div>
                </div>
                {inGame && slot !== 'auto' && (
                  <Button size="sm" disabled={busy} data-testid={`save-here-${slot}`} onClick={() => void doOverwrite(slot)}>
                    <Save size={14} /> Save here
                  </Button>
                )}
              </div>
            );
            if (!prev) return row;
            return (
              <div key={slot} className="ag-slotwrap">
                {row}
                <SaveRow
                  s={prev}
                  busy={busy}
                  onLoad={() => askLoad(prev.slot)}
                  onDelete={async () => {
                    await deleteSlot(prev.slot);
                    void refresh();
                  }}
                />
              </div>
            );
          })}
        </div>
      </Section>
      <Section title="Transfer">
        <div className="ag-row ag-wrap" style={{ gap: 8 }}>
          {inGame && (
            <Button size="sm" onClick={() => { if (exportCurrent()) useUI.getState().toast('Save file downloaded.', 'success'); }}>
              <Download size={14} /> Export save file
            </Button>
          )}
          {/* audit 2026-11-17, I22: the slot is chosen first, and the button names it (the picker opened before the choice) */}
          <Segmented size="sm" label="Import slot" value={importSlot} onChange={setImportSlot} items={SAVE_SLOTS.filter((s) => s !== 'auto').map((s) => ({ id: s, label: slotLabel(s).replace('Slot ', '#') }))} />
          <Button size="sm" onClick={() => fileRef.current?.click()}>
            <Upload size={14} /> Import into {slotLabel(importSlot)}
          </Button>
          <input
            ref={fileRef}
            type="file"
            accept="application/json,.json"
            hidden
            onChange={async (e) => {
              const f = e.target.files?.[0];
              e.target.value = '';
              if (!f) return;
              setImportError(null);
              // chunk 9 (E1, G1): a slot that holds a save asks first
              if (bySlot.get(importSlot)) setConfirm({ kind: 'import', slot: importSlot, file: f });
              else await doImport(f, importSlot);
            }}
          />
        </div>
        {importError && <div className="ag-callout ag-callout--danger">{importError}</div>}
      </Section>
      {inGame && (
        <Section title="Leave">
          <Button
            variant="danger"
            onClick={async () => {
              // audit I10: a save that didn't land keeps the player here, and the toast says why
              if (!(await saveBeforeLeaving())) return;
              sfx('close');
              useUI.getState().set({ panel: null, screen: 'title', selectedCreatureId: null, photoMode: false, partyMode: false, hudHidden: false, tool: 'none' });
            }}
          >
            <LogOut size={16} /> Save and return to title
          </Button>
        </Section>
      )}
      <Modal
        open={confirm?.kind === 'load'}
        onClose={() => setConfirm(null)}
        title={`Load ${slotLabel(confirm?.slot ?? '')}?`}
        subtitle={sameAsRunning ? `This is an earlier copy of the aquarium you are playing. Your current progress (Day ${runningDay}) stays listed as “Previous autosave”.` : 'Your current game is saved to Autosave first.'}
        width={540}
        testId="load-confirm"
        actions={
          <>
            <Button variant="ghost" onClick={() => setConfirm(null)}>Cancel</Button>
            {parkSlot && (
              <Button
                data-testid="load-confirm-park"
                onClick={async () => {
                  const slot = confirm!.slot;
                  const park = parkSlot;
                  setConfirm(null);
                  setBusy(true);
                  const ok = await saveNow(park, true);
                  setBusy(false);
                  if (ok) await doLoad(slot);
                  else void refresh();
                }}
              >
                Save to {slotLabel(parkSlot)} &amp; load
              </Button>
            )}
            <Button
              variant="primary"
              data-testid="load-confirm-load"
              onClick={() => {
                const slot = confirm!.slot;
                setConfirm(null);
                void doLoad(slot);
              }}
            >
              Load
            </Button>
          </>
        }
      >
        <p className="ag-muted" style={{ margin: 0 }}>
          {target ? `${describe(target)} replaces what you see now.` : ''} {!sameAsRunning && advice ? advice.text : ''}
        </p>
      </Modal>
      <Modal
        open={confirm?.kind === 'overwrite'}
        onClose={() => setConfirm(null)}
        title={`Replace ${slotLabel(confirm?.slot ?? '')}?`}
        subtitle={target ? `${slotLabel(target.slot)} holds ${describe(target)}.` : undefined}
        width={460}
        testId="overwrite-confirm"
        actions={
          <>
            <Button variant="ghost" onClick={() => setConfirm(null)}>Keep it</Button>
            <Button
              variant="danger"
              data-testid="overwrite-confirm-replace"
              onClick={() => {
                const slot = confirm!.slot;
                setConfirm(null);
                void doOverwrite(slot);
              }}
            >
              Replace
            </Button>
          </>
        }
      >
        <p className="ag-muted" style={{ margin: 0 }}>
          {laterCopy
            ? `It holds a later copy (Day ${target?.day}) than the one you are playing (Day ${runningDay}). The later copy stays listed as “${slotLabel((confirm?.slot ?? '') + '.backup')}”, so this can be undone.`
            : sameAsRunning
              ? `It will be brought up to date with the aquarium you are playing (Day ${runningDay}).`
              : `It will be replaced with ${game?.shopName ?? 'your current game'} (Day ${runningDay}). The old copy stays listed as “${slotLabel((confirm?.slot ?? '') + '.backup')}”, so this can be undone.`}
          {droppedLine}
        </p>
      </Modal>
      <Modal
        open={confirm?.kind === 'import'}
        onClose={() => setConfirm(null)}
        title={`Replace ${slotLabel(confirm?.slot ?? '')}?`}
        subtitle={target ? `${slotLabel(target.slot)} holds ${describe(target)}.` : undefined}
        width={460}
        testId="import-confirm"
        actions={
          <>
            <Button variant="ghost" onClick={() => setConfirm(null)}>Keep it</Button>
            <Button
              variant="danger"
              data-testid="import-confirm-replace"
              onClick={() => {
                if (confirm?.kind !== 'import') return;
                const { slot, file } = confirm;
                setConfirm(null);
                void doImport(file, slot);
              }}
            >
              Replace
            </Button>
          </>
        }
      >
        <p className="ag-muted" style={{ margin: 0 }}>
          {`It will be replaced with the imported save. The old copy stays listed as “${slotLabel((confirm?.slot ?? '') + '.backup')}”, so this can be undone.`}
          {droppedLine}
        </p>
      </Modal>
    </>
  );
}

/**
 * chunk 6 (0.5 spec §16, §21's release step; ADR-0034 decision 8) — Settings › About's "What’s new". The audit of
 * 2026-11-17 (findings B17 and J12; ADR-0056 decision 2): it still listed 0.5's seven lines in 0.9.2, so it now
 * names the release it describes and lists what this one brings; each release that changes what players do
 * replaces the lines and the version beside them.
 */
export const WHATS_NEW_VERSION = '0.11';
export const WHATS_NEW = [
  'The Collection: see every animal and morph you have found, and what is still missing',
  'A reveal when something rare is born',
  '“What next?” names the most useful thing to do and takes you there',
] as const;

function AboutTab() {
  const dev = useSettings((s) => s.devMode);
  const devAllowed = useDevTools((s) => s.allowed); // lane:core (PLAT-005) — the switch exists only where the tools do
  return (
    <>
      <Section title="Version">
        {/* the build line is the label's second line, not a Row description: phones hide those, and this one matters */}
        <Row
          label={
            <>
              <span data-testid="settings-version">Aquarium Go {versionLabel()}</span>
              <span className="ag-setrow__build" data-testid="settings-build">{buildDetail()}</span>
            </>
          }
          icon={<Tag size={16} />}
        />
      </Section>
      <Section title={`What’s new in ${WHATS_NEW_VERSION}`}>
        <ul className="ag-whatsnew" data-testid="settings-whats-new">
          {WHATS_NEW.map((line) => (
            <li key={line}>{line}</li>
          ))}
        </ul>
      </Section>
      <Section title="Aquarium Go">
        <p className="ag-about">
          A living aquarium where every creature is an individual. Every animal, plant, ripple and sound in this game is generated live by code — no stock art, models or recordings.
        </p>
        <p className="ag-about ag-muted">
          Market values are a game economy, never a measure of an animal’s worth. Party mode is just for fun: real fish don’t dance.
        </p>
      </Section>
      <Section title="Credits">
        <div className="ag-credits">
          <div><strong>Fraunces</strong> typeface — Undercase Type · SIL Open Font License 1.1</div>
          <div><strong>Inter</strong> typeface — Rasmus Andersson · SIL Open Font License 1.1</div>
          <div><strong>Lucide</strong> icons — Lucide contributors · ISC License</div>
          <div><strong>Simplex noise (GLSL)</strong> — Ian McEwan &amp; Stefan Gustavson · MIT</div>
          <div className="ag-muted">Built with React, Three.js, React Three Fiber, drei, postprocessing, Zustand, Immer, idb-keyval, Motion and clsx (MIT / Zlib / Apache-2.0).</div>
          <div className="ag-muted">
            <Heart size={12} aria-hidden style={{ verticalAlign: '-1px' }} /> Species facts are drawn from published husbandry and biology sources listed in the encyclopedia.
          </div>
        </div>
      </Section>
      {devAllowed && (
        <Section title="Developer">
          <Row label="Developer tools" description="Adds a wrench button with testing tools. Not for normal play." icon={<Wrench size={16} />}>
            <Toggle label="Developer tools" checked={dev} onChange={(v) => useSettings.getState().update({ devMode: v })} />
          </Row>
        </Section>
      )}
    </>
  );
}

function SaveNowFooter() {
  const game = useGame((s) => s.game);
  const autosave = useSettings((s) => s.autosave);
  const [busy, setBusy] = useState(false);
  if (!game || game.isShowcase) return null;
  return (
    <div className="ag-row" style={{ gap: 10 }}>
      <span className="ag-grow ag-small ag-muted">{autosave ? 'Autosave keeps your progress. Save now any time.' : 'Autosave is off. Save now to keep your progress.'}</span>
      <Button
        variant="primary"
        size="sm"
        data-testid="settings-save"
        disabled={busy}
        onClick={async () => {
          setBusy(true);
          await saveNow('auto', true);
          setBusy(false);
        }}
      >
        <Save size={14} /> Save now
      </Button>
    </div>
  );
}

export function SettingsPanel() {
  const open = useUI((s) => s.panel === 'settings');
  const inGame = useGame((s) => !!s.game && !s.game.isShowcase);
  const [tab, setTab] = useState<Tab>('general');
  const wantTab = useShell((s) => s.settingsTab);
  const social = useSocialAvailable();
  const tabs: readonly Tab[] = social ? TABS : TABS.filter((t) => t !== 'account');
  /** A link (Back and Forward) switching to a tab without the footer while Save now has focus: focus moves to that tab
   *  instead of falling to the page as the footer goes. (A clicked tab takes focus itself.) */
  const showTab = (t: Tab) => {
    if (!SAVE_FOOTER_TABS.includes(t) && document.activeElement?.closest('[data-testid="panel-settings"] .ag-sheet__foot')) {
      document.querySelector<HTMLElement>(`[data-testid="settings-tab-${t}"]`)?.focus();
    }
    setTab(t);
  };
  useEffect(() => {
    // the title screen's version badge opens Settings straight on About; a link names any tab
    if (open && wantTab) {
      showTab(tabs.includes(wantTab as Tab) ? (wantTab as Tab) : 'general');
      useShell.getState().set({ settingsTab: null });
    }
  }, [open, wantTab]);
  useNavTab('settings', open ? tab : null); // lane:ui-shell (chunk 1)
  const close = () => useUI.getState().set({ panel: null });
  const shared = useSharedMode((s) => s.club !== null); // chunk 13: a shared shop has no save button
  const saveFooter = inGame && !shared && SAVE_FOOTER_TABS.includes(tab);
  // chunk 22 (A-7): a phone held sideways is 390 px tall; the header, the tabs and a fixed footer left one line of
  // settings on screen (33 px). There "Save now" ends the scrolling page instead of standing under it.
  const shortLandscape = useMedia(SHORT_LANDSCAPE_QUERY);
  return (
    <Sheet open={open} onClose={close} side="right" testId="panel-settings" label="Settings" className="ag-settings" title="Settings" subtitle={shared ? versionLabel() : `Saved on this device · ${versionLabel()}`} footer={saveFooter && !shortLandscape ? <SaveNowFooter /> : undefined}>
      <div className="ag-tcard__tabs">
        <Tabs<Tab>
          label="Settings section"
          testIdPrefix="settings-tab-"
          value={tab}
          onChange={(t) => {
            showTab(t);
            document.querySelector('[data-testid="panel-settings"] .ag-sheet__body')?.scrollTo({ top: 0 });
          }}
          items={[
            { id: 'general', label: 'General' },
            { id: 'display', label: 'Play & access' },
            { id: 'saves', label: 'Saves' },
            ...(social ? [{ id: 'account' as const, label: 'Account' }] : []),
            { id: 'notifications', label: 'Notifications' },
            { id: 'about', label: 'About' },
          ]}
        />
      </div>
      <div className="ag-tcard__content">
        {tab === 'general' && <GeneralTab />}
        {tab === 'display' && <DisplayTab />}
        {tab === 'saves' && <SavesTab />}
        {tab === 'account' && social && <AccountTab />}
        {tab === 'notifications' && <NotificationsTab />}
        {tab === 'about' && <AboutTab />}
      </div>
      {saveFooter && shortLandscape && (
        <div className="ag-settings__savefoot">
          <SaveNowFooter />
        </div>
      )}
    </Sheet>
  );
}

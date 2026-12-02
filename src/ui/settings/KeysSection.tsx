/**
 * chunk 23 (B-234 j, finding B-17) — Settings › Play & access › Keyboard, rendered from `./keys` (the one list, which
 * `tests/sim/ui-c23-misc-keys.test.ts` checks against the handlers that bind the keys). Loaded on demand by
 * SettingsPanel, on a computer only.
 */
import { Section } from '../kit';
import { KEY_GROUPS, keyLabel } from './keys';

export default function KeysSection() {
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

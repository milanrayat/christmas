import { useEffect, useRef, useState } from 'react';
import {
  COAT_COLOURS,
  HAIR_COLOURS,
  HATS,
  SCARF_COLOURS,
  SKIN_TONES,
  normalizeProfile,
  randomProfile,
  type Hat,
  type PlayerProfile,
} from '@brickwinter/shared';
import { drawFigure } from '../snow/figure';

const PROGRAMMES = ['MBA 2026', 'MBA 2027', 'EMBA', 'TRIUM EMBA', 'MiM', 'MSc', 'PhD', 'Faculty & Staff'];
const HAT_LABELS: Record<Hat, string> = { beanie: 'Beanie', bobble: 'Bobble', earmuffs: 'Earmuffs', santa: 'Santa' };

function Swatches({ colours, value, onPick }: { colours: string[]; value: string; onPick: (c: string) => void }) {
  return (
    <div className="swatches">
      {colours.map((c) => (
        <button
          key={c}
          type="button"
          className={`swatch${c === value ? ' on' : ''}`}
          style={{ background: c }}
          aria-label={c}
          onClick={() => onPick(c)}
        />
      ))}
    </div>
  );
}

function Preview({ profile }: { profile: PlayerProfile }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const profileRef = useRef(profile);
  profileRef.current = profile;
  useEffect(() => {
    const cv = ref.current!;
    const dpr = window.devicePixelRatio || 1;
    const W = cv.clientWidth;
    const H = cv.clientHeight;
    cv.width = W * dpr;
    cv.height = H * dpr;
    const g = cv.getContext('2d')!;
    const flakes = Array.from({ length: 40 }, () => ({ x: Math.random() * W, y: Math.random() * H, r: 0.6 + Math.random() * 1.8 }));
    let raf = 0;
    const t0 = performance.now();
    const frame = (now: number) => {
      raf = requestAnimationFrame(frame);
      const t = (now - t0) / 1000;
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
      const sky = g.createLinearGradient(0, 0, 0, H);
      sky.addColorStop(0, '#16264a');
      sky.addColorStop(1, '#3c5180');
      g.fillStyle = sky;
      g.fillRect(0, 0, W, H);
      g.fillStyle = '#eef3fa';
      g.beginPath();
      g.moveTo(0, H);
      g.lineTo(0, H - 34);
      g.quadraticCurveTo(W / 2, H - 46, W, H - 30);
      g.lineTo(W, H);
      g.fill();
      for (const f of flakes) {
        f.y += f.r * 0.5;
        f.x += Math.sin(t + f.r * 3) * 0.2;
        if (f.y > H) f.y = -4;
        g.fillStyle = 'rgba(255,255,255,0.85)';
        g.beginPath();
        g.arc(f.x, f.y, f.r, 0, Math.PI * 2);
        g.fill();
      }
      const p = profileRef.current;
      drawFigure(g, p, W / 2, H - 30, 2.2, { now: t, facing: 1, label: p.name || 'Your name', throwAt: (t % 4) > 3.4 ? Math.floor(t / 4) * 4 + 3.4 : undefined });
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, []);
  return <canvas ref={ref} className="welcome-preview" />;
}

export default function Welcome({ profile }: { profile: PlayerProfile | null }) {
  const firstRun = profile === null;
  const [p, setP] = useState<PlayerProfile>(() => profile ?? randomProfile(''));
  const [loginItem, setLoginItem] = useState(true);
  const set = (patch: Partial<PlayerProfile>) => setP((cur) => ({ ...cur, ...patch }));

  useEffect(() => {
    void window.brickwinter.appInfo().then((info) => {
      if (!firstRun) setLoginItem(info.openAtLogin);
    });
  }, [firstRun]);

  const valid = normalizeProfile(p) !== null;
  const save = async () => {
    const clean = normalizeProfile(p);
    if (!clean) return;
    await window.brickwinter.setSettings({ profile: clean });
    await window.brickwinter.setLaunchAtLogin(loginItem);
    await window.brickwinter.closeEditor();
  };

  return (
    <div className="modal welcome">
      <header className="modal-drag">
        <span>{firstRun ? 'Welcome to BrickWinter ❄' : 'Edit my look'}</span>
      </header>
      <Preview profile={p} />

      <label className="field">
        <span>Your name</span>
        <input
          autoFocus
          maxLength={24}
          value={p.name}
          placeholder="e.g. Camille D."
          onChange={(e) => set({ name: e.target.value })}
        />
      </label>
      <label className="field">
        <span>Programme</span>
        <input list="programmes" maxLength={24} value={p.programme} onChange={(e) => set({ programme: e.target.value })} />
        <datalist id="programmes">
          {PROGRAMMES.map((x) => (
            <option key={x} value={x} />
          ))}
        </datalist>
      </label>

      <div className="field">
        <span>Skin</span>
        <Swatches colours={SKIN_TONES} value={p.skinHex} onPick={(c) => set({ skinHex: c })} />
      </div>
      <div className="field">
        <span>Hair</span>
        <Swatches colours={HAIR_COLOURS} value={p.hairHex} onPick={(c) => set({ hairHex: c })} />
      </div>
      <div className="field">
        <span>Coat</span>
        <Swatches colours={COAT_COLOURS} value={p.coatHex} onPick={(c) => set({ coatHex: c })} />
      </div>
      <div className="field">
        <span>Scarf &amp; hat</span>
        <Swatches colours={SCARF_COLOURS} value={p.scarfHex} onPick={(c) => set({ scarfHex: c })} />
      </div>
      <div className="field">
        <span>Hat</span>
        <div className="segmented">
          {HATS.map((h) => (
            <button key={h} type="button" className={p.hat === h ? 'on' : ''} onClick={() => set({ hat: h })}>
              {HAT_LABELS[h]}
            </button>
          ))}
        </div>
      </div>

      <label className="check-row">
        <input type="checkbox" checked={loginItem} onChange={(e) => setLoginItem(e.target.checked)} />
        Start BrickWinter when I log in
      </label>
      <p className="note">
        Your name, programme and figure are shown to classmates running BrickWinter. Nothing else leaves your computer.
      </p>

      <div className="modal-footer">
        {!firstRun && (
          <button className="btn" onClick={() => void window.brickwinter.closeEditor()}>
            Cancel
          </button>
        )}
        <button className="btn primary" disabled={!valid} onClick={() => void save()}>
          {firstRun ? 'Let it snow ❄' : 'Save'}
        </button>
      </div>
    </div>
  );
}

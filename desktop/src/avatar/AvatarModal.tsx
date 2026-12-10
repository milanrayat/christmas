import { useEffect, useRef, useState } from 'react';
import { Canvas } from '@react-three/fiber';
import {
  DEFAULT_AVATAR,
  EYEBROW_STYLES,
  FACIAL_HAIRS,
  GLASSES,
  HAIR_STYLES,
  HOLIDAY_HATS,
  MOUTH_STYLES,
  SKIN_MODES,
  type AvatarTraits,
  type EyebrowStyle,
  type FacialHair,
  type Glasses,
  type HairStyle,
  type HolidayHat,
  type MouthStyle,
  type SkinMode,
} from '@brickwinter/shared';
import { Minifigure } from './Minifigure';
import { extractAvatar } from './extractClient';

type Props = { settings: AvatarTraits | null };

const HAIR_LABELS: Record<HairStyle, string> = {
  none: 'Bald',
  buzz: 'Buzz cut',
  short: 'Short',
  bob: 'Bob',
  curly: 'Curly',
  ponytail: 'Ponytail',
};

const BEARD_LABELS: Record<FacialHair, string> = {
  none: 'None',
  stubble: 'Stubble',
  mustache: 'Mustache',
  goatee: 'Goatee',
  'full-beard': 'Full beard',
};

const HAT_LABELS: Record<HolidayHat, string> = {
  none: 'None',
  santa: 'Santa hat',
  elf: 'Elf hat',
  beanie: 'Beanie',
  antlers: 'Reindeer antlers',
};

/**
 * The compact Brick Avatar creator window. Photos live in memory only and are
 * dropped the moment traits come back; everything is tweakable by hand before
 * saving locally via the settings store.
 */
export default function AvatarModal({ settings }: Props) {
  const [traits, setTraits] = useState<AvatarTraits>(settings ?? DEFAULT_AVATAR);
  const [photo, setPhoto] = useState<string | null>(null);
  const [source, setSource] = useState<'llm' | 'mock' | null>(null);
  const [busy, setBusy] = useState(false);
  const [cameraOn, setCameraOn] = useState(false);
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    return () => {
      streamRef.current?.getTracks().forEach((t) => t.stop());
    };
  }, []);

  const stopCamera = () => {
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    setCameraOn(false);
  };

  const startCamera = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user', width: 640 } });
      streamRef.current = stream;
      setCameraOn(true);
      requestAnimationFrame(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          void videoRef.current.play();
        }
      });
    } catch {
      setCameraOn(false);
    }
  };

  const captureFrame = () => {
    const video = videoRef.current;
    if (!video || video.videoWidth === 0) return;
    const canvas = document.createElement('canvas');
    const size = Math.min(video.videoWidth, video.videoHeight);
    canvas.width = 512;
    canvas.height = 512;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.drawImage(
      video,
      (video.videoWidth - size) / 2,
      (video.videoHeight - size) / 2,
      size,
      size,
      0,
      0,
      512,
      512,
    );
    setPhoto(canvas.toDataURL('image/jpeg', 0.85));
    stopCamera();
  };

  const onFile = (file: File | undefined) => {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => setPhoto(typeof reader.result === 'string' ? reader.result : null);
    reader.readAsDataURL(file);
  };

  const generate = async () => {
    if (!photo) return;
    setBusy(true);
    const result = await extractAvatar(photo);
    setTraits(result.traits);
    setSource(result.source);
    setPhoto(null); // discard the photo immediately — never stored or shared
    setBusy(false);
  };

  const save = async () => {
    await window.brickwinter.setSettings({ avatar: traits });
    await window.brickwinter.closeEditor();
  };

  const set = <K extends keyof AvatarTraits>(key: K, value: AvatarTraits[K]) =>
    setTraits((t) => ({ ...t, [key]: value }));

  return (
    <div className="modal">
      <header className="modal-drag">
        <span>🧱 Brick Avatar</span>
      </header>

      <div className="preview">
        <Canvas frameloop="always" camera={{ position: [0, 1.7, 4.2], fov: 40 }} dpr={[1, 2]}>
          <ambientLight intensity={0.9} />
          <directionalLight position={[3, 5, 4]} intensity={1.2} />
          <group position={[0, -1.35, 0]}>
            <Minifigure traits={traits} scale={1} autoRotate />
          </group>
        </Canvas>
      </div>

      {cameraOn ? (
        <div className="photo-row">
          <video ref={videoRef} className="photo" playsInline muted />
          <button className="btn primary" onClick={captureFrame}>📸 Capture</button>
          <button className="btn" onClick={stopCamera}>Cancel</button>
        </div>
      ) : photo ? (
        <div className="photo-row">
          <img className="photo" src={photo} alt="Your photo (memory only)" />
          <button className="btn primary" disabled={busy} onClick={() => void generate()}>
            {busy ? 'Analyzing…' : 'Generate My Brick Avatar'}
          </button>
          <button className="btn" onClick={() => setPhoto(null)}>Discard</button>
        </div>
      ) : (
        <div className="photo-row">
          <button className="btn" onClick={() => fileRef.current?.click()}>📁 Upload photo</button>
          <button className="btn" onClick={() => void startCamera}>📷 Use camera</button>
          <input
            ref={fileRef}
            type="file"
            accept="image/*"
            hidden
            onChange={(e) => onFile(e.target.files?.[0])}
          />
        </div>
      )}

      {source && (
        <p className={`note ${source}`}>
          {source === 'llm'
            ? '✨ Traits generated from your photo — the photo was discarded immediately.'
            : '🧪 Mock mode (no vision API key configured) — tweak traits manually below.'}
        </p>
      )}

      <div className="traits">
        <label>
          Name
          <input
            value={traits.displayName}
            maxLength={18}
            onChange={(e) => set('displayName', e.target.value)}
          />
        </label>
        <label>
          Skin mode
          <select
            value={traits.skinMode}
            onChange={(e) => set('skinMode', e.target.value as SkinMode)}
          >
            {SKIN_MODES.map((m) => (
              <option key={m} value={m}>
                {m === 'classic-yellow' ? 'Classic brick yellow' : 'Realistic'}
              </option>
            ))}
          </select>
        </label>
        <label>
          Skin tone
          <input type="color" value={traits.skinToneHex} onChange={(e) => set('skinToneHex', e.target.value)} />
        </label>
        <label>
          Hair
          <select value={traits.hairStyle} onChange={(e) => set('hairStyle', e.target.value as HairStyle)}>
            {HAIR_STYLES.map((h) => (
              <option key={h} value={h}>{HAIR_LABELS[h]}</option>
            ))}
          </select>
        </label>
        <label>
          Hair color
          <input type="color" value={traits.hairColorHex} onChange={(e) => set('hairColorHex', e.target.value)} />
        </label>
        <label>
          Facial hair
          <select value={traits.facialHair} onChange={(e) => set('facialHair', e.target.value as FacialHair)}>
            {FACIAL_HAIRS.map((f) => (
              <option key={f} value={f}>{BEARD_LABELS[f]}</option>
            ))}
          </select>
        </label>
        <label>
          Beard color
          <input
            type="color"
            value={traits.facialHairColorHex}
            onChange={(e) => set('facialHairColorHex', e.target.value)}
          />
        </label>
        <label>
          Glasses
          <select value={traits.glasses} onChange={(e) => set('glasses', e.target.value as Glasses)}>
            {GLASSES.map((g) => (
              <option key={g} value={g}>{g === 'none' ? 'None' : g}</option>
            ))}
          </select>
        </label>
        <label>
          Glasses color
          <input type="color" value={traits.glassesColorHex} onChange={(e) => set('glassesColorHex', e.target.value)} />
        </label>
        <label>
          Eyebrows
          <select value={traits.eyebrowStyle} onChange={(e) => set('eyebrowStyle', e.target.value as EyebrowStyle)}>
            {EYEBROW_STYLES.map((b) => (
              <option key={b} value={b}>{b}</option>
            ))}
          </select>
        </label>
        <label>
          Mouth
          <select value={traits.mouthStyle} onChange={(e) => set('mouthStyle', e.target.value as MouthStyle)}>
            {MOUTH_STYLES.map((m) => (
              <option key={m} value={m}>{m}</option>
            ))}
          </select>
        </label>
        <label className="check">
          <input type="checkbox" checked={traits.freckles} onChange={(e) => set('freckles', e.target.checked)} />
          Freckles
        </label>
        <label>
          Jacket color
          <input type="color" value={traits.jacketColorHex} onChange={(e) => set('jacketColorHex', e.target.value)} />
        </label>
        <label>
          Holiday hat
          <select value={traits.holidayHat} onChange={(e) => set('holidayHat', e.target.value as HolidayHat)}>
            {HOLIDAY_HATS.map((h) => (
              <option key={h} value={h}>{HAT_LABELS[h]}</option>
            ))}
          </select>
        </label>
      </div>

      <footer className="modal-footer">
        <button className="btn" onClick={() => void window.brickwinter.closeEditor()}>Cancel</button>
        <button className="btn primary" onClick={() => void save()}>Save Avatar</button>
      </footer>
    </div>
  );
}

import { useState } from 'react';

/** Compact window for joining or creating a 4-letter private room. */
export default function RoomPrompt() {
  const [code, setCode] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [joined, setJoined] = useState<string | null>(null);

  const submit = async () => {
    const res = await window.brickwinter.submitRoom(code);
    if (res.ok && res.room) {
      setJoined(res.room);
      setError(null);
      setTimeout(() => {
        void window.brickwinter.closeEditor();
      }, 900);
    } else {
      setError(res.error ?? 'Could not join room.');
    }
  };

  return (
    <div className="modal room">
      <header className="modal-drag">
        <span>🎄 Multiplayer Room</span>
      </header>
      <p className="room-hint">4 letters or digits. Share it with friends to build snowmen together.</p>
      <input
        className="room-input"
        value={code}
        placeholder="e.g. SEC7"
        maxLength={4}
        autoFocus
        onChange={(e) => setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''))}
        onKeyDown={(e) => {
          if (e.key === 'Enter' && code.length === 4) void submit();
        }}
      />
      {error && <p className="note error">{error}</p>}
      {joined && <p className="note ok">✅ Joined room {joined}</p>}
      <div className="modal-footer">
        <button className="btn" onClick={() => void window.brickwinter.closeEditor()}>Cancel</button>
        <button className="btn primary" disabled={code.length !== 4} onClick={() => void submit()}>
          Join Room
        </button>
      </div>
    </div>
  );
}

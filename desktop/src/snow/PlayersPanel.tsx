import type { PlayerProfile } from '@brickwinter/shared';
import type { OnlinePlayer, OnlineStatus } from '../multiplayer/realtime';

export interface Tally {
  gave: number;
  got: number;
}

interface Props {
  status: OnlineStatus;
  room: string;
  me: PlayerProfile;
  players: OnlinePlayer[];
  tallies: Map<string, Tally>;
  open: boolean;
  setOpen: (open: boolean) => void;
  onThrow: (id: string) => void;
  onGoOnline: () => void;
}

/** "● 14 in the snow" pill that opens into the list of who's online. */
export function PlayersPanel({ status, room, me, players, tallies, open, setOpen, onThrow, onGoOnline }: Props) {
  if (status === 'unconfigured') return null;
  if (status === 'off') {
    return (
      <div className="players" data-ui>
        <button className="players-pill off" onClick={onGoOnline} title="Turn on Snowball Fights Online">
          <span className="dot" />
          Offline · Go online
        </button>
      </div>
    );
  }
  const count = players.length + 1;
  const label =
    status === 'online'
      ? `${count} in the snow${room === 'HEC' ? '' : ` · room ${room}`}`
      : status === 'connecting'
        ? 'Connecting…'
        : 'Offline · retrying';

  return (
    <div className="players" data-ui>
      <button className={`players-pill ${status}`} onClick={() => setOpen(!open)}>
        <span className="dot" />
        {label}
        <span className="chev">{open ? '▴' : '▾'}</span>
      </button>
      {open && (
        <div className="players-list">
          <div className="player me">
            <span className="swatch-dot" style={{ background: me.coatHex, borderColor: me.scarfHex }} />
            <span className="who">
              <b>{me.name}</b> <small>you · {me.programme}</small>
            </span>
          </div>
          {players.length === 0 && <p className="players-empty">No one else yet. Share BrickWinter with your section!</p>}
          {players.map((p) => {
            const t = tallies.get(p.id);
            return (
              <div className="player" key={p.id}>
                <span className="swatch-dot" style={{ background: p.profile.coatHex, borderColor: p.profile.scarfHex }} />
                <span className="who">
                  <b>{p.profile.name}</b> <small>{p.profile.programme}</small>
                  {t && (t.gave > 0 || t.got > 0) && (
                    <small className="score">
                      {' '}
                      · you {t.gave} – {t.got}
                    </small>
                  )}
                </span>
                <button className="throw" onClick={() => onThrow(p.id)} title={`Throw a snowball at ${p.profile.name}`}>
                  Throw ❄
                </button>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

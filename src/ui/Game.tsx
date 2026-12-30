'use client';
import { useEffect, useRef, useState } from 'react';
import { app, useApp } from '@/client/store';
import { Friends, hasInvite, Home, Lobby, ONLINE, Practice, Settings } from './Home';
import { Help } from './Help';
import { Table } from './Table';

export default function Game() {
  const stage = useRef<HTMLDivElement>(null), [ready, setReady] = useState(false), [live, setLive] = useState(false), a = useApp();
  useEffect(() => {
    let stop: (() => void) | undefined, gone = false;
    setLive(true);
    void import('@/game/start').then(m => m.startBoard(stage.current!, () => setReady(true))).then(f => { if (gone) f(); else stop = f; });
    if (ONLINE && hasInvite()) app.open('friends');
    return () => { gone = true; stop?.(); };
  }, []);
  const lobby = a.room?.open && a.lobby;
  return (
    <div className={`app ${a.view ? 'playing' : 'front'}`}>
      <div className="stage" ref={stage} aria-hidden="true" />
      {live && (a.view ? <Table key={a.view.started} v={a.view} /> : !lobby && <Home />)}
      {lobby && <Lobby room={a.room!} />}
      {a.panel === 'practice' && <Practice />}{a.panel === 'friends' && <Friends />}{a.panel === 'help' && <Help />}{a.panel === 'settings' && <Settings />}
      {a.toast && <p className="toast" role="alert">{a.toast}</p>}
      {!ready && <div className="loading"><h1>Hexbound</h1><p>Rolling out the sand</p></div>}
    </div>
  );
}
